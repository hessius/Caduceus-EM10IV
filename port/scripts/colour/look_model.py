"""What a look should do to a colour: the reference for the colour test. Needs numpy.

A Python port of the Control Panel's preview (cakelesscoder/caduceus-ep7, webapp/src/preview.ts, tone.ts, split.ts, curves.ts,
Apache-2.0; split.ts originally from androidfanman/caduceus-om3), without grain, glow and vignette. It changes the colours of a finished
JPEG, so its input here is the camera's own JPEG of the same RAW without a look. It is written from the look format's side and
shares no code or table with the firmware patches: that is what makes it a check on them.

It is an approximation. Directions and proportions can be trusted, exact colours cannot (port/docs/colour_test.md).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

# The 12 sectors in look order: Y O OR R M V B BC C GC G YG. Centres and widths are of the camera's COLOR table, 32768 = 360 degrees
SECTORS = ("yellow", "orange", "orange-red", "red", "magenta", "violet", "blue", "blue-cyan", "cyan", "green-cyan", "green", "yellow-green")
CENTRE = np.array([12197, 9466, 8192, 6736, 3095, 30401, 28945, 27489, 24212, 20753, 16111, 15019]) / 32768 * 360 + 15
WIDTH = np.array([3823, 5461, 3959, 2685, 5006, 9057, 6872, 2867, 4642, 6690, 8055, 5643]) / 32768 * 360
GAIN_POS = np.array([240, 240, 240, 256, 369, 328, 382, 382, 300, 615, 400, 656])
GAIN_NEG = np.array([385, 385, 395, 493, 513, 395, 385, 385, 395, 395, 395, 395])
HUE_DEG = 5.5                       # degrees per hue step, + = toward the previous sector in the list (red -> orange)
LIGHT = [-300, -250, -200, -150, -100, -50, -25, 0, 25, 50, 100, 150, 200, 250, 300]    # native lightness for -7..7
CURVE_X = np.append(np.arange(16) * 16 / 255, 1)
CURVES = {
    "standard": [0, .274, .461, .583, .673, .743, .8, .846, .883, .912, .935, .953, .97, .984, .994, 1, 1],
    "auto": [0, .287, .461, .584, .673, .743, .8, .846, .883, .911, .935, .953, .97, .984, .994, 1, 1],
    "pale": [0, .292, .432, .537, .627, .701, .767, .827, .877, .916, .945, .966, .981, .992, .998, 1, 1],
    "light": [0, .369, .525, .633, .718, .782, .834, .879, .914, .94, .959, .973, .984, .992, .998, 1, 1],
    "pop": [0, .154, .301, .422, .525, .614, .691, .758, .814, .859, .895, .925, .952, .975, .993, 1, 1],
    "flat": [0, .349, .465, .552, .613, .662, .706, .744, .776, .82, .855, .882, .908, .932, .955, .978, 1],
    "log": [0, .408, .523, .603, .654, .703, .743, .776, .805, .845, .874, .896, .917, .938, .959, .98, 1],
}
CURVE_CHROMA = {"flat": .94, "log": .91}
SPLIT_K = [(7, 7, -57), (26, -4, -47), (37, -12, -33), (43, -18, -18), (39, -26, 29), (17, -19, 53),
           (-11, -5, 56), (-33, 9, 39), (-43, 18, 18), (-45, 24, -5), (-36, 25, -36), (-13, 17, -55)]
TONE = json.loads((Path(__file__).parent / "tone_hsm.json").read_text())
BASE_LUT = TONE["base_lut"]

YCC = np.array([[.299, .587, .114], [-.168736, -.331264, .5], [.5, -.418688, -.081312]])
RGB = np.array([[1, 0, 1.402], [1, -.344136, -.714136], [1, 1.772, 0]])


def to_linear(x):
    return np.where(x <= .04045, x / 12.92, ((np.maximum(x, 0) + .055) / 1.055) ** 2.4)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - .055)


def sector_weights(hue_deg):
    d = (np.asarray(hue_deg)[..., None] - CENTRE + 540) % 360 - 180
    w = np.maximum(np.cos(np.clip(d / WIDTH, -1, 1) * np.pi / 2), 0)
    s = w.sum(-1, keepdims=True)
    return np.where(s > 1e-6, w / np.maximum(s, 1e-6), 1 / 12)


def look_matrix(m):
    a, b, c, d, e, f = (v / 128 for v in m)
    return np.array([[1 - a - b, a, b], [c, 1 - c - d, d], [e, f, 1 - e - f]])


# --- tone: the camera's own Highlight / Shadow / Midtone arithmetic and the Blacks / Whites remap (tone.ts, integer-exact)
def _i32(v):
    return ((v + 0x80000000) & 0xFFFFFFFF) - 0x80000000


def _s16(v):
    return ((v & 0xFFFF) ^ 0x8000) - 0x8000


def _div(a, b):
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q


def _solve(xs, ys):
    n = len(xs)
    M, H, P = [0] * n, [0] * n, [0] * (n + 1)
    for i in range(n - 1):
        H[i] = xs[i + 1] - xs[i]
        P[i + 1] = _i32(_div(_i32((ys[i + 1] - ys[i]) * 1024), H[i]))
    M[1], P[1] = _i32(P[2] - P[1]), 2 * (xs[2] - xs[0])
    for i in range(1, n - 2):
        r = _div(_i32(H[i] * 1024), P[i])
        M[i + 1] = _i32(P[i + 2] - P[i + 1] - (_i32(r * M[i]) >> 10))
        P[i + 1] = _i32(2 * (xs[i + 2] - xs[i]) - (_i32(H[i] * r) >> 10))
    M[n - 2] = _i32(M[n - 2] - _i32(H[n - 2] * M[n - 1]))
    for k in range(n - 2, 0, -1):
        M[k] = _div(_i32(_i32(M[k] * 1024) - _i32(H[k] * M[k + 1])), P[k])
    return M


def _spline(x, xs, ys, M):
    lo, hi = 0, len(xs) - 1
    while lo < hi:
        mid = (lo + hi) >> 1
        if xs[mid] < x:
            lo = mid + 1
        else:
            hi = mid
    k = max(lo - 1, 0)
    h, t = xs[k + 1] - xs[k], x - xs[k]
    b = _i32(_div(_i32((ys[k + 1] - ys[k]) * 1048576), h) - _i32((2 * M[k] + M[k + 1]) * h))
    c = _div(_i32((M[k + 1] - M[k]) * t), h)
    return _i32(_i32(t * _i32(_i32(t * (3 * M[k] + c)) + b)) + _i32(ys[k] * 1048576) + 524288) >> 20


def bend(lut, h, s, m):
    """Highlights, Shadows, Midtones (-7..7) on a 256-entry tone table."""
    q = [_div(v * 4096, 7) for v in (h, m, s)]
    g = TONE["gains"]
    w = [(g["highlights"][j] * q[0] + g["midtones"][j] * q[1] + g["shadows"][j] * q[2]) // 4096 for j in range(8)]
    S, A = TONE["samples_k"], TONE["curve_a_x"]
    ya = list(A)
    ya[1] -= w[2]
    ya[3] += w[2]
    ma = _solve(A, ya)
    smp = [_s16(_spline(lut[x], A, ya, ma)) for x in S]
    if w[5] == 0:
        xs = TONE["curve_b_x"]
        ys = list(xs)
        ys[1] += w[3]
        ys[6] += w[4]
    else:
        xs = TONE["curve_c_x"]
        ys = list(xs)
        ys[1] += w[6]
        ys[3] += w[7]
        ys[2] += w[5]
    mc = _solve(xs, ys)
    out, prev = [], 0
    for x in smp:
        prev = max(prev, min(_s16(_spline(x, xs, ys, mc)), 1023))
        out.append(prev)
    md = _solve(S, out)
    L, d3, j = [0] * 256, out[0], 1
    L[0] = d3
    for a in range(2, 255, 2):
        if a < S[j]:
            v = _s16(_spline(a, S, out, md))
        else:
            v, j = out[j], j + 1
        d2 = max(d3, min(v, 1023))
        L[a - 1], L[a], d3 = (d3 + d2) >> 1, d2, d2
    L[255] = max(d3, min(out[26], 1023))
    return L


def ends(lut, B, W):
    """Blacks and Whites (-5..5) on a 256-entry tone table."""
    B, W = (int(np.clip(v, -5, 5)) for v in (B, W))
    if not B and not W:
        return list(lut)
    lo, hi, cb, cw = max(8 * B, 0), min(1023 + 10 * W, 1023), max(-12 * B, 0), max(12 * W, 0)
    out, prev = [], 0
    for v in lut:
        y = min(v, 1023)
        t = 1023 - y
        y = max(y - ((cb * ((((t * t) >> 10) * t) >> 10)) >> 10), 0)
        y = min(y + ((cw * ((((y * y) >> 10) * y) >> 10)) >> 10), 1023)
        prev = max(lo + ((y * (hi - lo) * 1025 + 0xFFFFF) >> 20), prev)
        out.append(prev)
    return out


def tone_lut(tone, base=BASE_LUT):
    h, m, s = (int(np.clip(tone.get(k, 0), -7, 7)) for k in ("highlights", "midtones", "shadows"))
    return ends(bend(base, h, s, m) if h or m or s else base, tone.get("blacks", 0), tone.get("whites", 0))


def params(look: dict) -> dict:
    """A look (as in make_looks_bin.py) -> what each stage of the model does. The emulator check fills the same dict from the
    camera's own tables instead."""
    tone = look.get("tone") or {}
    return {
        "matrix": look_matrix(look["matrix"]) if any(look.get("matrix") or []) else None,
        "curve": look.get("curve"),
        "tone_lut": tone_lut(tone) if any(tone.values()) else None,
        "hue": np.array(look.get("hue", [0] * 12), float) * HUE_DEG,
        "light": np.array([LIGHT[int(np.clip(v, -7, 7)) + 7] for v in look.get("light", [0] * 12)], float),
        "sat": np.array(look.get("sat", [0] * 12), float),
        "split": look.get("split"),
    }


def render(rgb, p: dict):
    """8-bit RGB colours (n x 3) without a look -> with it."""
    x = np.asarray(rgb, float) / 255
    if p["matrix"] is not None:
        x = to_srgb(to_linear(x) @ p["matrix"].T)
    if p["curve"] and p["curve"] != "standard":
        x = np.interp(np.interp(x, CURVES["standard"][:16], CURVE_X[:16]), CURVE_X, CURVES[p["curve"]])
        k = CURVE_CHROMA.get(p["curve"], 1)
        y = (x @ YCC[0])[:, None]
        x = np.clip(y + (x - y) * k, 0, 1)
    ycc = x @ YCC.T
    y, cb, cr = ycc.T
    if p["tone_lut"] is not None:
        y = np.interp(y, np.array(BASE_LUT) / 1023, np.array(p["tone_lut"]) / 1023)
    chroma = np.hypot(cb, cr)
    ang = np.arctan2(cr, cb)
    w = sector_weights(np.degrees(ang) % 360)
    s = p["sat"]
    mul = np.clip(1 + w @ (s * np.where(s >= 0, GAIN_POS, GAIN_NEG) / 5 * 1.5) / 1000, 0, 3)
    ang = ang + np.radians(w @ p["hue"])
    y = y + w @ p["light"] / 4096 * np.minimum(1, chroma / .25)
    x = np.clip(np.stack([y, chroma * mul * np.cos(ang), chroma * mul * np.sin(ang)], 1) @ RGB.T, 0, 1)
    sp = p["split"]
    if sp and (sp.get("sh") or sp.get("hl")):
        t = np.arange(256) * 4095 / 255
        r = 4095 - t
        ws, wh = t * r / 4096 * r / 4096, t * t / 4096 * r / 4096
        for c in range(3):
            k = (SPLIT_K[sp.get("sh_color", 0)][c] * sp.get("sh", 0) * ws + SPLIT_K[sp.get("hl_color", 0)][c] * sp.get("hl", 0) * wh) / 256
            x[:, c] = np.interp(x[:, c] * 255, np.arange(256), np.maximum.accumulate(np.clip(t + k, 0, 4095)) / 4095)
    return x * 255


def lab(rgb):
    m = np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]])
    v = to_linear(np.clip(np.asarray(rgb, float), 0, 255) / 255) @ m.T / [.95047, 1, 1.08883]
    f = np.where(v > 216 / 24389, np.cbrt(v), (24389 / 27 * v + 16) / 116)
    return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)


def de2000(a, b):
    """CIEDE2000 between two lists of Lab colours. About 1 is the smallest difference one can see side by side."""
    (L1, a1, b1), (L2, a2, b2) = np.asarray(a, float).T, np.asarray(b, float).T
    cm = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2
    g = .5 * (1 - np.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)))
    a1, a2 = a1 * (1 + g), a2 * (1 + g)
    c1, c2 = np.hypot(a1, b1), np.hypot(a2, b2)
    h1, h2 = np.degrees(np.arctan2(b1, a1)) % 360, np.degrees(np.arctan2(b2, a2)) % 360
    grey = c1 * c2 == 0
    dh = np.where(grey, 0, (h2 - h1 + 180) % 360 - 180)
    hm = np.where(grey, h1 + h2, np.where(np.abs(h1 - h2) > 180, (h1 + h2 + 360) / 2 % 360, (h1 + h2) / 2))
    dH = 2 * np.sqrt(c1 * c2) * np.sin(np.radians(dh) / 2)
    lm, cm = (L1 + L2) / 2, (c1 + c2) / 2
    cosd = lambda v: np.cos(np.radians(v))
    t = 1 - .17 * cosd(hm - 30) + .24 * cosd(2 * hm) + .32 * cosd(3 * hm + 6) - .2 * cosd(4 * hm - 63)
    sl = 1 + .015 * (lm - 50) ** 2 / np.sqrt(20 + (lm - 50) ** 2)
    sc, sh = 1 + .045 * cm, 1 + .015 * cm * t
    rt = -2 * np.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)) * np.sin(np.radians(60 * np.exp(-(((hm - 275) / 25) ** 2))))
    dl, dc = (L2 - L1) / sl, (c2 - c1) / sc
    return np.sqrt(np.maximum(dl ** 2 + dc ** 2 + (dH / sh) ** 2 + rt * dc * dH / sh, 0))
