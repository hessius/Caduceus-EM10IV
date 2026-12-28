"""feature_lens_corr: button function "Lens Corr." - distortion and colour fringe correction off for every lens.

See lens_corr.s and port/docs/lens_correction.md. E140 already has an unused button function, TFT_BACKLIGHT (value 285,
action 28): it is in every menu, help and dispatch table, but in no list of allowed values, so nobody can choose it. This
module gives it a new action, new texts and a place in the value lists of the buttons; no table grows.
"""
from __future__ import annotations

import struct
from pathlib import Path

FUNC, ACTION, OFF_FUNC = 285, 28, 3200
LC_OFF = 0xA2682CD8        # alignment pad below the lens context buffer (0xa2682d00), after panapring_state (16 B)
SEC1_AT, SEC1_LIMIT = 0x60210768, 0x602107D4     # Sec 1 tail: after feature_panapring, before .hlc_ztab

LIVE_SITE, LIVE_STOCK = 0x601F8B21, "c805cc9200"        # beq 0x601f8b26; jmp 0x601f8bb5
DIST_SITE, DIST_STOCK = 0x603F802A, "f042f8e007"        # movbu (a2),d0; and 7,d0
CA_SITE, CA_STOCK = 0x603F809B, "f042f8e020"            # movbu (a2),d0; and 32,d0
SWITCH = 0x60F34ED0 + 4 * (ACTION - 1)                  # jump table of the button actions 1..89
SWITCH_STOCK = 0x60CDC146
DISPATCH = 0x60F25AF0                                   # {value, action, 69}

# Value lists: six buttons have the same 28 values, one list each, back to back. One longer copy serves all six; the lists
# of the other buttons move into the room of the five spare ones.
LISTS = 0x604CD5C4
LISTS_END = 0x604CD714
VREC = 0x604CEED4
LONG = {212: 571, 213: 573, 214: 572, 215: 1266, 216: 54, 217: 55}      # validator record: setting id
SHORT = {209: 47, 210: 49, 211: 48}
LFN = {218: 56}
ARROWS = {219: 51, 220: 53}
BTN_FN = (209, 210, 211, 213, 214)      # settings 47, 49, 48, 573, 572: feature_btn_fn's records when it is selected
SOURCES = {**{r: (LISTS + 56 * i, 28) for i, r in enumerate(LONG)},
           209: (0x604CD57C, 12), 210: (0x604CD594, 12), 211: (0x604CD5AC, 12), 218: (0x604CD714, 29), 219: (0x604CD74E, 8), 220: (0x604CD75E, 8)}

LABEL, HELP = b"Lens Corr.", b"Turn lens correction on or off."
# rows {value, kind, id, text}: stock (kind, id) -> new text. Kind 5 = text at the pointer.
ROWS = (
    (0x6119D3B0, 3, 54, LABEL, "menu option"),
    (0x611A9FE8, 3, 54, LABEL, "menu option (second tree)"),
    (0x611B86FC, 4, 361, LABEL, "help title"),
    (0x611B89CC, 4, 368, HELP, "help text"),
)


# The sign in live view: 5 x 7 letters, drawn twice as large, as filled rectangles (sign.s).
SIGN = "LENS CORR OFF"
FONT = {
    "L": "10000 10000 10000 10000 10000 10000 11111", "E": "11111 10000 10000 11110 10000 10000 11111",
    "N": "10001 11001 11001 10101 10011 10011 10001", "S": "01111 10000 10000 01110 00001 00001 11110",
    "C": "01110 10001 10000 10000 10000 10001 01110", "O": "01110 10001 10001 10001 10001 10001 01110",
    "R": "11110 10001 10001 11110 10100 10010 10001", "F": "11111 10000 10000 11110 10000 10000 10000",
    " ": "00000 00000 00000 00000 00000 00000 00000",
}


def sign_rects() -> list[tuple[int, int, int, int]]:
    """{x0, y0, x1, y1} from the sign's corner, both ends included: the box, then the letters."""
    out = [(0, 0, 12 * len(SIGN) + 5, 21)]
    for i, ch in enumerate(SIGN):
        left = {(x, y) for y, row in enumerate(FONT[ch].split()) for x, bit in enumerate(row) if bit == "1"}
        while left:                       # the tallest or the widest bar from the first pixel that is left
            x, y = min(left, key=lambda p: (p[1], p[0]))
            w = h = 1
            while (x + w, y) in left:
                w += 1
            while (x, y + h) in left:
                h += 1
            w, h = (w, 1) if w >= h else (1, h)
            left -= {(x + a, y + b) for a in range(w) for b in range(h)}
            x0, y0 = 4 + 12 * i + 2 * x, 4 + 2 * y
            out.append((x0, y0, x0 + 2 * w - 1, y0 + 2 * h - 1))
    return out


def with_sign(border_src: str) -> str:
    """border.s with the calls of the sign (used by feature_border when this module is selected). lc_sign_paint = address of
    sign_blob(): a linker symbol, because the assembler takes an .equ address in a call for a distance."""
    return f"    .equ ENABLE_LENS_CORR, 1\n    .equ LC_OFF, {LC_OFF:#x}\n{border_src}\n"


def sign_blob(helpers: dict, at: int, fill_rect: int) -> bytes:
    """sign.s and its rectangles, for address at. feature_border places it: it needs that module's rectangle routine."""
    rects = sign_rects()
    src = ((Path(__file__).resolve().parent / "sign.s").read_text() + f"\n    .equ LC_SIGN_N, {len(rects)}\n    .balign 4\nlc_sign_tbl:\n"
           + "".join("    .byte " + ", ".join(map(str, r)) + "\n" for r in rects))
    blob, sym = helpers["assemble_asm"](src, at, {"FILL_RECT": fill_rect}, audit=False)
    code = blob[:sym["lc_sign_tbl"] - at]
    for name in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[name](code, at, "feature_lens_corr sign")
    return blob


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_lens_corr requires layout v2 with feature_sec6_ext")
    reloc = helpers.get("reloc1") or reloc       # the Section 1 extension (copied first) has more room than the Sec 6 window
    if "feature_border" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_lens_corr requires feature_border: its sign in live view is drawn there")
    edits: list[dict] = []
    allow: list[tuple[int, int]] = []

    def at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base:addr - base + n])

    def patch(addr: int, stock: bytes, new: bytes, why: str, *, site: bool = True, **extra) -> None:
        if at(addr, len(stock)) != stock or len(new) != len(stock):
            raise RuntimeError(f"feature_lens_corr: unexpected bytes at {addr:#x}: {at(addr, len(stock)).hex()}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock.hex(), "new": new.hex(),
                      "why": f"lens_corr: {why}", **extra})
        if site:
            allow.append((addr, addr + len(new)))

    # ---- code ----
    src = (Path(__file__).resolve().parent / "lens_corr.s").read_text()
    syms = {"LC_OFF": LC_OFF, "LIVE_ON": 0x601F8B26, "LIVE_DONE": 0x601F8BB5, "DIST_ON": 0x603F802F,
            "DIST_NONE": 0x603F808A, "CA_ON": 0x603F80A0, "CA_NONE": 0x603F80D8, "ACT_BEGIN": 0x60CD071E}
    sized, _ = helpers["assemble_multi_asm"](src, regions={".text": (SEC1_AT, SEC1_LIMIT), ".text_btn": reloc_range(reloc)},
                                             syms=syms, audit=False)
    btn_at = reloc.allocate("feature_lens_corr_btn", len(sized[".text_btn"]))
    secs, out = helpers["assemble_multi_asm"](
        src, regions={".text": (SEC1_AT, SEC1_LIMIT), ".text_btn": (btn_at, btn_at + len(sized[".text_btn"]))}, syms=syms)
    patch(SEC1_AT, b"\xff" * len(secs[".text"]), secs[".text"], f"live view and photo hooks ({len(secs['.text'])} B)", site=False)
    patch(btn_at, b"\xff" * len(secs[".text_btn"]), secs[".text_btn"], "button action", site=False)
    for site, stock, name in ((LIVE_SITE, LIVE_STOCK, "lc_live"), (DIST_SITE, DIST_STOCK, "lc_dist"), (CA_SITE, CA_STOCK, "lc_ca")):
        patch(site, bytes.fromhex(stock), b"\xdc" + struct.pack("<i", out[name] - site), f"{site:#x} -> {name}")
    if at(DISPATCH, 12) != struct.pack("<III", FUNC, ACTION, 69):
        raise RuntimeError("feature_lens_corr: dispatch row of value 285 is not stock")
    patch(SWITCH, struct.pack("<I", SWITCH_STOCK), struct.pack("<I", out["lc_btn"]), f"button action {ACTION} -> lc_btn")

    helpers["audit_no_image_stores"](secs[".text"], SEC1_AT, "feature_lens_corr .text")
    helpers["audit_no_image_stores"](secs[".text_btn"], btn_at, "feature_lens_corr .text_btn")

    # ---- texts ----
    text_at = {}
    for text in (LABEL, HELP):
        data = text + b"\0" * (4 - len(text) % 4)
        text_at[text] = reloc.allocate(f"feature_lens_corr_text{len(text_at)}", len(data))
        patch(text_at[text], b"\xff" * len(data), data, "text", site=False)
    for row, kind, ident, text, why in ROWS:
        stock = at(row, 12)
        if struct.unpack("<IHH", stock[:8]) != (FUNC, kind, ident):
            raise RuntimeError(f"feature_lens_corr: row {row:#x} is not stock")
        patch(row, stock, struct.pack("<IHHI", FUNC, 5, 0, text_at[text]), why)

    # ---- value lists ----
    adds = [(FUNC, SOURCES)]
    if "feature_screenshot" in helpers["selected_modules"]:       # its button function is in the same lists
        adds.append(helpers["load_module"]("feature_screenshot").LIST_ENTRY)
    value_lists(at, patch, adds, helpers["selected_modules"], helpers["load_module"]("feature_btn_fn").SCP_LIST_ENTRY)

    return {"name": "feature_lens_corr", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"lens_corr_off": hex(LC_OFF), **{k: hex(v) for k, v in out.items() if k.startswith("lc_")}}}


def value_lists(at, patch, adds, selected=(), scp=None) -> None:
    """New lists with more functions, each before Off. adds: [(function, records that get it)]. One module does it for all.
    With feature_btn_fn, that module owns the records of its five buttons (BTN_FN) and offers the functions there itself;
    scp = its SCP_LIST_ENTRY, for the other buttons."""
    skip = BTN_FN if "feature_btn_fn" in selected else ()
    if skip and scp:                      # its function "SCP" for the buttons that are not its own, before ours
        adds = [scp, *adds]
    lists, new, where = {}, b"", {}
    for rec, (addr, n) in SOURCES.items():
        if rec in skip:
            continue
        sid = {**LONG, **SHORT, **LFN, **ARROWS}[rec]
        if struct.unpack("<IIII", at(VREC + 20 * rec, 16)) != (0x800000 | sid, addr, 0, 0x20000 | 2 * n):
            raise RuntimeError(f"button functions: value list record of setting {sid} is not stock")
        vals = struct.unpack(f"<{n}H", at(addr, 2 * n))
        if any(f in vals for f, _ in adds) or vals[-1] != OFF_FUNC:
            raise RuntimeError(f"button functions: value list of setting {sid} is not stock")
        lists[rec] = vals[:-1] + tuple(f for f, recs in adds if rec in recs) + (OFF_FUNC,)
    for rec, vals in lists.items():
        if vals not in where:
            where[vals] = LISTS + len(new)
            new += struct.pack(f"<{len(vals)}H", *vals)
    if len({lists[r] for r in LONG if r in lists}) != 1 or LISTS + len(new) > LISTS_END:
        raise RuntimeError("button functions: the value lists do not fit")
    patch(LISTS, at(LISTS, len(new)), new, f"value lists with {', '.join(str(f) for f, _ in adds)} ({len(where)} lists)")
    for rec, vals in lists.items():
        a = VREC + 20 * rec + 4
        patch(a, at(a, 12), struct.pack("<III", where[vals], 0, 0x20000 | 2 * len(vals)), f"value list record {rec}")


def reloc_range(reloc) -> tuple[int, int]:
    return reloc.cursor, reloc.limit
