#!/usr/bin/env python3
"""Static verifier for feature_movie_bitrate (#39): apply an edits.json's 0x100 edits to the stock main
blob and check the 4K bitrate words. Everything in the bitrate table 0x605374c0 (11 x 0x50) other than
the three 4K F cells, and every byte around the ceiling immediate, must be stock. Usage: verify_movie_bitrate.py EDITS.json
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as b  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "patches/feature_movie_bitrate"))
import patch as mb  # noqa: E402


def main(path):
    cfg = b.load_cfg()
    _, _, bk = b.check_stock_and_decode(cfg)
    stock = bytes(bk[0x100]["dec"])
    base = int(cfg["stock"]["main_base"], 16)
    im = bytearray(stock)
    spec = json.loads(Path(path).read_text())
    for e in spec["edits"]:
        if e["kind"] != "0x100":
            continue
        a, new = int(e["addr"], 16) - base, bytes.fromhex(e["new"])
        assert im[a:a + len(new)].hex() == e["expect"], f"{e['addr']}: expect mismatch"
        im[a:a + len(new)] = new
    u32 = lambda m, a: struct.unpack_from("<I", m, a - base)[0]  # noqa: E731
    for fps, a in mb.CELLS.items():
        assert u32(im, a) == mb.NEW_4K, f"4K {fps}p cell {a:#x} = {u32(im, a)}"
    cells = set(mb.CELLS.values())
    for a in range(mb.TABLE, mb.TABLE + 11 * mb.ROW, 4):
        if a not in cells:
            assert u32(im, a) == u32(stock, a), f"table word {a:#x} changed"
    assert im[mb.CEIL_AT - base:mb.CEIL_AT - base + 2] == b"\xfc\xcc"
    assert u32(im, mb.CEIL_AT + 2) == mb.NEW_CEIL
    assert im[mb.CEIL_AT + 6 - base:mb.CEIL_AT + 9 - base] == mb.CEIL_NEXT
    for a in mb.READERS:
        assert im[a - base:a + 6 - base] == stock[a - base:a + 6 - base], f"reader {a:#x} changed"
    print("[PASS] movie bitrate: 4K UHD 30/25/24p F = 150 Mbit/s, ulMaxBitrate 157.5 M, rest of table + readers stock")


if __name__ == "__main__":
    main(sys.argv[1])
