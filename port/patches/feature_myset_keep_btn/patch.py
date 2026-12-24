"""#46 MySet presets leave the button functions alone (on with --myset-recall / --myset-menu, `emulator-only`).

Stock saves and applies a MySet slot through two flat u16 sid lists (slots 1..4 = menu, slots 5..8 = button recall), both
containing the button function sids. Each of those entries becomes a copy of the entry before it, so the setting before it is
handled twice (harmless) and the button function never. Normal mode changes use other lists (0x604ac00c) and stay stock.
Also covers presets saved before this change, because the load side skips the entries. port/docs/v0.5.2_myset_menu.md.
"""
from __future__ import annotations

import struct

LISTS = ((0x604AF516, 1198, "slots 1..4"), (0x604AFE72, 1197, "slots 5..8"))
REFS = ((0x602C89A2, 0), (0x602C8A82, 0), (0x602C89AF, 1), (0x602C8A8F, 1), (0x602C8B1A, 1))   # load, save, load, save, defaults
# every sid of the stock Button Function page (transition list 0x6112dcac), including the rows E140 does not show
BUTTONS = (47, 48, 49, 51, 53, 54, 55, 56, 158, 571, 572, 573, 1266, 1267, 1269, 1271)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    for ref, which in REFS:
        if stock(ref, 4) != struct.pack("<I", LISTS[which][0]):
            raise RuntimeError(f"myset_keep_btn: {ref:#x} does not point at list {LISTS[which][0]:#x}")
    for addr, count, what in LISTS:
        sids = list(struct.unpack(f"<{count}H", stock(addr, 2 * count)))
        if sids != sorted(set(sids)) or not set(BUTTONS) <= set(sids):
            raise RuntimeError(f"myset_keep_btn: list {addr:#x} is not the stock sorted sid list")
        new = list(sids)
        for i, sid in enumerate(sids):
            if sid in BUTTONS:
                new[i] = new[i - 1]
        i = 0
        while i < count:                       # one edit per run of neighbouring entries
            if new[i] == sids[i]:
                i += 1
                continue
            j = i
            while j < count and new[j] != sids[j]:
                j += 1
            a = addr + 2 * i
            edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": stock(a, 2 * (j - i)).hex(),
                          "new": struct.pack(f"<{j - i}H", *new[i:j]).hex(),
                          "why": f"myset_keep_btn: {what} list, button sids {sids[i:j]} -> {new[i]}"})
            allow.append((a, a + 2 * (j - i)))
            i = j
    return {"name": "feature_myset_keep_btn", "edits": edits, "allowlisted_sites": allow, "symbols": {}}
