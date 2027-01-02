#!/usr/bin/env python3
"""Check port/config/reservations.json against the button code, and optionally against finished recipes.

Needs no firmware and no toolchain. Fails when a Caduceus button value is used but not reserved or has another owner, when
the button texts outgrow their ids, when RAM reservations overlap, or when a recipe maps a setting to an index of property
0xF5F1 that belongs to something else (two features would then overwrite each other's value without any other warning).

Usage: python3 port/scripts/check_reservations.py [EDITS.json ...]
"""
from __future__ import annotations

import importlib.util
import json
import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PATCHES = ROOT / "port/patches"
SID_TABLE, SID_COUNT = 0x604D8814, 2900     # u32 per setting: index << 16 | property key
KEY = 0xF5F1


def load_labels():
    spec = importlib.util.spec_from_file_location("bf_labels", PATCHES / "feature_btn_fn/labels.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def check_tree(res: dict) -> list[str]:
    bad = []
    values = {int(k, 16): v for k, v in res["button_values"].items()}
    labels = load_labels()
    for value, name, _help in [*labels.LABELS, *labels.EXTRA_LABELS, *labels.LIVE_LABELS]:
        if values.get(value) != name:
            bad.append(f"button value {value:#06x} is \"{name}\" in labels.py, reserved for {values.get(value)!r}")
    for path in sorted(PATCHES.rglob("*")):
        if path.suffix in (".py", ".s", ".c"):
            for m in set(re.findall(r"\b0x7[cC][0-9a-fA-F]{2}\b", path.read_text(errors="replace"))):
                if int(m, 16) not in values:
                    bad.append(f"{path.relative_to(ROOT)} uses button value {m}, which is not reserved")
    ids = res["button_text_ids"]
    first, end = int(ids["first"], 16), int(ids["end"], 16)
    used = len(labels.strings(True, True, True))
    if labels.BF_XSTR_FIRST != first or first + used > end:
        bad.append(f"button texts: {used} from {labels.BF_XSTR_FIRST:#x}, room for {end - first} from {first:#x}")
    ram = sorted((int(r["at"], 16), r["bytes"], r["use"]) for r in res["ram"])
    for a, b in zip(ram, ram[1:]):
        if a[0] + a[1] > b[0]:
            bad.append(f"RAM {a[2]} overlaps {b[2]}")
    return bad


def check_recipe(res: dict, edits: list[dict]) -> list[str]:
    owners = {int(k): v for k, v in res["f5f1_indexes"].items()}
    bad = []
    for e in edits:
        addr, new = int(e["addr"], 16), bytes.fromhex(e["new"])
        if e.get("kind") != "0x100" or not SID_TABLE <= addr < SID_TABLE + 4 * SID_COUNT:
            continue
        if (addr - SID_TABLE) % 4 or len(new) % 4:
            bad.append(f"{e['addr']}: change of the settings table that is not whole entries")
            continue
        for k in range(len(new) // 4):
            key, idx = struct.unpack_from("<HH", new, 4 * k)
            sid = (addr - SID_TABLE) // 4 + k
            if key != KEY:
                continue
            if idx not in owners:
                bad.append(f"setting {sid} uses 0xF5F1 index {idx}, which is not reserved")
            elif owners[idx]["sid"] != sid:
                bad.append(f"setting {sid} uses 0xF5F1 index {idx}, which belongs to: {owners[idx]['use']}")
    return bad


def main() -> int:
    res = json.loads((ROOT / "port/config/reservations.json").read_text())
    bad = check_tree(res)
    for p in sys.argv[1:]:
        bad += [f"{p}: {b}" for b in check_recipe(res, json.loads(Path(p).read_text())["edits"])]
    for b in bad:
        print("FAIL", b)
    if not bad:
        print(f"PASS reservations ({len(sys.argv) - 1} recipes)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
