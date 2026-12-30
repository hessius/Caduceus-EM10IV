"""Second part of the Section 1 extension: 0x60220800..0x6023f800 (+124 KiB, build option --sec1-ext2, off by default).

feature_sec1_ext raises section_end(1) to the end of this part when this module is selected (one word, one owner).
The builder's `reloc1` allocator fills the first part as before and goes on here when a module no longer fits, so
modules that fit the first part keep their addresses.

Evidence: v0.5.0-probe-space showed the whole range loaded and executable on a camera (camera-tested 2026-12-15, two
checks, not known to be after heavy use). No build with features has used it. The two sentinels are part of the
self-test's checksums, so a self-test after heavy use checks both ends (port/docs/v0.5.4_space.md).
"""
from __future__ import annotations

import struct

LO, HI = 0x60220800, 0x6023F800     # 0x6023f800 = .data init blob read from flash by the reset head: never reach it


def sentinel(at: int) -> bytes:
    return b"E14T" + struct.pack("<III", HI - LO, HI, at)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    import section_gate as g
    base = int(cfg["stock"]["main_base"], 16)
    if (LO, HI) != g.SEC1_EXT2 or LO != g.SEC1_EXT[1] or HI != int(cfg["hooks"]["sec1_end_imm"]["ext2_end"], 16):
        raise RuntimeError("feature_sec1_ext2: range differs from section_gate / e140.json")
    if "feature_sec1_ext" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_sec1_ext2: needs feature_sec1_ext")
    if set(main_dec[LO - base:HI - base]) != {0xFF}:
        raise RuntimeError("feature_sec1_ext2: range is not erased flash")
    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * 16, "new": sentinel(at).hex(),
              "why": f"Section 1 extension, part 2: sentinel @ 0x{at:08x} (16 B)"} for at in (LO, HI - 16)]
    return {"name": "feature_sec1_ext2", "edits": edits, "allowlisted_sites": [],
            "symbols": {"sec1_ext2_base": hex(LO), "sec1_ext2_end": hex(HI)}}
