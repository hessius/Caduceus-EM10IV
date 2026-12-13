"""Global OSD GetString (#100) + Option B 3 Independent ART Sliders (extended Section 6).

1. Hooks E140 global osd_string_get (0x60d0c550 -> osd_str_hook) so quick menu
   and all localized OSD surfaces show LOOKS.BIN names across the 16 base ART
   filters (with active variation I/II/III resolved via lock-free prop 0x44c1),
   plus Grain / Halation sub-menu titles and value labels. 100% stock fallback
   when LOOKS.BIN is absent.
2. Enables sid 461 (Grain: Look / Off / Low / Med / High via prop 0xdd61) and
   sid 463 (Halation: Look / Off / Low / Med / High via prop 0xdd71) across ALL
   31 ART slots in both E140 ART left-sidebar tables (0x60fbb644 & 0x60fbcf14),
   persisting independently when switching Film Sim / Grain / Halation.
3. Exports ux_grain_level, ux_hl_should_run, ux_hl_weight, ux_hl_stage in
   extended Section 6 (0x6121d000..0x6121f000) for feature_grain,
   feature_halation, and feature_halation_cpu.
"""
from pathlib import Path
import struct

UX_CODE_AT = 0x6121D000
UX_CODE_LIMIT = 0x6121F000  # 8 KiB in extended Section 6 (0x6121c000..0x6122c000)
UX_MENU_DATA_AT = 0x6121F000
UX_MENU_DATA_LIMIT = 0x61227000  # 32 KiB for ART submenu item/value tables
E140_MAIN_BASE = 0x60020020

LANG_BANK_GET = 0x60D0C567
C11_RET = 0x603ADCC7
PROP_GRAIN_KEY = 0xDD61  # sid 461 (0=Look, 1=Off, 2=Low, 3=Med, 4=High)
PROP_HAL_KEY = 0xDD71    # sid 463 (0=Look, 1=Off, 2=Low, 3=Med, 4=High)
SID_GRAIN = 461
SID_HALATION = 463
SID_HAL_COLOR = 889

# ART left-hand sidebar (0x13c3) hook sites & resume addresses
SB_ROWS_SITE = 0x60DE29AE        # 6 B: mov (12,sp),d0; cmp 74,d0; beq 0x60de29b8
SB_ROWS_EXPECT = "580ca04ac806"
SB_ROW2_SITE = 0x60D5E89B        # 7 B: call 0x607f2719,[],4
SB_ROW2_EXPECT = "dd7e3ea9ff0004"
SB_ROW3_SITE = 0x60D5E923        # 7 B: call 0x607f2719,[],4
SB_ROW3_EXPECT = "ddf63da9ff0004"
SB_ROW4_SITE = 0x60D5E996        # 7 B: call 0x607f2719,[],4
SB_ROW4_EXPECT = "dd833da9ff0004"
SB_ICON2_SITE = 0x60D5A4A5       # 10 B: call 0x607f2719,[],4; mov (4,a2),d0
SB_ICON2_EXPECT = "dd7482a9ff0004f80204"
SB_ICON3_SITE = 0x60D5A518       # 10 B: call 0x607f2719,[],4; mov (8,a2),d0
SB_ICON3_EXPECT = "dd0182a9ff0004f80208"
SB_ICON4_SITE = 0x60D5A593       # 10 B: call 0x607f2719,[],4; mov (12,a2),d0
SB_ICON4_EXPECT = "dd8681a9ff0004f8020c"
SB_LBLS_SITE = 0x60D59D99        # 5 B: call 0x60d59ea5,[d2,d3,a2,a3],116
SB_LBLS_EXPECT = "cd0c01f074"
SB_VIEWER_INIT = 0x60D59EA5
SB_LBL_EMPTY_STR = 0x60FBB3BC
SETTINGS_MGR = 0x607F2719

# Global osd_icon_draw hook (0x60d05896) -> dynamic Film Sim badges (LV bottom-left & Quick Menu)
OSD_ICON_DRAW_SITE = 0x60D05896
OSD_ICON_DRAW_EXPECT = "938683b500c905"   # mov a0,a3; mov d1,d2; mov d0,d3; cmp 0,a1; bne 0x60d058a0
OSD_ICON_DRAW_RESUME = 0x60D058A0
OSD_ICON_BLIT_INNER = 0x60D05939
ICON_TBL_PTR = 0x61FC0E58

# LV Super Control Panel Picture Mode tile: tail of the ART tag record builder 0x60df9494
SCP_PM_TAG_SITE = 0x60DF955E
SCP_PM_TAG_EXPECT = "5c10f050dff030"  # mov (16,sp),a0; movbu d0,(a0); ret [d2,d3,a2,a3],48
# ... and its renderer 0x60da4xxx (Picture Mode tile: text widget 180, icon widget 202)
SCP_PM_SHOW_SITE = 0x60DA50C7
SCP_PM_SHOW_EXPECT = "272802f16ff063"  # mov 552,a3; add d3,a3; movhu (a3),d0
SCP_PM_RECT_SITE = 0x60DA4FE3
SCP_PM_RECT_EXPECT = "43245c102cc800"  # mov a0,(36,sp); mov (16,sp),a0; mov 200,d0
GUI_SET_VISIBLE = 0x60E775D5   # (a0 = widget, d0 = 0/1), call [d2,d3,a2],16
GUI_SET_ICON = 0x60E77623      # (a0 = icon widget, d0 = image idx, d1 = RID), call [d2,a2],12
GUI_SEL_ICON = 0x60E775F9      # (a0 = icon widget, d0 = image idx), call [d2,a2],12
SCP_ICON_STYLE = 0x60DA65D3    # (a0 = renderer obj, a1 = icon widget, d0 = style), call [d2,a2,a3],16

# Picture Mode -> right ART submenu page descriptors (24 B each; indices 1..41 & 46..47)
PM_ART_TABLES = (
    ("pmA", 0x611A4E34, 0x611994C4),
    ("pmB", 0x611B1ACC, 0x611A6084),
)
PM_ART_INDICES = tuple(range(1, 42)) + (46, 47)
FILTER_SIDS = {461, 463, 887, 888, 889, 890}
ADD_EFFECT_SIDS = {
    370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380,
    467, 662, 664,
    873, 874, 875, 876, 877, 878, 879, 880, 881, 882, 883, 884, 885, 886,
    1455, 1456, 1461,
}
DROP_SIDS = FILTER_SIDS | ADD_EFFECT_SIDS
GRAIN_VAL_STRS = (0x0AFC0004, 0x0AFD0004, 0x0AFE0004, 0x0AFF0004, 0x0B000004)
HAL_VAL_STRS = (0x0B010004, 0x0B020004, 0x0B030004, 0x0B040004, 0x0B050004)
HAL_COLOR_VAL_STRS = (0x7F010004, 0x7F020004, 0x7F030004, 0x7F040004, 0x7F050004)

# Split tone (Tier -1): 4 sliders. Tint = Look/Off + 3 configurable hue presets (ui.split_tint_presets);
# Amount = Look/Off/Low/Med/High. Sids are free 5-value "slider" settings (standard setter).
# Split tone (Tier -1): 4 sliders. Each row's popup page is FIXED to a stock sid by the
# firmware's submenu value readout (see port/docs/address_map.md "Popup page -> sid table"):
#   405->461  406->887  407->462  408->888  409->463  410->889  411->464  412->890
# So each split slider MUST use the sid its page is fixed to, or its value won't display.
SID_SH_TINT = 887   # page 406 -> sid 887 -> 0x6250c8de (0xdd61 idx2)
SID_SH_AMT = 462    # page 407 -> sid 462 -> 0x6250c8dd (0xdd61 idx1)
SID_HL_TINT = 888   # page 408 -> sid 888 -> 0x6250c8df (0xdd61 idx3)
SID_HL_AMT = 464    # page 411 -> sid 464 -> 0x6250c8e1 (0xdd71 idx1)
SPLIT_LOOK = 0x7F100004
SPLIT_OFF = 0x7F110004
SPLIT_LOW = 0x7F120004
SPLIT_MED = 0x7F130004
SPLIT_HIGH = 0x7F140004
SH_AMT_VAL_STRS = (SPLIT_LOOK, SPLIT_OFF, SPLIT_LOW, SPLIT_MED, SPLIT_HIGH)
HL_AMT_VAL_STRS = SH_AMT_VAL_STRS
SH_TINT_STR = 0x7F210004
SH_AMT_STR = 0x7F220004
HL_TINT_STR = 0x7F230004
HL_AMT_STR = 0x7F240004
SPLIT_PAGES = (406, 407, 408, 411)  # repurposed dropped Add-Effect popup pages (0x6a..0x6c, 0x6f)

# Bloom / Clarity "Glow" row (#113): page 412 is fixed to sid 890 (stock action
# [1, 890, 0, 8, 412, 0] at 0x61131444 / 0x611317ec), DSE 0xdd71 idx3 -> 0x6250c8e3.
# Values: Look / Off / Bloom (strength 2) / Bloom+ (strength 4) / Clarity (strength 3).
SID_GLOW = 890
GLOW_PAGE = 412
GLOW_POPUP_DESC = 0x611BD65C        # page 412 (0x70) popup descriptor
GLOW_STR = 0x7F250004
GLOW_VAL_STRS = (SPLIT_LOOK, SPLIT_OFF, 0x7F260004, 0x7F270004, 0x7F280004)
APPENDED_SIDS = (SID_GRAIN, SID_HALATION, SID_HAL_COLOR, SID_SH_TINT, SID_SH_AMT, SID_HL_TINT, SID_HL_AMT, SID_GLOW)
MAX_ART_ITEMS = 12                  # largest stock ART page item count the build has seen; fail loudly past it


def _make_jmp_pad(assemble_asm, site: int, target: int, length: int) -> bytes:
    nops = "nop\n" * (length - 5)
    src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
    blob, _ = assemble_asm(src, site, {"tgt": target}, audit=False)
    if len(blob) != length:
        raise RuntimeError(f"Expected {length}B jmp+nop at 0x{site:08x}, got {len(blob)}B")
    return blob


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    syms = helpers.get("symbols", {})
    if "p_get" not in syms:
        raise RuntimeError("feature_art_ux requires feature_sd_loader symbol p_get")

    selected = helpers.get("selected_modules", set())
    svc = cfg["services"]
    ui = cfg["ui"]
    hk = cfg["hooks"]["osd_string_get_hook"]
    site = int(hk["site"], 16)
    length = int(hk["length"])

    # Split-tone tint = Look/Off + 3 configurable hue presets (build-process selectable).
    presets = [int(h) for h in ui.get("split_tint_presets", [1, 10, 6])]
    assert len(presets) == 3 and all(0 <= h < 12 for h in presets), presets
    SH_TINT_VAL_STRS = (SPLIT_LOOK, SPLIT_OFF) + tuple((0x7F15 + h) << 16 | 0x0004 for h in presets)
    HL_TINT_VAL_STRS = SH_TINT_VAL_STRS

    # Emit ART sidebar Row 2/3/4 option-label tables at start of extended Sec 6 data
    # so asm_syms can reference sb_row2..4_desc directly in ux_art_sb_lbls.
    menu_blob = bytearray()
    sb_row_descs = []
    for strs in (GRAIN_VAL_STRS, HAL_VAL_STRS, HAL_COLOR_VAL_STRS):
        vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(strs):
            menu_blob += struct.pack("<3I", val_idx, strw, SB_LBL_EMPTY_STR)
        desc_ptr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob += struct.pack("<2I", vals_ptr, len(strs))
        sb_row_descs.append(desc_ptr)
    sb_row2_desc, sb_row3_desc, sb_row4_desc = sb_row_descs

    asm_syms = {
        "E140_P_GET": syms["p_get"],
        "E140_LANG_BANK_GET": LANG_BANK_GET,
        "E140_OSD_STR_RESUME": site + length,
        "E140_PROP_GETTER": svc["prop_getter"],
        "E140_PROP_ART_VAR_KEY": ui["prop_art_var_key"],
        # #117 Phase 3a: Color Creator strings show the CC Hue's look (ART+CC builds only)
        "ENABLE_CC_NAME": int((helpers.get("film_entry") or "art-mode") in ("both", "color-wheel")),
        "E140_PROP_HUE_KEY": ui["prop_cc_hue_key"],
        "E140_STR_CC": 0x04F6,
        "E140_STR_CC_ICON": 0x0913,
        "E140_PROP_GRAIN_KEY": PROP_GRAIN_KEY,
        "E140_PROP_HAL_KEY": PROP_HAL_KEY,
        "E140_C11_RET": C11_RET,
        "E140_SETTINGS_MGR": SETTINGS_MGR,
        "E140_SB_ROWS_CHK_DT": 0x60DE29B4,
        "E140_SB_ROWS_FIVE": 0x60DE29B8,
        "E140_SB_ROW_DONE": 0x60D5EA26,
        "E140_SB_ROW2_RESUME": 0x60D5E8A2,
        "E140_SB_ROW3_RESUME": 0x60D5E92A,
        "E140_SB_ROW4_RESUME": 0x60D5E99D,
        "E140_SB_ICON2_RESUME": 0x60D5A4AF,
        "E140_SB_ICON3_RESUME": 0x60D5A522,
        "E140_SB_ICON4_RESUME": 0x60D5A59D,
        "E140_SB_LBL_ROW2": sb_row2_desc,
        "E140_SB_LBL_ROW3": sb_row3_desc,
        "E140_SB_LBL_ROW4": sb_row4_desc,
        "E140_SB_VIEWER_INIT": SB_VIEWER_INIT,
        "E140_SB_LBLS_RESUME": 0x60D59D9E,
        "E140_ICON_TBL_PTR": ICON_TBL_PTR,
        "E140_OSD_ICON_RESUME": OSD_ICON_DRAW_RESUME,
        "E140_OSD_ICON_BLIT_INNER": OSD_ICON_BLIT_INNER,
        "E140_GUI_SET_VISIBLE": GUI_SET_VISIBLE,
        "E140_GUI_SET_ICON": GUI_SET_ICON,
        "E140_GUI_SEL_ICON": GUI_SEL_ICON,
        "E140_SCP_ICON_STYLE": SCP_ICON_STYLE,
        "E140_SCP_SHOW_RESUME": SCP_PM_SHOW_SITE + 7,
        "E140_SCP_RECT_RESUME": SCP_PM_RECT_SITE + 7,
        "ENABLE_GRAIN": int("feature_grain" in selected),
        "ENABLE_HALATION_CPU": int("feature_halation_cpu" in selected),
    }

    src = (Path(__file__).resolve().parent / "art_ux.s").read_text()
    _, pre = assemble_asm(src, UX_CODE_AT, asm_syms, audit=False)
    data_start = pre.get("data_start", UX_CODE_AT + len(pre))
    blob, out = assemble_asm(
        src,
        UX_CODE_AT,
        asm_syms,
        code_ranges=[(UX_CODE_AT, data_start)],
        audit=True,
    )
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](
            blob[: data_start - UX_CODE_AT], UX_CODE_AT, "feature_art_ux"
        )
    if UX_CODE_AT + len(blob) > UX_CODE_LIMIT:
        raise RuntimeError(
            f"feature_art_ux overflow: {len(blob)} B > {UX_CODE_LIMIT - UX_CODE_AT} B"
        )

    jmp_blob = _make_jmp_pad(assemble_asm, site, out["osd_str_hook"], length)
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{UX_CODE_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 ({len(blob)} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100)",
        },
    ]
    allowlisted = [(site, site + length)]

    for h_site, h_len, h_exp, h_tgt, h_why in (
        (SB_ROWS_SITE, 6, SB_ROWS_EXPECT, out["ux_art_sb_rows"], "ART sidebar row count 3->5 -> ux_art_sb_rows"),
        (SB_ROW2_SITE, 7, SB_ROW2_EXPECT, out["ux_art_sb_row2"], "ART sidebar row 2 -> sid 461 (ux_art_sb_row2)"),
        (SB_ROW3_SITE, 7, SB_ROW3_EXPECT, out["ux_art_sb_row3"], "ART sidebar row 3 -> sid 463 (ux_art_sb_row3)"),
        (SB_ROW4_SITE, 7, SB_ROW4_EXPECT, out["ux_art_sb_row4"], "ART sidebar row 4 -> sid 889 (ux_art_sb_row4)"),
        (SB_ICON2_SITE, 10, SB_ICON2_EXPECT, out["ux_art_sb_icon2"], "ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2)"),
        (SB_ICON3_SITE, 10, SB_ICON3_EXPECT, out["ux_art_sb_icon3"], "ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3)"),
        (SB_ICON4_SITE, 10, SB_ICON4_EXPECT, out["ux_art_sb_icon4"], "ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4)"),
        (SB_LBLS_SITE, 5, SB_LBLS_EXPECT, out["ux_art_sb_lbls"], "ART viewer row2/3/4 option labels -> ux_art_sb_lbls"),
        (OSD_ICON_DRAW_SITE, 7, OSD_ICON_DRAW_EXPECT, out["osd_icon_hook"], "Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook"),
        (SCP_PM_TAG_SITE, 7, SCP_PM_TAG_EXPECT, out["scp_pm_tag_hook"], "LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook)"),
        (SCP_PM_SHOW_SITE, 7, SCP_PM_SHOW_EXPECT, out["scp_pm_show_hook"], "LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook)"),
        (SCP_PM_RECT_SITE, 7, SCP_PM_RECT_EXPECT, out["scp_pm_rect_hook"], "LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook)"),
    ):
        edits.append({
            "kind": "0x100",
            "addr": f"0x{h_site:08x}",
            "expect": h_exp,
            "new": _make_jmp_pad(assemble_asm, h_site, h_tgt, h_len).hex(),
            "why": h_why,
        })
        allowlisted.append((h_site, h_site + h_len))

    # Picture Mode -> right ART submenu pages: drop unused Add Effects + old filter SIDs,
    # append Grain (461), Halation (463), Halo Color (889) backed by extended Section 6 tables.
    for tbl_name, tbl_base, empty_str_ptr in PM_ART_TABLES:
        grain_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(GRAIN_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        hal_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(HAL_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        hcol_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(HAL_COLOR_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        sh_tint_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(SH_TINT_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        sh_amt_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(SH_AMT_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        hl_tint_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(HL_TINT_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        hl_amt_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(HL_AMT_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
        glow_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
        for val_idx, strw in enumerate(GLOW_VAL_STRS):
            menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)

        grain_item = struct.pack("<9I", SID_GRAIN, 0x02490004, empty_str_ptr, grain_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hal_item = struct.pack("<9I", SID_HALATION, 0x024A0004, empty_str_ptr, hal_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hcol_item = struct.pack("<9I", SID_HAL_COLOR, 0x7F000004, empty_str_ptr, hcol_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        sh_tint_item = struct.pack("<9I", SID_SH_TINT, SH_TINT_STR, empty_str_ptr, sh_tint_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        sh_amt_item = struct.pack("<9I", SID_SH_AMT, SH_AMT_STR, empty_str_ptr, sh_amt_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hl_tint_item = struct.pack("<9I", SID_HL_TINT, HL_TINT_STR, empty_str_ptr, hl_tint_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hl_amt_item = struct.pack("<9I", SID_HL_AMT, HL_AMT_STR, empty_str_ptr, hl_amt_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        glow_item = struct.pack("<9I", SID_GLOW, GLOW_STR, empty_str_ptr, glow_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        appended_items = grain_item + hal_item + hcol_item + sh_tint_item + sh_amt_item + hl_tint_item + hl_amt_item + glow_item
        n_appended = len(appended_items) // 36

        for idx in PM_ART_INDICES:
            desc_addr = tbl_base + idx * 24
            desc_off = desc_addr - E140_MAIN_BASE
            _w0, pg, items_ptr, n_items, _w4, _w5 = struct.unpack_from("<6I", main_dec, desc_off)
            if not (0x60020020 <= items_ptr < 0x6143A800 and 1 <= n_items <= 12):
                raise RuntimeError(f"Unexpected {tbl_name}[{idx}] pg=0x{pg:02x} items=0x{items_ptr:08x} n={n_items}")
            items_off = items_ptr - E140_MAIN_BASE
            kept = []
            for k in range(n_items):
                chunk = main_dec[items_off + k * 36 : items_off + (k + 1) * 36]
                sid = struct.unpack_from("<I", chunk, 0)[0]
                if sid not in DROP_SIDS:
                    kept.append(chunk)
            new_items_bytes = b"".join(kept) + appended_items
            new_items_ptr = UX_MENU_DATA_AT + len(menu_blob)
            new_n = len(kept) + n_appended
            if new_n > MAX_ART_ITEMS:
                raise RuntimeError(f"{tbl_name}[{idx}] would get {new_n} ART submenu items > {MAX_ART_ITEMS}")
            menu_blob += new_items_bytes

            edits.append({
                "kind": "0x100",
                "addr": f"0x{desc_addr + 8:08x}",
                "expect": struct.pack("<2I", items_ptr, n_items).hex(),
                "new": struct.pack("<2I", new_items_ptr, new_n).hex(),
                "why": f"PM ART {tbl_name}[{idx}] pg=0x{pg:02x} items ({n_items}->{new_n}) w/ Grain+Halation+HaloColor+SplitTone+Glow",
            })
            allowlisted.append((desc_addr + 8, desc_addr + 16))

    # Layer 2 Picture Mode u16 sid[] visibility tables read by 0x60ddc232 / 0x60ddc3ca
    u16_list_cache: dict[tuple[int, ...], tuple[int, int]] = {}

    def emit_u16_list(sids: list[int]) -> tuple[int, int]:
        key = tuple(sids)
        cached = u16_list_cache.get(key)
        if cached is not None:
            return cached
        if len(menu_blob) & 1:
            menu_blob.append(0xFF)
        addr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob.extend(struct.pack(f"<{len(sids)}H", *sids))
        res = (addr, len(sids))
        u16_list_cache[key] = res
        return res

    # 2a. Multi-variation ART page overrides (0x61136df4, 12 entries x 32 B)
    for k in range(12):
        ent_addr = 0x61136DF4 + k * 32
        ent_off = ent_addr - E140_MAIN_BASE
        page_id = struct.unpack_from("<I", main_dec, ent_off)[0]
        for slot_off in (8, 16, 24):
            ptr, cnt = struct.unpack_from("<2I", main_dec, ent_off + slot_off)
            if ptr == 0 and cnt == 0:
                continue
            if not (0x60020020 <= ptr < 0x6143A800 and 1 <= cnt <= 12):
                raise RuntimeError(f"Unexpected multi-var 0x{ent_addr:08x}+{slot_off}: ptr=0x{ptr:08x} n={cnt}")
            raw_sids = list(struct.unpack_from(f"<{cnt}H", main_dec, ptr - E140_MAIN_BASE))
            kept_sids = [s for s in raw_sids if s not in DROP_SIDS] + list(APPENDED_SIDS)
            new_ptr, new_cnt = emit_u16_list(kept_sids)
            edits.append({
                "kind": "0x100",
                "addr": f"0x{ent_addr + slot_off:08x}",
                "expect": struct.pack("<2I", ptr, cnt).hex(),
                "new": struct.pack("<2I", new_ptr, new_cnt).hex(),
                "why": f"PM multi-var pg={page_id}+{slot_off} sids ({cnt}->{new_cnt}) w/ Grain+Halation+HaloColor",
            })
            allowlisted.append((ent_addr + slot_off, ent_addr + slot_off + 8))

    # 2b. Single-list ART pages: base pages (0x61137314 x 16) + variation pages (0x61137764 x 27)
    for tbl_label, tbl_addr, tbl_cnt in (
        ("vis_base", 0x61137314, 16),
        ("vis_var", 0x61137764, 27),
    ):
        for k in range(tbl_cnt):
            ent_addr = tbl_addr + k * 12
            ent_off = ent_addr - E140_MAIN_BASE
            page_id, ptr, cnt = struct.unpack_from("<3I", main_dec, ent_off)
            if not (0x60020020 <= ptr < 0x6143A800 and 1 <= cnt <= 12):
                raise RuntimeError(f"Unexpected {tbl_label}[{k}] id={page_id} ptr=0x{ptr:08x} n={cnt}")
            raw_sids = list(struct.unpack_from(f"<{cnt}H", main_dec, ptr - E140_MAIN_BASE))
            kept_sids = [s for s in raw_sids if s not in DROP_SIDS] + list(APPENDED_SIDS)
            new_ptr, new_cnt = emit_u16_list(kept_sids)
            edits.append({
                "kind": "0x100",
                "addr": f"0x{ent_addr + 4:08x}",
                "expect": struct.pack("<2I", ptr, cnt).hex(),
                "new": struct.pack("<2I", new_ptr, new_cnt).hex(),
                "why": f"PM {tbl_label}[{k}] id={page_id} sids ({cnt}->{new_cnt}) w/ Grain+Halation+HaloColor",
            })
            allowlisted.append((ent_addr + 4, ent_addr + 12))

    # Layer 3: Picture Mode right-key action table (0x611326e0, 43 entries x 36 B)
    # Stock non-Grainy-Film pages omit sid 461 (page 405) & sid 463 (page 409).
    while len(menu_blob) & 3:
        menu_blob.append(0xFF)
    act_list_cache: dict[bytes, tuple[int, int]] = {}
    grain_act = struct.pack("<6I", 1, SID_GRAIN, 0, 8, 405, 0)
    hal_act = struct.pack("<6I", 1, SID_HALATION, 0, 8, 409, 0)
    hcol_act = struct.pack("<6I", 1, SID_HAL_COLOR, 0, 8, 410, 0)
    sh_tint_act = struct.pack("<6I", 1, SID_SH_TINT, 0, 8, SPLIT_PAGES[0], 0)
    sh_amt_act = struct.pack("<6I", 1, SID_SH_AMT, 0, 8, SPLIT_PAGES[1], 0)
    hl_tint_act = struct.pack("<6I", 1, SID_HL_TINT, 0, 8, SPLIT_PAGES[2], 0)
    hl_amt_act = struct.pack("<6I", 1, SID_HL_AMT, 0, 8, SPLIT_PAGES[3], 0)
    glow_act = struct.pack("<6I", 1, SID_GLOW, 0, 8, GLOW_PAGE, 0)
    valid_art_pgs = set(range(0x09, 0x19)) | set(range(0x90, 0xAB))
    for k in range(43):
        ent_addr = 0x611326E0 + k * 36
        ent_off = ent_addr - E140_MAIN_BASE
        ws = struct.unpack_from("<9I", main_dec, ent_off)
        ptr, cnt = ws[5], ws[6]
        if ws[1] != 3 or ws[2] not in valid_art_pgs or not (0x61131000 <= ptr <= 0x61131A00) or not (1 <= cnt <= 12):
            raise RuntimeError(f"Unexpected PM action[{k}] @{ent_addr:#x}: w1={ws[1]} pg={ws[2]:#x} ptr={ptr:#x} cnt={cnt}")
        raw_off = ptr - E140_MAIN_BASE
        kept_acts = []
        for j in range(cnt):
            chunk = main_dec[raw_off + j * 24 : raw_off + (j + 1) * 24]
            act_sid = struct.unpack_from("<I", chunk, 4)[0]
            if act_sid not in DROP_SIDS:
                kept_acts.append(chunk)
        new_act_bytes = b"".join(kept_acts) + grain_act + hal_act + hcol_act + sh_tint_act + sh_amt_act + hl_tint_act + hl_amt_act + glow_act
        new_cnt = len(kept_acts) + 8
        cached_act = act_list_cache.get(new_act_bytes)
        if cached_act is None:
            new_ptr = UX_MENU_DATA_AT + len(menu_blob)
            menu_blob.extend(new_act_bytes)
            cached_act = (new_ptr, new_cnt)
            act_list_cache[new_act_bytes] = cached_act
        else:
            new_ptr, new_cnt = cached_act
        edits.append({
            "kind": "0x100",
            "addr": f"0x{ent_addr + 20:08x}",
            "expect": struct.pack("<2I", ptr, cnt).hex(),
            "new": struct.pack("<2I", new_ptr, new_cnt).hex(),
            "why": f"PM act[{k}] pg={ws[2]:#x} ({cnt}->{new_cnt}) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412)",
        })
        allowlisted.append((ent_addr + 20, ent_addr + 28))

    # Layer 4a: Picture Mode value-picker popup labels & blank help (pages 405=0x69, 409=0x6d, 410=0x6e)
    # Leaves Monochrome descriptors (0x611bd584, 0x611bd59c) 100% untouched.
    POPUP_EMPTY_STR = 0x611B96B4
    while len(menu_blob) & 3:
        menu_blob.append(0xFF)
    popup_grain_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(GRAIN_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_hal_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(HAL_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_hcol_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", 0x7F000004, POPUP_EMPTY_STR)
    popup_hcol_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(HAL_COLOR_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_sh_tint_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(SH_TINT_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_sh_amt_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(SH_AMT_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_hl_tint_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(HL_TINT_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_hl_amt_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(HL_AMT_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_glow_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(GLOW_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
    popup_empty_help = UX_MENU_DATA_AT + len(menu_blob)
    for i in range(5):
        menu_blob += struct.pack("<3I", i, 0, POPUP_EMPTY_STR)
    popup_sh_tint_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", SH_TINT_STR, POPUP_EMPTY_STR)
    popup_sh_amt_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", SH_AMT_STR, POPUP_EMPTY_STR)
    popup_hl_tint_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", HL_TINT_STR, POPUP_EMPTY_STR)
    popup_hl_amt_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", HL_AMT_STR, POPUP_EMPTY_STR)
    popup_glow_hdr = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += struct.pack("<2I", GLOW_STR, POPUP_EMPTY_STR)

    for desc_addr, exp_vals, exp_help, new_vals, label in (
        (0x611BD5B4, 0x611B9E34, 0x611B9E70, popup_grain_vals, "Grain(0x69)"),
        (0x611BD614, 0x611B9EE4, 0x611B9F20, popup_hal_vals, "Halation(0x6d)"),
        (0x611BD62C, 0x611B9EE4, 0x611B9F20, popup_hcol_vals, "HaloColor(0x6e)"),
        (0x611BD5CC, 0x611B9E34, 0x611B9E70, popup_sh_tint_vals, "ShadowTint(0x6a)"),
        (0x611BD5E4, 0x611B9E34, 0x611B9E70, popup_sh_amt_vals, "ShadowAmt(0x6b)"),
        (0x611BD5FC, 0x611B9E34, 0x611B9E70, popup_hl_tint_vals, "HighlightTint(0x6c)"),
        (0x611BD644, 0x611B9EE4, 0x611B9F20, popup_hl_amt_vals, "HighlightAmt(0x6f)"),
        (GLOW_POPUP_DESC, 0x611B9EE4, 0x611B9F20, popup_glow_vals, "Glow(0x70)"),
    ):
        patch_addr = desc_addr + 12
        edits.append({
            "kind": "0x100",
            "addr": f"0x{patch_addr:08x}",
            "expect": struct.pack("<2I", exp_vals, exp_help).hex(),
            "new": struct.pack("<2I", new_vals, popup_empty_help).hex(),
            "why": f"PM picker {label} vals + blank help",
        })
        allowlisted.append((patch_addr, patch_addr + 8))

    # Split-tone + Glow popup headers (repurposed Add-Effect pages 0x6a..0x6c, 0x6f; Glow 0x70)
    for desc_addr, exp_hdr, new_hdr, label in (
        (0x611BD5CC, 0x611B9E2C, popup_sh_tint_hdr, "ShadowTint"),
        (0x611BD5E4, 0x611B9E2C, popup_sh_amt_hdr, "ShadowAmt"),
        (0x611BD5FC, 0x611B9E2C, popup_hl_tint_hdr, "HighlightTint"),
        (0x611BD644, 0x611B9EDC, popup_hl_amt_hdr, "HighlightAmt"),
        (GLOW_POPUP_DESC, 0x611B9EDC, popup_glow_hdr, "Glow"),
    ):
        edits.append({
            "kind": "0x100",
            "addr": f"0x{desc_addr + 4:08x}",
            "expect": struct.pack("<I", exp_hdr).hex(),
            "new": struct.pack("<I", new_hdr).hex(),
            "why": f"PM picker {label} header -> split title",
        })
        allowlisted.append((desc_addr + 4, desc_addr + 8))

    # Override Halo Color popup header (0x611bd62c+4) -> "Halo Color" (0x7f000004)
    edits.append({
        "kind": "0x100",
        "addr": "0x611bd630",
        "expect": struct.pack("<I", 0x611B9EDC).hex(),
        "new": struct.pack("<I", popup_hcol_hdr).hex(),
        "why": "PM picker HaloColor(0x6e) header -> Halo Color (0x7f00)",
    })
    allowlisted.append((0x611BD630, 0x611BD634))

    # Layer 4b: ART Sidebar / Live Control strip value labels for sid 461 & 463
    SCP_EMPTY_STR = 0x611B4A34
    scp_grain_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(GRAIN_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, SCP_EMPTY_STR)
    scp_hal_vals = UX_MENU_DATA_AT + len(menu_blob)
    for i, strw in enumerate(HAL_VAL_STRS):
        menu_blob += struct.pack("<3I", i, strw, SCP_EMPTY_STR)

    for patch_addr, exp_ptr, new_ptr, label in (
        (0x611B514C, 0x611B5010, scp_grain_vals, "sid461"),
        (0x611B5164, 0x611B50CC, scp_hal_vals, "sid463"),
    ):
        edits.append({
            "kind": "0x100",
            "addr": f"0x{patch_addr:08x}",
            "expect": struct.pack("<I", exp_ptr).hex(),
            "new": struct.pack("<I", new_ptr).hex(),
            "why": f"ART sidebar/SCP value labels ({label})",
        })
        allowlisted.append((patch_addr, patch_addr + 4))

    if UX_MENU_DATA_AT + len(menu_blob) > UX_MENU_DATA_LIMIT:
        raise RuntimeError(
            f"feature_art_ux menu data overflow: {len(menu_blob)} B > {UX_MENU_DATA_LIMIT - UX_MENU_DATA_AT} B"
        )
    edits.append({
        "kind": "0x100",
        "addr": f"0x{UX_MENU_DATA_AT:08x}",
        "expect": "ff" * len(menu_blob),
        "new": menu_blob.hex(),
        "why": f"feature_art_ux ART submenu item/value tables in extended Sec 6 ({len(menu_blob)} B)",
    })

    return {
        "name": "feature_art_ux",
        "edits": edits,
        "allowlisted_sites": allowlisted,
        "symbols": {
            "osd_str_hook": hex(out["osd_str_hook"]),
            "osd_icon_hook": hex(out["osd_icon_hook"]),
            "ux_art_sb_rows": hex(out["ux_art_sb_rows"]),
            "ux_art_sb_row2": hex(out["ux_art_sb_row2"]),
            "ux_art_sb_row3": hex(out["ux_art_sb_row3"]),
            "ux_art_sb_row4": hex(out["ux_art_sb_row4"]),
            "ux_art_sb_icon2": hex(out["ux_art_sb_icon2"]),
            "ux_art_sb_icon3": hex(out["ux_art_sb_icon3"]),
            "ux_art_sb_icon4": hex(out["ux_art_sb_icon4"]),
            "ux_art_sb_lbls": hex(out["ux_art_sb_lbls"]),
            "ux_grain_level": hex(out["ux_grain_level"]),
            "ux_hl_should_run": hex(out["ux_hl_should_run"]),
            "ux_hl_weight": hex(out["ux_hl_weight"]),
            "ux_hl_stage": hex(out["ux_hl_stage"]),
            "ux_glow_lv": hex(out["ux_glow_lv"]),
        },
    }
