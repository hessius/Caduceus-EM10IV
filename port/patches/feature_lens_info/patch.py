"""#145 row 3: "Lens Info Settings" (sid 5053) as a 7th row of Custom Menu A (`emulator-only`).

Stock E140 carries the screen row (label 2793, help 2794, screen (14, 92)) in both menu trees but no Custom Menu A row
reaches it; the unlisted row 5082 sits at idx 17 of the row-info trees and in the ok1/ok2 transition tables. Recipe
(E-P7 #82 shape): copy the stock 5053 row-info record over the 5082 record in both trees and the stock 5053 transition
over the 5082 transition in ok1/ok2. The column list itself is owned by feature_focus_ring (one owner of the CM A
record), which emits [65,1427,241,5009,81,38,5053] when this module is selected. Data-only in-place edits.
"""
from __future__ import annotations

import struct

TREES = (  # (5053 row record, 5082 row record) in tree 1 and tree 2
    (0x6114596C, 0x61145024),
    (0x61162FAC, 0x61162664),
)
ROW_SZ = 36
TRANS = (0x6112F434, 0x6112F53C)   # ok1 idx 13 / ok2 idx 10: {1,5082,0,8,42,0}
TRANS_SRC = 0x6112FD7C             # stock {1,5053,0,14,92,0}
TRANS_SZ = 24


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    if "feature_focus_ring" not in helpers.get("selected_modules", ()):
        raise RuntimeError("lens_info: needs feature_focus_ring (owner of the Custom Menu A column record)")
    base = int(cfg["stock"]["main_base"], 16)

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    edits, allow = [], []
    for src, dst in TREES:
        if struct.unpack_from("<H", stock(src, 2))[0] != 5053 or struct.unpack_from("<H", stock(dst, 2))[0] != 5082:
            raise RuntimeError(f"lens_info: row records {src:#x}/{dst:#x} are not 5053/5082")
        edits.append({"kind": "0x100", "addr": f"0x{dst:08x}", "expect": stock(dst, ROW_SZ).hex(),
                      "new": stock(src, ROW_SZ).hex(), "why": f"lens_info: row-info record 5082 -> copy of 5053 @{src:#x}"})
        allow.append((dst, dst + ROW_SZ))
    want = struct.pack("<IIIIII", 1, 5053, 0, 14, 92, 0)
    if stock(TRANS_SRC, TRANS_SZ) != want:
        raise RuntimeError("lens_info: stock 5053 transition not {1,5053,0,14,92,0}")
    for t in TRANS:
        if stock(t, TRANS_SZ) != struct.pack("<IIIIII", 1, 5082, 0, 8, 42, 0):
            raise RuntimeError(f"lens_info: transition {t:#x} is not stock 5082")
        edits.append({"kind": "0x100", "addr": f"0x{t:08x}", "expect": stock(t, TRANS_SZ).hex(), "new": want.hex(),
                      "why": "lens_info: transition 5082 -> {1,5053,0,14,92,0}"})
        allow.append((t, t + TRANS_SZ))
    return {"name": "feature_lens_info", "edits": edits, "allowlisted_sites": allow, "symbols": {}}
