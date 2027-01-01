"""feature_panapring: Panasonic lens aperture-ring support (SSC polling + AE Av override)."""
from __future__ import annotations

from pathlib import Path

# Proven Sec 1 tail upper window (0x60210078..0x60210800): sits cleanly above
# feature_crash_log (0x60210080..0x60210480) + packed v2 section gates, and below
# .hlc_ztab (0x602107d4) and feature_aspect_pano (0x602107f8).
SEC1_AT = 0x60210480
SEC1_LIMIT = 0x602107D4
SEC1_STANDALONE_AT = 0x60210380

RX_HOOKS = (
    ("panapring_rx_len_e", "pana_rx_E_hook", "RESUME_RX_E", "Validate extended SSC RX length (cmd E)"),
    ("panapring_rx_len_t", "pana_rx_T_hook", "RESUME_RX_T", "Validate extended SSC RX length (cmd T)"),
    ("panapring_rx_len_k", "pana_rx_K_hook", "RESUME_RX_K", "Validate extended SSC RX length (cmd K)"),
    ("panapring_rx_len_x", "pana_rx_X_hook", "RESUME_RX_X", "Validate extended SSC RX length (cmd X)"),
    ("panapring_rx_len_z", "pana_rx_Z_hook", "RESUME_RX_Z", "Validate extended SSC RX length (cmd Z)"),
)


def _make_padded_jmp(assemble_asm, site: int, target: int, slot_len: int) -> bytes:
    jmp, _ = assemble_asm(
        ".am33_2\n.text\n.global _start\n_start:\n jmp TGT\n",
        site,
        syms={"TGT": target},
        audit=False,
    )
    if len(jmp) != 5 or slot_len < 5:
        raise RuntimeError(f"feature_panapring: invalid 5 B jmp ({len(jmp)} B) for {slot_len} B slot at {site:#x}")
    return jmp + (b"\xCB" * (slot_len - 5))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    assemble_multi_asm = helpers["assemble_multi_asm"]
    reloc = helpers.get("reloc")
    base = int(cfg["stock"]["main_base"], 16)
    hooks = cfg["hooks"]
    state_u = int(cfg["ram_slots"]["panapring_state"], 16)

    syms = {
        "PANA_STATE":       state_u,
        "PROP_GET":         int(cfg["services"]["prop_getter"], 16),
        "SSC_DECODE_U16":   0x600FB161,
        "LENS_GET_SLOT0":   0x601F2415,
        "MODE_GET":         0x602BFEF9,
        "SUBMODE_GET":      0x6020D875,
        "RX_ERR_EXIT":      0x601FCB45,
        "RESUME_INIT_CLR":  int(hooks["panapring_init_clr"]["resume"], 16),
        "RESUME_PKT_PARSE": int(hooks["panapring_pkt_parse"]["resume"], 16),
        "RESUME_CMD_TX":    int(hooks["panapring_cmd_tx"]["resume"], 16),
        "RESUME_AV":        int(hooks["panapring_av_override"]["resume"], 16),
    }
    for cfg_key, _, sym_name, _ in RX_HOOKS:
        syms[sym_name] = int(hooks[cfg_key]["resume"], 16)

    src = (Path(__file__).resolve().parent / "panapring.s").read_text()

    if reloc is not None:
        sec1_at = SEC1_AT
        # Size .text_av cleanly before committing reloc allocation
        sized_secs, _ = assemble_multi_asm(
            src,
            regions={".text": (sec1_at, SEC1_LIMIT), ".text_av": (0x61225000, 0x61227000)},
            syms=syms,
            audit=False,
        )
        # v0.5.2-test15: the Section 6 window is full (the mix-scale clamp grew core), so the AV code goes to the
        # Section 1 extension when there is one (Sec 1 is copied first; .text_av calls only Sec 1/2 code)
        av_alloc = helpers.get("reloc1") or reloc
        av_at = av_alloc.allocate("feature_panapring_av", len(sized_secs[".text_av"]))
        secs, out = assemble_multi_asm(
            src,
            regions={".text": (sec1_at, SEC1_LIMIT), ".text_av": (av_at, av_at + len(sized_secs[".text_av"]) + 32)},
            syms=syms,
            audit=True,
        )
        if len(secs[".text_av"]) != av_alloc.placements[-1].size:
            raise RuntimeError(
                f"feature_panapring: .text_av size changed after relocation ({len(secs['.text_av'])} != {reloc.placements[-1].size})"
            )
    else:
        # Standalone / non-reloc build: pack Sec 1 + AV contiguous in Sec 1 tail
        sized_secs, _ = assemble_multi_asm(
            src,
            regions={".text": (SEC1_STANDALONE_AT, SEC1_LIMIT), ".text_av": (SEC1_STANDALONE_AT + 800, SEC1_LIMIT)},
            syms=syms,
            audit=False,
        )
        sec1_at = SEC1_STANDALONE_AT
        av_at = (sec1_at + len(sized_secs[".text"]) + 3) & ~3
        secs, out = assemble_multi_asm(
            src,
            regions={".text": (sec1_at, SEC1_LIMIT), ".text_av": (av_at, SEC1_LIMIT)},
            syms=syms,
            audit=True,
        )

    sec1_blob = secs[".text"]
    av_blob = secs[".text_av"]
    for addr, blob, label in ((sec1_at, sec1_blob, "Sec 1 tail"), (av_at, av_blob, "AE Av wrapper")):
        if bytes(main_dec[addr - base : addr - base + len(blob)]) != b"\xff" * len(blob):
            raise RuntimeError(f"feature_panapring: {label} {addr:#x}..{addr+len(blob):#x} is not erased flash")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{sec1_at:08x}",
            "expect": "ff" * len(sec1_blob),
            "new": sec1_blob.hex(),
            "why": f"feature_panapring Sec 1 SSC hooks in Sec 1 tail ({len(sec1_blob)} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{av_at:08x}",
            "expect": "ff" * len(av_blob),
            "new": av_blob.hex(),
            "why": f"feature_panapring AE Av override code ({len(av_blob)} B, pana_get_av=0x{out['pana_get_av']:08x})",
        },
    ]
    allow_sites: list[tuple[int, int]] = []

    hook_specs = [
        ("panapring_init_clr",    "pana_init_clr_hook",  "Clear panapring magic/valid on lens info init"),
        ("panapring_pkt_parse",   "pana_pkt_parse_hook", "Decode Panasonic aperture-ring 2-byte SSC field"),
        ("panapring_cmd_tx",      "pana_cmd_tx_hook",    "Set aperture-ring sub-field request bit in SSC cmd"),
        *[(k, s, w) for k, s, _, w in RX_HOOKS],
        ("panapring_av_override", "pana_av_hook",        "Override prop_get(0x80ca) with Panasonic ring Av"),
    ]
    for cfg_key, sym_name, why in hook_specs:
        hk = hooks[cfg_key]
        site = int(hk["site"], 16)
        exp = bytes.fromhex(hk["stock_hex"])
        actual = main_dec[site - base : site - base + len(exp)]
        if actual != exp:
            raise RuntimeError(f"feature_panapring: mismatch at {site:#x} ({cfg_key}): {actual.hex()} != {exp.hex()}")
        patched = _make_padded_jmp(assemble_asm, site, out[sym_name], len(exp))
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": exp.hex(),
            "new": patched.hex(),
            "why": f"feature_panapring: {why}",
        })
        allow_sites.append((site, site + len(exp)))

    pana_state = int(cfg["ram_slots"]["panapring_state"], 16)
    return {
        "name": "feature_panapring",
        "edits": edits,
        "allowlisted_sites": allow_sites,
        "fixed_ram": [(pana_state, pana_state + 16)],
        "symbols": {k: hex(v) for k, v in out.items()},
    }
