#!/usr/bin/env python3
"""Deterministic verification & contact-sheet generator for feature_art_thumbnails (0x102)."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "port/scripts"))
sys.path.insert(0, str(ROOT / "port/patches/feature_art_thumbnails"))

import build_em10iv as b
import patch as thumb_patch


def verify(contact_sheet: Path | None = None) -> dict:
    cfg = b.load_cfg()
    _, _, stock_by_kind = b.check_stock_and_decode(cfg)
    orig_102 = stock_by_kind[0x102]["dec"]

    pkg_path = ROOT / "firmware/builds/mvp_art_filter/E140_mvp_art_filter.pkg.bin"
    edits_path = ROOT / "firmware/builds/mvp_art_filter/edits.json"
    if not pkg_path.exists():
        raise FileNotFoundError(f"Missing built package: {pkg_path}")
    if not edits_path.exists():
        raise FileNotFoundError(f"Missing edits manifest: {edits_path}")

    edits_doc = json.loads(edits_path.read_text())
    if edits_doc.get("components") != ["0x100"]:
        raise AssertionError(f"edits.json must stay strictly 0x100-only for om-emu, got {edits_doc.get('components')}")
    if "feature_art_thumbnails" not in edits_doc.get("modules", []):
        raise AssertionError("mvp_art_filter/edits.json missing feature_art_thumbnails in modules list")

    pkg_bytes = pkg_path.read_bytes()
    comps = b.oe_parse(pkg_bytes)
    kinds = [c["kind"] for c in comps]
    if kinds != [0x100, 0x102]:
        raise AssertionError(f"Expected OE kinds [0x100, 0x102], got {[hex(k) for k in kinds]}")
    for forbidden in (0x101, 0x106, 0x10E):
        if any(c["kind"] == forbidden for c in comps):
            raise AssertionError(f"Forbidden component {forbidden:#x} present in package")

    pkg_102 = comps[1]["dec"]
    if len(pkg_102) != len(orig_102):
        raise AssertionError(f"0x102 size mismatch: {len(pkg_102)} != {len(orig_102)}")

    # Determinism check: re-run patch_c102 and confirm byte-identical SHA-256
    rebuilt_102, audit = thumb_patch.patch_c102(orig_102)
    if hashlib.sha256(pkg_102).hexdigest() != hashlib.sha256(rebuilt_102).hexdigest():
        raise AssertionError("Non-deterministic 0x102 patch output in package")

    # Directory integrity check (0x0000..0x2fe0 must be 100% untouched)
    if pkg_102[: thumb_patch.C102_DIR_SIZE] != orig_102[: thumb_patch.C102_DIR_SIZE]:
        raise AssertionError("0x102 directory 0x0000..0x2fe0 modified!")

    # Strict byte-diff containment across all 43 ART sample slots
    a_np = np.frombuffer(orig_102, dtype=np.uint8)
    b_np = np.frombuffer(pkg_102, dtype=np.uint8)
    diff_mask = a_np != b_np
    diff_count = int(diff_mask.sum())
    mask_allowed = np.zeros(len(orig_102), dtype=bool)
    for s in audit["slots"]:
        mask_allowed[int(s["off"], 16) : int(s["end"], 16)] = True
    outside = int((diff_mask & ~mask_allowed).sum())
    if outside != 0:
        raise AssertionError(f"{outside} bytes modified in 0x102 outside the 43 ART sample slots!")

    # Per-slot JPEG format + round-trip decode + high-contrast pixel checks
    tpl_hdr = orig_102[
        int(audit["slots"][0]["off"], 16) : int(audit["slots"][0]["off"], 16) + thumb_patch.JPEG_HDR_LEN
    ]
    unique_tiles: dict[int, tuple[str, Image.Image]] = {}
    min_margin = 10**9
    for s in audit["slots"]:
        off = int(s["off"], 16)
        end = int(s["end"], 16)
        alloc_size = s["alloc_size"]
        slot_bytes = pkg_102[off:end]
        if slot_bytes[: thumb_patch.JPEG_HDR_LEN] != tpl_hdr:
            raise AssertionError(f"Slot {s['dir_idx']} header != stock 589-byte template")
        eoi = slot_bytes.find(b"\xff\xd9", thumb_patch.JPEG_HDR_LEN)
        if eoi < 0:
            raise AssertionError(f"Slot {s['dir_idx']} missing EOI marker")
        jpeg_len = eoi + 2
        if jpeg_len != s["jpeg_len"] or jpeg_len > alloc_size:
            raise AssertionError(f"Slot {s['dir_idx']} length error: {jpeg_len} vs audit {s['jpeg_len']} / alloc {alloc_size}")
        if any(slot_bytes[jpeg_len:]):
            raise AssertionError(f"Slot {s['dir_idx']} has non-zero padding after EOI")
        min_margin = min(min_margin, alloc_size - jpeg_len)

        img = Image.open(io.BytesIO(slot_bytes[:jpeg_len]))
        img.load()
        if img.size != (256, 192) or img.mode != "RGB":
            raise AssertionError(f"Slot {s['dir_idx']} decoded as {img.size} {img.mode}")
        arr = np.asarray(img)
        if int(arr.max()) < 220 or int(arr.min()) > 45:
            raise AssertionError(f"Slot {s['dir_idx']} contrast too low: min={arr.min()} max={arr.max()}")
        unique_tiles.setdefault(s["slot_idx"], (s["label"], img))

    if len(unique_tiles) != 31:
        raise AssertionError(f"Expected 31 unique ART slots, found {len(unique_tiles)}")

    if contact_sheet is not None:
        cols, rows = 7, 5
        sheet = Image.new("RGB", (cols * 256, rows * 192), (10, 12, 16))
        for idx in range(31):
            _, tile = unique_tiles[idx]
            r, c = divmod(idx, cols)
            sheet.paste(tile, (c * 256, r * 192))
        contact_sheet.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(contact_sheet)

    return dict(
        pkg_size=len(pkg_bytes),
        slots=audit["slot_count"],
        unique_tiles=len(unique_tiles),
        min_jpeg=audit["min_jpeg_len"],
        max_jpeg=audit["max_jpeg_len"],
        min_headroom=min_margin,
        diff_bytes=diff_count,
        sha256_102=hashlib.sha256(pkg_102).hexdigest(),
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--contact-sheet", type=Path, help="Optional PNG grid of all 31 rendered tiles")
    args = ap.parse_args()
    stats = verify(args.contact_sheet)
    print(
        f"ART_THUMBNAILS VERIFY PASS: {stats['slots']} slots ({stats['unique_tiles']} unique tiles), "
        f"JPEG {stats['min_jpeg']}..{stats['max_jpeg']} B (min headroom {stats['min_headroom']} B), "
        f"0x102 diff {stats['diff_bytes']:,} B, dir untouched, 0x102 sha256 {stats['sha256_102'][:16]}..."
    )


if __name__ == "__main__":
    main()
