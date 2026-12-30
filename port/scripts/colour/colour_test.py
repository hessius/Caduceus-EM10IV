#!/usr/bin/env python3
"""Colour test for the looks: does each look setting change colours the way the look format says? (port/docs/colour_test.md)

  colour_test.py prepare DONOR.ORF OUT   write the test RAW, the test LOOKS.BIN and layout.json into OUT (laid out like the card)
  colour_test.py score LAYOUT JPEGS...   judge the JPEGs the camera made of the test RAW; exit 0 pass, 1 fail, 2 not usable
  colour_test.py tables TABLES.json      judge the colour tables the firmware built in om-emu (dump_look_tables_emu.mjs)
  colour_test.py looks OUT.BIN           only the test LOOKS.BIN

DONOR.ORF is any normal RAW from an E-M10 Mark IV; only its header is used, and owner texts and serial numbers are blanked.
Needs numpy and Pillow. The way of finding the patches follows EPM2Mod's testraw.py (cfu288/EPM2Mod, MIT).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "emu_harness"))
import look_model as lm  # noqa: E402
import orf  # noqa: E402

P, COLS, ROWS = 64, 81, 60          # patch size in raw pixels, and the grid
JW, JH = 5184, 3888                 # the camera's Large JPEG
SEED = 20261230

# One look per kind of setting. The values differ from colour to colour, so that a turned sign, a swapped channel or
# shifted sectors cannot give a similar picture.
LOOKS = [
    {"name": "CT Neutral"},
    {"name": "CT Hue", "hue": [-5, 3, 6, 5, -5, 4, -3, -6, -5, 3, 4, -5]},
    {"name": "CT Light", "light": [7, 4, 5, 4, -7, 5, -6, -7, 6, 4, -6, -7], "flags": 2},
    {"name": "CT Sat", "sat": [4, 5, 5, -2, 2, -4, 4, -2, 4, -4, -5, 4]},
    {"name": "CT Mix", "matrix": [30, -18, -24, 10, 8, 28]},
    {"name": "CT Ends", "tone": {"blacks": 5, "whites": 5}},
    {"name": "CT Tone", "tone": {"highlights": -6, "midtones": 0, "shadows": 6}},
    {"name": "CT Mid", "tone": {"midtones": 6}},
    {"name": "CT Split", "split": {"sh_color": 7, "sh": 5, "hl_color": 1, "hl": 5}},
    {"name": "CT Curve", "curve": "pop"},
]
WHAT = {"CT Hue": "hue per colour", "CT Light": "lightness per colour", "CT Sat": "saturation per colour", "CT Mix": "colour mix",
        "CT Ends": "blacks and whites", "CT Tone": "highlights and shadows", "CT Mid": "midtones", "CT Split": "split toning",
        "CT Curve": "base curve"}
PER_COLOUR = ("CT Hue", "CT Light", "CT Sat")
# Limits. Agreement is 1 for the right change, 0 for an unrelated one, -1 for the opposite. Set from the model alone: revise them
# after the first camera run (port/docs/colour_test.md).
MIN_AGREE, MIN_AGREE_SECTOR, STRENGTH = .8, .4, (.4, 2.2)
MAX_NEUTRAL, MAX_BASELINE = 1.5, 1.0


class Unusable(Exception):
    pass


# ---------------------------------------------------------------- the test picture
def srgb_colours() -> tuple[np.ndarray, np.ndarray]:
    """Linear sRGB colours (0.18 = middle grey) and their group: grey, hue, natural, cube."""
    rng = np.random.default_rng(SEED)
    grey = .18 * 2 ** np.linspace(-5, 2.4, 160)
    out = [(np.repeat(grey[:, None], 3, 1), 0)]
    rings = []
    for level in (.03, .09, .2, .42):
        for chroma in (.08, .16, .26, .36):                     # radius in Cb / Cr of the finished picture
            h = np.radians(np.arange(72) * 5.0)
            y = float(lm.to_srgb(np.array(level)))
            rgb = np.stack([np.full(72, y), chroma * np.cos(h), chroma * np.sin(h)], 1) @ lm.RGB.T
            rings.append(rgb[((rgb > .02) & (rgb < .97)).all(1)])
    out.append((lm.to_linear(np.concatenate(rings)), 1))
    n = 2200                                                    # mostly muted colours of all hues, like photographs
    base = .36 * 2 ** rng.uniform(-3.5, 1.2, n)
    h, c = rng.uniform(0, 2 * np.pi, n), rng.beta(1.2, 3.5, n) * .9
    d = np.stack([np.cos(h), np.cos(h - 2.094), np.cos(h + 2.094)], 1)
    out.append((base[:, None] * np.clip(1 + c[:, None] * d, .02, None), 2))
    v = (np.arange(6) / 5) ** 2 * .9
    out.append((np.array([[r, g, b] for r in v for g in v for b in v]), 3))
    return np.concatenate([a for a, _ in out]), np.concatenate([np.full(len(a), k) for a, k in out])


def make_layout(donor: orf.Orf) -> tuple[np.ndarray, dict]:
    """Raw value of each grid cell, and the layout."""
    rng = np.random.default_rng(SEED + 1)
    lin, kind = srgb_colours()
    n = COLS * ROWS
    lin, kind = np.resize(lin, (n, 3)), np.resize(kind, n)      # fill the grid by repeating the list
    order = rng.permutation(n)
    lin, kind = lin[order], kind[order]
    white = 4095 - donor.black
    u = np.clip(lin / .18 * 264 @ np.linalg.inv(donor.matrix).T, 0, white * .98)
    raw = np.clip(np.round(u / donor.wb), 0, white * .98)
    lay = {"P": P, "cols": COLS, "rows": ROWS, "x0": (donor.width - COLS * P) // 2 // 2 * 2, "y0": (donor.height - ROWS * P) // 2 // 2 * 2,
           "crop": list(donor.crop), "kind": kind.tolist(), "nominal": np.round(lm.to_srgb(lin) * 255).astype(int).tolist()}
    return raw.astype(np.int64), lay


def mosaic(donor: orf.Orf, raw: np.ndarray, lay: dict) -> np.ndarray:
    img = np.full((donor.height, donor.width), round(donor.black), np.int64)
    grid = raw.reshape(ROWS, COLS, 3) + round(donor.black)
    for (dy, dx), c in (((0, 0), 0), ((0, 1), 1), ((1, 0), 1), ((1, 1), 2)):    # RG / GB
        img[lay["y0"] + dy:lay["y0"] + ROWS * P:2, lay["x0"] + dx:lay["x0"] + COLS * P:2] = np.kron(grid[:, :, c], np.ones((P // 2, P // 2), np.int64))
    return img


def chart(lay: dict, colours=None) -> np.ndarray:
    """The picture without a camera: nominal colours in JPEG coordinates."""
    c = np.array(lay["nominal"] if colours is None else colours).round().clip(0, 255).astype(np.uint8).reshape(lay["rows"], lay["cols"], 3)
    full = np.zeros((lay["y0"] + lay["rows"] * P + P, lay["x0"] + lay["cols"] * P + P, 3), np.uint8)
    full[lay["y0"]:lay["y0"] + lay["rows"] * P, lay["x0"]:lay["x0"] + lay["cols"] * P] = c.repeat(P, 0).repeat(P, 1)
    x, y, w, h = lay["crop"]
    return full[y:y + h, x:x + w]


# ---------------------------------------------------------------- reading a JPEG
def _match(area, t):
    """Normalised cross-correlation of t at every position in area."""
    th, tw = t.shape
    t0 = t - t.mean()
    corr = np.fft.irfft2(np.fft.rfft2(area) * np.conj(np.fft.rfft2(t0, s=area.shape)), s=area.shape)[:area.shape[0] - th + 1, :area.shape[1] - tw + 1]
    s1, s2 = (np.pad(a, ((1, 0), (1, 0))).cumsum(0).cumsum(1) for a in (area, area * area))
    win = lambda s: s[th:, tw:] - s[:-th, tw:] - s[th:, :-tw] + s[:-th, :-tw]
    den = np.sqrt(np.maximum(win(s2) - win(s1) ** 2 / (th * tw), 0) * (t0 * t0).sum())
    return np.where(den > 1e-9, corr / np.maximum(den, 1e-9), 0)


def read_patches(rgb: np.ndarray, lay: dict) -> np.ndarray:
    """Colour of each patch (NaN if outside). The camera corrects lens distortion, so the patches are found in the picture itself."""
    ds, search = 8, 192
    want, got = (np.asarray(a, float) @ lm.YCC[0] for a in (chart(lay), rgb))
    want, got = (a.reshape(JH // ds, ds, JW // ds, ds).mean((1, 3)) for a in (want, got))
    half, s = 5 * P // ds // 2, search // ds
    pts, shift, score = [], [], []
    for cy in range(half, JH // ds - half, 3 * P // ds):
        for cx in range(half, JW // ds - half, 3 * P // ds):
            t = want[cy - half:cy + half + 1, cx - half:cx + half + 1]
            y0, x0 = max(cy - half - s, 0), max(cx - half - s, 0)
            m = _match(got[y0:cy + half + s + 1, x0:cx + half + s + 1], t)
            iy, ix = np.unravel_index(int(m.argmax()), m.shape)
            f = [0., 0.]
            for a, (lo, hi) in enumerate((((iy, ix - 1), (iy, ix + 1)), ((iy - 1, ix), (iy + 1, ix)))):
                if min(lo) >= 0 and hi[0] < m.shape[0] and hi[1] < m.shape[1]:
                    bend = m[lo] - 2 * m[iy, ix] + m[hi]
                    f[a] = .5 * (m[lo] - m[hi]) / bend if bend else 0
            pts.append((cx * ds + ds / 2, cy * ds + ds / 2))
            shift.append(((x0 + ix + f[0] + half - cx) * ds, (y0 + iy + f[1] + half - cy) * ds))
            score.append(m[iy, ix])
    pts, shift, score = np.array(pts, float), np.array(shift, float), np.array(score)

    def terms(x, y):
        x, y = (x - JW / 2) / (JW / 2), (y - JH / 2) / (JW / 2)
        return np.stack([x ** i * y ** j for i in range(6) for j in range(6 - i)], 1)

    A, ok = terms(*pts.T), score > .5
    for _ in range(4):
        if ok.sum() < 60:
            raise Unusable(f"this is not a picture of the test RAW (only {ok.sum()} of {len(ok)} places match)")
        cf = np.linalg.lstsq(A[ok], shift[ok], rcond=None)[0]
        res = np.hypot(*(A @ cf - shift).T)
        ok = (score > .5) & (res < max(4., 3 * np.median(res[ok])))
    r, c = np.divmod(np.arange(lay["rows"] * lay["cols"]), lay["cols"])
    x = lay["x0"] - lay["crop"][0] + (c + .5) * P
    y = lay["y0"] - lay["crop"][1] + (r + .5) * P
    d = terms(x, y) @ cf
    out = np.full((len(x), 3), np.nan)
    w = 12
    for i, (px, py) in enumerate(zip((x + d[:, 0]).round().astype(int), (y + d[:, 1]).round().astype(int))):
        if w <= px < JW - w and w <= py < JH - w:
            out[i] = np.median(rgb[py - w:py + w, px - w:px + w].reshape(-1, 3), 0)
    return out


def load_jpeg(path: Path, lay: dict) -> tuple[str, np.ndarray]:
    """(look name from the EXIF description, patch colours)."""
    from PIL import Image

    with Image.open(path) as im:
        name = str(im.getexif().get(0x010E, "")).strip("\0 ")
        if abs(im.width / im.height - 4 / 3) > .01:
            raise Unusable(f"{path.name}: not a 4:3 picture; set Image Aspect 4:3")
        im = im.convert("RGB")
        if im.size != (JW, JH):
            im = im.resize((JW, JH), Image.BILINEAR)
        try:
            return name, read_patches(np.asarray(im), lay)
        except Unusable as e:
            raise Unusable(f"{path.name}: {e}") from None


# ---------------------------------------------------------------- judging
def compare(want: np.ndarray, got: np.ndarray, base: np.ndarray, per_colour: bool) -> dict:
    """How well the change base -> got follows the change base -> want."""
    ok = np.isfinite(got).all(1) & np.isfinite(base).all(1)
    ok &= (base > 6).all(1) & (base < 249).all(1)
    ok &= (want > 3).all(1) & (want < 252).all(1)               # clipped: the size of the change is unknown
    want, got, base = want[ok], got[ok], base[ok]
    dw, dg = (want - base) @ lm.YCC.T, (got - base) @ lm.YCC.T

    def agree(i):
        n = np.sqrt((dw[i] ** 2).sum() * (dg[i] ** 2).sum())
        return float((dw[i] * dg[i]).sum() / n) if n else 0.

    r = {"agree": agree(slice(None)), "strength": float((dw * dg).sum() / max((dw ** 2).sum(), 1e-9)),
         "de": float(lm.de2000(lm.lab(want), lm.lab(got)).mean()), "n": int(ok.sum()), "sectors": {}}
    if per_colour:
        y = base @ lm.YCC.T / 255
        w = lm.sector_weights(np.degrees(np.arctan2(y[:, 2], y[:, 1])) % 360)
        for k, name in enumerate(lm.SECTORS):
            i = (w.argmax(1) == k) & (np.hypot(y[:, 1], y[:, 2]) > .05)
            if i.sum() >= 5:
                r["sectors"][name] = agree(i)
    return r


def judge(name: str, r: dict) -> list[str]:
    bad = []
    if r["agree"] < MIN_AGREE:
        bad.append("goes the opposite way" if r["agree"] < -.5 else "does not change colours as it should")
    elif not STRENGTH[0] <= r["strength"] <= STRENGTH[1]:
        bad.append(f"is {'too weak' if r['strength'] < 1 else 'too strong'} ({r['strength']:.0%} of the expected change)")
    wrong = [s for s, a in r["sectors"].items() if a < MIN_AGREE_SECTOR]
    if wrong and (not bad or len(wrong) < len(r["sectors"])):
        bad.append("wrong for " + ", ".join(wrong))
    return bad


def report(measured: dict[str, np.ndarray], natural: np.ndarray | None = None, baseline: dict | None = None, skipped: dict[str, str] | None = None) -> int:
    base = measured["CT Neutral"]
    fails = 0
    print(f"{'setting':24}{'agreement':>10}{'strength':>10}{'ΔE':>7}  result")

    def line(what, cells, bad):
        nonlocal fails
        fails += bool(bad)
        print(f"{what:24}{cells}  {'FAIL: ' + '; '.join(bad) if bad else 'pass'}")

    def distance(a, b):
        ok = np.isfinite(a).all(1) & np.isfinite(b).all(1)
        return float(lm.de2000(lm.lab(a[ok]), lm.lab(b[ok])).mean())

    if natural is not None:
        de = distance(natural, base)
        line("neutral look", f"{'':20}{de:7.2f}", ["differs from Natural"] if de > MAX_NEUTRAL else [])
    for look in LOOKS[1:]:
        name = look["name"]
        if name in (skipped or {}):
            print(f"{WHAT[name]:24}{'':27}  not tested: {skipped[name]}")
            continue
        if name not in measured:
            line(WHAT[name], " " * 27, ["no picture"])
            continue
        r = compare(lm.render(base, lm.params(look)), measured[name], base, name in PER_COLOUR)
        bad = judge(name, r)
        if baseline and name in baseline:
            de = distance(np.array(baseline[name], float), measured[name])
            if de > MAX_BASELINE:
                bad.append(f"changed since the saved run (ΔE {de:.2f})")
        line(WHAT[name], f"{r['agree']:10.2f}{r['strength']:10.2f}{r['de']:7.2f}", bad)
    print("PASS" if not fails else f"FAIL ({fails})")
    return 1 if fails else 0


# ---------------------------------------------------------------- commands
def test_looks_bin() -> bytes:
    from make_looks_bin import build_looks_bin

    return build_looks_bin([{**look, "tone": {**dict.fromkeys(("blacks", "whites", "highlights", "midtones", "shadows"), 0), **look.get("tone", {})}}
                            for look in LOOKS], force_v4=True)


def cmd_prepare(a) -> int:
    donor = orf.parse(a.donor.read_bytes())
    raw, lay = make_layout(donor)
    data = orf.build(donor, mosaic(donor, raw, lay), chart(lay))
    for name, b in (("DCIM/100OLYMP/PC300001.ORF", data), ("EM10MOD/LOOKS.BIN", test_looks_bin()), ("layout.json", json.dumps(lay).encode())):
        (a.out / name).parent.mkdir(parents=True, exist_ok=True)
        (a.out / name).write_bytes(b)
        print(f"{a.out / name}  {len(b):,} B")
    return 0


def cmd_score(a) -> int:
    lay = json.loads(a.layout.read_text())
    files = sorted(f for p in a.jpegs for f in (p.iterdir() if p.is_dir() else [p]) if f.suffix.lower() in (".jpg", ".jpeg"))
    names = {look["name"] for look in LOOKS}
    if a.in_order and len(files) != len(LOOKS):
        raise Unusable(f"--in-order needs {len(LOOKS)} JPEGs, one per look; found {len(files)}")
    measured, natural = {}, None
    for i, f in enumerate(files):
        name, px = load_jpeg(f, lay)
        name = LOOKS[i]["name"] if a.in_order else name
        if name in names:
            measured[name] = px                                 # the newest file wins
        elif natural is None:
            natural = px
    if "CT Neutral" not in measured:
        raise Unusable("no JPEG made with the look CT Neutral (named in the file's Image Description)")
    code = report(measured, natural, json.loads(a.baseline.read_text()) if a.baseline else None)
    if a.save:
        a.save.write_text(json.dumps({k: np.round(v, 1).tolist() for k, v in measured.items()}))
    return code


def cmd_tables(a) -> int:
    """The firmware's own tables -> the colours they give -> the same judgement. What a table value means comes from the camera:
    hue 1000 = one step toward the previous sector (seen on a camera 2026-12-29), the rest as in the look format."""
    doc = json.loads(a.tables.read_text())
    lin, _ = srgb_colours()
    base = lm.to_srgb(lin) * 255
    order = [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11]               # record in the table -> sector
    s16 = lambda v: (v & 0xFFFF ^ 0x8000) - 0x8000
    measured = {"CT Neutral": base}
    skip = {n: "its tables are built elsewhere; see its own emulator check" for n in ("CT Split", "CT Curve")}
    for look in doc["looks"]:
        hue, light = np.zeros(12), np.zeros(12)
        for r, k in enumerate(order):
            hue[k], light[k] = s16(look["hue"][r]) / 1000 * lm.HUE_DEG, s16(look["light"][r])
        ccm, stock = (np.array([s16(v) for v in m], float).reshape(3, 3) for m in (look["ccm"], doc["stock_ccm"]))
        px = lm.render(base, {"matrix": ccm @ np.linalg.inv(stock), "curve": None, "tone_lut": look["lut"], "hue": hue, "light": light,
                              "sat": np.array(look["sat"], float), "split": None})
        if look["name"] == "CT Neutral":
            if np.abs(px - base).max() > .5:
                print("the neutral look changes colours")
                return 1
        elif look["name"] not in skip:
            measured[look["name"]] = px
    return report(measured, skipped=skip)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(required=True)
    p = sub.add_parser("prepare")
    p.add_argument("donor", type=Path)
    p.add_argument("out", type=Path)
    p.set_defaults(fn=cmd_prepare)
    p = sub.add_parser("score")
    p.add_argument("layout", type=Path)
    p.add_argument("jpegs", type=Path, nargs="+", help="files or folders")
    p.add_argument("--in-order", action="store_true", help="the JPEGs, by name, are the looks in order (when they carry no look names)")
    p.add_argument("--save", type=Path, help="save this run's colours, to compare later builds with")
    p.add_argument("--baseline", type=Path, help="a saved run that this one must match")
    p.set_defaults(fn=cmd_score)
    p = sub.add_parser("tables")
    p.add_argument("tables", type=Path)
    p.set_defaults(fn=cmd_tables)
    p = sub.add_parser("looks")
    p.add_argument("out", type=Path)
    p.set_defaults(fn=lambda a: a.out.write_bytes(test_looks_bin()) and 0)
    a = ap.parse_args()
    try:
        return a.fn(a)
    except (Unusable, orf.OrfError, OSError) as e:
        print(f"not usable: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
