"""#145 row 2: EV Step (sid 64) + ISO Step (sid 141) rows in Custom Menu D1 (`emulator-only`).

No edits of its own. Custom Menu D1's column record (0x61137a10) is already re-pointed by feature_min_ss
(camera-tested), so min_ss owns it and emits the 7-entry list [273,64,112,1147,143,35,141] when this module is
selected (docs/v0.5.1_dormant_settings.md). All other records (label/help/values, list A, column types, row-info
trees) are stock on E140.
"""
from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    if "feature_min_ss" not in helpers.get("selected_modules", ()):
        raise RuntimeError("ev_iso_step: needs feature_min_ss (owner of the D1 column record)")
    return {"name": "feature_ev_iso_step", "edits": [], "allowlisted_sites": [], "symbols": {}}
