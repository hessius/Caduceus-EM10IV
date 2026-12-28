"""#36: shared Caduceus look core + selectable ART / Color Wheel entry points.

Builds one deterministic module for any of:
  - ``--film-entry=art-mode``    (ART Filter only; stock Color Creator untouched)
  - ``--film-entry=color-wheel`` (Color Creator only; stock ART Filters untouched)
  - ``--film-entry=both``        (both entry points, one shared pipeline)

Layout:
  Section 1 tail 0x60210090..<0x602107e0 : shared core (+ ART hooks when enabled); layout v2 (#51) with the
                                          Sec 6 extension: allocator-placed in 0x61225000.. instead, hooks gated
  Section 3 tail 0x605b1e40..<0x605b1ff0 : Color Wheel resolver + WB-tint bypass
  Ext Sec 6     0x61227800..<0x61227bc0 : Color Creator Vividness/Highlight/Shadow trims (#117)
  Ext Sec 6     0x61227bc0..<0x61227c00 : 64 B trimmed CC record copy (runtime scratch)
  Section 9 tail 0x6143a1f0..<0x6143a7e0 : ART look labels/initials

The two entry points share exactly one copy of cc_sel/cc_hl/fs_hook/fs_apply.
"""
from __future__ import annotations

from pathlib import Path

SEC1_AT = 0x60210090
SEC1_LIMIT = 0x602107E0
SEC3_CC_AT = 0x605B1E40
SEC3_CC_LIMIT = 0x605B1FF0
# #117: Color Creator trims in extended Sec 6 (needs feature_sec6_ext):
# code + table at CC_TRIM_AT, 64 B trimmed record copy (runtime scratch) at CC_REC.
CC_TRIM_AT = 0x61227800
CC_REC = 0x61227BC0
CC_TRIM_END = 0x61227C00
SEC9_AT = 0x6143A1F0
# Stock tone control (Highlight/Midtone/Shadow -7..7), used by look_hms.s; first bytes checked before linking.
TONE_KNOTS = 0x6035DB2E       # (a0 = s16[5] block, a1 = s16[8] knots), call [],16
TONE_BEND = 0x6035DDEF        # (a0 = 256 x u16 LUT, a1 = knots, d0 = flag), call [d2,d3,a2,a3],16
TONE_FNS_STOCK = {
    TONE_KNOTS: "f060850718f8c00cf2d0f264f89304f8600218",
    TONE_BEND: "fafe90fef89320431c4714fcdd82ac4e60",
}
SEC9_LIMIT = 0x6143A7E0


def _make_jmp(assemble_asm, src_addr: int, tgt_addr: int, total_len: int) -> bytes:
    nops = "nop\n" * (total_len - 5)
    src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
    blob, _ = assemble_asm(src, src_addr, {"tgt": tgt_addr}, audit=False)
    if len(blob) != total_len:
        raise RuntimeError(f"expected {total_len}B jmp+nop, got {len(blob)}")
    return blob


def _assemble_blob(assemble_asm, src: str, base: int, syms: dict, code_end_sym: str | None = None):
    """Assemble once for symbols, then again with the code-range opcode audit."""
    _, pre = assemble_asm(src, base, syms, audit=False)
    if code_end_sym:
        blob, out = assemble_asm(
            src, base, syms, code_ranges=[(base, pre[code_end_sym])], audit=True
        )
    else:
        blob, out = assemble_asm(src, base, syms, audit=True)
    return blob, out


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    film_entry = helpers.get("film_entry") or "art-mode"
    if film_entry not in ("art-mode", "color-wheel", "both"):
        raise RuntimeError(f"unknown film_entry {film_entry!r}")
    enable_art = int(film_entry in ("art-mode", "both"))
    enable_cc = int(film_entry in ("color-wheel", "both"))
    enable_cc_trim = int(bool(enable_cc) and "feature_sec6_ext" in helpers.get("selected_modules", ()))

    hk_dev = cfg["hooks"]["dev_stage_gamma_hook"]
    hk_sel = cfg["hooks"]["color_selector_sel"]
    hk_hl = cfg["hooks"]["color_selector_hl"]
    hk_wb = cfg["hooks"]["wb_gain_cc_hook"]
    hk_art = cfg["hooks"]["art_effect_key_map"]
    hk_lvm = cfg["hooks"]["art_lv_mono"]
    hk_la = cfg["hooks"]["label_builder_a"]
    hk_lb = cfg["hooks"]["label_builder_b"]

    site_dev = int(hk_dev["site"], 16)
    site_sel = int(hk_sel["site"], 16)
    site_hl = int(hk_hl["site"], 16)
    site_wb = int(hk_wb["site"], 16)
    site_art = int(hk_art["site"], 16)
    site_lvm = int(hk_lvm["site"], 16)
    site_la = int(hk_la["site"], 16)
    site_lb = int(hk_lb["site"], 16)

    svc = cfg["services"]
    ram = cfg["ram_slots"]
    ui = cfg["ui"]
    here = Path(__file__).resolve().parent

    core_syms = {
        "E140_GAMMA_STAGE": hk_dev["callee"],
        "E140_HOOK_RESUME": hex(int(hk_dev["resume"], 16)),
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
        "ENABLE_ART": enable_art,
        "ENABLE_CC": enable_cc,
        # --mix-scale / --mix-scale2 (marker modules): wide colour mix, port/docs/v0.5.2_mix_range.md
        "ENABLE_MIX_SCALE": int("feature_mix_scale" in helpers.get("selected_modules", ())),
        "ENABLE_MIX_SCALE2": int("feature_mix_scale2" in helpers.get("selected_modules", ())),
        # Non-zero placeholder so the first pass keeps the 5-byte jmp encoding;
        # replaced by the real entry_cc symbol on the second pass.
        "E140_CC_LOOKUP": hex(SEC3_CC_AT),
    }

    # --look-hms (marker module): per-look Highlights/Midtones/Shadows, port/docs/look_hms.md. The helper goes to the
    # Section 1 extension: copied before the stage's Sec 2 hook site can run, and the Sec 6 window is nearly full.
    hms_blob = None
    if "feature_look_hms" in helpers.get("selected_modules", ()):
        reloc1 = helpers.get("reloc1")
        if reloc1 is None:
            raise RuntimeError("feature_look_hms: needs feature_sec1_ext and layout v2")
        for addr, stock_hex in TONE_FNS_STOCK.items():
            off = addr - int(cfg["stock"]["main_base"], 16)
            if main_dec[off:off + len(stock_hex) // 2].hex() != stock_hex:
                raise RuntimeError(f"feature_look_hms: stock tone code at {addr:#x} differs")
        hms_src = (here / "look_hms.s").read_text()
        hms_syms = {"E140_TONE_KNOTS": TONE_KNOTS, "E140_TONE_BEND": TONE_BEND}
        sized, _ = assemble_asm(hms_src, SEC1_AT, hms_syms, audit=False)
        hms_at = reloc1.allocate("feature_look_hms", len(sized))
        hms_blob, hms_out = assemble_asm(hms_src, hms_at, hms_syms, audit=True)
        if len(hms_blob) != len(sized) or hms_out["hms_tone"] != hms_at:
            raise RuntimeError("feature_look_hms: size or entry changed at the allocated base")
        core_syms["E140_HMS_TONE"] = hex(hms_at)
    core_syms["ENABLE_LOOK_HMS"] = int(hms_blob is not None)

    core_src = (here / "core.s").read_text()
    # #51 v2 layout: the core moves to the allocator's Sec 6 extension window and its five Sec 2 hooks go
    # through section gates (port/scripts/section_gate.py). Not with feature_base_curve: its Sec 2 tail
    # wrapper is reached by an UNGATED hook and calls resolve_look, so the core must stay in Sec 1 there.
    reloc = helpers.get("reloc")
    if "feature_base_curve" in helpers.get("selected_modules", ()):
        reloc = None
    core_at = SEC1_AT
    if reloc is not None:   # pass 1: size at the legacy base; pass 2: assemble at the allocated base
        sized, _ = assemble_asm(core_src, SEC1_AT, core_syms, audit=False)
        core_at = reloc.allocate("feature_caduceus core", len(sized))
    _, pre_core = assemble_asm(core_src, core_at, core_syms, audit=False)
    data_start = pre_core["data_start"]
    core_blob, core_out = assemble_asm(
        core_src, core_at, core_syms, code_ranges=[(core_at, data_start)], audit=True
    )
    if reloc is not None:
        if len(core_blob) != reloc.placements[-1].size:
            raise RuntimeError(f"caduceus core size changed at its relocated base: "
                               f"{len(core_blob)} != {reloc.placements[-1].size} B")
    elif SEC1_AT + len(core_blob) > SEC1_LIMIT:
        raise RuntimeError(
            f"caduceus core overflowed Section 1 tail: {len(core_blob)} B > {SEC1_LIMIT - SEC1_AT}"
        )

    edits = []
    allow = []
    symbols = {k: hex(v) for k, v in core_out.items()}

    if hms_blob is not None:
        edits.append({
            "kind": "0x100",
            "addr": f"0x{hms_at:08x}",
            "expect": "ff" * len(hms_blob),
            "new": hms_blob.hex(),
            "why": f"feature_look_hms hms_tone in Sec 1 ext ({len(hms_blob)} B): look Highlights/Midtones/Shadows "
                   f"through the stock tone bend",
        })

    entry_cc_out = None
    cc_blob = b""
    if enable_cc:
        entry_cc_syms = {
            "E140_PROP_GETTER": svc["prop_getter"],
            "E140_PROP_HUE_KEY": ui["prop_cc_hue_key"],
            "ENABLE_CC_TRIM": enable_cc_trim,
            "E140_CC_TRIM": hex(CC_TRIM_AT),
            "E140_CORE_RESOLVE_LOOK": hex(core_out["resolve_look"]),
            "E140_WB_CC_RUN": hk_wb["cc_run"],
            "E140_WB_CC_SKIP": hk_wb["cc_skip"],
        }
        entry_cc_src = (here / "entry_cc.s").read_text()
        cc_blob, entry_cc_out = _assemble_blob(
            assemble_asm, entry_cc_src, SEC3_CC_AT, entry_cc_syms, "data_start"
        )
        if SEC3_CC_AT + len(cc_blob) > SEC3_CC_LIMIT:
            raise RuntimeError(
                f"color-wheel entry overflowed Section 3 free tail: "
                f"{len(cc_blob)} B > {SEC3_CC_LIMIT - SEC3_CC_AT}"
            )

        # Second pass: resolve the core -> entry_cc continuation target.
        core_syms["E140_CC_LOOKUP"] = hex(entry_cc_out["cc_lookup"])
        core_blob2, core_out2 = assemble_asm(
            core_src, core_at, core_syms,
            code_ranges=[(SEC1_AT, data_start)], audit=True
        )
        if len(core_blob2) != len(core_blob):
            raise RuntimeError("core size changed after CC continuation linkage")
        core_blob, core_out = core_blob2, core_out2
        symbols.update({k: hex(v) for k, v in core_out.items()})
        symbols.update({f"cc.{k}": hex(v) for k, v in entry_cc_out.items()})

    edits.append({
        "kind": "0x100",
        "addr": f"0x{core_at:08x}",
        "expect": "ff" * len(core_blob),
        "new": core_blob.hex(),
        "why": (
            f"caduceus_core ({film_entry}) shared HSL/CCM/Tone pipeline in "
            f"{'proven sec-1 tail' if reloc is None else 'Sec 6 extension #51 window'} ({len(core_blob)} B, "
            f"cc_sel=0x{core_out['cc_sel']:08x} cc_hl=0x{core_out['cc_hl']:08x} "
            f"fs_hook=0x{core_out['fs_hook']:08x} fs_apply=0x{core_out['fs_apply']:08x} "
            f"resolve_look=0x{core_out['resolve_look']:08x})"
        ),
    })

    if enable_cc:
        edits.append({
            "kind": "0x100",
            "addr": f"0x{SEC3_CC_AT:08x}",
            "expect": "ff" * len(cc_blob),
            "new": cc_blob.hex(),
            "why": (
                f"entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass "
                f"in proven sec-3 free tail ({len(cc_blob)} B, "
                f"cc_lookup=0x{entry_cc_out['cc_lookup']:08x})"
            ),
        })
        if enable_cc_trim:
            trim_syms = {
                "E140_PROP_GETTER": svc["prop_getter"],
                "E140_PROP_VIVID_KEY": ui["prop_cc_vivid_key"],
                "E140_PROP_HIGHLIGHT_KEY": ui["prop_highlight_key"],
                "E140_PROP_SHADOW_KEY": ui["prop_shadow_key"],
                "E140_CC_REC": hex(CC_REC),
                "E140_PROP_PICMODE_KEY": ui["prop_picmode_key"],
                "E140_CORE_RESOLVE_LOOK": hex(core_out["resolve_look"]),
            }
            trim_blob, trim_out = _assemble_blob(
                assemble_asm, (here / "cc_trim.s").read_text(), CC_TRIM_AT, trim_syms, "data_start"
            )
            if trim_out["cc_trim"] != CC_TRIM_AT:
                raise RuntimeError("cc_trim must be the first symbol of cc_trim.s")
            if CC_TRIM_AT + len(trim_blob) > CC_REC:
                raise RuntimeError(f"cc_trim overflowed its Sec 6 range: {len(trim_blob)} B > {CC_REC - CC_TRIM_AT}")
            edits.append({
                "kind": "0x100",
                "addr": f"0x{CC_TRIM_AT:08x}",
                "expect": "ff" * len(trim_blob),
                "new": trim_blob.hex(),
                "why": (
                    f"Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 "
                    f"({len(trim_blob)} B, cc_trim=0x{CC_TRIM_AT:08x})"
                ),
            })
            edits.append({
                "kind": "0x100",
                "addr": f"0x{CC_REC:08x}",
                "expect": "ff" * (CC_TRIM_END - CC_REC),
                "new": "00" * (CC_TRIM_END - CC_REC),
                "why": "Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6",
            })
            symbols.update({f"cc_trim.{k}": hex(v) for k, v in trim_out.items()})
            symbols["cc_rec"] = hex(CC_REC)
        jmp_wb = _make_jmp(assemble_asm, site_wb, entry_cc_out["cc_wb"], 9)
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site_wb:08x}",
            "expect": hk_wb["stock_hex"],
            "new": jmp_wb.hex(),
            "why": "Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb",
        })
        allow.append((site_wb, site_wb + 9))

    jmp_sel = _make_jmp(assemble_asm, site_sel, core_out["cc_sel"], 7)
    jmp_hl = _make_jmp(assemble_asm, site_hl, core_out["cc_hl"], 6)
    jmp_dev = _make_jmp(assemble_asm, site_dev, core_out["fs_hook"], 5)
    edits += [
        {
            "kind": "0x100",
            "addr": f"0x{site_sel:08x}",
            "expect": hk_sel["stock_hex"],
            "new": jmp_sel.hex(),
            "why": "Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_hl:08x}",
            "expect": hk_hl["stock_hex"],
            "new": jmp_hl.hex(),
            "why": "Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site_dev:08x}",
            "expect": hk_dev["stock_hex"],
            "new": jmp_dev.hex(),
            "why": "Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook",
        },
    ]
    allow += [(site_sel, site_sel + 7), (site_hl, site_hl + 6), (site_dev, site_dev + 5)]

    if enable_art:
        jmp_art = _make_jmp(assemble_asm, site_art, core_out["art_key_hook"], 6)
        jmp_lvm = _make_jmp(assemble_asm, site_lvm, core_out["lv_mono_hook"], 5)
        edits += [
            {
                "kind": "0x100",
                "addr": f"0x{site_art:08x}",
                "expect": hk_art["stock_hex"],
                "new": jmp_art.hex(),
                "why": "Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook",
            },
            {
                "kind": "0x100",
                "addr": f"0x{site_lvm:08x}",
                "expect": hk_lvm["stock_hex"],
                "new": jmp_lvm.hex(),
                "why": "Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook",
            },
        ]
        allow += [(site_art, site_art + 6), (site_lvm, site_lvm + 5)]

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
        lbl_blob, lbl_out = _assemble_blob(
            assemble_asm, lbl_src, SEC9_AT, lbl_syms, "art_tables"
        )
        if SEC9_AT + len(lbl_blob) > SEC9_LIMIT:
            raise RuntimeError(
                f"entry_art_mode labels overflowed Section 9 tail: "
                f"{len(lbl_blob)} B > {SEC9_LIMIT - SEC9_AT}"
            )
        edits.append({
            "kind": "0x100",
            "addr": f"0x{SEC9_AT:08x}",
            "expect": "ff" * len(lbl_blob),
            "new": lbl_blob.hex(),
            "why": (
                f"entry_art_mode look labels/initials in proven sec-9 tail "
                f"({len(lbl_blob)} B, hookA=0x{lbl_out['hookA']:08x} hookB=0x{lbl_out['hookB']:08x})"
            ),
        })
        jmp_la = _make_jmp(assemble_asm, site_la, lbl_out["hookA"], 6)
        jmp_lb = _make_jmp(assemble_asm, site_lb, lbl_out["hookB"], 6)
        edits += [
            {
                "kind": "0x100",
                "addr": f"0x{site_la:08x}",
                "expect": hk_la["stock_hex"],
                "new": jmp_la.hex(),
                "why": "Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA",
            },
            {
                "kind": "0x100",
                "addr": f"0x{site_lb:08x}",
                "expect": hk_lb["stock_hex"],
                "new": jmp_lb.hex(),
                "why": "Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB",
            },
        ]
        allow += [(site_la, site_la + 6), (site_lb, site_lb + 6)]
        symbols.update({f"lbl.{k}": hex(v) for k, v in lbl_out.items()})

    return {
        "name": "feature_caduceus",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": symbols,
    }
