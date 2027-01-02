"""#159 / #158: Delete and SCP buttons assignable in Custom Menu B -> Button Function (v0.5.2, emulator-only).

Design and evidence: port/docs/v0.5.2_buttons.md. Everything is placed in the Section 1 extension (copied first, so
no section gate is needed for the Sec 6 vtable slot):

  1. bf_dispatch (btn_fn.s) wraps ca_dispatch through its vtable slot 0x60f57978;
  2. the Button Function page gets two rows, sids 572 ("Delete") and 573 ("SCP"): stock settings of buttons this body
     lacks, default Off, with stock transitions and picker states. Titles use stock (translated) strings;
  3. both sids offer the 12 values this body offers for REC / Fn (without Preview, which cannot start there), instead of the 28 of other bodies
     (stock shows 44 = REC in another row only while the REC button is not REC itself). All of them have entries in
     the picker's name / help tables (43 rows each, counts in the picker page records), so nothing is read past a table;
  4. the Caduceus actions are also offered on the stock buttons AEL/AFL (47), tele-con (49) and REC (48): same value
     list, name / help / label tables; bf_dispatch acts on their assignable press.
"""
from __future__ import annotations

import importlib.util
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
SLOT = 0x60F57978                  # vtable word -> ca_dispatch
CA_DISPATCH = 0x60CF1535
ROW_LIST = 0x61137458              # {u32 mode 42, u32 list, u32 count}
ROWS_STOCK = [47, 49, 48]
SIDS = (572, 573)
ROWS = ROWS_STOCK + list(SIDS)
VALUES = [3453, 44, 106, 84, 85, 88, 3461, 34, 3474, 568, 426, 3200]     # = stock list of sid 47 / 48 / 49
# Delete / SCP are the virtual keys FN9 / FN10: getKeyState reads 0 for them, so Preview (106, action 27) can never start
# there (port/docs/v0.5.2_peaking_buttons.md, "test9 camera result"). Their validator lists leave it out.
NO_VIRTUAL_KEY = [106]
STILL_ONLY = [106, 84, 3474]       # stock turns these to Off for REC in movie mode (emulator-only, all 12 values walked)
VALUES_REF = 0x604CD5AC            # stock list of sid 48 (REC)
VALIDATORS = {572: (0x604CFF8C, 0x604CD634), 573: (0x604CFF78, 0x604CD5FC)}   # {u16 sid, u16 attr, u32 list, u32 alt, u16 bytes}
TITLES = {572: (828, 2322, (0x611A1474, 0x611AE0AC)),        # "Delete"
          573: (807, 1217, (0x611A1498, 0x611AE0D0))}        # "SCP"
PICKER_TITLES = {572: 0x611B852C, 573: 0x611B8534}         # {u16 4, u16 string id, ..}, used by picker page 13 / 14 only
PICKER_NAMES, PICKER_HELP, PICKER_ROWS = 0x611B8594, 0x611B8864, 43
PAGE_LABELS, PAGE_LABEL_ROWS = (0x6119D254, 0x611A9E8C), 44
PICKER_PAGES = {572: 0x611B8BB0, 573: 0x611B8BCC}   # 28 B {u16 id, u16 names, u16 icons, u16 help, title, names, icons, help, ..}
# Caduceus actions (test 2): value -> (module that must be selected, stock label string id). Values below 0x8000 (u16 settings).
# The stock label ids below are used only without feature_art_ux; with it, the English strings of labels.py (ids 0x7FD0..).
VAL_BORDER, VAL_IR, VAL_LIVE_INFO = 0x7C01, 0x7C05, 0x7C0F
ACTIONS = {0x7C01: ("feature_border", 767),          # Border on/off (sid 878); 767 = "Frame Effect"
           0x7C02: ("feature_movie_log", 636),       # movie Log on/off (sid 111 index 2); 636 = "Flat & Muted"
           0x7C03: ("feature_caduceus", 2122),       # next look; 2122 = "Next" + glyph @A016@
           0x7C04: ("feature_caduceus", 796),        # previous look; 796 = "Back"
           0x7C05: ("feature_ir_swap", 1063),         # IR R/B swap on/off (sid 880); 1063 = "Channel"; needs art_ux
           0x7C0A: ("feature_scp_toggle", 807),       # open / close the SCP (the SCP key's events); 807 = "SCP"
           0x7C0C: ("feature_selftest", 796),         # run the self-test again (every CA state)
           0x7C0D: ("feature_myset_recall", 2122),    # recall the next saved MySet; 2122 = "Next"
           0x7C0F: ("feature_live_info", 807)}        # Live Info on / off (still only)
PICKERS = {
    0x4344: ("Picture Mode", "Open Picture Mode"),
    0x4346: ("Aspect Ratio", "Choose an aspect ratio"),
    0x4347: ("Photo Border", "Choose a photo border"),
}
# Next / previous look: Caduceus ART slot 0..30 -> (sid 111 UI index, variation, variation sid). Same order as
# art_slot_tbl in feature_caduceus/core.s. var 0 = the filter has no variation.
LOOK_FILTERS = [(8, 2, 363), (9, 0, 0), (10, 2, 366), (11, 0, 0), (12, 2, 364), (13, 3, 365), (14, 2, 595), (15, 2, 367),
                (16, 0, 0), (17, 2, 368), (18, 2, 369), (19, 2, 468), (26, 3, 661), (27, 3, 663), (60, 2, 1454), (63, 0, 0)]
LOOK_SLOTS = [(ui, v, sid) for ui, n, sid in LOOK_FILTERS for v in (range(1, n + 1) if n else [0])]
VAR_LISTS = {363: 0x604CE067, 364: 0x604CE069, 365: 0x604CE06B, 366: 0x604CE06E, 367: 0x604CE070, 368: 0x604CE072,
             369: 0x604CE074, 468: 0x604CE076, 595: 0x604CE328, 661: 0x604CE078, 663: 0x604CE07B, 1454: 0x604CE07E}
# feature_myset_recall (#46): stock button values MYSET_1..4 (function rows 3470..3473 -> actions 3..6, stock state
# ShootingFuncDirectMyset); value -> (module, stock label string id "Myset1".."Myset4"; 604..607 hold the same text).
MYSETS = {3470: ("feature_myset_recall", 357), 3471: ("feature_myset_recall", 358),
          3472: ("feature_myset_recall", 359), 3473: ("feature_myset_recall", 360)}
# feature_myset_save (#46): Caduceus actions "save MySet n"; labels = stock "Custom Mode C1".."C4" (no "Save Myset" string).
MYSET_SAVES = {0x7C06 + k: ("feature_myset_save", 2782 + k) for k in range(4)}
# PR #167: stock functions nobody can choose, with a new text and action from their own module. This module owns the value
# lists and picker tables of its five buttons, so it offers them there; feature_lens_corr.value_lists does the other buttons.
# function -> (module, offered on Delete / SCP). Screenshot takes the key events of 47 / 48 / 49 by key code before any screen
# sees them; on Delete / SCP (only with feature_scp_button) only in live view and menus, so Delete still deletes in playback.
SHARED_FNS = {285: ("feature_lens_corr", True), 3265: ("feature_screenshot", False)}
# Stock functions with their stock texts and action, offered nowhere on this body: function -> module. Preset MF (action 39)
# goes with the row Preset MF distance of Custom Menu A2.
STOCK_FNS = {1303: "feature_menu_a2"}
# Next MySet: btn_fixed_action 0x60cc529a (event -> fixed action) calls bf_fixed for its first half; the rest stays stock.
# Stock there: call arrow-key mode?, cmp 1, bne (table loop), mov d3,d0. New: call bf_fixed,[d2],8; mov d0,d2; bra 0x60cc52c5.
FIXED_SITE, FIXED_STOCK, FIXED_JOIN = 0x60CC529C, bytes.fromhex("cdc3068008a001c90b8c"), 0x60CC52C5
# ca_get_key_state: clr d3; call 0x60cc615e (event -> key number). bf_key does both, with the real key for FN9 / FN10.
KEY_SITE, KEY_STOCK, KEY_NUMBER = 0x60CC5DDC, bytes.fromhex("0ccd8103c008"), 0x60CC615E
EVENT_KEYS, EVENT_ROWS, KEY_NUMBERS = 0x60F261AC, 142, {0x01000026: 0x0E, 0x0100008A: 0x15, 0x01000048: 0x17, 0x0100004C: 0x18}   # as in btn_fn.s
EV_TABLE = 0x60F25874                               # 12 x {event, action}
# feature_scp_button. The SCP button: the stock value 3200 opens the panel, so there it gets the name of Toggle SCP, and VAL_NONE is
# its Off; no stored setting changes. Toggle SCP on L-Fn (assignable press, .Lfnkey) and on the arrows (action 22).
VAL_SCPT, VAL_NONE, VAL_OFF = 0x7C0A, 0x7C0E, 3200
SCP_ROW, SCP_ROW_STOCK = 0x60F25B08, (15132, 22, 69)          # function table row of LIVE_GUIDE: its value becomes VAL_SCPT
SCP_SWITCH, SCP_SWITCH_STOCK = 0x60F34ED0 + 4 * 21, 0x60CDC195   # jump table of the button actions: action 22
SCP_PERM, SCP_PERM_STOCK = 0x60F2C560, (22, 3200, 0, 0, 0x60F2B8A8, 21)   # permission record: action, .., check list, count
# Checks before the action: only these states refuse; the SCP button's own handler, run after them, has its own checks. Indexes of
# 0x60f2b19c: photo session, dark frame, preview held, multi-exposure saving, display changing, taking a picture, camera off.
SCP_CHECKS = (0x0E, 0x15, 0x21, 0x3D, 0x3E, 0x3F, 0x40)
SCP_LIST_ENTRY = (VAL_SCPT, (218, 219, 220))                  # feature_lens_corr.value_lists: settings 56 (L-Fn), 51, 53 (arrows)
# their picker page record, page id and row records (2 trees): stock tables, now ours (they have the row of VAL_SCPT)
SCP_PAGES = {56: (0x611B8C58, 5, (0x611A1600, 0x611AE238)), 51: (0x611B8C04, 4, (0x611A14E0, 0x611AE118)),
             53: (0x611B8BE8, 3, (0x611A14BC, 0x611AE0F4))}
FN_KEY_LFN = (0x01000058, 56)
FN_TABLE, FN_ROWS = 0x60F25A24, 55                  # {u16? value, ..} 12 B rows: Caduceus values must not be stock functions
# AEL/AFL, tele-con and REC (stock sids) take the Caduceus actions too:
# sid -> (validator record, stock value list = VALUES, picker page record, page id, row records (2 trees), stock title id)
FN_SIDS = {47: (0x604CFF28, 0x604CD57C, 0x611B8B5C, 10, (0x611A13E4, 0x611AE01C), 1267),
           49: (0x604CFF3C, 0x604CD594, 0x611B8B78, 11, (0x611A1408, 0x611AE040), 3602),
           48: (0x604CFF50, 0x604CD5AC, 0x611B8B40, 2, (0x611A142C, 0x611AE064), 379)}
FN_KEYS = [(0x0100002E, 47), (0x01000006, 48), (0x01000032, 49)]   # original event of an assignable press -> sid
# sid 789 "Shutter Function" row (only with feature_movie_s2; stock meaning 0 = photo, 1 = shutter records). The record
# is copied over the never row-listed sid 1269 record, and the unused transition 15 of the page is retargeted to it and
# to the dormant stock picker state 326 (port/docs/v0.5.2_shutter_menu.md sections 4, 7-9).
SID_SHUTTER = 789
SHUT_REC = {0x611A09BC: 0x611A15DC, 0x611AD5F4: 0x611AE214}      # stock 789 record -> 1269 donor slot (2 trees)
SHUT_DONOR_LABELS = {0x611A15DC: 0x6119D254, 0x611AE214: 0x611A9E8C}
SHUT_LABELS = {0x611A09BC: 0x6119B678, 0x611AD5F4: 0x611A8238}   # 789 record -> value label table {0, 1}, 12 B rows
SHUT_TRANS, SHUT_STATE = 0x6112DE14, 0x6117F454                  # {1, sid, 0, group 8, state, 0}; {state, 5, sid, 25, page, 0}
TRANS_CNL = ((0x61132F2C, 0x2F), (0x61132F50, 0xA5))             # page 42 CNL records: transition list + count
SHUT_PAGE = 0x611BDBC8                                           # kind-25 picker page 75
SHUT_TITLE, SHUT_NAMES, SHUT_HELP = 0x611BB638, 0x611BB658, 0x611BB6D0


# Live view publishes its icon record (topic 42, 96 B, u16 mode icon first) only when this compare finds a change.
MEMCMP, LV_CMP_SITE = 0x600DADEB, 0x60E207C0
LV_CMP_STOCK = bytes.fromhex("dd2ba62bff2004")                    # call MEMCMP,[a2],4
LV_CMP_AROUND = bytes.fromhex("fcdcf0d746625d108060") + LV_CMP_STOCK + bytes.fromhex("a000c90f")
ART_DIAL_ROWS = 0x61137EDC                         # stock ART dial list: 31 rows {filter code, -, variation sid or 3200, value}

# Toggle SCP: the CA state lists ({u32 state, u32 table, u32 rows}, table rows {event, sendkey, flag, handler}).
STATE_AREA = (0x60F20000, 0x60F60000)
EV_SCP = 0x0100008A
PLAYBACK_STATES = (0x3000, 0x4003)                 # they have an SCP row too, but Delete must keep erasing there


def scp_states(main_dec: bytes, base: int) -> list:
    """CA states whose stock event table has an SCP-key row, without playback."""
    lo, hi = STATE_AREA
    found = set()
    for a in range(lo, hi - 12, 4):
        state, table, n = struct.unpack_from("<III", main_dec, a - base)
        if not (0x1000 <= state < 0x8000 and lo <= table < hi and table % 4 == 0 and 0 < n < 512):
            continue
        rows = list(struct.iter_unpack("<4I", main_dec[table - base:table - base + 16 * n]))
        if not all(0x01000000 <= r[0] < 0x20000000 and (r[3] == 0 or r[3] >> 24 == 0x60) for r in rows):
            continue
        if any(r[0] == EV_SCP for r in rows):
            found.add(state)
    if not {0x5100, 0x5300, 0x5307, 0x5704, *PLAYBACK_STATES} <= found:
        raise RuntimeError(f"feature_btn_fn: CA state tables are not stock: {sorted(map(hex, found))}")
    # only the shooting states 0x5xxx: 0x200a (has a DELETE_ON row) and 0x6008 are unidentified, so they keep the
    # old behaviour (coordinator call, test15)
    return sorted(s for s in found - set(PLAYBACK_STATES) if 0x5000 <= s < 0x6000)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_btn_fn: needs feature_sec1_ext and layout v2")
    if "feature_sd_loader" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_btn_fn: needs feature_sd_loader (latch in state block P)")
    ram = cfg["ram_slots"]
    selected = set(helpers.get("selected_modules", ()))
    actions = {v: a for v, a in ACTIONS.items()
               if a[0] in selected and (v != VAL_IR or "feature_art_ux" in selected)}
    pickers = {value: text for value, text in PICKERS.items()
               if "feature_button_picture_mode" in selected
               and (value != 0x4347 or "feature_border" in selected)}
    actions.update({value: ("feature_button_picture_mode", 0) for value in pickers})
    shutter = "feature_movie_s2" in selected
    mysets = MYSETS if "feature_myset_recall" in selected else {}
    saves = MYSET_SAVES if "feature_myset_save" in selected else {}
    if saves and not mysets:
        raise RuntimeError("feature_btn_fn: feature_myset_save needs feature_myset_recall")
    scpb = "feature_scp_button" in selected
    if scpb and "feature_scp_toggle" not in selected:
        raise RuntimeError("feature_btn_fn: feature_scp_button needs feature_scp_toggle")
    shared = {v: (m, on_del or scpb) for v, (m, on_del) in SHARED_FNS.items() if m in selected}
    more = [v for v, m in STOCK_FNS.items() if m in selected]
    texts = {v: helpers["load_module"](mod) for v, (mod, _d) in shared.items()}      # .LABEL, .HELP
    still_only = STILL_ONLY + [v for v in (VAL_BORDER, VAL_IR, VAL_LIVE_INFO) if v in actions] + list(saves) + list(pickers)
    if scpb and 3265 in shared:
        still_only.append(3265)        # movie standby: Delete and SCP keep their job, as the key hook leaves them alone there

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    def need(a, want, what):
        if stock(a, len(want)) != want:
            raise RuntimeError(f"feature_btn_fn: {what} at {a:#x} is not stock: {stock(a, len(want)).hex()}")

    need(SLOT, struct.pack("<I", CA_DISPATCH), "ca_dispatch slot")
    rl = struct.unpack("<III", stock(ROW_LIST, 12))
    if rl[0] != 42 or rl[2] != 3 or stock(rl[1], 6) != struct.pack("<3H", *ROWS_STOCK):
        raise RuntimeError("feature_btn_fn: Button Function row list is not stock")
    vals = struct.pack(f"<{len(VALUES)}H", *VALUES)
    need(VALUES_REF, vals, "REC value list")
    fn_vals = {struct.unpack("<I", stock(FN_TABLE + 12 * i, 4))[0] & 0xFFFF for i in range(FN_ROWS)}
    stock_collisions = fn_vals & (set(ACTIONS) | set(PICKERS) | set(MYSET_SAVES) | {VAL_NONE})
    if stock_collisions:
        raise RuntimeError(f"feature_btn_fn: action values {stock_collisions} are stock function values")
    for t in (PICKER_NAMES, PICKER_HELP):
        have = {struct.unpack("<I", stock(t + 12 * i, 4))[0] for i in range(PICKER_ROWS)}
        if not set(VALUES) | set(more) <= have:
            raise RuntimeError(f"feature_btn_fn: picker table {t:#x} lacks {set(VALUES) - have}")
    for t in PAGE_LABELS:
        have = {struct.unpack("<I", stock(t + 12 * i, 4))[0] for i in range(PAGE_LABEL_ROWS)}
        if not set(VALUES) | set(more) <= have:
            raise RuntimeError(f"feature_btn_fn: page label table {t:#x} lacks {set(VALUES) - have}")

    if not set(mysets) <= fn_vals:
        raise RuntimeError("feature_btn_fn: MySet values are not stock function values")
    assert len(LOOK_SLOTS) == 31
    for _ui, n, sid in LOOK_FILTERS:
        if n:
            need(VAR_LISTS[sid], bytes(range(1, n + 1)), f"variation validator list of sid {sid}")

    # filter code of each slot (sids 280 and 24 while the mode dial is on ART), from the stock ART dial list; same order
    art_rows = [struct.unpack("<4I", stock(ART_DIAL_ROWS + 16 * i, 16)) for i in range(31)]
    if [(r[2], r[3]) for r in art_rows] != [(s, s * 1000 + v) if s else (VAL_OFF, r[0]) for (_u, v, s), r in zip(LOOK_SLOTS, art_rows)]:
        raise RuntimeError("feature_btn_fn: the ART dial list is not stock or not in slot order")
    art_codes = [r[0] for r in art_rows]
    if not all(0 < c < 256 for c in art_codes):
        raise RuntimeError("feature_btn_fn: unexpected ART filter code")

    scp = scp_states(main_dec, base) if "feature_scp_toggle" in selected else []
    refresh = int("feature_boot_refresh" in selected)
    trace_on = "feature_trace" in selected
    # code, zero-terminated value lists, row list: one blob in the Section 1 extension. Read-only: the latch is in P
    # (a store into the image crashed v0.5.2-test1 on the camera; audit_no_image_stores refuses one).
    values = VALUES[:-1] + list(actions) + list(saves) + list(mysets) + more + list(shared) + VALUES[-1:]          # Off stays last
    btn_values = [v for v in values if v not in NO_VIRTUAL_KEY and shared.get(v, (0, True))[1]]          # sids 572 / 573 (bf_values)
    scp_values = [v for v in btn_values if v not in (VAL_SCPT, VAL_OFF)] + [VAL_OFF, VAL_NONE]       # sid 573 with feature_scp_button
    rows = ROWS + ([SID_SHUTTER] if shutter else [])   # 789 stays the last row

    def table(src, n, extra, label, id_col=None):              # stock rows + one 12-byte row per action
        out = bytearray(stock(src, 12 * n))
        tail = stock(src, 12)[8:12]
        for v, (_m, sid_str) in extra.items():
            if id_col is not None and v in label_ids:          # English custom string (art_ux resolves it)
                sid_str = label_ids[v][id_col]
            out += struct.pack("<IHH", v, 4, sid_str) + tail
        if any(struct.unpack("<I", out[i:i + 4])[0] in extra for i in range(0, 12 * n, 12)):
            raise RuntimeError(f"feature_btn_fn: {label} already has an action value")
        # rows of the shared functions: stock rows of this table, now plain text (kind 5) from the blob's own copy
        words, col, named = [], "help" if id_col == 1 else "name", {}
        for i in range(0, len(out), 12):
            v, a, b = struct.unpack("<III", out[i:i + 12])
            words += [str(v), "5", f"bf_text_{col}_{v}"] if v in shared else [str(v), str(a), str(b)]
            if v in pickers:
                words[-2:] = ["5", f"bf_picker_{col}_{v}"]
            named[v] = words[-2:]
        if sum(v in shared for v in struct.unpack(f"<{n * 3}I", bytes(out[:12 * n]))[::3]) != len(shared):
            raise RuntimeError(f"feature_btn_fn: {label} lacks a row of {sorted(shared)}")
        # the SCP button's tables start two rows earlier; the first row of a value counts: 3200 = Toggle SCP, VAL_NONE = the Off row
        front = [str(VAL_OFF), *named[VAL_SCPT], str(VAL_NONE), *named[VAL_OFF]] if scpb else []
        return ",".join(front), ",".join(words)

    labels = {**actions, **saves, **mysets}
    # Custom ids only with feature_art_ux: the stock getter has no bounds check. MySet recall keeps the stock strings.
    spec = importlib.util.spec_from_file_location("bf_labels", HERE / "labels.py")
    bf = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(bf)
    missing = (set(ACTIONS) | set(MYSET_SAVES)) - {v for v, _n, _h in bf.LABELS + bf.EXTRA_LABELS + bf.LIVE_LABELS}
    if missing:
        raise RuntimeError(f"feature_btn_fn: actions without a label in labels.py: {sorted(map(hex, missing))}")
    label_ids = {v: bf.ids(v) for v in (*actions, *saves) if v not in pickers} if "feature_art_ux" in selected else {}
    tables = {}
    if labels or shared:
        tables["bf_names"] = table(PICKER_NAMES, PICKER_ROWS, labels, "picker names", 0)
        tables["bf_help"] = table(PICKER_HELP, PICKER_ROWS, labels, "picker help", 1)
        for k, t in enumerate(PAGE_LABELS):
            tables[f"bf_labels{k}"] = table(t, PAGE_LABEL_ROWS, labels, "page labels", 0)
    tdata = "".join("\n\t.balign 4\n" + (f"\t.global {n}_scp\n{n}_scp:\n\t.long {front}\n" if front else "") + f"\t.global {n}\n{n}:\n\t.long {words}"
                    for n, (front, words) in tables.items())
    tdata += "".join(f'\n\t.balign 4\nbf_text_{col}_{v}:\n\t.asciz "{text.decode("ascii")}"'
                     for v, m in texts.items() for col, text in (("name", m.LABEL), ("help", m.HELP)))
    tdata += "".join(f'\n\t.balign 4\nbf_picker_{col}_{v}:\n\t.asciz "{text}"'
                     for v, names in pickers.items() for col, text in zip(("name", "help"), names))
    data = ("\n\t.balign 4\n\t.global bf_values\nbf_values:\n\t.short "
            + ",".join(map(str, btn_values)) + ",0"
            + ("\n\t.global bf_scp_values\nbf_scp_values:\n\t.short " + ",".join(map(str, scp_values)) + ",0\n\t.balign 4\n"
               "\t.global bf_scp_checks\nbf_scp_checks:\n\t.long " + ",".join(map(str, SCP_CHECKS)) if scpb else "")
            + "\n\t.global bf_fn_values\nbf_fn_values:\n\t.short "
            + ",".join(map(str, values)) + ",0\n\t.global bf_still_only\nbf_still_only:\n\t.short "
            + ",".join(map(str, still_only)) + ",0"
            + ("\n\t.global bf_scp_states\nbf_scp_states:\n\t.short " + ",".join(map(str, scp + [0]))
               if scp else "") + "\n\t.balign 4\n\t.global bf_look_tbl\nbf_look_tbl:\n\t.byte "
            + ",".join(map(str, b"".join(struct.pack("<BBH", *e) for e in LOOK_SLOTS)))
            + "\n\t.global bf_art_codes\nbf_art_codes:\n\t.byte " + ",".join(map(str, art_codes))
            + "\n\t.balign 4\n\t.global bf_fnkeys\nbf_fnkeys:\n\t.long "
            + ",".join(f"{ev},{sid}" for ev, sid in FN_KEYS + [FN_KEY_LFN] * scpb) + ",0\n\t.global bf_actions\nbf_actions:\n\t.short "
            + ",".join(map(str, list(actions) + list(saves) + [0]))
            + "\n\t.balign 4\n\t.global bf_rows\nbf_rows:\n\t.short "
            + ",".join(map(str, rows)) + "\n\t.balign 4\n" + tdata + "\n\t.balign 4\n")
    scpt = int("feature_scp_toggle" in selected)
    stnow = int("feature_selftest" in selected)
    tr_flag = int(trace_on)
    src = f"\t.equ SCPB, {int(scpb)}\n\t.equ TRACE, {tr_flag}\n\t.equ LIVEINFO, {int('feature_live_info' in selected)}\n\t.equ STNOW, {stnow}\n\t.equ SCPT, {scpt}\n\t.equ BOOT_REFRESH, {refresh}\n\t.equ MYSET, {int(bool(mysets))}\n\t.equ MYSAVE, {int(bool(saves))}\n" + (HERE / "btn_fn.s").read_text() + data
    ca_disp = int(helpers["symbols"]["tr_ca"], 16) if trace_on else CA_DISPATCH
    tr_req_addr = helpers["load_module"]("feature_trace").TR_REQ if trace_on else 0
    syms = {"E140_CA_DISPATCH": ca_disp, "E140_MEMCMP": MEMCMP, "E140_TR_REQ": tr_req_addr, "E140_CA_GET_SETTING": 0x60CCC25C, "E140_CA_SET_SETTING": 0x60CCC1F5,
            "E140_PROP_GETTER": 0x6005E96F, "E140_PROP_SETTER": 0x6005EA20, "E140_ME_BUSY": 0x60CC9ECF,
            "E140_ME_ACTIVE": 0x60CCC46B, "E140_CA_QUEUE_PTR": 0x6233A3A0, "E140_CA_QUEUE_POST": 0x60CF855A, "E140_MYSET_SAVE": 0x602C3338,
            "E140_MYSET_CUR": 0x61FB04C4, "E140_SCP_PRESS": 0x60CEC66F, "E140_EV_MODE": 0x60CC595F, "E140_EV_ACT": 0x60CC58F2, "E140_EV_TABLE": EV_TABLE, "E140_EV_KEY": KEY_NUMBER, "E140_KEY_STATE_2": KEY_SITE + len(KEY_STOCK), "E140_P_HANDLE": ram["p_handle_u16"], "E140_P_BASE": ram["p_base"],
            "E140_P_POOL1_LO": ram["p_pool1_lo"], "E140_P_POOL1_HI": ram["p_pool1_hi"], "E140_P_MAGIC": ram["p_magic"]}
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_btn_fn", size, align=32)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["bf_values"] - at]
    helpers["audit_mn10300_code"](code, at, "feature_btn_fn")
    helpers["audit_forbidden_ext_forms"](code, at, "feature_btn_fn")
    helpers["audit_no_image_stores"](code, at, "feature_btn_fn")
    if len(blob) != size or stock(at, size) != b"\xff" * size:
        raise RuntimeError("feature_btn_fn: Section 1 extension range is not free")

    edits, allow = [], []

    def put(a, new, why, own=True):
        edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": stock(a, len(new)).hex(), "new": new.hex(),
                      "why": f"feature_btn_fn: {why}"})
        if own:
            allow.append((a, a + len(new)))

    put(at, blob, f"Delete / SCP event wrapper + tables in the Section 1 extension ({size} B)", own=False)
    put(SLOT, struct.pack("<I", sym["bf_dispatch"]), "ca_dispatch vtable slot -> bf_dispatch")
    need(KEY_SITE, KEY_STOCK, "ca_get_key_state")
    numbers = dict(struct.unpack("<2I12x", stock(EVENT_KEYS + 20 * i, 20)) for i in range(EVENT_ROWS))
    if any(numbers.get(ev) != key for ev, key in KEY_NUMBERS.items()):
        raise RuntimeError("feature_btn_fn: the key numbers of Delete, SCP, FN9, FN10 are not stock")
    put(KEY_SITE, struct.pack("<Bi", 0xDC, sym["bf_key"] - KEY_SITE) + b"\xcb", "ca_get_key_state -> bf_key (Delete / SCP held)")
    need(LV_CMP_SITE - 10, LV_CMP_AROUND, "live view icon record compare")
    put(LV_CMP_SITE + 1, struct.pack("<i", sym["bf_lv_cmp"] - LV_CMP_SITE), "live view icon compare -> bf_lv_cmp (new look tile on ART)")
    put(ROW_LIST + 4, struct.pack("<II", sym["bf_rows"], len(rows)),
        f"Button Function rows 3 -> {len(rows)} (+ Delete 572, SCP 573{', Shutter Function 789' if shutter else ''})")
    if mysets:
        need(FIXED_SITE, FIXED_STOCK, "btn_fixed_action")
        need(EV_TABLE, struct.pack("<2I", 0x0200002B, 62), "fixed event table")
        put(FIXED_SITE, struct.pack("<BiBB", 0xDD, sym["bf_fixed"] - FIXED_SITE, 0x80, 8) + b"\x82\xca"
            + bytes([FIXED_JOIN - (FIXED_SITE + 8)]), "btn_fixed_action -> bf_fixed (Next MySet)")
    n = len(labels)
    extra = f"{len(actions)} Caduceus actions" + (f" + {len(mysets)} MySet recall" if mysets else "") + (f" + {len(saves)} MySet save" if saves else "") + "".join(f" + {m.LABEL.decode()}" for m in texts.values())
    extra += "".join(f" + function {v}" for v in more)
    extra += " + Toggle SCP" if "feature_scp_toggle" in selected else ""
    for sid, (rec, lst) in VALIDATORS.items():
        need(rec, struct.pack("<HHIIH", sid, 0x80, lst, 0, 56), f"validator record {sid}")
        name, sid_values = ("bf_scp_values", scp_values) if scpb and sid == 573 else ("bf_values", btn_values)
        put(rec + 4, struct.pack("<IIH", sym[name], 0, 2 * len(sid_values)),
            f"sid {sid} value list -> the 11 REC / Fn values without Preview + {extra}")
    if labels or shared:
        for sid, pg in PICKER_PAGES.items():
            end, m = ("_scp", n + 2) if scpb and sid == 573 else ("", n)
            need(pg, struct.pack("<HHHH", sid - 559, PICKER_ROWS, 17, PICKER_ROWS), f"picker page record {sid}")
            need(pg + 12, struct.pack("<I", PICKER_NAMES, ), f"picker page {sid} names")
            need(pg + 20, struct.pack("<I", PICKER_HELP), f"picker page {sid} help")
            put(pg + 2, struct.pack("<H", PICKER_ROWS + m), f"picker page {sid}: names count + actions")
            put(pg + 6, struct.pack("<H", PICKER_ROWS + m), f"picker page {sid}: help count + actions")
            put(pg + 12, struct.pack("<I", sym["bf_names" + end]), f"picker page {sid}: names -> table with action labels")
            put(pg + 20, struct.pack("<I", sym["bf_help" + end]), f"picker page {sid}: help -> table with action labels")
        for sid, (_new, _old, recs) in TITLES.items():
            end, m = ("_scp", n + 2) if scpb and sid == 573 else ("", n)
            for k, r in enumerate(recs):
                need(r + 12, struct.pack("<II", PAGE_LABELS[k], PAGE_LABEL_ROWS), f"row record {sid} labels")
                put(r + 12, struct.pack("<II", sym[f"bf_labels{k}{end}"], PAGE_LABEL_ROWS + m), f"row {sid} labels -> table with action labels")
    if scpb:
        for a, old, new, why in ((SCP_ROW, SCP_ROW_STOCK, (VAL_SCPT, *SCP_ROW_STOCK[1:]), "function table: LIVE_GUIDE's value -> Toggle SCP"),
                                 (SCP_SWITCH, (SCP_SWITCH_STOCK,), (sym["bf_scp_act"],), "button action 22 -> bf_scp_act"),
                                 (SCP_PERM, SCP_PERM_STOCK, SCP_PERM_STOCK[:4] + (sym["bf_scp_checks"], len(SCP_CHECKS)), "checks of action 22")):
            old, new = (struct.pack(f"<{len(x)}I", *x) for x in (old, new))
            need(a, old, why)
            k = next(i for i in range(len(old)) if old[i] != new[i]) & -4        # only the words that change
            put(a + k, new[k:k + (4 if a != SCP_PERM else 8)], why)
    if scpb and selected & {"feature_lens_corr", "feature_screenshot"}:           # one of them writes these value lists, with VAL_SCPT
        for sid, (pg, page_id, recs) in SCP_PAGES.items():
            need(pg, struct.pack("<HHHH", page_id, PICKER_ROWS, 17, PICKER_ROWS), f"picker page record {sid}")
            need(pg + 12, struct.pack("<I", PICKER_NAMES), f"picker page {sid} names")
            need(pg + 20, struct.pack("<I", PICKER_HELP), f"picker page {sid} help")
            put(pg + 2, struct.pack("<H", PICKER_ROWS + n), f"picker page {sid}: names count + actions")
            put(pg + 6, struct.pack("<H", PICKER_ROWS + n), f"picker page {sid}: help count + actions")
            put(pg + 12, struct.pack("<I", sym["bf_names"]), f"picker page {sid}: names -> table with Toggle SCP")
            put(pg + 20, struct.pack("<I", sym["bf_help"]), f"picker page {sid}: help -> table with Toggle SCP")
            for k, r in enumerate(recs):
                need(r + 12, struct.pack("<II", PAGE_LABELS[k], PAGE_LABEL_ROWS), f"row record {sid} labels")
                put(r + 12, struct.pack("<II", sym[f"bf_labels{k}"], PAGE_LABEL_ROWS + n), f"row {sid} labels -> table with Toggle SCP")
    if labels or shared:
        for sid, (rec, lst, pg, page_id, recs, title) in FN_SIDS.items():
            need(rec, struct.pack("<HHIIH", sid, 0x80, lst, 0, 24), f"validator record {sid}")
            need(lst, vals, f"value list {sid}")
            need(pg, struct.pack("<HHHH", page_id, PICKER_ROWS, 17, PICKER_ROWS), f"picker page record {sid}")
            need(pg + 12, struct.pack("<I", PICKER_NAMES), f"picker page {sid} names")
            need(pg + 20, struct.pack("<I", PICKER_HELP), f"picker page {sid} help")
            put(rec + 4, struct.pack("<IIH", sym["bf_fn_values"], 0, 2 * len(values)), f"sid {sid} value list + actions")
            put(pg + 2, struct.pack("<H", PICKER_ROWS + n), f"picker page {sid}: names count + actions")
            put(pg + 6, struct.pack("<H", PICKER_ROWS + n), f"picker page {sid}: help count + actions")
            put(pg + 12, struct.pack("<I", sym["bf_names"]), f"picker page {sid}: names -> table with action labels")
            put(pg + 20, struct.pack("<I", sym["bf_help"]), f"picker page {sid}: help -> table with action labels")
            for k, r in enumerate(recs):
                need(r, struct.pack("<IHH", sid, 4, title), f"row record {sid}")
                need(r + 12, struct.pack("<II", PAGE_LABELS[k], PAGE_LABEL_ROWS), f"row record {sid} labels")
                put(r + 12, struct.pack("<II", sym[f"bf_labels{k}"], PAGE_LABEL_ROWS + n), f"row {sid} labels -> table with action labels")
    if shutter:
        xid = ({k: struct.pack("<H", bf.shutter_id(k)) for k in range(len(bf.SHUTTER_STRINGS))}
               if "feature_art_ux" in selected else {})          # custom ids need art_ux's string hook
        for cnl, kind in TRANS_CNL:
            need(cnl, struct.pack("<9I", kind, 3, 42, 0, 0, 0x6112DCAC, 16, 0, 0), "Button Function CNL record")
        need(SHUT_TRANS, struct.pack("<6I", 1, 1269, 0, 8, 192, 0), "Button Function transition 15")
        need(SHUT_STATE, struct.pack("<6I", 326, 5, SID_SHUTTER, 25, 75, 0), "picker state 326")
        for rec, donor in SHUT_REC.items():
            lt = SHUT_LABELS[rec]
            need(rec, struct.pack("<IHH", SID_SHUTTER, 4, 2515), "sid 789 row record")
            need(rec + 12, struct.pack("<II", lt, 2), "sid 789 row labels")
            need(donor, struct.pack("<IHH", 1269, 4, 3176), "sid 1269 donor record")
            need(donor + 12, struct.pack("<II", SHUT_DONOR_LABELS[donor], 44), "sid 1269 donor labels")
            data = bytearray(stock(rec, 36))
            # second view (+20 {kind, help id}, +28 labels, +32 count) is drawn as two-line text over the row value on
            # this page (camera-tested on test9). The page's own rows (sid 47) have it zeroed, +24 kept.
            need(rec + 20, struct.pack("<HH", 4, 2516), "sid 789 second view")
            data[20:24] = bytes(4)
            data[28:36] = bytes(8)
            if xid:
                data[6:8] = xid[0]
            put(donor, bytes(data), "1269 row record slot -> sid 789 Shutter Function record")
        put(SHUT_TRANS + 4, struct.pack("<I", SID_SHUTTER), "Button Function transition 15: sid 1269 -> 789")
        put(SHUT_TRANS + 16, struct.pack("<I", 326), "Button Function transition 15: picker state 192 -> 326")
        if xid:
            need(SHUT_PAGE, struct.pack("<6I", 0x611BBA20, 75, SHUT_TITLE, 2, SHUT_NAMES, SHUT_HELP), "picker page 75")
            need(SHUT_TITLE, struct.pack("<HH", 4, 2515), "picker title of sid 789")
            put(SHUT_TITLE + 2, xid[0], "sid 789 picker title -> Shutter in Video")
            for table, old, new, what in ((SHUT_NAMES, (1675, 1676), (1, 2), "picker name"),
                                          (SHUT_HELP, (2517, 2518), (3, 4), "picker help")):
                for row in range(2):
                    at_row = table + 12 * row
                    need(at_row, struct.pack("<IHH", row, 4, old[row]), f"sid 789 {what} {row}")
                    put(at_row + 6, xid[new[row]], f"sid 789 {what} of value {row} -> English string")
            for lt in SHUT_LABELS.values():
                need(lt, struct.pack("<IHH", 0, 3, 0x6B9), "sid 789 value label 0")
                need(lt + 12, struct.pack("<IHH", 1, 4, 1756), "sid 789 value label 1")
                put(lt + 4, struct.pack("<H", 4) + xid[1], "sid 789 row value 0: glyph -> string Stock")
                put(lt + 18, xid[2], "sid 789 row value 1 -> Shutter records")
    for sid, (new_id, old_id, recs) in TITLES.items():
        for r in recs:
            need(r, struct.pack("<IHH", sid, 4, old_id), f"row record {sid}")
            put(r + 6, struct.pack("<H", new_id), f"row title of sid {sid} -> stock string {new_id}")
        need(PICKER_TITLES[sid], struct.pack("<HH", 4, old_id), f"picker title {sid}")
        put(PICKER_TITLES[sid] + 2, struct.pack("<H", new_id), f"picker title of sid {sid} -> stock string {new_id}")
    return {"name": "feature_btn_fn", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("bf_dispatch", "bf_key", "bf_p", "bf_values", "bf_fn_values", "bf_rows", "bf_fnkeys",
                                                 "bf_actions", *(["bf_scp_states"] if scp else []))}}
