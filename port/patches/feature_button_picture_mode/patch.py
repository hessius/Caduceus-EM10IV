"""Open three native stills pickers through upstream Button Function."""

from __future__ import annotations

import struct
from pathlib import Path


CODE = 0x6122B100
LIMIT = 0x6122B400
HOOKS = (
    (0x60DCEBBD, "shortcut_press", "SHORTCUT_RESUME", "3e22204b04"),
    (0x60E4D228, "_start", "ENTRY_RESUME", "cfa0fafe70fe82"),
    (0x60E4CBE9, "on_menu", "MENU_RESUME", "f8fefc8012"),
    (0x60E4C826, "on_exit", "EXIT_RESUME", "cf20f8fefc"),
    (0x60CC527E, "option_to_action", "OPTION_RESUME", "830008fcdc245af260"),
    (0x60CCADF3, "action_metadata", "METADATA_RESUME", "9500fccd80c3f260"),
)
ACTION_CLASS = 0x60F2580C
ACTION_DISPATCH = 0x60F35014


def build(cfg, main_dec, helpers):
    if "feature_btn_fn" not in helpers.get("selected_modules", ()):
        raise RuntimeError("Button pickers need upstream feature_btn_fn")
    base = int(cfg["stock"]["main_base"], 16)
    assemble = helpers["assemble_asm"]
    edits = []
    sites = []

    def put(addr, old, new, label, *, stock=True):
        if len(old) != len(new) or bytes(main_dec[addr-base:addr-base+len(old)]) != old:
            raise RuntimeError(f"button_picture_mode: stock mismatch at {addr:#x} ({label})")
        if stock:
            sites.append((addr, addr + len(old)))
        edits.append({
            "kind": "0x100", "addr": f"{addr:#010x}",
            "expect": old.hex(), "new": new.hex(), "why": label,
        })

    symbols = {
        "SET": 0x602C0AAA, "SID_GET": 0x602DA97C, "NATIVE_OK": 0x60E4CB6D,
        "CA_GET": 0x60CCC25C, "CA_SET": 0x60CCC1F5,
        "ENTRY_OPEN": 0x60E4D2EA,
        "VIEWER_LOOKUP": 0x60E413DE, "ENTRY_VIEWER_READY": 0x60E4D30A,
    }
    symbols.update({addr_label: addr + len(bytes.fromhex(old))
                    for addr, _, addr_label, old in HOOKS})
    actions_base = 0x6121ED00
    actions_src = Path(__file__).with_name("actions.s").read_text()
    actions, action_labels = assemble(actions_src, actions_base, symbols, audit=False)
    helpers["audit_mn10300_code"](actions[:action_labels["data_start"] - actions_base],
                                 actions_base, "Button picker actions")
    if actions_base + len(actions) > 0x6121F000:
        raise RuntimeError("Button picker actions overlap ART menu data")
    put(actions_base, b"\xff" * len(actions), actions, "Button picker dispatch and snapshot restore", stock=False)

    symbols.update(STATE_PTR=action_labels["state_ptr"], RESTORE=action_labels["restore"],
                   SNAPSHOT_PICTURE=action_labels["snapshot_picture"])
    source = Path(__file__).with_name("picker.s").read_text()
    code, labels = assemble(source, CODE, symbols, audit=False)
    helpers["audit_mn10300_code"](code[:labels["data_start"] - CODE], CODE, "Button picker code")
    if CODE + len(code) > LIMIT:
        raise RuntimeError("button_picture_mode: code overlaps the vertical-video window")
    put(CODE, b"\xff" * len(code), code, "Button picker code in extended Section 6", stock=False)
    put(ACTION_CLASS, bytes(4), struct.pack("<I", 2), "Picture Mode shooting action class")
    put(ACTION_DISPATCH, struct.pack("<I", 0x60CDC32B), struct.pack("<I", labels["action"]),
        "Picture Mode shooting action dispatcher")

    for action_offset, label in ((2, "aspect_action"), (3, "border_action")):
        put(ACTION_CLASS + action_offset * 12, bytes(4), struct.pack("<I", 2),
            "Button picker action class")
        put(ACTION_DISPATCH + action_offset * 4, struct.pack("<I", 0x60CDC32B),
            struct.pack("<I", labels[label]), "Button picker dispatcher")

    for addr, label, _, expected in HOOKS:
        old = bytes.fromhex(expected)
        jump, _ = assemble(".am33_2\n.text\n.global _start\n_start:\n jmp TARGET\n",
                           addr, {"TARGET": (action_labels | labels)[label]})
        if len(jump) != 5:
            raise RuntimeError(f"button_picture_mode: hook at {addr:#x} needs a 5-byte jump")
        put(addr, old, jump + b"\xcb" * (len(old) - len(jump)), f"Button picker hook: {label}")
    return {"name": "feature_button_picture_mode", "edits": edits, "allowlisted_sites": sites}
