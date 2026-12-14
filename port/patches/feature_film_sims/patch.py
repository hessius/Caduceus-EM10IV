"""Stage 5 patch: Option A Color Creator film simulation pipeline (color_selector HSL + v4 CCM + Tone LUT)."""
from __future__ import annotations

from pathlib import Path


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk_dev = cfg["hooks"]["dev_stage_gamma_hook"]
    hk_sel = cfg["hooks"]["color_selector_sel"]
    hk_hl = cfg["hooks"]["color_selector_hl"]
    hk_wb = cfg["hooks"]["wb_gain_cc_hook"]

    site_dev = int(hk_dev["site"], 16)
    resume_dev = int(hk_dev["resume"], 16)
    site_sel = int(hk_sel["site"], 16)
    site_hl = int(hk_hl["site"], 16)
    site_wb = int(hk_wb["site"], 16)

    svc = cfg["services"]
    ram = cfg["ram_slots"]
    ui = cfg["ui"]

    # Proven Section 1 tail: 0x60210078..0x60210800 (1,928 B).
    # Leave 24B head guard (0x60210078..0x60210090) and >=32B tail guard (< 0x602107e0).
    cave_at = 0x60210090
    cave_limit = 0x602107E0

    s_path = Path(__file__).resolve().parent / "film_sims.s"
    syms = {
        "E140_GAMMA_STAGE": hk_dev["callee"],
        "E140_HOOK_RESUME": hex(resume_dev),
        "E140_COLOR_TARGET": hk_sel["color_target"],
        "E140_STOCK_OTHER": hk_sel["stock_other"],
        "E140_HL_RESUME": hk_hl["resume"],
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_P_POOL1_LO": ram["p_pool1_lo"],
        "E140_P_POOL1_HI": ram["p_pool1_hi"],
        "E140_P_MAGIC": ram["p_magic"],
        "E140_PROP_GETTER": svc["prop_getter"],
        "E140_PROP_PICMODE_KEY": ui["prop_picmode_key"],
        "E140_PROP_PICMODE_CC": str(ui["prop_picmode_cc_raw"]),
        "E140_PROP_HUE_KEY": ui["prop_cc_hue_key"],
        "E140_CCM_PACK": svc["ccm_pack"],
        "E140_WB_CC_RUN": hk_wb["cc_run"],
        "E140_WB_CC_SKIP": hk_wb["cc_skip"],
    }
    src_text = s_path.read_text()
    _, pre_syms = assemble_asm(src_text, cave_at, syms, audit=False)
    data_addr = pre_syms["data_start"]
    blob, out_syms = assemble_asm(
        src_text, cave_at, syms, code_ranges=[(cave_at, data_addr)], audit=True
    )
    if cave_at + len(blob) > cave_limit:
        raise RuntimeError(
            f"film_sims overflowed Section 1 tail: {len(blob)} B > {cave_limit - cave_at}"
        )

    def make_jmp(src_addr: int, tgt_addr: int, total_len: int) -> bytes:
        nops = "nop\n" * (total_len - 5)
        jmp_src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
        b, _ = assemble_asm(jmp_src, src_addr, {"tgt": tgt_addr}, audit=False)
        assert len(b) == total_len, f"expected {total_len}B jmp+nop, got {len(b)}: {b.hex()}"
        return b

    jmp_dev = make_jmp(site_dev, out_syms["fs_hook"], 5)
    jmp_sel = make_jmp(site_sel, out_syms["cc_sel"], 7)
    jmp_hl = make_jmp(site_hl, out_syms["cc_hl"], 6)
    jmp_wb = make_jmp(site_wb, out_syms["cc_wb"], 9)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{cave_at:08x}",
            "expect": ("ff" * len(blob)),
            "new": blob.hex(),
            "why": f"Stage 5 Option A film_sims pipeline in proven sec-1 tail ({len(blob)} B, fs_apply=0x{out_syms['fs_apply']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_sel:08x}",
            "expect": hk_sel["stock_hex"],
            "new": jmp_sel.hex(),
            "why": "Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route Color Creator via color_builder)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_hl:08x}",
            "expect": hk_hl["stock_hex"],
            "new": jmp_hl.hex(),
            "why": "Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_dev:08x}",
            "expect": hk_dev["stock_hex"],
            "new": jmp_dev.hex(),
            "why": "Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_wb:08x}",
            "expect": hk_wb["stock_hex"],
            "new": jmp_wb.hex(),
            "why": "Hook wb_gain_calc @ 0x603c2862 -> sec-1 cc_wb (bypass Color Creator WB wheel tint when look active)",
        },
    ]
    return {
        "name": "feature_film_sims",
        "edits": edits,
        "allowlisted_sites": [
            (site_sel, site_sel + 7),
            (site_hl, site_hl + 6),
            (site_dev, site_dev + 5),
            (site_wb, site_wb + 9),
        ],
        "symbols": {k: hex(v) for k, v in out_syms.items()},
    }
