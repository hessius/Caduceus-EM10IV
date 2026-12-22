"""Playback look name (feature_play_name, #164 part 2, opt-in build option --play-name).

PLAY -> INFO shows the look name stored in the picture's EXIF UserComment ("Caduceus <ver>|<name>|...", written by
feature_exif_name; old "Caduceus <name>" too) in place of the picture-mode text. Pictures without it keep stock text.

Hook B 0x60d290ed (detail-view GUI, Sec 6, no gate) arms a block with its task id around the stock call
0x60d2b18e, which fetches the shown picture's still info synchronously; hook A 0x602f3163 (still-info filler,
Sec 2, through a section gate) reads the UserComment only while armed by the running task. The name is shown
through string id 0x7ff2, resolved by feature_art_ux's osd_str_resolve (ENABLE_PLAY_NAME). Storage: one uncached
128 B block from malloc_unc_128, pointer at P+44. Code in the v2 Sec 6 ext reloc window.
Evidence and design: port/docs/v0.5.2_exif_recipe.md section 8 (emulator-only / analysis/guess).
"""
from __future__ import annotations

from pathlib import Path

PN_STRID = 0x7FF2
# context checked at build time (stock bytes around both sites and the callees' entries)
CTX = (
    (0x602F3168, "5c188003fccd01a00000"),   # mov (24,sp),a0; mov 3,d0; mov 0xa001,d1: d0, d1, a0 reloaded after A
    (0x60D290F2, None),                      # resume of B (checked via hooks.play_name_b.resume)
    (0x60D2B392, "dd"),                      # 0x60d2b18e d1 = 0 path: call 0x607eba3d (getter object)
    (0x60D2B3A3, "f0f2"),                    # calls (a2) = vt+8 still-info getter, unconditional for d1 = 0
    (0x60C6421A, "92828f01"),                # tag search entry: mov a0,a2; mov d0,d2; mov 1,d3
    (0x600317AC, "305080"),                  # get_tid: mov (0x8050),d0
    (0x60022804, "fac88000"),                # malloc_unc_128: cmp 128,d0
)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_play_name: not free in this layout (needs layout v2 + feature_sec6_ext)")
    syms_in = helpers.get("symbols", {})
    if "p_get" not in syms_in:
        raise RuntimeError("feature_play_name requires feature_sd_loader (missing p_get symbol)")
    if "feature_art_ux" not in helpers.get("selected_modules", set()):
        raise RuntimeError("feature_play_name requires feature_art_ux (osd_str_resolve resolves id 0x7ff2)")

    base = int(cfg["stock"]["main_base"], 16)

    def stock(a: int, n: int) -> str:
        return bytes(main_dec[a - base: a - base + n]).hex()

    ha, hb = cfg["hooks"]["play_name_a"], cfg["hooks"]["play_name_b"]
    for hk in (ha, hb):
        if stock(int(hk["site"], 16), hk["length"]) != hk["stock_hex"]:
            raise RuntimeError(f"feature_play_name: site {hk['site']} is not stock")
    for a, h in CTX:
        if h is not None and stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_play_name: context at {a:#x} not stock")

    syms = {
        "E140_P_GET": syms_in["p_get"],
        "E140_GET_TID": int(cfg["services"]["get_tid"], 16) if "get_tid" in cfg.get("services", {}) else 0x600317AC,
        "E140_MALLOC_UNC": 0x60022804,
        "E140_PICMODE_STRID": int(hb["callee"], 16),
        "E140_FILL_SUB": int(ha["callee"], 16),
        "E140_TAG_SEARCH": 0x60C6421A,
        "E140_PLAY_HANDLE": 0x62256738,
        "E140_PN_A_RESUME": int(ha["resume"], 16),
        "E140_PN_B_RESUME": int(hb["resume"], 16),
        "PN_STRID": PN_STRID,
    }
    src = (Path(__file__).resolve().parent / "play_name.s").read_text()
    sized, pre = assemble_asm(src, 0x61225000, syms, audit=False)
    code_len = pre["pn_code_end"] - 0x61225000
    code_at = reloc.allocate("feature_play_name", len(sized))
    blob, out = assemble_asm(src, code_at, syms, code_ranges=[(code_at, code_at + code_len)], audit=True)
    if len(blob) != reloc.placements[-1].size:
        raise RuntimeError(f"feature_play_name size changed at relocated base: {len(blob)} B")
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](blob[:code_len], code_at, "feature_play_name")
    helpers["audit_no_image_stores"](blob[:code_len], code_at, "feature_play_name")

    edits = [{
        "kind": "0x100",
        "addr": f"0x{code_at:08x}",
        "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": f"feature_play_name code ({len(blob)} B, pn_a=0x{out['pn_a']:08x}, pn_b=0x{out['pn_b']:08x})",
    }]
    for hk, tgt, why in ((ha, out["pn_a"], "still-info filler -> pn_a (UserComment look name, gated Sec 2 site)"),
                         (hb, out["pn_b"], "detail-view picture-mode string id -> pn_b (show look name, id 0x7ff2)")):
        site = int(hk["site"], 16)
        jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", site, {"tgt": tgt}, audit=False)
        if len(jmp) != hk["length"]:
            raise RuntimeError(f"feature_play_name: jmp at {hk['site']} is {len(jmp)} B, site is {hk['length']} B")
        edits.append({"kind": "0x100", "addr": hk["site"], "expect": hk["stock_hex"], "new": jmp.hex(),
                      "why": f"{hk['site']} {why}"})
    return {
        "name": "feature_play_name",
        "edits": edits,
        "allowlisted_sites": [(int(h["site"], 16), int(h["site"], 16) + h["length"]) for h in (ha, hb)],
        "symbols": {"play_name." + k: hex(v) for k, v in out.items()},
        # emulator test entry points (test_em10iv_emu.mjs testPlayName)
        "metadata": {"play_name": {k: hex(out[k]) for k in ("pn_a", "pn_b", "pn_parse")} | {"strid": hex(PN_STRID), "p_get": hex(int(str(syms_in["p_get"]), 0))}},
    }
