#!/usr/bin/env python3
"""Python reference for feature_look_curves (port/docs/v0.5.4_look_curves.md section 3).

Five-point R / G / B curve of Caduceus for OM-3 (androidfanman, Apache-2.0) plus feature_gamma's split-toning term.
CLI: stdin JSON [[base (256 ints), 15 values, split word], ...] -> stdout JSON [hex of R+G+B as LE u16, ...].
"""

from __future__ import annotations

import json
import struct
import sys

ST_K = [(7, 7, -57), (26, -4, -47), (37, -12, -33), (43, -18, -18), (39, -26, 29), (17, -19, 53),
        (-11, -5, 56), (-33, 9, 39), (-43, 18, 18), (-45, 24, -5), (-36, 25, -36), (-13, 17, -55)]


def split_field(b: int) -> tuple[int, int]:
    c, s = b & 15, b >> 4 & 15
    s -= 16 if s >= 8 else 0
    return (c, s) if c < 12 and s != 0 and -5 <= s <= 5 else (0, 0)


def div0(a: int, b: int) -> int:
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q


def curve(v: list[int]):
    """D(t) for five points -7..7, or None for a flat curve."""
    v = [max(-7, min(7, x)) for x in v]
    if not any(v):
        return None
    y = [48 * x for x in v]
    d = [4 * (y[i + 1] - y[i]) for i in range(4)]
    m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else div0(2 * d[i - 1] * d[i], d[i - 1] + d[i]) for i in range(1, 4)] + [d[3]]

    def delta(t: int) -> int:
        i = t >> 10
        s = (t & 1023) * 4
        s2 = s * s >> 12
        s3 = s2 * s >> 12
        return ((2 * s3 - 3 * s2 + 4096) * y[i] + (3 * s2 - 2 * s3) * y[i + 1]
                + (s3 - 2 * s2 + s) * (m[i] >> 2) + (s3 - s2) * (m[i + 1] >> 2)) >> 12
    return delta


def tables(base: list[int], values: list[int], split: int = 0) -> list[list[int]]:
    (cs, ss), (ch, sh) = split_field(split & 255), split_field(split >> 8 & 255)
    out = []
    for c in range(3):
        ks, kh = ST_K[cs][c] * ss, ST_K[ch][c] * sh
        d = curve(values[5 * c:5 * c + 5])
        cur, mx = [], 0
        for t in base:
            t = min(t, 4095)
            s = 4095 - t
            ws, wh = (t * s >> 12) * s >> 12, (t * t >> 12) * s >> 12
            v = t + ((ks * ws + kh * wh) >> 8) + (d(t) if d else 0)
            mx = max(mx, max(0, min(4095, v)))
            cur.append(mx)
        out.append(cur)
    return out


if __name__ == "__main__":
    print(json.dumps([b"".join(struct.pack("<256H", *t) for t in tables(*case)).hex() for case in json.load(sys.stdin)]))
