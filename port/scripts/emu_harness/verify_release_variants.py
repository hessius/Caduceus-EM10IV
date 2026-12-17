#!/usr/bin/env python3
"""Check a release's variants.json: every stored option combination must rebuild exactly the spec that
a direct source build with those options gives (needs the MN10300 toolchain).

Usage: verify_release_variants.py port/releases/<tag>/edits.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_em10iv as b  # noqa: E402


def main() -> int:
    recipe = Path(sys.argv[1])
    base = json.loads(recipe.read_text())
    stored = json.loads((recipe.parent / "variants.json").read_text())
    rel = base["release"]
    fixed = [f for f, m in b.RELEASE_FLAG_MODULES.items()
             if m in rel["modules"] and f not in b.OPTIONAL_RELEASE_FLAGS]
    cfg = b.load_cfg()
    _, _, by_kind = b.check_stock_and_decode(cfg)
    bad = 0
    keys = sorted(stored["variants"])
    jobs = []
    for key in keys:
        entry, opts = key.split(":")
        jobs.append((entry, [f for f in b.RELEASE_FLAG_MODULES if f in fixed or f in opts.split(",")]))
    specs = b.build_specs_parallel(cfg, by_kind, rel["tag"], rel["ux"], rel["fw_version"],
                                   base.get("layout", "legacy"), rel.get("notes"), jobs)  # legacy recipes: no "layout" key
    for key, (spec, reason) in zip(keys, specs):
        if spec is None:
            bad += 1
            print(f"BAD {key}: {reason}")
            continue
        got = b.resolve_variant(base, stored, key)
        got["release"].pop("variant")
        spec.pop("allowlisted_sites", None)
        ok = got == spec
        bad += not ok
        print(f"{'OK ' if ok else 'BAD'} {key} ({len(spec['edits'])} edits)")
    print(f"{len(stored['variants'])} variants, {bad} mismatched")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
