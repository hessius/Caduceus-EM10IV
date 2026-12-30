"""Experimental per-look colour-preserving hardware grain via 0x8001 texture + Combiner 1 (#98)."""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x60B8EE50
CODE_LIMIT = 0x60B8EFF0

WL_GF = 0x60363F99
WL_STOCK = 0x6037494C
ALLOC_GF = 0x60363FAB
GF_DEV_ENTRY = 0x60368BB8
C1_CONT = 0x603ADE94
C1_EXIT = 0x603ADFD5


def _jmp_pad(assemble_asm, site: int, target: int, length: int) -> bytes:
    blob, _ = assemble_asm(
        ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n",
        site,
        {"tgt": target},
        audit=False,
    )
    if len(blob) != 5:
        raise RuntimeError(f"Expected 5-byte jmp at 0x{site:08x}, got {len(blob)} B")
    if length < 5:
        raise RuntimeError(f"Hook length {length} < 5 at 0x{site:08x}")
    return blob + (b"\xcb" * (length - 5))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    syms = helpers.get("symbols", {})
    # #115: ART-only pass. With the Color Creator entry, use resolve_art_look ("no look" in CC,
    # whatever the job key); ART-only builds have no cc_trim.* symbols and keep resolve_look.
    resolve = syms.get("cc_trim.resolve_art_look") or syms.get("resolve_look")
    if syms.get("cc.cc_lookup") and not syms.get("cc_trim.resolve_art_look"):
        raise RuntimeError("feature_grain with the Color Creator entry needs feature_sec6_ext "
                           "(resolve_art_look keeps this ART-only pass off CC captures, #115)")
    if not resolve:
        raise RuntimeError("feature_grain requires feature_caduceus")
    selected = helpers.get("selected_modules", ())
    enable_ux = int("feature_art_ux" in selected)
    if enable_ux and "ux_grain_level" not in syms:
        raise RuntimeError("feature_grain with feature_art_ux requires ux_grain_level symbol")

    if "feature_high_res" in selected and "hr_grain" not in syms:
        raise RuntimeError("feature_grain: feature_high_res must be built first (hr_grain)")

    hk_wl = cfg["hooks"]["grain_wl_hook"]
    hk_al = cfg["hooks"]["grain_alloc_hook"]
    hk_fr = cfg["hooks"]["grain_free_hook"]
    hk_cs = cfg["hooks"]["grain_comb_sel_hook"]
    hk_c1 = cfg["hooks"]["grain_c1_hook"]

    src = (Path(__file__).resolve().parent / "grain.s").read_text()
    syms = {
        "E140_RESOLVE_LOOK": resolve,
        "E140_UX_GRAIN_LEVEL": syms.get("ux_grain_level", 0),
        "ENABLE_ART_UX_SLIDERS": enable_ux,
        # movie_4k_stutter.md fix 2: marker module feature_movie_still_fx (build option, default on in v0.5.0 releases)
        "ENABLE_STILL_ONLY_FX": int("feature_movie_still_fx" in selected),
        "ENABLE_HIGH_RES": int("feature_high_res" in selected),
        "E140_HR_GRAIN": syms.get("hr_grain", 0),
        "E140_WL_GF": WL_GF,
        "E140_WL_STOCK": WL_STOCK,
        "E140_ALLOC_GF": ALLOC_GF,
        "E140_GF_DEV_ENTRY": GF_DEV_ENTRY,
        "E140_WL_RESUME": hk_wl["resume"],
        "E140_ALLOC_RESUME": hk_al["resume"],
        "E140_FREE_CALL": hk_fr["resume_free"],
        "E140_COMB_SEL_RESUME": hk_cs["resume"],
        "E140_C1_CONT": C1_CONT,
        "E140_C1_EXIT": C1_EXIT,
    }
    syms["ENABLE_DEBUG_LOG"] = int("feature_debug_log" in helpers.get("selected_modules", ()))
    syms["E140_DL_GRAIN"] = helpers.get("symbols", {}).get("dl_grain", "0")
    syms["E140_DL_GALLOC"] = helpers.get("symbols", {}).get("dl_galloc", "0")
    syms["E140_DL_FREE"] = helpers.get("symbols", {}).get("dl_free", "0")
    _, pre = assemble_asm(src, CODE_AT, syms, audit=False)
    blob, out = assemble_asm(
        src, CODE_AT, syms, code_ranges=[(CODE_AT, pre["gr_gains"])], audit=True
    )
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(
            f"feature_grain overflow: {len(blob)} B > {CODE_LIMIT - CODE_AT} B"
        )

    edits = [{
        "kind": "0x100",
        "addr": f"0x{CODE_AT:08x}",
        "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": (
            f"feature_grain code ({len(blob)} B, "
            f"gr_wl=0x{out['gr_wl']:08x} gr_alloc=0x{out['gr_alloc']:08x} "
            f"gr_free=0x{out['gr_free']:08x} gr_sel=0x{out['gr_sel']:08x} "
            f"gr_c1=0x{out['gr_c1']:08x})"
        ),
    }]

    allowlisted = []
    for hk, sym_name, why in (
        (hk_wl, "gr_wl", "hook work-list dispatch -> gr_wl (0x8001 grain list)"),
        (hk_al, "gr_alloc", "hook tile alloc dispatch -> gr_alloc"),
        (hk_fr, "gr_free", "hook tile free dispatch -> gr_free"),
        (hk_cs, "gr_sel", "hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1)"),
        (hk_c1, "gr_c1", "hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain)"),
    ):
        site = int(hk["site"], 16)
        length = int(hk["length"])
        patch_bytes = _jmp_pad(assemble_asm, site, out[sym_name], length)
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": patch_bytes.hex(),
            "why": why,
        })
        allowlisted.append((site, site + length))

    return {
        "name": "feature_grain",
        "edits": edits,
        "allowlisted_sites": allowlisted,
    }
