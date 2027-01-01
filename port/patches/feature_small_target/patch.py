"""feature_small_target: AF area "Small" - one focus point with a smaller focus area.

See small_target.s and port/docs/small_target_af.md. E140 still has everything for a small target (setting 1557, the AF
driver's small windows, the box in live view); only its row in the list of allowed values of setting 163 is missing. This
module puts the row back, makes the AF windows about half as large as the normal ones, and gives Small its own icon and boxes.
"""
from __future__ import annotations

import importlib.util
import struct
from itertools import groupby
from pathlib import Path

AREA, SMALL_FLAG = 163, 1557        # AF area (0 all, 1 single, 2 small, 3 group), small target (0 / 1)
SMALL, FIVE = 2, 4                  # value 4 (five points) is in the screens' tables but can't be chosen on E140

# Validator record of setting 163: {key, member rows (64 B each), values, bytes | element size << 16, type}.
VREC = 0x604CF500
VREC_STOCK = (0x8000A3, 0x604C1BBC, 0x604B1880, 0x4000C0, 0x600)
VREC_NEW = (0x8000A3, 0x604BD63C, 0x60451FF0, 0x400100, 0x600)      # both point at stock data that has the four values
LINK = 0x6043D28A                   # {163, 163, 1557, 3200}

# AF driver, 640 x 480 units: stock small = 34 x 34 (normal 47 x 33 and 46 x 30).
WINDOW = 26
WINDOW_STOCK = 34
WINDOW_SITES = (
    (0x606627A5, 0x8F, "focus window, height"),          # mov imm8,d3
    (0x606627A7, 0x9F, "focus window, width"),           # mov imm8,a3
    (0x60685CFF, 0x8A, "evaluation window, both sides"), # mov imm8,d2
)
# The box the AF routine draws (230 x 160): stock small = 180 x 180 (+25, -10, -25, +10), new 130 x 130.
DRAWN_SITES = ((0x60873709, 25, 50, "left"), (0x60873711, -10, 15, "top"), (0x60873717, -25, -50, "right"),
               (0x60873720, 10, -15, "bottom"))

# Tables {value, result} of the screens: the row of value 4 becomes the row of Small, with the result of Single.
TABLES4 = (0x611478B8, 0x61152900, 0x61155950, 0x61170B4C, 0x611527F0, 0x61155840)
TABLES3 = (0x611708B4,)
FRAME_TABLES = range(0x611470A0, 0x61147500, 32)
ICON_TABLE = 0x61147900             # result = 1 + picture of the area icon on the AF target screen; 3 = the unused one
ICON_SLOTS = (0x610455CC, 0x61046ADC)
ICON_SLOT_STOCK = 0x14AB            # an empty picture on E140

UNCACHED = 0x40000000              # 0x6xxxxxxx -> 0xaxxxxxxx
RID0 = 0x7E10                       # above the stock ids and those of feature_aspect_pano (0x7e00..0x7e05)
BOX_W = BOX_H = 29                  # 26 units on the 51 x 37 pixel grid of the AF points
# Pictures of one target: {first id, last id, picture of this module}
BOXES = ((0x14E8, 0x14EF, 1), (0x15DC, 0x15DF, 2), (0x15E0, 0x15E3, 3),   # 0x1850.., 0x1aca..: wide shapes (3:2, 16:9)
         (0x1850, 0x1854, 2), (0x1ACA, 0x1ACE, 3))

# The grid of the AF target screen: one dashed square for every AF point, as large as the area of Small, in place of the lines.
# Stock grid pictures 0x14ac .. 0x14b4: {width, height, distance of the AF points}
GRID_ID0 = 0x14AC
GRIDS = ((520, 366, (47, 33)), (520, 300, (47, 33)), (426, 366, (47, 33)), (332, 366, (47, 33)),                        # viewfinder
         (520, 366, (47, 33)), (586, 410, (53, 37)), (586, 336, (53, 37)), (426, 366, (47, 33)), (332, 366, (47, 33)))  # screen
SQUARE = 27
SQUARE_DASHES = "######....#######....######"      # each side of a square
GRID_LINE, GRID_SHADOW = 0x0B, 0x03 # colours of the stock grid (4 bits)
GRID_LEFT, GRID_TOP = 1, 1          # first line of the stock grid in its picture
GRID_SITE = 0x60D4400E              # call DRAW_ID,[d2,d3,a2,a3],32 of the widget

SITES = (       # name, site, stock bytes, {symbol: address}
    ("st_bitmap", 0x60D0C4FF, "811da500c906", {"BITMAP_NONE": 0x60D0C505, "BITMAP_NEXT": 0x60D0C509, "BITMAP_END": 0x60D0C513}),
    ("st_box_a", 0x60DBE7F0, "821eaa01c818", {"A_NEXT": 0x60DBE7F6, "A_NONE": 0x60DBE80C}),
    ("st_box_b", 0x60DBFA15, "aa01c8185c18", {"B_NEXT": 0x60DBFA1B, "B_NONE": 0x60DBFA2F}),
    ("st_box_c", 0x60DBFD22, "821eaa01c818", {"C_NEXT": 0x60DBFD28, "C_NONE": 0x60DBFD3E}),
)

# The icon of the AF target screen, in the style of the stock ones: brackets and point like "single", an S behind them.
# '#' = letter pixel; the dark edge around it is added by outlined().
ICON_W, ICON_H = 44, 32
ICON_FILL, ICON_EDGE = 0x04, 0x10       # theme colours of stock picture 0x435
ICON_SHAPE = """
#####..............#####............
#####..............#####............
###..................###............
###..................###............
###..................###............
###..................###............
###..................###............
###..................###............
###..................###............
###..................###............
###.......####.......###............
###.......####.......###............
###.......####.......###.....#####..
###.......####.......###....#######.
###..................###....##...##.
###..................###....###.....
###..................###.....#####..
###..................###.......####.
###..................###....##...##.
###..................###....#######.
#####..............#####.....#####..
#####..............#####............
"""
# Boxes: the colours of the stock pictures they replace (yellow 0x14e8, corners 0x15dc with a shadow, frame 0x15e0).
YELLOW, FRAME, CORNER, CORNER_SHADOW = 0x55, 0x56, 0x7C, 0x7E
BOX_LINE, CORNER_ARM = 3, 6


def picture(rows: list[list[int]]) -> bytes:
    """Picture format 14 = the OSD engine's own run format 0x0b, like every stock picture of these widgets: 4 bytes {height - 1,
    width - 1 (12 bits each), 0x0b}, then tokens colour << 4 | run - 1 (12 bits, five per 64-bit word); no run crosses a row end."""
    w, h = len(rows[0]), len(rows)
    tokens = []
    for row in rows:
        for colour, run in ((c, len(list(g))) for c, g in groupby(row)):
            for n in range(run, 0, -16):
                tokens.append(colour << 4 | min(n, 16) - 1)
    out = bytes([h - 1 & 0xFF, h - 1 >> 8 | (w - 1 & 0xF) << 4, w - 1 >> 4, 0x0B])
    for i in range(0, len(tokens), 5):
        group = tokens[i:i + 5]
        word = sum(t << 12 * k for k, t in enumerate(group))
        out += word.to_bytes(8 if len(group) == 5 else (12 * len(group) + 7) // 8, "little")
    return out


def picture4(rows: list[list[int]]) -> bytes:
    """The same with 4-bit colours, as in the stock grids: 0x0a and one byte colour << 4 | run - 1 a token."""
    out = bytearray(picture(rows)[:3] + b"\x0a")
    for row in rows:
        for colour, run in ((c, len(list(g))) for c, g in groupby(row)):
            out += bytes(colour << 4 | min(n, 16) - 1 for n in range(run, 0, -16))
    return bytes(out)


def pictures() -> list[list[list[int]]]:
    shape = ICON_SHAPE.split()
    px = {(x + 4, y + 5) for y, r in enumerate(shape) for x, c in enumerate(r) if c == "#"}
    edge = {(x + a, y + b) for x, y in px for a in (-1, 0, 1) for b in (-1, 0, 1)}
    icon = [[ICON_FILL if (x, y) in px else ICON_EDGE if (x, y) in edge else 0 for x in range(ICON_W)] for y in range(ICON_H)]

    def frame(colour: int) -> list[list[int]]:
        return [[colour if min(x, y, BOX_W - 1 - x, BOX_H - 1 - y) < BOX_LINE else 0 for x in range(BOX_W)] for y in range(BOX_H)]
    # corners: one-pixel lines with a shadow one pixel to the right and below, as in the stock picture
    w, h = BOX_W - 1, BOX_H - 1
    line = {(x, y) for x in range(w) for y in range(h)
            if (x in (0, w - 1) and min(y, h - 1 - y) < CORNER_ARM) or (y in (0, h - 1) and min(x, w - 1 - x) < CORNER_ARM)}
    corners = [[CORNER if (x, y) in line else CORNER_SHADOW if (x - 1, y - 1) in line else 0 for x in range(BOX_W)]
               for y in range(BOX_H)]
    return [icon, frame(YELLOW), corners, frame(FRAME)]


def strip(width: int, pitch: int) -> list[list[int]]:
    """One row of squares, each around the middle of its field."""
    on = [c == "#" for c in SQUARE_DASHES]
    last = SQUARE - 1
    left = GRID_LEFT + (pitch - SQUARE) // 2
    out = [[0] * width for _ in range(SQUARE + 1)]
    for field in range((width - 3) // pitch):
        for y in range(SQUARE):
            for x in range(SQUARE):
                if (x in (0, last) and on[y]) or (y in (0, last) and on[x]):
                    out[y][left + field * pitch + x] = GRID_LINE
    for y in range(SQUARE, 0, -1):              # shadow one pixel to the right and below, as in the stock grid
        for x in range(1, width):
            if out[y][x] == 0 and out[y - 1][x - 1] == GRID_LINE:
                out[y][x] = GRID_SHADOW
    return out


def record_blob(pics: list[list[list[int]]], at: int, first4: int) -> tuple[bytes, int]:
    """Pictures, 24-byte headers and the pointer table for address at -> (bytes, address of the pointers). The OSD engine reads the
    pictures itself, so the headers name them by their uncached address, as the stock headers do. first4: pictures from here on have 4-bit colours."""
    data, heads = b"", b""
    for i, rows in enumerate(pics):
        bits = 4 if i >= first4 else 8
        p = picture4(rows) if bits == 4 else picture(rows)
        heads += struct.pack("<6H3I", 14, len(rows[0]), len(rows), bits, 0, 0, len(p), at + len(data) + UNCACHED, 0)
        data += p + bytes(-len(p) % 4)
    ptrs = b"".join(struct.pack("<I", at + len(data) + 24 * i) for i in range(len(pics)))
    return data + heads + ptrs, at + len(data) + len(heads)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_small_target requires layout v2 with feature_sec1_ext")
    edits: list[dict] = []
    allow: list[tuple[int, int]] = []

    def at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base:addr - base + n])

    def patch(addr: int, stock: bytes, new: bytes, why: str, *, site: bool = True) -> None:
        if at(addr, len(stock)) != stock or len(new) != len(stock):
            raise RuntimeError(f"feature_small_target: unexpected bytes at {addr:#x}: {at(addr, len(stock)).hex()}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock.hex(), "new": new.hex(),
                      "why": f"small_target: {why}"})
        if site:
            allow.append((addr, addr + len(new)))

    # ---- the value itself ----
    if struct.unpack("<4H", at(LINK, 8)) != (AREA, AREA, SMALL_FLAG, 3200):
        raise RuntimeError("feature_small_target: settings 163 and 1557 are not linked as in the stock firmware")
    values = struct.unpack("<4I", at(VREC_NEW[2], 16))
    members = [struct.unpack("<16I", at(VREC_NEW[1] + 64 * i, 64)) for i in range(4)]
    check_rows(values, members)
    patch(VREC, struct.pack("<5I", *VREC_STOCK), struct.pack("<5I", *VREC_NEW), "Small can be chosen again (setting 163 = 2)")

    # ---- focus area and the box the AF routine draws ----
    for addr, op, why in WINDOW_SITES:
        patch(addr, bytes([op, WINDOW_STOCK]), bytes([op, WINDOW]), f"{why} {WINDOW_STOCK} -> {WINDOW}")
    for addr, old, new, why in DRAWN_SITES:
        stock = at(addr, 2)
        if stock[1] != old & 0xFF:
            raise RuntimeError(f"feature_small_target: box code at {addr:#x} is not stock")
        patch(addr, stock, bytes([stock[0], new & 0xFF]), f"drawn box, {why} {old:+d} -> {new:+d}")

    # ---- screens: the row of value 4 becomes the row of Small ----
    def row(table: int, n: int, result: int | None = None) -> None:
        rows = [struct.unpack("<II", at(table + 8 * i, 8)) for i in range(n)]
        if [k for k, _ in rows].count(FIVE) != 1 or [k for k, _ in rows].count(1) != 1 or any(k == SMALL for k, _ in rows):
            raise RuntimeError(f"feature_small_target: table {table:#x} is not stock")
        i = [k for k, _ in rows].index(FIVE)
        new = dict(rows)[1] if result is None else result
        patch(table + 8 * i, struct.pack("<II", *rows[i]), struct.pack("<II", SMALL, new), f"screen table {table:#x}: Small")
    for t in (*TABLES4, *FRAME_TABLES):
        row(t, 4)
    for t in TABLES3:
        row(t, 3)
    row(ICON_TABLE, 4, 3)
    for slot in ICON_SLOTS:
        patch(slot, struct.pack("<I", ICON_SLOT_STOCK), struct.pack("<I", RID0), "area icon of the AF target screen")

    # ---- pictures and code (Section 1 extension) ----
    pics = pictures()
    if "feature_menu_a2" in helpers.get("selected_modules", ()):      # its page icons follow ours (feature_menu_a2/icons.py)
        spec = importlib.util.spec_from_file_location("menu_a2_icons", Path(__file__).resolve().parents[1] / "feature_menu_a2/icons.py")
        icons = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(icons)
        if icons.RID0 != RID0 + len(pics):
            raise RuntimeError("feature_small_target: the ids of the menu icons do not follow this module's pictures")
        pics += icons.pictures()
    first4, strips = len(pics), {}
    for width, _, (pitch, _) in GRIDS:
        if (width, pitch) not in strips:
            strips[width, pitch] = len(pics)
            pics.append(strip(width, pitch))
    size = len(record_blob(pics, 0, first4)[0])
    pic_at = alloc.allocate("feature_small_target_pics", size)
    blob, ptrs = record_blob(pics, pic_at, first4)
    boxes = b"".join(struct.pack("<4H", lo, hi, RID0 + i, 0) for lo, hi, i in BOXES) + bytes(8)
    rows = b"".join(struct.pack("<4I", RID0 + strips[width, px], GRID_TOP + (py - SQUARE) // 2, py, (height - 3) // py)
                    for width, height, (px, py) in GRIDS)
    box_at = alloc.allocate("feature_small_target_boxes", len(boxes))
    rows_at = alloc.allocate("feature_small_target_grids", len(rows))
    patch(pic_at, b"\xff" * len(blob), blob, f"icon and boxes ({len(blob)} B)", site=False)
    patch(box_at, b"\xff" * len(boxes), boxes, "box pictures to replace", site=False)

    patch(rows_at, b"\xff" * len(rows), rows, "rows of squares of each grid", site=False)

    equ = {"ST_GRID_ID0": GRID_ID0, "ST_NGRID": len(GRIDS), "ST_GRIDS": rows_at, "ST_SQUARE": SQUARE + 1,
           "ST_RID0": RID0, "ST_NRID": len(pics), "ST_PTRS": ptrs, "ST_BOXES": box_at, "ST_BOX_W": BOX_W, "ST_BOX_H": BOX_H}
    src = "".join(f"    .equ {k}, {v:#x}\n" for k, v in equ.items()) + (Path(__file__).resolve().parent / "small_target.s").read_text()
    syms = {"SETTING_MANAGER": 0x607F2719, "DRAW_ID": 0x60D05B2D,
            # class tables of the two windows that hold the grid (its widget at +804), and of the picture widget
            "AF_SCREEN": 0x61047B50, "AF_SCREEN_INFO": 0x61046634, "ICON_WIDGET": 0x60F9850C}
    for _, _, _, s in SITES:
        syms.update(s)
    sized, _ = helpers["assemble_asm"](src, alloc.cursor, syms, audit=False)
    code_at = alloc.allocate("feature_small_target_code", len(sized))
    code, out = helpers["assemble_asm"](src, code_at, syms)
    helpers["audit_no_image_stores"](code, code_at, "feature_small_target")
    patch(code_at, b"\xff" * len(code), code, f"code ({len(code)} B)", site=False)
    for name, site, stock, _ in SITES:
        patch(site, bytes.fromhex(stock), b"\xdc" + struct.pack("<i", out[name] - site) + b"\xcb", f"{site:#x} -> {name}")

    call = b"\xdd%s\xf0\x20"          # call X,[d2,d3,a2,a3],32
    patch(GRID_SITE, call.replace(b"%s", struct.pack("<i", syms["DRAW_ID"] - GRID_SITE)),
          call.replace(b"%s", struct.pack("<i", out["st_grid"] - GRID_SITE)), f"{GRID_SITE:#x} -> st_grid")

    return {"name": "feature_small_target", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"small_target_pics": hex(ptrs), **{k: hex(v) for k, v in out.items() if k.startswith("st_")}}}


def check_rows(values, members) -> None:
    """The stock rows the new record points at: {163, 1557} = group (2,0), all (0,0), single (1,0), small (1,1)."""
    want = {3: (2, 0), 0: (0, 0), 1: (1, 0), SMALL: (1, 1)}
    if values != (3, 0, 1, SMALL) or members != [want[v] + (0,) * 14 for v in values]:
        raise RuntimeError("feature_small_target: the stock rows for the four AF areas are not where they should be")
