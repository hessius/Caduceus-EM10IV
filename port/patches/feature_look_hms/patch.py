"""marker module, no edits of its own. feature_caduceus assembles look_hms.s (per-look Highlights / Midtones /
Shadows) into the Section 1 extension when it is selected (port/docs/look_hms.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_look_hms", "edits": [], "allowlisted_sites": [], "symbols": {}}
