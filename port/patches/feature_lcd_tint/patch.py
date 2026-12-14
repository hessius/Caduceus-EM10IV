"""Tier -1: LCD green/magenta trim (display-only data edit).

E140 panel table: 0x60244746, 225 rows x 26 B.
Row layout: +0 mode (0x80/0x91), +1 0x01, +2 R, +3 0x01, +4 G, +5 0x01, +6 B.
Stock rows attenuate G against R/B (the magenta cast). This patch raises G by
8% (clamped) across the 15 colour-temp steps, matching the upstream E-P7 fix.
"""
from __future__ import annotations

TABLE = 0x60244746
ROWS, ROW = 225, 26
SINGLES = (0x60244556, 0x6024461A, 0x60245E92)
DEFAULT_PCT = 8.0
DEFAULT_SPAN = 16.0
NEUTRAL_G = 0xE0


def _trim(g: int, pct: float) -> int:
    return max(0, min(0xFF, int(g * (1 + pct / 100) + 0.5)))


def _step_rgb(c: int, pct: float, span: float):
    g = pct + (c - 7) / 7 * span
    if c == 7:
        return 0x91, 0x00, _trim(NEUTRAL_G, pct), 0x00
    ratio = NEUTRAL_G / 0xFF * (1 + g / 100)
    if ratio <= 1:
        return 0x80, 0xFF, max(0, min(0xFF, int(255 * ratio + 0.5))), 0xFF
    rb = int(255 / ratio + 0.5)
    return 0x80, rb, 0xFF, rb


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    off = TABLE - base
    old = bytes(main_dec[off:off + ROWS * ROW])
    if len(old) != ROWS * ROW:
        raise RuntimeError("LCD table outside decoded image")
    new = bytearray(old)
    for r in range(ROWS):
        o = r * ROW
        if old[o + 1] != 0x01 or old[o] not in (0x80, 0x91):
            raise RuntimeError(f"LCD table row {r} unexpected: {old[o:o + 8].hex()}")
        mode, red, green, blue = _step_rgb(r % 15, DEFAULT_PCT, DEFAULT_SPAN)
        new[o + 0] = mode
        new[o + 2] = red
        new[o + 4] = green
        new[o + 6] = blue
    edits = [{
        "kind": "0x100",
        "addr": f"0x{TABLE:08x}",
        "expect": old.hex(),
        "new": bytes(new).hex(),
        "why": f"LCD panel 0xd9 green/magenta trim +{DEFAULT_PCT:g}% (225 rows x 26 B)",
    }]
    allow = [(TABLE, TABLE + ROWS * ROW)]
    green = _trim(NEUTRAL_G, DEFAULT_PCT)
    for a in SINGLES:
        b = main_dec[a - base]
        if b != NEUTRAL_G:
            raise RuntimeError(f"LCD init/template G at {a:#x} is {b:#x}, expected {NEUTRAL_G:#x}")
        edits.append({
            "kind": "0x100",
            "addr": f"0x{a:08x}",
            "expect": f"{b:02x}",
            "new": f"{green:02x}",
            "why": "LCD panel 0xd9 G gain (init/template, step-7 value)",
        })
        allow.append((a, a + 1))
    return {"name": "feature_lcd_tint", "edits": edits, "allowlisted_sites": allow}
