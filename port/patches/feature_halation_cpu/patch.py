"""Opt-in highlight-threshold CPU halation (Y > 224 glow pass + 30s WDT, #99)."""
from __future__ import annotations

from pathlib import Path
import struct

REGIONS = {
    ".hlc_entry": (0x6143A68C, 0x6143A7FC),  # Sec 9 tail (368 B): hlc_sf_final + h6_arow
    ".hlc_run":   (0x6121BD8C, 0x6121BEFC),  # Sec 6 tail Part A (368 B): hl_run + h6_map
    ".hlc_passb": (0x605B1E88, 0x605B1FFC),  # Sec 3 tail (372 B): h6_pa + h6_pb + h6_band
    ".hlc_hot":   (0x61378E54, 0x61378FFC),  # Sec 7 tail (424 B): h6_crow + h6_p1 + h6_close
    ".hlc_pc":    (0x6055B750, 0x6055B7FC),  # Sec 2 tail (172 B): h6_pc
    ".hlc_open":  (0x6121BF18, 0x6121BFA8),  # Sec 6 tail Part B (144 B): h6_li + gc_open + tabs
    ".hlc_box":   (0x607477C0, 0x607477FC),  # Sec 4 tail (60 B): h6_box
    ".hlc_x98":   (0x6055B690, 0x6055B6AC),  # Sec 2 tail head (28 B): hl_x98 (freed Sec 5 for feature_grain)
    ".hlc_ztab":  (0x602107D4, 0x602107FC),  # Sec 1 tail (40 B, data-only): h6_z (33 B)
    ".hlc_data":  (0x6121BFC8, 0x6121BFFC),  # Sec 6 tail Part C (52 B, data-only): hl_tint + hl_gm
}

THR = 224
GMAX = (112, 176, 240)  # Low / Med / High
ZTAB = (32,) + tuple((32 + x - 1) // x for x in range(1, 33))  # ceil(32 / x), x=0..32
TINTS = {
    "red":   (48, -24,  72),
    "amber": (56, -48,  48),
    "warm":  (56, -36,  30),
    "cool":  (48,  48, -20),
}
ORDER = ("red", "amber", "warm", "cool")


def _tint_rows(swap: bool) -> list[tuple[int, int, int]]:
    rows = []
    for name in ORDER:
        dy, c0, c1 = TINTS[name]
        rows.append((dy, c1, c0) if swap else (dy, c0, c1))
    return rows


def render_source(*, swap: bool = False) -> str:
    src = (Path(__file__).resolve().parent / "halation_cpu.s").read_text()
    tl = "\n".join(
        "    .long " + ",".join(str(v) for v in row)
        for row in _tint_rows(swap)
    )
    return (
        src.replace("{thr}", str(THR))
        .replace("{gmax}", ",".join(str(v) for v in GMAX))
        .replace("{tint}", tl)
        .replace("{ztab}", ",".join(str(v) for v in ZTAB))
    )


def build(cfg: dict, main_dec: bytes, helpers: dict, *, swap: bool = False) -> dict:
    assemble_multi_asm = helpers["assemble_multi_asm"]
    syms_in = helpers.get("symbols", {})
    # #115: ART-only pass. With the Color Creator entry, use resolve_art_look ("no look" in CC,
    # whatever the job key); ART-only builds have no cc_trim.* symbols and keep resolve_look.
    resolve = syms_in.get("cc_trim.resolve_art_look") or syms_in.get("resolve_look")
    if syms_in.get("cc.cc_lookup") and not syms_in.get("cc_trim.resolve_art_look"):
        raise RuntimeError("feature_halation_cpu with the Color Creator entry needs feature_sec6_ext "
                           "(resolve_art_look keeps this ART-only pass off CC captures, #115)")
    if not resolve:
        raise RuntimeError("feature_halation_cpu requires feature_caduceus")
    selected = helpers.get("selected_modules", ())
    enable_ux = int("feature_art_ux" in selected)
    if enable_ux and "ux_hl_stage" not in syms_in:
        raise RuntimeError("feature_halation_cpu with feature_art_ux requires ux_hl_stage symbol")
    enable_border = int("feature_border" in selected)
    if enable_border:
        if not enable_ux:
            raise RuntimeError("feature_halation_cpu with feature_border requires feature_art_ux")
        if "ux_border_level" not in syms_in or "bd_run" not in syms_in:
            raise RuntimeError("feature_halation_cpu with feature_border requires ux_border_level and bd_run symbols")

    svc = cfg["services"]
    hk_sf = cfg["hooks"]["halation_cpu_sf_word"]
    hk_w1 = cfg["hooks"]["halation_cpu_wdt_1"]
    hk_w2 = cfg["hooks"]["halation_cpu_wdt_2"]

    syms = {
        "E140_RESOLVE_LOOK": resolve,
        "E140_UX_HL_STAGE": syms_in.get("ux_hl_stage", 0),
        "ENABLE_ART_UX_SLIDERS": enable_ux,
        "ENABLE_BORDER": enable_border,
        "E140_UX_BORDER_LEVEL": syms_in.get("ux_border_level", 0),
        "E140_BD_RUN": syms_in.get("bd_run", 0),
        # movie_4k_stutter.md fix 2: marker module feature_movie_still_fx (build option, default on in v0.5.0 releases)
        "ENABLE_STILL_ONLY_FX": int("feature_movie_still_fx" in selected),
        "E140_MALLOC": svc["malloc"],
        "E140_FREE": svc["free"],
        "E140_LOCK": svc["bus_lock"],
        "E140_UNLOCK": svc["bus_unlock"],
        "E140_FLUSH": svc["cache_flush"],
        "E140_WINMAP": svc["bus_winmap"],
        "E140_MODEGET": svc["bus_modeget"],
        "E140_MODESET": svc["bus_modeset"],
        "E140_BUFIDX": svc["job_bufidx"],
        "E140_SF_INTERMEDIATE": hk_sf["sf_intermediate"],
        "E140_SF_FINAL": hk_sf["sf_final"],
        "E140_SF_OUT": hk_sf["sf_out"],
    }

    syms["ENABLE_DEBUG_LOG"] = int("feature_debug_log" in helpers.get("selected_modules", ()))
    syms["E140_DL_HALO"] = helpers.get("symbols", {}).get("dl_halo", "0")
    regions = dict(REGIONS)
    if "feature_sec6_ext" in selected:
        # Free the whole Sec 2 tail for the section-load gates (port/scripts/section_gate.py).
        # h6_pc / hl_x98 are only reached from hlc_run, i.e. after the gated SF-final entry.
        regions[".hlc_pc"] = (0x6122A000, 0x6122A0AC)
        regions[".hlc_x98"] = (0x6122A0B0, 0x6122A0CC)

    reloc = helpers.get("reloc")
    if reloc is not None:
        # #51 v2 layout: every entry into this module is gated (SF-final pointer gate; hl_* gates) or comes
        # from its own code, so the early-tail pieces move into the allocator's Sec 6 extension window
        # (same per-piece budgets; the Sec 6 tail pieces stay: that tail hosts no gates).
        for sec in (".hlc_entry", ".hlc_passb", ".hlc_hot", ".hlc_box", ".hlc_ztab"):
            lo, hi = regions[sec]
            sz = 408 if (sec == ".hlc_entry" and enable_border and hi - lo < 408) else (hi - lo)
            at = reloc.allocate(f"feature_halation_cpu {sec}", sz)
            regions[sec] = (at, at + sz)

    src = render_source(swap=swap)
    blobs, out = assemble_multi_asm(src, regions, syms, audit=False)
    code_ranges_by_sec = {}
    for sec, (lo, _) in regions.items():
        if sec in (".hlc_data", ".hlc_ztab"):
            code_ranges_by_sec[sec] = []
        elif sec == ".hlc_open":
            code_ranges_by_sec[sec] = [(lo, out["gc_btab"])]
        else:
            code_ranges_by_sec[sec] = [(lo, lo + len(blobs[sec]))]

    blobs, out = assemble_multi_asm(
        src, regions, syms, code_ranges_by_sec=code_ranges_by_sec, audit=True
    )

    if out["hl_tint"] % 4 != 0:
        raise RuntimeError(f"hl_tint misaligned: 0x{out['hl_tint']:08x}")

    edits = []
    for sec, (lo, hi) in regions.items():
        blob = blobs[sec]
        edits.append({
            "kind": "0x100",
            "addr": f"0x{lo:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_halation_cpu {sec} ({len(blob)}/{hi - lo} B)",
        })

    allowlisted = []

    sf_site = int(hk_sf["site"], 16)
    sf_len = int(hk_sf["length"])
    sf_new = struct.pack("<I", out["hlc_sf_final"]).hex()
    edits.append({
        "kind": "0x100",
        "addr": f"0x{sf_site:08x}",
        "expect": hk_sf["stock_hex"],
        "new": sf_new,
        "why": (
            f"hook SF final work-list word 0x{sf_site:08x} "
            f"-> hlc_sf_final=0x{out['hlc_sf_final']:08x}"
        ),
    })
    allowlisted.append((sf_site, sf_site + sf_len))

    for hk, why in (
        (hk_w1, "halation-cpu WDT timeout 10s -> 30s (site 1)"),
        (hk_w2, "halation-cpu WDT timeout 10s -> 30s (site 2)"),
    ):
        site = int(hk["site"], 16)
        length = int(hk["length"])
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": hk["new_hex"],
            "why": why,
        })
        allowlisted.append((site, site + length))

    return {
        "name": "feature_halation_cpu",
        "edits": edits,
        "allowlisted_sites": allowlisted,
        "symbols": {
            "hlc_sf_final": f"0x{out['hlc_sf_final']:08x}",
            "hl_run": f"0x{out['hl_run']:08x}",
            "gc_open": f"0x{out['gc_open']:08x}",
            "hl_tint": f"0x{out['hl_tint']:08x}",
            "hl_gm": f"0x{out['hl_gm']:08x}",
        },
    }
