#!/usr/bin/env python3
"""Convert the film looks of Caduceus for OM-3 into look specs for make_looks_bin.py (port/docs/om3_films.md).

Films, colour mix formula and the measured Contrast curve: androidfanman/caduceus-om3 (Apache-2.0).
Tone control model: cakelesscoder/caduceus-ep7 tools/ep7_tone_model.py (Apache-2.0). Needs numpy; a developer tool, not
part of the installer.

  python3 port/scripts/convert_om3_films.py --om3 REPO --ep7 REPO --out port/looks/om3_films.json [--packs DIR]

What differs from a plain copy of the numbers:
  hue        sign flipped (hue_direction.md) and scaled: a step is 860 units there, 1000 here
  mix        their hue / strength pairs are a 3 x 3 with rows of 1, the same thing as our `matrix`: exact
  contrast   not a setting of our looks: Highlights, Midtones, Shadows, Blacks and Whites are chosen together so that the
             tone curve comes closest to theirs with Contrast
  sharp      `sharpness` in the record (+31 bits 4..7); needs firmware that reads it, older firmware keeps looks unsharpened
"""
from __future__ import annotations

import argparse
import itertools
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / "emu_harness"))
from make_looks_bin import build_curves_bin, build_looks_bin  # noqa: E402

HUE_UNIT = 860 / 1000
CON_X = [0, .15, .3, .45, .6, .75, .85, .92, 1]                                    # their preview.ts CON_X
CON_Y = [0, -.0042, -.0216, -.0039, .0053, .0265, .0442, .0684, 0]                 # OM3_CAL.contrast, per step
GRID = np.linspace(0, 1, 129)
WEIGHT = np.where((GRID < .03) | (GRID > .97), 4.0, 1.0)                           # hold the black and white points
WEIGHT /= WEIGHT.sum()
HSM = list(itertools.product(range(-7, 8), repeat=3))
BW = list(itertools.product(range(-5, 6), repeat=2))
PACK = 31                                                                          # ART has 31 slots


def remap(lut: np.ndarray, b: int, w: int) -> np.ndarray:
    """Blacks / Whites, as core.s stage_tone."""
    if not b and not w:
        return lut
    lo, hi = (8 * b if b > 0 else 0), (1023 + 10 * w if w < 0 else 1023)
    cb, cw = (-12 * b if b < 0 else 0), (12 * w if w > 0 else 0)
    y = np.minimum(lut, 1023)
    t = 1023 - y
    y = np.maximum(y - ((cb * ((((t * t) >> 10) * t) >> 10)) >> 10), 0)
    y = np.minimum(y + ((cw * ((((y * y) >> 10) * y) >> 10)) >> 10), 1023)
    y = lo + ((y * ((hi - lo) * 1025) + 0xFFFFF) >> 20)
    return np.maximum.accumulate(y, axis=-1)


class Tone:
    def __init__(self, ep7: Path):
        sys.path.insert(0, str(ep7 / "tools"))
        import ep7_tone_model as model
        self.base = np.array(model.base_lut()) / 1023
        self.hsm = np.array([model.hsm_lut(h, s, m) for h, m, s in HSM])           # all 3,375 settings
        i = np.interp(GRID, self.base, np.arange(256))
        k = np.minimum(i.astype(int), 254)
        f = i - k
        on_grid = lambda lut: (lut[:, k] * (1 - f) + lut[:, k + 1] * f) / 1023
        self.all = np.stack([on_grid(remap(self.hsm, b, w)) for b, w in BW], 1).astype(np.float32)

    def theirs(self, tone: dict, contrast: int) -> np.ndarray:
        y = np.clip(GRID + contrast * np.interp(GRID, CON_X, CON_Y), 0, 1)
        lut = self.hsm[HSM.index((tone["highlights"], tone["midtones"], tone["shadows"]))]
        return np.interp(y, self.base, remap(lut, tone["blacks"], tone["whites"]) / 1023)

    def fit(self, tone: dict, contrast: int) -> tuple[dict, float]:
        """Our five values closest to their curve, and the difference left (RMS, of 255)."""
        d = ((self.all - self.theirs(tone, contrast)) ** 2) @ WEIGHT
        i, j = np.unravel_index(d.argmin(), d.shape)
        if not contrast and all(abs(tone[k]) <= 5 for k in ("blacks", "whites")):
            return dict(tone), 0.0
        h, m, s = HSM[i]
        return dict(highlights=h, shadows=s, midtones=m, blacks=BW[j][0], whites=BW[j][1]), round(255 * float(d[i, j]) ** .5, 1)


def mix_matrix(mix: list[int]) -> list[int]:
    """Their [hue, strength] x R, G, B -> [m01, m02, m10, m12, m20, m21] in 1/128."""
    m = [[0] * 3 for _ in range(3)]
    for j in range(3):
        h, s = mix[2 * j], mix[2 * j + 1]
        m[(j + 1) % 3][j], m[(j + 2) % 3][j] = 4 * (h - s), 4 * (-h - s)
    return [m[0][1], m[0][2], m[1][0], m[1][2], m[2][0], m[2][1]]


def convert(f: dict, tone: Tone) -> tuple[dict, list[str], float]:
    """-> spec, what is left out, tone difference."""
    left, spec = [], dict(name=f["name"][:15], flags=2)
    spec["hue"] = [-int(np.sign(v)) * max(1, round(abs(v) * HUE_UNIT)) if v else 0 for v in f["hue"]]
    spec["light"], spec["sat"] = f["light"], f["sat"]
    spec["tone"], off = tone.fit(f["tone"], f.get("contrast", 0))
    if any(f.get("mix") or []):
        spec["matrix"] = mix_matrix(f["mix"])
    spec["sharpness"] = f.get("sharp", 0)
    if f.get("rgb"):
        spec["rgb"] = f["rgb"]
    split = f.get("split")
    if split and (split["sh"] or split["hl"]):
        spec["split"] = {**split, "sh": int(split["sh"]), "hl": int(split["hl"])}
        if (spec["split"]["sh"], spec["split"]["hl"]) != (split["sh"], split["hl"]):
            left.append("half steps of split toning")
    wb = f.get("wb")
    if wb and (wb["a_b"] or wb["g_m"]):
        spec["wb"] = {"mode": "shift", "ab": wb["a_b"], "gm": wb["g_m"]}
    if f.get("halation"):
        spec.update(effect_id=2, effect_strength=f["halation"])
    for key, label in (("swap", "channel swap"), ("tone_balance", "tone balance")):
        if f.get(key):
            left.append(label)
    return spec, left, off


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--om3", type=Path, required=True)
    ap.add_argument("--ep7", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--packs", type=Path, help="also write card folders with LOOKS.BIN and CURVES.BIN, 31 looks each")
    a = ap.parse_args()
    films = json.loads((a.om3 / "webapp/src/data/om3films.json").read_text())["films"]
    tone, out = Tone(a.ep7), []
    for f in films:
        if f["name"] == "Aerochrome":                                              # in the starter pack, done by hand
            continue
        spec, left, off = convert(f, tone)
        build_looks_bin([spec], force_v4=True)                                     # range checks
        out.append(dict(name=f["name"], group=f["group"], desc=f["desc"], tone_error=off, left_out=left, spec=spec))
    rev = subprocess.check_output(["git", "-C", str(a.om3), "rev-parse", "HEAD"], text=True).strip()
    head = dict(source="androidfanman/caduceus-om3", rev=rev, licence="Apache-2.0", made_by="port/scripts/convert_om3_films.py")
    a.out.write_text('{"meta":' + json.dumps(head) + ',\n"looks":[\n' + ",\n".join(json.dumps(o) for o in out) + "\n]}\n")
    print(f"{len(out)} films, tone difference mean {np.mean([o['tone_error'] for o in out]):.1f} max {max(o['tone_error'] for o in out)} of 255")
    for i in range(0, len(out) if a.packs else 0, PACK):
        d = a.packs / f"om3-{i // PACK + 1}" / "EM10MOD"
        d.mkdir(parents=True, exist_ok=True)
        specs = [o["spec"] for o in out[i:i + PACK]]
        (d / "LOOKS.BIN").write_bytes(build_looks_bin(specs, force_v4=True))
        curves = build_curves_bin(specs)
        if curves:
            (d / "CURVES.BIN").write_bytes(curves)
        print(d, ", ".join(s["name"] for s in specs))


if __name__ == "__main__":
    main()
