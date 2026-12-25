"""#43 (opt-in --ae-bkt, OFF by default): AE bracketing in P/A/S/M from Custom Menu C2 "Bracketing" (`emulator-only`).

15 type / frames / step reads and 4 EV-step reads of the Sec 2 exposure code get a new call target in the Section 1
extension (rel32 only; copied with Sec 1, no gate). Menu: in-place data edits. Focus BKT is left out (page count 1,
sid 860 untouched). No bk_set: a held sequential release keeps cycling the bracket. docs/v0.5.2_ap_drive.md section D.
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).parent
PROP_GET = 0x6005E96F
CALL_TAIL = bytes.fromhex("c00c")   # call ..,[d2,d3],12
# (call site, property key loaded before it, stub)
SITES = (
    *((a, 0x85F1, "bk_get") for a in (0x6042E36E, 0x60432B20, 0x60432FA9, 0x604339D7, 0x60433FA0, 0x60434E34, 0x604363B1)),
    *((a, 0x8281, "bk_get") for a in (0x60432B3F, 0x60432FCE, 0x6043393A, 0x604339F8, 0x60433FC9, 0x604340F4)),
    *((a, 0x80EA, "bk_get") for a in (0x60433009, 0x6043412B)),
    *((a, 0x8BEA, "bk_evs") for a in (0x60432F2D, 0x604340A8, 0x602B8253, 0x602B82CA)),
)


def _rec(strtab: int, val_list: int, val_list2: int, ids, tail_u32: int = 0) -> bytes:
    sid, label, help_id = ids
    return (struct.pack("<6HI", sid, 2, 2, 0, 4, label, strtab)
            + struct.pack("<2H4I", 4, help_id, strtab, val_list, tail_u32, val_list2))


C2_REC = 0x61137A08
DATA = (  # addr, stock, new, why
    (0x61132000, "0f010000", "5d020000", "CM list A entry 271 -> 605"),
    (0x611462B4, "0f010100", "5d020100", "value-column type {271,1} -> {605,1}"),
    (0x6112F83C, struct.pack("<6I", 1, 5111, 0, 14, 51, 0).hex(),
     struct.pack("<6I", 2, 605 | 1 << 16, 0, 14, 31, 0).hex(), "RIGHT on row 605 = 1 -> Bracketing page (14,31)"),
    (0x61145318, _rec(0x61142950, 0x61142D64, 0x6114401C, (271, 0x0A5B, 0x0CB6)).hex(),
     _rec(0x61142950, 0x61142D28, 0x61144004, (605, 76, 400)).hex(), "row record tree 1: 271 -> 605 Bracketing Off/On"),
    (0x61162958, _rec(0x6115E618, 0x61160610, 0x61161680, (271, 0x0A5B, 0x0CB6)).hex(),
     _rec(0x6115E618, 0x611605D4, 0x61161668, (605, 76, 400)).hex(), "row record tree 2: 271 -> 605 Bracketing Off/On"),
    (0x611373F4, "06000000", "01000000", "Bracketing page row count 6 -> 1 (AE BKT only)"),
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_ae_bkt: needs feature_sec1_ext and layout v2")

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    src = (HERE / "ae_bkt.s").read_text()
    syms = {"E140_PROP_GET": PROP_GET}
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_ae_bkt", size, align=32)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["bk_list"] - at]
    helpers["audit_mn10300_code"](code, at, "feature_ae_bkt")
    helpers["audit_forbidden_ext_forms"](code, at, "feature_ae_bkt")
    helpers["audit_no_image_stores"](code, at, "feature_ae_bkt")
    if len(blob) != size or stock(at, size) != b"\xff" * size:
        raise RuntimeError("feature_ae_bkt: Section 1 extension range is not free")

    edits, allow = [], []

    def put(a, new, why, own=True):
        edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": stock(a, len(new)).hex(), "new": new.hex(),
                      "why": f"feature_ae_bkt: {why}"})
        if own:
            allow.append((a, a + len(new)))

    put(at, blob, f"AE BKT stubs + C2 row list in the Section 1 extension ({size} B)", own=False)
    for site, key, stub in SITES:
        want = b"\xdd" + struct.pack("<i", PROP_GET - site) + CALL_TAIL
        if stock(site, 7) != want:
            raise RuntimeError(f"feature_ae_bkt: {site:#x} is not `call prop_getter,[d2,d3],12`: {stock(site, 7).hex()}")
        if b"\xfc\xcc" + struct.pack("<I", key) not in stock(site - 16, 16):
            raise RuntimeError(f"feature_ae_bkt: {site:#x} does not load key {key:#x}")
        put(site + 1, struct.pack("<i", sym[stub] - site), f"call at {site:#x} (key {key:#x}) -> {stub}")

    if stock(C2_REC, 8) != struct.pack("<HHI", 0, 3, 0x61FC15CC):
        raise RuntimeError("feature_ae_bkt: Custom Menu C2 record is not stock")
    put(C2_REC, struct.pack("<HHI", 0, 4, sym["bk_list"]), "Custom Menu C2: 4th row = sid 605")
    for addr, old, new, why in DATA:
        if stock(addr, len(old) // 2) != bytes.fromhex(old):
            raise RuntimeError(f"feature_ae_bkt: stock bytes at {addr:#x} are not {old}")
        put(addr, bytes.fromhex(new), why)
    return {"name": "feature_ae_bkt", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(sym[k]) for k in ("bk_on", "bk_get", "bk_evs", "bk_list")}}
