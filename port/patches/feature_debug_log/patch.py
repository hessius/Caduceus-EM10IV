"""Opt-in debug log on the card (issue #197, docs/v0.5.4_debug_log.md), --debug-log, OFF by default.

Code and strings in the Section 1 extension (`reloc1`); all state in the heap, its pointer at sd_loader's P+32.
No new stock hook site: other modules of ours call the dl_* wrappers under `.if ENABLE_DEBUG_LOG`.
Built before the modules that link to dl_*; their addresses are relinked in finalize().
"""
from __future__ import annotations

import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020
TIMER_US = 0x9890014C             # stock E140 free-running microsecond down-counter (0x60022321)
WL_GF, ALLOC_GF = 0x60363F99, 0x60363FAB   # as feature_grain/patch.py

# call targets in other modules: (symbol in dl.s, symbol of the module, placeholder in the same far region)
LINKS = [
    ("E140_LOOKS_LOAD", "looks_load", 0x605B1A00),
    ("E140_UC_DEV_STATE", "uc_dev_state", None),   # Sec 1 extension, after this module
    ("E140_LC_LOAD", "lc_load", 0x605B1A00),
    ("E140_LC_TABLES", "lc_tables", 0x605B1A00),
    ("E140_HL_RUN", "hl_run", 0x605B1A00),
    ("E140_SP_TICK", "sp_tick", None),             # feature_settings_probe, after this module
]
EXPORTS = ("dl_emit", "dl_arm", "dl_looks", "dl_tick", "dl_curves", "dl_tables", "dl_grain", "dl_free",
           "dl_galloc", "dl_halo")   # the wrappers exist only when their feature is in the build


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or not {"feature_sec1_ext", "feature_sec1_ext2"} <= selected:
        raise RuntimeError("feature_debug_log: needs feature_sec1_ext, feature_sec1_ext2 and layout v2")
    if not {"feature_sd_loader", "feature_usb_charge_log"} <= selected:
        raise RuntimeError("feature_debug_log: needs feature_sd_loader and feature_usb_charge_log")

    tag = helpers.get("release_tag") or "dev"
    if not re.fullmatch(r"[A-Za-z0-9._+-]{1,48}", tag):
        raise RuntimeError(f"feature_debug_log: unusable build tag {tag!r}")
    src = (HERE / "dl.s").read_text().replace("@BUILD@", tag)
    svc = cfg["services"]
    ram = cfg["ram_slots"]
    syms = {
        "E140_TIMER_US": TIMER_US,
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_MALLOC": svc["malloc"],
        "E140_FOPEN": svc["fopen"],
        "E140_FREE": svc["free"],
        "E140_FCLOSE": svc["fclose"],
        "E140_FREAD": svc["fread"],
        "E140_FWRITE": svc["fwrite"],
        "E140_GET_TIM": 0x600317F0,
        "E140_KEY_STATE": 0x60116927,
        "E140_SUBAPP_MGR": 0x6233A3A0,
        "E140_EN_VAL": 0xA2715D1E,
        "E140_USBCHG_STP": 0xA2682CE8,
        "ENABLE_CHARGE_ON": int("feature_usb_charge_on" in selected),
        "ENABLE_DL_CURVES": int("feature_look_curves" in selected),
        "ENABLE_DL_GRAIN": int("feature_grain" in selected),
        "ENABLE_SETTINGS_PROBE": int("feature_settings_probe" in selected),
        "ENABLE_DL_HALO": int("feature_halation_cpu" in selected),
        "E140_WL_GF": WL_GF,
        "E140_ALLOC_GF": ALLOC_GF,
        "E140_FREE_CALL": cfg["hooks"]["grain_free_hook"]["resume_free"],
        **{name: ph or alloc.start + 0x1000 for name, _sym, ph in LINKS},
    }
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_debug_log", size, align=16)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["dl_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_debug_log")
    if len(blob) != size or main_dec[at - BASE:at - BASE + size] != b"\xff" * size:
        raise RuntimeError("feature_debug_log: Section 1 extension range is not free")

    edit = {
        "kind": "0x100",
        "addr": f"0x{at:08x}",
        "expect": "ff" * size,
        "new": blob.hex(),
        "why": f"feature_debug_log: opt-in EM10MOD/CADLOG.TXT log in Section 1 extension ({size} B)",
    }

    def finalize(all_edits: list[dict], _main: bytes) -> list[dict]:
        real = {name: helpers["symbols"].get(s, syms[name]) for name, s, _ph in LINKS}
        linked = asm(src, at, dict(syms, **real), audit=False)[0]
        if len(linked) != size:
            raise RuntimeError("feature_debug_log: size changed on relink")
        mine = [e for e in all_edits if e["kind"] == "0x100" and int(e["addr"], 16) == at]
        if len(mine) != 1:
            raise RuntimeError("feature_debug_log: own edit not found")
        mine[0]["new"] = linked.hex()
        return all_edits

    return {
        "name": "feature_debug_log",
        "edits": [edit],
        "allowlisted_sites": [],
        "symbols": {k: hex(sym[k]) for k in EXPORTS if k in sym},
        "metadata": {"debug_log": {k: hex(sym[k]) for k in EXPORTS if k in sym}},
        "finalize": finalize,
    }
