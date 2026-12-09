"""feature_gamma: per-look base curve + split tone (merged gamma hook, #37 Tier -1).

Hooks the gamma stage at 0x603bbdd0 (`call gamma_select,[d2,d3,a2,a3],28`) and
replaces the R/G/B curve pointers: base curve (v4 ext[0]) and split tone (v4
ext[7]/ext[8], OM-3 st_run formula) with bent RAM curves in the extended
Section 6 headroom.
"""
from pathlib import Path

GAMMA_AT = 0x61228000
GAMMA_LIMIT = 0x61229000


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["base_curve_gamma_hook"]
    site = int(hk["site"], 16)
    resume = int(hk["resume"], 16)
    core = helpers.get("symbols", {})
    resolve_look = core.get("resolve_look")
    if not resolve_look:
        raise RuntimeError("feature_gamma requires feature_caduceus (missing resolve_look symbol)")

    syms = {
        "E140_GAMMA_SELECT": hk["callee"],
        "E140_GAMMA_RETURN": hex(resume),
        "E140_RESOLVE_LOOK": resolve_look,
        "E140_PROP_GETTER": cfg["services"]["prop_getter"],
        # 4 free 5-value "slider" sids (standard setter, verified storage):
        #   sid 890 Shadow Tint      -> 0xdd71 idx3 -> 0x6250c8e3 (Tint at idx3, like Highlight Tint 888)
        #   sid 462 Shadow Amount    -> 0xdd61 idx1 -> 0x6250c8dd (Amount at idx1, like Highlight Amount 464)
        #   sid 888 Highlight Tint   -> 0xdd61 idx3 -> 0x6250c8df
        #   sid 464 Highlight Amount -> 0xdd71 idx1 -> 0x6250c8e1
        "E140_PROP_SH_TINT": 0xDD71,
        "E140_PROP_SH_TINT_IDX": 3,
        "E140_PROP_SH_AMT": 0xDD61,
        "E140_PROP_SH_AMT_IDX": 1,
        "E140_PROP_HL_TINT": 0xDD61,
        "E140_PROP_HL_TINT_IDX": 3,
        "E140_PROP_HL_AMT": 0xDD71,
        "E140_PROP_HL_AMT_IDX": 1,
    }
    here = Path(__file__).resolve().parent
    src = (here / "gamma.s").read_text()
    presets = [int(h) for h in cfg["ui"].get("split_tint_presets", [1, 10, 6])]
    assert len(presets) == 3 and all(0 <= h < 12 for h in presets), presets
    src = src.replace(
        "    .byte 1, 10, 6               /* Orange (Warm), Green (Neutral), Blue (Cool) */",
        f"    .byte {presets[0]}, {presets[1]}, {presets[2]}               /* split tint presets */",
    )
    _, pre = assemble_asm(src, GAMMA_AT, syms, audit=False)
    blob, out = assemble_asm(
        src, GAMMA_AT, syms, code_ranges=[(GAMMA_AT, pre["curve_tbl"])], audit=True
    )
    if GAMMA_AT + len(blob) > GAMMA_LIMIT:
        raise RuntimeError(f"feature_gamma overflow: {len(blob)} B > {GAMMA_LIMIT - GAMMA_AT}")

    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["gm_hook"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError(f"expected 5 B gamma hook jump, got {len(jmp_blob)}")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{GAMMA_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_gamma base curve + split tone wrapper in extended Sec 6 ({len(blob)} B, gm_hook=0x{out['gm_hook']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone)",
        },
    ]
    return {
        "name": "feature_gamma",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
        "symbols": {k: hex(v) for k, v in out.items() if k in ("gm_hook",)},
    }
