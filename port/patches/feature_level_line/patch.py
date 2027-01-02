"""Level line (--level-line): the custom menu gets a row Level Gauge behind Displayed Grid, Standard or Line. With Line a line that turns with the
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

SID, IDX = 874, 18                          # an Add Effect that feature_art_ux drops, moved to a byte of 0xF5E1 no stock code reads (0xF5F1 idx 10..18 are all taken)
SID_KEY = 0x604D8814 + 4 * SID
VALID, VALID_OLD = 0x604CEED4 + 544 * 20, (0x80 << 16 | SID, 0x604CE098, 0, 7 | 1 << 16)
SYMS = {**gc.DRAW_SYMS, "E140_PROP_GETTER": 0x6005E96F, "E140_SET_PALETTE": 0x60E7783A, "E140_SET_VISIBLE": 0x60E775D5,
        "E140_SELECT_ICON": 0x60E775F9, "E140_SET_RECT": 0x60E776EA, "E140_GAUGE_HIDE": 0x60DB24A9, "E140_BAR_RECT": 0x61FBE6FC,
        "E140_LL_MODEL_RESUME": 0x60E2FAF0, "E140_LL_PANEL_RESUME": 0x60DB1262, "E140_LL_PANEL_DONE": 0x60DB12B9,
        "E140_LL_DRAW_RESUME": 0x60D058E8}
HOOKS = ((0x60E2FAEA, "9505f1798003", "ll_model", "gauge builder: the angle step"),
         (0x60DB125C, "fa42fc03a000", "ll_panel", "gauge panel: the line in place of the gauge"),
         (0x60D058E2, "5d141bf80510", "ll_draw", "osd_icon_draw: the line"))
EQU = {"LL_IDX": IDX, "LL_PAL": 6, "LL_PAL_STOCK": 15, "LL_WHITE": 0x53, "LL_GREEN": 0x07, "LL_DARK": 0x2B}
# Setting 310 has a row in the menu's tables that no page of this body shows: ours takes its places. Its record in both menu trees,
# 36 B {u16 setting, u16 n, u32 n, title, strings, help, strings, choices, 0, choices}, its pop-up and its value column
DONOR = 310
RECORDS = ((0x61145414, 0x61142950, 0x61142D28, 0x61144004), (0x61162A54, 0x6115E618, 0x611605D4, 0x61161668))
POPUP, COLUMN = 0x61132024, 0x611462AC
PAGE, PAGE_LIST, PAGE_IMAGE, PAGE_ROWS = 0x61137A00, 0x61FC15C0, 0x60268880, (3452, 3390, 36, 460, 155, 566)     # the rows shown: {u16 0, u16 n, list}
LABEL, HELP, NAMES = b"Level Gauge\0", b"Look of the gauge in live view\0", (b"Standard\0", b"Line\0")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    if "feature_art_ux" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_level_line: needs feature_art_ux, which drops the setting it uses")
    p = gc.Patch("feature_level_line", cfg, main_dec, helpers)
    src = (HERE / "level_line.s").read_text() + (HERE.parent / "feature_grid_cross/fill_rect.s").read_text()
    src += ("    .balign 4\nll_data:\nll_ptrs:\n" + "    .long ll_hdr\n" * 201 + "ll_hdr:\n" + gc.header(520, 180)
            + "ll_tan:\n    .short " + ", ".join(str(round(math.tan(math.radians(0.2 * i)) * 65536)) for i in range(101)) + "\n    .balign 4\n")
    sy = p.code("".join(f"    .equ {k}, {v:#x}\n" for k, v in EQU.items()) + src, SYMS, "ll_data", HOOKS)
    p.words(SID_KEY, (2 << 16 | 0xF5E1,), (IDX << 16 | 0xF5E1,), f"setting {SID}: a byte no stock code reads")
    p.words(VALID, VALID_OLD, (VALID_OLD[0], p.add("values", bytes((0, 1))), 0, 2 | 1 << 16), f"setting {SID}: values allowed")
    label, names = p.add("label", LABEL), p.add("names", b"".join(struct.pack("<3I", i, gc.STR_TEXT, p.add(f"name {i}", t)) for i, t in enumerate(NAMES)))
    help_ = p.add("help", HELP)
    for rec, strings, one, two in RECORDS:
        p.words(rec, (2 << 16 | DONOR, 2, 0x00AE0004, strings, 0x04640004, strings, one, 0, two),
                (2 << 16 | SID, 2, gc.STR_TEXT, label, gc.STR_TEXT, help_, names, 0, names), "menu row Level Gauge")
    p.words(POPUP, (DONOR,), (SID,), "pop-up of Level Gauge")
    p.words(COLUMN, (1 << 16 | DONOR,), (1 << 16 | SID,), "value column of Level Gauge")
    if struct.unpack("<6H", p.stock(PAGE_IMAGE, 12)) != PAGE_ROWS:
        raise RuntimeError("feature_level_line: rows shown on the page: not as studied")
    shown = p.add("rows shown", struct.pack("<8H", *PAGE_ROWS[:5], SID, PAGE_ROWS[5], 0))
    p.words(PAGE, (6 << 16, PAGE_LIST), (7 << 16, shown), "menu page: Level Gauge behind Displayed Grid")
    return p.result({k: hex(sy[k]) for k in ("ll_model", "ll_panel", "ll_show", "ll_draw", "ll_paint", "ll_ptrs")})
