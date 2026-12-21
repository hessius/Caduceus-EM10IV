"""#143: movie recording limit 29 min / 2 h -> 9 h (data-only, nine imm16 operands: three limits, six time scalings).

E140 v1.1 (disassembly + xrefs on E140, `analysis/guess` until camera-tested):
- `rec_limit` 0x603274b0 (entered via `call 0x603274b5,[d2],28` from 0x603269d6, 0x60326a21 and the recorder stop
  check 0x60327d06): modes 3/6/8/9 -> `mov 1740,d0` (imm @0x603274ce), mode 4 -> `mov 7200,d0` (imm @0x603274d3).
- The remaining-time estimate clamps its own copy of the cap: `mov 1740,d1` @0x6032695a (imm @0x6032695b),
  min(estimate, 1740) - without it the OSD would keep showing <= 29 min.
All three -> 32400 s (9 h); `mov imm16,dn` is sign-extended, 32400 = 0x7e90 < 0x8000. Same shape as the camera-tested
E-P7 patch (leads only, rule 7). FAT32 4 GB file split, battery and thermal limits are separate paths and stay stock.

The recording time shown on screen and sent over Wi-Fi goes through three 32-bit conversions between ms and 1/600 s
that wrap at 7158 s (1:59:18). The 9 h limit makes that reachable, so the constants are reduced by 200: x1000/600 ->
x5/3 and x600/1000 -> x3/5. Same rounding for every input, new wrap at 397 h. The recorder's own stop check does not
use them. Details: port/docs/v0.5.1_rec_limit_fail.md, "2 h counter overflow".
"""
from __future__ import annotations

import struct

NEW_LIMIT_S = 32400  # 9 h
SITES = (  # (opcode addr, opcode byte, stock seconds, what)
    (0x603274CD, 0x2C, 1740, "rec_limit modes 3/6/8/9: mov 1740,d0"),
    (0x603274D2, 0x2C, 7200, "rec_limit mode 4: mov 7200,d0"),
    (0x6032695A, 0x2D, 1740, "remaining-time estimate clamp: mov 1740,d1"),
)
SCALE_SITES = (  # (opcode addr, opcode bytes, stock, new, what)
    (0x60328B88, "2d", 600, 3, "elapsed getter 0x60328b82: divisor, mov 600,d1"),
    (0x60328BAA, "fb14", 1000, 5, "elapsed getter 0x60328b82: multiply by 1000"),
    (0x602DD75E, "2c", 1000, 5, "remaining time API 0x50010: divisor, mov 1000,d0"),
    (0x602DD761, "fb17", 600, 3, "remaining time API 0x50010: multiply by 600"),
    (0x602DD7E6, "2c", 1000, 5, "elapsed time API 0x50011: divisor, mov 1000,d0"),
    (0x602DD7E9, "fb16", 600, 3, "elapsed time API 0x50011: multiply by 600"),
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    sites = [(at, bytes([opc]), old, NEW_LIMIT_S, f"{what} -> {NEW_LIMIT_S} s (9 h)") for at, opc, old, what in SITES]
    sites += [(at, bytes.fromhex(opc), old, new, f"{what} -> {new} (32-bit wrap at 1:59:18)")
              for at, opc, old, new, what in SCALE_SITES]
    for op_at, opc, old, new, what in sites:
        o = op_at - base
        stock = main_dec[o:o + len(opc) + 2]
        if stock != opc + struct.pack("<h", old):
            raise RuntimeError(f"feature_rec_limit: stock mismatch at 0x{op_at:08x}: {stock.hex()}")
        imm = op_at + len(opc)
        edits.append({
            "kind": "0x100",
            "addr": f"0x{imm:08x}",
            "expect": struct.pack("<h", old).hex(),
            "new": struct.pack("<h", new).hex(),
            "why": f"#143 {what}",
        })
        allow.append((imm, imm + 2))
    return {"name": "feature_rec_limit", "edits": edits, "allowlisted_sites": allow}
