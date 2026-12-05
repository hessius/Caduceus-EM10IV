#!/usr/bin/env python3
"""Dump the E140 v1.1 gamma row-pointer table for Tier -1 base-curve work.

Read-only. The live gamma-selector call is at 0x603bbdd0; the table region
starts at 0x6052ea10. Row/stride/column counts are configurable because the
E140 table shape is still being mapped.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "port/scripts"))
import build_em10iv as b  # noqa: E402


def read_table(main: bytes, base: int, table: int, rows: int, stride: int, cols: int):
    out = []
    for r in range(rows):
        row = []
        for c in range(cols):
            off = table + r * stride + c * 4
            if off < base or off + 4 > base + len(main):
                row.append(None)
                continue
            ptr = struct.unpack_from("<I", main, off - base)[0]
            entry = {"ptr": ptr}
            if base <= ptr < base + len(main) - 512:
                vals = struct.unpack_from("<256H", main, ptr - base)
                entry.update(
                    first=vals[0],
                    last=vals[-1],
                    min=min(vals),
                    max=max(vals),
                    sha8=hashlib.sha256(main[ptr - base:ptr - base + 512]).hexdigest()[:8],
                )
            row.append(entry)
        out.append(row)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--table", type=lambda s: int(s, 0), default=0x6052EA10)
    ap.add_argument("--rows", type=int, default=97)
    ap.add_argument("--stride", type=int, default=32)
    ap.add_argument("--cols", type=int, default=8)
    ap.add_argument("--json", type=Path)
    args = ap.parse_args()

    cfg = b.load_cfg()
    _, _, by_kind = b.check_stock_and_decode(cfg)
    main_dec = by_kind[0x100]["dec"]
    base = int(cfg["stock"]["main_base"], 16)
    table = read_table(main_dec, base, args.table, args.rows, args.stride, args.cols)

    if args.json:
        args.json.write_text(json.dumps({"table": hex(args.table), "rows": table}, indent=2) + "\n")
        print(f"wrote {args.json}")
        return 0

    for r, row in enumerate(table):
        if not any(e and e.get("ptr") for e in row):
            continue
        cells = []
        for e in row:
            if not e or not e.get("ptr"):
                cells.append("--------")
                continue
            extra = ""
            if "first" in e:
                extra = f" {e['first']:4d}..{e['last']:4d} max={e['max']:5d} {e['sha8']}"
            cells.append(f"{e['ptr']:#010x}{extra}")
        print(f"row {r:2d}: " + " | ".join(cells))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
