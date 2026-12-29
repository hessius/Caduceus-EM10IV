"""Option B patch (#14): ART Filter UX film simulation pipeline + look name labels (E140 v1.1)."""
from __future__ import annotations

from pathlib import Path


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk_dev = cfg["hooks"]["dev_stage_gamma_hook"]
    hk_sel = cfg["hooks"]["color_selector_sel"]
    hk_hl = cfg["hooks"]["color_selector_hl"]
    hk_art = cfg["hooks"]["art_effect_key_map"]
    hk_lvm = cfg["hooks"]["art_lv_mono"]
    hk_la = cfg["hooks"]["label_builder_a"]
    hk_lb = cfg["hooks"]["label_builder_b"]

    site_dev = int(hk_dev["site"], 16)
    resume_dev = int(hk_dev["resume"], 16)
    site_sel = int(hk_sel["site"], 16)
    site_hl = int(hk_hl["site"], 16)
    site_art = int(hk_art["site"], 16)
    site_lvm = int(hk_lvm["site"], 16)
    site_la = int(hk_la["site"], 16)
    site_lb = int(hk_lb["site"], 16)

    svc = cfg["services"]
    ram = cfg["ram_slots"]
    ui = cfg["ui"]

    # Proven Section 1 tail: 0x60210078..0x60210800 (1,928 B).
    # Leave 24B head guard and >=32B tail guard (< 0x602107e0).
    sec1_at = 0x60210090
    sec1_limit = 0x602107E0

    # Proven Section 9 tail: 0x6143a1d4..0x6143a800 (1,580 B).
    # Leave 28B head guard (0x6143a1d4..0x6143a1f0) and >=32B tail guard (< 0x6143a7e0).
    sec9_at = 0x6143A1F0
    sec9_limit = 0x6143A7E0

    here = Path(__file__).resolve().parent
    pipe_syms = {
        "E140_GAMMA_STAGE": hk_dev["callee"],
        "E140_HOOK_RESUME": hex(resume_dev),
        "E140_COLOR_TARGET": hk_sel["color_target"],
        "E140_STOCK_OTHER": hk_sel["stock_other"],
        "E140_HL_RESUME": hk_hl["resume"],
        "E140_ART_NATURAL": hk_art["natural_target"],
        "E140_ART_STOCK": hk_art["stock_art"],
        "E140_ART_NON_ART": hk_art["stock_non_art"],
        "E140_LV_MONO_ONE": hk_lvm["ret_one"],
        "E140_LV_MONO_RESUME": hk_lvm["resume"],
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_P_POOL1_LO": ram["p_pool1_lo"],
        "E140_P_POOL1_HI": ram["p_pool1_hi"],
        "E140_P_MAGIC": ram["p_magic"],
        "P_SD_STATE": 6,
        "E140_PROP_GETTER": svc["prop_getter"],
        "E140_PROP_PICMODE_KEY": ui["prop_picmode_key"],
        "E140_PROP_ART_VAR_KEY": ui["prop_art_var_key"],
        "E140_CCM_PACK": svc["ccm_pack"],
    }
    pipe_src = (here / "art_filter.s").read_text()
    _, pre_pipe = assemble_asm(pipe_src, sec1_at, pipe_syms, audit=False)
    pipe_blob, out_pipe = assemble_asm(
        pipe_src,
        sec1_at,
        pipe_syms,
        code_ranges=[(sec1_at, pre_pipe["data_start"])],
        audit=True,
    )
    if sec1_at + len(pipe_blob) > sec1_limit:
        raise RuntimeError(
            f"art_filter overflowed Section 1 tail: {len(pipe_blob)} B > {sec1_limit - sec1_at}"
        )

    lbl_syms = {
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_P_POOL1_LO": ram["p_pool1_lo"],
        "E140_P_POOL1_HI": ram["p_pool1_hi"],
        "E140_P_MAGIC": ram["p_magic"],
        "E140_LBL_A_RET": hk_la["ret"],
        "E140_LBL_A_T1": hk_la["t1"],
        "E140_LBL_A_NEXT": hk_la["next"],
        "E140_LBL_B_RET": hk_lb["ret"],
        "E140_LBL_B_T1": hk_lb["t1"],
        "E140_LBL_B_NEXT": hk_lb["next"],
    }
    lbl_src = (here / "art_labels.s").read_text()
    if "feature_art_ux" in helpers.get("selected_modules", ()):   # osd_icon_hook draws the look tiles
        lbl_src = ".set ICON_TILES, 1\n" + lbl_src
    _, pre_lbl = assemble_asm(lbl_src, sec9_at, lbl_syms, audit=False)
    lbl_blob, out_lbl = assemble_asm(
        lbl_src,
        sec9_at,
        lbl_syms,
        code_ranges=[(sec9_at, pre_lbl["art_tables"])],
        audit=True,
    )
    if sec9_at + len(lbl_blob) > sec9_limit:
        raise RuntimeError(
            f"art_labels overflowed Section 9 tail: {len(lbl_blob)} B > {sec9_limit - sec9_at}"
        )

    def make_jmp(src_addr: int, tgt_addr: int, total_len: int) -> bytes:
        nops = "nop\n" * (total_len - 5)
        jmp_src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
        b, _ = assemble_asm(jmp_src, src_addr, {"tgt": tgt_addr}, audit=False)
        assert len(b) == total_len, f"expected {total_len}B jmp+nop, got {len(b)}: {b.hex()}"
        return b

    jmp_dev = make_jmp(site_dev, out_pipe["fs_hook"], 5)
    jmp_sel = make_jmp(site_sel, out_pipe["cc_sel"], 7)
    jmp_hl = make_jmp(site_hl, out_pipe["cc_hl"], 6)
    jmp_art = make_jmp(site_art, out_pipe["art_key_hook"], 6)
    jmp_lvm = make_jmp(site_lvm, out_pipe["lv_mono_hook"], 5)
    jmp_la = make_jmp(site_la, out_lbl["hookA"], 6)
    jmp_lb = make_jmp(site_lb, out_lbl["hookB"], 6)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{sec1_at:08x}",
            "expect": ("ff" * len(pipe_blob)),
            "new": pipe_blob.hex(),
            "why": (
                f"Option B 31-slot ART Filter pipeline in proven sec-1 tail ({len(pipe_blob)} B, "
                f"fs_apply=0x{out_pipe['fs_apply']:08x} art_key_hook=0x{out_pipe['art_key_hook']:08x} "
                f"lv_mono_hook=0x{out_pipe['lv_mono_hook']:08x})"
            ),
        },
        {
            "kind": "0x100",
            "addr": f"0x{sec9_at:08x}",
            "expect": ("ff" * len(lbl_blob)),
            "new": lbl_blob.hex(),
            "why": (
                f"Option B 31-slot ART Filter look labels & initials in proven sec-9 tail ({len(lbl_blob)} B, "
                f"hookA=0x{out_lbl['hookA']:08x} hookB=0x{out_lbl['hookB']:08x})"
            ),
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_art:08x}",
            "expect": hk_art["stock_hex"],
            "new": jmp_art.hex(),
            "why": "Hook effect_key_map @ 0x6035712a -> sec-1 art_key_hook (route active 31 ART slots via {0,0,2})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_lvm:08x}",
            "expect": hk_lvm["stock_hex"],
            "new": jmp_lvm.hex(),
            "why": "Hook is_lv_mono @ 0x6031968f -> sec-1 lv_mono_hook (clear LV B&W flag for active Grainy/Dramatic looks)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_sel:08x}",
            "expect": hk_sel["stock_hex"],
            "new": jmp_sel.hex(),
            "why": "Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route ART looks via color_builder)",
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
            "addr": f"0x{site_la:08x}",
            "expect": hk_la["stock_hex"],
            "new": jmp_la.hex(),
            "why": "Hook label_by_value @ 0x60deaf1e -> sec-9 hookA (display 31-slot ART look names & initials)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_lb:08x}",
            "expect": hk_lb["stock_hex"],
            "new": jmp_lb.hex(),
            "why": "Hook label_from_src @ 0x60deaf9b -> sec-9 hookB (display 31-slot ART look names & initials)",
        },
    ]
    all_syms = {f"pipe.{k}": hex(v) for k, v in out_pipe.items()}
    all_syms.update({f"lbl.{k}": hex(v) for k, v in out_lbl.items()})
    return {
        "name": "feature_art_filter",
        "edits": edits,
        "allowlisted_sites": [
            (site_art, site_art + 6),
            (site_lvm, site_lvm + 5),
            (site_sel, site_sel + 7),
            (site_hl, site_hl + 6),
            (site_dev, site_dev + 5),
            (site_la, site_la + 6),
            (site_lb, site_lb + 6),
        ],
        "symbols": all_syms,
    }
