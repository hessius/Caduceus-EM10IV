#!/usr/bin/env python3
"""feature_sec1_ext2 (port/docs/v0.5.4_space.md): old builds unchanged, new code goes to the second part, checks refuse misuse.

usage: test_sec1_ext2.py [RECIPE.json] [--emit OUT.json]    RECIPE = a recipe of the V053_FITS modules to compare with (optional)

v0.5.3 left 48 B free in the first part. The look step fix (port/docs/v0.5.4_look_step_display.md) needs about 190 B, so since v0.5.4-test4
every v0.5.3 option together needs --sec1-ext2; the builder must refuse it without. The comparison uses the set without charging while on."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402
import section_gate as G  # noqa: E402

V053 = ("safety_step3_text feature_sd_loader feature_caduceus feature_gamma feature_lcd_tint feature_sec6_ext feature_art_atlas feature_art_ux "
        "feature_grain feature_halation feature_border feature_halation_cpu feature_min_ss feature_sharp_off feature_ir_swap feature_video_rot "
        "feature_aspect_pano feature_movie_log feature_movie_rate feature_movie_still_fx feature_exif_name feature_rec_limit feature_filename_us "
        "feature_focus_ring feature_lens_info feature_ev_iso_step feature_peaking_page feature_nf_look feature_del_yes feature_movie_s2 "
        "feature_sec1_ext feature_btn_fn feature_selftest feature_iso_floor feature_tl_looks feature_art_types feature_ae_bkt feature_myset_recall "
        "feature_myset_save feature_myset_keep_btn feature_myset_menu feature_mix_scale feature_mix_scale2 feature_look_hms feature_lv_bloom "
        "feature_play_name feature_movie_s2_tolerant feature_movie_s2_focus feature_boot_look feature_scp_toggle feature_scp_button "
        "feature_boot_refresh feature_crash_log feature_panapring feature_lens_corr feature_screenshot feature_small_target feature_pro_capture "
        "feature_menu_a2 feature_high_res feature_usb_charge_log feature_usb_live feature_usb_charge_on").split()
V053_FITS = [m for m in V053 if m != "feature_usb_charge_on"]
EXT2 = "feature_sec1_ext2"
WORD = 0x600457AC


def refused(what, fn):
    try:
        fn()
    except (RuntimeError, B.ml.LayoutError) as exc:
        print(f"[PASS] refused: {what}: {str(exc)[:110]}")
        return
    raise SystemExit(f"[FAIL] accepted: {what}")


def main():
    args = sys.argv[1:]
    out = Path(args.pop(args.index("--emit") + 1)) if "--emit" in args else None
    args = [a for a in args if a != "--emit"]
    cfg = B.load_cfg()
    dec = B.check_stock_and_decode(cfg)[2][0x100]["dec"]
    ref = json.loads(Path(args[0]).read_text()) if args else None
    kw = dict(film_entry="both", layout="v2", version=ref["fw_version"] if ref else "0.5.3",
              release_tag=(ref["release"].get("tag") if isinstance(ref["release"], dict) else ref["release"]) if ref else "dev")
    build = lambda mods: B.build_modules(cfg, dec, mods, **kw)[0]          # noqa: E731
    spans = lambda s: {int(e["addr"], 16): e["new"] for e in s["edits"]}   # noqa: E731

    old = build(V053_FITS)
    if ref:
        assert ref["modules"] == V053_FITS, "module list differs from the recipe"
        assert old["edits"] == ref["edits"], "build changed"
        print(f"[PASS] without the option the build equals {args[0]} ({len(old['edits'])} edits)")
    o = spans(old)
    assert not any(G.SEC1_EXT2[0] <= a < G.SEC1_EXT2[1] for a in o)
    st = int(old["selftest"]["table"], 16) if "selftest" in old else 0

    more = ["feature_trace", "feature_battery_pct", "feature_battery_pct_raw"]
    refused("every v0.5.3 option without the second part (does not fit since the look step fix)", lambda: build(V053))
    refused("v0.5.3 + trace + battery number without the option (does not fit)", lambda: build(V053 + more))
    new = build(V053_FITS + [EXT2])
    n = spans(new)
    diff = sorted(a for a in set(o) | set(n) if o.get(a) != n.get(a))
    want = {WORD, G.SEC1_EXT2[0], G.SEC1_EXT2[1] - 16}
    left = [a for a in diff if a not in want]
    assert len(left) == 1 and left[0] <= st < left[0] + len(n[left[0]]) // 2, [hex(a) for a in left]   # self-test checksums
    assert n[WORD] == "00f82360"
    print("[PASS] the option alone changes the end word, two sentinels and the self-test table, nothing else")

    build(V053 + [EXT2])
    full = build(V053 + more + [EXT2])
    f = [(a, len(x) // 2) for a, x in spans(full).items() if G.SEC1_EXT2_CODE[0] <= a < G.SEC1_EXT2_CODE[1]]
    assert f and all(a + k <= G.SEC1_EXT2_CODE[1] for a, k in f)
    print("[PASS] with the option v0.5.3 + trace + battery number fits; in the second part: " + ", ".join(f"{a:#x} {k} B" for a, k in f))
    if out:
        out.write_text(json.dumps(full))

    def audit(at, mods):
        e = {"kind": "0x100", "addr": f"{at:#x}", "expect": "ff" * 4, "new": "00000000", "why": "test"}
        B.audit_edits_against_tails(cfg, dec, [e], set(), sec1_ext_end=B.sec1_ext_end_for(cfg, mods))
    lo, hi = G.SEC1_EXT2
    refused("code in the second part without the option", lambda: audit(lo + 32, ["feature_sec1_ext"]))
    audit(lo + 32, ["feature_sec1_ext", EXT2])
    audit(hi - 4, ["feature_sec1_ext", EXT2])
    refused("code across the end", lambda: audit(hi - 2, ["feature_sec1_ext", EXT2]))
    refused("the option without the first part", lambda: build([EXT2]))
    a = B.make_reloc1(["feature_sec1_ext", EXT2])
    first = a.allocate("fits", a.free - 100)
    assert first == G.SEC1_EXT_CODE[0] and a.allocate("spills", 200) == G.SEC1_EXT2_CODE[0]
    assert a.allocate("small", 32) < G.SEC1_EXT[1]
    assert a.allocate("to the end", a.spill.free) + a.spill.placements[-1].size == G.SEC1_EXT2_CODE[1]
    refused("more than both parts hold", lambda: a.allocate("too much", 200))
    print("ALL PASS (static)")


if __name__ == "__main__":
    main()
