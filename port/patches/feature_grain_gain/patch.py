"""Experimental: halve the E140 grain gain tables (data-only)."""
from __future__ import annotations

TABLE_A = 0x604ED5FE
TABLE_B = 0x604ED604
NEW_A = bytes.fromhex("37009601" + "2c01")  # 55,150,300
NEW_B = bytes.fromhex("19002600" + "3200")  # 25,38,50


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits = []
    for addr, new, why in (
        (TABLE_A, NEW_A, "grain gain table 110/300/600 -> 55/150/300 (experimental)"),
        (TABLE_B, NEW_B, "grain gain table 50/75/100 -> 25/38/50 (experimental)"),
    ):
        off = addr - base
        old = main_dec[off:off + len(new)]
        edits.append({
            "kind": "0x100", "addr": f"0x{addr:08x}",
            "expect": old.hex(), "new": new.hex(), "why": why,
        })
    return {"name": "feature_grain_gain", "edits": edits,
            "allowlisted_sites": [(TABLE_A, TABLE_A + 6), (TABLE_B, TABLE_B + 6)]}
