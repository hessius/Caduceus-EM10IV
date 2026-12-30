"""Opt-in camera probe for looks in camera memory (issue #198), --settings-probe, OFF by default.

Test builds only: writes a marked block to the unused end of the camera's settings image and reports in
EM10MOD/CADLOG.TXT (SETMEM, SETROOM). Needs feature_debug_log, whose dl_tick calls sp_tick.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020
M_IMG = 0x624EA400        # settings store M's live image, 256 KiB (store set-up 0x6005dc69)
M_IMG_SITE = (0x6005DC69, bytes.fromhex("fcdd00a44e62"))   # mov 0x624ea400,a1


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_debug_log" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_settings_probe: needs feature_debug_log and layout v2")
    site, want = M_IMG_SITE
    if main_dec[site - BASE:site - BASE + len(want)] != want:
        raise RuntimeError("feature_settings_probe: settings store set-up differs")
    src = (HERE / "sp.s").read_text()
    syms = {"E140_M_IMG": M_IMG, "E140_DL_EMIT": int(helpers["symbols"]["dl_emit"], 16)}
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_settings_probe", size, align=16)
    blob, sym = asm(src, at, syms, audit=False)
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](blob, at, "feature_settings_probe")
    if len(blob) != size or main_dec[at - BASE:at - BASE + size] != b"\xff" * size:
        raise RuntimeError("feature_settings_probe: Section 1 extension range is not free")
    return {
        "name": "feature_settings_probe",
        "edits": [{
            "kind": "0x100",
            "addr": f"0x{at:08x}",
            "expect": "ff" * size,
            "new": blob.hex(),
            "why": f"feature_settings_probe: settings memory camera probe in Section 1 extension ({size} B)",
        }],
        "allowlisted_sites": [],
        "symbols": {"sp_tick": hex(sym["sp_tick"])},
        "metadata": {"settings_probe": {"sp_tick": hex(sym["sp_tick"]), "size": size}},
    }
