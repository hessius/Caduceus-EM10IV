"""Extend E140 Section 1 loaded_end by +64 KiB (0x60210800 -> 0x60220800).

Same mechanism as feature_sec6_ext: `section_end` (0x60045794) case 1 returns the immediate at 0x600457ac;
`load_section(1)` (0x600457f5) copies [0x600d7800, section_end(1)) in one call, before Section 2 is copied.
The new range is erased flash (0xFF) in the stock image; hard ceiling 0x6023f800 (.data init blob flash source).

Evidence: static = analysis/guess (port/docs/v0.5.2_sec1_ext_probe.md). v0.5.0-probe-space showed the full
0x60210800..0x6023f800 intact and executable on a camera (camera-tested, one boot, two checks). v0.5.2-probe1 booted
with this +64 KiB intact and called early (camera-tested 2026-12-21; Wi-Fi not tested).

The range counts as Section 1 (section_gate.SECTION_EXTS): sites in Sec 1..9 may call it directly, resident code
below 0x600d7800 may not. A 16-byte sentinel (`E14S`) sits at 0x60210800.
"""
from __future__ import annotations

import struct

SEC1_EXT_BASE = 0x60210800
SEC1_EXT_END = 0x60220800
SEC1_EXT_CEILING = 0x6023F800      # .data init blob 1 (flash source read by the reset head): never reach it
SEC1_END_IMM_SITE = 0x600457AC


def sentinel() -> bytes:
    return b"E14S" + struct.pack("<III", SEC1_EXT_END - SEC1_EXT_BASE, SEC1_EXT_END, 1)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    hk = cfg["hooks"]["sec1_end_imm"]
    site = int(hk["site"], 16)
    end = int(hk["ext_end"], 16)
    base = int(cfg["stock"]["main_base"], 16)
    if site != SEC1_END_IMM_SITE or end != SEC1_EXT_END or end & 0x7FF or end > SEC1_EXT_CEILING:
        raise RuntimeError(f"Unexpected sec1_end_imm config: {hk}")
    if bytes(main_dec[site - 2 - base:site - base]) != b"\xfc\xcc":
        raise RuntimeError("feature_sec1_ext: section_end(1) is not a mov imm32,d0")
    if "feature_sec1_ext2" in helpers.get("selected_modules", ()):   # same word, one owner: that module's end wins
        end = int(hk["ext2_end"], 16)
        if end != SEC1_EXT_CEILING:
            raise RuntimeError(f"Unexpected sec1_end_imm config: {hk}")
    if set(main_dec[SEC1_EXT_BASE - base:end - base]) != {0xFF}:
        raise RuntimeError("feature_sec1_ext: extension range is not erased flash")
    mark = sentinel()
    return {
        "name": "feature_sec1_ext",
        "edits": [
            {"kind": "0x100", "addr": f"0x{site:08x}", "expect": hk["stock_hex"], "new": struct.pack("<I", end).hex(),
             "why": f"Extend Section 1 loaded_end 0x60210800 -> 0x{end:08x} (+{(end - SEC1_EXT_BASE) >> 10} KiB)"},
            {"kind": "0x100", "addr": f"0x{SEC1_EXT_BASE:08x}", "expect": "ff" * len(mark), "new": mark.hex(),
             "why": f"Section 1 +64 KiB extension header sentinel @ 0x{SEC1_EXT_BASE:08x} (16 B)"},
        ],
        "allowlisted_sites": [(site, site + 4)],
        "symbols": {"sec1_ext_base": hex(SEC1_EXT_BASE), "sec1_ext_end": hex(end)},
    }
