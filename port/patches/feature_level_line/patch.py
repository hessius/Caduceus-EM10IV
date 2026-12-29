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
EQU = {"LL_IDX": IDX, "LL_PAL": 6, "LL_PAL_STOCK": 15, "LL_WHITE": 0x53, "LL_GREEN": 0x07, "LL_DARK": 0x2B}
# The custom menu's pages with Displayed Grid: 19 row records of 36 B {setting, n | n, title, help, choices, 0, choices}, which four page
# headers {.., u16 n, title, conditions, rows} name; and the pop-ups {0, setting, 0} of the two page kinds
ROWS, N_ROWS, HEADERS = 0x6116285C, 19, (0x61163608, 0x6116361C, 0x61163658, 0x6116366C)
POPUPS, N_POPUPS, KINDS = 0x61131FF0, 7, (0x611333B8, 0x611333DC)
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
    p.words(SID_KEY, (2 << 16 | 0xF5E1,), (IDX << 16 | 0xF5F1,), f"setting {SID}: a byte no stock code reads")
    p.words(VALID, VALID_OLD, (VALID_OLD[0], p.add("values", bytes((0, 1))), 0, 2 | 1 << 16), f"setting {SID}: values allowed")
    label, names = p.add("label", LABEL), p.add("names", b"".join(struct.pack("<3I", i, gc.STR_TEXT, p.add(f"name {i}", t)) for i, t in enumerate(NAMES)))
    rows = bytearray(p.stock(ROWS, 36 * N_ROWS))
    sids = [struct.unpack_from("<H", rows, 36 * i)[0] for i in range(N_ROWS)]
    if sids.count(155) != 1 or SID in sids:
        raise RuntimeError("feature_level_line: the menu's rows: not as studied")
    for addr, value in helpers.get("grid_cross_lists", {}).items():      # the copy keeps the list of feature_grid_cross
        struct.pack_into("<I", rows, addr - ROWS, value)
    cut = 36 * (sids.index(155) + 1)
    row = struct.pack("<2H8I", SID, 2, 2, gc.STR_TEXT, label, gc.STR_TEXT, p.add("help", HELP), names, 0, names)
    at = p.add("menu rows", bytes(rows[:cut] + row + rows[cut:]))
    for ref in HEADERS:
        n = p.stock(ref - 10, 2)
        if n != struct.pack("<H", N_ROWS):
            raise RuntimeError(f"feature_level_line: menu page @{ref:#x}: not as studied")
        p.put(ref - 10, n, struct.pack("<H", N_ROWS + 1), "menu page: one row more")
        p.words(ref, (ROWS,), (at,), "menu page: rows with Level Gauge")
    if struct.unpack("<6H", p.stock(PAGE_IMAGE, 12)) != PAGE_ROWS:
        raise RuntimeError("feature_level_line: rows shown on the page: not as studied")
    shown = p.add("rows shown", struct.pack("<8H", *PAGE_ROWS[:5], SID, PAGE_ROWS[5], 0))
    p.words(PAGE, (6 << 16, PAGE_LIST), (7 << 16, shown), "menu page: Level Gauge behind Displayed Grid")
    pops = p.stock(POPUPS, 12 * N_POPUPS)
    at = p.add("pop-ups", pops + struct.pack("<3I", 0, SID, 0))
    for ref in KINDS:
        p.words(ref, (POPUPS, N_POPUPS), (at, N_POPUPS + 1), "menu page: pop-up of Level Gauge")
    return p.result({k: hex(sy[k]) for k in ("ll_model", "ll_panel", "ll_show", "ll_draw", "ll_paint", "ll_ptrs")})
