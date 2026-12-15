#!/usr/bin/env python3
"""Byte-level inventory of every proven section tail (+ the Sec 6 extension) for one build composition.

Builds the module set exactly like `build_em10iv.py --release` (no files written), attributes every edit
to the module that emitted it (section gates are attributed to `GATE`), and prints a Markdown table per
pool with the class of each item:

  must-be-early  a section gate (it must sit in a pool copied no later than its hook site's section)
  ungated        module code reached by an UNGATED hook from a stock site: it runs whenever that site
                 runs, so it must stay in a section copied no later than the site
  movable        module code/data reached only through a gate, a Sec 6+ site or another module: it could
                 live in the Sec 6 extension
  data           data-only span (tables, scratch)

Usage:
  python3 port/scripts/space_budget.py --film-entry full-ux --flags sharp_off ir_swap movie_4k_150 \
      video_rot xpan movie_log rs_probe [--frozen-layout]
Defaults to the experimental v2 placement it was written to budget; --frozen-layout = legacy (builder default).
Writes nothing; prints Markdown. port/docs/space_budget.md is generated from its output.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402
import section_gate as G  # noqa: E402

POOLS = [  # (label, section, lo, hi) in load order; gate-capable for sites in sections loading no earlier
    ("Sec 1 tail", 1, 0x60210078, 0x60210800),
    ("Sec 7 tail", 7, 0x61378C68, 0x61379000),
    ("Sec 2 tail", 2, 0x6055B690, 0x6055B800),
    ("Sec 3 tail", 3, 0x605B18C0, 0x605B2000),
    ("Sec 4 tail", 4, 0x607477C0, 0x60747800),
    ("Sec 5 tail", 5, 0x60B8EE40, 0x60B8F000),
    ("Sec 6 tail", 6, 0x6121BD88, 0x6121C000),
    ("Sec 6 ext", 6, 0x6121C000, 0x6122C000),
    ("Sec 9 tail", 9, 0x6143A1D4, 0x6143A800),
]
DATA_HINTS = ("table", "data", "scratch", "ztab", "record", "sentinel", ".hlc_data", "descriptor")


def build(film_entry: str, flags: list[str], frozen: bool):
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    extra = [B.RELEASE_FLAG_MODULES[f] for f in B.RELEASE_FLAG_MODULES if f in flags]
    mods, _ux, entry_mode = B.release_modules("art_filter", film_entry, extra)
    owner: dict[int, str] = {}
    orig = B.load_patch_module

    def load(name):
        m = orig(name)
        inner = m.build

        def wrapped(c, dec, helpers, **kw):
            res = inner(c, dec, helpers, **kw)
            for e in res["edits"]:
                owner[id(e)] = name
            return res
        m.build = wrapped
        return m
    B.load_patch_module = load
    try:
        spec, _rows, _ = B.build_modules(cfg, by_kind[0x100]["dec"], mods, film_entry=entry_mode,
                                         layout="legacy" if frozen else "v2")
    finally:
        B.load_patch_module = orig
    return spec, owner, mods


def classify(e: dict, who: str, ungated_targets: dict[int, int]) -> str:
    if who == "GATE":
        return "must-be-early"
    a = int(e["addr"], 16)
    n = len(bytes.fromhex(e["new"]))
    hit = [s for t, s in ungated_targets.items() if a <= t < a + n]
    if hit:
        return f"ungated (site sec {min(hit, key=lambda s: G.RANK.get(s, -1))})"
    why = e.get("why", "").lower()
    if any(h in why for h in DATA_HINTS) or set(bytes.fromhex(e["new"])) <= {0}:
        return "data"
    return "movable"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--film-entry", default="full-ux")
    ap.add_argument("--flags", nargs="*", default=[], help=f"release flags: {', '.join(B.RELEASE_FLAG_MODULES)}")
    ap.add_argument("--frozen-layout", action="store_true", help="legacy (pre-#51) placement")
    args = ap.parse_args()
    spec, owner, mods = build(args.film_entry, args.flags, args.frozen_layout)
    gates = {int(e["addr"], 16) for e in spec["edits"] if e.get("why", "").startswith("section gate")}
    ungated = {}
    for e, _kind, site, target in G._hook_edges(spec["edits"]):
        if target not in gates:
            ungated[target] = G.section_of(site)

    print(f"Composition: `--film-entry {args.film_entry}` + {', '.join('--' + f.replace('_', '-') for f in args.flags) or '(no flags)'}"
          f"{' (frozen legacy layout)' if args.frozen_layout else ''}; modules: {', '.join(mods)}\n")
    print("| Pool | Range | Size | Used | Free | Gates (B) | must-be-early | ungated | movable | data |")
    print("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    detail = []
    for label, _sec, lo, hi in POOLS:
        items = sorted((e for e in spec["edits"] if lo <= int(e["addr"], 16) < hi), key=lambda e: int(e["addr"], 16))
        tot = {"must-be-early": 0, "ungated": 0, "movable": 0, "data": 0}
        used = gate_b = 0
        rows = []
        for e in items:
            n = len(bytes.fromhex(e["new"]))
            who = "GATE" if int(e["addr"], 16) in gates else owner.get(id(e), "?")
            cls = classify(e, who, ungated)
            tot[cls.split(" ")[0]] += n
            used += n
            gate_b += n if who == "GATE" else 0
            rows.append(f"| `{int(e['addr'], 16):#010x}` | {n} | {who} | {cls} | {e.get('why', '')[:90]} |")
        print(f"| {label} | `{lo:#010x}..{hi:#010x}` | {hi - lo} | {used} | {hi - lo - used} | {gate_b} | "
              f"{tot['must-be-early']} | {tot['ungated']} | {tot['movable']} | {tot['data']} |")
        detail.append((label, rows))
    for label, rows in detail:
        if not rows:
            continue
        print(f"\n#### {label}\n\n| Addr | Bytes | Owner | Class | Purpose |\n|---|---:|---|---|---|")
        print("\n".join(rows))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
