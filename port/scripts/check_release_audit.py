#!/usr/bin/env python3
"""Release-audit coverage for --xpan builds (needs the MN10300 toolchain). Writes nothing to dist/ or port/releases/.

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
        ("legacy xpan", "legacy", ["sharp_off", "xpan", "video_rot"]),
        ("v2 xpan", "v2", ["sharp_off", "xpan", "video_rot"]),
        ("v2 xpan+border", "v2", ["sharp_off", "xpan", "video_rot", "border"]),
        ("v2 xpan test-v2 stack", "v2", ["sharp_off", "movie_4k_150", "rs_probe", "xpan", "video_rot"]),
    ]
    fails = 0
    for label, layout, flags in cases:
        extra = [m for f, m in B.RELEASE_FLAG_MODULES.items() if f in flags]
        try:
            spec, rows, _ = B.build_release_spec(cfg, by_kind, "audit-check", "art_filter", "0.5", "full-ux", extra, layout)
            sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in spec["modules"] else None
            B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg), sec6_ext_end=sec6)
            assert "feature_aspect_pano" in spec["modules"]
            print(f"PASS {label}: {len(spec['edits'])} edits pass both audits")
        except Exception as exc:  # noqa: BLE001
            fails += 1
            print(f"FAIL {label}: {str(exc)[:300]}")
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
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
