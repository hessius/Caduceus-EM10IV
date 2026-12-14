"""Extend E140 Section 6 loaded_end by +64 KiB (0x6121c000 -> 0x6122c000).

Stock `section_end` (0x60045794) case 6 immediate at 0x600457cc returns
0x6121c000 (`fc cc 00 c0 21 61` -> `mov 0x6121c000, d0`). Raising this single
0x800-aligned word by 0x10000 bytes instructs `load_section(6)` (`0x600457f5`)
to copy an extra 64 KiB from the pure-0xFF Section 6 flash band below
Section 7 (`0x612c7000`), matching the camera-proven EXT11 technique from
caduceus-om3 / emudojo (`analysis/guess` on E140 until hardware probe).

A 16-byte sentinel header is written at 0x6121c000 (`E14S`) so runtime probes
or unit tests can verify Section 6's extended range was copied to RAM.
"""
from __future__ import annotations

import struct

SEC6_EXT_BASE = 0x6121C000
SEC6_EXT_END = 0x6122C000
SEC6_END_IMM_SITE = 0x600457CC


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    hk = cfg["hooks"]["sec6_end_imm"]
    site = int(hk["site"], 16)
    expect_hex = hk["stock_hex"]
    new_val = int(hk["ext_end"], 16)
    if site != SEC6_END_IMM_SITE or new_val != SEC6_EXT_END:
        raise RuntimeError(f"Unexpected sec6_end_imm config: {hk}")
    # DIAGNOSTIC only (feature_space_probe, port/docs/space_sources.md): load the rest of the Sec 6 gap
    # too (up to Section 7's start). Code/data placement rules are unchanged: the audit still treats only
    # 0x6121c000..0x6122c000 as Sec 6 extension space.
    load_end = int(helpers.get("sec6_ext_load_end", new_val))
    if load_end != new_val:
        if not (new_val < load_end <= 0x612C7000) or load_end & 0x7FF:
            raise RuntimeError(f"sec6_ext_load_end {load_end:#x} outside 0x6122c000..0x612c7000 or unaligned")
        new_val = load_end

    new_hex = struct.pack("<I", new_val).hex()
    sentinel = b"E14S" + struct.pack("<III", SEC6_EXT_END - SEC6_EXT_BASE, SEC6_EXT_END, 1)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": expect_hex,
            "new": new_hex,
            "why": (f"Extend Section 6 loaded_end 0x6121c000 -> 0x{new_val:08x} (+64 KiB)" if new_val == SEC6_EXT_END
                    else f"Extend Section 6 loaded_end 0x6121c000 -> 0x{new_val:08x} (DIAGNOSTIC space probe)"),
        },
        {
            "kind": "0x100",
            "addr": f"0x{SEC6_EXT_BASE:08x}",
            "expect": "ff" * len(sentinel),
            "new": sentinel.hex(),
            "why": f"Section 6 +64 KiB extension header sentinel @ 0x{SEC6_EXT_BASE:08x} (16 B)",
        },
    ]

    return {
        "name": "feature_sec6_ext",
        "edits": edits,
        "allowlisted_sites": [(site, site + 4)],
        "symbols": {
            "sec6_ext_base": hex(SEC6_EXT_BASE),
            "sec6_ext_end": hex(SEC6_EXT_END),
        },
    }
