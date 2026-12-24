"""Video half-press focus with the shutter (opt-in --movie-s2-focus, "A-focus"; needs feature_movie_s2_tolerant).
A5 of port/docs/v0.5.2_shutter_focus_combined.md: one byte in Sec 5, 0x60946e90 `80 02` -> `80 01`.
analysis/guess: the sequence code does not run in om-emu; focus behaviour is a camera check."""
from __future__ import annotations

SITE, STOCK, NEW = 0x60946E90, "8002", "8001"


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    if "feature_movie_s2_tolerant" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_movie_s2_focus: needs feature_movie_s2_tolerant")
    if bytes(main_dec[SITE - base:SITE - base + 2]) != bytes.fromhex(STOCK):
        raise RuntimeError(f"feature_movie_s2_focus: stock bytes at 0x{SITE:08x} are not {STOCK}")
    return {"name": "feature_movie_s2_focus", "allowlisted_sites": [(SITE, SITE + 2)],
            "edits": [{"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": STOCK, "new": NEW,
                       "why": "A5 Video half-press focus with the shutter"}]}
