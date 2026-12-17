#!/usr/bin/env python3
"""Exact E140 reference model of feature_border (bd_run + cr_bdc on YCbYCr 4:2:2 0x0302).

Matches port/patches/feature_border/border.s bit-for-bit:
  - White (+1..+5): 0x80ff80ff (Y0=255, Cb=128, Y1=255, Cr=128)
  - Black (-1..-5): 0x80008000 (Y0=0,   Cb=128, Y1=0,   Cr=128)
  - Widths: B = max(1, (min(Wc, Hc) * T[|level| - 1]) >> 16), Bp = (B + 1) >> 1 pairs
  - Crop-aware sub-rectangle cr_bdc for Image Aspect ids 1..9 with outward preview
    margin MR=32 rows / MP=16 pairs on cut sides when buffer is larger than crop.
"""
from __future__ import annotations

import numpy as np

T = (983, 1966, 2949, 3932, 4915)  # 1.5%, 3.0%, 4.5%, 6.0%, 7.5% in 1/65536
WORD = np.array([255, 128, 255, 128], np.uint8)
BLACK = np.array([0, 128, 0, 128], np.uint8)

MR, MP = 32, 16
CROPS = {
    2: (1, 2, 3, 3, 23),    # 3:2
    3: (1, 9, 16, 3, 127),  # 16:9
    4: (2, 1, 1, 4, 0),     # 1:1
    5: (2, 5, 4, 4, 32),    # 5:4
    6: (1, 24, 65, 4, 520), # XPan 65:24
    7: (1, 9, 21, 4, 168),  # 21:9
    9: (2, 3, 4, 4, 32),    # 3:4
}


def widths(w: int, h: int, level: int) -> tuple[int, int]:
    """Return (B rows, Bp pairs) for w x h at signed level -5..+5 (nonzero)."""
    b = max(1, (min(w, h) * T[abs(level) - 1]) >> 16)
    return b, (b + 1) // 2


def crop_area(w: int, h: int, aspect_id: int) -> tuple[int, int, int, int]:
    """Exact cr_bdc model: returns (x0_pairs, y0_rows, wc, hc)."""
    if aspect_id not in CROPS:
        return 0, 0, w, h
    side, num, den, q, add = CROPS[aspect_id]
    xc = (((w if side == 1 else h) * num + add) // (den << q)) << q
    if side == 1 and xc < h:
        return 0, ((h - xc) // 2) & ~1, w, xc
    if side == 2 and xc < w:
        return (w - xc) // 4, 0, xc, h
    return 0, 0, w, h


def ok(w: int, h: int, pitch_bytes: int, level: int) -> bool:
    return 1 <= abs(level) <= 5 and 64 <= w <= 8192 and w % 4 == 0 and 64 <= h <= 8192 and pitch_bytes >= 2 * w


def border(buf: np.ndarray, w: int, h: int, pitch_bytes: int, level: int, aspect_id: int = 1) -> str:
    """Apply bd_run in-place on uint8 buffer (h * pitch_bytes); returns 'on' or 'off'."""
    if not ok(w, h, pitch_bytes, level):
        return "off"
    w0, h0 = w, h
    x0, y0, wc, hc = crop_area(w, h, aspect_id)
    b, bp = widths(wc, hc, level)
    mr = min(MR, y0) if hc < h0 else 0
    mp = min(MP, x0) if wc < w0 else 0
    y0, hc, b = y0 - mr, hc + 2 * mr, b + mr
    x0, wc, bp = x0 - mp, wc + 4 * mp, bp + mp
    p = wc // 2
    b = min(b, hc // 2)
    bp = min(bp, p // 2)
    rows = buf.reshape(-1, pitch_bytes)[y0 : y0 + hc]
    pairs = rows[:, 4 * x0 : 4 * (x0 + p)].reshape(hc, p, 4)
    word = WORD if level > 0 else BLACK
    pairs[:b] = word
    pairs[hc - b :] = word
    pairs[b : hc - b, :bp] = word
    pairs[b : hc - b, p - bp :] = word
    return "on"


if __name__ == "__main__":
    sizes = {
        "4:3 (5184x3888)": (5184, 3888, 1),
        "3:2 (5184x3456)": (5184, 3888, 2),
        "16:9 (5184x2920)": (5184, 3888, 3),
        "1:1 (3888x3888)": (5184, 3888, 4),
        "XPan (5184x1920)": (5184, 3888, 6),
        "21:9 (5184x2224)": (5184, 3888, 7),
        "3:4 (2912x3888)": (5184, 3888, 9),
    }
    for name, (w, h, asp) in sizes.items():
        _, _, wc, hc = crop_area(w, h, asp)
        print(
            f"{name:<18} crop={wc}x{hc}: "
            + ", ".join(f"{lv}:{widths(wc, hc, lv)[0]}px" for lv in range(1, 6))
        )
