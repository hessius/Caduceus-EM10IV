"""Add a stock Picture Mode editor action to the E140 Button Function list."""

import struct
from pathlib import Path


CODE = 0x6122B100
LIMIT = 0x6122B400
HOOKS = (
    (0x60E4C087, "_start", "ANIM_RESUME", "cff0f8fed0"),
    (0x60E4CB6D, "on_ok", "OK_RESUME", "cfc0f8fefc"),
    (0x60E4CBE9, "on_menu", "MENU_RESUME", "f8fefc8012"),
    (0x60E4C826, "on_exit", "EXIT_RESUME", "cf20f8fefc"),
    (0x60CC527E, "option_to_action", "OPTION_RESUME", "830008fcdc245af260"),
    (0x60CCADF3, "action_metadata", "METADATA_RESUME", "9500fccd80c3f260"),
    (0x60DEAECA, "button_label", "LABEL_RESUME", "4304080ca9"),
)
ACTION_CLASS = 0x60F2580C
ACTION_DISPATCH = 0x60F35014


def build(cfg, main_dec, helpers):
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
        "GET": 0x6005E96F, "SET": 0x602C0AAA, "SID_GET": 0x602DA97C, "SEND": 0x60DCE6DA,
        "MEMSET": 0x47001150, "INIT_PACKET": 0x60CFA5EF,
        "ANIMATION_CONTEXT": 0x60E9B8D9, "FINISH_ANIMATION": 0x60E9C7C4,
    }
    symbols.update({addr_label: addr + len(bytes.fromhex(old))
                    for addr, _, addr_label, old in HOOKS if addr_label})
    source = Path(__file__).with_name("picker.s").read_text()
    code, labels = assemble(source, CODE, symbols, audit=False)
    helpers["audit_mn10300_code"](code[:labels["data_start"]-CODE], CODE, "Picture Mode button")
    if CODE + len(code) > LIMIT:
        raise RuntimeError("button_picture_mode: code overlaps the vertical-video window")
    put(CODE, b"\xff" * len(code), code, "Picture Mode button code in extended Section 6", stock=False)
    put(ACTION_CLASS, bytes(4), struct.pack("<I", 2), "Picture Mode shooting action class")
    put(ACTION_DISPATCH, struct.pack("<I", 0x60CDC32B), struct.pack("<I", labels["action"]),
        "Picture Mode shooting action dispatcher")

    for addr, label, _, expected in HOOKS:
        old = bytes.fromhex(expected)
        jump, _ = assemble(".am33_2\n.text\n.global _start\n_start:\n jmp TARGET\n",
                           addr, {"TARGET": labels[label]})
        if len(jump) != 5:
            raise RuntimeError(f"button_picture_mode: hook at {addr:#x} needs a 5-byte jump")
        put(addr, old, jump + b"\xcb" * (len(old) - len(jump)), f"Picture Mode button {label}")
    return {"name": "feature_button_picture_mode", "edits": edits, "allowlisted_sites": sites}
