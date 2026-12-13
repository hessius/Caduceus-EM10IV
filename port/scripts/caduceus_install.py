#!/usr/bin/env python3
"""Turnkey local installer for the E140 Caduceus port (#40).

Builds a ready-to-copy SD card folder from official E140 v1.1 firmware:
  DCOLYMP/E1409999.BIN
  restore/E1409999.BIN
  EM10MOD/LOOKS.BIN
  BUILD_INFO.txt
  SHA256SUMS.txt

It never flashes, downloads, or redistributes firmware. The user supplies the
official stock file; the script verifies its exact size/SHA-256 before building.

--features ir-swap opts into the IR R/B swap (IR-converted bodies only); --features movie-4k-150 records 4K at 150 Mbit/s (V30 card); --features video-rot tags vertical movies with a rotation (#125); --features halation opts into Bloom/Halation/Clarity (#99); --features halation-cpu opts into highlight-threshold CPU halation (#99). Base curve, LCD tint, and colour grain are default.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "port/scripts"))
import build_em10iv as b  # noqa: E402

STOCK_NAME = "OLY_E_140_1100_0000_0000.BIN"
ENTRY_CHOICES = {
    "1": ("art-mode", "ART Filter only (stock Color Creator untouched)"),
    "2": ("color-wheel", "Color Creator only (stock Art Filters untouched)"),
    "3": ("both", "Both ART Filter and Color Creator"),
}


def find_stock(explicit: str | None) -> Path | None:
    candidates = []
    if explicit:
        candidates.append(Path(explicit).expanduser())
    candidates += [
        ROOT / "firmware/stock" / STOCK_NAME,
        Path.home() / "Downloads" / STOCK_NAME,
        Path.cwd() / STOCK_NAME,
    ]
    for p in candidates:
        if p.is_file():
            return p
    return None


def load_stock(path: Path, cfg: dict):
    data = path.read_bytes()
    if len(data) != int(cfg["stock"]["size"]):
        raise SystemExit(f"stock size mismatch: {len(data):,} != {cfg['stock']['size']:,}")
    sha = hashlib.sha256(data).hexdigest()
    if sha != cfg["stock"]["sha256"]:
        raise SystemExit(f"stock SHA-256 mismatch: {sha} != {cfg['stock']['sha256']}")
    comps = b.oe_parse(data)
    by_kind = {c["kind"]: c for c in comps}
    main = by_kind.get(0x100)
    if main is None or len(main["dec"]) != int(cfg["stock"]["main_size"]):
        raise SystemExit("stock 0x100 component missing or wrong size")
    msha = hashlib.sha256(main["dec"]).hexdigest()
    if msha != cfg["stock"]["main_sha256"]:
        raise SystemExit(f"decoded 0x100 SHA-256 mismatch: {msha}")
    return by_kind


def choose_entry(interactive: bool, requested: str | None) -> str:
    if requested:
        return requested
    if not interactive:
        return "both"
    print("Where should Caduceus film simulations live?")
    for key, (_, label) in ENTRY_CHOICES.items():
        print(f"  {key}) {label}")
    while True:
        ans = input("Choose 1/2/3 [3]: ").strip() or "3"
        if ans in ENTRY_CHOICES:
            return ENTRY_CHOICES[ans][0]
        print("Please choose 1, 2, or 3.")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--stock", help="path to official OLY_E_140_1100_0000_0000.BIN")
    ap.add_argument("--film-entry", choices=["art-mode", "color-wheel", "both"])
    ap.add_argument("--features", help="comma-separated opt-in modules: ir-swap, movie-4k-150, video-rot, halation, halation-cpu (base-curve/lcd-tint/grain are default)")
    ap.add_argument("--out", type=Path, default=ROOT / "SD card files",
                    help="output folder (default: 'SD card files')")
    ap.add_argument("--force", action="store_true", help="replace an existing output folder")
    ap.add_argument("--yes", action="store_true", help="non-interactive; acknowledge the flashable output")
    args = ap.parse_args()

    interactive = not args.yes
    if interactive:
        print("Caduceus for Olympus OM-D E-M10 Mark IV (E140 v1.1)")
        print("This creates a flashable firmware update locally. It does NOT flash the camera.")
        print("Unofficial/experimental: flashing can brick the camera or lose data.\n")

    stock_path = find_stock(args.stock)
    if stock_path is None:
        print(f"Could not find {STOCK_NAME}.", file=sys.stderr)
        print("Download the official E-M10 IV v1.1 firmware and pass it with --stock PATH.", file=sys.stderr)
        return 2
    entry = choose_entry(interactive, args.film_entry)
    print(f"Stock: {stock_path}")
    print(f"Entry point: {entry}")

    if args.out.exists():
        if not args.force:
            print(f"Output exists: {args.out} (use --force to replace)", file=sys.stderr)
            return 2
        shutil.rmtree(args.out)

    cfg = b.load_cfg()
    by_kind = load_stock(stock_path, cfg)
    target = b.FILM_ENTRY_TARGETS[entry]
    mods = list(b.TARGETS[target])
    feature_map = {
        "base-curve": "feature_base_curve",
        "lcd-tint": "feature_lcd_tint",
        "ir-swap": "feature_ir_swap",
        "grain": "feature_grain",
        "halation": "feature_halation",
        "halation-cpu": "feature_halation_cpu",
        "grain-low": "feature_grain_gain",
        "grain-select": "feature_grain_select",
        "sec6-ext": "feature_sec6_ext",
        "art-atlas": "feature_art_atlas",
        "art-ux": "feature_art_ux",
        "movie-4k-150": "feature_movie_bitrate",
        "video-rot": "feature_video_rot",
    }
    features = []
    if args.features:
        for name in (x.strip() for x in args.features.split(",") if x.strip()):
            if name not in feature_map:
                print(f"Unknown experimental feature: {name}", file=sys.stderr)
                return 2
            mod = feature_map[name]
            if mod in ("feature_art_atlas", "feature_art_ux", "feature_ir_swap", "feature_video_rot") and "feature_sec6_ext" not in mods:
                mods.append("feature_sec6_ext")
            if mod == "feature_halation_cpu" and "feature_halation" not in mods:
                mods.append("feature_halation")
            if mod not in mods:
                mods.append(mod)
            features.append(name)
        # Ensure feature_art_ux is built before grain / halation / halation_cpu (provides slider symbols)
        if "feature_art_ux" in mods:
            ux_idx = mods.index("feature_art_ux")
            for later in ("feature_grain", "feature_halation", "feature_halation_cpu"):
                if later in mods and mods.index(later) < ux_idx:
                    mods.remove("feature_art_ux")
                    mods.insert(mods.index(later), "feature_art_ux")
                    ux_idx = mods.index("feature_art_ux")
        if interactive:
            print(f"Experimental features: {', '.join(features)} (not camera-tested)")
    spec, rows, comp_patches = b.build_modules(
        cfg, by_kind[0x100]["dec"], mods, version="0.1", film_entry=entry
    )
    if comp_patches:
        raise SystemExit("installer build unexpectedly produced a non-0x100 patch")
    spec["release"] = {
        "tag": "v0.2.0-installer",
        "fw_version": "0.1",
        "ux": entry,
        "modules": mods,
        "film_entry": entry,
        "features": features,
    }
    out = b._write_release_tree(
        cfg, by_kind, spec, args.out,
        tag="v0.2.0-installer", fw_version="0.1", ux=entry,
    )
    print(f"\nBuilt: {args.out}")
    print(f"  DCOLYMP/E1409999.BIN  {out['patch_len']:,} B  {out['patch_sha']}")
    print(f"  restore/E1409999.BIN  {out['restore_len']:,} B  {out['restore_sha']}")
    print(f"  EM10MOD/LOOKS.BIN     {out['looks_sha']}")
    print("\nNext:")
    print("  1. Copy DCOLYMP/ and EM10MOD/ to the card root (next to DCIM/).")
    print("  2. Keep restore/E1409999.BIN on the computer for rollback.")
    print("  3. Battery 100%; camera off; hold OK + Power until the LED is solid.")
    print("  4. Wait for the steady ~2 Hz blink, then power off/on.")
    print("  5. Delete DCOLYMP/E1409999.BIN from the shooting card afterwards.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
