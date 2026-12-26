"""Toggle SCP (--scp-toggle): marker module, no edits of its own. feature_btn_fn offers the action 0x7C0A and rewrites
the assigned button to the SCP key when this module is selected (port/docs/v0.5.2_button_parity.md section 3)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_scp_toggle", "edits": [], "allowlisted_sites": [], "symbols": {}}
