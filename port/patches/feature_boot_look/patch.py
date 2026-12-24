"""feature_boot_look (--boot-look): the saved look is applied at boot, without a first half-press
(port/docs/v0.5.2_10a_boot_look.md, option A). Emulator-only.

sd_hook runs on the next app event after READY bit 8 is set, and no app event arrives between that and the first key press.
USRSTART5 (Sec 1) calls wait(9) at 0x60191a17; the call after it is moved into a trampoline in the Section 1 extension that
then posts one app event 0 (the stock "no event") with a poll send, so the boot task never blocks."""
from __future__ import annotations

import struct

SITE, RESUME, STOCK_CALL = 0x60191A1E, 0x60191A25, 0x6011F6B5
SITE_STOCK = bytes.fromhex("dd97dcf8ff0004")   # call 0x6011f6b5,[],4
QUEUE_SEND = 0x600514B6                        # resident head
READY_HI, LAST_ARG, APPQ_ID = 0xA272E471, 0xA269993C, 0x60040CBA

# Every absolute target is a symbol: a bare literal call target is encoded as if pc were 0.
TRAMP = """
    .text
    .global _start
_start:
boot_post:
    call  STOCK_CALL,[],4
    call  bp_send,[d2],36
    jmp   RESUME
    .global bp_send
bp_send:                            # d0 kept; clobbers d1, a0, a1, mdr
    mov   d0,d2
    btst  1,(READY_HI)
    beq   bs_out
    clr   d0
    mov   d0,(12,sp)                # msg+0: u16 src 0
    mov   d0,(16,sp)                # msg+4: event 0
    mov   (LAST_ARG),d1
    mov   d1,(20,sp)                # msg+8: current arg, so the stock store changes nothing
    mov   sp,a0
    add   12,a0
    mov   a0,(4,sp)                 # desc.ptr
    mov   12,d0
    mov   d0,(8,sp)                 # desc.len
    movhu (APPQ_ID),d0
    exth  d0
    mov   sp,a0
    add   4,a0
    clr   d1                        # timeout 0 = poll
    call  QUEUE_SEND,[d2,d3,a2,a3],48
bs_out:
    mov   d2,d0
    ret   [d2],36
"""


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_boot_look: needs feature_sec1_ext and layout v2")
    if stock(SITE, len(SITE_STOCK)) != SITE_STOCK:
        raise RuntimeError(f"feature_boot_look: stock bytes at 0x{SITE:08x} are not {SITE_STOCK.hex()}")
    syms = {"STOCK_CALL": STOCK_CALL, "RESUME": RESUME, "QUEUE_SEND": QUEUE_SEND,
            "READY_HI": READY_HI, "LAST_ARG": LAST_ARG, "APPQ_ID": APPQ_ID}
    asm = helpers["assemble_asm"]
    size = len(asm(TRAMP, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_boot_look", size, align=4)
    code, out = asm(TRAMP, at, syms, audit=False)
    helpers["audit_mn10300_code"](code, at, "feature_boot_look")
    helpers["audit_forbidden_ext_forms"](code, at, "feature_boot_look")
    helpers["audit_no_image_stores"](code, at, "feature_boot_look")
    if len(code) != size or stock(at, size) != b"\xff" * size:
        raise RuntimeError("feature_boot_look: Section 1 extension range is not free")
    jmp = b"\xdc" + struct.pack("<i", at - SITE) + b"\xcb\xcb"
    edits = [
        {"kind": "0x100", "addr": f"0x{at:08x}", "expect": stock(at, size).hex(), "new": code.hex(),
         "why": f"boot look: trampoline + bp_send at +0x{out['bp_send'] - at:x} in the Section 1 extension ({size} B)"},
        {"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": SITE_STOCK.hex(), "new": jmp.hex(),
         "why": "boot look: USRSTART5 call after wait(9) -> boot_post"},
    ]
    return {"name": "feature_boot_look", "edits": edits, "allowlisted_sites": [(SITE, RESUME)],
            "symbols": {"bp_send": f"0x{out['bp_send']:08x}"}}
