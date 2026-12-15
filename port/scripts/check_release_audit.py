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


# docs/xpan_scp_tile.md section 3.3 + docs/xpan_af.md section 4: exact site -> length
SCP_SITES = {0x60df93f8: 4, 0x60df93fc: 2, 0x60dff75a: 4, 0x60dff75e: 2, 0x6108b2c0: 12, 0x60e24eee: 4, 0x60e24ef4: 2,
             0x60e24f1f: 4, 0x60e24f25: 2, 0x610779c4: 12, 0x60d994f4: 36, 0x60baacef: 6}


def main() -> int:
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    dec = by_kind[0x100]["dec"]
    cases = [
        ("legacy xpan", "legacy", ["sharp_off", "xpan", "video_rot"]),
        ("v2 xpan", "v2", ["sharp_off", "xpan", "video_rot"]),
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
            # every SCP tile / LV icon / AF-frame site must be covered by its own registration: drop exactly those
            # entries from the config allowlist and the audit has to refuse the build
            allow = B.cfg_allow_sites(cfg)
            for a in SCP_SITES:
                lo, hi = a, a + SCP_SITES[a]
                assert any(x <= lo and hi <= y for x, y in allow), f"{label}: site {a:#x} not in the config allowlist"
                assert any(int(e["addr"], 16) == a and len(e["new"]) // 2 == SCP_SITES[a] for e in spec["edits"]), (
                    f"{label}: no edit of exactly {SCP_SITES[a]} B at {a:#x}")
                reduced = {r for r in allow if not (r[0] <= lo and hi <= r[1])}
                try:
                    B.audit_edits_against_tails(cfg, dec, spec["edits"], reduced, sec6_ext_end=sec6)
                    raise SystemExit(f"FAIL {label}: site {a:#x} not needed by the audit (unregistered edit accepted)")
                except RuntimeError as exc:
                    assert "SECTION-TAIL POLICY VIOLATION" in str(exc), exc
            print(f"PASS {label}: {len(SCP_SITES)} SCP tile / LV icon / AF frame sites registered and each required")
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
