"""feature_boot_refresh (--boot-refresh): after the boot load of LOOKS.BIN, ask the CA task to refresh the live view look
(boot vignette, port/docs/v0.5.2_boot_look_vignette.md "Fix design" E-G). analysis/guess until the camera shows it.

sd_loader's success tail jumps to bl_done (Section 1 extension), which posts the private CA event EV_LVREF once;
feature_btn_fn handles that event (.Lrefresh) and offers the test action "Refresh look". Built before sd_loader."""
from __future__ import annotations

EV_LVREF = 0x03007C0B           # private CA event, no stock user
CA_QUEUE_PTR = 0x6233A3A0       # -> CA queue object
CA_QUEUE_POST = 0x60CF855A      # post(d0 = event, d1 = arg, a0 = queue); keeps d2, d3, a2, a3

SRC = """
    .text
    .global _start
_start:
bl_done:                            # a0 = P; stack = looks_load's frame, (0,sp) free for the call
    mov   1,d0
    movbu d0,(6,a0)                 # P_SD_STATE = 1, as the stock tail
    movbu (7,a0),d0
    cmp   1,d0                      # first try only (the boot event); later retries stay as today
    bne   1f
    mov   (CA_QUEUE_PTR),a0
    cmp   0,a0
    beq   1f
    mov   EV_LVREF,d0
    clr   d1
    call  CA_QUEUE_POST,[a2],32
1:  add   8,sp
    ret   [d2,d3,a2,a3],36          # looks_load's epilogue
"""


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_boot_refresh: needs feature_sec1_ext and layout v2")
    syms = {"CA_QUEUE_PTR": CA_QUEUE_PTR, "CA_QUEUE_POST": CA_QUEUE_POST, "EV_LVREF": EV_LVREF}
    asm = helpers["assemble_asm"]
    size = len(asm(SRC, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_boot_refresh", size, align=4)
    code, out = asm(SRC, at, syms, audit=False)
    helpers["audit_mn10300_code"](code, at, "feature_boot_refresh")
    helpers["audit_forbidden_ext_forms"](code, at, "feature_boot_refresh")
    helpers["audit_no_image_stores"](code, at, "feature_boot_refresh")
    have = bytes(main_dec[at - base:at - base + size])
    if len(code) != size or have != b"\xff" * size:
        raise RuntimeError("feature_boot_refresh: Section 1 extension range is not free")
    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": have.hex(), "new": code.hex(),
              "why": f"boot refresh: bl_done (post the CA refresh event after the first load) in the Section 1 extension ({size} B)"}]
    return {"name": "feature_boot_refresh", "edits": edits, "allowlisted_sites": [],
            "symbols": {"bl_done": f"0x{out['bl_done']:08x}"}}
