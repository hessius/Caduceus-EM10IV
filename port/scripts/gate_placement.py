#!/usr/bin/env python3
"""Print the section-gate placement table (site, site section, gate address, gate section) for a flag set and
check the load-order rule (a gate must load no later than its site in BOTH 1..9 and 1,7,2..6,8,9).
Writes nothing.

  python3 port/scripts/gate_placement.py [--layout legacy|v2|legacy-frozen] --film-entry full-ux --sharp-off --xpan ...
Flags are the --release option names (--sharp-off, --movie-log, --movie-4k-150, --xpan, --rs-probe, ...).
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402
import section_gate as G  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--layout", default="legacy", choices=("legacy", "v2", G.LAYOUT_FROZEN))
    ap.add_argument("--film-entry", default="full-ux")
    for f in B.RELEASE_FLAG_MODULES:
        ap.add_argument("--" + f.replace("_", "-"), action="store_true")
    args = ap.parse_args()
    flags = [f for f in B.RELEASE_FLAG_MODULES if getattr(args, f)]
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    spec, _rows, _ux = B.build_release_spec(cfg, by_kind, "v0.0.0-placement", "art_filter", "0.5", args.film_entry,
                                            [B.RELEASE_FLAG_MODULES[f] for f in flags] or None, layout=args.layout)
    bad = 0
    print(f"layout {args.layout}: --film-entry {args.film_entry} " + " ".join("--" + f.replace("_", "-") for f in flags))
    print(f"{'site':<12}{'site sec':>9}  {'gate':<12}{'gate sec':>9}  name")
    for e in spec["edits"]:
        m = re.search(r"\[via section gate (0x[0-9a-f]+)\]", e.get("why", ""))
        if not m:
            continue
        site, gate = int(e["addr"], 16), int(m.group(1), 16)
        ss, gs = G.section_of(site), G.section_of(gate)
        ok = not G.loads_later(gs, ss, args.layout == G.LAYOUT_FROZEN)
        bad += not ok
        direct7 = ss in (2, 3, 4, 5, 6) and gs == 7
        print(f"{site:#012x}{ss:>9}  {gate:#012x}{gs:>9}  {e['why'][:60]}{'' if ok else '  <-- UNSAFE'}")
        bad += direct7
    print(f"{'OK' if not bad else 'FAIL'}: gates {sum('via section gate' in e.get('why','') for e in spec['edits'])}, "
          f"Sec 2..6 sites with a Sec 7 gate: {'none' if not bad else 'FOUND'}")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
