"""Cross and Ticks (--grid-cross): two more choices, 10 and 11, in the camera's Displayed Grid lists for stills (setting 155) and
movie (447), drawn on the stock grid widget in the stock grid colour, inside the crop (port/docs/v0.5.4_lines.md).
Off by default, emulator-only."""

from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
STR_TEXT = 1123 << 16 | 5                   # a menu label of our own: {value, STR_TEXT, address of the text} (as feature_high_res)
KINDS = ((10, b"Cross\0"), (11, b"Ticks\0"))
STOCK_VALUES = (0, 5, 6, 1, 7, 8, 9)
ASPECTS = (1, 2, 3, 4, 9, 6, 7)             # 4:3, 3:2, 16:9, 1:1, 3:4, XPan, 21:9
# Picture on the display {x0, y0, x1, y1}, by display (LCD, EVF, HDMI) and aspect: port/docs/photo_borders_lv.md section 3.2
RECTS = ((40, 0, 679, 479), (0, 0, 719, 479), (0, 37, 719, 441), (120, 0, 599, 479), (180, 0, 539, 479), (0, 105, 719, 374), (0, 87, 719, 392),
         (0, 0, 639, 479), (0, 27, 639, 452), (0, 60, 639, 419), (80, 0, 559, 479), (140, 0, 499, 479), (0, 120, 639, 359), (0, 104, 639, 375),
         (90, 0, 629, 479), (56, 0, 663, 479), (0, 0, 719, 479), (157, 0, 562, 479), (208, 0, 511, 479), (0, 80, 719, 399), (0, 59, 719, 420))
RID = 0x7E80                                # picture ids 0x7E80 .. 0x7EA9; --xpan has 0x7E00 .. 0x7E05
COLOUR = 0x7E
DRAW_SYMS = {"E140_GD_OFFSET_RECT": 0x60D0C664, "E140_GD_INTERSECT_RECT": 0x60D0C5C1, "E140_GD_FILL_RECT": 0x60D083F8,
             "E140_SET_IMAGE_PTR": 0x60D444DE}
SYMS = {**DRAW_SYMS, "E140_GUI_SET_ICON": 0x60E77623, "E140_GRID_COLOUR": 0x60E2779A, "E140_GC_BUILD_RESUME": 0x60E27543,
        "E140_GC_BIND_RESUME": 0x60D9A176, "E140_GC_DRAW_RESUME": 0x60D058AE}
HOOKS = ((0x60E2753D, "5a14aa00c818", "gc_build", "grid builder: picture id of Cross and Ticks"),
         (0x60D9A16F, "ddb4d40d00a00c", "gc_bind", "grid widget: our picture"),
         (0x60D058A8, "4214f001f060", "gc_draw", "osd_icon_draw: Cross and Ticks"))
VALID = ((155, 0x604D13B4, 0x604CDF00), (447, 0x604D1E90, 0x604CE150))        # {0x80 << 16 | setting, list, 0, n, flags}
# Choices {value, text id << 16 | 4, conditions}. The settings' records count 9: the last two are the first of the next list, and no
# value of these settings; ours take their place.
MENU_LISTS = ((0x6119DA10, 0x611994C4, (0x611A1A70, 0x611A1A94)), (0x6119A65C, 0x611994C4, (0x611A1A80, 0x611A1AA4)),
              (0x611AA648, 0x611A6084, (0x611AE6A8, 0x611AE6CC)), (0x611A721C, 0x611A6084, (0x611AE6B8, 0x611AE6DC)))


def header(w: int, h: int) -> str:
    """A picture header that stock code only measures: format 10 (transparent), size, no pixels."""
    return f"    .short 10, {w}, {h}, 8, 1, 0\n    .long 0, 0, 0\n"


class Patch:
    """Edits with their stock bytes checked, and room in the Section 1 extension."""

    def __init__(self, name: str, cfg: dict, main_dec: bytes, helpers: dict):
        self.name, self.dec, self.helpers = name, main_dec, helpers
        self.base, self.alloc = int(cfg["stock"]["main_base"], 16), helpers.get("reloc1")
        self.edits: list[dict] = []
        self.allow: list[tuple[int, int]] = []
        if self.alloc is None:
            raise RuntimeError(f"{name}: needs layout v2 with feature_sec1_ext")

    def stock(self, addr: int, n: int) -> bytes:
        return bytes(self.dec[addr - self.base:addr - self.base + n])

    def put(self, addr: int, old: bytes, new: bytes, why: str) -> None:
        if self.stock(addr, len(old)) != old or len(new) != len(old):
            raise RuntimeError(f"{self.name}: {why} @{addr:#x}: not as studied ({self.stock(addr, len(old)).hex()})")
        self.edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": old.hex(), "new": new.hex(), "why": f"{self.name}: {why}"})
        self.allow.append((addr, addr + len(old)))

    def words(self, addr: int, old: tuple, new: tuple, why: str) -> None:
        self.put(addr, struct.pack(f"<{len(old)}I", *old), struct.pack(f"<{len(new)}I", *new), why)

    def add(self, what: str, data: bytes) -> int:
        at = self.alloc.allocate(f"{self.name} {what}", len(data), align=4)
        if self.stock(at, len(data)) != b"\xff" * len(data):
            raise RuntimeError(f"{self.name}: no free space for {what}")
        self.edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * len(data), "new": data.hex(),
                           "why": f"{self.name}: {what} ({len(data)} B)"})
        return at

    def code(self, src: str, syms: dict, data_label: str, hooks: tuple) -> dict:
        asm = self.helpers["assemble_asm"]
        size = len(asm(src, self.alloc.start, syms, audit=False)[0])
        at = self.alloc.allocate(self.name, size, align=4)
        blob, sy = asm(src, at, syms, audit=False)
        if len(blob) != size or self.stock(at, size) != b"\xff" * size:
            raise RuntimeError(f"{self.name}: no free space for the code")
        for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
            self.helpers[audit](blob[:sy[data_label] - at], at, self.name)
        self.edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(), "why": f"{self.name}: code ({size} B)"})
        for site, old, label, why in hooks:
            old = bytes.fromhex(old)
            self.put(site, old, b"\xdc" + struct.pack("<i", sy[label] - site) + b"\xcb" * (len(old) - 5), why)
        return sy

    def result(self, symbols: dict) -> dict:
        return {"name": self.name, "edits": self.edits, "allowlisted_sites": self.allow, "symbols": symbols}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    p = Patch("feature_grid_cross", cfg, main_dec, helpers)
    src = (HERE / "grid_cross.s").read_text() + (HERE / "fill_rect.s").read_text()
    src += ("    .balign 4\ngc_data:\ngc_ptrs:\n" + "    .long gc_hdr\n" * 42 + "gc_hdr:\n" + header(640, 480)
            + "gc_rects:\n" + "".join(f"    .short {', '.join(map(str, r))}\n" for r in RECTS)
            + f"gc_asp:\n    .byte {', '.join(map(str, ASPECTS))}, 0\n")
    sy = p.code(f"    .equ GC_RID, {RID:#x}\n    .equ GC_COLOUR, {COLOUR:#x}\n" + src, SYMS, "gc_data", HOOKS)
    values = p.add("values", bytes(STOCK_VALUES + tuple(v for v, _ in KINDS)))
    for sid, rec, lst in VALID:
        if p.stock(lst, 7) != bytes(STOCK_VALUES):
            raise RuntimeError(f"feature_grid_cross: values of setting {sid}: not as studied")
        old = (0x80 << 16 | sid, lst, 0)
        p.put(rec, struct.pack("<3IH", *old, 7), struct.pack("<3IH", old[0], values, 0, 9), f"setting {sid}: values allowed, with 10 and 11")
    texts = [(v, p.add(t[:-1].decode(), t)) for v, t in KINDS]
    for lst, cond, refs in MENU_LISTS:
        rows = [struct.unpack("<3I", p.stock(lst + 12 * i, 12)) for i in range(7)]
        if tuple(r[0] for r in rows) != STOCK_VALUES or any(r[2] != cond for r in rows):
            raise RuntimeError(f"feature_grid_cross: menu list {lst:#x}: not as studied")
        new = p.add(f"menu list {lst:#x}", b"".join(struct.pack("<3I", *r) for r in (*rows, *((v, STR_TEXT, t) for v, t in texts))))
        for ref in refs:
            p.words(ref, (lst, 9), (new, 9), "Displayed Grid: choices with Cross and Ticks")
            helpers.setdefault("grid_cross_lists", {})[ref] = new
    return p.result({k: hex(sy[k]) for k in ("gc_build", "gc_bind", "gc_draw", "gc_paint", "gc_ptrs", "gc_rects")})
