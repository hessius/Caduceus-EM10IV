#!/usr/bin/env python3
"""Read-only E140 v1.1 settings-validator dump (Tier 0 research).

Table: 0x604ceed4, 1,214 records x 20 B.
Record: u32 key (low 16 = sid), u32 value-list ptr, u32 0, u16 count, u16 type, u32 flags.
Type 1 = s8 values; type 2 = s16 values. Other types are reported raw.
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "port/scripts"))
import build_em10iv as b  # noqa: E402

TABLE = 0x604CEED4
RECORDS = 1214
STRIDE = 20


def decode_values(main: bytes, base: int, ptr: int, count: int, typ: int):
    off = ptr - base
    if not (0 <= off <= len(main) - 1):
        return None
    if typ == 1:
        return list(struct.unpack_from(f"<{count}b", main, off))
    if typ == 2:
        return list(struct.unpack_from(f"<{count}h", main, off))
    return {"raw": main[off:off + count].hex()}


def records(main: bytes, base: int):
    out = []
    for i in range(RECORDS):
        off = TABLE - base + i * STRIDE
        key, ptr, zero, count, typ, flags = struct.unpack_from("<IIIHHI", main, off)
        out.append(dict(
            record=i, sid=key & 0xFFFF, key=key, flags=flags, ptr=ptr,
            count=count, type=typ,
        ))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sid", type=int)
    ap.add_argument("--record", type=int)
    ap.add_argument("--json", type=Path)
    ap.add_argument("--limit", type=int, default=20)
    args = ap.parse_args()

    cfg = b.load_cfg()
    _, _, by_kind = b.check_stock_and_decode(cfg)
    main_dec = by_kind[0x100]["dec"]
    base = int(cfg["stock"]["main_base"], 16)
    recs = records(main_dec, base)
    if args.sid is not None:
        recs = [r for r in recs if r["sid"] == args.sid]
    if args.record is not None:
        recs = [r for r in recs if r["record"] == args.record]
    if not recs:
        print("no matching records", file=sys.stderr)
        return 1
    for r in recs:
        r["values"] = decode_values(main_dec, base, r["ptr"], r["count"], r["type"])
    if args.json:
        args.json.write_text(json.dumps(recs, indent=2) + "\n")
        print(f"wrote {args.json}")
        return 0
    for r in recs[:args.limit]:
        print(f"record {r['record']:4d}  sid {r['sid']:4d}  type {r['type']}  "
              f"count {r['count']:3d}  ptr {r['ptr']:#010x}  flags {r['flags']:#06x}")
        print(f"  {r['values']}")
    if len(recs) > args.limit:
        print(f"... {len(recs) - args.limit} more")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
