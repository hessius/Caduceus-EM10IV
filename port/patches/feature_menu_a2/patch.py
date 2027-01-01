"""Custom Menu page A2: AF/MF rows that the firmware has but lists on no page, and "Drive Mode Customization"; page A becomes A1.

After the E-P7's patches/menu_a2, patches/rls_page and patches/drive_menu (piratenpanda, caduceus-ep7, Apache-2.0); every table was found again in
the E140 image. The stock firmware has a node "A2. AF/MF" (page 5072) in both menu trees that nothing opens, and six pages,
screens (14, 35) .. (14, 40), with the settings of the drive modes, that nothing opens either. The E-P7 gave A2 the entries of
page 5076 "H. EVF"; this body uses that page. Here A2 takes the entries of page 3333, a second name of the EVF page (2CNL kind 88,
column mode 105) that the Custom Menu tab does not list, and what is missing is added in copies of the tables in the Sec 1 ext.
Data only, except one 8-byte case of the function that opens a page and four in-place edits of the two value drawers.
"""
from __future__ import annotations

import importlib.util
import struct
from pathlib import Path

A, A2, DONOR = 3324, 5072, 3333                # page ids
KIND, MODE = 88, 105                           # the donor's 2CNL kind and column mode
ROW = 5081                                     # new row id: in no menu table, nor in the grey-out conditions (0x60ad0b34..)
STR_A, STR_A1, STR_A2 = 528, 2927, 2928        # "A. AF/MF", "A1. AF/MF", "A2. AF/MF"
UTIL_REC, UTIL_LIST = 0x61137A40, 0x61FC1CDA   # page I's row record {u16 0, u16 5, u32 list (RAM)}; its lists and records have row 5053 already
DATA_DELTA = 0x61FC1664 - 0x60268924           # .data RAM - its image, as in feature_focus_ring
CHOICE = ((0x61135EA0, (183, 10, 0x61134958, 0x61134958)), (0x61135EB0, (184, 2, 0x61134970, 0x61134970)))   # AF Limiter's distance editor
ROW_RP = 5085                                   # new row id of Release Priority
ROWS_A = (1101, 598, 1039, 1303, 570)          # page A's records that no page lists: AF Scanner, C-AF Lock, MF Clutch, Preset MF distance, AF Area Pointer
BULB, BULB_PAGE, BULB_KIND, BULB_REC, BULB_LIST = 169, 5068, 76, 0x61137A18, 0x61FC166C   # Bulb/Time Focusing, a record of page A too: goes to the page of the Bulb/Time rows
BULB_NODES = (0x61146058, 0x61163638)          # that page's nodes, as NODES
LISTS_A = ((598, 1039), {1101: 40, 1303: 344, 570: 39})   # .. those with a list of values, those that open screen (8, n)
RP_LABEL = b"Release Priority\0"
RP_HELP = b"Release the shutter before\r\nthe camera has focused,\r\nin S-AF and in C-AF\0"
RP_ROWS = ((79, 0xDE), (80, 0xDD))             # "Rls Priority S", "Rls Priority C"
RP_KIND, RP_MODE, RP_KEY, RP_SCREEN = 37, 110, 24, 0x6117FA24   # the third stock drive page, not reachable: 2CNL kind, column mode, item key, screen
RP_MODE_REC = 0x61137230                       # {u32 110, u32 list, u16 n}
RP_DRAW = 0x60E8226D                           # value routine of item key 24 (viewer 49): it only knows the stock drive rows
COND = (0x60AD1D40, (578, 0x60AD07F6, 25), 0x60AD14B8)   # grey-out conditions of row 578 (AF Focus Adj.), which no page lists; those of setting 80
# AF mode 9, "Preset MF": the firmware has its name, its button function (0x60821990) and the lens drive to the distance, but the lists
# of what an AF mode setting takes end at 5 (C-AF+TR). Records {u16 sid, u16 0x80, u32 list, u32 values, u16 bytes, u16 64, u16 0x600}; a list
# entry holds the parts of a mode: {S-AF 0 / MF 1 / C-AF 2, +MF, +TR, preset}. That mode 9 is MF with the preset part works on the camera (local build 0.8.0B).
AF_MODES = {25: 0x604CF0F0, 290: 0x604CF104, 291: 0x604CF118, 537: 0x604CF5A0, 540: 0x604CF5B4}
AF_SAVED = {1641: 0x604CFB04}                  # the mode to go back to
AF_VALUES, AF_PRESET = (0, 1, 2, 3, 5), 9
AF_PARTS = ((0, 0, 0, 0), (2, 0, 0, 0), (1, 0, 0, 0), (0, 1, 0, 0), (2, 0, 1, 0))
# Tables {u32 AF mode, picture ..} with a row for mode 9 whose picture this body does not have (bitmaps 6372, 6670). The 12-byte rows
# {mode, u16 3, u16 bitmap, strings} get ours, "Pre" above "MF" (icons.py): the AF mode list, large under the cursor. The others
# number a list of pictures that has none; they get the picture of MF (mode 2).
AF_ICONS = {16: (0x61157DB4,),
            12: (0x6114B64C, 0x6114B694, 0x6114B730, 0x6114B778, 0x6115B5FC, 0x6115B644, 0x6115B9BC, 0x6115BA04)}
PRE_ICON = {6372: 0x7E18, 6670: 0x7E19}         # small, large: icons.PRE_RID ..
PRE_WIDGETS = ((0x61049070, 0x61048310), (0x61077708, 0x610740E8), (0x6107EDDC, 0x6107B27C), (0x610D5154, 0x610D41AC))   # .. live view and others: {u8 2, u8 n, u16 0, list ->, next ->}, the word with n before; their lists end after C-AF+TR
# The Super Control Panel's AF mode tile: table 0x611527B0 gives mode 9 the sixth picture of a list that ends after five, so the tile kept
# showing S-AF (camera-tested 2026-12-29). Widget as in PRE_WIDGETS; sixth picture icons.preset_mf_panel.
SCP_WIDGET, SCP_LIST, SCP_PICS, SCP_RID = 0x6108B26C, 0x61087E98, (5948, 5947, 5946, 5945, 5944), 0x7E1A
PRE_LISTS = (0x610456A8, 0x61046A20)            # live view (screen, viewfinder): the list of pictures, entry 7 = bitmap 6372
# Only one place loads that text number. 2f 4b 0c at 0x60dd1d74 (inside a call) and 2d 4b 0c at 0x60e35f4c (a branch and the next instruction) are not
# it (docs/pro_capture.md): changing them sends the camera into unloaded code.
FOCUS_HELP = ((0x60DF692A, 0x2C),), 3147   # mov 3147,d0: help line of the screen that takes the distance from the lens: "@A0B3@ to update distance"; ours, labels.FOCUS_HELP (id labels.FOCUS_ID)
LABEL, HELP = b"Drive Mode Customization\0", b"Frame rate and frame limit\r\nof the sequential and\r\nPro Capture modes\0"

TAB_REC, TAB_LIST = 0x61137968, 0x611378F4     # {u16 0, u16 n, u32 list}
TAB = (3324, 3325, 3326, 5067, 3327, 5068, 3328, 3329, 3330, 5076, 3332)
TRANS_TAB = (0x6112EDD4 + 48, 0x6112EEF4 + 48)      # the donor's transitions in the tab's lists B and C
CASES, CASE_RET, OPEN_PAGE = 0x61134100, 0x60DD5F85, 0x60DD5F7F   # 16 x {u32 page - 3323, u32 target}, hashed by & 15
PAGE_KIND = 0x6113E96C                         # {donor, 88, 0}
PAGE_TITLE = 0x6115FED8                        # {donor, 0, 4, string, strings}
TITLE_COUNT = 0x60E08187                       # cmp 11,d3: the title search ends before that entry, the twelfth
TITLE_A = (0x6115FE5A, 0x61145FD2, 0x611635B2)      # page A's title: title table, both trees
NODES = ((0x61145FE0, 0x61142950, 0x61144DC0), (0x611635C0, 0x6115E618, 0x61162400))   # A2's node {id, n, 4, string, strings, rows, 0}
PAGE_MODE = (0x61163756, 11, 4, (0x60E08B5D,), (0x60E08B72,))          # {page, column mode}: table, n, size, address / count sites
PAGE_ICON = (0x61163782, 11, 6, (0x60E08D32, 0x60E08D7C), (0x60E08D6C, 0x60E08D92))   # {page, icon if open, icon if not}
PAGE_ICON8 = (0x61146170, 14, 8, (0x60DEE6C2, 0x60DEE8DB), (0x60DEE6F3, 0x60DEE8F3))  # {page, icon, icon, icon}
MODE_REC = 0x61137AA0                          # {u16 105, u16 1, u32 row record}
KIND_A = 0x61133364                            # page A's 2CNL record
KIND_TAB = 0x61132458                          # 2CNL records {kind, type, mode, list A, n, list B, n, list C, n}, kinds 35 .. 40 first
# Icon strip: 8 places, each with a list of 11 {0xffff, 7, 7, bitmap} for the open page, the others and the page under the cursor, in
# two layouts, 200 B a place. The strip shows the tab eight pages at a time, so places 1 and 2 hold pages 1, 2 (A1, A2) and 9, 10,
# whose icon numbers are others; number 1 is free to mean another picture in each place.
STRIP = ((0x60FC4CD4, 7256, 4773, 4774), (0x60FC5314, 7234, 0x7E14, 0x7E15), (0x60FC5954, 7231, 0x7E16, 0x7E17),
         (0x60FF9B98, 7234, 4773, 4774), (0x60FF9558, 7234, 0x7E14, 0x7E15), (0x60FF8E50, 7231, 0x7E16, 0x7E17))

SCREEN, KEY, FIRST = 35, 26, 22                # the drive page: screen (14, 35) = 2CNL kind 35, item key it takes, item key of its title
SCREEN_REC = 0x6117F9DC                        # {35, 21, 35, 49, item key 22, 0}
ROWS_REC, ROWS_LIST = 0x61137218, 0x611371F2   # {u32 108, u32 list, u16 n}
ROWS = (429, 1171, 430, 1173, 768, 1167, 769, 1169, 1159, 1165, 1161, 1160, 1166, 1163)      # the six row lists, one after another
RECORDS = (429, 1171, 430, 1173, 769, 1169, 768, 1167, 1159, 1165, 1161, 1160, 1166, 1163)   # list A entries and item records
LIST_A = 0x611323B0
LIMITERS = ((0x6112CB6C, 4), (0x6112ECCC, 2))  # the six limiters' transitions
ITEMS = ((0x611A4760, 0x6119F834, 0x611994C4), (0x611B13F8, 0x611AC46C, 0x611A6084))   # item key 22's entry, the records, strings; both trees
NAMES = {429: 0x439, 430: 0x435, 769: 0xA04, 768: 0xA05, 1159: 0xC46, 1160: 0xC45}   # Max fps rows: the drive modes' names
ROW_KEYS = (0x611A58E4, 0x611B2584)           # {u16 27, u16 1166, u32 1166}
CODE = ((0x60E7DA2C, "5c0cfad00a07f060a01ac96d", "f8bc16f8ec02c975cbcbcbcb", "Pro Capture numbers: L's or H's by the row, not by the page"),
        (0x60E7DBBC, "dff02c", "ca6ecb", "a row of the other modes draws its plain value"),
        # the same drawer for the second menu tree
        (0x60E806AE, "5c1cfad0ea04f060a01ac805cce700", "f8bc26f8ec02c809ccf200cbcbcbcb", "Pro Capture numbers (2): L's or H's by the row"),
        (0x60E80965, "c905", "c908", "a row of the other modes draws its plain value (2)"))
EDITORS = ((0x6117D3B4, (440, 13, 62, 86, 3, 0), 0x6117DC3C, (44, 13, 54, 97, 2, 0)),
           (0x6117D3CC, (441, 13, 63, 87, 7, 0), 0x6117DC54, (45, 13, 55, 97, 4, 0)))   # the Pro Capture limiters' number screens
OWN = {87: b"8.7\0", 63: b"6.3\0"}             # stored values without a label
# Max fps values offered, tenths; the validator record {u16 sid, u16 0x80, u32 list, u32 0, u16 bytes, u16 2} names what a setting takes
FPS = {1159: (0x604D3F74, (100, 150, 180), (10, 20, 30, 40, 50, 60, 70, 80, 90, 100)),
       1160: (0x604D3F88, (150, 200, 300, 600), (50, 60, 70, 80, 90, 100, 110, 150)),
       430: (0x604D0CE8, (100, 110, 120, 130, 140, 150), (40, 50, 60, 70, 80, 87)),
       768: (0x604D0CFC, (10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 180),
             (10, 20, 30, 40, 50, 60, 63, 70, 80, 90, 100, 150))}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_small_target" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_menu_a2: needs layout v2, feature_sec1_ext and feature_small_target (page icons)")
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []

    def stock(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base:addr - base + n])

    def u(fmt: str, addr: int) -> tuple:
        return struct.unpack("<" + fmt, stock(addr, struct.calcsize("<" + fmt)))

    def need(ok: bool, what: str) -> None:
        if not ok:
            raise RuntimeError(f"feature_menu_a2: {what}: not as studied")

    def put(addr: int, old: bytes, new: bytes, why: str) -> None:
        need(stock(addr, len(old)) == old and len(old) == len(new), f"{why} @{addr:#x} ({stock(addr, len(old)).hex()})")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": old.hex(), "new": new.hex(), "why": f"menu_a2: {why}"})
        allow.append((addr, addr + len(old)))

    def pack(addr: int, fmt: str, old: tuple, new: tuple, why: str) -> None:
        put(addr, struct.pack("<" + fmt, *old), struct.pack("<" + fmt, *new), why)

    def add(name: str, data: bytes) -> int:
        """New data in the Sec 1 ext."""
        at = alloc.allocate(f"feature_menu_a2 {name}", len(data), align=4)
        need(stock(at, len(data)) == b"\xff" * len(data), f"free space for {name}")
        edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * len(data), "new": data.hex(),
                      "why": f"menu_a2: {name} ({len(data)} B)"})
        return at

    label, hlp = add("row name", LABEL), add("row help", HELP)
    rp_label, rp_help = add("Release Priority name", RP_LABEL), add("Release Priority help", RP_HELP)
    COLUMN = (*ROWS_A, ROW_RP, ROW)
    # ---- page A2 takes the entries of page 3333 ----
    need(u("2HI", TAB_REC) == (0, len(TAB), TAB_LIST) and u("11H", TAB_LIST) == TAB, "the Custom Menu tab")
    tab = TAB[:1] + (A2,) + TAB[1:]
    pack(TAB_REC, "2HI", (0, len(TAB), TAB_LIST), (0, len(tab), add("page list", struct.pack(f"<{len(tab)}H", *tab))), "Custom Menu tab: A1, A2, B, ..")
    fn = 0x60DD5EFC
    for a in TRANS_TAB:
        pack(a, "6I", (1, DONOR, fn, 15, 1, 0), (1, A2, fn, 15, 1, 0), f"the tab opens page {A2} instead of {DONOR}")
    pack(PAGE_KIND, "3I", (DONOR, KIND, 0), (A2, KIND, 0), "page A2: 2CNL kind")
    pack(PAGE_TITLE, "4H", (DONOR, 0, 4, 3358), (A2, 0, 4, STR_A2), "page A2: title")
    put(TITLE_COUNT, bytes.fromhex("af0bd4"), bytes.fromhex("af0cd4"), "title table: 12 entries")
    for a in TITLE_A:
        pack(a, "H", (STR_A,), (STR_A1,), "page A: title A1. AF/MF")
    cases = [u("2I", CASES + 8 * k) for k in range(16)]
    k = (A2 - 3323) & 15
    while cases[k][0]:
        need(cases[k][0] != A2 - 3323, "the cases of the function that opens a page")
        k = k + 1 & 15
    need(stock(OPEN_PAGE, 6) == bytes.fromhex("8068ca04ca3a"), "the last case of the function that opens a page")
    at = alloc.allocate("feature_menu_a2 case", 8, align=4)
    code = b"\x80" + bytes([MODE]) + b"\xdc" + struct.pack("<i", CASE_RET - (at + 2)) + b"\xcb"     # mov MODE,d0; jmp CASE_RET
    helpers["audit_mn10300_code"](code, at, "feature_menu_a2 case")
    need(stock(at, 8) == b"\xff" * 8, "free space for the case")
    edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * 8, "new": code.hex(), "why": "menu_a2: page A2 opens with its column mode"})
    pack(CASES + 8 * k, "2I", cases[k], (A2 - 3323, at), "case of page A2")
    for (table, n, size, refs, counts), entry, name in (
            (PAGE_MODE, struct.pack("<2H", A2, MODE), "page -> column mode"),
            (PAGE_ICON, struct.pack("<3H", A2, 1, 15), "page -> icons"), (PAGE_ICON8, struct.pack("<4H", A2, 1, 15, 1), "page -> icons (2)")):
        need(u("H", table)[0] == A and A2 not in [u("H", table + size * j)[0] for j in range(n)], name)
        new = add(name, entry + stock(table, n * size))
        for a in refs:
            pack(a + 2, "I", (table,), (new,), f"{name}: table with A2") if stock(a, 2)[0] == 0xFC else need(False, name)
        for a in counts:
            need(stock(a, 1)[0] in (0xA5, 0xAA, 0xAF) and stock(a + 2, 1) == b"\xd4", f"{name}: count")
            put(a + 1, bytes([n]), bytes([n + 1]), f"{name}: {n + 1} entries")
    for lst, old, *new in STRIP:
        for place, rid in enumerate(new):
            a = lst + 200 * place
            need(u("3I", a) == (0xFFFF, 7, 7), "icon strip")
            pack(a + 12, "I", (u("I", a + 12)[0],), (rid,), f"icon strip, place {place + 1}, icon 1") if u("I", a + 12)[0] in (7234, 7256, old) else need(False, "icon strip")
    # ---- its rows; Release Priority opens screen (14, 37), Drive Mode Customization screen (14, 35) ----
    for node, strings, rows in NODES:
        need(u("4H", rows + 36 * 14) == (5083, 0, 0, 0), "page A's records")
        own = lambda row, text, help_: struct.pack("<4H2HI2HI3I", row, 0, 0, 0, 5, 1123, text, 5, 1123, help_, 0, 0, 0)
        recs = {u("H", rows + 36 * j)[0]: stock(rows + 36 * j, 36) for j in range(20)}
        rec = b"".join(recs[r] for r in ROWS_A) + own(ROW_RP, rp_label, rp_help) + own(ROW, label, hlp)
        pack(node, "4H2I", (A2, 20, 4, STR_A2, strings, rows), (A2, len(COLUMN), 4, STR_A2, strings, add("row records", rec)), "page A2: rows")
    la, lb = u("9I", KIND_A)[3:5], u("9I", KIND_A)[5:7]          # page A's value lists and transitions
    have = {u("3I", la[0] + 12 * j) for j in range(la[1])}
    opens = {u("6I", lb[0] + 24 * j) for j in range(lb[1])}
    values = [(0, r, 0) for r in LISTS_A[0]]
    screens = [(1, r, 0, 8, s, 0) for r, s in LISTS_A[1].items()]
    need(set(values) <= have and set(screens) <= opens and u("9I", KIND_A)[:3] == (69, 4, 87), "page A's lists")
    vals = add("value lists", b"".join(struct.pack("<3I", *v) for v in values))
    screens += [(1, ROW_RP, 0, 14, RP_KIND, 0), (1, ROW, 0, 14, SCREEN, 0)]
    trans = add("row -> screen", b"".join(struct.pack("<6I", *s) for s in screens))
    n_col = len(COLUMN)
    row_rec = add("column", struct.pack("<2HI", 0, n_col, add("row list", struct.pack(f"<{n_col + 1}H", *COLUMN, 0))))
    pack(MODE_REC, "2HI", (MODE, 1, 0x61137A38), (MODE, 1, row_rec), "column mode 105: the rows of page A2")
    donor = u("9I", KIND_TAB + 36)
    need(donor == (36, 3, 109, LIST_A + 24, 2, LIMITERS[0][0], 4, 0, 0) and all(u("I", KIND_TAB + 36 * j)[0] != KIND for j in range(143)), "2CNL records")
    pack(KIND_TAB + 36, "9I", donor, (KIND, 4, MODE, vals, len(values), trans, len(screens), trans, len(screens)), "2CNL kind 36 (its rows move to kind 35) -> kind 88")
    # ---- Bulb/Time Focusing joins Bulb/Time Timer, Live Bulb, Live Time and Composite Settings ----
    need(u("2HI", BULB_REC) == (0, 4, BULB_LIST) and u("4H", BULB_LIST - DATA_DELTA) == (173, 435, 436, 648), "the Bulb/Time page's rows")
    pack(BULB_REC, "2HI", (0, 4, BULB_LIST), (0, 5, add("Bulb/Time rows", struct.pack("<6H", 173, 435, 436, 648, BULB, 0))), "Bulb/Time page: Bulb/Time Focusing")
    k = next(KIND_TAB + 36 * j for j in range(143) if u("I", KIND_TAB + 36 * j)[0] == BULB_KIND)
    at, n = u("2I", k + 12)
    need(n == 10 and (0, BULB, 0) in have and (0, BULB, 0) not in [u("3I", at + 12 * j) for j in range(n)], "the Bulb/Time page's value lists")
    pack(k + 12, "2I", (at, n), (add("Bulb/Time value lists", stock(at, 12 * n) + struct.pack("<3I", 0, BULB, 0)), n + 1), "Bulb/Time page: value list")
    for node, (_, strings, rows) in zip(BULB_NODES, NODES):
        old = u("4H2I", node)
        need(old[:2] == (BULB_PAGE, 7) and old[4] == strings, "the Bulb/Time page's node")
        rec = next(stock(rows + 36 * j, 36) for j in range(20) if u("H", rows + 36 * j)[0] == BULB)
        pack(node, "4H2I", old, (old[0], 8, *old[2:5], add("Bulb/Time records", stock(old[5], 36 * 7) + rec)), "Bulb/Time page: rows")
    # ---- AF mode 9 ----
    entry = lambda parts: struct.pack("<16I", *parts, *(0,) * (16 - len(parts)))
    values = add("AF modes", struct.pack("<6I", *AF_VALUES, AF_PRESET))
    for recs, parts, preset in ((AF_MODES, AF_PARTS, (1, 0, 0, 1)), (AF_SAVED, [(v,) for v in AF_VALUES], (AF_PRESET,))):
        old = b"".join(entry(p) for p in parts)
        new = add("AF mode parts", old + entry(preset))
        for sid, a in recs.items():
            w = u("2H2I3H", a)
            need(w[:2] == (sid, 0x80) and w[4:] == (320, 64, 0x600) and stock(w[2], 320) == old and u("5I", w[3]) == AF_VALUES, f"AF modes of setting {sid}")
            pack(a, "2H2I3H", w, (sid, 0x80, new, values, 384, 64, 0x600), f"setting {sid}: takes AF mode 9, Preset MF")
    for size, tables in AF_ICONS.items():
        for t in tables:
            need([u("I", t + size * j)[0] for j in range(6)] == [*AF_VALUES, AF_PRESET], "AF mode pictures")
            if size == 12:
                kind, pic = u("2H", t + 64)
                need(kind == 3 and pic in PRE_ICON, "picture of Preset MF")
                pack(t + 66, "H", (pic,), (PRE_ICON[pic],), "Preset MF: own picture")
            else:
                put(t + size * 5 + 4, stock(t + size * 5 + 4, size - 4), stock(t + size * 2 + 4, size - 4), "Preset MF: picture of MF")
    pics = [stock(lst, 96) for _, lst in PRE_WIDGETS]
    need(all(p == struct.pack("<20I", *(w for b in (406, 407, 405, 408, 399) for w in (0xFFFF, 7, 7, b))) + bytes(12) + p[92:] for p in pics), "lists of AF mode pictures")
    lst6 = add("AF mode pictures", pics[0][:80] + struct.pack("<4I", 0xFFFF, 7, 7, PRE_ICON[6372]) + bytes(16))
    for a, lst in PRE_WIDGETS:
        pack(a - 4, "2I", (0x502, lst), (0x602, lst6), "Preset MF: own picture in live view (list with six pictures)")
    scp = struct.pack("<20I", *(w for b in SCP_PICS for w in (0xFFFF, 7, 7, b)))
    need(stock(SCP_LIST, 80) == scp and stock(SCP_LIST + 80, 12) == bytes(12), "the control panel's AF mode pictures")
    pack(SCP_WIDGET - 4, "2I", (0x502, SCP_LIST), (0x602, add("AF mode pictures of the control panel", scp + struct.pack("<4I", 0xFFFF, 7, 7, SCP_RID) + bytes(16))),
         "Preset MF: own picture in the control panel (list with six pictures)")
    if "feature_btn_fn" in helpers["selected_modules"] and "feature_art_ux" in helpers["selected_modules"]:
        spec = importlib.util.spec_from_file_location("bf_labels", Path(__file__).resolve().parents[1] / "feature_btn_fn/labels.py")
        labels = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(labels)
        focus_id = labels.FOCUS_ID
        for a, op in FOCUS_HELP[0]:
            pack(a, "BH", (op, FOCUS_HELP[1]), (op, focus_id), "Preset MF: help line without a picture this body lacks")
    for a in PRE_LISTS:
        need(u("I", a - 12)[0] == 0xFFFF, "live view's list of AF mode pictures")
        pack(a, "I", (6372,), (PRE_ICON[6372],), "Preset MF: own picture in live view")
    # ---- the drive page: the rows of all six stock pages on the first one ----
    n = len(ROWS)
    need(u(f"{n}H", ROWS_LIST) == ROWS and all(u("3I", LIST_A + 12 * j) == (0, r, 0) for j, r in enumerate(RECORDS)), "the drive pages' rows")
    pack(ROWS_REC, "2IH", (108, ROWS_LIST, 2), (108, ROWS_LIST, n), f"drive page: {n} rows")
    limits = add("limiter rows", b"".join(stock(a, 24 * c) for a, c in LIMITERS))
    pack(KIND_TAB, "9I", (35, 3, 108, LIST_A, 2, LIMITERS[0][0], 4, 0, 0), (35, 3, 108, LIST_A, n, limits, 6, 0, 0), "drive page: lists")
    pack(SCREEN_REC, "6I", (SCREEN, 21, SCREEN, 49, FIRST, 0), (SCREEN, 21, SCREEN, 49, KEY, 0), "drive page: item key 26 (its drawer shows the numbers)")
    for a in ROW_KEYS:
        pack(a, "2HI", (KEY + 1, 1166, 1166), (KEY, 1166, 1166), "Pre-shutter Frames H: item key 26")
    for a, old, new, why in CODE:
        put(a, bytes.fromhex(old), bytes.fromhex(new), why)
    for scr, old, like, src in EDITORS:
        need(u("6I", like) == src, "a limiter's number screen")
        pack(scr, "6I", old, old[:3] + src[3:5] + (0,), f"number screen (8, {old[0]}): the viewer of (8, {src[0]}), which draws the number")
    texts = {v: add(f"{v / 10} fps", t) for v, t in OWN.items()}
    trees = []
    for item, recs, strings in ITEMS:
        need(tuple(u("I", recs + 36 * j)[0] for j in range(n)) == RECORDS, "item records")
        first = u("6I", item)
        t = item + 24 * (KEY - FIRST)
        need(first[:4] == (FIRST, recs, 2, 0) and u("4I", t) == (KEY, recs + 36 * 8, 3, 0), "item table")
        put(t, stock(t, 24), struct.pack("<6I", KEY, recs, n, 0, *first[4:]), "item key 26: all rows, title of key 22")
        labels = {}
        for sid in (430, 768):                 # value -> list entry {value, label kind, text}
            r = u("9I", recs + 36 * RECORDS.index(sid))
            labels.update({u("I", r[3] + 12 * j)[0]: stock(r[3] + 12 * j, 12) for j in range(r[4])})
        for v, at in texts.items():
            labels[v] = struct.pack("<I", v) + labels[10][4:8] + struct.pack("<I", at)
        for j, sid in enumerate(RECORDS):
            r = u("9I", recs + 36 * j)
            if sid not in NAMES:
                continue
            need(r[1:3] == (0xBB5 << 16 | 4, strings) and r[4] == r[8], f"row {sid}")
            new = list(r)
            new[1] = NAMES[sid] << 16 | 4
            if sid in FPS:
                vals = FPS[sid][2]
                new[3] = new[7] = add(f"fps list {sid}", b"".join(labels[v] for v in vals))
                new[4] = new[8] = len(vals)
            pack(recs + 36 * j, "9I", r, tuple(new), f"row {sid}: the drive mode's name" + (", fps list" if sid in FPS else ""))
        trees.append(labels)
    for sid, (rec, old, vals) in FPS.items():
        r = u("2H2I2H", rec)
        need(r[:2] == (sid, 0x80) and r[3:] == (0, 2 * len(old), 2) and u(f"{len(old)}H", r[2]) == old, f"values of setting {sid}")
        pack(rec, "2H2I2H", r, (sid, 0x80, add(f"values {sid}", struct.pack(f"<{len(vals)}H", *vals)), 0, 2 * len(vals), 2), f"setting {sid}: values allowed")
    # ---- Release Priority: settings 79 and 80 on the page of kind 37, whose rows moved to kind 35 ----
    pack(RP_MODE_REC, "2IH", (RP_MODE, ROWS_LIST + 12, 2), (RP_MODE, add("Release Priority rows", struct.pack("<2H", *(s for s, _ in RP_ROWS))), 2), "Release Priority: rows")
    rp_a = add("Release Priority lists", b"".join(struct.pack("<3I", 0, s, 0) for s, _ in RP_ROWS))
    pack(KIND_TAB + 72, "9I", (RP_KIND, 3, RP_MODE, LIST_A + 48, 2, LIMITERS[0][0], 4, 0, 0), (RP_KIND, 3, RP_MODE, rp_a, 2, 0, 0, 0, 0), "Release Priority: lists")
    need(u("6I", RP_SCREEN) == (RP_KIND, 21, RP_KIND, 49, RP_KEY, 0), "screen (14, 37)")
    title = add("Release Priority title", struct.pack("<2HI", 5, 1123, rp_label))
    for item, recs, strings in ITEMS:
        like = u("9I", recs + 36)              # row 1171, Off / On
        need(like[0] == 1171 and like[4] == like[8] == 2, "row 1171")
        new = b"".join(struct.pack("<9I", s, name << 16 | 4, *like[2:]) for s, name in RP_ROWS)
        t = item + 24 * (RP_KEY - FIRST)
        old = u("6I", t)
        need(old[:4] == (RP_KEY, recs + 36 * 4, 2, 0), "item key 24")
        pack(t, "6I", old, (RP_KEY, add("Release Priority records", new), 2, 0, title, old[5]), "Release Priority: item key 24")
    a = next(x for x in range(0x611B2590 - 4, 0x611B2590 + 12 * 40, 12) if u("I", x)[0] == RP_KEY)
    pack(a, "3I", (RP_KEY, RP_DRAW, 0), (RP_KEY, 0, 0), "item key 24: no routine of its own, so its rows draw their values")
    need(u("H", COND[2])[0] == 80, "conditions of setting 80")
    pack(COND[0], "3I", COND[1], (ROW_RP, *u("3I", COND[2])[1:]), "Release Priority is grey when setting 80 is")
    # ---- page A1 has AF Limiter (setting 1149, feature_focus_ring's list); Lens Info Settings moves to page I, which has all of its entries ----
    if "feature_lens_info" in helpers.get("selected_modules", ()):
        rows = u("5H", UTIL_LIST - DATA_DELTA)
        util = next(u("9I", KIND_TAB + 36 * j) for j in range(143) if u("I", KIND_TAB + 36 * j)[0] == 87)
        need(util[2] == 104 and 5053 not in rows and all(
            (1, 5053, 0, 14, 92, 0) in [u("6I", at + 24 * j) for j in range(n)] for at, n in (util[5:7], util[7:9])), "page I's lists")
        pack(UTIL_REC, "2HI", (0, 5, UTIL_LIST), (0, 6, add("page I rows", struct.pack("<6H", *rows, 5053))), "page I: Lens Info Settings")
    for a, old in CHOICE:
        pack(a, "4I", old, (*old[:3], 0), f"distance editor, column {old[0]}: no transition table (the word names the row list)")
    return {"name": "feature_menu_a2", "edits": edits, "allowlisted_sites": allow, "symbols": {}}
