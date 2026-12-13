#!/usr/bin/env python3
"""Camera-test LOOKS.BIN for #113 Bloom / Clarity (Glow) — not a shipping pack.

The starter pack sets no effect_id, so it cannot show a look's own Bloom / Clarity
(the Glow row's "Look" value). This pack puts one effect on each of the first ART
slots, in ART-dial order:

  slot 0  Pop Art I        Bloom 2          slot 4  Pale&Light II  Bloom 4 + Red tint
  slot 1  Pop Art II       Bloom 5          slot 5  Light Tone     Halation Red 4
  slot 2  Soft Focus       Clarity 3        slot 6  Grainy Film I  Grain Med + Bloom 3
  slot 3  Pale&Light I     Clarity 5        slot 7  Grainy Film II no effect (control)

Colour fields are neutral (DIAGNOSTIC_LOOKS[0] defaults) so only the effect differs.

Usage:
    python3 port/scripts/make_glow_test_looks.py --out path/to/LOOKS.BIN
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "port/scripts/emu_harness"))
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin  # noqa: E402

LOOKS = [
    ("Bloom 2", dict(effect_id=1, effect_strength=2)),
    ("Bloom 5", dict(effect_id=1, effect_strength=5)),
    ("Clarity 3", dict(effect_id=3, effect_strength=3)),
    ("Clarity 5", dict(effect_id=3, effect_strength=5)),
    ("Bloom Red 4", dict(effect_id=1, effect_strength=4, bloom_tint=1)),
    ("Halo Red 4", dict(effect_id=2, effect_strength=4, bloom_tint=1)),
    ("Grain+Bloom 3", dict(effect_id=1, effect_strength=3, grain=2)),
    ("No Effect", dict()),
]


def build() -> bytes:
    looks = []
    for name, fx in LOOKS:
        look = dict(DIAGNOSTIC_LOOKS[0])
        look.update(name=name, grain=0, effect_id=0, effect_strength=0, bloom_tint=0)
        look.update(fx)
        looks.append(look)
    return build_looks_bin(looks, force_v4=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    data = build()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(data)
    print(f"wrote {args.out} ({len(data)} B, {len(LOOKS)} looks)")


if __name__ == "__main__":
    main()
