"""#156: "Shutter Function" (sid 789) as a real option of Video mode, stock meaning kept (0 = stock, 1 = shutter records).

The row in Custom Menu B -> Button Function is made by feature_btn_fn. With 789 = 1 the three stock ctrlRelease
registration functions clear key_1st (S1 = 2) and register (0, 0, 3): start / stop on the shutter, no half-press AF
(camera-tested in v0.5.2-test1). This module adds two things on top, both emulator-only:
  1. KEEP_S1: keep key_1st = S1, so Video mode registers (2, 0, 3);
  2. ReleaseMovie probe (port/docs/v0.5.2_shutter_record_options.md): set msg+48 = 1 in ctrlRelease, only when
     key_movie is the S2 press code and key_1st is set. Hook 0x60789797 (Sec 5) -> trampoline in the Section 1
     extension (copied first, so no section gate). No stores into the loaded image; only d0 and PSW clobbered.
With feature_movie_s2_noaf (--movie-s2-noaf, fallback) neither is applied: 789 = 1 registers the stock (0, 0, 3).
"""
from __future__ import annotations

import struct

# key_1st = 0 inside the 789 branch: `mov d0,(16,sp)` / `mov d0,(20,sp)` / `mov d0,a2` (d0 = 0 there) -> nop nop
KEEP_S1 = ((0x60CCE40A, "4210"), (0x60CCEA25, "4214"), (0x60CCEC1B, "f1e2"))
HOOK, RESUME = 0x60789797, 0x6078979C
HOOK_STOCK = bytes.fromhex("00420c4e10")     # clr d0; mov d0,(12,sp); mov d3,(16,sp)

TRAMP = """
\t.am33_2
\tmov     (36,sp),d0          /* key_movie */
\tcmp     0x02000101,d0       /* S2 press */
\tbne     0f
\tmov     (44,sp),d0          /* key_1st */
\tcmp     0,d0
\tbeq     0f
\tmov     1,d0
\tbra     1f
0:
\tclr     d0
1:
\tmov     d0,(12,sp)          /* msg+48 = ReleaseMovie */
\tclr     d0
\tmov     d3,(16,sp)
\tjmp     E140_RESUME
"""


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    if "feature_movie_s2_noaf" in helpers.get("selected_modules", ()):
        return {"name": "feature_movie_s2", "edits": edits, "allowlisted_sites": allow}

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    for addr, want in KEEP_S1:
        if stock(addr, 2) != bytes.fromhex(want):
            raise RuntimeError(f"feature_movie_s2: stock bytes at 0x{addr:08x} are not {want}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": want, "new": "cbcb",
                      "why": "#156 Video mode: keep key_1st = S1 (half-press AF) in the Shutter Function registration"})
        allow.append((addr, addr + 2))

    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_movie_s2: needs feature_sec1_ext and layout v2 (or use --movie-s2-noaf)")
    if stock(HOOK, 5) != HOOK_STOCK:
        raise RuntimeError(f"feature_movie_s2: stock bytes at 0x{HOOK:08x} are not {HOOK_STOCK.hex()}")
    asm, syms = helpers["assemble_asm"], {"E140_RESUME": RESUME}
    size = len(asm(TRAMP, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_movie_s2", size, align=4)
    code = asm(TRAMP, at, syms, audit=False)[0]
    helpers["audit_mn10300_code"](code, at, "feature_movie_s2")
    helpers["audit_forbidden_ext_forms"](code, at, "feature_movie_s2")
    helpers["audit_no_image_stores"](code, at, "feature_movie_s2")
    if len(code) != size or stock(at, size) != b"\xff" * size:
        raise RuntimeError("feature_movie_s2: Section 1 extension range is not free")
    jmp = b"\xdc" + struct.pack("<i", at - HOOK)
    edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": stock(at, size).hex(), "new": code.hex(),
                  "why": f"#156 ReleaseMovie trampoline in the Section 1 extension ({size} B)"})
    edits.append({"kind": "0x100", "addr": f"0x{HOOK:08x}", "expect": HOOK_STOCK.hex(), "new": jmp.hex(),
                  "why": "#156 ctrlRelease msg+48 store -> ReleaseMovie trampoline"})
    allow.append((HOOK, HOOK + 5))
    return {"name": "feature_movie_s2", "edits": edits, "allowlisted_sites": allow}
