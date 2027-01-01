"""Video half-press AF probe (opt-in --movie-s2-af, needs feature_movie_s2; port/docs/v0.5.2_video_halfpress_af.md
section 4). analysis/guess: the sequence code does not run in om-emu, AF behaviour is camera-only.

Under ReleaseMovie (0x61facd2c == 1) the stock still "StartFocus" / "EndFocus" messages are posted from MOV_READY.
Two Sec 5 hooks, trampolines in the Section 1 extension (copied first, so no section gate). No RAM stores by the
trampolines themselves; they only read the flag.
  E (entryMOV_READY 0x6092a182): replay `mov a3,a0; call sendMovStartRecording`, then sendStartFocus; clobbers
    d0/d1/a0/a1/MDR/PSW, all dead at 0x6092a18a.
  X (exitMOV_READY 0x6092d117): replay the prologue, then sendEndFocus; resumes at 0x6092d11c with a0 = obj.
"""
from __future__ import annotations

import struct

FLAG = 0x61FACD2C                  # isReleaseMovie word (read as 0x60945c53 does)
SEND_MOV_START_REC = 0x60947FAE    # [d2,a2,a3],32
SEND_START_FOCUS = 0x60947E63      # [d2,a2,a3],36, a0 = CmpSts obj
SEND_END_FOCUS = 0x6094769D        # [d2,d3,a2,a3],44, a0 = CmpSts obj

ENTRY, ENTRY_RESUME = 0x6092A182, 0x6092A18A
ENTRY_STOCK = bytes.fromhex("9cdd2bde0100b020")     # mov a3,a0; call 0x60947fae,[d2,a2,a3],32
EXIT, EXIT_RESUME = 0x6092D117, 0x6092D11C
EXIT_STOCK = bytes.fromhex("cfb0f8fef4")            # movm [d2,a2,a3],(sp); add -12,sp

TRAMP_E = """
\t.am33_2
\tmov     a3,a0
\tcall    E140_MOV_REC,[d2,a2,a3],32        /* displaced stock call */
\tmov     (E140_FLAG),d0                    /* isReleaseMovie */
\tcmp     1,d0
\tbne     1f
\tmov     a3,a0
\tcall    E140_START_AF,[d2,a2,a3],36       /* sendStartFocus */
1:
\tjmp     E140_RESUME
"""

TRAMP_X = """
\t.am33_2
\tmovm    [d2,a2,a3],(sp)                   /* displaced prologue */
\tadd     -12,sp
\tmov     a0,d2
\tmov     (E140_FLAG),d0
\tcmp     1,d0
\tbne     1f
\tmov     d2,a0
\tcall    E140_END_AF,[d2,d3,a2,a3],44      /* sendEndFocus */
1:
\tmov     d2,a0
\tjmp     E140_RESUME
"""


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    selected = helpers.get("selected_modules", ())
    if "feature_movie_s2" not in selected or "feature_movie_s2_noaf" in selected:
        raise RuntimeError("feature_movie_s2_af: needs feature_movie_s2 without feature_movie_s2_noaf")
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_movie_s2_af: needs feature_sec1_ext and layout v2")

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    edits, allow = [], []
    hooks = (
        ("entry", ENTRY, ENTRY_STOCK, TRAMP_E, {"E140_MOV_REC": SEND_MOV_START_REC, "E140_FLAG": FLAG,
                                                "E140_START_AF": SEND_START_FOCUS, "E140_RESUME": ENTRY_RESUME}),
        ("exit", EXIT, EXIT_STOCK, TRAMP_X, {"E140_FLAG": FLAG, "E140_END_AF": SEND_END_FOCUS,
                                             "E140_RESUME": EXIT_RESUME}),
    )
    asm = helpers["assemble_asm"]
    for which, site, want, src, syms in hooks:
        if stock(site, len(want)) != want:
            raise RuntimeError(f"feature_movie_s2_af: stock bytes at 0x{site:08x} are not {want.hex()}")
        size = len(asm(src, alloc.start, syms, audit=False)[0])
        at = alloc.allocate("feature_movie_s2_af", size, align=4)
        code = asm(src, at, syms, audit=False)[0]
        helpers["audit_mn10300_code"](code, at, "feature_movie_s2_af")
        helpers["audit_forbidden_ext_forms"](code, at, "feature_movie_s2_af")
        helpers["audit_no_image_stores"](code, at, "feature_movie_s2_af")
        if len(code) != size or stock(at, size) != b"\xff" * size:
            raise RuntimeError("feature_movie_s2_af: Section 1 extension range is not free")
        jmp = b"\xdc" + struct.pack("<i", at - site) + b"\xcb" * (len(want) - 5)
        edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": stock(at, size).hex(), "new": code.hex(),
                      "why": f"Video half-press AF {which} trampoline in the Section 1 extension ({size} B)"})
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": want.hex(), "new": jmp.hex(),
                      "why": f"Video half-press AF: MOV_READY {which} hook"})
        allow.append((site, site + len(want)))
    return {"name": "feature_movie_s2_af", "edits": edits, "allowlisted_sites": allow}
