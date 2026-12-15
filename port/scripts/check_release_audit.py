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


def main() -> int:
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    dec = by_kind[0x100]["dec"]
    cases = [
        ("legacy xpan", "legacy", "full-ux", ["sharp_off", "xpan", "video_rot"], "feature_aspect_pano"),
        ("v2 xpan", "v2", "full-ux", ["sharp_off", "xpan", "video_rot"], "feature_aspect_pano"),
        ("v2 xpan test-v2 stack", "v2", "full-ux", ["sharp_off", "movie_4k_150", "rs_probe", "xpan", "video_rot"],
         "feature_aspect_pano"),
        # docs/movie_4k_stutter.md: the release default (movie_rate + movie_still_fx) on both release bases, alone and
        # stacked with the other flags (gate pools: the two Sec 2 gates must land in the Sec 2 / Sec 1 tail, never Sec 7)
        ("v2 movie_rate full-ux", "v2", "full-ux", ["sharp_off", "video_rot", "movie_rate", "movie_still_fx"],
         "feature_movie_rate"),
        ("v2 movie_rate full-art", "v2", "full-art", ["sharp_off", "video_rot", "movie_rate", "movie_still_fx"],
         "feature_movie_rate"),
        ("v2 movie_rate + every flag", "v2", "full-ux",
         ["sharp_off", "ir_swap", "movie_4k_150", "video_rot", "xpan", "movie_log", "rs_probe", "movie_rate",
          "movie_still_fx"], "feature_movie_rate"),
    ]
    fails = 0
    for label, layout, entry, flags, need in cases:
        extra = [m for f, m in B.RELEASE_FLAG_MODULES.items() if f in flags]
        try:
            spec, rows, _ = B.build_release_spec(cfg, by_kind, "audit-check", "art_filter", "0.5", entry, extra, layout)
            sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in spec["modules"] else None
            B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg), sec6_ext_end=sec6)
            assert need in spec["modules"]
            if need == "feature_movie_rate":
                import section_gate as SG
                gates = [e for e in spec["edits"] if "rate divider" in e["why"] and "section gate (" in e["why"]]
                assert len(gates) == 2, f"expected 2 movie_rate gates, got {len(gates)}"
                for g in gates:
                    assert SG.section_of(int(g["addr"], 16)) in (1, 2), f"gate {g['addr']} not in the Sec 1/2 tail"
            print(f"PASS {label}: {len(spec['edits'])} edits pass both audits")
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
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
