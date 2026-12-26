"""Part A: keep live view with a wall adapter plugged in (--usb-live; port/docs/usb_charging_phase2.md).

Code and read-only strings sit in the Section 1 extension (`reloc1`, needs `feature_sec1_ext`,
`feature_sd_loader`, and layout v2). Opt-in build flag `--usb-live`, OFF by default, and further
gated at run time by `C:\\EM10MOD\\USBLIVE.ON` (read once at start-up).

All four hook sites sit in Section 5 or Section 6 and jump backward to Section 1 extension
(load order 1,2,3,4,5,6,7,8,9 -> zero forward section crossings, AGENTS.md Rule 5):
  - `0x6076f100` (11 B, Sec 5, OlyHfwDevPower connect & boot 0x02000400 -> ul_hfw_conn)
  - `0x6076f11a` (9 B,  Sec 5, OlyHfwDevPower disconnect -> ul_hfw_disc)
  - `0x60cd55a4` (5 B,  Sec 6, startServiceBootSubAppStateBoot -> ul_boot_hook)
  - `0x60cc9e20` (6 B,  Sec 6, isUsbConnected -> ul_is_usb)

Strictly Part A only: never writes a charger register, never touches 0xa2715d00, never fakes
"no cable" at 0x60116927.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020

# Verified Section 5 & Section 6 stock hook sites (re-checked with fw.py read/dis)
SITE_HFW_CONN = 0x6076F100
STOCK_HFW_CONN = "dd46f50a0000048007ca1a"                           # 11 B: call 0x6081e646,[],4; mov 7,d0; bra 0x6076f123

SITE_HFW_DISC = 0x6076F11A
STOCK_HFW_DISC = "dd2cf50a0000048008"                               # 9 B:  call 0x6081e646,[],4; mov 8,d0

SITE_BOOT_WORK = 0x60CD55A4
STOCK_BOOT_WORK = "cd5c030000"                                      # 5 B:  call 0x60cd5900,[],0

SITE_IS_USB = 0x60CC9E20
STOCK_IS_USB = "820caa01c915"                                       # 6 B:  mov d0,d2; clr d3; cmp 1,d2; bne 0x60cc9e39

# 4 B in main .bss alignment slack right after feature_usb_charge_log's USBCHG_STP (0xa2682ce8..eb),
# below lens context buffer 0xa2682d00; cleared to 0 at every boot by stock hw_fill_zero.
UL_OPTIN = 0xA2682CEC       # u8: 0 = unprobed, 1 = USBLIVE.ON present, 2 = absent
UL_SUPP = 0xA2682CED        # u8: 0 = normal, 1 = suppressed current wall-adapter session
UL_BUSY = 0xA2682CEE        # u8: 0 = idle, 1 = fresh source check in progress
UL_LAST_SRC = 0xA2682CEF    # u8: diagnostic last source type from 0x60060aa5 (0..4)
FIXED_RAM_RANGES = [(UL_OPTIN, UL_LAST_SRC + 1)]

SYMS = {
    "E140_UL_OPTIN": UL_OPTIN,
    "E140_UL_SUPP": UL_SUPP,
    "E140_UL_BUSY": UL_BUSY,
    "E140_UL_LAST_SRC": UL_LAST_SRC,
    "E140_MEDIA_STATUS": 0x61FA9020,
    "E140_KEY_STATE": 0x60116927,
    "E140_USB_SRC_CHECK": 0x60060AA5,
    "E140_USB_IP_FN": 0x60023607,
    "E140_USB_IP_STATE": 0x6233921C,
    "E140_PHY_CACHE_FLG": 0x623392A8,
    "E140_BUS_LOCK": 0x6006A932,
    "E140_BUS_UNLOCK": 0x6006A97B,
    "E140_DLY_TSK": 0x60051A35,
    "E140_SUBAPP_MGR": 0x6233A3A0,
    "E140_GET_SYSEVT": 0x6081E646,
    "E140_HFW_POST": 0x6076F123,
    "E140_HFW_RET1": 0x6076F12B,
    "E140_GET_BOOT_WORK": 0x60CD5900,
    "E140_BOOT_WORK_RAM": 0x6233A26C,
    "E140_BOOT_RESUME": 0x60CD55A9,
    "E140_ISUSB_CONT1": 0x60CC9E26,
    "E140_ISUSB_CONT0": 0x60CC9E39,
    "E140_ISUSB_RET0": 0x60CC9E6F,
}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_usb_live: requires layout v2 with feature_sec1_ext")
    if "feature_sd_loader" not in selected:
        raise RuntimeError("feature_usb_live: requires feature_sd_loader (safe file context sd_gate)")

    def stock_at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - BASE:addr - BASE + n])

    for name, addr, want in (
        ("0x6076f100", SITE_HFW_CONN, STOCK_HFW_CONN),
        ("0x6076f11a", SITE_HFW_DISC, STOCK_HFW_DISC),
        ("0x60cd55a4", SITE_BOOT_WORK, STOCK_BOOT_WORK),
        ("0x60cc9e20", SITE_IS_USB, STOCK_IS_USB),
    ):
        got = stock_at(addr, len(want) // 2).hex()
        if got != want:
            raise RuntimeError(f"feature_usb_live: stock bytes at {name} mismatch ({got} != {want})")

    svc = cfg["services"]
    # Placeholder for E140_UL_NEXT; finalize() relinks to st_run / tr_flush_stub / cl_first / debug_log.
    syms = {
        **SYMS,
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_UL_NEXT": 0x61228C00 if "feature_crash_log" in selected else 0x605B1900,
    }

    asm = helpers["assemble_asm"]
    src = (HERE / "usblive.s").read_text()
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_usb_live", size, align=16)
    blob, out = asm(src, at, syms, audit=False)
    if len(blob) != size:
        raise RuntimeError(f"feature_usb_live: size changed on placement ({len(blob)} != {size})")
    if stock_at(at, size) != b"\xff" * size:
        raise RuntimeError(f"feature_usb_live: target range {at:#x}..{at + size:#x} is not erased flash")

    code = blob[:out["ul_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_usb_live")

    def jmp_patch(site: int, target: int, width: int) -> bytes:
        nops = "\n nop" * (width - 5)
        b, _ = asm(f".am33_2\n.text\n.global _start\n_start:\n jmp tgt{nops}\n", site, {"tgt": target}, audit=True)
        if len(b) != width:
            raise RuntimeError(f"feature_usb_live: expected {width} B jmp at {site:#x}, got {len(b)}")
        return b

    p_conn = jmp_patch(SITE_HFW_CONN, out["ul_hfw_conn"], 11)
    p_disc = jmp_patch(SITE_HFW_DISC, out["ul_hfw_disc"], 9)
    p_boot = jmp_patch(SITE_BOOT_WORK, out["ul_boot_hook"], 5)
    p_isusb = jmp_patch(SITE_IS_USB, out["ul_is_usb"], 6)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{at:08x}",
            "expect": "ff" * size,
            "new": blob.hex(),
            "why": f"feature_usb_live: Part A wall-adapter USB menu skip in Sec 1 ext ({size} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_HFW_CONN:08x}",
            "expect": STOCK_HFW_CONN,
            "new": p_conn.hex(),
            "why": f"feature_usb_live: Sec 5 OlyHfwDevPower connect/boot @ 0x6076f100 -> ul_hfw_conn 0x{out['ul_hfw_conn']:08x}",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_HFW_DISC:08x}",
            "expect": STOCK_HFW_DISC,
            "new": p_disc.hex(),
            "why": f"feature_usb_live: Sec 5 OlyHfwDevPower disconnect @ 0x6076f11a -> ul_hfw_disc 0x{out['ul_hfw_disc']:08x}",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_BOOT_WORK:08x}",
            "expect": STOCK_BOOT_WORK,
            "new": p_boot.hex(),
            "why": f"feature_usb_live: Sec 6 startServiceBootSubAppStateBoot @ 0x60cd55a4 -> ul_boot_hook 0x{out['ul_boot_hook']:08x}",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE_IS_USB:08x}",
            "expect": STOCK_IS_USB,
            "new": p_isusb.hex(),
            "why": f"feature_usb_live: Sec 6 isUsbConnected @ 0x60cc9e20 -> ul_is_usb 0x{out['ul_is_usb']:08x}",
        },
    ]
    allow = [
        (SITE_HFW_CONN, SITE_HFW_CONN + 11),
        (SITE_HFW_DISC, SITE_HFW_DISC + 9),
        (SITE_BOOT_WORK, SITE_BOOT_WORK + 5),
        (SITE_IS_USB, SITE_IS_USB + 6),
    ]

    def finalize(all_edits: list[dict], _main: bytes) -> list[dict]:
        if "feature_selftest" in selected:
            nxt = int(helpers["symbols"]["st_run"], 16)
        elif "feature_trace" in selected:
            nxt = int(helpers["symbols"]["tr_flush_stub"], 16)
        elif "feature_crash_log" in selected:
            nxt = 0x61228C00
        else:
            nxt = helpers["symbols"]["debug_log"]
        linked = asm(src, at, dict(syms, E140_UL_NEXT=nxt), audit=False)[0]
        if len(linked) != size:
            raise RuntimeError("feature_usb_live: size changed on relink")
        mine = [e for e in all_edits if e["kind"] == "0x100" and int(e["addr"], 16) == at]
        if len(mine) != 1:
            raise RuntimeError("feature_usb_live: own edit not found")
        mine[0]["new"] = linked.hex()
        return all_edits

    return {
        "name": "feature_usb_live",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {k: hex(v) for k, v in out.items()},
        "finalize": finalize,
    }
