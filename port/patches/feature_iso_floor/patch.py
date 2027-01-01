"""#42: Auto ISO floor LOW (opt-in --iso-floor; 10 bytes of Sec 2 data, port/docs/v0.5.2_iso_floor_exif.md part 1).

The validator record of sid 172 (ISO-Auto Default) at 0x604d070c is pointed at the tail of the sid 6 (ISO) value
and display lists, which start at LOW (Sv 1280, ISO 100). sid 112 (Upper Limit) keeps its record and list.
Data read by Sec 2 code from Sec 2: no gate, no free space. emulator-only; the AE behaviour is unknown.
"""
from __future__ import annotations

SITES = (  # addr, stock, new, why
    (0x604D0710, "54db4c60", "3ed44c60", "sid 172 value list -> 0x604cd43e (sid 6 list from LOW)"),
    (0x604D0714, "64244b60", "e0234b60", "sid 172 display list -> 0x604b23e0 (sid 6 labels from LOW)"),
    (0x604D0718, "2c00", "2e00", "sid 172 list size 22 -> 23 entries"),
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    for addr, old, new, why in SITES:
        n = len(old) // 2
        if main_dec[addr - base:addr - base + n] != bytes.fromhex(old):
            raise RuntimeError(f"feature_iso_floor: stock bytes at {addr:#x} are not {old}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": old, "new": new, "why": f"#42 {why}"})
        allow.append((addr, addr + n))
    return {"name": "feature_iso_floor", "edits": edits, "allowlisted_sites": allow}
