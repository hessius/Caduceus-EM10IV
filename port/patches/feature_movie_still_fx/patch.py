"""movie_4k_stutter.md fix 2 (build option --movie-still-fx, default on): marker module, no edits of its own.
Its presence in the module list makes feature_grain, feature_halation and feature_halation_cpu assemble their
job-type gates as 'still jobs only' (0x1000 / 0x0000; plus the live-view glow preview 0x0030): grain, halation and
glow no longer run in video. Without it those modules assemble exactly as before (byte-identical)."""
from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_movie_still_fx", "edits": [], "allowlisted_sites": [], "symbols": {}}
