"""#155: single-picture Erase prompt opens on Yes (1 byte in place, Sec 6; docs v0.5.2_rec_delete_actions.md B).

Wizard-dialog default-cursor helper 0x60ec571e (45 B): at 0x60ec5743 `beq` (c8 04) -> `bra` (ca 04), so the helper
returns 0 = Yes for this dialog class whatever sid 83 (Priority Set) holds. The vfn guard that forces No stays.
All Erase / Format / Reset use other dialog classes and stay No (emulator-only; camera-untested).
"""
from __future__ import annotations

SITE = 0x60EC5743


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    if main_dec[SITE - base:SITE - base + 2] != bytes.fromhex("c804"):
        raise RuntimeError("feature_del_yes: stock bytes at 0x60ec5743 are not c8 04")
    edits = [{"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": "c804", "new": "ca04",
              "why": "#155 single Erase prompt default cursor Yes: beq -> bra in helper 0x60ec571e"}]
    return {"name": "feature_del_yes", "edits": edits, "allowlisted_sites": [(SITE, SITE + 2)]}
