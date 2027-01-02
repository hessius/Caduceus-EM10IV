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
from __future__ import annotations

import importlib.util
from pathlib import Path
import struct

UX_CODE_AT = 0x6121D000
UX_CODE_LIMIT = 0x6121F000  # 8 KiB in extended Section 6 (0x6121c000..0x6122c000)
UX_MENU_DATA_AT = 0x6121F000
UX_MENU_DATA_LIMIT = 0x61225000  # 24 KiB for ART submenu item/value tables (0x61225000.. = #51 relocation window)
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

# ART sidebar virtual scroll hook sites (installed in layout v2 or when feature_border is enabled)
SB_ROW5_SITE = 0x60D5E891        # 10 B: cmp 0,d2; bne +5; jmp 0x60d5ea26; jmp 0x60d5ea1e
SB_ROW5_EXPECT = "aa00c905cc9101cc8601"
SB_VSCROLL_SITE = 0x60D5A5EF     # 5 B: exthu d0; cmp 3,d0; bne 0x60d5a613
SB_VSCROLL_EXPECT = "1ca003c921"
SB_ROW2_CNT_SITE = 0x60D5A30C    # 6 B: mov (52,sp),d0; mov (20,sp),a0; movbu d0,(a0)
SB_ROW2_CNT_EXPECT = "58345c14f050"
SB_ROW5_UPD_SITE = 0x60D5A0BF    # 10 B: cmp 4,d0; bne +5; jmp 0x60d5a320; jmp 0x60d5a32c
SB_ROW5_UPD_EXPECT = "a004c905cc5d02cc6602"
SB_TOUCH_VROW_SITE = 0x60D5E740  # 5 B: exthu d0; exthu d1; cmp d1,d0; bge 0x60d5e750
SB_TOUCH_VROW_EXPECT = "1c1da4c20d"
SB_HORIZ_FLAG = 0x61FB3AD6
SB_DRAW_FIRST_SITE = 0x60C50425  # 5 B: call 0x60c50eba,[d2,d3,a2],32 (icon of slot 0)
SB_DRAW_FIRST_EXPECT = "cd950ae020"
SB_DRAW_NEXT_SITE = 0x60C50476   # 5 B: call 0x60c50eba,[d2,d3,a2],32 (icons of slots 1..4)
SB_DRAW_NEXT_EXPECT = "cd440ae020"
C3D_DRAW_SPRITE = 0x60C50EBA
SB_STRIP_ID_BASE = 0xC0          # = STRIP_ID_BASE in feature_art_atlas/patch.py
DISP_PUBLISH = 0x60CFA607
LABEL_BY_VALUE = 0x60DEAECA

# Global osd_icon_draw hook (0x60d05896) -> dynamic Film Sim badges (LV bottom-left & Quick Menu)
OSD_ICON_DRAW_SITE = 0x60D05896
OSD_ICON_DRAW_EXPECT = "938683b500c905"   # mov a0,a3; mov d1,d2; mov d0,d3; cmp 0,a1; bne 0x60d058a0
OSD_ICON_DRAW_RESUME = 0x60D058A0
OSD_RECT_ORIGIN = 0x60D0C664      # (a0 = canvas, a1 = i16 rect[4]): move into the window
OSD_RECT_CLIP = 0x60D0C5C1        # (a0 = rect, a1 = clip rect, d0 = out rect) -> 0 when nothing is visible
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
FW_TEXT_SETTER = 0x60D480FE    # (a0 = text widget, a1 = UTF-16LE str*), call [d2,d3,a2,a3],24
GUI_SET_TEXT_STYLE = 0x60DA66B9  # (a0 = view, a1 = text widget, d0 = style 1/2), call [d2,a2,a3],16
SCP_RENDER_RET = 0x60DA5918    # ret [d2,d3,a2,a3], 140
# LV SCP Film Sim tiles 17..20 (Glow, Border/Halo Color, Grain, Halation)
SCP_SIDS_SITE = 0x60DEA24F     # 7 B: call 0x607f2719,[],4 (obj+92 at (8,sp))
SCP_SIDS_EXPECT = "ddca84a0ff0004"
SCP_HDR_SITE = 0x60DF896E      # 7 B: mov (28,sp),a3; clr d0; add 3,a3; movbu d0,(a3)
SCP_HDR_EXPECT = "5f1c002303f053"
SCP_PICKER_SITE = 0x60E4D303   # 7 B: call 0x60e413de,[d2,d3,a2,a3],52
SCP_PICKER_EXPECT = "dddb40fffff034"
GROUP_STATE_LOOKUP = 0x60E413DE
SCREEN_BUILD = 0x60E41090
UI_MALLOC = 0x60A47C4B
PROP_PICMODE_KEY = 0x9481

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

# ---------------------------------------------------------------------------------------------
# Extra ART submenu pages (#119). Each popup page = one group-8 state {state, 5, sid, viewer 0x19,
# label, 0} (found by a linear search, 0x60e413de) + one popup descriptor found by label id (linear
# search over the table at 0x611bd50c, reader 0x60e898e0, the table's only reader).
#  * States: the 31 stock states the dropped Add-Effect rows opened (0x16f..0x194, 0x1bc, 0x1be,
#    0x1bf; type 4, viewer 54) are unreachable once those rows are gone, so a new page rewrites one of
#    them in place. Only the ART submenu action lists (rebuilt here) reference them.
#  * Descriptors: the 115-entry table is copied to POPUP_TBL_AT (Sec 6 ext) with the extra descriptors
#    appended; the reader's base (imm32 @ 0x60e89904) and count (cmp imm8 @ 0x60e89919, <= 127) are
#    re-pointed. The copy carries every in-place descriptor edit below, so stock and patched views agree.
#  * Storage: a page reads/writes its state's sid (the fixed-sid rule). New rows need a sid no stock
#    code reads; see feature_sharp_off for the pattern (a dropped Add-Effect sid re-pointed to a per-ART
#    array slot of an ART filter E140 does not have).
# Room left: 30 spare states, 12 descriptors, MAX_ART_ITEMS - (kept + appended) rows per page.
# ---------------------------------------------------------------------------------------------
POPUP_TBL = 0x611BD50C
POPUP_N = 115
POPUP_ENT = 24
POPUP_TBL_AT = 0x6122A100            # Sec 6 ext, free between halation_cpu (..0x6122a0cc) and sharp_off code
POPUP_TBL_LIMIT = 0x6122AD80         # tightened below feature_ir_swap (0x6122ad80)
POPUP_BASE_IMM = 0x60E89904          # `add 0x611bd50c,a2` (fc d2 + imm32 @ +2 of 0x60e89902)
POPUP_CNT_IMM = 0x60E89919           # `cmp 115,d2` (aa 73 @ 0x60e89918)
G8_TBL = 0x6117D24C                  # group 8 states (24 B), group table entry 0x611822d4
G8_N = 421
FREE_STATES = tuple(range(0x16F, 0x195)) + (0x1BC, 0x1BE, 0x1BF)

# Sharpness row (#119, only with feature_sharp_off): Pin Hole III's dropped Add-Effect state 0x18b
# (stock {0x18b, 4, 169, 54, 41, 0}) becomes a 5-value popup on sid 877 (feature_sharp_off re-points
# its storage to 0xF5F1 idx 10 and its validator to [0..4]).
SID_SHARP = 877
SHARP_STATE = 0x18B
SHARP_LABEL = 0x76                   # unused popup id
SHARP_STR = 0x7F290004
SHARP_CAMERA = 0x7F2A0004
SHARP_VAL_STRS = (SPLIT_LOOK, SPLIT_OFF, SPLIT_LOW, SPLIT_MED, SHARP_CAMERA)
# Border row (#144, only with feature_border): Diorama II's dropped Add-Effect state 0x18c
# (stock {0x18c, 4, 0xaa, 54, 0x2a, 0}) becomes an 11-value popup on sid 878 (0=Off, 1..5=-1..-5, 6..10=+5..+1).
SID_BORDER = 878
BORDER_STATE = 0x18C
BORDER_LABEL = 0x77                  # unused popup id
BORDER_STR = 0x7F2B0004
BORDER_VAL_ENTRIES = (
    (0, SPLIT_OFF),
    (10, 0x7F2C0004), (9, 0x7F2D0004), (8, 0x7F2E0004), (7, 0x7F2F0004), (6, 0x7F300004),
    (1, 0x7F310004), (2, 0x7F320004), (3, 0x7F330004), (4, 0x7F340004), (5, 0x7F350004),
)
SB_BORDER_VAL_ENTRIES = (
    (0, 0x7F360004),
    (10, 0x7F2C0004), (9, 0x7F2D0004), (8, 0x7F2E0004), (7, 0x7F2F0004), (6, 0x7F300004),
    (1, 0x7F310004), (2, 0x7F320004), (3, 0x7F330004), (4, 0x7F340004), (5, 0x7F350004),
)
# Noise Filter row (#146, only with feature_nf_look): an ART's dropped Add-Effect state 0x18d (stock
# {0x18d, 4, 0xab, 54, 0x2b, 0}) becomes a 5-value popup on sid 879 (feature_nf_look re-points its storage to
# 0xF5F1 idx 12 and its validator to [0..4]). Submenu row only (no sidebar row).
SID_NF = 879
NF_STATE = 0x18D
NF_LABEL = 0x78                      # unused popup id
NF_STR = 0x7FF00004
NF_STD = 0x7FF10004
NF_VAL_STRS = (SPLIT_LOOK, SPLIT_OFF, SPLIT_LOW, NF_STD, SHARP_CAMERA)
# Extra ART sidebar rows (5..), layout v2 / --border builds (docs/art_sidebar_rows.md). Icon ids resolve through the sprite map that
# feature_art_atlas extends; it also paints the tiles. Value tiles are shared between rows.
SID_TBL = 0x604D8814
SB_XSTR_FIRST = 0x7F37               # generated banner strings ("Glow: Bloom", ...)
UX_SPILL_AT = 0x61227610             # #146: free Sec 6 ext window 0x61227610..0x61227800 (496 B), nf_look builds only
UX_SPILL_LIMIT = 0x61227800
SB_XROW_LIMIT = 0x61224000           # feature_art_atlas icon data starts here in extended-sidebar builds
HUE_NAMES = ("Yellow", "Orange", "Orange-red", "Red", "Magenta", "Violet", "Blue", "Blue-cyan", "Cyan", "Green-cyan",
             "Green", "Yellow-green")
ICO_LOOK, ICO_OFF, ICO_LOW, ICO_MED, ICO_HIGH = ((0x83 + i, 0x6F + i) for i in range(5))   # (h_sel, h_unsel), Halation
ICO_BLOOM, ICO_WHITE, ICO_BLACK, ICO_BLOOMP, ICO_CLAR = ((0x7E + i, 0x6A + i) for i in range(5))
ICO_T1, ICO_T2, ICO_T3, ICO_CAMERA = ((0x1A9 + i, 0x1A5 + i) for i in range(4))
ICO_AMT = (ICO_LOOK, ICO_OFF, ICO_LOW, ICO_MED, ICO_HIGH)
ICO_TINT = (ICO_LOOK, ICO_OFF, ICO_T1, ICO_T2, ICO_T3)
AMT_NAMES = ("Look", "Off", "Low", "Med", "High")


STRIP_SEL, STRIP_BORDER = 12, 23     # strip = value, value + 12 (selected), 23 + stored Border value
V_LOOK, V_OFF, V_LOW, V_MED, V_HIGH, V_BLOOM, V_BLOOMP, V_CLAR, V_T1, V_T2, V_T3, V_CAMERA = range(12)


def sb_icon(name_id: int, strip: int) -> int:
    """Composite sidebar icon id, split again by ux_sb_draw_pair."""
    assert 0 < name_id < 442 and 0 <= strip < 34
    return 0x8000 | strip << 9 | name_id


def extra_sidebar_rows(presets: list[int], sharp_row: bool, border_row: bool = True) -> list[tuple]:
    """(sid, name, value names or None for Border, (h_sel, h_unsel) per stored value, v_sel name id, v_unsel name id, value strips) per extra row."""
    tints = ("Look", "Off") + tuple(HUE_NAMES[h] for h in presets)
    AMT_V = (V_LOOK, V_OFF, V_LOW, V_MED, V_HIGH)
    TINT_V = (V_LOOK, V_OFF, V_T1, V_T2, V_T3)
    rows = [
        (SID_GLOW, "Glow", ("Look", "Off", "Bloom", "Bloom+", "Clarity"),
         (ICO_LOOK, ICO_OFF, ICO_BLOOM, ICO_BLOOMP, ICO_CLAR), 0x59, 0x24, (V_LOOK, V_OFF, V_BLOOM, V_BLOOMP, V_CLAR)),
        (SID_SH_TINT, "Shadow Tint", tints, ICO_TINT, 0x5A, 0x25, TINT_V),
        (SID_SH_AMT, "Shadow Amount", AMT_NAMES, ICO_AMT, 0x1A1, 0x26, AMT_V),
        (SID_HL_TINT, "Highlight Tint", tints, ICO_TINT, 0x1A2, 0x27, TINT_V),
        (SID_HL_AMT, "Highlight Amount", AMT_NAMES, ICO_AMT, 0x1A3, 0x28, AMT_V),
    ]
    if sharp_row:
        rows.append((SID_SHARP, "Sharpness", ("Look", "Off", "Low", "Med", "Camera"),
                     (ICO_LOOK, ICO_OFF, ICO_LOW, ICO_MED, ICO_CAMERA), 0x1A4, 0x1A0, (V_LOOK, V_OFF, V_LOW, V_MED, V_CAMERA)))
    if border_row:
        rows.append((SID_BORDER, "Border", None, (ICO_OFF,) + (ICO_BLACK,) * 5 + (ICO_WHITE,) * 5,
                     0x56, None, (V_OFF,) + tuple(range(1, 11))))
    return rows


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
    sharp_row = "feature_sharp_off" in selected       # #119
    border_row = "feature_border" in selected         # #144
    nf_row = "feature_nf_look" in selected            # #146
    spill = bytearray()

    def spill_put(data: bytes) -> int:
        """Place data in the main menu blob, or (nf_look builds only) first in the 496 B spill window when it fits.
        Without nf_look the layout is byte-identical to before (everything in menu_blob)."""
        if nf_row:
            off = (len(spill) + 3) & ~3
            if UX_SPILL_AT + off + len(data) <= UX_SPILL_LIMIT:
                spill.extend(b"\xff" * (off - len(spill)))
                spill.extend(data)
                return UX_SPILL_AT + off
        addr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob.extend(data)
        return addr
    ext_sb = (helpers.get("layout") == "v2") or border_row  # #150: extended scrolling sidebar independent of borders
    appended_sids = APPENDED_SIDS + ((SID_SHARP,) if sharp_row else ()) + ((SID_BORDER,) if border_row else ()) + ((SID_NF,) if nf_row else ())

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
    sb_xrows_ptr, sb_nrows = 0, 5
    sb_xstr_ptrs_addr, sb_xstr_cnt = 0, 0
    if ext_sb:
        recs = b""
        next_id = SB_XSTR_FIRST
        sb_xstr_addrs = []
        for sid, name, values, icons, v_sel, v_unsel, strips in extra_sidebar_rows(presets, sharp_row, border_row):
            if values is None:
                labels = SB_BORDER_VAL_ENTRIES
            else:
                labels = []
                for val, vname in enumerate(values):
                    text = f"{name}: {vname}"
                    if len(menu_blob) & 1:
                        menu_blob.append(0xFF)
                    sb_xstr_addrs.append(UX_MENU_DATA_AT + len(menu_blob))
                    menu_blob += text.encode("utf-16le") + b"\x00\x00"
                    labels.append((val, next_id << 16 | 0x0004))
                    next_id += 1
            assert len(labels) == len(icons)
            while len(menu_blob) & 3:
                menu_blob.append(0xFF)
            lbl_ptr = UX_MENU_DATA_AT + len(menu_blob)
            for val_stored, strw in labels:
                menu_blob += struct.pack("<3I", val_stored, strw, SB_LBL_EMPTY_STR)
            ico_ptr = UX_MENU_DATA_AT + len(menu_blob)
            for val, (h_sel, h_unsel) in enumerate(icons):
                st = strips[val]
                sel = sb_icon(v_sel, STRIP_BORDER + st if sid == SID_BORDER and val else STRIP_SEL + st)
                # Border is the last row: always selected while visible, v_unsel is never read
                menu_blob += struct.pack("<4H", sel, h_sel, h_unsel, sb_icon(v_unsel, st) if v_unsel else sel)
            recs += struct.pack("<2H3I", sid, len(icons), lbl_ptr, ico_ptr, 0)
        while len(menu_blob) & 3:
            menu_blob.append(0xFF)
        sb_xstr_ptrs_addr = UX_MENU_DATA_AT + len(menu_blob)
        sb_xstr_cnt = len(sb_xstr_addrs)
        menu_blob += struct.pack(f"<{sb_xstr_cnt}I", *sb_xstr_addrs)
        sb_xrows_ptr = UX_MENU_DATA_AT + len(menu_blob)
        sb_nrows = 5 + len(recs) // 16
        menu_blob += recs

    # Button Function action labels (feature_btn_fn/labels.py): a dense u32 pointer array in id order, then the UTF-16LE
    # strings. In the Section 1 extension (btn_fn requires it; copied first): the menu-data window has no room for them.
    bf_ptrs_addr, bf_cnt, bf_first, bf_blob = 0, 0, 0, b""
    if "feature_btn_fn" in selected:
        spec = importlib.util.spec_from_file_location("bf_labels", Path(__file__).resolve().parent.parent / "feature_btn_fn" / "labels.py")
        bf = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bf)
        bf_first, texts = bf.BF_XSTR_FIRST, bf.strings(bool(set(helpers.get("selected_modules", ())) & {"feature_boot_refresh", "feature_scp_toggle", "feature_selftest", "feature_myset_recall"}),
                                               "feature_menu_a2" in helpers.get("selected_modules", ()),
                                               "feature_live_info" in helpers.get("selected_modules", ()))
        bf_cnt = len(texts)
        if SB_XSTR_FIRST + sb_xstr_cnt > bf_first or bf_first + bf_cnt > 0x7FF0:
            raise RuntimeError(f"feature_art_ux: Button Function string ids {bf_first:#x}+{bf_cnt} collide "
                               f"(sidebar ends {SB_XSTR_FIRST + sb_xstr_cnt:#x}, next used id 0x7ff0)")
        alloc = helpers.get("reloc1")
        if alloc is None:
            raise RuntimeError("feature_art_ux: Button Function labels need feature_sec1_ext and layout v2")
        encoded = [t.encode("utf-16le") + b"\x00\x00" for t in texts]
        size = 4 * bf_cnt + sum(map(len, encoded))
        bf_ptrs_addr = alloc.allocate("feature_art_ux button labels", size, align=4)
        addr = bf_ptrs_addr + 4 * bf_cnt
        for e in encoded:
            bf_blob += struct.pack("<I", addr)
            addr += len(e)
        bf_blob += b"".join(encoded)

    # LV SCP Film Sim full-tile UTF-16LE value labels + 4-entry descriptor table (in UX_MENU_DATA_AT)
    # (sp_off, cursor, style_off_from_d3, prop_key, prop_idx, labels)
    scp_tile_specs = [
        (28, 17, 555, PROP_HAL_KEY, 3, ("Gl:Look", "Gl:Off", "Gl:Blm", "Gl:Blm+", "Gl:Clr")),
        (
            (20, 18, 603, 0xF5F1, 11, (
                "Bd:Off", "Bd:-1", "Bd:-2", "Bd:-3", "Bd:-4", "Bd:-5",
                "Bd:+5", "Bd:+4", "Bd:+3", "Bd:+2", "Bd:+1",
            ))
            if border_row else
            (20, 18, 603, PROP_HAL_KEY, 2, ("HC:Look", "HC:Red", "HC:Amb", "HC:Wrm", "HC:Blu"))
        ),
        (92, 19, 675, PROP_GRAIN_KEY, 0, ("Gr:Look", "Gr:Off", "Gr:Low", "Gr:Med", "Gr:High")),
        (88, 20, 699, PROP_HAL_KEY, 0, ("Ha:Look", "Ha:Off", "Ha:Low", "Ha:Med", "Ha:High")),
    ]
    scp_tile_descs = []
    for sp_off, cursor, style_off, pkey, pidx, labels in scp_tile_specs:
        ptrs = []
        for text in labels:
            if len(menu_blob) & 1:
                menu_blob.append(0xFF)
            ptrs.append(UX_MENU_DATA_AT + len(menu_blob))
            menu_blob += text.encode("utf-16le") + b"\x00\x00"
        while len(menu_blob) & 3:
            menu_blob.append(0xFF)
        tbl_ptr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob += struct.pack(f"<{len(ptrs)}I", *ptrs)
        scp_tile_descs.append((sp_off, cursor, pkey, pidx, len(labels) - 1, style_off, tbl_ptr))
    while len(menu_blob) & 3:
        menu_blob.append(0xFF)
    scp_tile_desc_ptr = UX_MENU_DATA_AT + len(menu_blob)
    for sp_off, cursor, pkey, pidx, max_val, style_off, tbl_ptr in scp_tile_descs:
        menu_blob += struct.pack("<BBHBBHI", sp_off, cursor, pkey, pidx, max_val, style_off, tbl_ptr)

    # 64 B writable UTF-16LE buffer for 0x0913 ("@A042@Color: " + up to 15-char look + NUL <= 58 B)
    while len(menu_blob) & 3:
        menu_blob.append(0xFF)
    cc_menu_buf = UX_MENU_DATA_AT + len(menu_blob)
    menu_blob += b"\x00" * 64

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
        "E140_CC_MENU_BUF": cc_menu_buf,
        "E140_PROP_GRAIN_KEY": PROP_GRAIN_KEY,
        "E140_PROP_HAL_KEY": PROP_HAL_KEY,
        "E140_C11_RET": C11_RET,
        "E140_SETTINGS_MGR": SETTINGS_MGR,
        "E140_SB_ROWS_CHK_DT": 0x60DE29B4,
        "E140_SB_ROWS_FIVE": 0x60DE29B8,
        "E140_SB_ROWS_STORE": 0x60DE29C6,
        "E140_SB_ROW_DONE": 0x60D5EA26,
        "E140_SB_ROW_FALLBACK": 0x60D5EA1E,
        "E140_SB_ROW2_RESUME": 0x60D5E8A2,
        "E140_SB_ROW3_RESUME": 0x60D5E92A,
        "E140_SB_ROW4_RESUME": 0x60D5E99D,
        "E140_SB_ICON2_RESUME": 0x60D5A4AF,
        "E140_SB_ICON3_RESUME": 0x60D5A522,
        "E140_SB_ICON4_RESUME": 0x60D5A59D,
        "E140_SB_LBL_ROW2": sb_row2_desc,
        "E140_SB_LBL_ROW3": sb_row3_desc,
        "E140_SB_LBL_ROW4": sb_row4_desc,
        "E140_SB_XROWS": sb_xrows_ptr,
        "SB_NROWS": sb_nrows,
        "SB_XSTR_FIRST": SB_XSTR_FIRST,
        "SB_XSTR_CNT": sb_xstr_cnt,
        "E140_SB_XSTR_PTRS": sb_xstr_ptrs_addr,
        "ENABLE_BF_XSTR": int(bf_cnt > 0),
        "BF_XSTR_FIRST": bf_first,
        "BF_XSTR_CNT": bf_cnt,
        "E140_BF_XSTR_PTRS": bf_ptrs_addr,
        "E140_SID_TBL": SID_TBL,
        "E140_C3D_DRAW_SPRITE": C3D_DRAW_SPRITE,
        "E140_SB_DRAW_FIRST_RESUME": SB_DRAW_FIRST_SITE + 5,
        "E140_SB_DRAW_NEXT_RESUME": SB_DRAW_NEXT_SITE + 5,
        "SB_STRIP_ID_BASE": SB_STRIP_ID_BASE,
        "E140_SB_VIEWER_INIT": SB_VIEWER_INIT,
        "E140_SB_LBLS_RESUME": 0x60D59D9E,
        "E140_SB_VSCROLL_THREE": 0x60D5A5F4,
        "E140_SB_VSCROLL_FIVE": 0x60D5A613,
        "E140_SB_ROW2_CNT_RESUME": 0x60D5A312,
        "E140_SB_UPD_ROW4": 0x60D5A320,
        "E140_SB_UPD_DEF": 0x60D5A32C,
        "E140_SB_UPD_DONE": 0x60D5A332,
        "E140_SB_TOUCH_DOWN": 0x60D5E745,
        "E140_SB_TOUCH_UP_OR_EQ": 0x60D5E750,
        "E140_SB_HORIZ_FLAG": SB_HORIZ_FLAG,
        "E140_DISP_PUBLISH": DISP_PUBLISH,
        "E140_LABEL_BY_VALUE": LABEL_BY_VALUE,
        "E140_ICON_TBL_PTR": ICON_TBL_PTR,
        "E140_OSD_ICON_RESUME": OSD_ICON_DRAW_RESUME,
        "E140_OSD_RECT_ORIGIN": OSD_RECT_ORIGIN,
        "E140_OSD_RECT_CLIP": OSD_RECT_CLIP,
        "E140_GUI_SET_VISIBLE": GUI_SET_VISIBLE,
        "E140_GUI_SET_ICON": GUI_SET_ICON,
        "E140_GUI_SEL_ICON": GUI_SEL_ICON,
        "E140_SCP_ICON_STYLE": SCP_ICON_STYLE,
        "E140_FW_TEXT_SETTER": FW_TEXT_SETTER,
        "E140_GUI_SET_TEXT_STYLE": GUI_SET_TEXT_STYLE,
        "E140_SCP_RENDER_RET": SCP_RENDER_RET,
        "E140_SCP_TILE_DESC": scp_tile_desc_ptr,
        "E140_SCP_SHOW_RESUME": SCP_PM_SHOW_SITE + 7,
        "E140_SCP_RECT_RESUME": SCP_PM_RECT_SITE + 7,
        "E140_SCP_SIDS_RESUME": SCP_SIDS_SITE + 7,
        "E140_SCP_HDR_RESUME": SCP_HDR_SITE + 7,
        "E140_SCP_PICKER_RESUME": SCP_PICKER_SITE + 7,
        "E140_GROUP_STATE_LOOKUP": GROUP_STATE_LOOKUP,
        "E140_SCREEN_BUILD": SCREEN_BUILD,
        "E140_UI_MALLOC": UI_MALLOC,
        "E140_PROP_PICMODE_KEY": PROP_PICMODE_KEY,
        "ENABLE_GRAIN": int("feature_grain" in selected),
        "ENABLE_HALATION_CPU": int("feature_halation_cpu" in selected),
        "ENABLE_BORDER": int(border_row),
        "ENABLE_NF_LOOK": int(nf_row),
        "ENABLE_PLAY_NAME": int("feature_play_name" in selected),   # docs/v0.5.2_exif_recipe.md section 8
        "PN_STRID": 0x7FF2,
        "ENABLE_EXT_SB": int(ext_sb),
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

    hook_list = [
        (SB_ROWS_SITE, 6, SB_ROWS_EXPECT, out["ux_art_sb_rows"],
         (f"ART sidebar row count -> ux_art_sb_rows ({sb_nrows} rows)" if ext_sb else "ART sidebar row count 3->5 -> ux_art_sb_rows")),
        (SB_ROW2_SITE, 7, SB_ROW2_EXPECT, out["ux_art_sb_row2"], "ART sidebar row 2 -> sid 461 (ux_art_sb_row2)"),
        (SB_ROW3_SITE, 7, SB_ROW3_EXPECT, out["ux_art_sb_row3"], "ART sidebar row 3 -> sid 463 (ux_art_sb_row3)"),
        (SB_ROW4_SITE, 7, SB_ROW4_EXPECT, out["ux_art_sb_row4"], "ART sidebar row 4 -> sid 889 (ux_art_sb_row4)"),
        (SB_ICON2_SITE, 10, SB_ICON2_EXPECT, out["ux_art_sb_icon2"], "ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2)"),
        (SB_ICON3_SITE, 10, SB_ICON3_EXPECT, out["ux_art_sb_icon3"], "ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3)"),
        (SB_ICON4_SITE, 10, SB_ICON4_EXPECT, out["ux_art_sb_icon4"], "ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4)"),
        (SB_LBLS_SITE, 5, SB_LBLS_EXPECT, out["ux_art_sb_lbls"], "ART viewer row2/3/4 option labels -> ux_art_sb_lbls"),
        (OSD_ICON_DRAW_SITE, 7, OSD_ICON_DRAW_EXPECT, out["osd_icon_hook"], "Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook"),
        (SCP_PM_TAG_SITE, 7, SCP_PM_TAG_EXPECT, out["scp_pm_tag_hook"], "LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook)"),
        (SCP_PM_SHOW_SITE, 7, SCP_PM_SHOW_EXPECT, out["scp_pm_show_hook"], "LV SCP Picture Mode tile + Film Sim tiles 17..20 full-tile text (scp_pm_show_hook)"),
        (SCP_PM_RECT_SITE, 7, SCP_PM_RECT_EXPECT, out["scp_pm_rect_hook"], "LV SCP Picture Mode tile: restore widgets 202 & 179 stock rects (scp_pm_rect_hook)"),
        (SCP_SIDS_SITE, 7, SCP_SIDS_EXPECT, out["scp_sids_hook"], "LV SCP dynamic SIDs 17..20 -> Film Sim Glow/Border|HaloColor/Grain/Halation (scp_sids_hook)"),
        (SCP_HDR_SITE, 7, SCP_HDR_EXPECT, out["scp_hdr_hook"], "LV SCP top header bar titles for Film Sim tiles 17..20 (scp_hdr_hook)"),
        (SCP_PICKER_SITE, 7, SCP_PICKER_EXPECT, out["scp_picker_hook"], "LV SCP OK picker for Film Sim tiles 17..20 -> viewer=0x19 popup (scp_picker_hook)"),
    ]
    if ext_sb:
        hook_list.extend([
            (SB_ROW5_SITE, 10, SB_ROW5_EXPECT, out["ux_art_sb_row5"], "ART sidebar rows 5.. -> sid from the row table (ux_art_sb_row5)"),
            (SB_VSCROLL_SITE, 5, SB_VSCROLL_EXPECT, out["ux_art_sb_vscroll"], "ART sidebar virtual scroll viewport [row-4..row] (ux_art_sb_vscroll)"),
            (SB_ROW2_CNT_SITE, 6, SB_ROW2_CNT_EXPECT, out["ux_art_sb_row2_cnt"], "ART sidebar row 2 disp_info+49 clamp <= 5 (ux_art_sb_row2_cnt)"),
            (SB_ROW5_UPD_SITE, 10, SB_ROW5_UPD_EXPECT, out["ux_art_sb_row5_upd"], "ART sidebar rows 5.. option strip & banner (ux_art_sb_row5_upd)"),
            (SB_DRAW_FIRST_SITE, 5, SB_DRAW_FIRST_EXPECT, out["ux_sb_draw_first"], "ART sidebar icon draw, slot 0: name card + value strip (ux_sb_draw_first)"),
            (SB_DRAW_NEXT_SITE, 5, SB_DRAW_NEXT_EXPECT, out["ux_sb_draw_next"], "ART sidebar icon draw, slots 1..4: name card + value strip (ux_sb_draw_next)"),
            (SB_TOUCH_VROW_SITE, 5, SB_TOUCH_VROW_EXPECT, out["ux_art_sb_touch_vrow"], "ART sidebar touch slot remap when row>=5 (ux_art_sb_touch_vrow)"),
        ])
    for h_site, h_len, h_exp, h_tgt, h_why in hook_list:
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
    item_list_cache: dict[bytes, int] = {}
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
        sharp_item = b""
        if sharp_row:
            sharp_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
            for val_idx, strw in enumerate(SHARP_VAL_STRS):
                menu_blob += struct.pack("<3I", val_idx, strw, empty_str_ptr)
            sharp_item = struct.pack("<9I", SID_SHARP, SHARP_STR, empty_str_ptr, sharp_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        border_item = b""
        if border_row:
            border_vals_ptr = UX_MENU_DATA_AT + len(menu_blob)
            for val_stored, strw in BORDER_VAL_ENTRIES:
                menu_blob += struct.pack("<3I", val_stored, strw, empty_str_ptr)
            border_item = struct.pack("<9I", SID_BORDER, BORDER_STR, empty_str_ptr, border_vals_ptr, 11, 0, empty_str_ptr, 0, 0)

        nf_item = b""
        if nf_row:
            nf_vals_ptr = spill_put(b"".join(struct.pack("<3I", i, w, empty_str_ptr) for i, w in enumerate(NF_VAL_STRS)))
            nf_item = struct.pack("<9I", SID_NF, NF_STR, empty_str_ptr, nf_vals_ptr, 5, 0, empty_str_ptr, 0, 0)

        grain_item = struct.pack("<9I", SID_GRAIN, 0x02490004, empty_str_ptr, grain_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hal_item = struct.pack("<9I", SID_HALATION, 0x024A0004, empty_str_ptr, hal_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hcol_item = struct.pack("<9I", SID_HAL_COLOR, 0x7F000004, empty_str_ptr, hcol_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        sh_tint_item = struct.pack("<9I", SID_SH_TINT, SH_TINT_STR, empty_str_ptr, sh_tint_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        sh_amt_item = struct.pack("<9I", SID_SH_AMT, SH_AMT_STR, empty_str_ptr, sh_amt_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hl_tint_item = struct.pack("<9I", SID_HL_TINT, HL_TINT_STR, empty_str_ptr, hl_tint_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        hl_amt_item = struct.pack("<9I", SID_HL_AMT, HL_AMT_STR, empty_str_ptr, hl_amt_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        glow_item = struct.pack("<9I", SID_GLOW, GLOW_STR, empty_str_ptr, glow_vals_ptr, 5, 0, empty_str_ptr, 0, 0)
        appended_items = grain_item + hal_item + hcol_item + sh_tint_item + sh_amt_item + hl_tint_item + hl_amt_item + glow_item + sharp_item + border_item + nf_item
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
            new_n = len(kept) + n_appended
            if new_n > MAX_ART_ITEMS:
                raise RuntimeError(f"{tbl_name}[{idx}] would get {new_n} ART submenu items > {MAX_ART_ITEMS}")
            new_items_ptr = item_list_cache.get(new_items_bytes)   # identical lists share one copy (#119)
            if new_items_ptr is None:
                new_items_ptr = spill_put(new_items_bytes)
                item_list_cache[new_items_bytes] = new_items_ptr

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
            kept_sids = [s for s in raw_sids if s not in DROP_SIDS] + list(appended_sids)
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
            kept_sids = [s for s in raw_sids if s not in DROP_SIDS] + list(appended_sids)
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
    sharp_act = struct.pack("<6I", 1, SID_SHARP, 0, 8, SHARP_STATE, 0) if sharp_row else b""
    border_act = struct.pack("<6I", 1, SID_BORDER, 0, 8, BORDER_STATE, 0) if border_row else b""
    nf_act = struct.pack("<6I", 1, SID_NF, 0, 8, NF_STATE, 0) if nf_row else b""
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
        new_act_bytes = b"".join(kept_acts) + grain_act + hal_act + hcol_act + sh_tint_act + sh_amt_act + hl_tint_act + hl_amt_act + glow_act + sharp_act + border_act + nf_act
        new_cnt = len(kept_acts) + 8 + int(sharp_row) + int(border_row) + int(nf_row)
        cached_act = act_list_cache.get(new_act_bytes)
        if cached_act is None:
            new_ptr = spill_put(new_act_bytes)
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

    # #119 extra popup pages: rewrite a dropped Add-Effect state, relocate the popup descriptor table
    extra_states: list[tuple[int, int, int]] = []
    extra_descs: list[bytes] = []
    if sharp_row:
        while len(menu_blob) & 3:
            menu_blob.append(0xFF)
        popup_sharp_vals = UX_MENU_DATA_AT + len(menu_blob)
        for i, strw in enumerate(SHARP_VAL_STRS):
            menu_blob += struct.pack("<3I", i, strw, POPUP_EMPTY_STR)
        popup_sharp_hdr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob += struct.pack("<2I", SHARP_STR, POPUP_EMPTY_STR)
        glow_w5 = struct.unpack_from("<I", main_dec, GLOW_POPUP_DESC + 20 - E140_MAIN_BASE)[0]
        extra_descs.append(struct.pack("<6I", SHARP_LABEL, popup_sharp_hdr, 5, popup_sharp_vals, popup_empty_help, glow_w5))
        extra_states.append((SHARP_STATE, SID_SHARP, SHARP_LABEL))
    if border_row:
        while len(menu_blob) & 3:
            menu_blob.append(0xFF)
        popup_border_vals = UX_MENU_DATA_AT + len(menu_blob)
        for val_stored, strw in BORDER_VAL_ENTRIES:
            menu_blob += struct.pack("<3I", val_stored, strw, POPUP_EMPTY_STR)
        popup_border_help = UX_MENU_DATA_AT + len(menu_blob)
        for i in range(11):
            menu_blob += struct.pack("<3I", i, 0, POPUP_EMPTY_STR)
        popup_border_hdr = UX_MENU_DATA_AT + len(menu_blob)
        menu_blob += struct.pack("<2I", BORDER_STR, POPUP_EMPTY_STR)
        glow_w5 = struct.unpack_from("<I", main_dec, GLOW_POPUP_DESC + 20 - E140_MAIN_BASE)[0]
        extra_descs.append(struct.pack("<6I", BORDER_LABEL, popup_border_hdr, 11, popup_border_vals, popup_border_help, glow_w5))
        extra_states.append((BORDER_STATE, SID_BORDER, BORDER_LABEL))
    if nf_row:
        while len(menu_blob) & 3:
            menu_blob.append(0xFF)
        popup_nf_vals = spill_put(b"".join(struct.pack("<3I", i, w, POPUP_EMPTY_STR) for i, w in enumerate(NF_VAL_STRS)))
        popup_nf_hdr = spill_put(struct.pack("<2I", NF_STR, POPUP_EMPTY_STR))
        glow_w5 = struct.unpack_from("<I", main_dec, GLOW_POPUP_DESC + 20 - E140_MAIN_BASE)[0]
        extra_descs.append(struct.pack("<6I", NF_LABEL, popup_nf_hdr, 5, popup_nf_vals, popup_empty_help, glow_w5))
        extra_states.append((NF_STATE, SID_NF, NF_LABEL))

    if extra_states:
        g8 = {struct.unpack_from("<I", main_dec, G8_TBL + i * 24 - E140_MAIN_BASE)[0]: G8_TBL + i * 24
              for i in range(G8_N)}
        for state, sid, label in extra_states:
            if state not in FREE_STATES or state not in g8:
                raise RuntimeError(f"feature_art_ux: state {state:#x} is not a spare dropped Add-Effect state")
            ent = g8[state]
            w = struct.unpack_from("<6I", main_dec, ent - E140_MAIN_BASE)
            if w[0] != state or w[1] != 4 or w[3] != 54 or w[5] != 0:
                raise RuntimeError(f"feature_art_ux: state {state:#x} entry {ent:#x} not stock type-4 list: {w}")
            edits.append({
                "kind": "0x100",
                "addr": f"0x{ent:08x}",
                "expect": main_dec[ent - E140_MAIN_BASE:ent - E140_MAIN_BASE + 24].hex(),
                "new": struct.pack("<6I", state, 5, sid, 0x19, label, 0).hex(),
                "why": f"#119 group-8 state {state:#x} (dropped Add-Effect page) -> 5-value popup on sid {sid}, label {label:#x}",
            })
            allowlisted.append((ent, ent + 24))

        tbl_end = POPUP_TBL + POPUP_N * POPUP_ENT
        tbl = bytearray(main_dec[POPUP_TBL - E140_MAIN_BASE:tbl_end - E140_MAIN_BASE])
        ids = [struct.unpack_from("<I", tbl, i * POPUP_ENT)[0] for i in range(POPUP_N)]
        if len(set(ids)) != POPUP_N:
            raise RuntimeError("feature_art_ux: stock popup descriptor ids not unique")
        for e in edits:                       # carry every in-place descriptor edit into the copy
            a = int(e["addr"], 16)
            if POPUP_TBL <= a < tbl_end:
                nb = bytes.fromhex(e["new"])
                if a + len(nb) > tbl_end:
                    raise RuntimeError(f"feature_art_ux: edit {a:#x} straddles the popup table end")
                tbl[a - POPUP_TBL:a - POPUP_TBL + len(nb)] = nb
        extra_descs = extra_descs + helpers.get("popup_extra", [])     # of modules built before this one (feature_high_res)
        for d in extra_descs:
            lab = struct.unpack_from("<I", d, 0)[0]
            if lab in ids:
                raise RuntimeError(f"feature_art_ux: popup label {lab:#x} already used")
            ids.append(lab)
            tbl += d
        n_tot = POPUP_N + len(extra_descs)
        if n_tot > 127 or POPUP_TBL_AT + len(tbl) > POPUP_TBL_LIMIT:
            raise RuntimeError(f"feature_art_ux: relocated popup table too big ({n_tot} entries, {len(tbl)} B)")
        if main_dec[POPUP_TBL_AT - E140_MAIN_BASE:POPUP_TBL_AT - E140_MAIN_BASE + len(tbl)] != b"\xff" * len(tbl):
            raise RuntimeError("feature_art_ux: relocated popup table range is not erased flash")
        base_exp = struct.pack("<I", POPUP_TBL)
        if main_dec[POPUP_BASE_IMM - 2 - E140_MAIN_BASE:POPUP_BASE_IMM + 4 - E140_MAIN_BASE] != b"\xfc\xd2" + base_exp:
            raise RuntimeError("feature_art_ux: popup lookup base `add imm32,a2` not stock")
        if main_dec[POPUP_CNT_IMM - 1 - E140_MAIN_BASE:POPUP_CNT_IMM + 1 - E140_MAIN_BASE] != bytes([0xAA, POPUP_N]):
            raise RuntimeError("feature_art_ux: popup lookup count `cmp 115,d2` not stock")
        edits += [
            {"kind": "0x100", "addr": f"0x{POPUP_TBL_AT:08x}", "expect": "ff" * len(tbl), "new": tbl.hex(),
             "why": f"#119 relocated popup descriptor table ({POPUP_N} stock + {len(extra_descs)} extra, {len(tbl)} B, Sec 6 ext)"},
            {"kind": "0x100", "addr": f"0x{POPUP_BASE_IMM:08x}", "expect": base_exp.hex(),
             "new": struct.pack("<I", POPUP_TBL_AT).hex(), "why": "#119 popup descriptor lookup base -> relocated table"},
            {"kind": "0x100", "addr": f"0x{POPUP_CNT_IMM:08x}", "expect": f"{POPUP_N:02x}",
             "new": f"{n_tot:02x}", "why": f"#119 popup descriptor lookup count {POPUP_N} -> {n_tot}"},
        ]
        allowlisted += [(POPUP_BASE_IMM, POPUP_BASE_IMM + 4), (POPUP_CNT_IMM, POPUP_CNT_IMM + 1)]

    if bf_blob:
        off = bf_ptrs_addr - E140_MAIN_BASE
        if main_dec[off:off + len(bf_blob)] != b"\xff" * len(bf_blob):
            raise RuntimeError("feature_art_ux: Section 1 extension range for the button labels is not free")
        edits.append({
            "kind": "0x100",
            "addr": f"0x{bf_ptrs_addr:08x}",
            "expect": "ff" * len(bf_blob),
            "new": bf_blob.hex(),
            "why": f"feature_art_ux Button Function label strings in the Section 1 extension ({len(bf_blob)} B)",
        })

    menu_limit = SB_XROW_LIMIT if ext_sb else UX_MENU_DATA_LIMIT
    if UX_MENU_DATA_AT + len(menu_blob) > menu_limit:
        raise RuntimeError(
            f"feature_art_ux menu data overflow: {len(menu_blob)} B > {menu_limit - UX_MENU_DATA_AT} B"
        )
    if spill:
        edits.append({
            "kind": "0x100",
            "addr": f"0x{UX_SPILL_AT:08x}",
            "expect": "ff" * len(spill),
            "new": spill.hex(),
            "why": f"feature_art_ux nf_look menu data spill in free Sec 6 ext window ({len(spill)} B of {UX_SPILL_LIMIT - UX_SPILL_AT})",
        })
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
            "ux_glow_read": hex(out["ux_glow_read"]),
            "ux_halo_read": hex(out["ux_halo_read"]),
            "E140_CC_MENU_BUF": hex(cc_menu_buf),
            **({"ux_border_level": hex(out["ux_border_level"])} if "ux_border_level" in out else {}),
            **({k: hex(out[k]) for k in ("ux_art_sb_row5", "ux_art_sb_vscroll", "ux_art_sb_row2_cnt",
                                          "ux_art_sb_row5_upd", "ux_sb_update_row", "ux_art_sb_touch_vrow")
                if k in out}),
        },
    }
