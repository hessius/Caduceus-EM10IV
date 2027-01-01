"""Live-view Bloom preview (build option --lv-bloom / --no-lv-bloom): marker module, no edits of its own.
With it, feature_halation runs the stock Soft Focus pass in stills live view for looks whose Glow is Bloom, and
feature_movie_rate lets that live view run at the stock Soft Focus frame rate (#166, port/docs/lv_bloom_jitter.md).
Without it live view shows no Bloom; photos keep it either way."""
from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    last = int(cfg["hooks"]["lv_bloom_rate"]["last"], 16)
    return {"name": "feature_lv_bloom", "edits": [], "allowlisted_sites": [], "fixed_ram": [(last, last + 1)], "symbols": {}}
