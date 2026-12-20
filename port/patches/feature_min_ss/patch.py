"""Tier 0 (#101): Auto ISO "Lowest S/S Setting" row in Custom Menu D1, via the stock menu tables.

Port of the camera-tested E-P7 recipe (refs/caduceus-ep7/docs/MIN_SHUTTER.md, test m4 / v0.30), with
every table re-located on E140 v1.1 by its shape (port/docs/tier0_lowest_ss.md §8). No renderer
hook and no new code path: data edits plus one in-place rewrite of the AE record builder.

Stock E140 has the whole feature, hidden: sids 1146 (on/off) / 1147 (Tv, APEX x 256), the AE record
builder that reads them, and the "Lowest S/S Setting" picker screen (group-8 state 0x1a6). The
Custom Menu D1 page simply never lists a row for it. This module:

  * D1 column (mode 93, record 0x61137a10): count 4 -> 5, list -> [273, 112, 1147, 143, 35]
    (adds the row under ISO-Auto Set). The stock list lives in RAM .data, so the copy goes in our
    data block.
  * Row info (label / help / value labels by sid), both menu trees: the 8-record array of entry
    {id 0xcff, n 8} is copied with its unused 8th record (239) replaced by the sid-1147 record.
  * OK on row 1147 -> state 0x1a6: both OK tables of Custom Menu kinds 0x4b / 0x4c are copied with
    {1, 1147, 0, 0, 8, 0x1a6, 0} appended.
  * Value encoding. Unlike E-P7 (stock 1147 = 0), the E140 stock default of 1147 is 2048 (1/250;
    `om-emu` fresh NVRAM), and every camera already holds it because no stock screen reaches 1147.
    So stored 2048 = "Auto" and stored 0 (Tv 0 = 1 s, dropped) = 1/250:
      - sid 1147 validator: the stock list from value 0 on (40 values), with the 0 and 2048 slots
        swapped in place -> picker order Auto, 1/1.3 .. 1/200, 1/250 (=0), 1/320 .. 1/8000;
      - stock picker labels: value 2048 -> string 71 "Auto", value 0 -> the stock "1/250" text;
      - AE record builder 0x60433f64..0x60433f90 (in place, 44 B):
        v = 1147; +30 = v == 2048 ? 0x7eee : (v == 0 ? 2048 : v). 1146 is no longer read.
    A flashed camera keeps 1147 = 2048 -> Auto = stock. Stock firmware still gates on 1146 (still 0),
    so a stock restore is stock whatever 1147 holds.

Data block: extended Section 6 at 0x61229000 (needs feature_sec6_ext). It is read only by menu code
long after boot; no hook jumps into it.
"""
from __future__ import annotations

import struct

DATA_AT = 0x61229000
DATA_LIMIT = 0x61229600   # 0x61229600..0x61229e00 is feature_aspect_pano's (SCP aspect tile, docs/xpan_scp_tile.md)

SID_TV = 1147
STR_LABEL, STR_HELP, STR_AUTO = 3067, 3068, 71

# Custom Menu D1 column (mode 93): record {u16 key 0, u16 count, u32 RAM .data list}
COLREC, COL_STOCK = 0x61137A10, [273, 112, 143, 35]
DATA_DELTA = 0x61FC1664 - 0x60268924  # E140 .data RAM - flash init image (checked below)
LAST_SID = 112  # ISO-Auto Set; the new row goes right after it

# Row-info entries {u16 id, u16 n, label 8 B, u32 rows, u32 X}, one per menu tree; rows are 36-B records
PAGE_ENTRIES = [(0x61146044, 0x61142950), (0x61163624, 0x6115E618)]
PAGE_ID, PAGE_N, ROW_SZ = 0xCFF, 8, 36
ROWS_STOCK = [143, 173, 273, 64, 35, 141, 112, 239]  # tree 1 order; 8th record (239) is not drawn in D1

# Custom Menu kinds {kind, 4, mode, items, n, ok1, n1, ok2, n2}
KINDS = [(0x611333F4, 0x4B, 93), (0x61133418, 0x4C, 94)]
OKT = [(0x6112FA94, 8), (0x6112FB54, 7)]
ITEMS, ITEMS_N = 0x61132044, 10

STATE_TABLE_ENTRY = 0x6117F784  # {0x1a6, type 5, sid 1147, viewer 0x19, label idx 0x71, 0}
PICK_STATE, PICK_IDX, PICK_N = 0x1A6, 0x71, 55
PICK_ENTRY = 0x611BDEFC  # viewer label table entry {idx, title ptr, n, labels, ...}

AUTO_V, SWAP_V = 2048, 0  # stored 2048 (stock default) = Auto; stored 0 = 1/250

VREC = 0x604D3F24  # validator record 1028 (sid 1147): +4 list, +12 u16 bytes
VLIST, VLIST_N, V_FROM = 0x604CEA8C, 55, 15  # index 15 = value 0

BLD, BLD_END = 0x60433F64, 0x60433F90  # ends at the stock `movhu d0,(30,a3)`
BLD_STOCK = ("2c5153fca068f5296204dd01aac2ffc00c14a000c9072cee7eca13"
             "2c6a53fca06cf5296204dde6a9c2ffc00c")
PROP_GET = 0x6005E96F
PROP_HANDLE_1147 = 0x6229F56C


def _u16(m, base, a):
    return struct.unpack_from("<H", m, a - base)[0]


def _u32(m, base, a):
    return struct.unpack_from("<I", m, a - base)[0]


def _s32(m, base, a):
    return struct.unpack_from("<i", m, a - base)[0]


def _s16(m, base, a):
    return struct.unpack_from("<h", m, a - base)[0]


BUILDER_ASM = """
    .text
    .global _start
_start:
    .rept {pad}
    nop
    .endr
    mov 0x536a,d0                 /* key of sid 1147 */
    mov (PROP_HANDLE_1147),a0     /* its stock registry handle */
    clr d1
    call PROP_GET,[d2,d3],12
    exthu d0
    cmp 0,d0
    bne 1f
    mov 2048,d0                   /* stored 0 = 1/250 */
    bra 2f
1:  cmp 2048,d0
    bne 2f
    mov 0x7eee,d0                 /* stored 2048 = Auto: AE unset value (stock limit) */
2:
"""


def builder_code(helpers: dict) -> bytes:
    """v = 1147; d0 = v == 2048 ? 0x7eee : (v == 0 ? 2048 : v), ending exactly at BLD_END."""
    syms = {"PROP_GET": PROP_GET, "PROP_HANDLE_1147": PROP_HANDLE_1147}
    probe, _ = helpers["assemble_asm"](BUILDER_ASM.format(pad=0), BLD, syms, audit=False)
    pad = (BLD_END - BLD) - len(probe)
    if pad < 0:
        raise RuntimeError(f"min_ss builder is {len(probe)} B, block is {BLD_END - BLD} B")
    code, _ = helpers["assemble_asm"](BUILDER_ASM.format(pad=pad), BLD, syms)
    if len(code) != BLD_END - BLD:
        raise RuntimeError(f"min_ss builder assembled to {len(code)} B")
    return code


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    m = main_dec
    u16 = lambda a: _u16(m, base, a)  # noqa: E731
    u32 = lambda a: _u32(m, base, a)  # noqa: E731

    def stock(a, n):
        return bytes(m[a - base:a - base + n])

    # ---- verify every stock source (fail closed) ----
    if stock(BLD, BLD_END - BLD).hex() != BLD_STOCK:
        raise RuntimeError("min_ss: AE record builder not stock")
    st = [u32(STATE_TABLE_ENTRY + 4 * q) for q in range(6)]
    if st != [PICK_STATE, 5, SID_TV, 0x19, PICK_IDX, 0]:
        raise RuntimeError(f"min_ss: picker state record not stock: {st}")
    if u32(PICK_ENTRY) != PICK_IDX or u32(PICK_ENTRY + 8) != PICK_N:
        raise RuntimeError("min_ss: picker label entry not stock")
    title = u32(PICK_ENTRY + 4)
    if u16(title) != 4 or u16(title + 2) != STR_LABEL:
        raise RuntimeError("min_ss: picker title is not string 3067")
    pick_cond = u32(title + 4)
    pick_labels = u32(PICK_ENTRY + 12)
    lab = {}
    for j in range(PICK_N):
        a = pick_labels + 12 * j
        if u16(a + 4) != 5:
            raise RuntimeError("min_ss: picker labels are not kind-5 texts")
        lab[_s32(m, base, a)] = (a, u32(a + 8))
    if u32(VREC) & 0xFFFF != SID_TV or u32(VREC + 4) != VLIST or u16(VREC + 12) != 2 * VLIST_N or u16(VREC + 14) != 2:
        raise RuntimeError("min_ss: validator record for sid 1147 not stock")
    vals = [_s16(m, base, VLIST + 2 * i) for i in range(V_FROM, VLIST_N)]
    if len(vals) != 40 or vals[0] != SWAP_V or vals[1] != 85 or vals[-1] != 3328 or not set(vals) <= set(lab):
        raise RuntimeError(f"min_ss: sid 1147 value list not stock: {vals[:3]}..{vals[-1:]}")
    i_auto = vals.index(AUTO_V)
    new_vals = list(vals)
    new_vals[0], new_vals[i_auto] = AUTO_V, SWAP_V  # Auto first; 0 takes 1/250's place
    if u16(COLREC) != 0 or u16(COLREC + 2) != len(COL_STOCK):
        raise RuntimeError("min_ss: D1 column record not stock")
    col_ram = u32(COLREC + 4)
    if [u16(col_ram - DATA_DELTA + 2 * i) for i in range(len(COL_STOCK))] != COL_STOCK:
        raise RuntimeError("min_ss: D1 column list (.data init) not stock")
    for kaddr, kind, mode in KINDS:
        w = [u32(kaddr + 4 * q) for q in range(9)]
        if w != [kind, 4, mode, ITEMS, ITEMS_N, OKT[0][0], OKT[0][1], OKT[1][0], OKT[1][1]]:
            raise RuntimeError(f"min_ss: Custom Menu kind {kind:#x} not stock: {[hex(x) for x in w]}")
    for ptr, n in OKT:
        for j in range(n):
            if u16(ptr + 24 * j + 4) == SID_TV:
                raise RuntimeError("min_ss: OK table already routes 1147")
        if not any(u16(ptr + 24 * j + 4) == LAST_SID and u32(ptr + 24 * j + 16) == 0x45 for j in range(n)):
            raise RuntimeError("min_ss: OK table does not route ISO-Auto Set to 0x45")
    for entry, cond in PAGE_ENTRIES:
        if u16(entry) != PAGE_ID or u16(entry + 2) != PAGE_N or u32(entry + 8) != cond:
            raise RuntimeError(f"min_ss: row-info entry {entry:#x} not stock")
        rows = u32(entry + 12)
        sids = [u16(rows + ROW_SZ * k) for k in range(PAGE_N)]
        if sorted(sids) != sorted(ROWS_STOCK) or sids[-1] != 239 or SID_TV in sids:
            raise RuntimeError(f"min_ss: row-info records at {rows:#x} not stock: {sids}")

    # ---- data block ----
    out = bytearray()
    lay = {}

    def here():
        return DATA_AT + len(out)

    lay["list"] = here()
    for v in new_vals:
        if v == AUTO_V:
            out += struct.pack("<iHHI", v, 4, STR_AUTO, PAGE_ENTRIES[0][1])
        elif v == SWAP_V:
            out += struct.pack("<iHHI", v, 5, 0, lab[AUTO_V][1])  # stored 0 reads "1/250"
        else:
            out += struct.pack("<iHHI", v, 5, 0, lab[v][1])
    lay["ok"] = []
    for ptr, n in OKT:
        lay["ok"].append(here())
        out += stock(ptr, 24 * n) + struct.pack("<IHHIIII", 1, SID_TV, 0, 0, 8, PICK_STATE, 0)
    lay["rows"] = []
    for entry, cond in PAGE_ENTRIES:
        rows = u32(entry + 12)
        lay["rows"].append(here())
        out += stock(rows, ROW_SZ * (PAGE_N - 1))
        out += struct.pack("<HHIHHIHHIIII", SID_TV, 40, 40, 4, STR_LABEL, cond, 4, STR_HELP, cond,
                           lay["list"], 0, lay["list"])
    col = COL_STOCK[:COL_STOCK.index(LAST_SID) + 1] + [SID_TV] + COL_STOCK[COL_STOCK.index(LAST_SID) + 1:]
    if "feature_ev_iso_step" in helpers.get("selected_modules", ()):
        # #145 row 2: EV Step (64) before ISO-Auto Set -> [273,64,112,1147,143,35]; ISO Step (141) left out: no reader seen in om-emu
        # (this module owns the D1 column record; feature_ev_iso_step only selects the longer list)
        col = [273, 64, 112, SID_TV, 143, 35]
    lay["col"] = here()
    out += struct.pack(f"<{len(col)}H", *col)
    out += b"\0" * (-len(out) % 4)
    if DATA_AT + len(out) > DATA_LIMIT:
        raise RuntimeError(f"min_ss: data block {len(out)} B overflows {DATA_LIMIT:#x}")
    if stock(DATA_AT, len(out)) != b"\xff" * len(out):
        raise RuntimeError("min_ss: data block range is not erased flash")

    edits, allow = [], []

    def put(addr, new, why, *, tail=False):
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock(addr, len(new)).hex(),
                      "new": new.hex(), "why": "min_ss: " + why})
        if not tail:
            allow.append((addr, addr + len(new)))

    put(DATA_AT, bytes(out), f"data ({len(out)} B, extended Sec 6): 1147 value labels (40), 2 OK tables + "
        "1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list",
        tail=True)
    put(COLREC + 2, struct.pack("<HI", len(col), lay["col"]),
        f"D1 (Exp/ISO/BULB) column: count 4 -> {len(col)}, list -> {col}")
    for (entry, _), rows in zip(PAGE_ENTRIES, lay["rows"]):
        put(entry + 12, struct.pack("<I", rows), f"row-info entry {entry:#x} rows -> copy (239 -> Lowest S/S)")
    for kaddr, kind, _ in KINDS:
        put(kaddr + 20, struct.pack("<IIII", lay["ok"][0], OKT[0][1] + 1, lay["ok"][1], OKT[1][1] + 1),
            f"Custom Menu kind {kind:#x} OK tables -> copies + row 1147 -> state 0x1a6 (stock picker)")
    put(lab[AUTO_V][0] + 4, struct.pack("<HHI", 4, STR_AUTO, pick_cond),
        "stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 \"Auto\"")
    put(lab[SWAP_V][0] + 4, struct.pack("<HHI", 5, 0, lab[AUTO_V][1]),
        "stock Lowest S/S picker: label of value 0 (\"1''\") -> the stock \"1/250\" text")
    put(VREC + 4, struct.pack("<I", VLIST + 2 * V_FROM), "sid 1147 validator list -> stock list from value 0")
    put(VREC + 12, struct.pack("<H", 2 * (VLIST_N - V_FROM)), "sid 1147 validator bytes 110 -> 80 (40 values)")
    put(VLIST + 2 * V_FROM, struct.pack("<h", AUTO_V), "sid 1147 value list: slot of 0 -> 2048 (Auto first)")
    put(VLIST + 2 * (V_FROM + i_auto), struct.pack("<h", SWAP_V), "sid 1147 value list: slot of 2048 -> 0 (= 1/250)")
    code = builder_code(helpers)
    put(BLD, code, "AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read")

    syms = {"min_ss_data": hex(DATA_AT), "min_ss_list": hex(lay["list"]), "min_ss_col": hex(lay["col"]),
            "min_ss_ok1": hex(lay["ok"][0]), "min_ss_ok2": hex(lay["ok"][1]),
            "min_ss_rows1": hex(lay["rows"][0]), "min_ss_rows2": hex(lay["rows"][1])}
    return {"name": "feature_min_ss", "edits": edits, "allowlisted_sites": allow, "symbols": syms}
