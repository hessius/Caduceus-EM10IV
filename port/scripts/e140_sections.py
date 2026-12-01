#!/usr/bin/env python3
"""Audit E140 (E-M10 Mark IV v1.1) section layout, proven loaded section tails,
and FORBIDDEN inter-section gaps.

Reads a decoded 0x100 main image (e.g. /tmp/e140_decoded/00_0100_406a0000.decoded.bin
or refs/om-emu/unpacked/E140/OLY_E_140_1100_0000_0000.BIN.blk00000000.OE.0100.bin).

Every injected byte of code or static data MUST live strictly inside a proven
loaded section tail [data_end .. loaded_end) (or inside an explicitly updated
loaded_end verified in om-emu and hardware). Inter-section gaps
[loaded_end .. next_start) are NOT copied into RAM by the camera's loader and
are strictly FORBIDDEN.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path

BASE = 0x60020020
EXPECTED_MAIN_LEN = 26214336
EXPECTED_MAIN_SHA256 = "5f2bfb367a7d65278fae1338bb10181ca8de8ebbd9a83f9e89bec4db9ade1fa5"

# Verified by disassembly of load_section (0x600457f5) & section_end (0x60045794)
DESC_TABLE_ADDR = 0x600269D8
SWITCH_ADDR = 0x60045794
JUMP_TABLE_ADDR = 0x60046798
NUM_SECTIONS = 9
COPIED_MASK_ADDR = 0xA272E474

# Expected section_end mov imm32,d0 immediate addresses per section 1..9
EXPECTED_END_IMM_ADDRS = [
    0x600457AC,  # sec 1
    0x600457B4,  # sec 2
    0x600457E4,  # sec 3
    0x600457BC,  # sec 4
    0x600457C4,  # sec 5
    0x600457CC,  # sec 6
    0x600457D4,  # sec 7
    0x600457DC,  # sec 8
    0x600457ED,  # sec 9
]


def u32(buf: bytes, cpu_addr: int) -> int:
    off = cpu_addr - BASE
    return struct.unpack_from("<I", buf, off)[0]


def verify_and_load_sections(buf: bytes) -> list[dict]:
    if len(buf) != EXPECTED_MAIN_LEN:
        raise SystemExit(f"ERROR: main length {len(buf)} != {EXPECTED_MAIN_LEN}")

    # Verify jump table & mov imm32,d0 opcodes in section_end switch
    sections = []
    for idx in range(NUM_SECTIONS):
        sid = idx + 1
        start = u32(buf, DESC_TABLE_ADDR + 12 * idx)
        src = u32(buf, DESC_TABLE_ADDR + 12 * idx + 4)
        flag = u32(buf, DESC_TABLE_ADDR + 12 * idx + 8)

        case_entry = u32(buf, JUMP_TABLE_ADDR + 4 * idx)
        op_off = case_entry - BASE
        if buf[op_off : op_off + 2] != b"\xfc\xcc":
            raise SystemExit(
                f"ERROR: section {sid} case at {case_entry:#x} is not 'mov imm32,d0' (fc cc)"
            )
        imm_addr = case_entry + 2
        if imm_addr != EXPECTED_END_IMM_ADDRS[idx]:
            raise SystemExit(
                f"ERROR: section {sid} imm addr {imm_addr:#x} != expected {EXPECTED_END_IMM_ADDRS[idx]:#x}"
            )
        loaded_end = u32(buf, imm_addr)
        sections.append(
            {
                "id": sid,
                "start": start,
                "src": src,
                "flag": flag,
                "end_imm_addr": imm_addr,
                "loaded_end": loaded_end,
            }
        )

    # Scan backwards from loaded_end to find the last non-0xFF byte (data_end)
    all_starts = sorted(s["start"] for s in sections) + [BASE + len(buf)]
    for s in sections:
        start_off = s["start"] - BASE
        loaded_end_off = s["loaded_end"] - BASE
        p = loaded_end_off
        while p > start_off and buf[p - 1] == 0xFF:
            p -= 1
        data_end = BASE + p
        aligned_start = (data_end + 3) & ~3
        tail_bytes = max(0, s["loaded_end"] - data_end)
        usable_tail_bytes = max(0, s["loaded_end"] - aligned_start)

        next_starts = [x for x in all_starts if x > s["start"]]
        next_start = min(next_starts) if next_starts else (BASE + len(buf))
        gap_bytes = max(0, next_start - s["loaded_end"])

        # Also check how much FF exists in the forbidden gap itself (as a warning)
        gap_off = loaded_end_off
        next_off = next_start - BASE
        gap_ff_bytes = sum(1 for b in buf[gap_off:next_off] if b == 0xFF)

        s.update(
            {
                "loaded_size": s["loaded_end"] - s["start"],
                "data_end": data_end,
                "tail_start_aligned": aligned_start,
                "tail_bytes": tail_bytes,
                "usable_tail_bytes": usable_tail_bytes,
                "next_start": next_start,
                "forbidden_gap_start": s["loaded_end"],
                "forbidden_gap_end": next_start,
                "forbidden_gap_bytes": gap_bytes,
                "forbidden_gap_ff_bytes": gap_ff_bytes,
            }
        )
    return sections


def main() -> None:
    ap = argparse.ArgumentParser(description="Audit E140 v1.1 section tails and forbidden gaps.")
    ap.add_argument("main_bin", help="Decoded 0x100 main image (.bin)")
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    args = ap.parse_args()

    buf = Path(args.main_bin).read_bytes()
    sha256 = hashlib.sha256(buf).hexdigest()
    sections = verify_and_load_sections(buf)

    if args.json:
        print(
            json.dumps(
                {
                    "main_sha256": sha256,
                    "stock_match": sha256 == EXPECTED_MAIN_SHA256,
                    "base": hex(BASE),
                    "desc_table": hex(DESC_TABLE_ADDR),
                    "switch_addr": hex(SWITCH_ADDR),
                    "copied_mask_addr": hex(COPIED_MASK_ADDR),
                    "total_usable_tail_bytes": sum(s["usable_tail_bytes"] for s in sections),
                    "sections": [
                        {
                            k: (hex(v) if isinstance(v, int) and k not in ("id", "loaded_size", "tail_bytes", "usable_tail_bytes", "forbidden_gap_bytes", "forbidden_gap_ff_bytes") else v)
                            for k, v in s.items()
                        }
                        for s in sections
                    ],
                },
                indent=2,
            )
        )
        return

    print(f"E140 Main Image: {args.main_bin}")
    print(f"SHA-256: {sha256} ({'STOCK MATCH' if sha256 == EXPECTED_MAIN_SHA256 else 'MODIFIED'})")
    print(f"Descriptor Table: {DESC_TABLE_ADDR:#x} | section_end: {SWITCH_ADDR:#x} | COPIED mask: {COPIED_MASK_ADDR:#x}\n")
    print(
        f"{'Sec':>3}  {'Start':>10}  {'LoadedEnd':>10}  {'DataEnd':>10}  "
        f"{'Tail(4B-aln)':>14}  {'NextStart':>10}  {'FORBIDDEN Gap':>14}"
    )
    print("-" * 86)
    tot_tail = 0
    for s in sections:
        tot_tail += s["usable_tail_bytes"]
        tail_str = f"{s['usable_tail_bytes']:>6} B"
        gap_str = f"{s['forbidden_gap_bytes']:>8} B"
        print(
            f"{s['id']:>3}  {s['start']:#010x}  {s['loaded_end']:#010x}  {s['data_end']:#010x}  "
            f"{tail_str:>14}  {s['next_start']:#010x}  {gap_str:>14}"
        )
    print("-" * 86)
    print(f"Total 4-byte-aligned proven free section-tail space: {tot_tail} bytes ({tot_tail / 1024:.2f} KiB)")
    print("\nUsable Section-Tail Ranges (SAFE for injected code/static data):")
    for s in sections:
        if s["usable_tail_bytes"] > 0:
            print(
                f"  sec {s['id']}: {s['tail_start_aligned']:#010x} .. {s['loaded_end']:#010x} "
                f"({s['usable_tail_bytes']} bytes, raw tail {s['tail_bytes']} B from {s['data_end']:#010x})"
            )


if __name__ == "__main__":
    main()
