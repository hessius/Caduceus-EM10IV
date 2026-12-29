"""On-camera event & CA-state tracer (`EM10MOD/TRACE.TXT`, --trace; Phase 2 of camera_test_automation.md).

Opt-in, OFF by default. Code and read-only strings sit in the Section 1 extension (`reloc1`, read-only at runtime).
All mutable state lives in the heap (8,192 B TR block via malloc) plus 6 bytes in main .bss alignment padding
(0xa2682ce0..0xa2682ce5: 4 B TR_PTR, 1 B TR_STATE, 1 B TR_REQ; zeroed at every boot by stock hw_fill_zero).

Hooks:
  - Raw key events: chained from sd_loader's sd_hook_out (0x602d70a6, behind its section gate).
  - ca_dispatch: chained from feature_btn_fn's E140_CA_DISPATCH tail jump, or directly via vtable slot 0x60f57978
    when feature_btn_fn is not selected.
  - Card write (tr_flush): chained from sd_loader's do_debug / feature_selftest's st_run (HLS task context, never
    from a hook). Opt-in: writes nothing unless C:\\EM10MOD\\TRACE.TXT already exists on the card.
"""
from __future__ import annotations

import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020
SLOT = 0x60F57978                 # vtable slot -> ca_dispatch
CA_DISPATCH = 0x60CF1535          # stock ca_dispatch
SUBAPP_MGR = 0x6233A3A0           # u32 -> main SubApp manager; +76 -> active SubApp, u16 state at +172
GET_TIM = 0x600317F0              # OS time, u64 ms
TIMER_US = 0x9890014C             # stock E140 free-running microsecond down-counter (0x60022321)

# 6 bytes in main .bss alignment padding right after feature_screenshot STP (0xa2682cdc) and below 0xa2682d00.
TR_PTR = 0xA2682CE0               # u32: heap TR pointer (0 = not armed)
TR_STATE = 0xA2682CE4             # u8: 0 unprobed, 1 armed, 2 TRACE.TXT absent
TR_REQ = 0xA2682CE5               # u8: 1 flush requested on next sd_gate
FIXED_RAM_RANGES = [(TR_PTR, TR_REQ + 1)]


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_trace: needs feature_sec1_ext and layout v2")
    if "feature_sd_loader" not in selected:
        raise RuntimeError("feature_trace: needs feature_sd_loader (appevent_any hook + sd_gate HLS context)")

    tag = helpers.get("release_tag") or "dev"
    if not re.fullmatch(r"[A-Za-z0-9._+-]{1,48}", tag):
        raise RuntimeError(f"feature_trace: unusable build tag {tag!r}")

    src = (HERE / "tr.s").read_text().replace("@BUILD@", tag)
    svc = cfg["services"]
    resume = int(cfg["hooks"]["appevent_any"]["resume"], 16)
    syms = {
        "E140_TR_PTR": TR_PTR,
        "E140_TR_STATE": TR_STATE,
        "E140_TR_REQ": TR_REQ,
        "E140_TIMER_US": TIMER_US,
        "E140_SUBAPP_MGR": SUBAPP_MGR,
        "E140_GET_TIM": GET_TIM,
        "E140_CA_DISPATCH_STOCK": CA_DISPATCH,
        "E140_APPEVENT_RESUME": resume,
        "E140_MALLOC": svc["malloc"],
        "E140_FREE": svc["free"],
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_FREAD": svc["fread"],
        "E140_FWRITE": svc["fwrite"],
        # Placeholder; finalize() relinks to cl_first or sd_loader's debug_log
        "E140_TR_NEXT": 0x61228C00 if "feature_crash_log" in selected else 0x605B1900,
    }
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_trace", size, align=32)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["tr_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_trace")
    if len(blob) != size or main_dec[at - BASE:at - BASE + size] != b"\xff" * size:
        raise RuntimeError("feature_trace: Section 1 extension range is not free")

    edits = [{
        "kind": "0x100",
        "addr": f"0x{at:08x}",
        "expect": "ff" * size,
        "new": blob.hex(),
        "why": f"feature_trace: event & CA-state ring buffer + TRACE.TXT writer in Section 1 extension ({size} B)",
    }]
    allow = []
    # When feature_btn_fn is absent, feature_trace hooks the ca_dispatch vtable slot directly.
    if "feature_btn_fn" not in selected:
        stock_slot = main_dec[SLOT - BASE:SLOT - BASE + 4]
        if stock_slot != struct.pack("<I", CA_DISPATCH):
            raise RuntimeError(f"feature_trace: ca_dispatch vtable slot {SLOT:#x} is not stock")
        edits.append({
            "kind": "0x100",
            "addr": f"0x{SLOT:08x}",
            "expect": stock_slot.hex(),
            "new": struct.pack("<I", sym["tr_ca"]).hex(),
            "why": "feature_trace: ca_dispatch vtable slot -> tr_ca",
        })
        allow.append((SLOT, SLOT + 4))

    def finalize(all_edits: list[dict], _main: bytes) -> list[dict]:
        if "feature_play" in selected:
            nxt = int(helpers["symbols"]["pl_start_stub"], 16)
        else:
            nxt = 0x61228C00 if "feature_crash_log" in selected else helpers["symbols"]["debug_log"]
        linked = asm(src, at, dict(syms, E140_TR_NEXT=nxt), audit=False)[0]
        if len(linked) != size:
            raise RuntimeError("feature_trace: size changed on relink")
        mine = [e for e in all_edits if e["kind"] == "0x100" and int(e["addr"], 16) == at]
        if len(mine) != 1:
            raise RuntimeError("feature_trace: own edit not found")
        mine[0]["new"] = linked.hex()
        return all_edits

    return {
        "name": "feature_trace",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {
            "tr_raw": hex(sym["tr_raw"]),
            "tr_ca": hex(sym["tr_ca"]),
            "tr_flush_stub": hex(sym["tr_flush_stub"]),
            "tr_flush": hex(sym["tr_flush"]),
        },
        "metadata": {
            "trace": {
                "ptr": hex(TR_PTR),
                "state": hex(TR_STATE),
                "req": hex(TR_REQ),
                "tr_raw": hex(sym["tr_raw"]),
                "tr_ca": hex(sym["tr_ca"]),
                "tr_flush": hex(sym["tr_flush"]),
            }
        },
        "finalize": finalize,
    }
