"""#37 Tier -1: per-look v4 base curve (gamma row pointer rewrite)."""
from __future__ import annotations

from pathlib import Path

SEC2_AT = 0x6055B6B0
SEC2_LIMIT = 0x6055B7F0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["base_curve_gamma_hook"]
    site = int(hk["site"], 16)
    resume = int(hk["resume"], 16)
    core = helpers.get("symbols", {})
    resolve_look = core.get("resolve_look")
    if not resolve_look:
        raise RuntimeError("feature_base_curve requires feature_caduceus (missing resolve_look symbol)")
    syms = {
        "E140_GAMMA_SELECT": hk["callee"],
        "E140_GAMMA_RETURN": hex(resume),
        "E140_RESOLVE_LOOK": resolve_look,
    }
    here = Path(__file__).resolve().parent
    src = (here / "base_curve.s").read_text()
    _, pre = assemble_asm(src, SEC2_AT, syms, audit=False)
    blob, out = assemble_asm(src, SEC2_AT, syms, code_ranges=[(SEC2_AT, pre["curve_tbl"])], audit=True)
    if SEC2_AT + len(blob) > SEC2_LIMIT:
        raise RuntimeError(f"base_curve overflowed Section 2 tail: {len(blob)} B > {SEC2_LIMIT - SEC2_AT}")

    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["gm_e"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError(f"expected 5 B gamma hook jump, got {len(jmp_blob)}")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{SEC2_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_base_curve wrapper in proven sec-2 tail ({len(blob)} B, gm_e=0x{out['gm_e']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite)",
        },
    ]
    return {
        "name": "feature_base_curve",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
        "symbols": {k: hex(v) for k, v in out.items()},
    }
