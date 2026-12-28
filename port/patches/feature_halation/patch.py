"""Per-look Bloom / Halation Tint / Clarity via 0x80 job flag + Combiner 11/12 (#99)."""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x61378C80
CODE_LIMIT = 0x61378FE0
C11_RET = 0x603ADCC7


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
    syms_in = helpers.get("symbols", {})
    # #115: ART-only pass. With the Color Creator entry, use resolve_art_look ("no look" in CC,
    # whatever the job key); ART-only builds have no cc_trim.* symbols and keep resolve_look.
    resolve = syms_in.get("cc_trim.resolve_art_look") or syms_in.get("resolve_look")
    if syms_in.get("cc.cc_lookup") and not syms_in.get("cc_trim.resolve_art_look"):
        raise RuntimeError("feature_halation with the Color Creator entry needs feature_sec6_ext "
                           "(resolve_art_look keeps this ART-only pass off CC captures, #115)")
    if not resolve:
        raise RuntimeError("feature_halation requires feature_caduceus")

    hk_wl = cfg["hooks"]["halation_wl_hook"]
    hk_w = cfg["hooks"]["halation_weight_hook"]
    hk_c11 = cfg["hooks"]["halation_c11_hook"]
    selected = helpers.get("selected_modules", ())
    has_grain = int("feature_grain" in selected)
    has_halation_cpu = int("feature_halation_cpu" in selected)
    enable_ux = int("feature_art_ux" in selected)
    if enable_ux and any(k not in syms_in for k in ("ux_hl_should_run", "ux_hl_weight", "ux_glow_lv")):
        raise RuntimeError("feature_halation with feature_art_ux requires ux_hl_should_run, ux_hl_weight & ux_glow_lv")
    # #113: live-view Bloom preview (stills LV, type 0x0030), ART-UX builds only (the
    # shipping config; the non-UX + halation_cpu layout has no room for it in the
    # Section 7 tail). Build option: marker module feature_lv_bloom (#166). Recipes from before the option always had
    # the preview, so the frozen-layout rebuild keeps it.
    enable_lv_bloom = int(enable_ux and ("feature_lv_bloom" in selected or helpers.get("layout") == "legacy-frozen"))

    src = (Path(__file__).resolve().parent / "halation.s").read_text()
    syms = {
        "E140_RESOLVE_LOOK": resolve,
        "E140_UX_HL_SHOULD_RUN": syms_in.get("ux_hl_should_run", 0),
        "E140_UX_HL_WEIGHT": syms_in.get("ux_hl_weight", 0),
        "E140_UX_GLOW_LV": syms_in.get("ux_glow_lv", 0),
        "ENABLE_LV_BLOOM": enable_lv_bloom,
        "ENABLE_ART_UX_SLIDERS": enable_ux,
        "E140_WL_RESUME": hk_wl["resume"],
        "E140_WL_ART": hk_wl["art_wl"],
        "E140_W_RESUME": hk_w["resume"],
        "E140_C11_RET": hex(C11_RET),
        "E140_C11_EXIT": hk_c11["exit"],
        "ENABLE_GRAIN": has_grain,
        # movie_4k_stutter.md fix 2: marker module feature_movie_still_fx (build option, default on in v0.5.0 releases)
        "ENABLE_STILL_ONLY_FX": int("feature_movie_still_fx" in selected),
        "ENABLE_HALATION_CPU": has_halation_cpu,
        # rc7 camera report (border gone on Split Glow with Halation High): see ART_FX_FLAGS in halation.s
        "ENABLE_FX_CLEAR": int(helpers.get("layout") != "legacy-frozen"),
    }
    # #51 v2 layout: all three hooks are gated (Sec 2 sites), so the code moves out of the Sec 7 tail into
    # the allocator's Sec 6 extension window.
    reloc = helpers.get("reloc")
    code_at = CODE_AT
    if reloc is not None:
        sized, _ = assemble_asm(src, CODE_AT, syms, audit=False)
        code_at = reloc.allocate("feature_halation", len(sized))
    _, pre = assemble_asm(src, code_at, syms, audit=False)
    blob, out = assemble_asm(
        src, code_at, syms, code_ranges=[(code_at, pre["hl_data"])], audit=True
    )
    if reloc is not None:
        if len(blob) != reloc.placements[-1].size:
            raise RuntimeError(f"feature_halation size changed at its relocated base: {len(blob)} B")
    else:
        code_limit = 0x61378E54 if has_halation_cpu else CODE_LIMIT
        if CODE_AT + len(blob) > code_limit:
            raise RuntimeError(
                f"feature_halation overflow: {len(blob)} B > {code_limit - CODE_AT} B"
            )

    edits = [{
        "kind": "0x100",
        "addr": f"0x{code_at:08x}",
        "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": (
            f"feature_halation code ({len(blob)} B, "
            f"hl_wl=0x{out['hl_wl']:08x} hl_w=0x{out['hl_w']:08x} "
            f"hl_c11=0x{out['hl_c11']:08x})"
        ),
    }]

    allowlisted = []
    for hk, sym_name, why in (
        (hk_wl, "hl_wl", "hook work-list dispatch -> hl_wl (job+16 |= 0x80)"),
        (hk_w, "hl_w", "hook Soft Focus weight fn -> hl_w (bloom/halation/clarity)"),
        (hk_c11, "hl_c11", "hook Combiner 11 tail -> hl_c11 (tinted chroma spread)"),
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
        "name": "feature_halation",
        "edits": edits,
        "allowlisted_sites": allowlisted,
    }
