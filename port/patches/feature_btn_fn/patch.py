"""#159 / #158: Delete and SCP buttons assignable in Custom Menu B -> Button Function (v0.5.2, emulator-only).

Design and evidence: port/docs/v0.5.2_buttons.md. Everything is placed in the Section 1 extension (copied first, so
no section gate is needed for the Sec 6 vtable slot):

  1. bf_dispatch (btn_fn.s) wraps ca_dispatch through its vtable slot 0x60f57978;
  2. the Button Function page gets two rows, sids 572 ("Delete") and 573 ("SCP"): stock settings of buttons this body
     lacks, default Off, with stock transitions and picker states. Titles use stock (translated) strings;
  3. both sids offer the 12 values this body offers for REC / Fn, instead of the 28 of other bodies
     (stock shows 44 = REC in another row only while the REC button is not REC itself). All of them have entries in
     the picker's name / help tables (43 rows each, counts in the picker page records), so nothing is read past a table.
"""
from __future__ import annotations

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
STILL_ONLY = [106, 84, 3474]       # stock turns these to Off for REC in movie mode (emulator-only, all 12 values walked)
VALUES_REF = 0x604CD5AC            # stock list of sid 48 (REC)
VALIDATORS = {572: (0x604CFF8C, 0x604CD634), 573: (0x604CFF78, 0x604CD5FC)}   # {u16 sid, u16 attr, u32 list, u32 alt, u16 bytes}
TITLES = {572: (828, 2322, (0x611A1474, 0x611AE0AC)),        # "Delete"
          573: (807, 1217, (0x611A1498, 0x611AE0D0))}        # "SCP"
PICKER_TITLES = {572: 0x611B852C, 573: 0x611B8534}         # {u16 4, u16 string id, ..}, used by picker page 13 / 14 only
PICKER_NAMES, PICKER_HELP, PICKER_ROWS = 0x611B8594, 0x611B8864, 43
PAGE_LABELS, PAGE_LABEL_ROWS = (0x6119D254, 0x611A9E8C), 44


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_btn_fn: needs feature_sec1_ext and layout v2")
    if "feature_sd_loader" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_btn_fn: needs feature_sd_loader (latch in state block P)")
    ram = cfg["ram_slots"]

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
    for t in (PICKER_NAMES, PICKER_HELP):
        have = {struct.unpack("<I", stock(t + 12 * i, 4))[0] for i in range(PICKER_ROWS)}
        if not set(VALUES) <= have:
            raise RuntimeError(f"feature_btn_fn: picker table {t:#x} lacks {set(VALUES) - have}")
    for t in PAGE_LABELS:
        have = {struct.unpack("<I", stock(t + 12 * i, 4))[0] for i in range(PAGE_LABEL_ROWS)}
        if not set(VALUES) <= have:
            raise RuntimeError(f"feature_btn_fn: page label table {t:#x} lacks {set(VALUES) - have}")

    # code, zero-terminated value lists, row list: one blob in the Section 1 extension. Read-only: the latch is in P
    # (a store into the image crashed v0.5.2-test1 on the camera; audit_no_image_stores refuses one).
    data = ("\n\t.balign 4\n\t.global bf_values\nbf_values:\n\t.short "
            + ",".join(map(str, VALUES)) + ",0\n\t.global bf_still_only\nbf_still_only:\n\t.short "
            + ",".join(map(str, STILL_ONLY)) + ",0\n\t.balign 4\n\t.global bf_rows\nbf_rows:\n\t.short "
            + ",".join(map(str, ROWS)) + "\n\t.balign 4\n")
    src = (HERE / "btn_fn.s").read_text() + data
    syms = {"E140_CA_DISPATCH": CA_DISPATCH, "E140_CA_GET_SETTING": 0x60CCC25C, "E140_ME_BUSY": 0x60CC9ECF,
            "E140_ME_ACTIVE": 0x60CCC46B, "E140_P_HANDLE": ram["p_handle_u16"], "E140_P_BASE": ram["p_base"],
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
    put(ROW_LIST + 4, struct.pack("<II", sym["bf_rows"], len(ROWS)), "Button Function rows 3 -> 5 (+ Delete 572, SCP 573)")
    for sid, (rec, lst) in VALIDATORS.items():
        need(rec, struct.pack("<HHIIH", sid, 0x80, lst, 0, 56), f"validator record {sid}")
        put(rec + 4, struct.pack("<IIH", sym["bf_values"], 0, 2 * len(VALUES)), f"sid {sid} value list -> the 12 REC / Fn values")
    for sid, (new_id, old_id, recs) in TITLES.items():
        for r in recs:
            need(r, struct.pack("<IHH", sid, 4, old_id), f"row record {sid}")
            put(r + 6, struct.pack("<H", new_id), f"row title of sid {sid} -> stock string {new_id}")
        need(PICKER_TITLES[sid], struct.pack("<HH", 4, old_id), f"picker title {sid}")
        put(PICKER_TITLES[sid] + 2, struct.pack("<H", new_id), f"picker title of sid {sid} -> stock string {new_id}")
    return {"name": "feature_btn_fn", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("bf_dispatch", "bf_p", "bf_values", "bf_rows")}}
