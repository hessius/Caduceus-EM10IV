#!/usr/bin/env python3
"""Signature & instruction-shape matcher: PEN E-P7 (E142 v1.1) -> E-M10 Mark IV (E140 v1.1).

Combines:
  1. Byte-context matching from refs/caduceus-ep7/tools/port_sigmatch.py over
     upstream edits.json (v0.20 / v0.5).
  2. MN10300/AM33 instruction-shape matching modeled on
     refs/caduceus-om3/research/porting/xmatch.py for core infrastructure,
     SD I/O, heap, event loop, image pipeline, and UI targets.

Read-only; prints summary and optionally writes JSON report.
"""
from __future__ import annotations

import argparse
import collections
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EP7_BASE = 0x60020020
E140_BASE = 0x60020020

DEFAULT_EP7 = ROOT / "refs/om-emu/unpacked/E142/OLY_E_142_1100_0000_0000.BIN.blk00000000.OE.0100.bin"
DEFAULT_E140 = ROOT / "refs/om-emu/unpacked/E140/OLY_E_140_1100_0000_0000.BIN.blk00000000.OE.0100.bin"
OBJDUMP = Path.home() / "ep7fw-toolchains/mn10300/bin/mn10300-elf-objdump"

# Named E142 anchor addresses (verified in refs/caduceus-ep7/docs/atlas.json & patches/)
E142_ANCHORS: dict[str, tuple[int, str]] = {
    # Core infrastructure & allocator & properties
    "malloc": (0x60022782, "Pools <=128, <=2048, <=16384"),
    "free": (0x600227B4, "Range checks for pool bounds"),
    "get_tid": (0x600317AC, "Task ID query (a0 = &u16 out)"),
    "section_end": (0x60045794, "Section end switch"),
    "load_section": (0x600457F5, "Section loader"),
    "prop_getter": (0x6005E971, "Property getter (d0 key, d1 idx, a0 0)"),
    "validator_hash_init": (0x602BA4CC, "Validator hash init"),
    "validator_lookup": (0x602BA523, "Validator lookup by sid"),
    # SD I/O & event loop
    "appevent_get": (0x602C7F5A, "HLS appevent loop getter"),
    "appevent_s1_hook_site": (0x602C805F, "call api_event_check_release_notice inside appevent_get"),
    "fopen": (0x60634FBC, "File open (a0 path, a1 mode -> a0 handle)"),
    "fclose": (0x60634FC5, "File close"),
    "fread": (0x6063514B, "File read"),
    "ftell": (0x606351D9, "File tell"),
    "fseek": (0x60635243, "File seek"),
    # Safety Step 3 / Step 4 candidates
    "rec_limit": (0x60319139, "Movie record limit check (1740s / 7200s)"),
    "fw_viewer_builder": (0x60DF5285, "Confirm_Based_Version_Viewer (Setup->Firmware)"),
    "fw_viewer_draw": (0x60D7F0A4, "Firmware view text setter caller"),
    "fw_text_setter": (0x60D4C9DF, "GUI wchar text setter"),
    # Image pipeline & dormant COLOR engine
    "isp_desc_write": (0x6034667E, "ISP descriptor writer"),
    "gamma_lut_upload": (0x60346E37, "Gamma LUT upload"),
    "gamma_reg_writer": (0x60346EB4, "Gamma register writer"),
    "tone_ctrl_scale": (0x6034FCD2, "Tone curve control scaling"),
    "gamma_row_pick": (0x603AE2FD, "Gamma row pick"),
    "gamma_select": (0x603AE354, "RGB gamma selection"),
    "rgb_gamma_set": (0x603AE7D3, "Per-channel RGB gamma setter"),
    "gamma_stage": (0x603AE80D, "Gamma stage in dev_stage_list"),
    "color_builder_art": (0x603AFB94, "Art color builder"),
    "color_builder_general": (0x603AFD26, "General color builder"),
    "color_builder": (0x603B0068, "Dormant COLOR 12-sector HSL/color builder"),
    "color_selector": (0x603B0252, "COLOR selector (key 11 check + builder call)"),
    "color_selector_hook": (0x603B02D9, "call color_builder inside color_selector"),
    "tone_select": (0x603B039B, "Tone select by contrast"),
    "tone_lut_build": (0x603B0A70, "256 x u16 luminance tone LUT builder"),
    "chroma_stage": (0x603B132A, "Chroma stage (Cb/Cr)"),
    "dev_stage_list": (0x603B1466, "Development stages (colour + tone + gamma)"),
    "wb_gain_calc": (0x603B5769, "WB gain calc"),
    "cap_mode_record": (0x60555739, "Capture mode record lookup"),
}

PREFIX2 = set(range(0xF0, 0xFF))
BR_OPS = {0xC0, 0xC1, 0xC2, 0xC3, 0xC4, 0xC5, 0xC6, 0xC7, 0xC8, 0xC9, 0xCA, 0xCB}


def disasm(path: Path, base: int, start: int, stop: int) -> list[tuple[int, bytes, str]]:
    out = subprocess.run(
        [
            str(OBJDUMP),
            "-b",
            "binary",
            "-m",
            "am33-2",
            "-D",
            "-z",
            "--insn-width=16",
            f"--adjust-vma={base:#x}",
            f"--start-address={start:#x}",
            f"--stop-address={stop:#x}",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    ins = []
    for line in out.splitlines():
        mm = re.match(r"\s*([0-9a-f]+):\t((?:[0-9a-f]{2} )+)\s*\t?(.*)", line)
        if mm:
            a = int(mm.group(1), 16)
            b = bytes.fromhex(mm.group(2).replace(" ", ""))
            ins.append((a, b, mm.group(3).strip()))
    return ins


def window(path: Path, base: int, addr: int, back: int = 32, fwd: int = 64):
    for k in range(back, back + 24):
        ins = disasm(path, base, addr - k, addr + fwd)
        if any(a == addr for a, _, _ in ins):
            return [i for i in ins if i[0] >= addr - back]
    return disasm(path, base, addr, addr + fwd)


def shape(ins):
    pat, fixed, full = bytearray(), 0, bytearray()
    for _, b, _ in ins:
        keep = 1
        if b[0] in PREFIX2 and len(b) >= 2:
            keep = 2
        if len(b) <= 2 and b[0] not in BR_OPS:
            keep = len(b)
        for i, x in enumerate(b):
            if i < keep:
                pat.extend(re.escape(bytes([x])))
                fixed += 1
            else:
                pat.extend(b".")
        full.extend(b)
    return bytes(pat), fixed, bytes(full)


def locate_anchor(ep7_path: Path, e140_buf: bytes, addr: int, back: int = 28, fwd: int = 56, maxhits: int = 5) -> dict:
    ins = window(ep7_path, EP7_BASE, addr, back=back, fwd=fwd)
    if not ins:
        return {"ep7_addr": hex(addr), "error": "no disassembly"}
    first = ins[0][0]
    pat, fixed, full = shape(ins)
    hits = []
    for mm in re.finditer(pat, e140_buf, re.DOTALL):
        cand = mm.start()
        seg = e140_buf[cand : cand + len(full)]
        same = sum(1 for x, y in zip(seg, full) if x == y)
        e140_addr = E140_BASE + cand + (addr - first)
        hits.append((same, e140_addr, e140_addr - addr))
        if len(hits) > 200:
            break
    hits.sort(reverse=True)
    return {
        "ep7_addr": hex(addr),
        "insns": len(ins),
        "fixed_bytes": fixed,
        "total_bytes": len(full),
        "nhits": len(hits),
        "best": [
            {"e140_addr": hex(a), "shift": shift, "exact_bytes": same}
            for same, a, shift in hits[:maxhits]
        ],
    }


def edit_sigmatch(ep7_buf: bytes, e140_buf: bytes, edits_json: Path) -> dict:
    edits = [e for e in json.loads(edits_json.read_text())["edits"] if e["kind"] == "0x100"]
    counts = collections.Counter()
    matches = []
    for e in edits:
        a = int(e["addr"], 16) - EP7_BASE
        exp = bytes.fromhex(e["expect"])
        n = len(exp)
        if ep7_buf[a : a + n] != exp:
            counts["bad-base"] += 1
            continue
        if e140_buf[a : a + n] == exp:
            counts["same"] += 1
            matches.append({"why": e["why"], "ep7": e["addr"], "e140": e["addr"], "kind": "same"})
            continue
        if all(b == 0xFF for b in exp):
            counts["ff-claim"] += 1
            continue
        status = "absent"
        found_addr = None
        for c in (32, 16, 8):
            sig = ep7_buf[max(0, a - c) : a + n + c]
            i = e140_buf.find(sig)
            if i < 0:
                continue
            if e140_buf.find(sig, i + 1) < 0:
                status = "shifted"
                found_addr = hex(E140_BASE + i + (a - max(0, a - c)))
            else:
                status = "ambig"
            break
        counts[status] += 1
        if status == "shifted":
            matches.append({"why": e["why"], "ep7": e["addr"], "e140": found_addr, "kind": "shifted"})
    return {"total": len(edits), "counts": dict(counts), "matches": matches}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ep7", type=Path, default=DEFAULT_EP7)
    ap.add_argument("--e140", type=Path, default=DEFAULT_E140)
    ap.add_argument("--edits", type=Path, default=ROOT / "refs/caduceus-ep7/releases/v0.20/edits.json")
    ap.add_argument("--out", type=Path, default=Path("/tmp/e140_sigmatch_report.json"))
    args = ap.parse_args()

    ep7_buf = args.ep7.read_bytes()
    e140_buf = args.e140.read_bytes()

    edit_res = edit_sigmatch(ep7_buf, e140_buf, args.edits)
    print(f"Edit sigmatch ({args.edits.parent.name}/edits.json, {edit_res['total']} 0x100 edits): {edit_res['counts']}")

    anchors_out = {}
    print("\nInstruction-shape anchor matching (E142 -> E140):")
    print(f"{'Symbol':<24} {'E142':>10} {'Hits':>5} {'Best E140':>12} {'Shift':>9} {'Exact/Tot'}")
    print("-" * 80)
    for name, (addr, desc) in E142_ANCHORS.items():
        res = locate_anchor(args.ep7, e140_buf, addr)
        # Retry with narrower window if 0 hits
        if res.get("nhits", 0) == 0:
            res = locate_anchor(args.ep7, e140_buf, addr, back=12, fwd=32)
        res["desc"] = desc
        anchors_out[name] = res
        if res.get("best"):
            b0 = res["best"][0]
            print(
                f"{name:<24} {addr:#010x} {res['nhits']:>5} {b0['e140_addr']:>12} "
                f"{b0['shift']:>+9d} {b0['exact_bytes']}/{res['total_bytes']}"
            )
        else:
            print(f"{name:<24} {addr:#010x} {res.get('nhits', 0):>5} {'NONE':>12} {'-':>9} 0/{res.get('total_bytes', 0)}")

    report = {"edit_sigmatch": edit_res, "anchors": anchors_out}
    args.out.write_text(json.dumps(report, indent=2))
    print(f"\nWrote detailed report to {args.out}")


if __name__ == "__main__":
    main()
