"""#46 MySet recall (--myset-recall): marker module, no edits of its own. feature_btn_fn offers the stock MYSET_1..4
values and guards them when this module is selected (port/docs/v0.5.2_mysets.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_myset_recall", "edits": [], "allowlisted_sites": [], "symbols": {}}
