"""Dynamic ART Live-View Atlas #3 tiles (#20 Track 1, extended Section 6).

Hooks c3d_load_atlas's sole vgCreateImageDataDMP call (0x60c50d86) and paints
live-view Atlas #3 sprites 37..79 (0x60f0711c..0x60f0726c) with dynamic
LOOKS.BIN initials ("KC", "PW", ...) + slot badge when loaded, leaving
unassigned stock ART slots untouched and falling back to numbered slot tiles on
cold boot. Lives in extended Section 6 (0x6121c040..0x6121d000, 0x100-only).
"""
from __future__ import annotations

from pathlib import Path
import struct

ATLAS_CODE_AT = 0x6121C040
ATLAS_CODE_LIMIT = 0x6121D000  # 4,032 B in Section 6 +64 KiB extension

# Extra ART sidebar icons (--border builds, docs/art_sidebar_rows.md). Sprite lookup 0x60c50e37 walks the set's
# {icon id, atlas << 16 | rect} pairs linearly (ids must be < 442); the rect comes from the atlas's {x, y, w, h} table.
# Both tables are copied to the Sec 6 extension with entries appended; every stock entry keeps its place.
ICON_DATA_AT = 0x61224000              # end of the feature_art_ux menu-data window (its limit is lowered to this)
ICON_DATA_LIMIT = 0x61225000
MAIN_BASE = 0x60020020
SPRITE_SET5 = (0x60F0838C, 0x60F0782C, 207)     # {pairs ptr, count}: live-view ART sidebar set
RECTS_DESC = 0x60F07734                # {rects ptr, count} per atlas id
A0_STOCK = (0x60F06BDC, 23)
A2_STOCK = (0x60F06D94, 76)
A0_NEW = tuple((x, y, 80, 64) for y in (184, 248, 312, 376) for x in (320, 400))      # A0[23..30]
A1_STOCK = (0x60F06C94, 32)
A2_NEW = tuple((448, y, 56, 48) for y in (192, 240, 288, 336, 384))                   # A2[76..80]
# 56x24 value strips (docs/art_sidebar_values.md), sprite ids STRIP_ID_BASE + 0..33 (0..23 non-border, 24..33 border)
STRIP_ID_BASE = 0xC0
A1_STRIPS = tuple((x, 24 * r, 56, 24) for x in (392, 448) for r in range(10))          # A1[32..51] (strips 0..19)
A2_STRIPS_BASE = tuple((56 * c, 480, 56, 24) for c in range(4))                        # A2[81..84] (strips 20..23)
A2_STRIPS_BORDER = tuple((56 * c, 480, 56, 24) for c in range(4, 9)) + \
    tuple((416, 48 + 24 * r, 56, 24) for r in range(5))                                # A2[85..94] (strips 24..33)
A2_STRIPS = A2_STRIPS_BASE + A2_STRIPS_BORDER
ICON_ID_LIMIT = 442
# Split-tone preset hues (ui.split_tint_presets, 0..11): tile text (at most 6 letters) and swatch colour
HUE_TILES = (("YELLOW", 0xF0D838FF), ("ORANGE", 0xF09020FF), ("ORRED", 0xE86028FF), ("RED", 0xE63939FF),
             ("MAGENT", 0xE040B0FF), ("VIOLET", 0x9858E8FF), ("BLUE", 0x3888F0FF), ("AZURE", 0x30B0E8FF),
             ("CYAN", 0x30D0D0FF), ("TEAL", 0x30C890FF), ("GREEN", 0x48C048FF), ("LIME", 0xA0D838FF))
HUE_SHORT = ("YEL", "ORG", "ORD", "RED", "MAG", "VIO", "BLU", "AZR", "CYN", "TEAL", "GRN", "LIME")   # at most 4 letters


def icon_data_edits(main_dec: bytes, border: bool = True) -> tuple[list[dict], list[tuple[int, int]], dict[str, int]]:
    """Relocated sprite map + rect tables with the new sidebar sprites (data only, Sec 6 -> Sec 6 extension)."""
    def raw(addr: int, n: int) -> bytes:
        return main_dec[addr - MAIN_BASE:addr - MAIN_BASE + n]

    a2_strips = A2_STRIPS if border else A2_STRIPS_BASE
    new_icons = (
        tuple((0x1A0 + i, (2 << 16) | (A2_STOCK[1] + i)) for i in range(len(A2_NEW))) +
        tuple((0x1A5 + i, A0_STOCK[1] + i) for i in range(len(A0_NEW))) +
        tuple((STRIP_ID_BASE + i, (1 << 16) | (A1_STOCK[1] + i)) for i in range(len(A1_STRIPS))) +
        tuple((STRIP_ID_BASE + len(A1_STRIPS) + i, (2 << 16) | (A2_STOCK[1] + len(A2_NEW) + i)) for i in range(len(a2_strips)))
    )
    set_desc, pairs_at, n_pairs = SPRITE_SET5
    pairs = [struct.unpack_from("<2I", raw(pairs_at, 8 * n_pairs), 8 * i) for i in range(n_pairs)]
    used = {k for k, _ in pairs}
    for key, _ in new_icons:
        if key in used or not 0 < key < ICON_ID_LIMIT:
            raise RuntimeError(f"feature_art_atlas: icon id {key:#x} is in use or out of range")
    blob = bytearray()
    out: dict[str, int] = {}
    edits, sites = [], []

    def emit(name: str, data: bytes, desc_at: int, stock: tuple[int, int], count: int) -> None:
        out[name] = ICON_DATA_AT + len(blob)
        blob.extend(data)
        exp = struct.pack("<2I", *stock)
        if raw(desc_at, 8) != exp:
            raise RuntimeError(f"feature_art_atlas: {name} descriptor {desc_at:#x} not stock")
        edits.append({"kind": "0x100", "addr": f"0x{desc_at:08x}", "expect": exp.hex(),
                      "new": struct.pack("<2I", out[name], count).hex(),
                      "why": f"ART sidebar icons: {name} -> relocated copy ({stock[1]}->{count} entries)"})
        sites.append((desc_at, desc_at + 8))

    emit("sprite_map", raw(pairs_at, 8 * n_pairs) + b"".join(struct.pack("<2I", *p) for p in new_icons),
         set_desc, (pairs_at, n_pairs), n_pairs + len(new_icons))
    for aid, (at, n), new in ((0, A0_STOCK, A0_NEW), (1, A1_STOCK, A1_STRIPS), (2, A2_STOCK, A2_NEW + a2_strips)):
        stock_rects = [struct.unpack_from("<4H", raw(at, 8 * n), 8 * i) for i in range(n)]
        for x, y, w, h in new:
            if x + w > 512 or y + h > (256 if aid == 1 else 512) or any(x < sx + sw and sx < x + w and y < sy + sh and sy < y + h
                                                 for sx, sy, sw, sh in stock_rects):
                raise RuntimeError(f"feature_art_atlas: new A{aid} rect {(x, y, w, h)} overlaps a stock sprite")
        emit(f"a{aid}_rects", raw(at, 8 * n) + b"".join(struct.pack("<4H", *r) for r in new),
             RECTS_DESC + 8 * aid, (at, n), n + len(new))
    if ICON_DATA_AT + len(blob) > ICON_DATA_LIMIT:
        raise RuntimeError(f"feature_art_atlas: icon data overflow ({len(blob)} B)")
    edits.insert(0, {"kind": "0x100", "addr": f"0x{ICON_DATA_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
                     "why": f"ART sidebar icons: sprite map + Atlas #0/#1/#2 rect tables with the new sprites ({len(blob)} B)"})
    return edits, sites, out


def _make_jmp_pad(assemble_asm, site: int, target: int, total_len: int) -> bytes:
    nops = "nop\n" * (total_len - 5)
    src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
    blob, _ = assemble_asm(src, site, {"tgt": target}, audit=False)
    if len(blob) != total_len:
        raise RuntimeError(f"Expected {total_len}B jmp+nop at {site:#x}, got {len(blob)}B")
    return blob


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    syms = helpers.get("symbols", {})
    if "p_get" not in syms:
        raise RuntimeError("feature_art_atlas requires feature_sd_loader symbol p_get")

    hk = cfg["hooks"]["art_atlas_hook"]
    site = int(hk["site"], 16)
    length = int(hk["length"])
    callee = int(hk["callee"], 16)
    expect = hk["expect"]
    a3_rect_tbl = int(hk["rect_table"], 16)

    border = "feature_border" in helpers.get("selected_modules", set())
    ext_sb = (helpers.get("layout") == "v2") or border
    icon_edits, icon_sites, icon_at = icon_data_edits(main_dec, border=border) if ext_sb else ([], [], {})
    presets = [int(h) for h in cfg["ui"].get("split_tint_presets", [1, 10, 6])]

    asm_syms = {
        "E140_VG_CREATE_IMG": callee,
        "E140_ATLAS_RESUME": site + length,
        "E140_P_GET": syms["p_get"],
        "E140_P_ENSURE": syms["p_ensure"],
        "E140_LOOKS_LOAD": syms["looks_load"],
        "E140_MEDIA_STATUS": cfg["ram_slots"]["media_status_sd"],
        "E140_A1_RECTS": 0x60F06C94,
        "E140_A2_RECTS": 0x60F06D94,
        "E140_A3_RECTS": a3_rect_tbl,
        "ENABLE_EXT_SB": int(ext_sb),   # #150 extended sidebar rows & value strips (layout v2 / --border)
        "ENABLE_BORDER": int(border),   # #144 Border tiles & Border value strips only
        "E140_A2_FIXED_RECTS": icon_at.get("a2_rects", 0x60F06D94),
        "E140_A1_FIXED_RECTS": icon_at.get("a1_rects", A1_STOCK[0]),
        "E140_A0_RECTS": icon_at.get("a0_rects", A0_STOCK[0]),
        **{f"SW_TINT{i + 1}": HUE_TILES[h][1] for i, h in enumerate(presets)},
    }
    src = (Path(__file__).resolve().parent / "art_atlas.s").read_text()
    for i, h in enumerate(presets):
        src = src.replace(f"@TINT{i + 1}@", HUE_TILES[h][0]).replace(f"@TSHORT{i + 1}@", HUE_SHORT[h])
    _, pre = assemble_asm(src, ATLAS_CODE_AT, asm_syms, audit=False)
    data_start = pre.get("data_start", ATLAS_CODE_AT + len(pre))
    blob, out = assemble_asm(
        src,
        ATLAS_CODE_AT,
        asm_syms,
        code_ranges=[(ATLAS_CODE_AT, data_start)],
        audit=True,
    )
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](blob[: data_start - ATLAS_CODE_AT], ATLAS_CODE_AT, "feature_art_atlas")
    if ATLAS_CODE_AT + len(blob) > ATLAS_CODE_LIMIT:
        raise RuntimeError(
            f"feature_art_atlas overflow: {len(blob)} B > {ATLAS_CODE_LIMIT - ATLAS_CODE_AT} B"
        )

    jmp_blob = _make_jmp_pad(assemble_asm, site, out["art_atlas_hook"], length)
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{ATLAS_CODE_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"Dynamic ART Atlas #3 tile drawer in extended Sec 6 ({len(blob)} B, data @ 0x{data_start:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": expect,
            "new": jmp_blob.hex(),
            "why": "Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook",
        },
        *icon_edits,
    ]
    return {
        "name": "feature_art_atlas",
        "edits": edits,
        "allowlisted_sites": [(site, site + length), *icon_sites],
        "symbols": {
            "art_atlas_hook": out["art_atlas_hook"],
            "art_atlas_draw": out["art_atlas_draw"],
        },
    }
