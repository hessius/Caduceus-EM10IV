"""#46 MySet save (--myset-save): marker module, no edits of its own. feature_btn_fn adds the save actions and the
call of stock myset_save when this module is selected (port/docs/v0.5.2_mysets.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_myset_save", "edits": [], "allowlisted_sites": [], "symbols": {}}
