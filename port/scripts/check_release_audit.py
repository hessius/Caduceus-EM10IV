#!/usr/bin/env python3
"""Release-audit coverage for --xpan and --movie-rate builds (needs the MN10300 toolchain). Writes nothing to dist/ or port/releases/.

For legacy and v2 layouts, builds the module set of an --xpan release (full-ux, --sharp-off, video rotation on,
and the v2 test stack with --movie-4k-150 --rs-probe) and runs both audits the release path runs: the builder's
own allowlist audit and the toolchain-free --from-edits audit (config allowlist only).
Negative test: an edit on a stock site that is not registered is still refused.

  python3 port/scripts/check_release_audit.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402


# docs/xpan_scp_tile.md section 3.3 + docs/xpan_af.md section 4: exact site -> length
SCP_SITES = {0x60df93f8: 4, 0x60df93fc: 2, 0x60dff75a: 4, 0x60dff75e: 2, 0x6108b2c0: 12, 0x60e24eee: 4, 0x60e24ef4: 2,
             0x60e24f1f: 4, 0x60e24f25: 2, 0x610779c4: 12, 0x60d994f4: 36, 0x60baacef: 6}


def main() -> int:
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    dec = by_kind[0x100]["dec"]
    V052 = ["sharp_off", "ir_swap", "video_rot", "xpan", "movie_log", "movie_rate", "movie_still_fx", "border", "exif_name", "rec_limit",
            "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look", "del_yes", "movie_s2", "sec1_ext",
            "btn_fn", "selftest", "lv_bloom", "crash_log", "panapring"]
    V053 = V052 + ["look_hms"]
    cases = [
        ("legacy xpan", "legacy", "full-ux", ["sharp_off", "xpan", "video_rot"], "feature_aspect_pano"),
        ("v2 xpan", "v2", "full-ux", ["sharp_off", "xpan", "video_rot"], "feature_aspect_pano"),
        ("v2 xpan test-v2 stack", "v2", "full-ux", ["sharp_off", "movie_4k_150", "rs_probe", "xpan", "video_rot"],
         "feature_aspect_pano"),
        ("v2 xpan+border", "v2", "full-ux", ["sharp_off", "xpan", "video_rot", "border", "movie_rate", "movie_still_fx"],
         "feature_border"),
        # docs/movie_4k_stutter.md: the release default (movie_rate + movie_still_fx) on both release bases, alone and
        # stacked with the other flags (gate pools: the two Sec 2 gates must land in the Sec 2 / Sec 1 tail, never Sec 7)
        ("v2 movie_rate full-ux", "v2", "full-ux", ["sharp_off", "video_rot", "movie_rate", "movie_still_fx"],
         "feature_movie_rate"),
        ("v2 movie_rate full-art", "v2", "full-art", ["sharp_off", "video_rot", "movie_rate", "movie_still_fx"],
         "feature_movie_rate"),
        ("v2 movie_rate + every flag", "v2", "full-ux",
         ["sharp_off", "ir_swap", "movie_4k_150", "video_rot", "xpan", "movie_log", "rs_probe", "movie_rate",
          "movie_still_fx"], "feature_movie_rate"),
        # #142 crash logger: the rc5 release flag set plus --crash-log (v2: cl_nmi fixed at 0x60210080 in the Sec 1 tail,
        # gates packed around it), alone and with every flag; legacy keeps cl_nmi in the Sec 6 ext
        ("v2 rc5 flags + crash_log", "v2", "full-ux",
         ["sharp_off", "video_rot", "movie_log", "movie_rate", "movie_still_fx", "crash_log"], "feature_crash_log"),
        ("v2 every flag + crash_log", "v2", "full-ux",
         ["sharp_off", "ir_swap", "movie_4k_150", "video_rot", "xpan", "movie_log", "rs_probe", "movie_rate",
          "movie_still_fx", "crash_log"], "feature_crash_log"),
        # rc6: rc5 flags + --crash-log + --border (movie_still_fx is border's prerequisite), then with ir_swap + rs_probe too
        ("v2 rc5 flags + crash_log + border", "v2", "full-ux",
         ["sharp_off", "xpan", "video_rot", "movie_log", "movie_4k_150", "movie_rate", "movie_still_fx", "crash_log",
          "border"], "feature_crash_log"),
        ("v2 full set + border + ir_swap + rs_probe", "v2", "full-ux",
         ["sharp_off", "ir_swap", "xpan", "video_rot", "movie_log", "movie_4k_150", "rs_probe", "movie_rate",
          "movie_still_fx", "crash_log", "border", "exif_name"], "feature_exif_name"),
        # v0.5.0 release defaults (--sharp-off plus the flags the builder turns on itself), on both release bases
        ("v2 v0.5.0 defaults full-ux", "v2", "full-ux",
         ["sharp_off", "video_rot", "xpan", "movie_log", "border", "movie_rate", "movie_still_fx", "crash_log",
          "exif_name"], "feature_exif_name"),
        ("v2 v0.5.0 defaults full-art", "v2", "full-art",
         ["sharp_off", "video_rot", "xpan", "movie_log", "border", "movie_rate", "movie_still_fx", "crash_log",
          "exif_name"], "feature_exif_name"),
        ("v2 v0.5.0 defaults + panapring", "v2", "full-ux",
         ["sharp_off", "ir_swap", "video_rot", "xpan", "movie_log", "movie_4k_150", "movie_rate",
          "movie_still_fx", "crash_log", "border", "exif_name", "panapring"], "feature_panapring"),
        # v0.5.2: the screenshot module (heap state, refusal codes) no longer fits the Sec 6 window alone; with
        # it on, the Section 1 extension is needed (every v0.5.2 recipe has it; without it the build refuses)
        ("v2 v0.5.0 defaults + screenshot", "v2", "full-ux",
         ["sharp_off", "ir_swap", "video_rot", "xpan", "movie_log", "movie_4k_150", "movie_rate",
          "movie_still_fx", "crash_log", "border", "exif_name", "sec1_ext", "screenshot"], "feature_screenshot"),
        ("v2 v0.5.0 defaults + lens_corr", "v2", "full-ux",
         ["sharp_off", "ir_swap", "video_rot", "xpan", "movie_log", "movie_4k_150", "movie_rate",
          "movie_still_fx", "crash_log", "border", "exif_name", "lens_corr"], "feature_lens_corr"),
        # the v0.5.1 options with the aperture ring and both button functions (one shared set of value lists, no feature_btn_fn).
        # Needs the Section 1 extension: without it the Sec 6 window is too small for all of these
        ("v2 v0.5.1 options + panapring + lens_corr + screenshot", "v2", "full-ux",
         ["sharp_off", "video_rot", "xpan", "movie_log", "movie_rate", "movie_still_fx", "crash_log", "border", "exif_name", "rec_limit",
          "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look", "panapring", "sec1_ext", "lens_corr",
          "screenshot"], "feature_screenshot"),
        # v0.5.2: with feature_btn_fn, which owns five of the value lists; release defaults, then every experimental option too
        ("v2 v0.5.2 defaults + lens_corr + screenshot", "v2", "full-ux", V052 + ["lens_corr", "screenshot"], "feature_lens_corr"),
        ("v2 v0.5.2 experimental + lens_corr + screenshot", "v2", "full-ux",
         V052 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "look_hms", "play_name", "lens_corr", "screenshot"],
         "feature_screenshot"),
        ("v2 v0.5.3 defaults + lens_corr + screenshot", "v2", "full-ux", V053 + ["lens_corr", "screenshot"], "feature_look_hms"),
        ("v2 v0.5.2 defaults + lens_corr + screenshot + small_target", "v2", "full-ux", V052 + ["lens_corr", "screenshot", "small_target"],
         "feature_small_target"),
        ("v2 v0.5.2 defaults + small_target + pro_capture, without lens_corr", "v2", "full-ux", V052 + ["small_target", "pro_capture"], "feature_pro_capture"),
        ("v2 v0.5.2 experimental + small_target + pro_capture + menu_a2", "v2", "full-ux",
         V052 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "play_name", "lens_corr", "screenshot",
                 "small_target", "pro_capture", "menu_a2"], "feature_pro_capture"),
        ("v2 v0.5.2 defaults + lens_corr + screenshot + scp_button", "v2", "full-ux", V052 + ["lens_corr", "screenshot", "scp_toggle", "scp_button"],
         "feature_scp_button"),
        ("v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button", "v2", "full-ux",
         V052 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "play_name", "lens_corr", "screenshot",
                 "small_target", "pro_capture", "menu_a2", "scp_toggle", "scp_button"], "feature_scp_button"),
        ("v2 v0.5.2 defaults + pro_capture + menu_a2 + high_res", "v2", "full-ux", V052 + ["small_target", "pro_capture", "menu_a2", "high_res"], "feature_high_res"),
        ("v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button + high_res", "v2", "full-ux",
         V052 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "play_name", "lens_corr", "screenshot",
                 "small_target", "pro_capture", "menu_a2", "scp_toggle", "scp_button", "high_res"], "feature_high_res"),
        ("v2 v0.5.3 defaults + live_info", "v2", "full-ux", V053 + ["live_info"], "feature_live_info"),
        ("v2 v0.5.2 defaults + usb_charge_log", "v2", "full-ux", V052 + ["usb_charge_log"], "feature_usb_charge_log"),
        ("v2 v0.5.2 defaults + usb_charge_log + trace", "v2", "full-ux", V052 + ["usb_charge_log", "trace"], "feature_trace"),
        ("v2 v0.5.2 defaults + usb_live", "v2", "full-ux", V052 + ["usb_live"], "feature_usb_live"),
        ("v2 v0.5.2 defaults + usb_live + usb_charge_log", "v2", "full-ux", V052 + ["usb_live", "usb_charge_log"], "feature_usb_live"),
        ("v2 v0.5.2 defaults + usb_charge_on (B only)", "v2", "full-ux", V052 + ["usb_charge_log", "usb_charge_on"], "feature_usb_charge_on"),
        ("v2 v0.5.2 defaults + usb_live + usb_charge_on (A+B)", "v2", "full-ux", V052 + ["usb_live", "usb_charge_log", "usb_charge_on"], "feature_usb_charge_on"),
        ("v2 v0.5.2 defaults + battery_pct", "v2", "full-ux", V052 + ["battery_pct"], "feature_battery_pct"),
        ("v2 v0.5.2 experimental + usb A+B + trace + battery_pct_raw", "v2", "full-ux",
         V052 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "play_name", "lens_corr", "screenshot",
                 "usb_live", "usb_charge_log", "usb_charge_on", "trace", "battery_pct", "battery_pct_raw"], "feature_battery_pct_raw"),
        ("v2 v0.5.2 defaults + battery_pct_raw", "v2", "full-ux", V052 + ["battery_pct", "battery_pct_raw"], "feature_battery_pct_raw"),
        # all of these together need --sec1-ext2 since the look step fix (port/docs/v0.5.4_look_step_display.md)
        ("v2 v0.5.3: every option of the release build + sec1_ext2", "v2", "full-ux",
         V053 + ["iso_floor", "tl_looks", "art_types", "ae_bkt", "myset_recall", "myset_save", "myset_menu", "myset_keep_btn", "mix_scale", "mix_scale2", "play_name",
                 "movie_s2_tolerant", "movie_s2_focus", "boot_look", "boot_refresh", "lens_corr", "screenshot", "small_target", "pro_capture", "menu_a2", "scp_toggle",
                 "scp_button", "high_res", "usb_live", "usb_charge_log", "usb_charge_on", "sec1_ext2"], "feature_usb_charge_on"),
        ("legacy crash_log", "legacy", "full-ux", ["sharp_off", "video_rot", "crash_log"], "feature_crash_log"),
    ]
    fails = 0
    for label, layout, entry, flags, need in cases:
        extra = [m for f, m in B.RELEASE_FLAG_MODULES.items() if f in flags]
        try:
            spec, rows, _ = B.build_release_spec(cfg, by_kind, "audit-check", "art_filter", "0.5", entry, extra, layout)
            sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in spec["modules"] else None
            sec1 = B.sec1_ext_end_for(cfg, spec["modules"])
            B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg, spec["modules"]), sec6_ext_end=sec6, sec1_ext_end=sec1)
            assert need in spec["modules"]
            if need == "feature_movie_rate":
                import section_gate as SG
                gates = [e for e in spec["edits"] if "rate divider" in e["why"] and "section gate (" in e["why"]]
                assert len(gates) == 2, f"expected 2 movie_rate gates, got {len(gates)}"
                for g in gates:
                    assert SG.section_of(int(g["addr"], 16)) in (1, 2), f"gate {g['addr']} not in the Sec 1/2 tail"
            if need == "feature_crash_log":
                import section_gate as SG
                assert any("crash" in e.get("why", "").lower() for e in spec["edits"] if e["addr"] == "0x60059aab"), \
                    "nmi_handler gate edit missing"
                if layout == "v2":
                    cl = [e for e in spec["edits"] if int(e["addr"], 16) == 0x60210080]
                    assert len(cl) == 1 and "cl_nmi" in cl[0]["why"], "cl_nmi not at 0x60210080"
                    hi = 0x60210080 + len(cl[0]["new"]) // 2
                    for e in spec["edits"]:
                        a = int(e["addr"], 16)
                        if a != 0x60210080 and a < hi and a + len(e["new"]) // 2 > 0x60210080:
                            raise AssertionError(f"edit {e['addr']} overlaps cl_nmi")
                # the NMI span is allowed only with feature_crash_log: the audit must refuse it without the module
                try:
                    B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg, ()), sec6_ext_end=sec6, sec1_ext_end=sec1)
                    raise SystemExit(f"FAIL {label}: nmi span accepted without feature_crash_log")
                except RuntimeError as exc:
                    assert "SECTION-TAIL POLICY VIOLATION" in str(exc), exc
            if "exif_name" in flags:
                import re
                import section_gate as SG
                ex_sites = [e for e in spec["edits"] if int(e["addr"], 16) == 0x60310CB4]
                assert len(ex_sites) == 1, "exif_name site edit missing"
                m = re.search(r"\[via section gate (0x[0-9a-f]+)\]", ex_sites[0]["why"])
                assert m, f"exif_name gate annotation missing: {ex_sites[0]['why']}"
                ex_gate_addr = int(m.group(1), 16)
                assert SG.section_of(ex_gate_addr) in (1, 2), f"exif_name gate {ex_gate_addr:#x} not in Sec 1/2 tail"
                no_ex_mods = [m for m in spec["modules"] if m != "feature_exif_name"]
                try:
                    B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg, no_ex_mods), sec6_ext_end=sec6, sec1_ext_end=sec1)
                    raise SystemExit(f"FAIL {label}: 0x60310cb4 accepted without feature_exif_name")
                except RuntimeError as exc:
                    assert "SECTION-TAIL POLICY VIOLATION" in str(exc), exc
            # the sites of opt-in modules are allowed only with their own module
            for mod in {"feature_lens_corr", "feature_screenshot", "feature_small_target", "feature_pro_capture", "feature_menu_a2", "feature_scp_button", "feature_high_res",
                        "feature_usb_charge_log", "feature_usb_live", "feature_usb_charge_on"} & set(spec["modules"]):
                try:
                    B.audit_edits_against_tails(cfg, dec, spec["edits"],
                                                B.cfg_allow_sites(cfg, [m for m in spec["modules"] if m != mod]), sec6_ext_end=sec6, sec1_ext_end=sec1)
                except RuntimeError as exc:
                    assert "SECTION-TAIL POLICY VIOLATION" in str(exc), exc
                else:
                    raise RuntimeError(f"sites accepted without {mod}")
            print(f"PASS {label}: {len(spec['edits'])} edits pass both audits")
            # every SCP tile / LV icon / AF-frame site must be covered by its own registration: drop exactly those
            # entries from the config allowlist and the audit has to refuse the build
            allow = B.cfg_allow_sites(cfg, spec["modules"])
            for a in (SCP_SITES if "xpan" in flags else {}):
                lo, hi = a, a + SCP_SITES[a]
                assert any(x <= lo and hi <= y for x, y in allow), f"{label}: site {a:#x} not in the config allowlist"
                assert any(int(e["addr"], 16) == a and len(e["new"]) // 2 == SCP_SITES[a] for e in spec["edits"]), (
                    f"{label}: no edit of exactly {SCP_SITES[a]} B at {a:#x}")
                reduced = {r for r in allow if not (r[0] <= lo and hi <= r[1])}
                try:
                    B.audit_edits_against_tails(cfg, dec, spec["edits"], reduced, sec6_ext_end=sec6, sec1_ext_end=sec1)
                    raise SystemExit(f"FAIL {label}: site {a:#x} not needed by the audit (unregistered edit accepted)")
                except RuntimeError as exc:
                    assert "SECTION-TAIL POLICY VIOLATION" in str(exc), exc
            if "xpan" in flags:
              print(f"PASS {label}: {len(SCP_SITES)} SCP tile / LV icon / AF frame sites registered and each required")
        except Exception as exc:  # noqa: BLE001
            fails += 1
            print(f"FAIL {label}: {str(exc)[:300]}")
    # legacy: movie_rate does not fit and must say so (never silently dropped)
    try:
        extra = [B.RELEASE_FLAG_MODULES[f] for f in ("sharp_off", "video_rot", "movie_rate")]
        B.build_release_spec(cfg, by_kind, "audit-check", "art_filter", "0.5", "full-ux", extra, "legacy")
        print("FAIL legacy movie_rate: built although it cannot fit"); fails += 1
    except RuntimeError as exc:
        if B.is_fit_error(exc):
            print("PASS legacy movie_rate: refused as a fit error (release says so)")
        else:
            print(f"FAIL legacy movie_rate: wrong error {exc}"); fails += 1
    # negative: an edit on a stock Sec 5 site that no module registers (S7 dead block + 0x40) is still refused
    site = 0x6087BD4E + 0x40
    base = int(cfg["stock"]["main_base"], 16)
    s = dec[site - base:site - base + 4]
    bad = {"kind": "0x100", "addr": f"0x{site:08x}", "expect": s.hex(), "new": bytes(b ^ 1 for b in s).hex(), "why": "negative"}
    try:
        B.audit_edits_against_tails(cfg, dec, [bad], B.cfg_allow_sites(cfg))
        print("FAIL negative: unregistered site was accepted"); fails += 1
    except RuntimeError as exc:
        if "SECTION-TAIL POLICY VIOLATION" in str(exc):
            print("PASS negative: unregistered site refused")
        else:
            print(f"FAIL negative: wrong error {exc}"); fails += 1
    # negative: the byte after reader A's 5 B hook window is still unregistered
    site = 0x60315DE6 + 5
    s = dec[site - base:site - base + 2]
    bad = {"kind": "0x100", "addr": f"0x{site:08x}", "expect": s.hex(), "new": bytes(b ^ 1 for b in s).hex(), "why": "negative"}
    try:
        B.audit_edits_against_tails(cfg, dec, [bad], B.cfg_allow_sites(cfg))
        print("FAIL negative 2: unregistered byte next to the movie_rate site was accepted"); fails += 1
    except RuntimeError as exc:
        print("PASS negative: movie_rate window is exactly 5 B" if "SECTION-TAIL POLICY VIOLATION" in str(exc)
              else f"FAIL negative 2: wrong error {exc}")
    # negative 3: build_modules must refuse two selected modules claiming overlapping fixed RAM bytes
    tr_mod = B.load_patch_module("feature_trace")
    orig_loader = B.load_patch_module
    def _colliding_loader(name: str):
        mod = orig_loader(name)
        if name == "feature_usb_charge_log":
            mod.FIXED_RAM_RANGES = [(tr_mod.TR_PTR, tr_mod.TR_PTR + 4)]
        return mod
    B.load_patch_module = _colliding_loader
    try:
        try:
            B.build_dev_modules(cfg, dec, ["feature_sec1_ext", "feature_sd_loader", "feature_trace", "feature_usb_charge_log"])
            print("FAIL negative 3: overlapping fixed RAM was accepted"); fails += 1
        except RuntimeError as exc:
            if "fixed RAM collision" in str(exc):
                print("PASS negative 3: overlapping fixed RAM refused at build time")
            else:
                print(f"FAIL negative 3: wrong error {exc}"); fails += 1
    finally:
        B.load_patch_module = orig_loader
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
