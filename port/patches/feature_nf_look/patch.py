"""#146: per-look Noise Filter (build flag --nf-look), ART submenu row "Noise Filter".

Pattern of feature_sharp_off (camera-tested hook): the stills capture snapshot getter of prop 0x9719 (Noise Filter,
-2 Off / -1 Low / 0 Std / 1 High, written to capture+24028) is replaced through a section gate by nf_get (nf_look.s).
The row (Look / Off / Low / Std / Camera) is built by feature_art_ux when this module is selected. Its storage is
sid 879, the dropped Add Effect of an ART, re-pointed from key 0xF5E1 idx 7 to 0xF5F1 idx 12 (no stock reader of idx 12).
Its validator (record 546, [0,2,4,3,6,7]) is pointed at the stock 5-value list [0..4]. "Look" = look record +24 (the
shared v3 look format's NR byte). The EXIF NoiseFilter tag follows capture+24028. See port/docs/v0.5.1_noise_filter.md.
"""
from __future__ import annotations

import struct
from pathlib import Path

CODE_AT = 0x6122AF00          # Sec 6 extension, upper half of the sharp_off window (0x6122ae00..0x6122b000)
CODE_LIMIT = 0x6122B000

SITE = 0x602B7141             # call prop_getter,[d2,d3],12 (Noise Filter 0x9719 -> capture+24028)
SITE_STOCK = "dd2e78daffc00c"
RESUME = 0x602B7148           # mov d3,a0; movbu d0,(24028,a0)
PROP_GETTER = 0x6005E96F
CTX_BEFORE = (0x602B7138, "fccc19970000")   # mov 0x9719,d0
CTX_AFTER = (0x602B7148, "f1ecfa50dc5d")    # mov d3,a0; movbu d0,(24028,a0)

SID_NF = 879
SID_TBL = 0x604D8814
SID_ENTRY_STOCK = (0xF5E1, 7)
SID_ENTRY_NEW = (0xF5F1, 12)
VREC = 0x604CEED4 + 546 * 20
VREC_STOCK = (0x0080036F, 0x604CE09F, 0, 6, 1)
VLIST_0_4 = 0x604CDBA2        # stock s8 list [0, 1, 2, 3, 4]


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n]).hex()

    if stock(SITE, 7) != SITE_STOCK:
        raise RuntimeError("feature_nf_look: capture getter call not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_nf_look: site context at {a:#x} not stock")

    syms_in = helpers.get("symbols", {})
    resolve = syms_in.get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_nf_look requires feature_caduceus (missing resolve_look symbol)")
    syms = {"E140_PROP_GETTER": PROP_GETTER, "E140_RESOLVE_LOOK": resolve, "E140_NF_RESUME": RESUME,
            "E140_PROP_PICMODE_KEY": cfg["ui"]["prop_picmode_key"]}
    src = (Path(__file__).resolve().parent / "nf_look.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_nf_look overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if stock(CODE_AT, len(blob)) != "ff" * len(blob):
        raise RuntimeError("feature_nf_look: code range is not erased flash")

    jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", SITE, {"tgt": out["nf_get"]},
                          audit=False)
    if len(jmp) != 5:
        raise RuntimeError(f"feature_nf_look: expected a 5-B jmp, got {len(jmp)}")
    sid_ent = SID_TBL + 4 * SID_NF
    if struct.unpack("<HH", bytes.fromhex(stock(sid_ent, 4))) != SID_ENTRY_STOCK:
        raise RuntimeError("feature_nf_look: sid 879 table entry not stock {0xF5E1, 7}")
    if tuple(struct.unpack("<IIIHH", bytes.fromhex(stock(VREC, 16)))) != VREC_STOCK:
        raise RuntimeError("feature_nf_look: validator record 546 (sid 879) not stock")
    if list(struct.unpack("<5b", bytes.fromhex(stock(VLIST_0_4, 5)))) != [0, 1, 2, 3, 4]:
        raise RuntimeError("feature_nf_look: 5-value list 0x604cdba2 not [0..4]")
    edits = [
        {"kind": "0x100", "addr": f"0x{sid_ent:08x}", "expect": stock(sid_ent, 4),
         "new": struct.pack("<HH", *SID_ENTRY_NEW).hex(),
         "why": "#146 sid 879 (dropped Add Effect) -> key 0xF5F1 idx 12 (no stock reader): Noise Filter row storage"},
        {"kind": "0x100", "addr": f"0x{VREC + 4:08x}", "expect": stock(VREC + 4, 10),
         "new": struct.pack("<IIH", VLIST_0_4, 0, 5).hex(),
         "why": "#146 validator record 546 (sid 879): list -> stock [0..4], count 6 -> 5"},
        {"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
         "why": f"feature_nf_look nf_get in Sec 6 ext ({len(blob)} B): per-look Noise Filter"},
        {"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": SITE_STOCK, "new": (jmp + b"\xcb\xcb").hex(),
         "why": "stills capture Noise Filter getter 0x602b7141 -> feature_nf_look nf_get"},
    ]
    return {"name": "feature_nf_look", "edits": edits,
            "allowlisted_sites": [(SITE, SITE + 7), (sid_ent, sid_ent + 4), (VREC + 4, VREC + 14)],
            "symbols": {k: hex(v) for k, v in out.items()}}
