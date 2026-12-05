#!/usr/bin/env python3
"""Verify the feature_lcd_tint edits in the packaged LCD target (#37)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EDITS = ROOT / "firmware/builds/caduceus_both_lcd_tint/edits.json"
TABLE = 0x60244746
ROWS, ROW = 225, 26


def main() -> int:
    if not EDITS.exists():
        print(f"missing {EDITS}; run build_em10iv.py --package-all", file=sys.stderr)
        return 2
    spec = json.loads(EDITS.read_text())
    edits = spec.get("edits", [])
    table = next((e for e in edits if int(e["addr"], 16) == TABLE), None)
    if table is None:
        print("LCD table edit missing", file=sys.stderr)
        return 1
    new = bytes.fromhex(table["new"])
    if len(new) != ROWS * ROW:
        print(f"LCD table length {len(new)} != {ROWS * ROW}", file=sys.stderr)
        return 1
    for r in range(ROWS):
        o = r * ROW
        if new[o + 1] != 1 or new[o] not in (0x80, 0x91):
            print(f"row {r}: bad header {new[o:o + 2].hex()}", file=sys.stderr)
            return 1
    # Row 7 is the neutral step-7 row: mode 0x91, G = round(0xe0 * 1.08) = 0xf2.
    if new[7 * ROW] != 0x91 or new[7 * ROW + 4] != 0xF2:
        print(f"row 7 wrong: {new[7 * ROW:7 * ROW + 8].hex()}", file=sys.stderr)
        return 1
    singles = {int(e["addr"], 16): e["new"] for e in edits if int(e["addr"], 16) != TABLE}
    for a in (0x60244556, 0x6024461A, 0x60245E92):
        if singles.get(a) != "f2":
            print(f"single G {a:#x} = {singles.get(a)!r}, expected f2", file=sys.stderr)
            return 1
    print(f"LCD tint verify PASS: {ROWS} rows, 3 init G bytes, table sha256 {__import__('hashlib').sha256(new).hexdigest()[:16]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
