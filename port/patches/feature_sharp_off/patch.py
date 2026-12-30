"""#38 Tier 0: Sharpness for Caduceus looks (build flag --sharp-off), #119 on-camera row.

Every Caduceus look rides an ART slot, and ART job keys fall into the default sharpening class
(base index 5 -> full gain at Sharpness 0). This module forces Sharpness -5 in the stills capture
snapshot whenever a look is active, which drives the stock gain helper to index 0 = zero gain.
Unassigned ART slots, other picture modes and live view are stock. See port/docs/tier0_sharp_shading.md.

#119: the value comes from the ART submenu "Sharpness" row (Look / Off / Low / Med / Camera; the row itself
is built by feature_art_ux when this module is selected). Its storage is sid 877, the dropped Add Effect of
Pin Hole III, re-pointed from key 0xF5F1 idx 5 to idx 10: 0xF5F1 is a 25-entry per-ART array and idx 10
belongs to an ART filter E140 does not have, so no stock code reads it (the capture builder 0x602b9xxx and
the RAW develop path 0x60c66xxx read 0xF5F1 at idx 5/21/22 only). Its validator (record 539, [0, 3]) is
pointed at the stock 5-value list [0..4] (sid 461's). Stored 0 (fresh NVRAM) = Look = the old forced -5.
"""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x6122AE00          # Sec 6 extension, free in every full-ux/full-art build (0x6122a0c4..0x6122b000)
CODE_LIMIT = 0x6122AF00

SITE = 0x602B6F86             # call prop_getter,[d2,d3],12 (Sharpness 0x8119 -> capture+24002)
SITE_STOCK = "dde979daffc00c"
RESUME = 0x602B6F8D           # mov d3,a0; movhu d0,(24002,a0)
PROP_GETTER = 0x6005E96F
# Context that must surround the site (verifies key and destination, not just the call bytes).
CTX_BEFORE = (0x602B6F80, "fccc19810000")   # mov 0x8119,d0
CTX_AFTER = (0x602B6F8D, "f1ecfa70c25d")    # mov d3,a0; movhu d0,(24002,a0)

# #119 storage: sid 877 -> {key 0xF5F1, idx 5} becomes idx 10 (sid -> key table 0x604d8814 + 4*sid)
SID_SHARP = 877
SID_TBL = 0x604D8814
SID_ENTRY_STOCK = (0xF5F1, 5)
SID_ENTRY_NEW = (0xF5F1, 10)
# validator record 539 (sid 877): {u32 key, u32 list, u32 0, u16 count, u16 type, u32 flags}
VREC = 0x604CEED4 + 539 * 20
VREC_STOCK = (0x0080036D, 0x604CE08C, 0, 2, 1)
VLIST_0_4 = 0x604CDBA2       # stock s8 list [0, 1, 2, 3, 4] (sid 461 / record 320)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n]).hex()

    if stock(SITE, 7) != SITE_STOCK:
        raise RuntimeError("feature_sharp_off: capture getter call not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_sharp_off: site context at {a:#x} not stock")

    resolve = helpers.get("symbols", {}).get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_sharp_off requires feature_caduceus (missing resolve_look symbol)")
    core_syms = helpers.get("symbols", {})
    syms = {"E140_PROP_GETTER": PROP_GETTER, "E140_RESOLVE_LOOK": resolve, "E140_SHARP_RESUME": RESUME,
            # #115: builds with the Color Creator entry keep stock Sharpness for CC looks (picture mode 9)
            "ENABLE_LOOK_SHARP": int("feature_look_sharp" in helpers.get("selected_modules", ())),
            "ENABLE_CC_CHECK": int("cc.cc_lookup" in core_syms),
            "E140_PROP_PICMODE_KEY": cfg["ui"]["prop_picmode_key"]}
    src = (Path(__file__).resolve().parent / "sharp_off.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_sharp_off overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if stock(CODE_AT, len(blob)) != "ff" * len(blob):
        raise RuntimeError("feature_sharp_off: code range is not erased flash")

    jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", SITE, {"tgt": out["sh_get"]},
                          audit=False)
    if len(jmp) != 5:
        raise RuntimeError(f"feature_sharp_off: expected a 5-B jmp, got {len(jmp)}")
    # #119 storage re-point + 5-value validator
    import struct
    sid_ent = SID_TBL + 4 * SID_SHARP
    if struct.unpack("<HH", bytes.fromhex(stock(sid_ent, 4))) != SID_ENTRY_STOCK:
        raise RuntimeError("feature_sharp_off: sid 877 table entry not stock {0xF5F1, 5}")
    if tuple(struct.unpack("<IIIHH", bytes.fromhex(stock(VREC, 16)))) != VREC_STOCK:
        raise RuntimeError("feature_sharp_off: validator record 539 (sid 877) not stock")
    if list(struct.unpack("<5b", bytes.fromhex(stock(VLIST_0_4, 5)))) != [0, 1, 2, 3, 4]:
        raise RuntimeError("feature_sharp_off: 5-value list 0x604cdba2 not [0..4]")
    edits = [
        {"kind": "0x100", "addr": f"0x{sid_ent:08x}", "expect": stock(sid_ent, 4),
         "new": struct.pack("<HH", *SID_ENTRY_NEW).hex(),
         "why": "#119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage"},
        {"kind": "0x100", "addr": f"0x{VREC + 4:08x}", "expect": stock(VREC + 4, 10),
         "new": struct.pack("<IIH", VLIST_0_4, 0, 5).hex(),
         "why": "#119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5"},
        {"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
         "why": f"feature_sharp_off sh_get in Sec 6 ext ({len(blob)} B): Sharpness -5 when a Caduceus look is active"},
        {"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": SITE_STOCK, "new": (jmp + b"\xcb\xcb").hex(),
         "why": "stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get"},
    ]
    return {"name": "feature_sharp_off", "edits": edits,
            "allowlisted_sites": [(SITE, SITE + 7), (sid_ent, sid_ent + 4), (VREC + 4, VREC + 14)],
            "symbols": {k: hex(v) for k, v in out.items()}}
