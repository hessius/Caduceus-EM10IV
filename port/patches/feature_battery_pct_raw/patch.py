"""--battery-pct-raw: show the raw A/D count (for calibration) instead of the percentage. feature_battery_pct sees this
module in the selection and supplies the count; here only edit D (port/docs/battery_percent.md section 7): the one-battery
print path also prints values above 100, so counts show as 3 digits. emulator-only."""
from __future__ import annotations

SITE, STOCK, NEW = 0x60E96DF9, "c915", "cbcb"       # bne past the "100" print -> nop nop


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    if main_dec[SITE - base:SITE - base + 2].hex() != STOCK:
        raise RuntimeError("feature_battery_pct_raw: stock bytes at 0x60e96df9 are not c9 15")
    edits = [{"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": STOCK, "new": NEW,
              "why": "battery_pct D: print values above 100 (raw count)"}]
    return {"name": "feature_battery_pct_raw", "edits": edits, "allowlisted_sites": [(SITE, SITE + 2)]}
