"""Level line (--level-line): the Displayed Grid page gets a row Level Gauge, Standard or Line. With Line a line that turns with the
camera takes the place of the stock gauge on the display that shows it, while the camera is held level; in portrait the stock gauge
stays (port/docs/v0.5.4_lines.md). Off by default, emulator-only."""

from __future__ import annotations

import importlib.util
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("grid_cross_patch", HERE.parent / "feature_grid_cross/patch.py")
gc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gc)

SID, IDX = 874, 18                          # an Add Effect that feature_art_ux drops, moved to a byte of 0xF5F1 no stock code reads
SID_KEY = 0x604D8814 + 4 * SID
VALID, VALID_OLD = 0x604CEED4 + 544 * 20, (0x80 << 16 | SID, 0x604CE098, 0, 7 | 1 << 16)
SYMS = {**gc.DRAW_SYMS, "E140_PROP_GETTER": 0x6005E96F, "E140_SET_PALETTE": 0x60E7783A, "E140_SET_VISIBLE": 0x60E775D5,
        "E140_SELECT_ICON": 0x60E775F9, "E140_SET_RECT": 0x60E776EA, "E140_GAUGE_HIDE": 0x60DB24A9, "E140_BAR_RECT": 0x61FBE6FC,
        "E140_LL_MODEL_RESUME": 0x60E2FAF0, "E140_LL_PANEL_RESUME": 0x60DB1262, "E140_LL_PANEL_DONE": 0x60DB12B9,
        "E140_LL_DRAW_RESUME": 0x60D058E8}
HOOKS = ((0x60E2FAEA, "9505f1798003", "ll_model", "gauge builder: the angle step"),
         (0x60DB125C, "fa42fc03a000", "ll_panel", "gauge panel: the line in place of the gauge"),
         (0x60D058E2, "5d141bf80510", "ll_draw", "osd_icon_draw: the line"))
EQU = {"LL_IDX": IDX, "LL_PAL": 6, "LL_PAL_STOCK": 15, "LL_WHITE": 0x53, "LL_GREEN": 0x53, "LL_DARK": 0x2B}
# The Displayed Grid page of stills, id 0x78: rows (36 B each) in two tables, their order, and the pop-up each opens
PAGES = ((0x611A4B54, 0x611A1A88, 0x611994C4), (0x611B17EC, 0x611AE6C0, 0x611A6084))
ORDER, ORDER_LIST, ROWS = 0x61137570, 0x6113712A, (1118, 155, 1120)
POPUPS, POPUPS_LIST = 0x611330C4, 0x61131CD8
LABEL, NAMES = b"Level Gauge\0", (b"Standard\0", b"Line\0")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    if "feature_art_ux" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_level_line: needs feature_art_ux, which drops the setting it uses")
    p = gc.Patch("feature_level_line", cfg, main_dec, helpers)
    src = (HERE / "level_line.s").read_text() + (HERE.parent / "feature_grid_cross/fill_rect.s").read_text()
    src += ("    .balign 4\nll_data:\nll_ptrs:\n" + "    .long ll_hdr\n" * 201 + "ll_hdr:\n" + gc.header(520, 180)
            + "ll_tan:\n    .short " + ", ".join(str(round(math.tan(math.radians(0.2 * i)) * 65536)) for i in range(101)) + "\n    .balign 4\n")
    sy = p.code("".join(f"    .equ {k}, {v:#x}\n" for k, v in EQU.items()) + src, SYMS, "ll_data", HOOKS)
    p.words(SID_KEY, (2 << 16 | 0xF5E1,), (IDX << 16 | 0xF5F1,), f"setting {SID}: a byte no stock code reads")
    p.words(VALID, VALID_OLD, (VALID_OLD[0], p.add("values", bytes((0, 1))), 0, 2 | 1 << 16), f"setting {SID}: values allowed")
    label, names = p.add("label", LABEL), p.add("names", b"".join(struct.pack("<3I", i, gc.STR_TEXT, p.add(f"name {i}", t)) for i, t in enumerate(NAMES)))
    for rec, rows, cond in PAGES:
        old = p.stock(rows, 36 * 3)
        if struct.unpack_from("<I", old)[0] != 155 or struct.unpack_from("<I", old, 72)[0] != 1120:
            raise RuntimeError(f"feature_level_line: rows of the Displayed Grid page @{rows:#x}: not as studied")
        row = struct.pack("<9I", SID, gc.STR_TEXT, label, names, 2, 0, cond, names, 2)
        new = bytearray(old + row)
        for addr, value in helpers.get("grid_cross_lists", {}).items():      # the copy keeps the lists of feature_grid_cross
            if rows <= addr < rows + len(old):
                struct.pack_into("<I", new, addr - rows, value)
        at = p.add(f"rows of the page {rows:#x}", bytes(new))
        p.words(rec, (rows, 3), (at, 4), "Displayed Grid page: row Level Gauge")
    if struct.unpack("<3H", p.stock(ORDER_LIST, 6)) != ROWS:
        raise RuntimeError("feature_level_line: order of the page's rows: not as studied")
    p.words(ORDER, (0x6113712A, 3), (p.add("order of the rows", struct.pack("<4H", *ROWS, SID)), 4), "Displayed Grid page: order of the rows")
    p.words(POPUPS, (POPUPS_LIST, 2), (p.add("pop-ups", p.stock(POPUPS_LIST, 24) + struct.pack("<3I", 0, SID, 0)), 3), "Displayed Grid page: pop-ups")
    return p.result({k: hex(sy[k]) for k in ("ll_model", "ll_panel", "ll_show", "ll_draw", "ll_paint", "ll_ptrs")})
