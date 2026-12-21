"""#156: the shutter button (S2) always starts/stops recording in Video mode (3 x 2 B in place, Sec 6).

Makes the dormant stock option sid 789 "Shutter Function" permanently on: the three ctrlRelease registration
functions skip their `sid 789 == 1` test, so in Video mode they register (0, 0, 3): S2 is the movie trigger.
The movie-mode test in front and the sid 15211 guard stay, so P/A/S/M keep the stock registration (2, 3, 11).
Camera behaviour untested (om-emu cannot record video); see docs v0.5.2_rec_delete_actions.md A.
"""
from __future__ import annotations

SITES = ((0x60CCE3FF, "c911"), (0x60CCEA1A, "c911"), (0x60CCEC10, "c910"))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    for addr, stock in SITES:
        if main_dec[addr - base:addr - base + 2] != bytes.fromhex(stock):
            raise RuntimeError(f"feature_movie_s2: stock bytes at 0x{addr:08x} are not {stock}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock, "new": "cbcb",
                      "why": "#156 Video mode: skip the sid 789 (Shutter Function) test, S2 is the movie trigger"})
        allow.append((addr, addr + 2))
    return {"name": "feature_movie_s2", "edits": edits, "allowlisted_sites": allow}
