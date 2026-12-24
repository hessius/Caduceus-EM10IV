"""#46 MySet presets in the menu (--myset-menu, `emulator-only`): Shooting Menu 1 "Reset" becomes "Reset / Custom Modes".

Stock E140 has the whole Olympus page (group 14 state 2: Reset / Assign to Custom Mode / Recall from Custom Mode), but no
transition reaches it. This module points the Shooting Menu 1 row at it and extends both sub-pages from C1..C3 to C1..C4
(the C4 row record, Set/Reset picker (8,11) and confirm page (8,17) are stock and unlisted). Everything is written in place:
the two row lists and the four 3-entry transition lists (ok1 = ok2 in stock) are shared, which frees the room for the
4-entry {confirm sid, bank} table. One code byte changes: the loop limit of the confirm handler. port/docs/v0.5.2_myset_menu.md.
"""
from __future__ import annotations

import struct

SIDS = (3000, 3001, 3002, 3003)
ROW_LIST = 0x61136BAA              # u16 [3000..3002] (mode 0) + [3000..3002] (mode 1)
LIST_RECS = ((0x611372B4, 0, ROW_LIST), (0x61137260, 1, ROW_LIST + 6))      # {mode, list, 3}
TRANS = 0x6112CBFC                 # 4 lists x 3 x 24 B: assign ok1, recall ok1, assign ok2, recall ok2
TRANS_N, REC = 12, 24
RECALL = TRANS + 4 * REC           # new layout: assign x 4, recall x 4, bank table, ff-free stock rest
BANKS = TRANS + 8 * REC
CNL_ASSIGN, CNL_RECALL = 0x61132544, 0x61132568                             # {ok1, 3, ok2, 3}
PAGES = (  # per tree: recall page {rows, n}, its stock rows, assign rows C1..C4, C3 / C4 value label tables
    (0x611A480C, 0x6119FAE0, 0x6119FA50, 0x6119C168, 0x6119C18C),
    (0x611B14A4, 0x611AC718, 0x611AC688, 0x611A8DA0, 0x611A8DC4),
)
SM1_TRANS = (0x6112E8F4, 0x6112E984)                                        # {1, 10003, 0, 8, 129, 0}
SM1_TITLE = 0x6115ED08                                                      # {u32 10003, u16 4, u16 223 "Reset"}
CONFIRM_REF, CONFIRM_TBL, CONFIRM_CMP = 0x60DD96FA, 0x6113640C, 0x60DD97E3   # add imm32,a2 / {27,0 28,1 29,2} / cmp 3,d1


def _recs(state0: int, n: int) -> bytes:
    return b"".join(struct.pack("<6I", 1, SIDS[i], 0, 8, state0 + i, 0) for i in range(n))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    def need(a, want, what):
        if stock(a, len(want)) != want:
            raise RuntimeError(f"myset_menu: {what} at {a:#x} is not stock")

    def put(a, old, new, why):
        need(a, old, why)
        edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": old.hex(), "new": new.hex(), "why": f"myset_menu: {why}"})
        allow.append((a, a + len(new)))

    u32 = lambda *v: struct.pack(f"<{len(v)}I", *v)
    # the stock, unlisted C4 pieces and the page itself
    need(0x6117D2AC, u32(11, 4, 8, 25, 4, 0), "C4 Set/Reset picker state")
    need(0x6117DDBC, u32(17, 4, 30, 55, 22, 0), "C4 confirm state")
    need(0x61180354, u32(2, 21, 128, 49, 61, 0), "Reset / Custom Modes page state")

    for a in SM1_TRANS:
        need(a, u32(1, 10003, 0), "Shooting Menu 1 Reset transition")
        put(a + 12, u32(8, 129), u32(14, 2), "Shooting Menu 1 Reset row -> page (14,2) Reset / Custom Modes")
    need(SM1_TITLE, u32(10003) + struct.pack("<H", 4), "Shooting Menu 1 Reset title record")
    put(SM1_TITLE + 6, struct.pack("<H", 223), struct.pack("<H", 3148), "row title -> stock string 3148 Reset / Custom Modes")

    three = struct.pack("<3H", *SIDS[:3])
    put(ROW_LIST, three * 2, struct.pack("<4H", *SIDS) + three[:4], "shared row list C1..C4 (assign + recall)")
    for a, mode, lst in LIST_RECS:
        put(a, u32(mode, lst, 3), u32(mode, ROW_LIST, 4), f"row list record mode {mode}: 4 rows")

    old = (_recs(8, 3) + _recs(14, 3)) * 2
    new = _recs(8, 4) + _recs(14, 4) + b"".join(u32(27 + i, i) for i in range(4))
    put(TRANS, old, new + old[len(new):], "transitions C1..C4 (assign, recall) + {confirm sid, bank} x 4")
    put(CNL_ASSIGN, u32(TRANS, 3, TRANS + 6 * REC, 3), u32(TRANS, 4, TRANS, 4), "assign page: 4 transitions")
    put(CNL_RECALL, u32(TRANS + 3 * REC, 3, TRANS + 9 * REC, 3), u32(RECALL, 4, RECALL, 4), "recall page: 4 transitions")

    for page, rows3, rows4, lab3, lab4 in PAGES:
        for i, sid in enumerate(SIDS):
            need(rows4 + 36 * i, u32(sid) + struct.pack("<2H", 4, 2782 + i), f"row record C{i + 1}")
        put(page, u32(rows3, 3), u32(rows4, 4), "recall page uses the C1..C4 rows of the assign page (shows Set / --)")
        put(rows4 + 36 * 3 + 12, u32(lab4), u32(lab3), "C4 value labels = C3 (-- instead of No Data)")

    put(CONFIRM_REF, u32(CONFIRM_TBL), u32(BANKS), "recall confirm handler: 4-entry bank table")
    need(CONFIRM_TBL, u32(27, 0, 28, 1, 29, 2), "stock confirm table")
    put(CONFIRM_CMP, b"\xa5\x03", b"\xa5\x04", "recall confirm handler: loop limit 3 -> 4")
    return {"name": "feature_myset_menu", "edits": edits, "allowlisted_sites": allow, "symbols": {}}
