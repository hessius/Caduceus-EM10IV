"""Phase 1 read-only USB charger logger (`EM10MOD/USBCHG.TXT`, --usb-charge-log; port/docs/usb_charging_log.md).

Code and read-only strings sit in the Section 1 extension (`reloc1`, needs `feature_sec1_ext` and layout v2).
Three stock spans in Section 0 (resident from reset) install an in-place READY-bit-8 gate inside BCHK_MAIN's
1-tick handler (`0x60061426`):
  - `0x60061194` (5 B): `call 0x6006143d,[],4` -> `call 0x6006140d,[],8` (sole caller of the 8 B wrapper 0x6006143d)
  - `0x600613fa` (19 B): dead single-caller helper replaced by the 17 B in-place Section 0 gate
    (`btst 1,(0xa272e471); beq 1f; jmp usbchg_tick; 1: ret [],4`)
  - `0x60061426` (31 B, spanning `0x60061426..0x60061445`): stock tick body with cmd `{1,0}` inlined, then
    branching to the Section 0 gate at `0x600613fa`.

Strictly read-only on the charger chip: calls `0x60060b88` only with `d0=2, a0=19` when `0xa2715d1e == 1`.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020

# Verified Section 0 sites (re-checked with fw.py dis / read)
SITE_CALL_WRAP = 0x60061194
STOCK_CALL_WRAP = "cda9020004"                                      # call 0x6006143d,[],4 (5 B)

SITE_GATE = 0x600613FA
STOCK_GATE = "8001f8920400f892053c50cd1fffa00cdf0008"               # 0x600613fa..0x6006140d (19 B)

SITE_TICK = 0x60061426
STOCK_TICK = "fca81e5d71a2a001c90ccdcaff0008cdc8f3c00cdf0004cdd0ff0008df0004"  # 0x60061426..0x60061445 (31 B)

# Verified stock addresses (re-checked with fw.py dis)
USBCHG_STP = 0xA2682CE8       # 4 B pad in main .bss alignment slack below 0xa2682d00 (after feature_trace 0xa2682ce0..e5; 0 at every boot)
FIXED_RAM_RANGES = [(USBCHG_STP, USBCHG_STP + 4)]
SYMS = {
    "E140_USBCHG_STP": USBCHG_STP,
    "E140_GET_TIM": 0x600317F0,
    "E140_KEY_STATE": 0x60116927,
    "E140_ADC_READ": 0x6005F444,
    "E140_ADC_SUSP": 0xA2715FA3,
    "E140_ADC_QCNT": 0xA2715FA2,
    "E140_CHG_I2C": 0x60060B88,
    "E140_MEDIA_STATUS": 0x61FA9020,
    "E140_DEVLINK_PTR": 0x61FA90A8,
    "E140_BAT_LVL": 0xA2715CC2,
    "E140_TEMP_VAL": 0xA2715D06,
    "E140_PERM_VAL": 0xA2715D00,
    "E140_CHG_STATE": 0xA2715D02,
    "E140_SRC_TYPE": 0xA2715D04,
    "E140_SM_STATE": 0xA2715CFC,
    "E140_SM_SUB": 0xA2715CFE,
    "E140_EN_VAL": 0xA2715D1E,
}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = helpers.get("selected_modules", ())
    alloc = helpers.get("reloc1")
    layout = helpers.get("layout", "v2")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_usb_charge_log: requires layout v2 with feature_sec1_ext")

    import section_gate as sg

    def stock_at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - BASE:addr - BASE + n])

    for name, addr, want in (
        ("0x60061194", SITE_CALL_WRAP, STOCK_CALL_WRAP),
        ("0x600613fa", SITE_GATE, STOCK_GATE),
        ("0x60061426", SITE_TICK, STOCK_TICK),
    ):
        got = stock_at(addr, len(want) // 2).hex()
        if got != want:
            raise RuntimeError(f"feature_usb_charge_log: stock bytes at {name} mismatch ({got} != {want})")

    svc = cfg["services"]
    with_co = "feature_usb_charge_on" in selected
    syms = {
        **SYMS,
        "ENABLE_CHARGE_ON": int(with_co),
        "ENABLE_DEBUG_LOG": int("feature_debug_log" in selected),
        "E140_DL_TICK": helpers.get("symbols", {}).get("dl_tick", "0"),
        "E140_HEAT_STATE": 0xA2716006,
        "E140_SUBAPP_MGR": 0x6233A3A0,
        "E140_PCAPP_MGR": 0x6233A3A8,
        "E140_MALLOC": svc["malloc"],
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_FWRITE": svc["fwrite"],
        "E140_FTELL": svc["ftell"],
        "E140_FSEEK": svc["fseek"],
    }

    asm = helpers["assemble_asm"]
    src = (HERE / "usbchg.s").read_text()
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_usb_charge_log", size, align=16)
    blob, out = asm(src, at, syms, audit=False)
    if len(blob) != size:
        raise RuntimeError(f"feature_usb_charge_log: size changed on placement ({len(blob)} != {size})")
    if stock_at(at, size) != b"\xff" * size:
        raise RuntimeError(f"feature_usb_charge_log: target range {at:#x}..{at + size:#x} is not erased flash")

    code = blob[:out["uc_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_usb_charge_log")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{at:08x}",
            "expect": "ff" * size,
            "new": blob.hex(),
            "why": f"feature_usb_charge_log: read-only USB charger logger in Sec 1 ext ({size} B, "
                   f"usbchg_tick=0x{out['usbchg_tick']:08x})",
        },
    ]
    allow: list[tuple[int, int]] = []
    if not with_co:
        # 1. Replace call 0x6006143d,[],4 -> call 0x6006140d,[],8 at 0x60061194 (5 B, d16)
        call_src = f".am33_2\n.text\n.global _start\n_start:\n call . + {0x6006140D - SITE_CALL_WRAP},[],8\n"
        call_blob, _ = asm(call_src, SITE_CALL_WRAP, {}, audit=True)
        if len(call_blob) != 5:
            raise RuntimeError(f"feature_usb_charge_log: expected 5 B call at 0x60061194, got {len(call_blob)}")

        # 2. In-place Section 0 READY-bit-8 gate at 0x600613fa (17 B + 2 nop = 19 B; 0x60061426 adds -4 to sp -> ret [],8)
        gate_word = sg.gate_word(layout)
        gate_src = (
            ".am33_2\n.text\n.global _start\n_start:\n"
            f" btst 1,({gate_word:#x})\n"
            " beq 1f\n"
            " jmp E140_USBCHG_TICK\n"
            "1: ret [],8\n"
            " nop\n"
            " nop\n"
        )
        gate_blob, _ = asm(gate_src, SITE_GATE, {"E140_USBCHG_TICK": out["usbchg_tick"]}, audit=True)
        if len(gate_blob) != 19 or gate_blob[:7] != sg.gate_prefix(layout):
            raise RuntimeError(f"feature_usb_charge_log: bad sec0 gate ({len(gate_blob)} B, {gate_blob[:7].hex()})")

        # 3. Stock 0x60061426 tick body with cmd {1,0} inlined at (4,sp) (never (0,sp): MN10300 call writes retPC at (0,sp)),
        #    ending in branch to sec0 gate at 0x600613fa (29 B + 2 nop = 31 B)
        tick_src = (
            ".am33_2\n.text\n.global _start\n_start:\n"
            " add -4,sp\n"
            " movbu (0xa2715d1e),d0\n"
            " cmp 1,d0\n"
            f" bne _start + ({SITE_GATE - SITE_TICK})\n"
            " mov sp,a0\n"
            " inc4 a0\n"
            " movhu d0,(a0)\n"
            f" call _start + ({0x60061324 - SITE_TICK}),[d2,a2],12\n"
            f" call _start + ({0x600607FD - SITE_TICK}),[d2,d3],12\n"
            f" bra _start + ({SITE_GATE - SITE_TICK})\n"
            " nop\n"
            " nop\n"
        )
        tick_blob, _ = asm(tick_src, SITE_TICK, {}, audit=True)
        if len(tick_blob) != 31:
            raise RuntimeError(f"feature_usb_charge_log: expected 31 B tick body at 0x60061426, got {len(tick_blob)}")

        edits.extend([
            {
                "kind": "0x100",
                "addr": f"0x{SITE_CALL_WRAP:08x}",
                "expect": STOCK_CALL_WRAP,
                "new": call_blob.hex(),
                "why": "feature_usb_charge_log: bypass 8 B wrapper 0x6006143d -> call 0x6006140d,[],8",
            },
            {
                "kind": "0x100",
                "addr": f"0x{SITE_GATE:08x}",
                "expect": STOCK_GATE,
                "new": gate_blob.hex(),
                "why": f"feature_usb_charge_log: Sec 0 READY-bit-8 gate @ 0x600613fa -> usbchg_tick 0x{out['usbchg_tick']:08x}",
            },
            {
                "kind": "0x100",
                "addr": f"0x{SITE_TICK:08x}",
                "expect": STOCK_TICK,
                "new": tick_blob.hex(),
                "why": "feature_usb_charge_log: inline cmd {1,0} in 0x60061426 and tail-branch to Sec 0 gate 0x600613fa",
            },
        ])
        allow = [
            (SITE_CALL_WRAP, SITE_CALL_WRAP + 5),
            (SITE_GATE, SITE_GATE + 19),
            (SITE_TICK, SITE_TICK + 31),
        ]
    return {
        "name": "feature_usb_charge_log",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {k: hex(v) for k, v in out.items()},
    }
