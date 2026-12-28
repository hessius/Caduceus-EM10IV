"""#145 row 1: "Focus Ring" direction (sid 38) as a 6th row of Custom Menu A (data-only, `analysis/guess`/emulator-only).

Stock E140 has the whole setting (sid 38, key 0x8481, validator {0,1}, label/help/value records in both menu trees,
list-A item, column type (38,1)); only the Custom Menu A column list (mode 87) omits it. Same mechanism as the
camera-tested feature_min_ss D1 column edit (docs/v0.5.1_dormant_settings.md). Column record 0x611379f0 =
{u16 0, u16 count, u32 list ptr}; the stock list [65,1427,241,5009,81] is RAM .data (init image 0x602687b0), so the
new 6-entry list goes in a free 0xff Sec 6 ext window and the record is re-pointed there (count 5 -> 6).
"""
from __future__ import annotations

import struct

DATA_AT = 0x61229E00      # free Sec 6 ext window 0x61229e00..0x6122a000 (aspect_pano ends 0x61229d7c; halation_cpu from 0x6122a000)
DATA_LIMIT = 0x61229E10

COLREC = 0x611379F0
COL_RAM = 0x61FC14F0
DATA_DELTA = 0x61FC1664 - 0x60268924   # same .data RAM - flash-init delta as min_ss (checked)
COL_STOCK = [65, 1427, 241, 5009, 81]
SID = 38
LISTA = 0x61131F30 + 3 * 12   # list A item {0,38,0}
COLTYPE = 0x61146250          # {u16 38, u16 1}
ROW_TREES = (0x61144DC0, 0x61162400)
ROW_SZ, ROW_IDX = 36, 6


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    m = main_dec

    def stock(a, n):
        return bytes(m[a - base:a - base + n])

    def u16(a):
        return struct.unpack_from("<H", m, a - base)[0]

    if stock(COLREC, 8) != struct.pack("<HHI", 0, 5, COL_RAM):
        raise RuntimeError(f"focus_ring: Custom Menu A column record not stock: {stock(COLREC, 8).hex()}")
    if [u16(COL_RAM - DATA_DELTA + 2 * i) for i in range(5)] != COL_STOCK:
        raise RuntimeError("focus_ring: Custom Menu A list (.data init) not stock")
    if SID in COL_STOCK:
        raise RuntimeError("focus_ring: sid 38 already in the list")
    if stock(LISTA, 12) != struct.pack("<III", 0, SID, 0) and stock(LISTA, 12) != struct.pack("<III", 1, SID, 0):
        raise RuntimeError("focus_ring: list-A item for sid 38 not stock")
    if stock(COLTYPE, 4) != struct.pack("<HH", SID, 1):
        raise RuntimeError("focus_ring: column type (38,1) not stock")
    for t in ROW_TREES:
        if u16(t + ROW_IDX * ROW_SZ) != SID:
            raise RuntimeError(f"focus_ring: row-info record {t:#x}+6 is not sid 38")
    col = COL_STOCK + [SID]
    if "feature_lens_info" in helpers.get("selected_modules", ()):
        col = col + [5053]   # #145 row 3: feature_lens_info selects the longer list (this module owns the CM A record)
    if "feature_menu_a2" in helpers.get("selected_modules", ()):
        col = [s for s in col if s != 5053] + [1149]   # AF Limiter; the page holds seven rows, so Lens Info Settings goes to page I (feature_menu_a2)
    data = struct.pack(f"<{len(col)}H", *col)
    data += b"\0" * (-len(data) % 4)
    if DATA_AT + len(data) > DATA_LIMIT:
        raise RuntimeError("focus_ring: data overflows its window")
    if stock(DATA_AT, len(data)) != b"\xff" * len(data):
        raise RuntimeError("focus_ring: data range is not erased flash")
    edits = [
        {"kind": "0x100", "addr": f"0x{DATA_AT:08x}", "expect": stock(DATA_AT, len(data)).hex(), "new": data.hex(),
         "why": "focus_ring: Custom Menu A list [65,1427,241,5009,81,38" + "".join(f",{s}" for s in col[6:]) + "] (extended Sec 6)"},
        {"kind": "0x100", "addr": f"0x{COLREC + 2:08x}", "expect": stock(COLREC + 2, 6).hex(),
         "new": struct.pack("<HI", len(col), DATA_AT).hex(),
         "why": f"focus_ring: Custom Menu A column (mode 87) count 5 -> {len(col)}, list -> Sec 6 ext copy"},
    ]
    return {"name": "feature_focus_ring", "edits": edits, "allowlisted_sites": [(COLREC + 2, COLREC + 8)],
            "symbols": {"focus_ring_list": hex(DATA_AT)}}
