"""feature_look_iso (--look-iso): ISO per look (port/docs/v0.5.4_look_iso.md section 5), emulator-only.

One blob in the Section 1 extension (`reloc1`). Three `call prop_getter` sites of the ISO key get iso_get as target, and
the setter's `call 0x602c91fb` goes through li_set. With feature_look_wb in the same build, look WB owns the setter site
and its lw_set jumps to li_set, so this module is built first and publishes li_set. No camera setting is written.
State: byte P+254 of sd_loader's block, shared with look WB (bit 7 = ISO by hand).
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

ISO_SITES = (0x60435AC1, 0x602B6F65, 0x603F9B56)   # exposure code, capture parameters +24000, capture / memory set-up
ISO_SV_LIST = 0x604CD43C
STOCK_SV_LIST = struct.pack("<24h", 0, 1280, 1536, 1621, 1706, 1792, 1877, 1962, 2048, 2133, 2218, 2304,
                            2389, 2474, 2560, 2645, 2730, 2816, 2901, 2986, 3072, 3157, 3242, 3328)


def shared_text(wb_src: str) -> str:
    """li_set / li_note / li_state / li_pget: look_wb.s from lw_set up to its display side, with the ISO differences."""
    text = wb_src[wb_src.index("\nlw_set:\n") + 1:wb_src.index("/* ---- display side ---- */")]   # not the GUI part
    for old, new in (("or    0x40,d0", "or    0x80,d0"), ("btst  0x40,d2", "btst  0x80,d2"),
                     ("movbu (11,a0),d0", "movbu (15,a0),d0"), ("cmp   10,d0", "cmp   24,d0")):
        if text.count(old) != 1:
            raise RuntimeError(f"feature_look_iso: {old!r} is {text.count(old)} times in look_wb.s, expected once")
        text = text.replace(old, new)
    return text.replace("lw_", "li_").replace("WB changed by hand", "ISO changed by hand")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_look_iso: needs feature_sec1_ext and layout v2")
    if not {"feature_sd_loader", "feature_caduceus"} <= selected:
        raise RuntimeError("feature_look_iso: needs feature_sd_loader and feature_caduceus (looks)")
    film_entry = helpers.get("film_entry") or "art-mode"
    base = int(cfg["stock"]["main_base"], 16)
    wb = helpers["load_module"]("feature_look_wb")   # stock checks, art_slot_tbl and the look resolver
    chained = "feature_look_wb" in selected

    for at in ISO_SITES:
        wb.check_call(main_dec, base, at, wb.PROP_GETTER, b"\xc0\x0c")
    wb.check_call(main_dec, base, wb.SET_SITE, wb.SID_CHECK, b"\x00\x04")
    if main_dec[ISO_SV_LIST - base:ISO_SV_LIST - base + len(STOCK_SV_LIST)] != STOCK_SV_LIST:
        raise RuntimeError(f"feature_look_iso: the ISO list at {ISO_SV_LIST:#x} is not the stock list")

    svc, ram, ui = cfg["services"], cfg["ram_slots"], cfg["ui"]
    if int(str(svc["prop_getter"]), 16) != wb.PROP_GETTER:
        raise RuntimeError("feature_look_iso: prop_getter differs from e140.json")
    syms = {
        "E140_PROP_GETTER": wb.PROP_GETTER,
        "E140_SID_CHECK": wb.SID_CHECK,
        "E140_SID_GET": wb.SID_GET,
        "E140_ISO_SV_LIST": ISO_SV_LIST,
        "E140_PROP_PICMODE_KEY": ui["prop_picmode_key"],
        "E140_PROP_ART_VAR_KEY": ui["prop_art_var_key"],
        "E140_PROP_HUE_KEY": ui["prop_cc_hue_key"],
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_P_POOL1_LO": ram["p_pool1_lo"],
        "E140_P_POOL1_HI": ram["p_pool1_hi"],
        "E140_P_MAGIC": ram["p_magic"],
        "ENABLE_ART": int(film_entry in ("art-mode", "both")),
        "ENABLE_CC": int(film_entry in ("color-wheel", "both")),
    }
    src = (HERE / "look_iso.s").read_text()
    src = src.replace("/* @SHARED@ */\n", shared_text((Path(wb.__file__).parent / "look_wb.s").read_text()))
    src += wb.art_slot_tbl()
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_look_iso", size, align=4)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["li_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_look_iso")
    if len(blob) != size or main_dec[at - base:at - base + size] != b"\xff" * size:
        raise RuntimeError("feature_look_iso: Section 1 extension range is not free")

    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
              "why": f"feature_look_iso: ISO per look, read thunk and setter note in the Section 1 extension ({size} B)"}]
    allow = []
    hooks = [(a, sym["iso_get"], b"\xc0\x0c", wb.PROP_GETTER, "ISO read") for a in ISO_SITES]
    if not chained:
        hooks.append((wb.SET_SITE, sym["li_set"], b"\x00\x04", wb.SID_CHECK, "setter: note a change"))
    for site, target, tail, stock, what in hooks:
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": wb.call_bytes(site, stock, tail).hex(),
                      "new": wb.call_bytes(site, target, tail).hex(), "why": f"feature_look_iso: {what} -> 0x{target:08x}"})
        allow.append((site, site + 7))
    return {"name": "feature_look_iso", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("iso_get", "li_set", "li_state")}}
