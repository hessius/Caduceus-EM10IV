"""SCP button (--scp-button): marker module, no edits of its own. With it feature_btn_fn gives the SCP button a real Off and
offers Toggle SCP on L-Fn and the arrow buttons and Screenshot on Delete / SCP (port/docs/scp_button.md)."""

from __future__ import annotations


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    return {"name": "feature_scp_button", "edits": [], "allowlisted_sites": [], "symbols": {}}
