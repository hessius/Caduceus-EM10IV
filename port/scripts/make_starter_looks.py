#!/usr/bin/env python3
"""Build the v0.3.0 starter LOOKS.BIN — 32 looks (the format maximum).

A ready-to-use pack for people who don't want to build their own looks: it fills
every available slot with a spread of classic film stocks plus a few stylised
looks, and exercises everything v0.3.0 supports:

  * 12-sector HSL (hue / lightness / saturation)
  * 3x3 colour matrix
  * Blacks / Whites / Highlight / Midtone / Shadow tone offsets
  * base curve selector (standard / auto / pale / light / pop / flat / log)
  * split tone (shadow + highlight tint/strength)
  * film grain
  * bloom tint field

The binary is the canonical Control Panel v4 container (`make_looks_bin.py`), so
it round-trips with the shared Control Panel.

Usage:
    python3 port/scripts/make_starter_looks.py --out path/to/LOOKS.BIN
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "port/scripts/emu_harness"))
from make_looks_bin import build_looks_bin  # noqa: E402

# Split tone hue index: 0=Yellow .. 11=Yellow-green (Caduceus 12-hue table).
HUE_YELLOW = 0
HUE_ORANGE = 1
HUE_ORANGE_RED = 2
HUE_RED = 3
HUE_MAGENTA = 4
HUE_PURPLE = 5
HUE_BLUE = 6
HUE_CYAN_BLUE = 7  # also known as Teal
HUE_CYAN = 8
HUE_GREEN = 9
HUE_YELLOW_GREEN = 10
# Index 11 is not used in the starter pack (12 hues total: 0..11)

# Tone offsets are signed byte deltas: negative lowers the point, positive lifts.
STARTER_LOOKS = [
    # ---- colour negatives -------------------------------------------------
    dict(name="Portra 400", hue=[4, 2, -2, -3, -2, 0, 2, 3, 2, 1, 2, 3],
         light=[1, 2, 1, -1, -2, -1, 0, 1, 2, 1, 0, 1],
         sat=[2, 3, 2, -1, -2, -2, -1, 1, 2, 2, 2, 2],
         tone=dict(blacks=2, whites=-1, highlights=-3, midtones=2, shadows=3),
         matrix=[6, -10, 4, -6, -8, 4], curve="standard", grain=1,
         split=dict(sh_color=HUE_CYAN, sh=1, hl_color=HUE_ORANGE, hl=1)),
    dict(name="Portra 160", hue=[3, 2, -1, -2, -2, 0, 1, 2, 2, 1, 2, 2],
         light=[1, 1, 0, -1, -1, 0, 0, 1, 1, 0, 0, 1],
         sat=[1, 2, 1, -1, -1, -1, -1, 0, 1, 1, 1, 1],
         tone=dict(blacks=3, whites=-2, highlights=-2, midtones=1, shadows=2),
         matrix=[4, -8, 4, -4, -6, 2], curve="pale", grain=0),
    dict(name="Ektar 100", hue=[0, 2, 0, -3, -4, -2, 0, 2, 4, 3, 1, 0],
         light=[-1, -1, 0, 1, 1, 0, 0, -1, -1, -1, 0, 0],
         sat=[4, 5, 5, 4, 2, 2, 3, 4, 5, 5, 4, 3],
         tone=dict(blacks=-1, whites=1, highlights=2, midtones=1, shadows=-2),
         matrix=[-10, -4, -6, -4, -4, -8], curve="standard", grain=0),
    dict(name="Gold 200", hue=[6, 4, 0, -3, -4, -1, 2, 4, 3, 2, 3, 4],
         light=[2, 2, 1, 0, -1, 0, 1, 1, 2, 2, 1, 2],
         sat=[3, 4, 3, 0, -1, -1, 0, 2, 3, 3, 3, 3],
         tone=dict(blacks=4, whites=-1, highlights=-4, midtones=2, shadows=4),
         matrix=[8, -12, 2, -4, -10, 6], curve="light", grain=1),
    dict(name="Pro 400H", hue=[-3, -1, 2, 3, 2, 1, -2, -4, -3, -2, -2, -3],
         light=[1, 1, 0, 0, -1, 0, 0, 1, 1, 1, 1, 1],
         sat=[-1, 0, 0, 1, 1, 0, -1, -2, -1, -1, -1, -1],
         tone=dict(blacks=4, whites=-3, highlights=-2, midtones=1, shadows=3),
         matrix=[2, -6, 8, -2, -8, 6], curve="pale", grain=0,
         split=dict(sh_color=HUE_GREEN, sh=1, hl_color=HUE_CYAN, hl=1)),
    dict(name="Superia 400", hue=[-5, -2, 1, 3, 3, 1, -1, -4, -5, -4, -4, -5],
         light=[0, 1, 1, 0, -1, -1, 0, 1, 1, 1, 1, 0],
         sat=[1, 3, 3, 2, 1, 0, 0, 1, 2, 3, 3, 2],
         tone=dict(blacks=3, whites=-2, highlights=-3, midtones=2, shadows=3),
         matrix=[0, -4, 10, 2, -10, 8], curve="standard", grain=2),
    dict(name="ColorPlus 200", hue=[8, 6, 2, -2, -3, 0, 3, 5, 4, 3, 4, 6],
         light=[3, 3, 2, 1, 0, 1, 2, 2, 3, 3, 3, 3],
         sat=[1, 2, 2, 0, 0, 0, 1, 2, 2, 2, 2, 1],
         tone=dict(blacks=8, whites=-6, highlights=-6, midtones=3, shadows=6),
         matrix=[10, -14, 0, -2, -12, 8], curve="flat", grain=2),
    dict(name="UltraMax 400", hue=[3, 2, 0, -2, -2, 0, 1, 2, 2, 2, 2, 2],
         light=[1, 1, 1, 0, -1, 0, 0, 1, 1, 1, 1, 1],
         sat=[3, 4, 3, 1, 0, 0, 1, 2, 3, 3, 3, 3],
         tone=dict(blacks=2, whites=0, highlights=-2, midtones=1, shadows=2),
         matrix=[4, -8, 2, -4, -8, 4], curve="standard", grain=2),
    # ---- slides / transparency --------------------------------------------
    dict(name="Velvia 50", hue=[0, 2, 0, -4, -6, -4, 0, 4, 6, 4, 2, 0],
         light=[-2, -1, 0, 1, 2, 1, 0, -1, -2, -1, 0, -1],
         sat=[4, 5, 4, 4, 3, 2, 3, 4, 5, 4, 4, 4],
         tone=dict(blacks=-2, whites=2, highlights=3, midtones=1, shadows=-4),
         matrix=[-12, -6, -8, -6, -6, -10], curve="pop", grain=0),
    dict(name="Velvia 100", hue=[0, 1, 0, -3, -5, -3, 0, 3, 5, 3, 1, 0],
         light=[-2, -1, 0, 1, 2, 1, 0, -1, -2, -1, 0, -1],
         sat=[5, 5, 5, 4, 3, 3, 3, 4, 5, 5, 5, 4],
         tone=dict(blacks=-1, whites=2, highlights=2, midtones=1, shadows=-3),
         matrix=[-14, -4, -10, -4, -6, -12], curve="pop", grain=0),
    dict(name="Provia 100F", hue=[0, 0, 0, -1, -1, 0, 0, 0, 1, 1, 0, 0],
         light=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         sat=[2, 3, 2, 1, 1, 1, 1, 2, 3, 2, 2, 2],
         tone=dict(blacks=0, whites=0, highlights=0, midtones=0, shadows=0),
         matrix=[-4, -4, -4, -4, -4, -4], curve="standard", grain=0),
    dict(name="Astia 100F", hue=[2, 2, 0, -1, -1, 0, 0, 1, 2, 2, 1, 1],
         light=[1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0],
         sat=[0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0],
         tone=dict(blacks=2, whites=-1, highlights=-2, midtones=1, shadows=1),
         matrix=[2, -6, 4, -2, -4, 2], curve="pale", grain=0),
    dict(name="Ektachrome 100", hue=[-2, -1, 1, 2, 2, 0, -2, -3, -2, -1, -1, -2],
         light=[0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0],
         sat=[2, 3, 3, 2, 1, 1, 2, 3, 3, 3, 2, 2],
         tone=dict(blacks=-1, whites=1, highlights=1, midtones=0, shadows=-1),
         matrix=[-6, -2, 8, -2, -6, 6], curve="standard", grain=0,
         split=dict(sh_color=HUE_CYAN_BLUE, sh=1, hl_color=HUE_YELLOW, hl=1)),
    dict(name="Kodachrome 64", hue=[2, 3, 1, -2, -3, -1, 1, 3, 4, 3, 2, 1],
         light=[-1, 0, 0, 1, 1, 0, 0, -1, -1, 0, 0, -1],
         sat=[3, 4, 4, 3, 2, 2, 2, 3, 4, 4, 3, 3],
         tone=dict(blacks=-2, whites=1, highlights=2, midtones=1, shadows=-2),
         matrix=[-8, -4, -4, -8, -4, -4], curve="standard", grain=0,
         split=dict(sh_color=HUE_RED, sh=1, hl_color=HUE_CYAN, hl=1)),
    # ---- motion / cinema ---------------------------------------------------
    dict(name="CineStill 800T", hue=[-6, -3, 0, 2, 4, 2, -2, -6, -8, -6, -5, -6],
         light=[0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1],
         sat=[1, 3, 3, 2, 1, 1, 1, 2, 3, 3, 3, 2],
         tone=dict(blacks=4, whites=-2, highlights=-3, midtones=2, shadows=4),
         matrix=[0, -6, 12, 4, -10, 10], curve="flat", grain=1,
         split=dict(sh_color=HUE_CYAN_BLUE, sh=3, hl_color=HUE_ORANGE, hl=2)),
    dict(name="CineStill 50D", hue=[0, 1, 0, -1, -1, 0, 0, 1, 2, 2, 1, 0],
         light=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         sat=[2, 3, 2, 1, 1, 1, 1, 2, 3, 2, 2, 2],
         tone=dict(blacks=1, whites=0, highlights=-1, midtones=0, shadows=1),
         matrix=[2, -6, 4, -2, -6, 4], curve="standard", grain=1),
    dict(name="Vision3 250D", hue=[0, 1, 0, 0, 0, 0, 0, 1, 2, 1, 1, 0],
         light=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         sat=[1, 2, 2, 1, 0, 0, 1, 1, 2, 2, 2, 1],
         tone=dict(blacks=2, whites=-1, highlights=-2, midtones=1, shadows=2),
         matrix=[0, -4, 4, 0, -6, 4], curve="flat", grain=1),
    dict(name="Eterna 500T", hue=[-2, -1, 0, 0, 0, 0, -1, -2, -2, -2, -1, -2],
         light=[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
         sat=[-3, -2, -1, 0, 0, 0, -1, -2, -2, -2, -2, -3],
         tone=dict(blacks=6, whites=-4, highlights=-4, midtones=2, shadows=5),
         matrix=[4, -8, 6, 2, -10, 6], curve="flat", grain=2),
    dict(name="Portra 800", hue=[5, 3, -1, -2, -1, 0, 2, 3, 3, 2, 3, 3],
         light=[2, 2, 2, 0, -1, 0, 1, 1, 2, 2, 2, 2],
         sat=[2, 3, 2, 0, -1, -1, 0, 1, 2, 3, 2, 2],
         tone=dict(blacks=3, whites=-2, highlights=-4, midtones=3, shadows=4),
         matrix=[6, -10, 2, -4, -10, 6], curve="light", grain=2),
    # ---- B&W stocks rendered as desaturated colour looks --------------------
    dict(name="Tri-X 400", hue=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         light=[2, 2, 1, -2, -4, -2, 1, 2, 3, 2, 1, 0],
         sat=[-5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5],
         tone=dict(blacks=-8, whites=6, highlights=8, midtones=-2, shadows=-8),
         matrix=[0, 0, 0, 0, 0, 0], curve="standard", grain=3),
    dict(name="HP5 Plus", hue=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         light=[2, 2, 1, -1, -3, -1, 1, 2, 3, 2, 1, 0],
         sat=[-5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5],
         tone=dict(blacks=4, whites=2, highlights=4, midtones=0, shadows=-2),
         matrix=[6, 6, 6, 4, 4, 4], curve="pale", grain=3),
    dict(name="T-Max 100", hue=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         light=[1, 1, 1, -1, -2, -1, 1, 1, 2, 1, 1, 0],
         sat=[-5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5],
         tone=dict(blacks=-4, whites=4, highlights=6, midtones=-1, shadows=-4),
         matrix=[2, 2, 2, 2, 2, 2], curve="standard", grain=0),
    dict(name="Delta 3200", hue=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         light=[3, 3, 2, -2, -4, -2, 2, 3, 4, 3, 2, 1],
         sat=[-5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5, -5],
         tone=dict(blacks=6, whites=2, highlights=2, midtones=2, shadows=2),
         matrix=[10, 10, 10, 8, 8, 8], curve="flat", grain=3),
    # ---- stylised ----------------------------------------------------------
    dict(name="Golden Hour", hue=[10, 8, 3, -2, -4, -2, 2, 6, 8, 7, 8, 9],
         light=[4, 4, 3, 1, 0, 1, 2, 3, 3, 3, 3, 4],
         sat=[2, 3, 3, 1, 0, 0, 1, 2, 3, 3, 3, 2],
         tone=dict(blacks=4, whites=-2, highlights=-4, midtones=3, shadows=5),
         matrix=[12, -14, -2, -4, -10, 8], curve="light", grain=1,
         split=dict(sh_color=HUE_ORANGE, sh=2, hl_color=HUE_YELLOW, hl=3)),
    dict(name="Teal & Orange", hue=[6, 5, 2, -4, -5, -2, 4, 8, 10, 8, 6, 5],
         light=[0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
         sat=[3, 4, 4, 4, 3, 2, 2, 3, 4, 4, 4, 3],
         tone=dict(blacks=2, whites=0, highlights=0, midtones=1, shadows=3),
         matrix=[6, -10, 6, 6, -12, 10], curve="standard", grain=0,
         split=dict(sh_color=HUE_CYAN_BLUE, sh=4, hl_color=HUE_ORANGE, hl=4)),
    dict(name="Nordic Cool", hue=[-2, -1, 1, 3, 4, 2, -2, -4, -4, -3, -2, -2],
         light=[1, 2, 2, 1, 0, 1, 2, 2, 2, 2, 2, 1],
         sat=[-2, -1, 0, 0, 0, 0, -1, -2, -2, -2, -2, -2],
         tone=dict(blacks=4, whites=-2, highlights=-3, midtones=2, shadows=4),
         matrix=[-4, 0, 10, 0, -6, 8], curve="pale", grain=0,
         split=dict(sh_color=HUE_CYAN_BLUE, sh=2, hl_color=HUE_BLUE, hl=1)),
    dict(name="Faded Film", hue=[2, 2, 1, 0, 0, 0, 1, 1, 1, 1, 1, 2],
         light=[3, 3, 3, 2, 2, 2, 3, 3, 3, 3, 3, 3],
         sat=[-3, -2, -2, -2, -2, -2, -2, -2, -3, -3, -3, -3],
         tone=dict(blacks=12, whites=-8, highlights=-6, midtones=2, shadows=6),
         matrix=[6, -8, 2, 0, -8, 6], curve="flat", grain=2,
         split=dict(sh_color=HUE_YELLOW, sh=1, hl_color=HUE_BLUE, hl=-1)),
    dict(name="Neon Night", hue=[-8, -4, 2, 6, 8, 5, -2, -8, -10, -8, -6, -8],
         light=[-2, -1, 0, 2, 3, 1, -1, -2, -3, -2, -1, -2],
         sat=[2, 4, 4, 3, 2, 1, 1, 2, 4, 4, 4, 3],
         tone=dict(blacks=-4, whites=-2, highlights=-4, midtones=2, shadows=4),
         matrix=[-8, 2, 14, 10, -12, 8], curve="pop", grain=2,
         split=dict(sh_color=HUE_PURPLE, sh=3, hl_color=HUE_CYAN, hl=3)),
    dict(name="Desert Sun", hue=[9, 7, 3, -2, -4, -1, 3, 6, 7, 6, 7, 8],
         light=[3, 3, 3, 1, 0, 1, 2, 3, 3, 3, 3, 3],
         sat=[1, 2, 2, 1, 0, 0, 0, 1, 2, 2, 2, 1],
         tone=dict(blacks=3, whites=-2, highlights=-3, midtones=2, shadows=4),
         matrix=[8, -10, 0, -2, -8, 4], curve="light", grain=1,
         split=dict(sh_color=HUE_ORANGE_RED, sh=2, hl_color=HUE_YELLOW, hl=2)),
    dict(name="Sea Glass", hue=[-4, -2, 0, 1, 2, 1, -1, -3, -4, -3, -3, -4],
         light=[2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2],
         sat=[-1, -1, 0, 0, 0, 0, -1, -1, -2, -1, -1, -1],
         tone=dict(blacks=5, whites=-3, highlights=-3, midtones=2, shadows=4),
         matrix=[-2, 0, 8, 0, -4, 6], curve="pale", grain=1,
         split=dict(sh_color=HUE_GREEN, sh=2, hl_color=HUE_CYAN, hl=2)),
    dict(name="Mocha Warm", hue=[7, 5, 1, -2, -3, 0, 2, 4, 3, 2, 3, 5],
         light=[3, 3, 2, 1, 0, 1, 2, 2, 3, 3, 2, 3],
         sat=[0, 1, 1, 0, -1, -1, 0, 1, 1, 1, 1, 1],
         tone=dict(blacks=6, whites=-4, highlights=-4, midtones=3, shadows=5),
         matrix=[8, -12, 2, -2, -8, 6], curve="flat", grain=2),
    dict(name="Silver Fade", hue=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
         light=[3, 3, 3, 2, 1, 2, 3, 3, 3, 3, 3, 3],
         sat=[-4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4],
         tone=dict(blacks=14, whites=-10, highlights=-8, midtones=1, shadows=6),
         matrix=[4, -4, 8, 2, -6, 6], curve="flat", grain=1,
         split=dict(sh_color=HUE_YELLOW, sh=1, hl_color=HUE_YELLOW, hl=1)),
]


def build(out: Path) -> bytes:
    assert len(STARTER_LOOKS) == 32, f"starter pack must fill 32 slots, got {len(STARTER_LOOKS)}"
    names = [l["name"] for l in STARTER_LOOKS]
    assert len(set(names)) == len(names), "duplicate look names"
    for l in STARTER_LOOKS:
        assert len(l["name"].encode("ascii")) <= 15, f"name too long: {l['name']}"
        l.setdefault("class", 0)          # colour look
        l.setdefault("slot_mask", 3)      # colour + mono ART slots
        l.setdefault("flags", 3)          # render colour + H/L enabled
    blob = build_looks_bin(STARTER_LOOKS, force_v4=True)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(blob)
    return blob


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True, help="Output LOOKS.BIN path")
    args = ap.parse_args()
    blob = build(args.out)
    print(f"starter pack: {len(STARTER_LOOKS)} looks, {len(blob)} B -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
