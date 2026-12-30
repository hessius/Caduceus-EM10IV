"""feature_look_wb (--look-wb): white balance per look (port/docs/v0.5.4_look_wb.md section 4), emulator-only.

One blob in the Section 1 extension (`reloc1`). 33 `call prop_getter` sites in Section 2 get the thunk as target, and
the setter's `call 0x602c91fb` goes through lw_set. In Section 6, 36 `call setting_manager` sites and the One Touch
store show the look's values in the GUI (docs/v0.5.4_look_wb_display.md). Every site's stock bytes and call target are checked first.
A setting is written only when the user turns or picks WB under a look. State: byte P+254 of sd_loader's block.
"""
from __future__ import annotations

import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent


PROP_GETTER = 0x6005E96F
SITES = {
    "kind": (0x602B850B, 0x60317C2F, 0x6032BF6B, 0x603419F1, 0x60341F63, 0x603422E1, 0x60435D17),
    "preset": (0x602B8522, 0x6032BF7C, 0x60341F76, 0x60342249, 0x60435D6B),
    "kelvin": (0x602B883B, 0x6031A2CD, 0x6032BFB3, 0x6032C1BA, 0x60341FB8, 0x6034228D, 0x60413F9D),
    "shift A-B": (0x6031106D, 0x603111CA, 0x6031125C, 0x6031134A, 0x603113B6, 0x6031A119, 0x6031D272),
    "shift G-M": (0x60311087, 0x603111DF, 0x60311272, 0x60311362, 0x603113CF, 0x6031A12C, 0x6031D288),
}
SET_SITE, SID_CHECK = 0x602C0B58, 0x602C91FB   # call 0x602c91fb,[],4 in the setter core
SID_GET = 0x602BFA6A                           # get by sid, ret [],4
# display side (docs/v0.5.4_look_wb_display.md): Section 6, call [],4 to the GUI's setting manager
SETTINGS_MGR = 0x607F2719
MGR_SITES = (     # reads of the values shown, then the two writes made when the user turns or picks
    0x60E24282, 0x60E24A8D, 0x60E24ADE, 0x60E24B64, 0x60E24B7F,                                  # live view, viewfinder
    0x60DDD049, 0x60DF4BDF, 0x60DF4BF7, 0x60DF30EB, 0x60DF14A8, 0x60E02EF9, 0x60E03001, 0x60E03019, 0x60ECF28F,  # popup, pickers
    0x60DDF432, 0x60E4D58B, 0x60E4CC5E,                                                          # one step, INFO
    0x60DF8DDF, 0x60DF8E41, 0x60DF8ED1, 0x60DF8F5F, 0x60DF8E5A, 0x60DF8EEA, 0x60DF8F78, 0x60DF8975, 0x60DF8655,  # panel
    0x60DE9EF3, 0x60DE9D5B, 0x60E08C5E, 0x60E0920F, 0x60DEEF95,                                  # panel cells, Custom Menu
    0x60DDF5B1, 0x60DE9768)
MGRQ_SITES = (0x60E13374, 0x60E14B9E, 0x60E14C47)    # the menu shift page's preview and put-back writes
ONETOUCH_SITE, CA_SET = 0x60CE0322, 0x60CCC1F5      # One Touch WB stored: call [d2,a2],20
KELVIN_LIST = 0x604CDA6A                             # 56 x u16, ascending


def call_bytes(at: int, target: int, tail: bytes) -> bytes:
    return b"\xdd" + struct.pack("<I", (target - at) & 0xFFFFFFFF) + tail


def check_call(main_dec: bytes, base: int, at: int, target: int, tail: bytes) -> None:
    got = main_dec[at - base:at - base + 7]
    if got != call_bytes(at, target, tail):
        raise RuntimeError(f"feature_look_wb: stock code at {at:#x} is {got.hex()}, not the call to {target:#x}")


def art_slot_tbl() -> str:
    core = (HERE.parent / "feature_caduceus" / "core.s").read_text()
    body = core.split("\nart_slot_tbl:\n", 1)[1]
    rows = re.findall(r"^\s*\.byte\s+(\d+),\s*(\d+),\s*(\d+)\b", body.split(".endif", 1)[0], re.M)
    if len(rows) != 16:
        raise RuntimeError(f"feature_look_wb: expected 16 art_slot_tbl rows in core.s, found {len(rows)}")
    return "".join(f"    .byte {a}, {b}, {c}\n" for a, b, c in rows)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_look_wb: needs feature_sec1_ext and layout v2")
    if not {"feature_sd_loader", "feature_caduceus"} <= selected:
        raise RuntimeError("feature_look_wb: needs feature_sd_loader and feature_caduceus (looks)")
    film_entry = helpers.get("film_entry") or "art-mode"
    base = int(cfg["stock"]["main_base"], 16)

    for sites in SITES.values():
        for at in sites:
            check_call(main_dec, base, at, PROP_GETTER, b"\xc0\x0c")
    check_call(main_dec, base, SET_SITE, SID_CHECK, b"\x00\x04")
    for at in MGR_SITES + MGRQ_SITES:
        check_call(main_dec, base, at, SETTINGS_MGR, b"\x00\x04")
    check_call(main_dec, base, ONETOUCH_SITE, CA_SET, b"\xa0\x14")
    kelvin = struct.unpack_from("<56H", main_dec, KELVIN_LIST - base)
    if (kelvin[0], kelvin[-1]) != (2000, 14000) or list(kelvin) != sorted(set(kelvin)):
        raise RuntimeError(f"feature_look_wb: the Kelvin list at {KELVIN_LIST:#x} is not the expected one")

    svc, ram, ui = cfg["services"], cfg["ram_slots"], cfg["ui"]
    if int(str(svc["prop_getter"]), 16) != PROP_GETTER:
        raise RuntimeError("feature_look_wb: prop_getter differs from e140.json")
    syms = {
        "E140_PROP_GETTER": PROP_GETTER,
        # --look-iso: lw_set goes on to li_set, which ends in the stock check
        "E140_SID_CHECK": int(helpers.get("symbols", {}).get("li_set", hex(SID_CHECK)), 16),
        "E140_SID_GET": SID_GET,
        # --look-iso: the sites both options need stay here, and the display object goes on to look ISO's
        "E140_SETTINGS_MGR": int(helpers.get("symbols", {}).get("li_mgr", hex(SETTINGS_MGR)), 16),
        "E140_KELVIN_LIST": KELVIN_LIST,
        "E140_CA_SET": CA_SET,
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
    src = (HERE / "look_wb.s").read_text() + art_slot_tbl()
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_look_wb", size, align=4)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["lw_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_look_wb")
    if len(blob) != size or main_dec[at - base:at - base + size] != b"\xff" * size:
        raise RuntimeError("feature_look_wb: Section 1 extension range is not free")

    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
              "why": f"feature_look_wb: WB per look, read thunk, setter note and display object in the Section 1 extension ({size} B)"}]
    allow = []
    hooks = [(a, sym["wb_get"], b"\xc0\x0c", PROP_GETTER, f"WB {k} read") for k, v in SITES.items() for a in v]
    hooks.append((SET_SITE, sym["lw_set"], b"\x00\x04", SID_CHECK, "setter: note a change"))
    hooks += [(a, sym["lu_mgr"], b"\x00\x04", SETTINGS_MGR, "display: setting manager") for a in MGR_SITES]
    hooks += [(a, sym["lu_mgrq"], b"\x00\x04", SETTINGS_MGR, "display: setting manager, quiet write") for a in MGRQ_SITES]
    hooks.append((ONETOUCH_SITE, sym["lu_onetouch"], b"\xa0\x14", CA_SET, "One Touch WB stored: a change by hand"))
    for site, target, tail, stock, what in hooks:
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": call_bytes(site, stock, tail).hex(),
                      "new": call_bytes(site, target, tail).hex(), "why": f"feature_look_wb: {what} -> 0x{target:08x}"})
        allow.append((site, site + 7))
    return {"name": "feature_look_wb", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("wb_get", "lw_set", "lw_state")}}
