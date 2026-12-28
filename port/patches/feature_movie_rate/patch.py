"""movie_4k_stutter.md fix 1 (build option --movie-rate, default on in v2 full-ux/full-art releases):
film sims in ART slots record at full movie frame rate. Hooks both stock per-ART-filter rate readers (Sec 2)
and skips the divider table for an active Caduceus look. Code in the v2 Sec 6 extension (allocator window),
both sites through section gates (JMP_TEMPLATES in port/scripts/section_gate.py). emulator-only."""
from __future__ import annotations

from pathlib import Path


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_movie_rate: not free in this layout (needs layout v2 + feature_sec6_ext: "
                           "the Sec 1/Sec 2 tails of the legacy layout are full)")
    resolve = helpers.get("symbols", {}).get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_movie_rate requires feature_caduceus (missing resolve_look symbol)")
    base = int(cfg["stock"]["main_base"], 16)
    ha, hb, hk_ = cfg["hooks"]["movie_rate_a"], cfg["hooks"]["movie_rate_b"], cfg["hooks"]["movie_rate_k"]
    for hk in (ha, hb, hk_):
        a = int(hk["site"], 16)
        if bytes(main_dec[a - base:a - base + 5]).hex() != hk["stock_hex"]:
            raise RuntimeError(f"feature_movie_rate: site {hk['site']} is not stock")
    # mr_k sound choice: user_sid_get (`mov d0,d1; exthu d1; cmp 0,d1`) and the join after stock's prop_getter call
    for a, want in ((int(hk_["user_sid_get"], 16), "811da500"), (int(hk_["sound"], 16), "8501fc86")):
        if bytes(main_dec[a - base:a - base + 4]).hex() != want:
            raise RuntimeError(f"feature_movie_rate: 0x{a:08x} is not stock")
    syms = {
        "E140_RESOLVE_LOOK": resolve,
        "E140_RA_RESUME": ha["resume"], "E140_RA_LT100": ha["lt100"], "E140_RA_ACTIVE": ha["active"],
        "E140_RB_RESUME": hb["resume"], "E140_RB_LT100": hb["lt100"], "E140_RB_ACTIVE": hb["active"],
        "E140_RK_STOCK": hk_["resume"], "E140_RK_NORMAL": hk_["normal"],
        "E140_RK_SOUND": hk_["sound"], "E140_USER_SID_GET": hk_["user_sid_get"],
    }
    # feature_lv_bloom (marker): live-view Bloom preview at the stock Soft Focus rate (port/docs/lv_bloom_jitter.md)
    lv_bloom = "feature_lv_bloom" in helpers.get("selected_modules", ())
    syms["ENABLE_LV_BLOOM"] = int(lv_bloom)
    hc = cfg["hooks"]["lv_bloom_rate"]
    if lv_bloom:
        all_syms = helpers.get("symbols", {})
        site = int(hc["site"], 16)
        if bytes(main_dec[site - base:site - base + 8]).hex() != hc["stock_hex"]:
            raise RuntimeError(f"feature_movie_rate: site {hc['site']} is not stock")
        if "ux_glow_lv" not in all_syms:
            raise RuntimeError("feature_lv_bloom requires feature_art_ux (missing ux_glow_lv symbol)")
        syms.update({
            "E140_RESOLVE_ART": all_syms.get("cc_trim.resolve_art_look") or resolve,   # as in feature_halation
            "E140_UX_GLOW_LV": all_syms["ux_glow_lv"], "E140_RC_MODE": hc["mode"],
            "E140_RC_RESUME": hc["resume"], "E140_LB_LAST": hc["last"],
        })
    src = (Path(__file__).resolve().parent / "movie_rate.s").read_text()
    sized, _ = assemble_asm(src, 0x61225000, syms, audit=False)
    code_at = reloc.allocate("feature_movie_rate", len(sized))
    blob, out = assemble_asm(src, code_at, syms, audit=True)
    if len(blob) != reloc.placements[-1].size:
        raise RuntimeError(f"feature_movie_rate size changed at its relocated base: {len(blob)} B")
    edits = [{
        "kind": "0x100", "addr": f"0x{code_at:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
        "why": f"feature_movie_rate code ({len(blob)} B, mr_a=0x{out['mr_a']:08x} mr_b=0x{out['mr_b']:08x})",
    }]
    allow = []
    for hk, sym, why in ((ha, "mr_a", "reader A imgpro_rate_calc"), (hb, "mr_b", "reader B movie_rate_query"),
                         (hk_, "mr_k", "recorder kind pick (Diorama pm 106 time-lapse)")):
        site = int(hk["site"], 16)
        jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", site, {"tgt": out[sym]},
                              audit=False)
        if len(jmp) != 5:
            raise RuntimeError(f"feature_movie_rate: expected a 5 B jmp, got {len(jmp)}")
        edits.append({"kind": "0x100", "addr": hk["site"], "expect": hk["stock_hex"], "new": jmp.hex(),
                      "why": f"movie frame-rate divider {why} @ {hk['site']} -> {sym} (skip for active looks; mr_k: normal movie kind for active looks)"})
        allow.append((site, site + 5))
    if lv_bloom:
        site = int(hc["site"], 16)
        jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n nop\n nop\n nop\n", site,
                              {"tgt": out["mr_c"]}, audit=False)
        if len(jmp) != 8:
            raise RuntimeError(f"feature_movie_rate: expected 8 B, got {len(jmp)}")
        edits.append({"kind": "0x100", "addr": hc["site"], "expect": hc["stock_hex"], "new": jmp.hex(),
                      "why": f"live-view rate change check @ {hc['site']} -> mr_c (recompute when the Bloom preview changes)"})
        allow.append((site, site + 8))
    return {"name": "feature_movie_rate", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"movie_rate." + k: hex(v) for k, v in out.items()}}
