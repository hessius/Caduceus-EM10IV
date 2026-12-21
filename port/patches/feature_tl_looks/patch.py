"""#161: looks in time-lapse movie mode (opt-in --tl-looks; 8 bytes of Sec 2 data, port/docs/v0.5.2_timelapse_looks.md).

Picture Mode (sid 111) rule map 0x60448304 (rules: sid 1438 = 4) sends every ART value to 1. Set to = from for the
sid 111 values of the Caduceus slots (8..13, 15, 16). 14 (Diorama, own movie timing) stays -> 1. Data read by Sec 2
rule code from Sec 2: no gate, no free space. emulator-only; that sid 1438 = 4 is time-lapse is analysis/guess.
"""
from __future__ import annotations

# `to` low byte of the map entry {u16 from, u16 to}: address -> from value
SITES = {0x6044832E: 8, 0x60448332: 9, 0x60448336: 10, 0x6044833A: 11, 0x6044833E: 12, 0x60448342: 13,
         0x6044834A: 15, 0x6044834E: 16}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    for addr, value in SITES.items():
        # whole entry: from (u16) = value, to (u16) = 1
        if main_dec[addr - 2 - base:addr + 2 - base] != bytes((value, 0, 1, 0)):
            raise RuntimeError(f"feature_tl_looks: stock map entry at {addr - 2:#x} is not {value} -> 1")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": "01", "new": f"{value:02x}",
                      "why": f"#161 sid 111 rule map: {value} -> {value} (was -> 1)"})
        allow.append((addr, addr + 1))
    return {"name": "feature_tl_looks", "edits": edits, "allowlisted_sites": allow}
