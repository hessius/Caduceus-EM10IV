"""#144 Phase 1 & 2: Photo Borders JPEG pass (bd_run + cr_bdc) + Live-View border preview (lv_bdr_build/bind/draw) in layout v2 reloc + SID 878 storage."""
from __future__ import annotations

from pathlib import Path
import importlib.util
import struct

SID_BORDER = 878
SID_TBL = 0x604D8814
SID_ENTRY_STOCK = (0xF5E1, 6)
SID_ENTRY_NEW = (0xF5F1, 11)

# Validator record 550 (sid 878): {u32 key, u32 list_ptr, u32 alt_ptr, u16 count, u16 elem_size, u32 flags}
VREC = 0x604CEED4 + 550 * 20
VREC_STOCK = (0x0080036E, 0x604CE0B0, 0, 2, 1)
VLIST_0_10 = 0x604CDF07  # stock u8 list [0..10] in Section 2

# Phase 2 Live-View Border Preview hooks (all Section 6)
LV_BDR_BUILD_SITE = 0x60E2755C
LV_BDR_BUILD_LEN = 8
LV_BDR_BUILD_EXPECT = "00fa701c07de0000"

LV_BDR_BIND_SITE = 0x60D9A1B6
LV_BDR_BIND_LEN = 7
LV_BDR_BIND_EXPECT = "dd6dd40d00a00c"
LV_BDR_BIND_RESUME = 0x60D9A1BD

LV_BDR_DRAW_SITE = 0x60D058A0
LV_BDR_DRAW_LEN = 8
LV_BDR_DRAW_EXPECT = "71a000c905dff028"
LV_BDR_DRAW_RESUME = 0x60D058A8

GUI_SET_ICON = 0x60E77623
WIDGET_SET_IMAGE_PTR = 0x60D444DE
GD_OFFSET_RECT = 0x60D0C664
GD_INTERSECT_RECT = 0x60D0C5C1
GD_FILL_RECT = 0x60D083F8
LV_SCR_TBL = 0x6116F7BC
LV_MOVIE_STAT = 0x61FA74FC


def _make_jmp_pad(assemble_asm, site: int, target: int, length: int) -> bytes:
    nops = "nop\n" * (length - 5)
    src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
    blob, _ = assemble_asm(src, site, {"tgt": target}, audit=False)
    if len(blob) != length:
        raise RuntimeError(f"Expected {length}B jmp+nop at 0x{site:08x}, got {len(blob)}B")
    return blob


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_border does not fit in legacy layout (requires layout v2)")

    if "feature_movie_still_fx" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_border requires feature_movie_still_fx (still-only job gate): without it the "
                           "border pass would run on movie job types. Do not combine --border with "
                           "--no-movie-still-fx.")
    syms_in = helpers.get("symbols", {})
    p_get = syms_in.get("p_get")
    if not p_get:
        raise RuntimeError("feature_border requires feature_sd_loader symbol p_get")
    resolve = syms_in.get("cc_trim.resolve_art_look") or syms_in.get("resolve_look")
    if syms_in.get("cc.cc_lookup") and not syms_in.get("cc_trim.resolve_art_look"):
        raise RuntimeError("feature_border with the Color Creator entry needs feature_sec6_ext "
                           "(resolve_art_look keeps borders off CC captures)")
    if not resolve:
        raise RuntimeError("feature_border requires feature_caduceus")
    ux_border_level = syms_in.get("ux_border_level")
    if not ux_border_level:
        raise RuntimeError("feature_border requires feature_art_ux symbol ux_border_level")

    def stock(a: int, n: int) -> str:
        return bytes(main_dec[a - base : a - base + n]).hex()

    svc = cfg["services"]
    syms = {
        "E140_PROP_GETTER": svc["prop_getter"],
        "E140_LOCK": svc["bus_lock"],
        "E140_UNLOCK": svc["bus_unlock"],
        "E140_FLUSH": svc["cache_flush"],
        "E140_WINMAP": svc["bus_winmap"],
        "E140_MODEGET": svc["bus_modeget"],
        "E140_MODESET": svc["bus_modeset"],
        "E140_P_GET": p_get,
        "E140_RESOLVE_LOOK": resolve,
        "E140_UX_BORDER_LEVEL": ux_border_level,
        "E140_SETTINGS_MGR": svc["setting_manager"],
        "E140_GUI_SET_ICON": hex(GUI_SET_ICON),
        "E140_WIDGET_SET_IMAGE_PTR": hex(WIDGET_SET_IMAGE_PTR),
        "E140_GD_OFFSET_RECT": hex(GD_OFFSET_RECT),
        "E140_GD_INTERSECT_RECT": hex(GD_INTERSECT_RECT),
        "E140_GD_FILL_RECT": hex(GD_FILL_RECT),
        "E140_LV_SCR_TBL": hex(LV_SCR_TBL),
        "E140_LV_MOVIE_STAT": hex(LV_MOVIE_STAT),
        "E140_LV_BDR_BIND_RESUME": hex(LV_BDR_BIND_RESUME),
        "E140_LV_BDR_DRAW_RESUME": hex(LV_BDR_DRAW_RESUME),
    }

    src = (Path(__file__).resolve().parent / "border.s").read_text()
    sign_at = None
    if "feature_lens_corr" in helpers.get("selected_modules", ()):   # its sign in live view shares widget 29 with the border
        spec = importlib.util.spec_from_file_location("lens_corr_patch", Path(__file__).resolve().parents[1] / "feature_lens_corr/patch.py")
        lens_corr = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(lens_corr)
        room = helpers.get("reloc1") or reloc       # the Section 1 extension has more room than the Sec 6 window
        sign_at = room.allocate("feature_lens_corr_sign", len(lens_corr.sign_blob(helpers, room.start, room.start)))
        src = lens_corr.with_sign(src)
        syms = {**syms, "lc_sign_paint": sign_at}
    pc_badge_at = None
    if "feature_pro_capture" in helpers.get("selected_modules", ()):
        spec = importlib.util.spec_from_file_location("pro_capture_badge", Path(__file__).resolve().parents[1] / "feature_pro_capture/badge.py")
        pc_badge_mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(pc_badge_mod)
        pc_room = helpers.get("reloc1") or reloc
        pc_badge_at = pc_room.allocate("feature_pro_capture_badge", len(pc_badge_mod.badge_blob(helpers, pc_room.start, pc_room.start)))
        src = pc_badge_mod.with_badge(src)
        tick = helpers.get("symbols", {}).get("pc_lv_tick_cb")
        if not tick:
            raise RuntimeError("feature_border: feature_pro_capture must run before feature_border (missing pc_lv_tick_cb)")
        syms = {**syms, "pc_sign_paint": pc_badge_at, "E140_PC_LV_TICK": tick}
    li_at = None
    if "feature_live_info" in helpers.get("selected_modules", ()):
        live_info = helpers["load_module"]("feature_live_info")
        li_room = helpers.get("reloc1")
        if li_room is None:
            raise RuntimeError("feature_live_info requires the Section 1 extension (layout v2)")
        li_sized, li_sym = live_info.li_blob(helpers, li_room.start, li_room.start)
        li_at = li_room.allocate("feature_live_info", len(li_sized))
        src = live_info.with_live_info(src)
        syms = {**syms, **{n: li_at + li_sym[f"_{n}"] - li_room.start for n in ("li_tick", "li_paint")}}
    # size at the aligned base: the .balign padding before the data depends on it
    sized, _ = assemble_asm(src, (reloc.cursor + reloc.align - 1) & ~(reloc.align - 1), syms, audit=False)
    code_at = reloc.allocate("feature_border", len(sized))

    _, pre = assemble_asm(src, code_at, syms, audit=False)
    data_start = pre["data_start"]
    blob, out = assemble_asm(
        src,
        code_at,
        syms,
        code_ranges=[(code_at, data_start)],
        audit=True,
    )
    if len(blob) != reloc.placements[-1].size:
        raise RuntimeError(f"feature_border size changed at relocated base: {len(blob)} != {reloc.placements[-1].size}")
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](blob[: data_start - code_at], code_at, "feature_border")
    for align_sym in ("bd_tab", "lv_bdr_ptr_ptr", "lv_rect_tbl"):
        if out[align_sym] % 4 != 0:
            raise RuntimeError(f"{align_sym} misaligned: 0x{out[align_sym]:08x}")

    sid_ent = SID_TBL + 4 * SID_BORDER
    if struct.unpack("<HH", bytes.fromhex(stock(sid_ent, 4))) != SID_ENTRY_STOCK:
        raise RuntimeError("feature_border: sid 878 table entry not stock {0xF5E1, 6}")
    if tuple(struct.unpack("<IIIHH", bytes.fromhex(stock(VREC, 16)))) != VREC_STOCK:
        raise RuntimeError("feature_border: validator record 550 (sid 878) not stock")
    if bytes.fromhex(stock(VLIST_0_10, 11)) != bytes(range(11)):
        raise RuntimeError("feature_border: stock [0..10] list 0x604cdf07 mismatch")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{code_at:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_border bd_run + cr_bdc + lv_bdr_* in v2 reloc ({len(blob)} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{sid_ent:08x}",
            "expect": stock(sid_ent, 4),
            "new": struct.pack("<HH", *SID_ENTRY_NEW).hex(),
            "why": "#144 sid 878 (dropped Diorama II Add Effect) -> key 0xF5F1 idx 11 (Border storage)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{VREC + 4:08x}",
            "expect": stock(VREC + 4, 10),
            "new": struct.pack("<IIH", VLIST_0_10, 0, 11).hex(),
            "why": "#144 validator record 550 (sid 878): list -> stock [0..10] (0x604cdf07), count 2 -> 11",
        },
    ]
    if sign_at is not None:
        if not any(blob[i] == 0xDD and code_at + i + struct.unpack_from("<i", blob, i + 1)[0] == sign_at for i in range(data_start - code_at - 6)):
            raise RuntimeError("feature_border: no call reaches the lens correction sign")
        sign = lens_corr.sign_blob(helpers, sign_at, out["lv_bdr_fill_rect"])
        if len(sign) != next(p.size for p in room.placements if p.name == "feature_lens_corr_sign"):
            raise RuntimeError("feature_border: the size of the lens correction sign changed at its final address")
        edits.append({"kind": "0x100", "addr": f"0x{sign_at:08x}", "expect": "ff" * len(sign), "new": sign.hex(),
                      "why": f"lens_corr: sign in live view ({len(sign)} B)"})
    if pc_badge_at is not None:
        if not any(blob[i] == 0xDD and code_at + i + struct.unpack_from("<i", blob, i + 1)[0] == pc_badge_at for i in range(data_start - code_at - 6)):
            raise RuntimeError("feature_border: no call reaches the Pro Capture badge")
        pc_badge = pc_badge_mod.badge_blob(helpers, pc_badge_at, out["lv_bdr_fill_rect"])
        if len(pc_badge) != next(p.size for p in pc_room.placements if p.name == "feature_pro_capture_badge"):
            raise RuntimeError("feature_border: the size of the Pro Capture badge changed at its final address")
        edits.append({"kind": "0x100", "addr": f"0x{pc_badge_at:08x}", "expect": "ff" * len(pc_badge), "new": pc_badge.hex(),
                      "why": f"feature_pro_capture: LV badge around the focus mark ({len(pc_badge)} B)"})
    if li_at is not None:
        li, li_sym = live_info.li_blob(helpers, li_at, out["lv_bdr_fill_rect"])
        if len(li) != len(li_sized) or any(li_sym[f"_{n}"] != syms[n] for n in ("li_tick", "li_paint")):
            raise RuntimeError("feature_border: feature_live_info changed at its final address")
        edits.append({"kind": "0x100", "addr": f"0x{li_at:08x}", "expect": "ff" * len(li), "new": li.hex(),
                      "why": f"feature_live_info: focus distance and depth of field in live view ({len(li)} B)"})
    allowlisted = [
        (sid_ent, sid_ent + 4),
        (VREC + 4, VREC + 14),
    ]

    for h_site, h_len, h_exp, h_tgt, h_why in (
        (LV_BDR_BUILD_SITE, LV_BDR_BUILD_LEN, LV_BDR_BUILD_EXPECT, out["lv_bdr_build"],
         "#144 Phase 2 LV Topic 39 +260 builder -> lv_bdr_build"),
        (LV_BDR_BIND_SITE, LV_BDR_BIND_LEN, LV_BDR_BIND_EXPECT, out["lv_bdr_bind"],
         "#144 Phase 2 LV Widget 29 updater -> lv_bdr_bind"),
        (LV_BDR_DRAW_SITE, LV_BDR_DRAW_LEN, LV_BDR_DRAW_EXPECT, out["lv_bdr_draw"],
         "#144 Phase 2 osd_icon_draw -> lv_bdr_draw"),
        *((site, len(exp) // 2, exp, li_sym[sym], f"feature_live_info: {why}") for site, exp, sym, why in (live_info.SITES if li_at is not None else ())),
    ):
        actual = stock(h_site, h_len)
        if actual != h_exp:
            raise RuntimeError(f"feature_border: stock mismatch at 0x{h_site:08x}: {actual} != {h_exp}")
        edits.append({
            "kind": "0x100",
            "addr": f"0x{h_site:08x}",
            "expect": h_exp,
            "new": _make_jmp_pad(assemble_asm, h_site, h_tgt, h_len).hex(),
            "why": h_why,
        })
        allowlisted.append((h_site, h_site + h_len))

    return {
        "name": "feature_border",
        "edits": edits,
        "allowlisted_sites": allowlisted,
        "symbols": {
            "bd_run": hex(out["bd_run"]),
            "cr_bdc": hex(out["cr_bdc"]),
            "lv_bdr_build": hex(out["lv_bdr_build"]),
            "lv_bdr_bind": hex(out["lv_bdr_bind"]),
            "lv_bdr_draw": hex(out["lv_bdr_draw"]),
            "lv_bdr_paint": hex(out["lv_bdr_paint"]),
            "lv_bdr_ptr_ptr": hex(out["lv_bdr_ptr_ptr"]),
        },
    }
