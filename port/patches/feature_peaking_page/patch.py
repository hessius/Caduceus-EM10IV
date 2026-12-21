"""#145 row 4: Peaking page (screen (14,84), page kind 0x72, rows 566/756/757) (`emulator-only`).

Stock E140 carries the page (screen (14,84) -> kind 0x72 record 0x6113370c, rows Peaking Color / Highlight Intensity /
Image Brightness Adj.) but nothing opens it. The peaking row 566 transitions in Custom Menu C lists B/C
({1,566,0,8,185,0} = colour picker 8,185) are redirected to screen (14,84). Data-only, 16 B in place.
"""
from __future__ import annotations

import struct

TRANS = (0x6112F8CC, 0x6112FA64)   # {1,566,0,8,185,0}
OLD = struct.pack("<II", 8, 185)
NEW = struct.pack("<II", 14, 84)
PAGE = 0x6113370C
ROWS = 0x6112D0C4
SCREEN = 0x6118042C
GROUP = 0x611822E0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    u = lambda a, n: struct.unpack("<%dI" % n, stock(a, 4 * n))
    if u(PAGE, 3)[0] != 0x72 or u(PAGE + 20, 2) != (ROWS, 3):
        raise RuntimeError("peaking_page: page kind 0x72 record mismatch")
    if u(ROWS, 18) != (1, 566, 0, 8, 185, 0, 1, 756, 0, 8, 318, 0, 1, 757, 0, 8, 319, 0):
        raise RuntimeError("peaking_page: page rows mismatch")
    if u(SCREEN, 6) != (84, 21, 0x72, 0x31, 0x3F, 0):
        raise RuntimeError("peaking_page: screen (14,84) mismatch")
    if u(GROUP, 3) != (14, 0x6117F9C4, 124):
        raise RuntimeError("peaking_page: group 14 table mismatch")
    edits, allow = [], []
    for t in TRANS:
        if u(t, 6) != (1, 566, 0, 8, 185, 0):
            raise RuntimeError(f"peaking_page: transition {t:#x} is not stock {{1,566,0,8,185,0}}")
        a = t + 12
        edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": OLD.hex(), "new": NEW.hex(),
                      "why": "peaking_page: row 566 transition (8,185) -> screen (14,84)"})
        allow.append((a, a + 8))
    return {"name": "feature_peaking_page", "edits": edits, "allowlisted_sites": allow, "symbols": {}}
