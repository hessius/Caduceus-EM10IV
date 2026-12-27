"""Fallback of feature_movie_s2 (--movie-s2-noaf): marker module, no edits of its own. feature_movie_s2 then leaves
out KEEP_S1 and the ReleaseMovie trampoline, so Shutter Function = 1 registers the stock (0, 0, 3)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_movie_s2_noaf", "edits": [], "allowlisted_sites": [], "symbols": {}}
