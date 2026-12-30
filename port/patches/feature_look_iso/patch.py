"""feature_look_iso (--look-iso): ISO per look (port/docs/v0.5.4_look_iso.md section 5), emulator-only.

One blob in the Section 1 extension (`reloc1`). Three `call prop_getter` sites of the ISO key get iso_get as target, and
the setter's `call 0x602c91fb` goes through li_set. With feature_look_wb in the same build, look WB owns the setter site
and its lw_set jumps to li_set, so this module is built first and publishes li_set.
In Section 6, `call setting_manager` sites show the look's ISO in the GUI (docs/v0.5.4_look_iso_display.md). Sites that look
WB also has are left to it when both are built; its display object then calls li_mgr, published here, as its manager.
A setting is written only when the user turns or picks ISO under a look.
State: byte P+254 of sd_loader's block, shared with look WB (bit 7 = ISO by hand).
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

ART_DIAL_ROWS = 0x61137EDC          # stock ART dial list: 31 rows {filter code, -, variation sid, value}
ISO_SITES = (0x60435AC1, 0x602B6F65, 0x603F9B56)   # exposure code, capture parameters +24000, capture / memory set-up
ISO_SV_LIST = 0x604CD43C
# display side: Section 6, call [],4 to the GUI's setting manager. All read sid 6, or any sid where noted
MGR_SITES = (
    0x60E22CC0, 0x60E2F6FA, 0x60E31AFC, 0x60E32A19, 0x60D9C492,                # live view, viewfinder
    0x60E315E8, 0x60E317D1, 0x60E31845, 0x60E319FA, 0x60DCBD9C, 0x60DCC39A,    # exposure numbers (M: is ISO Auto?)
    0x60DF8615, 0x60DF8A22, 0x60DF9DAF, 0x60DF5FAE, 0x60DFED5B, 0x60E0E358, 0x60E0F038,   # panels
    0x60DDD049, 0x60E02EF9, 0x60ECF28F,                                        # popup, pickers (any sid)
    0x60DDF432, 0x60E19213, 0x60E19232, 0x60E19559, 0x60E19578,                # value before / after a key (any sid)
    0x60DEABBE, 0x60DEAC11,                                                    # value before / after a dial step on the panel
    0x60DDF5B1, 0x60DEABFF)                                                    # the writes: picker (any sid), panel dial
ISAUTO_SITES, SID_GET_KEY = (0x60777BAA, 0x607789F7), 0x602BF870   # Section 5, call [],4: meter or compensation in M
CASTEP_SITES, CA_MANAGER = (0x60CCC178, 0x60CCC1BA), 0x60CF8BD9     # Section 6, call [a2],12: one step up / down by sid
GUI_ISO_LIST = 0x61151F68                          # 24 x (u32 setting value, u32 tile), Section 6
ISO_NUMBERS = (0, 2, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000,
               10000, 12800, 16000, 20000, 25600)  # as li_nums in look_iso.s, with Auto first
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

    for at in MGR_SITES:
        wb.check_call(main_dec, base, at, wb.SETTINGS_MGR, b"\x00\x04")
    for at in CASTEP_SITES:
        wb.check_call(main_dec, base, at, CA_MANAGER, b"\x20\x0c")
    for at in ISAUTO_SITES:
        wb.check_call(main_dec, base, at, SID_GET_KEY, b"\x00\x04")
    if struct.unpack_from("<48I", main_dec, GUI_ISO_LIST - base)[::2] != ISO_NUMBERS:
        raise RuntimeError(f"feature_look_iso: the GUI's ISO list at {GUI_ISO_LIST:#x} is not the stock list")

    svc, ram, ui = cfg["services"], cfg["ram_slots"], cfg["ui"]
    if int(str(svc["prop_getter"]), 16) != wb.PROP_GETTER:
        raise RuntimeError("feature_look_iso: prop_getter differs from e140.json")
    syms = {
        "E140_PROP_GETTER": wb.PROP_GETTER,
        "E140_SID_CHECK": wb.SID_CHECK,
        "E140_SID_GET": wb.SID_GET,
        "E140_ISO_SV_LIST": ISO_SV_LIST,
        "E140_SETTINGS_MGR": wb.SETTINGS_MGR,
        "E140_CA_MANAGER": CA_MANAGER,
        "E140_SID_GET_KEY": SID_GET_KEY,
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
    nums = sym["li_nums"] - at
    if struct.unpack_from("<23H", blob, nums) != ISO_NUMBERS[1:]:
        raise RuntimeError("feature_look_iso: li_nums differs from ISO_NUMBERS")
    codes = list(dict.fromkeys(struct.unpack_from("<I", main_dec, ART_DIAL_ROWS - base + 16 * i)[0] for i in range(31)))
    if blob[sym["li_arts"] - at:][:18] != bytes(codes) + b"\0\0":
        raise RuntimeError("feature_look_iso: li_arts differs from the filter codes of the stock ART dial list")
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_look_iso")
    if len(blob) != size or main_dec[at - base:at - base + size] != b"\xff" * size:
        raise RuntimeError("feature_look_iso: Section 1 extension range is not free")

    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
              "why": f"feature_look_iso: ISO per look, read thunk, setter note and display object in the Section 1 extension ({size} B)"}]
    allow = []
    hooks = [(a, sym["iso_get"], b"\xc0\x0c", wb.PROP_GETTER, "ISO read") for a in ISO_SITES]
    if not chained:
        hooks.append((wb.SET_SITE, sym["li_set"], b"\x00\x04", wb.SID_CHECK, "setter: note a change"))
    hooks += [(a, sym["li_mgr"], b"\x00\x04", wb.SETTINGS_MGR, "display: setting manager") for a in MGR_SITES
              if not (chained and a in wb.MGR_SITES)]
    hooks += [(a, sym["li_isauto"], b"\x00\x04", SID_GET_KEY, "display: is ISO Auto") for a in ISAUTO_SITES]
    hooks += [(a, sym["li_castep"], b"\x20\x0c", CA_MANAGER, "display: one step by a dial in live view") for a in CASTEP_SITES]
    for site, target, tail, stock, what in hooks:
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": wb.call_bytes(site, stock, tail).hex(),
                      "new": wb.call_bytes(site, target, tail).hex(), "why": f"feature_look_iso: {what} -> 0x{target:08x}"})
        allow.append((site, site + 7))
    return {"name": "feature_look_iso", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("iso_get", "li_set", "li_state", "li_mgr")}}
