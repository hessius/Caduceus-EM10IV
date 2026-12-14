"""Tier 1 #39: 4K UHD at 150 Mbit/s instead of 100 (build flag --movie-4k-150). Data only, 4 words.

Port of caduceus-ep7 patches/movie_bitrate (v0.34) to E140 addresses (all re-derived on E140, analysis/guess):

  Bitrate table 0x605374c0, u32 bit/s, [mode 0..10] x 0x50 + [fps 60,50,30,25,24] x 0x10 + [quality] x 4.
  Same shape as E-P7 0x60539b84. Its only readers are the encoder setter (`add 0x605374c0,d0` at
  0x603de62b; fps index 60/50/30/25/24 -> 0/1/2/3/4 at 0x603de60f..25) and the size calculator
  (`add 0x605374c0,d2` at 0x603e4a94), so the encoder, the 4 GB file split and the remaining-time
  estimate move together. Mode 1 = 4K UHD: only column 2 (F) is non-zero, 30p 0x60537538,
  25p 0x60537548, 24p 0x60537558 = 100 000 000 -> 150 000 000. 4K 60p/50p cells stay 0.

  Ceiling: 0x603de91d `mov 105000000,d0` (fc cc + imm32 at 0x603de91f) -> `mov d0,(4,a2)` = ulMaxBitrate,
  taken by every mode that is neither cfg==5 (250 M) nor the FHD ALL-I branch (200 M); it is also the
  target of the branches at 0x603de904 / 0x603de90c, so only the immediate changes: 157 500 000
  (150 M + the stock 5 %). Other modes keep their target bitrate; only their ceiling rises.

User note: 4K writes ~19.5 MB/s (stock 13.1): use a V30 card. A 4K file splits ~every 3 min 20 s (each file still
stops just under 4 GB); remaining-time shows ~2/3 of stock. A slow card stops the recording with a card error.
"""
from __future__ import annotations

import struct

TABLE = 0x605374C0
ROW = 0x50
OLD_4K, NEW_4K = 100_000_000, 150_000_000
CELLS = {30: TABLE + ROW + 2 * 0x10 + 2 * 4,   # 0x60537538
         25: TABLE + ROW + 3 * 0x10 + 2 * 4,   # 0x60537548
         24: TABLE + ROW + 4 * 0x10 + 2 * 4}   # 0x60537558
CEIL_AT, OLD_CEIL, NEW_CEIL = 0x603DE91D, 105_000_000, 157_500_000
CEIL_NEXT = bytes.fromhex("f81204")            # mov d0,(4,a2)
READERS = {0x603DE62B: "c0", 0x603E4A94: "c2"}  # fc c0/c2 + imm32 TABLE: add TABLE,d0 / add TABLE,d2


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)

    def rd(a, n):
        return bytes(main_dec[a - base:a - base + n])

    def u32(a):
        return struct.unpack("<I", rd(a, 4))[0]

    for fps, a in CELLS.items():
        if u32(a) != OLD_4K:
            raise RuntimeError(f"feature_movie_bitrate: 4K {fps}p cell {a:#x} is not 100 M")
    for k in (0, 1):
        if any(u32(TABLE + ROW + k * 0x10 + 4 * c) for c in range(4)):
            raise RuntimeError("feature_movie_bitrate: 4K 60p/50p cells are not empty")
    for c in (0, 1, 3):
        for f in (2, 3, 4):
            if u32(TABLE + ROW + f * 0x10 + 4 * c):
                raise RuntimeError("feature_movie_bitrate: 4K has a non-F column (layout differs)")
    for a, op in READERS.items():
        if rd(a, 2).hex() != "fc" + op or u32(a + 2) != TABLE:
            raise RuntimeError(f"feature_movie_bitrate: table reader {a:#x} differs")
    if main_dec.count(struct.pack("<I", TABLE)) != len(READERS):
        raise RuntimeError("feature_movie_bitrate: unexpected extra abs32 reference to the table")
    if rd(CEIL_AT, 2) != b"\xfc\xcc" or u32(CEIL_AT + 2) != OLD_CEIL or rd(CEIL_AT + 6, 3) != CEIL_NEXT:
        raise RuntimeError("feature_movie_bitrate: ceiling site differs from stock")
    if main_dec.count(struct.pack("<I", OLD_CEIL)) != 1:
        raise RuntimeError("feature_movie_bitrate: 105 000 000 is not unique")

    edits = []
    for fps, a in sorted(CELLS.items(), reverse=True):
        edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": struct.pack("<I", OLD_4K).hex(),
                      "new": struct.pack("<I", NEW_4K).hex(),
                      "why": f"feature_movie_bitrate: 4K UHD {fps}p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s"})
    edits.append({"kind": "0x100", "addr": f"0x{CEIL_AT + 2:08x}", "expect": struct.pack("<I", OLD_CEIL).hex(),
                  "new": struct.pack("<I", NEW_CEIL).hex(),
                  "why": "feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000"})
    return {"name": "feature_movie_bitrate", "edits": edits,
            "allowlisted_sites": [(a, a + 4) for a in CELLS.values()] + [(CEIL_AT + 2, CEIL_AT + 6)],
            "symbols": {}}
