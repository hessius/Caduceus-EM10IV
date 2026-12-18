"""#143: movie recording limit 29 min / 2 h -> 9 h (data-only, three imm16 operands).

E140 v1.1 (disassembly + xrefs on E140, `analysis/guess` until camera-tested):
- `rec_limit` 0x603274b0 (entered via `call 0x603274b5,[d2],28` from 0x603269d6, 0x60326a21 and the recorder stop
  check 0x60327d06): modes 3/6/8/9 -> `mov 1740,d0` (imm @0x603274ce), mode 4 -> `mov 7200,d0` (imm @0x603274d3).
- The remaining-time estimate clamps its own copy of the cap: `mov 1740,d1` @0x6032695a (imm @0x6032695b),
  min(estimate, 1740) - without it the OSD would keep showing <= 29 min.
All three -> 32400 s (9 h); `mov imm16,dn` is sign-extended, 32400 = 0x7e90 < 0x8000. Same shape as the camera-tested
E-P7 patch (leads only, rule 7). FAT32 4 GB file split, battery and thermal limits are separate paths and stay stock.
"""
from __future__ import annotations

import struct

NEW_LIMIT_S = 32400  # 9 h
SITES = (  # (opcode addr, opcode byte, stock seconds, what)
    (0x603274CD, 0x2C, 1740, "rec_limit modes 3/6/8/9: mov 1740,d0"),
    (0x603274D2, 0x2C, 7200, "rec_limit mode 4: mov 7200,d0"),
    (0x6032695A, 0x2D, 1740, "remaining-time estimate clamp: mov 1740,d1"),
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    for op_at, opc, old, what in SITES:
        o = op_at - base
        stock = main_dec[o:o + 3]
        if stock != bytes([opc]) + struct.pack("<h", old):
            raise RuntimeError(f"feature_rec_limit: stock mismatch at 0x{op_at:08x}: {stock.hex()}")
        imm = op_at + 1
        edits.append({
            "kind": "0x100",
            "addr": f"0x{imm:08x}",
            "expect": struct.pack("<h", old).hex(),
            "new": struct.pack("<h", NEW_LIMIT_S).hex(),
            "why": f"#143 {what} -> {NEW_LIMIT_S} s (9 h)",
        })
        allow.append((imm, imm + 2))
    return {"name": "feature_rec_limit", "edits": edits, "allowlisted_sites": allow}
