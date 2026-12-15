"""#144 Phase 1: Photo Borders JPEG pass (bd_run + cr_bdc in layout v2 reloc) + SID 878 storage."""
from __future__ import annotations

from pathlib import Path
import struct

SID_BORDER = 878
SID_TBL = 0x604D8814
SID_ENTRY_STOCK = (0xF5E1, 6)
SID_ENTRY_NEW = (0xF5F1, 11)

# Validator record 550 (sid 878): {u32 key, u32 list_ptr, u32 alt_ptr, u16 count, u16 elem_size, u32 flags}
VREC = 0x604CEED4 + 550 * 20
VREC_STOCK = (0x0080036E, 0x604CE0B0, 0, 2, 1)
VLIST_0_10 = 0x604CDF07  # stock u8 list [0..10] in Section 2


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_border does not fit in legacy layout (requires layout v2)")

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
    }

    src = (Path(__file__).resolve().parent / "border.s").read_text()
    sized, _ = assemble_asm(src, reloc.cursor, syms, audit=False)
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
    if out["bd_tab"] % 4 != 0:
        raise RuntimeError(f"bd_tab misaligned: 0x{out['bd_tab']:08x}")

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
            "why": f"feature_border bd_run + cr_bdc in v2 reloc ({len(blob)} B)",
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

    return {
        "name": "feature_border",
        "edits": edits,
        "allowlisted_sites": [
            (sid_ent, sid_ent + 4),
            (VREC + 4, VREC + 14),
        ],
        "symbols": {
            "bd_run": hex(out["bd_run"]),
            "cr_bdc": hex(out["cr_bdc"]),
        },
    }
