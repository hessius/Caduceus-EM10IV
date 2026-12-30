#!/usr/bin/env python3
"""Regenerate port/looks/packs/ from a look catalogue (every ep7 and om3 entry whose name is new).

    python3 port/web/import_catalogue.py path/to/catalogue.json

The catalogue lists each look with its source and a spec in make_looks_bin.py's format, hues as the Control
Panel means them. Both sources are Apache-2.0 and credited in NOTICE.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "port/scripts"), str(ROOT / "port/scripts/emu_harness")]
from make_starter_looks import STARTER_LOOKS  # noqa: E402

GROUPS = {"standard-1.3": "Standard library", "tokyo-days-1.0": "Tokyo Days", "tokyo-nights-1.0": "Tokyo Nights",
          "autumn-1.0": "Autumn", "summer-1.0": "Summer", "winter-1.0": "Winter", "film-noir-1.0": "Film Noir",
          "extras-1.0": "Extras", "om3-neg": "Negative films", "om3-slide": "Slide films", "om3-fuji": "Fuji simulations",
          "om3-instant": "Instant", "om3-print": "Cinema prints"}
REPOS = {"ep7": "cakelesscoder/caduceus-ep7", "om3": "androidfanman/caduceus-om3"}


def key(name):
    return re.sub(r"[^a-z0-9]", "", name.lower())


def main(path):
    out = ROOT / "port/looks/packs"
    taken = {key(s["name"]) for s in STARTER_LOOKS}
    packs = {}
    catalogue = json.loads(Path(path).read_text())["looks"]
    for source in REPOS:  # ep7 first: its names win
        for look in catalogue:
            name = look["spec"]["name"]
            if look["source"] != source or key(name) in taken:
                continue
            taken.add(key(name))
            text = re.split(r"\s*(?:Split|Sat advice|Advice|Sat):", look["notes"])[0].strip()
            text = re.sub(r" \(bloom_tint red: [^)]*\)", " (red glow)", text)
            packs.setdefault((source, look["packs"][0]), []).append({"text": text, **look["spec"]})
    for old in out.glob("*.json"):
        old.unlink()
    for (source, pack), looks in packs.items():
        body = ",\n    ".join(json.dumps(x) for x in looks)
        name = f"{source}_{pack.removeprefix(source + '-').split('-1.')[0]}.json"
        (out / name).write_text('{\n  "group": %s,\n  "source": "%s, %s (Apache-2.0)",\n  "looks": [\n    %s\n  ]\n}\n'
                                % (json.dumps(GROUPS.get(pack, pack)), REPOS[source], pack, body))
        print(f"{name}: {len(looks)}")


if __name__ == "__main__":
    main(sys.argv[1])
