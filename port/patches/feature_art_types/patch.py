"""Every ART type (= every look slot) in the quick menu (opt-in --art-types; port/docs/v0.5.2_probe_looks.md).

Looks sit on the 31 ART types. Stock leaves types out of the Picture Mode lists in two ways:
1. each type has a "shown" switch (sids 1050..1074, 1452, 1453, 352, 354, 359, 1460); the E-M10 IV has no menu for them, so
   a type that is off can't be brought back. Here every ART type counts as shown.
2. movie mode has one row per filter (25 rows, 0x61138998) instead of one per type (40 rows, 0x61138b8c). Here movie uses
   the 40-row table and its way of finding the current row.
Data edits and in-place operands in Sec 6, read by Sec 6 code: no gate, no free space. emulator-only.
"""
from __future__ import annotations

import struct

# ART dial list (sid 5095, builder 0x60de2705..): 31 x {u32 family, u32 switch sid, u32 type sid, u32 value}; switch 1 = always
# shown (cmp 1 at 0x60de2778 and 0x60de28b4)
STRIP, STRIP_N = 0x61137EDC, 31
# Picture Mode list (sid 111, builder 0x60dde062): 40 x {u32 value, u32 switch sid, u32 pm, u32 type, u32 callback}; rows
# 9..39 are ART. A callback replaces the switch (0x60dde360); 0x60c52ace is stock `mov 1,d0; retf [],0`
ROWS, ROW_FIRST, ROW_N = 0x61138B8C, 9, 40
RET_ONE, RET_ONE_CODE = 0x60C52ACE, "8001de0000"
MOVIE_SITES = (
    # mov 0x61138998,d0 -> mov 0x61138b8c,d0 (address operand only)
    (0x60DDE191, "98891361", "8c8b1361", "movie Picture Mode rows: per-filter table -> per-type table"),
    # mov 25,d0 -> mov 40,d0
    (0x60DDE197, "8019", "8028", "movie Picture Mode rows: 25 -> 40"),
    # mov (100,sp),d0; cmp 76,d0 -> bra 0x60dde3dc; nop; nop (d0 is reloaded there)
    (0x60DDE3B9, "5864a04c", "ca23cbcb", "movie current row: compare filter and type, as in P/A/S/M"),
)


def is_type_switch(sid: int) -> bool:
    return 1050 <= sid <= 1074 or sid in (1452, 1453, 352, 354, 359, 1460)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)

    def u32(addr: int) -> int:
        return struct.unpack_from("<I", main_dec, addr - base)[0]

    sites = list(MOVIE_SITES)
    for i in range(STRIP_N):
        at = STRIP + 16 * i + 4
        if not is_type_switch(u32(at)):
            raise RuntimeError(f"feature_art_types: {at:#x} is not an ART type switch")
        sites.append((at, struct.pack("<I", u32(at)).hex(), "01000000", f"ART dial list row {i}: always shown"))
    for i in range(ROW_FIRST, ROW_N):
        at = ROWS + 20 * i
        if not is_type_switch(u32(at + 4)):
            raise RuntimeError(f"feature_art_types: {at:#x} is not an ART type row")
        sites.append((at + 16, "00000000", struct.pack("<I", RET_ONE).hex(), f"Picture Mode list row {i}: always shown"))
    if main_dec[RET_ONE - base:RET_ONE - base + 5].hex() != RET_ONE_CODE:
        raise RuntimeError("feature_art_types: stock return-1 function not found")

    edits, allow = [], []
    for addr, expect, new, why in sites:
        n = len(expect) // 2
        if main_dec[addr - base:addr - base + n].hex() != expect:
            raise RuntimeError(f"feature_art_types: stock bytes at {addr:#x} differ")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": expect, "new": new, "why": why})
        allow.append((addr, addr + n))
    return {"name": "feature_art_types", "edits": edits, "allowlisted_sites": allow}
