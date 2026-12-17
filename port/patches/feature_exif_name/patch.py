"""Still-capture EXIF look name (feature_exif_name, build option --exif-name, default on in layout v2).

Hooks cap_exif_setup's copyright-enable getter call at 0x60310cb4 (Sec 2, through a section gate)
and tags ImageDescription (0x010E, cap+1448, 32 B NUL-padded) and UserComment (0x9286, cap+1668,
"Caduceus <name>" space-padded to cap+1784) in both JPEG and ORF for active ART and Color Creator
looks when cap+24045 matches prop 0x9481. Code sits in the v2 Sec 6 ext reloc window.
"""
from __future__ import annotations

import struct
from pathlib import Path

CTX_BEFORE = (0x60310CAE, "2cf15e900004")   # mov 24305,d0; mov 0,a0; clr d1
CTX_AFTER = (0x60310CBB, "a000c8225c08")    # cmp 0,d0; beq 0x60310cdf; mov (8,sp),a0
TAG_IMGDESC = (0x604DC780, (0x010E, 2, 32, 0x5A8))
TAG_USERCMT = (0x604DC96C, (0x9286, 7, 125, 0x67C))
UC_FILL_ADDR = 0x6030F68E
UC_FILL_HEX = "248406"                      # mov 1668,a0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError(
            "feature_exif_name: not free in this layout (needs layout v2 + feature_sec6_ext)"
        )
    resolve = helpers.get("symbols", {}).get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_exif_name requires feature_caduceus (missing resolve_look symbol)")

    base = int(cfg["stock"]["main_base"], 16)

    def stock(a: int, n: int) -> str:
        return bytes(main_dec[a - base : a - base + n]).hex()

    hk = cfg["hooks"]["exif_name"]
    site = int(hk["site"], 16)
    if stock(site, 7) != hk["stock_hex"]:
        raise RuntimeError(f"feature_exif_name: site {hk['site']} is not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_exif_name: context at {a:#x} not stock")
    for addr, want in (TAG_IMGDESC, TAG_USERCMT):
        got = struct.unpack("<HHII", bytes.fromhex(stock(addr, 12)))
        if got != want:
            raise RuntimeError(f"feature_exif_name: EXIF tag table at {addr:#x} mismatch {got} != {want}")
    if stock(UC_FILL_ADDR, 3) != UC_FILL_HEX:
        raise RuntimeError(f"feature_exif_name: usercomment_fill at {UC_FILL_ADDR:#x} not stock")

    syms = {
        "E140_PROP_GETTER": int(cfg["services"]["prop_getter"], 16),
        "E140_PROP_PICMODE_KEY": int(cfg["ui"]["prop_picmode_key"], 16),
        "E140_PROP_COPYRIGHT_KEY": 0x5EF1,
        "E140_RESOLVE_LOOK": resolve,
        "E140_EXIF_RESUME": int(hk["resume"], 16),
    }
    src = (Path(__file__).resolve().parent / "exif_name.s").read_text()
    sized, pre = assemble_asm(src, 0x61225000, syms, audit=False)
    code_len = pre["ex_code_end"] - 0x61225000
    code_at = reloc.allocate("feature_exif_name", len(sized))
    blob, out = assemble_asm(
        src, code_at, syms, code_ranges=[(code_at, code_at + code_len)], audit=True
    )
    if len(blob) != reloc.placements[-1].size:
        raise RuntimeError(f"feature_exif_name size changed at relocated base: {len(blob)} B")
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](blob[:code_len], code_at, "feature_exif_name")

    jmp, _ = assemble_asm(
        ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n",
        site,
        {"tgt": out["ex_get"]},
        audit=False,
    )
    if len(jmp) != 5:
        raise RuntimeError(f"feature_exif_name: expected a 5 B jmp, got {len(jmp)}")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{code_at:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_exif_name code ({len(blob)} B, ex_get=0x{out['ex_get']:08x})",
        },
        {
            "kind": "0x100",
            "addr": hk["site"],
            "expect": hk["stock_hex"],
            "new": (jmp + b"\xcb\xcb").hex(),
            "why": f"cap_exif_setup copyright getter {hk['site']} -> ex_get (write EXIF ImageDescription + UserComment)",
        },
    ]
    return {
        "name": "feature_exif_name",
        "edits": edits,
        "allowlisted_sites": [(site, site + 7)],
        "symbols": {"exif_name." + k: hex(v) for k, v in out.items()},
    }
