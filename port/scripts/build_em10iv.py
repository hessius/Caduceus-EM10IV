#!/usr/bin/env python3
"""Modular builder, static safety auditor, and deterministic OE .pkg.bin packager for E140 v1.1.

Usage:
  python3 port/scripts/build_em10iv.py --module safety_step3_text --emit-edits firmware/builds/step3_text/edits.json
  python3 port/scripts/build_em10iv.py --package-all
"""
import argparse
import hashlib
import importlib.util
import json
import re
import struct
import subprocess
import tempfile
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "port/config/e140.json"
TC_BIN = Path.home() / "ep7fw-toolchains/mn10300/bin"
AS = TC_BIN / "mn10300-elf-as"
LD = TC_BIN / "mn10300-elf-ld"
OBJCOPY = TC_BIN / "mn10300-elf-objcopy"
OBJDUMP = TC_BIN / "mn10300-elf-objdump"
NM = TC_BIN / "mn10300-elf-nm"

PERM = np.array([1, 3, 0, 2, 6, 4, 7, 5, 11, 10, 9, 8, 13, 14, 12, 15])
INV = np.argsort(PERM)


def load_cfg() -> dict:
    return json.loads(CONFIG_PATH.read_text())


def oe_decode(enc: bytes) -> bytes:
    a = np.frombuffer(enc, dtype=np.uint8).reshape(-1, 16)
    return (a[:, PERM] ^ 0xFF).tobytes()


def oe_encode(dec: bytes) -> bytes:
    a = np.frombuffer(dec, dtype=np.uint8).reshape(-1, 16) ^ 0xFF
    return a[:, INV].tobytes()


def wordsum(b: bytes) -> int:
    return int(np.frombuffer(b, dtype="<u4").sum(dtype=np.uint64)) & 0xFFFFFFFF


def oe_parse(data: bytes):
    comps, pos = [], 0
    while pos < len(data):
        hdr = data[pos : pos + 32]
        if len(hdr) < 32 or hdr[:2] != b"OE":
            raise ValueError(f"bad OE header at {pos:#x}: {hdr[:4]!r}")
        addr, length = struct.unpack_from("<II", hdr, 8)
        build, kind = struct.unpack_from("<H2xH", hdr, 16)
        if length % 16 or pos + 64 + length > len(data):
            raise ValueError(f"bad OE component length {length:#x} at {pos:#x}")
        enc = data[pos + 32 : pos + 32 + length]
        trl = data[pos + 32 + length : pos + 64 + length]
        if trl[:28] != hdr[:28]:
            raise ValueError(f"OE header/trailer mismatch at {pos:#x}")
        dec = oe_decode(enc)
        ok = (wordsum(hdr) + wordsum(dec) + wordsum(trl)) & 0xFFFFFFFF == 0
        if not ok:
            raise ValueError(f"OE checksum failed at {pos:#x} kind={kind:#x}")
        comps.append(
            dict(offset=pos, addr=addr, length=length, build=build, kind=kind,
                 hdr=hdr, trl=trl, dec=dec)
        )
        pos += 64 + length
    if pos != len(data):
        raise ValueError(f"trailing bytes after OE parse: {pos} != {len(data)}")
    return comps


def oe_build_component(hdr: bytes, dec: bytes, trl: bytes) -> bytes:
    csum = (-(wordsum(hdr) + wordsum(dec) + wordsum(trl[:28]))) & 0xFFFFFFFF
    new_trl = trl[:28] + struct.pack("<I", csum)
    blob = hdr + oe_encode(dec) + new_trl
    if (wordsum(hdr) + wordsum(dec) + wordsum(new_trl)) & 0xFFFFFFFF != 0:
        raise AssertionError("OE checksum recompute failed")
    return blob


def audit_mn10300_code(blob: bytes, base_addr: int, label: str = "code"):
    """Disassemble assembled code and enforce AGENTS.md Rule 11 (no `clr aN`, no unknown udf)."""
    if not blob:
        return
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "code.bin"
        p.write_bytes(blob)
        res = subprocess.run(
            [str(OBJDUMP), "-b", "binary", "-m", "am33-2", "-D",
             f"--adjust-vma={base_addr:#x}", str(p)],
            capture_output=True, text=True, check=True,
        )
        for line in res.stdout.splitlines():
            m = re.match(r"^\s*([0-9a-f]+):\s+([0-9a-f ]+?)\t(.*)$", line)
            if not m:
                continue
            addr_s, hex_s, insn = m.groups()
            insn_clean = " ".join(insn.split())
            if re.search(r"\bclr\s+a[0-3]\b", insn_clean):
                raise RuntimeError(
                    f"OPCODE AUDIT FAIL ({label}) at 0x{addr_s}: forbidden `clr aN` ({insn_clean}) — use `mov 0,aN`!"
                )
            if re.search(r"\budf\d+\b", insn_clean) or ".word" in insn_clean or "unknown" in insn_clean.lower():
                raise RuntimeError(
                    f"OPCODE AUDIT FAIL ({label}) at 0x{addr_s}: unexpected/invalid instruction `{insn_clean}` ({hex_s.strip()})"
                )


def assemble_asm(src_text: str, base_addr: int, syms: dict | None = None, *,
                 code_ranges: list[tuple[int, int]] | None = None, audit: bool = True):
    """Assemble .s source with mn10300-elf-as/ld/objcopy and return (blob, sym_map)."""
    with tempfile.TemporaryDirectory() as td:
        t = Path(td)
        (t / "mod.s").write_text(src_text)
        subprocess.run([str(AS), "-o", str(t / "mod.o"), str(t / "mod.s")], check=True)
        ld_cmd = [str(LD), "-Ttext", hex(base_addr), "-e", "_start"]
        for k, v in (syms or {}).items():
            iv = int(v, 16) if isinstance(v, str) else int(v)
            ld_cmd.append(f"--defsym={k}={iv:#x}")
        ld_cmd += ["-o", str(t / "mod.elf"), str(t / "mod.o")]
        subprocess.run(ld_cmd, check=True)
        subprocess.run([str(OBJCOPY), "-O", "binary", "-j", ".text", str(t / "mod.elf"), str(t / "mod.bin")], check=True)
        blob = (t / "mod.bin").read_bytes()
        nm_out = subprocess.run([str(NM), "-n", str(t / "mod.elf")], capture_output=True, text=True, check=True).stdout
        sym_map = {}
        for line in nm_out.splitlines():
            parts = line.split()
            if len(parts) == 3:
                sym_map[parts[2]] = int(parts[0], 16)
        if audit:
            if code_ranges is None:
                audit_mn10300_code(blob, base_addr, f"@0x{base_addr:08x}")
            else:
                for lo, hi in code_ranges:
                    audit_mn10300_code(blob[lo - base_addr : hi - base_addr], lo, f"@0x{lo:08x}..0x{hi:08x}")
        return blob, sym_map


def check_stock_and_decode(cfg: dict):
    stock_path = ROOT / "firmware/stock" / cfg["stock"]["filename"]
    if not stock_path.exists():
        raise FileNotFoundError(f"Missing stock firmware: {stock_path}")
    stock_bytes = stock_path.read_bytes()
    if len(stock_bytes) != cfg["stock"]["size"]:
        raise RuntimeError(f"Stock size mismatch: {len(stock_bytes)} != {cfg['stock']['size']}")
    sha = hashlib.sha256(stock_bytes).hexdigest()
    if sha != cfg["stock"]["sha256"]:
        raise RuntimeError(f"Stock SHA-256 mismatch: {sha} != {cfg['stock']['sha256']}")
    comps = oe_parse(stock_bytes)
    rebuilt = b"".join(c["hdr"] + oe_encode(c["dec"]) + c["trl"] for c in comps)
    if rebuilt != stock_bytes:
        raise RuntimeError("Stock OE round-trip reconstruction mismatch")
    by_kind = {c["kind"]: c for c in comps}
    main = by_kind[0x100]
    if len(main["dec"]) != cfg["stock"]["main_size"]:
        raise RuntimeError(f"Decoded 0x100 size mismatch: {len(main['dec'])}")
    msha = hashlib.sha256(main["dec"]).hexdigest()
    if msha != cfg["stock"]["main_sha256"]:
        raise RuntimeError(f"Decoded 0x100 SHA-256 mismatch: {msha} != {cfg['stock']['main_sha256']}")
    return stock_bytes, comps, by_kind


def audit_edits_against_tails(cfg: dict, main_dec: bytes, edits: list[dict], allow_sites: set[tuple[int, int]]):
    """Enforce AGENTS.md Rule 3 (Section Tails Only) + exact expect check + no overlaps."""
    base = int(cfg["stock"]["main_base"], 16)
    tails = [
        (int(s["tail_start"], 16), int(s["loaded_end"], 16), s["section"])
        for s in cfg["proven_section_tails"]["sections"]
    ]
    spans = []
    report_rows = []
    for e in edits:
        if e.get("kind", "0x100") != "0x100":
            raise RuntimeError(f"Non-0x100 component edit disallowed without explicit safety signoff: {e}")
        addr = int(e["addr"], 16)
        exp = bytes.fromhex(e["expect"])
        new = bytes.fromhex(e["new"])
        if len(exp) != len(new) or not new:
            raise RuntimeError(f"Edit {e['addr']}: expect/new length mismatch")
        off = addr - base
        if not (0 <= off <= len(main_dec) - len(new)):
            raise RuntimeError(f"Edit {e['addr']}: outside decoded 0x100 range")
        if main_dec[off : off + len(exp)] != exp:
            raise RuntimeError(f"Edit {e['addr']}: stock bytes {main_dec[off:off+len(exp)].hex()} != expect {exp.hex()}")
        end = addr + len(new)
        for s_lo, s_hi, s_why in spans:
            if addr < s_hi and s_lo < end:
                raise RuntimeError(f"Overlapping edits: 0x{addr:08x}..0x{end:08x} and 0x{s_lo:08x}..0x{s_hi:08x} ({s_why})")
        spans.append((addr, end, e.get("why", "")))

        in_tail = None
        for t_lo, t_hi, sec_num in tails:
            if addr >= t_lo and end <= t_hi:
                in_tail = (sec_num, t_lo, t_hi)
                break
        if in_tail is not None:
            if set(exp) != {0xFF}:
                raise RuntimeError(f"Section tail edit at 0x{addr:08x} has non-0xFF stock bytes!")
            placement = f"section_{in_tail[0]}_tail"
        else:
            # Must be explicitly allowlisted stock hook/data edit
            matched = any(addr >= a_lo and end <= a_hi for a_lo, a_hi in allow_sites)
            if not matched:
                raise RuntimeError(
                    f"SECTION-TAIL POLICY VIOLATION: edit at 0x{addr:08x}..0x{end:08x} ({len(new)} B) "
                    f"is NOT inside any proven loaded section tail and NOT an allowlisted hook/data site!"
                )
            placement = "allowlisted_hook_or_data"
        changed = sum(x != y for x, y in zip(exp, new))
        report_rows.append(dict(addr=f"0x{addr:08x}", end=f"0x{end:08x}", size=len(new),
                                changed=changed, placement=placement, why=e.get("why", "")))
    return report_rows


def load_patch_module(name: str):
    p = ROOT / "port/patches" / name / "patch.py"
    if not p.exists():
        raise FileNotFoundError(f"Patch module not found: {p}")
    spec = importlib.util.spec_from_file_location(f"e140_patch_{name}", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build_modules(cfg: dict, main_dec: bytes, mod_names: list[str]):
    all_edits = []
    allow_sites = set()
    component_patches: dict[int, object] = {}
    helpers = dict(
        assemble_asm=assemble_asm,
        audit_mn10300_code=audit_mn10300_code,
        ROOT=ROOT,
    )
    for mname in mod_names:
        mod = load_patch_module(mname)
        res = mod.build(cfg, main_dec, helpers)
        for lo, hi in res.get("allowlisted_sites", []):
            allow_sites.add((lo, hi))
        all_edits.extend(res["edits"])
        for ckind, patch_fn in res.get("component_patches", {}).items():
            if ckind != 0x102:
                raise RuntimeError(f"Unsupported non-0x100 component patch kind {ckind:#x} in {mname}")
            if ckind in component_patches:
                raise RuntimeError(f"Duplicate component patcher for {ckind:#x} in {mname}")
            component_patches[ckind] = patch_fn
    rows = audit_edits_against_tails(cfg, main_dec, all_edits, allow_sites)
    spec = {
        "camera": "E140",
        "modules": mod_names,
        "components": ["0x100"],
        "edits": all_edits,
    }
    return spec, rows, component_patches


def _audit_c102_diff(orig_102: bytes, patched_102: bytes, audit: dict) -> int:
    if len(patched_102) != len(orig_102):
        raise RuntimeError(f"0x102 size changed: {len(patched_102)} != {len(orig_102)}")
    if patched_102[:0x2FE0] != orig_102[:0x2FE0]:
        raise RuntimeError("0x102 safety violation: directory 0x0000..0x2fe0 modified!")
    a_np = np.frombuffer(orig_102, dtype=np.uint8)
    b_np = np.frombuffer(patched_102, dtype=np.uint8)
    diff_mask = a_np != b_np
    changed = int(diff_mask.sum())
    allowed_mask = np.zeros(len(orig_102), dtype=bool)
    for s in audit.get("slots", []):
        allowed_mask[int(s["off"], 16) : int(s["end"], 16)] = True
    outside = int((diff_mask & ~allowed_mask).sum())
    if outside:
        bad_off = int(np.flatnonzero(diff_mask & ~allowed_mask)[0])
        raise RuntimeError(f"0x102 safety violation: modified byte at {bad_off:#x} outside allowlisted ART JPEG slots")
    if changed != audit.get("changed_bytes"):
        raise RuntimeError(f"0x102 audit diff count {audit.get('changed_bytes')} != actual {changed}")
    return changed


def emit_pkg(cfg: dict, comps: list[dict], by_kind: dict, edits: list[dict], out_pkg: Path,
             component_patches: dict[int, object] | None = None):
    base = int(cfg["stock"]["main_base"], 16)
    orig_main = by_kind[0x100]
    buf = bytearray(orig_main["dec"])
    total_changed = 0
    for e in edits:
        off = int(e["addr"], 16) - base
        exp = bytes.fromhex(e["expect"])
        new = bytes.fromhex(e["new"])
        assert buf[off : off + len(exp)] == exp
        buf[off : off + len(new)] = new
        total_changed += sum(x != y for x, y in zip(exp, new))

    pkg_blobs = [oe_build_component(orig_main["hdr"], bytes(buf), orig_main["trl"])]
    expected_kinds = [0x100]
    c102_audit = None

    c102_patcher = (component_patches or {}).get(0x102)
    if c102_patcher is not None:
        orig_102 = by_kind[0x102]
        c102_buf, c102_audit = c102_patcher(orig_102["dec"])
        _audit_c102_diff(orig_102["dec"], c102_buf, c102_audit)
        pkg_blobs.append(oe_build_component(orig_102["hdr"], c102_buf, orig_102["trl"]))
        expected_kinds.append(0x102)

    out_bytes = b"".join(pkg_blobs)
    parsed = oe_parse(out_bytes)
    if [p["kind"] for p in parsed] != expected_kinds:
        raise RuntimeError(f"Unexpected OE component kinds {[hex(p['kind']) for p in parsed]} != {[hex(k) for k in expected_kinds]}")
    diff_bytes = sum(a != b for a, b in zip(orig_main["dec"], parsed[0]["dec"]))
    if diff_bytes != total_changed:
        raise RuntimeError(f"Decoded 0x100 diff count {diff_bytes} != expected {total_changed}")
    if c102_audit is not None:
        _audit_c102_diff(by_kind[0x102]["dec"], parsed[1]["dec"], c102_audit)
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes), diff_bytes, c102_audit


def emit_stock_restore(by_kind: dict, out_pkg: Path):
    orig_main = by_kind[0x100]
    out_bytes = oe_build_component(orig_main["hdr"], orig_main["dec"], orig_main["trl"])
    parsed = oe_parse(out_bytes)
    assert len(parsed) == 1 and parsed[0]["dec"] == orig_main["dec"]
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes)


def emit_stock_restore_100_102(by_kind: dict, out_pkg: Path):
    orig_main = by_kind[0x100]
    orig_102 = by_kind[0x102]
    out_bytes = (
        oe_build_component(orig_main["hdr"], orig_main["dec"], orig_main["trl"])
        + oe_build_component(orig_102["hdr"], orig_102["dec"], orig_102["trl"])
    )
    parsed = oe_parse(out_bytes)
    assert [p["kind"] for p in parsed] == [0x100, 0x102]
    assert parsed[0]["dec"] == orig_main["dec"] and parsed[1]["dec"] == orig_102["dec"]
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes)


TARGETS = {
    "step3_text": ["safety_step3_text"],
    "step4_data": ["safety_step4_data"],
    "step5_noop": ["safety_step5_noop"],
    "sd_loader": ["feature_sd_loader"],
    "mvp_film_sims": ["safety_step3_text", "feature_sd_loader", "feature_film_sims"],
    "mvp_art_filter": ["safety_step3_text", "feature_sd_loader", "feature_art_filter", "feature_art_thumbnails"],
}

UX_TARGETS = {
    "color_creator": "mvp_film_sims",
    "art_filter": "mvp_art_filter",
}


def package_all(cfg: dict, stock_bytes: bytes, comps: list[dict], by_kind: dict):
    builds_dir = ROOT / "firmware/builds"
    sha_lines = []
    audit_lines = [
        "# E140 v1.1 Binary & Section-Tail Audit Report",
        "",
        f"- **Stock Input:** `firmware/stock/{cfg['stock']['filename']}` (`{cfg['stock']['size']:,}` B, SHA-256 `{cfg['stock']['sha256']}`)",
        f"- **Component `0x100` Base / Size:** `{cfg['stock']['main_base']}` / `{cfg['stock']['main_size']:,}` B",
        "- **Proven Section-Tail Rule (`AGENTS.md` Rule 3):** **0 bytes permitted in any of the 9 inter-section gaps (`7,080,832 B` FORBIDDEN).**",
        "- **Opcode Rule (`AGENTS.md` Rule 11):** **0 `clr aN` instructions permitted.**",
        "- **Bootloader / Updater / `OK + Power` Recovery:** bootloader/updater components (`0x101`, `0x106`, `0x10e`) strictly untouched; `0x102` (`RES_MODE_PIC`) modified only in `mvp_art_filter` across the 43 ART sample JPEG slots (0 directory bytes changed).",
        "",
    ]

    # Stock restore packages (0x100 slice + 0x100+0x102 slice)
    rest_path = builds_dir / "restore/E140_stock_restore.pkg.bin"
    rest_sha, rest_len = emit_stock_restore(by_kind, rest_path)
    sha_lines.append(f"{rest_sha}  restore/E140_stock_restore.pkg.bin")
    rest102_path = builds_dir / "restore/E140_stock_restore_100_102.pkg.bin"
    rest102_sha, rest102_len = emit_stock_restore_100_102(by_kind, rest102_path)
    sha_lines.append(f"{rest102_sha}  restore/E140_stock_restore_100_102.pkg.bin")
    audit_lines += [
        "## 1. Stock Restore Packages",
        f"- `firmware/builds/restore/E140_stock_restore.pkg.bin`: `{rest_len:,}` B, SHA-256 `{rest_sha}`, `0` bytes changed vs stock `0x100`.",
        f"- `firmware/builds/restore/E140_stock_restore_100_102.pkg.bin`: `{rest102_len:,}` B, SHA-256 `{rest102_sha}`, `0` bytes changed vs stock `0x100 + 0x102`.",
        "",
        "## 2. Build Matrix & Audits",
        "",
    ]

    for target, mods in TARGETS.items():
        spec, rows, comp_patches = build_modules(cfg, by_kind[0x100]["dec"], mods)
        tdir = builds_dir / target
        tdir.mkdir(parents=True, exist_ok=True)
        edits_path = tdir / "edits.json"
        edits_path.write_text(json.dumps(spec, indent=2) + "\n")
        pkg_path = tdir / f"E140_{target}.pkg.bin"
        pkg_sha, pkg_len, diff_bytes, c102_audit = emit_pkg(cfg, comps, by_kind, spec["edits"], pkg_path, comp_patches)
        sha_lines.append(f"{hashlib.sha256(edits_path.read_bytes()).hexdigest()}  {target}/edits.json")
        sha_lines.append(f"{pkg_sha}  {target}/E140_{target}.pkg.bin")

        gap_bytes = sum(r["size"] for r in rows if "gap" in r["placement"])
        tail_bytes = sum(r["size"] for r in rows if r["placement"].startswith("section_"))
        hook_bytes = sum(r["size"] for r in rows if r["placement"] == "allowlisted_hook_or_data")
        audit_lines += [
            f"### Target `{target}` ({', '.join(mods)})",
            f"- **Package:** `firmware/builds/{target}/E140_{target}.pkg.bin` (`{pkg_len:,}` B, SHA-256 `{pkg_sha}`)",
            f"- **Edits:** `{len(rows)}` spans, `{diff_bytes}` bytes modified in `0x100` (`{tail_bytes}` B in proven section tails, `{hook_bytes}` B in allowlisted stock hook/data sites, **`{gap_bytes}` B in inter-section gaps**).",
            "- **`clr aN` Check:** PASS (`0` instances).",
            "- **OE Re-parse & Checksum Check:** PASS.",
        ]
        if c102_audit is not None:
            audit_lines.append(
                f"- **Component `0x102` (`RES_MODE_PIC`):** `{c102_audit['slot_count']}` ART JPEG slots (`{c102_audit['unique_labels']}` unique tiles), "
                f"JPEG size `{c102_audit['min_jpeg_len']}..{c102_audit['max_jpeg_len']}` B (0 directory bytes touched, `{c102_audit['changed_bytes']:,}` B changed vs stock `0x102`; `0x101`/`0x106`/`0x10e` untouched)."
            )
        audit_lines += [
            "",
            "| Address Range | Bytes | Changed | Placement | Purpose |",
            "|---|---|---|---|---|",
        ]
        for r in rows:
            audit_lines.append(f"| `{r['addr']}..{r['end']}` | {r['size']} | {r['changed']} | `{r['placement']}` | {r['why']} |")
        audit_lines.append("")

    (builds_dir / "SHA256SUMS.txt").write_text("\n".join(sha_lines) + "\n")
    audit_path = ROOT / "port/docs/test_logs/binary_audit.md"
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    audit_path.write_text("\n".join(audit_lines) + "\n")
    print(f"Packaged all targets -> {builds_dir / 'SHA256SUMS.txt'} & {audit_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", nargs="+", help="Patch module(s) under port/patches/<name>/")
    ap.add_argument(
        "--ux",
        choices=sorted(UX_TARGETS.keys()),
        help="High-level film simulation UX preset (color_creator or art_filter)",
    )
    ap.add_argument(
        "--no-art-thumbnails",
        action="store_true",
        help="With --ux art_filter, omit feature_art_thumbnails (build 0x100-only)",
    )
    ap.add_argument("--emit-edits", type=Path, help="Output edits.json path")
    ap.add_argument("--package", type=Path, help="Output .pkg.bin path (not E1409999.BIN)")
    ap.add_argument("--package-all", action="store_true", help="Build & audit all Phase 3 targets + restore")
    args = ap.parse_args()

    cfg = load_cfg()
    stock_bytes, comps, by_kind = check_stock_and_decode(cfg)

    if args.package_all:
        if args.ux or args.module or args.no_art_thumbnails:
            ap.error("--package-all cannot be combined with --ux, --module, or --no-art-thumbnails")
        package_all(cfg, stock_bytes, comps, by_kind)
        return

    if args.ux and args.module:
        ap.error("--ux cannot be combined with --module")

    if args.ux:
        modules = list(TARGETS[UX_TARGETS[args.ux]])
        if args.no_art_thumbnails:
            if args.ux != "art_filter":
                ap.error("--no-art-thumbnails is only valid with --ux art_filter")
            modules = [m for m in modules if m != "feature_art_thumbnails"]
    elif args.module:
        if args.no_art_thumbnails:
            ap.error("--no-art-thumbnails is only valid with --ux art_filter")
        modules = args.module
    else:
        ap.error("Specify --ux, --module, or --package-all")

    spec, rows, comp_patches = build_modules(cfg, by_kind[0x100]["dec"], modules)
    if args.emit_edits:
        args.emit_edits.parent.mkdir(parents=True, exist_ok=True)
        args.emit_edits.write_text(json.dumps(spec, indent=2) + "\n")
        print(f"Wrote {args.emit_edits} ({len(rows)} edits)")
    if args.package:
        if args.package.name.upper() == "E1409999.BIN":
            raise RuntimeError("Phase 3 safety guard: do not emit card-flashable E1409999.BIN before Gate B!")
        sha, length, diff_b, c102_audit = emit_pkg(cfg, comps, by_kind, spec["edits"], args.package, comp_patches)
        c102_note = f", 0x102 diff {c102_audit['changed_bytes']} B" if c102_audit else ""
        print(f"Wrote {args.package} ({length} B, 0x100 diff {diff_b} B{c102_note}, sha256 {sha})")


if __name__ == "__main__":
    main()
