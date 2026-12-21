#!/usr/bin/env python3
"""The pure-Python paths of build_em10iv.py (no numpy, #40) must match the numpy paths byte for byte.

Uses random data only (never firmware). Needs numpy installed to compare; without it, checks that the
pure-Python encode/decode round-trips and that `--from-edits` helpers import.
    python3 port/scripts/test_no_numpy.py
"""
from __future__ import annotations

import importlib
import os
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))


def load(no_numpy: bool):
    if no_numpy:
        os.environ["CADUCEUS_NO_NUMPY"] = "1"
    else:
        os.environ.pop("CADUCEUS_NO_NUMPY", None)
    sys.modules.pop("build_em10iv", None)
    return importlib.import_module("build_em10iv")


def main() -> int:
    rng = random.Random(140)
    data = rng.randbytes(16 * 70_001)
    errors: list[str] = []
    pure = load(True)
    assert pure.np is None
    if pure.oe_encode(pure.oe_decode(data)) != data:
        errors.append("pure decode/encode does not round-trip")
    try:
        fast = load(False)
    except Exception as e:  # pragma: no cover
        fast = None
        print(f"numpy path unavailable ({e}); round-trip only")
    if fast is not None and fast.np is not None:
        if pure.oe_decode(data) != fast.oe_decode(data):
            errors.append("oe_decode differs")
        if pure.oe_encode(data) != fast.oe_encode(data):
            errors.append("oe_encode differs")
        if pure.INV != [int(x) for x in fast.np.argsort(fast.PERM)]:
            errors.append("INV differs from numpy argsort")
        for n in (0, 4, 4 * 999_983):
            if pure.wordsum(data[:n]) != fast.wordsum(data[:n]):
                errors.append(f"wordsum differs at len {n}")
        # 0x102 audit: same count and same first bad offset on both paths
        orig = bytearray(rng.randbytes(0x40000))
        patched = bytearray(orig)
        slots = [(0x3000, 0x5000), (0x9000, 0x9100)]
        for lo, hi in slots:
            for i in range(lo, hi, 7):
                patched[i] ^= 0x5A
        audit = {"slots": [{"off": hex(lo), "end": hex(hi)} for lo, hi in slots],
                 "changed_bytes": sum(a != b for a, b in zip(orig, patched))}
        for mod in (pure, fast):
            if mod._audit_c102_diff(bytes(orig), bytes(patched), audit) != audit["changed_bytes"]:
                errors.append(f"audit count wrong (numpy={mod.np is not None})")
        for bad in (0x2FE0, 0x5000, 0x8FFF, 0x9100, len(orig) - 1):
            p2 = bytearray(patched)
            p2[bad] ^= 1
            got = []
            for mod in (pure, fast):
                try:
                    mod._audit_c102_diff(bytes(orig), bytes(p2), audit)
                    got.append(None)
                except RuntimeError as e:
                    got.append(str(e))
            if got[0] != got[1] or got[0] is None or f"{bad:#x}" not in got[0]:
                errors.append(f"audit mismatch for bad byte {bad:#x}: {got}")
    for e in errors:
        print("FAIL:", e)
    print("OK" if not errors else f"{len(errors)} failure(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
