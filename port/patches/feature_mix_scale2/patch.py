"""Probe: marker module, no edits of its own. feature_caduceus/core.s assembles the matrixScale path when it
is selected (port/docs/v0.5.2_mix_range.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_mix_scale2", "edits": [], "allowlisted_sites": [], "symbols": {}}
