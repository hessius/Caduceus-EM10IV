#!/usr/bin/env python3
"""Tests of the colour test itself, with a pretend camera: right looks must pass, and each kind of fault must be found."""
from __future__ import annotations

import contextlib
import copy
import io
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import colour_test as ct  # noqa: E402
import look_model as lm  # noqa: E402
import orf  # noqa: E402

BASE = lm.to_srgb(ct.srgb_colours()[0]) * 255


def run(change=lambda p: p, only=None):
    """Judge a camera whose looks are the right ones after `change`. -> (exit code, printed text)"""
    m = {}
    for look in ct.LOOKS:
        p = lm.params(copy.deepcopy(look))
        m[look["name"]] = lm.render(BASE, change(p) if only in (None, look["name"]) else p)
    with contextlib.redirect_stdout(io.StringIO()) as out:
        code = ct.report(m)
    return code, out.getvalue()


def with_(key, fn):
    def change(p):
        if p[key] is not None:
            p[key] = fn(p[key])
        return p
    return change


class Judge(unittest.TestCase):
    def fails(self, change, *rows):
        code, text = run(change)
        self.assertEqual(code, 1, text)
        failed = [ln[:24].strip() for ln in text.splitlines() if "FAIL:" in ln]
        self.assertEqual(failed, list(rows), text)
        return text

    def test_right_looks_pass(self):
        code, text = run()
        self.assertEqual(code, 0, text)

    def test_reversed_hue(self):                # the fault of every release up to v0.5.3
        self.assertIn("opposite way", self.fails(with_("hue", lambda v: -v), "hue per colour"))

    def test_shifted_and_mirrored_sectors(self):
        for key, row in (("hue", "hue per colour"), ("light", "lightness per colour"), ("sat", "saturation per colour")):
            for k in range(1, 12):
                self.fails(with_(key, lambda v: np.roll(v, k)), row)
                self.fails(with_(key, lambda v: np.roll(v[::-1], k)), row)

    def test_one_wrong_sector(self):
        def change(v):
            v = v.copy()
            v[6] = -v[6]
            return v
        self.assertRegex(self.fails(with_("hue", change), "hue per colour"), "wrong for .*blue")

    def test_missing_effect(self):
        self.fails(with_("sat", lambda v: v * 0), "saturation per colour")
        self.fails(with_("tone_lut", lambda v: None), "blacks and whites", "highlights and shadows", "midtones")

    def test_mix_rows_and_columns_swapped(self):
        self.fails(with_("matrix", lambda m: m.T), "colour mix")
        self.fails(with_("matrix", lambda m: m[::-1, ::-1]), "colour mix")

    def test_swapped_split_and_too_weak(self):
        self.fails(with_("split", lambda s: {**s, "sh_color": s["hl_color"], "hl_color": s["sh_color"]}), "split toning")
        self.assertIn("too weak", self.fails(with_("hue", lambda v: v * .25), "hue per colour"))


class Pictures(unittest.TestCase):
    def test_codec(self):
        rng = np.random.default_rng(1)
        img = np.concatenate([rng.integers(0, 4096, (24, 40)), np.full((24, 40), 255), rng.integers(250, 262, (24, 40))], 1)
        np.testing.assert_array_equal(orf.decode(orf.encode(img), *img.shape), img)

    def test_finds_patches_in_a_distorted_jpeg(self):
        donor = orf.Orf(b"", 5200, 3904, 0, 0, 0, np.array([1.43, 1, 2.73]), np.eye(3), 255.5, (8, 8, 5184, 3888), (0, 0), [])
        _, lay = ct.make_layout(donor)
        pic = ct.chart(lay)
        y, x = np.mgrid[0:ct.JH, 0:ct.JW].astype(np.float32)
        dx, dy = x - ct.JW / 2, y - ct.JH / 2
        k = 1 - .03 * (dx * dx + dy * dy) / (ct.JW / 2) ** 2    # the edge moves by about 80 pixels
        pic = pic[np.clip(dy * k + ct.JH / 2, 0, ct.JH - 1).astype(int), np.clip(dx * k + ct.JW / 2, 0, ct.JW - 1).astype(int)]
        b = io.BytesIO()
        Image.fromarray(pic).save(b, "JPEG", quality=92)
        got = ct.read_patches(np.asarray(Image.open(b).convert("RGB")), lay)
        seen = np.isfinite(got).all(1)
        self.assertGreater(seen.mean(), .85)
        self.assertLess(np.abs(got - lay["nominal"])[seen].max(), 6)
        with self.assertRaises(ct.Unusable):
            ct.read_patches(np.random.default_rng(2).integers(0, 255, (ct.JH, ct.JW, 3), np.uint8), lay)


class Model(unittest.TestCase):
    def test_tone_matches_the_camera_routine(self):
        for v in lm.TONE["test_vectors"]:
            self.assertEqual(lm.bend(lm.BASE_LUT, v["h"], v["s"], v["m"]), v["lut"])

    def test_de2000(self):
        self.assertAlmostEqual(float(lm.de2000([[50, 2.6772, -79.7751]], [[50, 0, -82.7485]])[0]), 2.0425, 4)


if __name__ == "__main__":
    unittest.main()
