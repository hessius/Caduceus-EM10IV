"""Marker module, no edits of its own: feature_sharp_off/sharp_off.s assembles the per-look Sharpness path when it
is selected (port/docs/om3_films.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_look_sharp", "edits": [], "allowlisted_sites": [], "symbols": {}}
