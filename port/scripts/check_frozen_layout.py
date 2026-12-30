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

# Published legacy-layout recipes reproduced byte-for-byte from current sources (checked by the regression).
FROZEN_TAGS = ("v0.4.0", "v0.4.1")
# Built before feature_art_ux changed (v0.5.0 LV SCP Film Sim tiles 17..20, docs/scp_art_tiles.md):
# feature_art_ux edits are left out of the comparison; every other module's edits must still be
# identical. The recipes themselves replay unchanged with --from-edits.
# Last two (v0.5.3 look tiles): with feature_art_ux the label code leaves the look icons alone, so it is shorter and hookB moved.
ART_UX_WHYS = ("feature_art_ux", "Hook global osd_", "ART ", "LV SCP ", "PM ", "#119 ",
               "entry_art_mode look labels/initials", "section gate (label_from_src -> hookB)")
CHANGED_SINCE = {t: ART_UX_WHYS for t in FROZEN_TAGS}


def undo_hue_fix(new: dict, old: dict) -> dict:
    """v0.5.4 turned the sign of one constant in caduceus_core (port/docs/hue_direction.md): the old recipes have
    -1000 where the source now has +1000. Put that one constant back; any other difference still fails."""
    if not new.get("why", "").startswith("caduceus_core"):
        return new
    n, o = bytearray.fromhex(new["new"]), bytes.fromhex(old["new"])
    at = [i for i in range(min(len(n), len(o))) if n[i] != o[i]]
    if len(at) == 2 and at[1] == at[0] + 1 and n[at[0]:at[0] + 2] == b"\xe8\x03" and o[at[0]:at[0] + 2] == b"\x18\xfc":
        n[at[0]:at[0] + 2] = b"\x18\xfc"
        return {**new, "new": n.hex()}
    return new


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
    new = [undo_hue_fix(a, b) for a, b in zip(new, old)] + new[len(old):]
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
