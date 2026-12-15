"""Dynamic ART Live-View Atlas #3 tiles (#20 Track 1, extended Section 6).

Hooks c3d_load_atlas's sole vgCreateImageDataDMP call (0x60c50d86) and paints
live-view Atlas #3 sprites 37..79 (0x60f0711c..0x60f0726c) with dynamic
LOOKS.BIN initials ("KC", "PW", ...) + slot badge when loaded, leaving
unassigned stock ART slots untouched and falling back to numbered slot tiles on
cold boot. Lives in extended Section 6 (0x6121c040..0x6121d000, 0x100-only).
"""
from __future__ import annotations

from pathlib import Path

ATLAS_CODE_AT = 0x6121C040
ATLAS_CODE_LIMIT = 0x6121D000  # 4,032 B in Section 6 +64 KiB extension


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
        "ENABLE_BORDER": int("feature_border" in helpers.get("selected_modules", set())),   # #144 Border tiles
    }
    src = (Path(__file__).resolve().parent / "art_atlas.s").read_text()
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
    ]
    return {
        "name": "feature_art_atlas",
        "edits": edits,
        "allowlisted_sites": [(site, site + length)],
        "symbols": {
            "art_atlas_hook": out["art_atlas_hook"],
            "art_atlas_draw": out["art_atlas_draw"],
        },
    }
