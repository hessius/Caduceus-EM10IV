#!/usr/bin/env python3
"""audit_no_image_stores (v0.5.2-test1 crash, docs/v0.5.2_buttons.md "Test1 crash"): negative and positive cases.

Run: python3 port/scripts/test_image_store_audit.py   (needs the MN10300 toolchain, like the builder)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as b  # noqa: E402

AT = 0x60211000
HEAD = "\t.am33_2\n\t.text\n\t.global _start\n_start:\n"

BAD = {
    "latch in the blob (test1 form)": "\tmov\tvar,a0\n\tmov\t(a0),d0\n\tmov\td0,(a0)\n\trets\n\t.balign 4\nvar:\t.long 0\n",
    "absolute store, cached": "\tmov\td0,(0x60211120)\n\trets\n",
    "absolute store, uncached alias": "\tmovbu\td0,(0xa0210200)\n\trets\n",
    "store through aN, displacement": "\tmov\t0x6122bc40,a1\n\tmovhu\td1,(8,a1)\n\trets\n",
}
GOOD = {
    "heap P (uncached, above the image)": "\tmov\t0xa1f90000,a0\n\tmovbu\td0,(252,a0)\n\trets\n",
    "read from the image": "\tmov\t0x60211120,a0\n\tmov\t(a0),d0\n\trets\n",
    "aN reloaded before the store": "\tmov\t0x60211120,a0\n\tmov\t(a0),a0\n\tmov\td0,(a0)\n\trets\n",
    "stack store": "\tmov\td0,(8,sp)\n\trets\n",
}


def code(src: str) -> bytes:
    blob, sym = b.assemble_asm(HEAD + src, AT, {}, audit=False)
    return blob[: sym.get("var", AT + len(blob)) - AT]


def main() -> int:
    bad = 0
    for name, src in BAD.items():
        try:
            b.audit_no_image_stores(code(src), AT, name)
        except RuntimeError:
            print(f"ok   refused: {name}")
            continue
        print(f"FAIL not refused: {name}")
        bad += 1
    for name, src in GOOD.items():
        try:
            b.audit_no_image_stores(code(src), AT, name)
            print(f"ok   allowed: {name}")
        except RuntimeError as e:
            print(f"FAIL refused: {name}: {e}")
            bad += 1
    print("PASS" if not bad else f"{bad} FAIL")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
