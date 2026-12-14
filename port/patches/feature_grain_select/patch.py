"""Experimental per-look grain combiner selector (effect_id 2 -> Film)."""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x605B1E90
CODE_LIMIT = 0x605B1F80


def build(cfg, main_dec, helpers):
    assemble_asm = helpers["assemble_asm"]
    hook = cfg["hooks"]["grain_select_hook"]
    # #115: ART-only pass. With the Color Creator entry, use resolve_art_look ("no look" in CC,
    # whatever the job key); ART-only builds have no cc_trim.* symbols and keep resolve_look.
    resolve = helpers.get("symbols", {}).get("cc_trim.resolve_art_look") or helpers.get("symbols", {}).get("resolve_look")
    if helpers.get("symbols", {}).get("cc.cc_lookup") and not helpers.get("symbols", {}).get("cc_trim.resolve_art_look"):
        raise RuntimeError("feature_grain_select with the Color Creator entry needs feature_sec6_ext "
                           "(resolve_art_look keeps this ART-only pass off CC captures, #115)")
    if not resolve:
        raise RuntimeError("feature_grain_select requires feature_caduceus")
    src = (Path(__file__).resolve().parent / "select.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, {"E140_RESOLVE_LOOK": resolve},
                             code_ranges=[(CODE_AT, CODE_AT + 0x80)], audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError("grain_select overflow")
    edits = [{
        "kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": f"feature_grain_select code ({len(blob)} B, gs_e=0x{out['gs_e']:08x})",
    }]
    site = int(hook["site"], 16)
    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["gs_e"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError("grain_select hook must be 5 B")
    edits.append({"kind": "0x100", "addr": f"0x{site:08x}",
                  "expect": hook["stock_hex"], "new": jmp_blob.hex(),
                  "why": "grain selector: look effect_id 2 -> combiner 35"})
    return {"name": "feature_grain_select", "edits": edits,
            "allowlisted_sites": [(site, site + 5)]}
