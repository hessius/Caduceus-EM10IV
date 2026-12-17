#!/usr/bin/env python3
"""#51 frozen-layout check: rebuild committed release recipes from source with the frozen (pre-load-order-fix) placement `legacy-frozen` and compare.

For each tag, re-runs the release build's module composition (modules, film entry, fw version from the
recipe) with the frozen pre-#51 placement and asserts the edit list is identical to
port/releases/<tag>/edits.json. Writes nothing. Recipes built from older sources (before later module
changes) are expected to differ and are not listed in FROZEN_TAGS.

  python3 port/scripts/check_frozen_layout.py [TAG ...]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402

# Recipes the current sources reproduce byte-for-byte in the legacy layout (checked by the regression).
FROZEN_TAGS = ("v0.4.0", "v0.4.0-4k150", "v0.4.0-irswap", "v0.4.0-test-ir-4k", "v0.4.1", "v0.4.1-test-all",
               "v0.4.1-test-all-cc2", "v0.4.1-test-cc2", "v0.4.1-test-rot2", "v0.5.0-probe-rs", "v0.5.0-rc1",
               "v0.5.0-test-flat", "v0.5.0-test-xpan",
               "v0.5.0-rc3", "v0.5.0-rc3-nolog", "v0.5.0-test-xpan2")
# v0.5.0-rc5, -rc5-crashlog and -rc6-test (layout v2, with feature_movie_rate) are deliberately NOT listed: feature_movie_rate changed after them
# (stock Add Effect test removed, docs/movie_glow_stutter.md). Their recipes stay as built and replay unchanged with --from-edits.
# Built before feature_aspect_pano changed (rc3 XPan strip/title fixes, docs/rc3_xpan.md; filled-box XPan / 21:9
# label tiles, docs/xpan_labels.md) and before feature_art_ux changed (rc10 LV SCP Film Sim tiles 17..20,
# docs/scp_art_tiles.md): those modules' edits are left out of the comparison; every other module's edits must
# still be identical. The recipes themselves replay unchanged with --from-edits.
ART_UX_WHYS = ("feature_art_ux", "Hook global osd_", "ART ", "LV SCP ", "PM ", "#119 ")
CHANGED_SINCE = {
    **{t: ART_UX_WHYS for t in FROZEN_TAGS},
    "v0.5.0-rc1": ART_UX_WHYS + ("feature_aspect_pano",),
    "v0.5.0-test-xpan": ART_UX_WHYS + ("feature_aspect_pano",),
    "v0.5.0-test-xpan2": ART_UX_WHYS + ("feature_aspect_pano",),
}


def rebuild(cfg, by_kind, tag: str) -> tuple[bool, str]:
    rec = json.loads((B.ROOT / "port/releases" / tag / "edits.json").read_text())
    rel = rec["release"]
    film_entry = rel.get("film_entry")
    base, _ux, _em = B.release_modules(rel["ux"] if not film_entry else "art_filter", film_entry)
    extra = [m for m in rel["modules"] if m not in base]
    spec, _rows, _ux = B.build_release_spec(cfg, by_kind, tag, rel["ux"] if not film_entry else "art_filter",
                                            rel["fw_version"], film_entry, extra or None, layout=B.FROZEN_LAYOUT)
    if spec["modules"] != rec["modules"]:
        return False, f"module list differs: {spec['modules']} != {rec['modules']}"
    skip = CHANGED_SINCE.get(tag, ())
    new, old = ([e for e in s["edits"] if not e.get("why", "").startswith(skip)] for s in (spec, rec))
    if new != old:
        n = sum(a != b for a, b in zip(new, old)) + abs(len(new) - len(old))
        return False, f"{n} edit(s) differ"
    note = " (feature_art_ux" + ("+feature_aspect_pano" if "feature_aspect_pano" in skip else "") + " excluded)" if skip else ""
    return True, f"{len(new)} edits identical{note}"


def main() -> int:
    tags = sys.argv[1:] or list(FROZEN_TAGS)
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    bad = 0
    for tag in tags:
        try:
            ok, msg = rebuild(cfg, by_kind, tag)
        except Exception as exc:  # noqa: BLE001
            ok, msg = False, f"build failed: {exc}"
        bad += not ok
        print(f"{'PASS' if ok else 'FAIL'} {tag}: {msg}")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
