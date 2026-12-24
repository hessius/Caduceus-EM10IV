"""Tolerant ReleaseMovie start in Video ("A-start", opt-in --movie-s2-tolerant; needs feature_movie_s2 in its
ReleaseMovie form). Spec: port/docs/v0.5.2_shutter_focus_combined.md section A, A1-A4 and A6. A5 (half-press AF
byte at 0x60946e90) is NOT applied. analysis/guess: the CmpSts sequence code does not run in om-emu.

S2 (824) in MOV_READY sets obj+236, so the S1 release no longer aborts, and stock re-posts S2 on entry to
MOV_READY_FINISH. All sites and the 50 B of code are in Section 5 (no gate). The code is assembled at its real
address: the hex blob printed in the spec was assembled at origin 0, so its `jmp` displacement is wrong.
"""
from __future__ import annotations

import struct

CODE_AT, CODE_LEN = 0x60B8EFB8, 50          # Sec 5 tail, directly after feature_grain
N1, N3, N2 = CODE_AT, CODE_AT + 23, CODE_AT + 28
HANDLED = 0x60907BA7                        # MOV_READY dispatcher "handled" exit
FLAG = 0x61FACD2C                           # isReleaseMovie

CODE = """
\t.am33_2
n1: mov     (E140_FLAG),d0
\tcmp     1,d0                        /* only with ReleaseMovie */
\tbne     1f
\tmov     (2832,a2),a0
\tmov     d0,(236,a0)                 /* a2 = dispatcher object, as in the stock cases */
1:
\tjmp     E140_HANDLED
n3: clr     d0
\tmov     d0,(236,a0)                 /* MOV_READY entry: no leftover S2; falls into n2 */
n2: mov     (236,a0),d0
\tcmp     0,d0
\tbne     2f
\tmov     (E140_FLAG),d0
\tbra     3f
2:
\tclr     d0
3:
\tcmp     0,d0                        /* the beq after each site uses these flags */
\tret     [],12
"""


def _call(site: int, target: int) -> bytes:
    return b"\xdd" + struct.pack("<i", target - site) + b"\x00\x0c"     # call target,[],12


# (address, stock bytes, new bytes, why)
SITES = (
    (0x60B1E258, "00000000ab7b9060", struct.pack("<II", 824 - 281, N1).hex(),
     "A1 MOV_READY table slot 35: event 824 (S2 on) -> n1"),
    (0x6093E583, "cdd07600" "0ca000", _call(0x6093E583, N2).hex(),
     "A2 S1 off in MOV_READY: no abort once S2 was seen"),
    (0x6093E626, "cd2d7600" "0ca000", _call(0x6093E626, N2).hex(),
     "A3 S1 off in MOV_READY_FINISH: no abort once S2 was seen"),
    (0x60946C13, "c923", "cbcb", "A4 S2 is never refused for focus (as with REC)"),
    (0x60946D4A, "c939", "cbcb", "A4 S2 is never refused for focus (as with REC)"),
    (0x6092A150, "dd03bb0100000c", _call(0x6092A150, N3).hex(), "A6 entryMOV_READY clears obj+236"),
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    selected = helpers.get("selected_modules", ())
    if ("feature_movie_s2" not in selected or "feature_movie_s2_noaf" in selected
            or "feature_movie_s2_af" in selected):
        raise RuntimeError("feature_movie_s2_tolerant: needs feature_movie_s2 without _noaf and _af")

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    syms = {"E140_FLAG": FLAG, "E140_HANDLED": HANDLED}
    code = helpers["assemble_asm"](CODE, CODE_AT, syms, audit=False)[0]
    helpers["audit_mn10300_code"](code, CODE_AT, "feature_movie_s2_tolerant")
    helpers["audit_forbidden_ext_forms"](code, CODE_AT, "feature_movie_s2_tolerant")
    helpers["audit_no_image_stores"](code, CODE_AT, "feature_movie_s2_tolerant")
    if len(code) != CODE_LEN or stock(CODE_AT, CODE_LEN) != b"\xff" * CODE_LEN:
        raise RuntimeError(f"feature_movie_s2_tolerant: code is {len(code)} B or the Sec 5 tail is not free")

    edits = [{"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * CODE_LEN, "new": code.hex(),
              "why": f"tolerant ReleaseMovie start: n1/n3/n2 in the Sec 5 tail ({CODE_LEN} B)"}]
    allow = []
    for addr, want, new, why in SITES:
        old = stock(addr, len(want) // 2)
        if old != bytes.fromhex(want):
            raise RuntimeError(f"feature_movie_s2_tolerant: stock bytes at 0x{addr:08x} are not {want}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": want, "new": new, "why": why})
        allow.append((addr, addr + len(old)))
    return {"name": "feature_movie_s2_tolerant", "edits": edits, "allowlisted_sites": allow}
