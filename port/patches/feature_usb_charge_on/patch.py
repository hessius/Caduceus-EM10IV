"""Part B: charge while camera is on (--usb-charge-on; port/docs/usb_charging_phase2.md).

Code and read-only strings sit in the Section 1 extension (`reloc1`, needs `feature_sec1_ext`,
`feature_usb_charge_log`, and layout v2). Opt-in build flag `--usb-charge-on`, OFF by default,
further gated at run time by `C:\\EM10MOD\\USBCHG.ON` (read once at start-up from BCHK_MAIN).

Hard limits enforced:
  - Never writes any charger register directly (stock 0x600607fd stays in sole charge).
  - Never changes any stock current, voltage, time, or temperature limit.
  - Starts ONLY via L1 0x60060a0c(1); never calls 0x60060a0c(0) or L2..L5.
  - Stops ONLY when owner == 1: writes 0xa2715d15 = 1 (Proof (a) Event 3 selector) and
    0xa2715d00 = 0, clears owner, and lets/calls stock 0x600607fd once -> 0x600600f0 writes
    0x3E = 0, 0x14 = 0, 0x15 = 0. Never acts on a charge it didn't start.
  - Refuses to start on any NULL pointer or unknown value.
  - Zero extra fixed RAM outside 0xa2682cdc..0xa2682ceb: shares the 4096 B heap block
    pointed to by feature_usb_charge_log's USBCHG_STP (0xa2682ce8..0xa2682ceb), using
    disjoint offsets 3456..3519.

Hook sites (zero reserved sites touched; load-order safe per AGENTS.md Rule 5; R6 closed gate == stock):
  - `0x60061026` (Sec 0, 5 B): bypass 8 B wrapper 0x600613f2 -> call 0x600608f3,[],0
  - `0x60061119` (Sec 0, 5 B): call 0x60061426,[],4 -> call 0x60061426,[],8
  - `0x6006112a` (Sec 0, 5 B): call 0x60061426,[],4 -> call 0x60061426,[],8
  - `0x60061194` (Sec 0, 5 B): bypass 8 B wrapper 0x6006143d -> call 0x6006140d,[],8
  - `0x600611a0` (Sec 0, 5 B): msg 6/7 call 0x60061369,[],0 -> call 0x60061434,[],0
  - `0x600613f2` (Sec 0, 27 B): stock-identical closed-gate tick body (sends {1,0} via 0x60061324 + calls 0x600607fd)
  - `0x60061426` (Sec 0, 14 B): in-place Section 0 READY-bit-8 gate -> usbco_tick (closed -> 0x600613f2)
  - `0x60061434` (Sec 0, 17 B): in-place Section 0 READY-bit-8 gate -> usbco_msg7 (closed -> jmp 0x60061369)
  - `0x60cd5ffb` (Sec 6, 6 B): power-off with cable in -> usbco_pwroff_cable (Sec 6 -> Sec 1 ext, backward)
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020

# Verified Section 0 & Section 6 stock hook sites (re-checked with fw.py func/read)
SITE_BYPASS_8F3 = 0x60061026
STOCK_BYPASS_8F3 = "cdcc030004"                                     # call 0x600613f2,[],4 (5 B)

SITE_TICK_CALL1 = 0x60061119
STOCK_TICK_CALL1 = "cd0d030004"                                     # call 0x60061426,[],4 (5 B)

SITE_TICK_CALL2 = 0x6006112A
STOCK_TICK_CALL2 = "cdfc020004"                                     # call 0x60061426,[],4 (5 B)

SITE_CALL_WRAP = 0x60061194
STOCK_CALL_WRAP = "cda9020004"                                      # call 0x6006143d,[],4 (5 B)

SITE_MSG7_CALL = 0x600611A0
STOCK_MSG7_CALL = "cdc9010000"                                      # call 0x60061369,[],0 (5 B)

SITE_CLOSED_TICK = 0x600613F2
STOCK_CLOSED_TICK = "cd01f50000df00048001f8920400f892053c50cd1fffa00cdf0008"  # 0x600613f2..0x6006140d (27 B)

SITE_TICK_GATE = 0x60061426
STOCK_TICK_GATE = "fca81e5d71a2a001c90ccdcaff00"                    # 0x60061426..0x60061434 (14 B)

SITE_MSG7_GATE = 0x60061434
STOCK_MSG7_GATE = "08cdc8f3c00cdf0004cdd0ff0008df0004"              # 0x60061434..0x60061445 (17 B)

SITE_PWROFF = 0x60CD5FFB
STOCK_PWROFF = "fcdc0b2df360"                                       # mov 0x60f32d0b,a0 (6 B)

# Shares feature_usb_charge_log's 4096 B heap block at USBCHG_STP (0xa2682ce8..0xa2682ceb).
# FIXED_RAM_RANGES is declared by feature_usb_charge_log (which this module depends on).
FIXED_RAM_RANGES: list[tuple[int, int]] = []

SYMS = {
    "E140_USBCHG_STP": 0xA2682CE8,
    "E140_GET_TIM": 0x600317F0,
    "E140_KEY_STATE": 0x60116927,
    "E140_CHG_I2C": 0x60060B88,
    "E140_CHG_START": 0x60060A0C,
    "E140_CHG_SM": 0x600607FD,
    "E140_BCHK_CMD": 0x60061324,
    "E140_SET_EN": 0x60061369,
    "E140_USB_SRC_CHECK": 0x60060AA5,
    "E140_BUS_LOCK": 0x6006A932,
    "E140_BUS_UNLOCK": 0x6006A97B,
    "E140_MEDIA_STATUS": 0x61FA9020,
    "E140_DEVLINK_PTR": 0x61FA90A8,
    "E140_USB_IP_STATE": 0x6233921C,
    "E140_PHY_CACHE_FLG": 0x623392A8,
    "E140_SUBAPP_MGR": 0x6233A3A0,
    "E140_PCAPP_MGR": 0x6233A3A8,
    "E140_MOVIE_STATE": 0x61FA74FC,
    "E140_HEAT_STATE": 0xA2716006,
    "E140_BAT_LVL": 0xA2715CC2,
    "E140_PERM_VAL": 0xA2715D00,
    "E140_CHG_STATE": 0xA2715D02,
    "E140_SRC_TYPE": 0xA2715D04,
    "E140_STOP_D15": 0xA2715D15,
    "E140_EN_VAL": 0xA2715D1E,
    "E140_PWROFF_STR": 0x60F32D0B,
    "E140_PWROFF_RESUME": 0x60CD6001,
}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    layout = helpers.get("layout", "v2")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_usb_charge_on: requires layout v2 with feature_sec1_ext")
    if "feature_usb_charge_log" not in selected:
        raise RuntimeError("feature_usb_charge_on: requires feature_usb_charge_log")

    sym_table = helpers.get("symbols", {})
    if "uc_body" not in sym_table or "uc_dev_state" not in sym_table:
        raise RuntimeError("feature_usb_charge_on: feature_usb_charge_log must build first (uc_body/uc_dev_state missing)")

    import section_gate as sg

    def stock_at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - BASE:addr - BASE + n])

    for name, addr, want in (
        ("0x60061026", SITE_BYPASS_8F3, STOCK_BYPASS_8F3),
        ("0x60061119", SITE_TICK_CALL1, STOCK_TICK_CALL1),
        ("0x6006112a", SITE_TICK_CALL2, STOCK_TICK_CALL2),
        ("0x60061194", SITE_CALL_WRAP, STOCK_CALL_WRAP),
        ("0x600611a0", SITE_MSG7_CALL, STOCK_MSG7_CALL),
        ("0x600613f2", SITE_CLOSED_TICK, STOCK_CLOSED_TICK),
        ("0x60061426", SITE_TICK_GATE, STOCK_TICK_GATE),
        ("0x60061434", SITE_MSG7_GATE, STOCK_MSG7_GATE),
        ("0x60cd5ffb", SITE_PWROFF, STOCK_PWROFF),
    ):
        got = stock_at(addr, len(want) // 2).hex()
        if got != want:
            raise RuntimeError(f"feature_usb_charge_on: stock bytes at {name} mismatch ({got} != {want})")

    svc = cfg["services"]
    syms = {
        **SYMS,
        "E140_MALLOC": svc["malloc"],
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_UC_BODY": int(sym_table["uc_body"], 16),
        "E140_UC_DEV_STATE": int(sym_table["uc_dev_state"], 16),
    }

    asm = helpers["assemble_asm"]
    src = (HERE / "usbco.s").read_text()
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_usb_charge_on", size, align=16)
    blob, out = asm(src, at, syms, audit=False)
    if len(blob) != size:
        raise RuntimeError(f"feature_usb_charge_on: size changed on placement ({len(blob)} != {size})")
    if stock_at(at, size) != b"\xff" * size:
        raise RuntimeError(f"feature_usb_charge_on: target range {at:#x}..{at + size:#x} is not erased flash")

    code = blob[:out["co_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_usb_charge_on")

    # 1. Bypass 8 B wrapper 0x600613f2 at 0x60061026 -> call 0x600608f3,[],0 (5 B, d16)
    bypass_8f3_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {0x600608F3 - SITE_BYPASS_8F3},[],0\n"
    bypass_8f3_blob, _ = asm(bypass_8f3_src, SITE_BYPASS_8F3, {}, audit=True)
    if len(bypass_8f3_blob) != 5:
        raise RuntimeError(f"feature_usb_charge_on: expected 5 B call at 0x60061026, got {len(bypass_8f3_blob)}")

    # 2. Widen BCHK_MAIN's two tick calls (0x60061119, 0x6006112a) from frame 4 -> frame 8 so (4,sp) is ready
    tick_call1_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {SITE_TICK_GATE - SITE_TICK_CALL1},[],8\n"
    tick_call1_blob, _ = asm(tick_call1_src, SITE_TICK_CALL1, {}, audit=True)
    if len(tick_call1_blob) != 5:
        raise RuntimeError(f"feature_usb_charge_on: expected 5 B call at 0x60061119, got {len(tick_call1_blob)}")

    tick_call2_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {SITE_TICK_GATE - SITE_TICK_CALL2},[],8\n"
    tick_call2_blob, _ = asm(tick_call2_src, SITE_TICK_CALL2, {}, audit=True)
    if len(tick_call2_blob) != 5:
        raise RuntimeError(f"feature_usb_charge_on: expected 5 B call at 0x6006112a, got {len(tick_call2_blob)}")

    # 3. Bypass 8 B wrapper 0x6006143d at 0x60061194 (5 B, d16)
    call_wrap_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {0x6006140D - SITE_CALL_WRAP},[],8\n"
    call_wrap_blob, _ = asm(call_wrap_src, SITE_CALL_WRAP, {}, audit=True)
    if len(call_wrap_blob) != 5:
        raise RuntimeError(f"feature_usb_charge_on: expected 5 B call at 0x60061194, got {len(call_wrap_blob)}")

    # 4. Route msg 6/7 call 0x60061369,[],0 at 0x600611a0 -> Sec 0 gate 0x60061434,[],0 (5 B, d16)
    msg7_call_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {SITE_MSG7_GATE - SITE_MSG7_CALL},[],0\n"
    msg7_call_blob, _ = asm(msg7_call_src, SITE_MSG7_CALL, {}, audit=True)
    if len(msg7_call_blob) != 5:
        raise RuntimeError(f"feature_usb_charge_on: expected 5 B call at 0x600611a0, got {len(msg7_call_blob)}")

    # 5. R6 stock-identical closed-gate tick body at 0x600613f2..0x6006140d (27 B exact):
    #    sends cmd {1,0} via 0x60061324 and calls stock 0x600607fd when 0xa2715d1e == 1
    closed_tick_src = (
        ".am33_2\n.text\n.global _start\n_start:\n"
        " movbu (0xa2715d1e),d0\n"
        " cmp 1,d0\n"
        " bne 2f\n"
        " mov sp,a0\n"
        " inc4 a0\n"
        " movhu d0,(a0)\n"
        f" call _start + ({0x60061324 - SITE_CLOSED_TICK}),[d2,a2],12\n"
        f" call _start + ({0x600607FD - SITE_CLOSED_TICK}),[d2,d3],12\n"
        "2: ret [],8\n"
    )
    closed_tick_blob, _ = asm(closed_tick_src, SITE_CLOSED_TICK, {}, audit=True)
    if len(closed_tick_blob) != 27:
        raise RuntimeError(f"feature_usb_charge_on: expected 27 B closed tick at 0x600613f2, got {len(closed_tick_blob)}")

    # 6. In-place Section 0 READY-bit-8 gate for BCHK_MAIN 1 s tick at 0x60061426..0x60061434 (14 B exact)
    gate_word = sg.gate_word(layout)
    tick_gate_src = (
        ".am33_2\n.text\n.global _start\n_start:\n"
        f" btst 1,({gate_word:#x})\n"
        f" beq _start + ({SITE_CLOSED_TICK - SITE_TICK_GATE})\n"
        " jmp E140_USBCO_TICK\n"
    )
    tick_gate_blob, _ = asm(tick_gate_src, SITE_TICK_GATE, {"E140_USBCO_TICK": out["usbco_tick"]}, audit=True)
    if len(tick_gate_blob) != 14 or tick_gate_blob[:7] != sg.gate_prefix(layout):
        raise RuntimeError(f"feature_usb_charge_on: bad tick sec0 gate ({len(tick_gate_blob)} B, {tick_gate_blob[:7].hex()})")

    # 7. In-place Section 0 READY-bit-8 gate for msg 6/7 at 0x60061434..0x60061445 (17 B exact)
    msg7_gate_src = (
        ".am33_2\n.text\n.global _start\n_start:\n"
        f" btst 1,({gate_word:#x})\n"
        " beq 1f\n"
        " jmp E140_USBCO_MSG7\n"
        f"1: jmp _start + ({0x60061369 - SITE_MSG7_GATE})\n"
    )
    msg7_gate_blob, _ = asm(msg7_gate_src, SITE_MSG7_GATE, {"E140_USBCO_MSG7": out["usbco_msg7"]}, audit=True)
    if len(msg7_gate_blob) != 17 or msg7_gate_blob[:7] != sg.gate_prefix(layout):
        raise RuntimeError(f"feature_usb_charge_on: bad msg7 sec0 gate ({len(msg7_gate_blob)} B, {msg7_gate_blob[:7].hex()})")

    # 8. Section 6 power-off with cable in @ 0x60cd5ffb (6 B: jmp usbco_pwroff_cable; nop)
    pwroff_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n nop\n"
    pwroff_blob, _ = asm(pwroff_src, SITE_PWROFF, {"tgt": out["usbco_pwroff_cable"]}, audit=True)
    if len(pwroff_blob) != 6:
        raise RuntimeError(f"feature_usb_charge_on: expected 6 B jmp at 0x60cd5ffb, got {len(pwroff_blob)}")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{at:08x}",
            "expect": "ff" * size,
            "new": blob.hex(),
            "why": f"feature_usb_charge_on: Part B on-charging controller in Sec 1 ext ({size} B, "
                   f"usbco_tick=0x{out['usbco_tick']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_BYPASS_8F3:08x}",
            "expect": STOCK_BYPASS_8F3,
            "new": bypass_8f3_blob.hex(),
            "why": "feature_usb_charge_on: bypass 8 B wrapper 0x600613f2 -> call 0x600608f3,[],0",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_TICK_CALL1:08x}",
            "expect": STOCK_TICK_CALL1,
            "new": tick_call1_blob.hex(),
            "why": "feature_usb_charge_on: R6 widen tick call @ 0x60061119 frame 4 -> 8 for (4,sp) {1,0} slot",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_TICK_CALL2:08x}",
            "expect": STOCK_TICK_CALL2,
            "new": tick_call2_blob.hex(),
            "why": "feature_usb_charge_on: R6 widen tick call @ 0x6006112a frame 4 -> 8 for (4,sp) {1,0} slot",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_CALL_WRAP:08x}",
            "expect": STOCK_CALL_WRAP,
            "new": call_wrap_blob.hex(),
            "why": "feature_usb_charge_on: bypass 8 B wrapper 0x6006143d -> call 0x6006140d,[],8",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_MSG7_CALL:08x}",
            "expect": STOCK_MSG7_CALL,
            "new": msg7_call_blob.hex(),
            "why": "feature_usb_charge_on: Sec 0 BCHK msg 6/7 @ 0x600611a0 -> Sec 0 gate 0x60061434",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_CLOSED_TICK:08x}",
            "expect": STOCK_CLOSED_TICK,
            "new": closed_tick_blob.hex(),
            "why": "feature_usb_charge_on: R6 stock-identical closed-gate tick @ 0x600613f2 (cmd {1,0} + 0x600607fd)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_TICK_GATE:08x}",
            "expect": STOCK_TICK_GATE,
            "new": tick_gate_blob.hex(),
            "why": f"feature_usb_charge_on: Sec 0 READY-bit-8 gate @ 0x60061426 -> usbco_tick 0x{out['usbco_tick']:08x}",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_MSG7_GATE:08x}",
            "expect": STOCK_MSG7_GATE,
            "new": msg7_gate_blob.hex(),
            "why": f"feature_usb_charge_on: Sec 0 READY-bit-8 gate @ 0x60061434 -> usbco_msg7 0x{out['usbco_msg7']:08x}",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_PWROFF:08x}",
            "expect": STOCK_PWROFF,
            "new": pwroff_blob.hex(),
            "why": f"feature_usb_charge_on: Sec 6 power-off-with-cable @ 0x60cd5ffb -> usbco_pwroff_cable 0x{out['usbco_pwroff_cable']:08x}",
        },
    ]
    allow = [
        (SITE_BYPASS_8F3, SITE_BYPASS_8F3 + 5),
        (SITE_TICK_CALL1, SITE_TICK_CALL1 + 5),
        (SITE_TICK_CALL2, SITE_TICK_CALL2 + 5),
        (SITE_CALL_WRAP, SITE_CALL_WRAP + 5),
        (SITE_MSG7_CALL, SITE_MSG7_CALL + 5),
        (SITE_CLOSED_TICK, SITE_CLOSED_TICK + 27),
        (SITE_TICK_GATE, SITE_TICK_GATE + 14),
        (SITE_MSG7_GATE, SITE_MSG7_GATE + 17),
        (SITE_PWROFF, SITE_PWROFF + 6),
    ]
    return {
        "name": "feature_usb_charge_on",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {k: hex(v) for k, v in out.items()},
    }
