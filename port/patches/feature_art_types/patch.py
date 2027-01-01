"""Every ART type (= every look slot) in the quick menu (opt-in --art-types; port/docs/v0.5.2_probe_looks.md).

Looks sit on the 31 ART types. Stock leaves types out of the Picture Mode lists in three ways:
1. each type has a "shown" switch (sids 1050..1074, 1452, 1453, 352, 354, 359, 1460); the E-M10 IV has no menu for them, so
   a type that is off can't be brought back. Here every ART type counts as shown.
2. movie mode has one row per filter (25 rows, 0x61138998) instead of one per type (40 rows, 0x61138b8c). Here movie uses
   the 40-row table and its way of finding the current row.
3. the second Picture Mode strip (sid 3544, builder 0x60ddfd50) has one row per filter, always the type used last. Here it
   walks the 40-row table too; its OK handler (0x60ddf530) already stores any {filter, type} pair.
In the ART dial position (sid 26 = 69..219) the list comes from a third table, 0x61139688, with the same switches.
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
# ART dial position (tables picked at 0x60ddcd81): 31 rows, same layout as ROWS
ART_ROWS, ART_ROW_N = 0x61139688, 31
# Strip list builder (sid 3544), in place. Stock frame: (8,sp) row, (16,sp) model, (20,sp) = &(72,sp), (24,sp) = &count,
# (4,sp)/d1 = value. New code per row (a3 = row of ROWS):
#   0x60ddfe5f: mov (8,sp),d0; udfu01 20,d0; mov d0,a3; add 0x61138b8c,a3; mov (8,a3),d0; cmp 20,d0; beq skip
#               mov (16,a3),d0; cmp 0,d0; bne show; call setting_manager; mov (a0),a2; mov (4,a3),d0; mov (20,sp),a1
#               mov (8,a2),a2; exthu d0; calls (a2); mov (72,sp),d0; cmp 0,d0; bne show; bra skip
#   0x60ddfeb5: skip (stock: count - 1, next row)
#   0x60ddfec0: show: mov (8,a3),d1; mov (12,a3),d0; asl 16,d0; or d0,d1; mov d1,(4,sp); bra 0x60ddfefc (stock: store value)
# pm 20 (e-Portrait) stays out as in stock: this strip has no label for it.
STRIP2_SITES = (
    (0x60DDFD68, "ddb129a1ff0004", "8028ca10cbcbcb", "strip list: row count 25 filters -> 40 types"),
    (0x60DDFE5F, 0x37, "5808f91414f1e3fcd38c8b1361f80308a014c844f80310a000c948dd9f28a1ff0004f008f803045d14f82a081cf0f2"
                       "5848a000c92eca21", "strip list: row from the per-type table"),
    (0x60DDFEC0, 0x0F, "f80708f8030cf8c010f2114604ca2f", "strip list: value = type << 16 | filter"),
)
# Its name tables give both types of a filter the same stock name; use the per-type names (which the look names hang on)
NAME_TABLES = (0x6114E0F0, 0x6114E834)
TYPE_NAMES = {8: 0xA75, 10: 0xA77, 12: 0xA79, 13: 0xA7B, 14: 0xA7E, 15: 0xA80, 17: 0xA82, 18: 0xA84, 19: 0xA86, 26: 0xA88,
              27: 0xA8B, 60: 0xD25}
# Its focused icons (0x6114d280, rows {type << 16 | filter, icon}): stock gives Bleach Bypass the small icons and has no row for
# Instant Film, so that look had no icon while selected. Use the icons of the other strip (0x6114cfd4); filter 62 is unused.
STRIP2_ICONS = (
    (0x6114D5A4, "3c00010003002a1c", "3c0001000300271c", "strip icon, focused: Bleach Bypass I, large"),
    (0x6114D5B0, "3c00020003002c1c", "3c0002000300281c", "strip icon, focused: Bleach Bypass II, large"),
    (0x6114D448, "3e00000003002c1c", "3f0000000300ca1c", "strip icon, focused: Instant Film (row of unused filter 62)"),
)
MOVIE_SITES = (
    # mov 0x61138998,d0 -> mov 0x61138b8c,d0 (address operand only)
    (0x60DDE191, "98891361", "8c8b1361", "movie Picture Mode rows: per-filter table -> per-type table"),
    # mov 25,d0 -> mov 40,d0
    (0x60DDE197, "8019", "8028", "movie Picture Mode rows: 25 -> 40"),
    # mov (100,sp),d0; cmp 76,d0 -> bra 0x60dde3dc; nop; nop (d0 is reloaded there)
    (0x60DDE3B9, "5864a04c", "ca23cbcb", "movie current row: compare filter and type, as in P/A/S/M"),
)

# ART quick menu (Live Control in the ART dial position): the look list is sid 280, stock builder 0x60ddf97b, one row per
# filter.  The builder's place holds two icon tables (one row per type, same look icons as the P/A/S/M strip) and
# art_strip.s: the ART dial list (0x60de270a) plus an action handler that stores the type and then runs the stock handler.
QM_BUILDER = 0x611383F4          # kind 0 table: {sid 280, builder}
QM_AREA, QM_END = 0x60DDF97B, 0x60DDFD23
QM_ICONS, QM_CODE = 0x60DDF97C, 0x60DDFC64
QM_REC = 0x6114FD10              # values strip record 0: {0, icons, icons current, rows, .., names (+36), rows (+40)}
QM_ICON_SRC = (0x6114CB18, 0x6114D0F4)   # rows keyed filter << 8 | type; the first is in ART dial list order
QM_NAMES = 0x61140C14            # ART dial names, keyed like the ART dial list
QM_ASM = (
    "cfb0f8fefc92f80a34f82e38faff9a2af81a34f83e38fccc86fcdd60f8124cdfb010cff0f8fef8928287fcc80c900000c80a"
    "fcc82b970000c941f8665a55f82264f314fcdfdc7e1361801ff8270cf195c80a231028ffc9f5ca21faff350077faff240088"
    "8d98faff682f82faff2400f8070cfaff110088ca09888d98faff522fdff018f8625a54f82264f350de0000cfa0f8fefcf803"
    "08fac8800cc81efb14e803f80b0cf102dd0f2aa1ff0004f008f00af80308f1e904f0f2dfa00c"
)


def quick_menu_sites(main_dec: bytes, base: int, u32) -> list:
    keys = [u32(STRIP + 16 * i + 12) for i in range(STRIP_N)]
    blob = bytearray(b"\xcb" * (QM_END - QM_AREA))
    order = [u32(QM_ICON_SRC[0] + 12 * i) for i in range(STRIP_N)]
    for key, src_key in zip(keys, order):
        if src_key & 0xFF != key % 1000 and src_key > 0xFF or (src_key > 0xFF) != (key >= 1000):
            raise RuntimeError("feature_art_types: strip icon row order differs")
    for t, src in enumerate(QM_ICON_SRC):
        rows = {u32(src + 12 * i): src + 12 * i for i in reversed(range(STRIP_N + 1))}
        for i, key in enumerate(keys):
            row = rows[order[i]]
            if u32(row + 4) & 0xFFFF != 3:
                raise RuntimeError(f"feature_art_types: {row:#x} is not an icon row")
            at = QM_ICONS - QM_AREA + 12 * (t * STRIP_N + i)
            blob[at:at + 12] = struct.pack("<3I", key, u32(row + 4), u32(row + 8))
    if [u32(QM_NAMES + 12 * i) for i in range(STRIP_N)] != keys:
        raise RuntimeError("feature_art_types: ART dial name rows differ")
    asm = bytes.fromhex(QM_ASM)
    if QM_CODE + len(asm) > QM_END or QM_ICONS + 24 * STRIP_N > QM_CODE:
        raise RuntimeError("feature_art_types: ART quick menu code does not fit")
    blob[QM_CODE - QM_AREA:QM_CODE - QM_AREA + len(asm)] = asm
    icons2 = QM_ICONS + 12 * STRIP_N

    def words(*w: int) -> str:
        return struct.pack(f"<{len(w)}I", *w).hex()

    return [
        (QM_AREA, QM_END - QM_AREA, bytes(blob).hex(), "ART quick menu: per-type icon tables, list builder, action handler"),
        (QM_BUILDER, words(280, QM_AREA), words(280, QM_CODE), "ART quick menu list (sid 280): one row per type"),
        (QM_REC + 4, words(0x61148F08, 0x61148FD4, 17), words(QM_ICONS, icons2, STRIP_N), "ART quick menu strip: per-type icons"),
        (QM_REC + 36, words(0x611490A0, 17), words(QM_NAMES, STRIP_N), "ART quick menu strip: per-type names"),
    ]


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
    for i in range(ART_ROW_N):
        at = ART_ROWS + 20 * i
        if not is_type_switch(u32(at + 4)) or u32(at) != u32(ROWS + 20 * (i + ROW_FIRST)):
            raise RuntimeError(f"feature_art_types: {at:#x} is not an ART type row")
        sites.append((at + 16, "00000000", struct.pack("<I", RET_ONE).hex(), f"ART dial position row {i}: always shown"))
    for addr, expect, new, why in (*STRIP2_SITES, *STRIP2_ICONS, *quick_menu_sites(main_dec, base, u32)):
        if isinstance(expect, int):
            expect = main_dec[addr - base:addr - base + expect].hex()
        sites.append((addr, expect, new, why))
    for table in NAME_TABLES:
        at = table
        while u32(at) >> 16 or u32(at) in (9, 11, 16):
            typ, pm = u32(at) >> 16, u32(at) & 0xFFFF
            if u32(at + 4) & 0xFFFF != 4:
                raise RuntimeError(f"feature_art_types: {at:#x} is not a name row")
            if typ:
                sites.append((at + 6, struct.pack("<H", u32(at + 4) >> 16).hex(), struct.pack("<H", TYPE_NAMES[pm] + typ - 1).hex(),
                              f"strip name {pm}/{typ}: per-type name"))
            at += 12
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
