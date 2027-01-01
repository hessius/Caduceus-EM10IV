"""feature_battery_pct (--battery-pct, off by default): battery percentage under the live-view battery icon.
Spec: port/docs/battery_percent.md sections 7 and 9. All of it is emulator-only / analysis/guess.

Edits: A2 (0x6017430c, take the sample the stock battery check has just measured), B (0x60e96c7f, supply the battery
record), C (0x60dc9e46, the digit updater no longer hides its own digits); feature_battery_pct_raw adds D (0x60e96df9)
and makes B supply the count. Code and curve in the Section 1 extension (reloc1). A2 is a Section 1 site, so no gate.

Only the 8-bit sample (10 bit >> 2) is left at the tap: raw mode shows multiples of 4 in 10-bit scale. It is not a
10-bit reading.
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Alignment slack of the main .bss below the lens context buffer 0xa2682d00; 0xa2682cd8..0xa2682ceb belong to other modules.
STATE = 0xA2682CEC
FIXED_RAM_RANGES = [(STATE, 0xA2682D00)]

SITE_A, STOCK_A, RESUME_A = 0x6017430C, "dd8dcffefff058", 0x60174313
TAP_FN = 0x60161299                # the call displaced at SITE_A
SITE_B, STOCK_B, RESUME_B = 0x60E96C7F, "82fccc08e01c61", 0x60E96C86
SITE_C, STOCK_C, NEW_C = 0x60DC9E46, "5c1000", "dff0a4"

# Stock-anchor curve (section 10), count -> percent: where the stock firmware changes level (event 5, mode 0, normal
# temperature), 100 from the near-full camera reading. analysis/guess: icon steps, not a measured state of charge.
CURVE = ((560, 1), (644, 5), (716, 30), (748, 60), (792, 100))
TABLE_STEP = 2                     # one table byte per 2 counts (bp.s shifts by 1)
MIN_COUNT = 400                    # percent mode: below about 3.9 V is not a battery reading


def percent_of_count(count: int) -> int:
    """Straight lines between the anchors, rounded half up (exact integer arithmetic)."""
    if count <= CURVE[0][0]:
        return CURVE[0][1]
    for (a, pa), (b, pb) in zip(CURVE, CURVE[1:]):
        if count <= b:
            return pa + (2 * (pb - pa) * (count - a) + (b - a)) // (2 * (b - a))
    return CURVE[-1][1]


def curve_table() -> tuple[int, bytes]:
    """(first count, percent at first + 2i) up to just below the highest anchor."""
    lo, hi = CURVE[0][0], CURVE[-1][0]
    return lo, bytes(percent_of_count(c) for c in range(lo, hi, TABLE_STEP))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_battery_pct requires layout v2 with feature_sec1_ext")
    base = int(cfg["stock"]["main_base"], 16)

    def stock_at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base:addr - base + n])

    for site, want in ((SITE_A, STOCK_A), (SITE_B, STOCK_B), (SITE_C, STOCK_C)):
        if stock_at(site, len(want) // 2).hex() != want:
            raise RuntimeError(f"feature_battery_pct: stock bytes at {site:#x} are not {want}")

    raw = "feature_battery_pct_raw" in helpers["selected_modules"]
    lo, table = curve_table()
    src = (HERE / "bp.s").read_text().replace("    BP_CURVE\n", "    .byte " + ",".join(map(str, table)) + "\n")
    syms = {"BP_ST": STATE, "BP_MIN": 1 if raw else MIN_COUNT, "BP_LO": lo, "BP_N": len(table),
            "ENABLE_BP_RAW": int(raw), "BP_RESUME": RESUME_B,
            "BP_TAP_FN": TAP_FN, "BP_TAP_RESUME": RESUME_A}
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_battery_pct", size, align=4)
    blob, out = asm(src, at, syms, audit=False)
    if len(blob) != size or stock_at(at, size) != b"\xff" * size:
        raise RuntimeError("feature_battery_pct: placement is not stable or not erased flash")
    code = blob[:out["bp_curve"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_battery_pct")

    tap = b"\xdc" + struct.pack("<i", out["bp_tap"] - SITE_A) + b"\xcb\xcb"
    jump = b"\xdc" + struct.pack("<i", out["bp_supply"] - SITE_B) + b"\xcb\xcb"
    edits = [
        {"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
         "why": f"battery_pct: sample tap and routine, record supply and curve ({size} B, Sec 1 ext{', raw count in steps of 4' if raw else ''})"},
        {"kind": "0x100", "addr": f"0x{SITE_A:08x}", "expect": STOCK_A, "new": tap.hex(),
         "why": "battery_pct A2: take the stock battery check's sample at its power event 259"},
        {"kind": "0x100", "addr": f"0x{SITE_B:08x}", "expect": STOCK_B, "new": jump.hex(),
         "why": "battery_pct B: live-view battery record supplied from our samples"},
        {"kind": "0x100", "addr": f"0x{SITE_C:08x}", "expect": STOCK_C, "new": NEW_C,
         "why": "battery_pct C: digit updater returns before its hide-all block"},
    ]
    return {
        "name": "feature_battery_pct",
        "edits": edits,
        "allowlisted_sites": [(SITE_A, SITE_A + 7), (SITE_B, SITE_B + 7), (SITE_C, SITE_C + 3)],
        "symbols": {"bp_tap": hex(out["bp_tap"]), "bp_sample": hex(out["bp_sample"]), "bp_supply": hex(out["bp_supply"]), "bp_state": hex(STATE)},
        "metadata": {"battery_pct": {"bp_sample": hex(out["bp_sample"]), "state": hex(STATE), "raw": raw}},
    }
