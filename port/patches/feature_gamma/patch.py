"""feature_gamma: per-look base curve + split tone (merged gamma hook, #37 Tier -1).

Hooks the gamma stage at 0x603bbdd0 (`call gamma_select,[d2,d3,a2,a3],28`) and
replaces the R/G/B curve pointers: base curve (v4 ext[0]) and split tone (v4
ext[7]/ext[8], OM-3 st_run formula) with bent RAM curves in the extended
Section 6 headroom.
"""
from __future__ import annotations

from pathlib import Path

GAMMA_AT = 0x61228000
GAMMA_LIMIT = 0x61229000
JMP5_TEMPLATE = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"


def _assemble_jmp5(assemble_asm, addr, target) -> bytes:
    """Assemble a 5-byte absolute jump to target at addr."""
    blob, _ = assemble_asm(JMP5_TEMPLATE, addr, {"tgt": target}, audit=False)
    if len(blob) != 5:
        raise RuntimeError(f"expected 5 B jump at 0x{addr:08x}, got {len(blob)}")
    return blob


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
        # #117: trimmed Color Creator record copy (feature_caduceus cc_trim); 0 = no CC trims.
        # A look record at this address is a Color Creator look: the ART split sliders
        # do not apply to it (the look's own split values do).
        "E140_CC_REC": helpers.get("symbols", {}).get("cc_rec", "0"),
        # #115: with neutral dials cc_trim returns the LOOKS.BIN record, so a Color Creator look
        # is also recognised by picture mode 9 (only in builds with the Color Creator entry).
        "ENABLE_CC_CHECK": int("cc.cc_lookup" in helpers.get("symbols", {})),
        "E140_PROP_PICMODE_KEY": cfg["ui"]["prop_picmode_key"],
        "E140_PROP_GETTER": cfg["services"]["prop_getter"],
        # Stock settings getter (takes sid in d0, returns value in d0)
        "E140_GETTER": 0x503C49AB,
        # 4 split sliders MUST use the sid their popup page is FIXED to (firmware readout):
        #   406->887  407->462  408->888  411->464  (see port/docs/address_map.md)
        "E140_PROP_SH_TINT": 0xDD61,
        "E140_PROP_SH_TINT_IDX": 2,
        "E140_PROP_SH_AMT": 0xDD61,
        "E140_PROP_SH_AMT_IDX": 1,
        "E140_PROP_HL_TINT": 0xDD61,
        "E140_PROP_HL_TINT_IDX": 3,
        "E140_PROP_HL_AMT": 0xDD71,
        "E140_PROP_HL_AMT_IDX": 1,
    }
    curves = "feature_look_curves" in helpers.get("selected_modules", ())
    syms["ENABLE_LOOK_CURVES"] = int(curves)
    for name in ("lc_find", "lc_tables"):
        if curves and name not in core:
            raise RuntimeError("feature_gamma: feature_look_curves must be built first")
        syms[f"E140_{name.upper()}"] = core[name] if curves else "0"
    syms["ENABLE_DEBUG_LOG"] = int("feature_debug_log" in helpers.get("selected_modules", ()))
    syms["E140_DL_TABLES"] = helpers.get("symbols", {}).get("dl_tables", "0")
    here = Path(__file__).resolve().parent
    src = (here / "gamma.s").read_text()
    presets = [int(h) for h in cfg["ui"].get("split_tint_presets", [1, 10, 6])]
    assert len(presets) == 3 and all(0 <= h < 12 for h in presets), presets
    src = src.replace(
        "    .space SPLIT_PRESET_COUNT       /* Filled by patch.py from config e140.json ui.split_tint_presets */",
        f"    .byte {presets[0]}, {presets[1]}, {presets[2]}               /* split tint presets */",
    )
    _, pre = assemble_asm(src, GAMMA_AT, syms, audit=False)
    blob, out = assemble_asm(
        src, GAMMA_AT, syms, code_ranges=[(GAMMA_AT, pre["curve_tbl"])], audit=True
    )
    if GAMMA_AT + len(blob) > GAMMA_LIMIT:
        raise RuntimeError(f"feature_gamma overflow: {len(blob)} B > {GAMMA_LIMIT - GAMMA_AT}")
    if ("feature_look_curves" in helpers.get("selected_modules", ())
            and "feature_screenshot" in helpers.get("selected_modules", ()) and GAMMA_AT + len(blob) > 0x61228400):
        raise RuntimeError(f"feature_gamma: {len(blob)} B runs into feature_screenshot at 0x61228400")

    jmp_blob = _assemble_jmp5(assemble_asm, site, out["gm_hook"])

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
        "symbols": {k: hex(v) for k, v in out.items() if k in ("gm_hook", "split_resolve_axis", "split_decode")},
    }