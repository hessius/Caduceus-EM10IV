"""Add native editor actions and the Shortcut button to E140 Button Function."""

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

    # FN6 has a stock settings slot and menu row, but its body key is absent on E140.
    # Its stock Off value falls back to the original Shortcut handler on upgraded bodies.
    shortcut_base = 0x6122B520
    shortcut_src = Path(__file__).with_name("shortcut.s").read_text()
    shortcut, shortcut_labels = assemble(shortcut_src, shortcut_base, {
        "SID_GET": 0x602DA97C, "GENERIC_KEY": 0x60CDBE8C, "NATIVE_RESUME": 0x60CEC677,
    }, audit=False)
    helpers["audit_mn10300_code"](shortcut[:shortcut_labels["data_start"]-shortcut_base],
                                 shortcut_base, "Shortcut button")
    if shortcut_base + len(shortcut) > 0x6122B600:
        raise RuntimeError("Shortcut button overlaps the next Section 6 window")
    put(shortcut_base, b"\xff" * len(shortcut), shortcut, "Shortcut button code", stock=False)

    symbols = {
        "GET": 0x6005E96F, "SET": 0x602C0AAA, "SID_GET": 0x602DA97C, "NATIVE_OK": 0x60E4CB6D,
        "ENTRY_OPEN": 0x60E4D2EA, "NATIVE_MODE_MENU": 0x60CEC66F,
        "VIEWER_LOOKUP": 0x60E413DE, "ENTRY_VIEWER_READY": 0x60E4D30A,
    }
    symbols.update({name.upper(): shortcut_labels[name] for name in (
        "mode_menu_close", "mode_menu_label", "mode_menu_help",
    )})
    symbols.update({addr_label: addr + len(bytes.fromhex(old))
                    for addr, _, addr_label, old in HOOKS if addr_label})
    actions_base = 0x6121ED00
    actions_src = Path(__file__).with_name("actions.s").read_text()
    actions, action_labels = assemble(actions_src, actions_base, symbols, audit=False)
    helpers["audit_mn10300_code"](actions[:action_labels["data_start"]-actions_base],
                                 actions_base, "Button picker actions")
    if actions_base + len(actions) > 0x6121F000:
        raise RuntimeError("Button picker actions overlap ART menu data")
    put(actions_base, b"\xff" * len(actions), actions, "Picture Mode button actions and labels", stock=False)

    symbols.update(STATE_PTR=action_labels["state_ptr"], RESTORE=action_labels["restore"])
    source = Path(__file__).with_name("picker.s").read_text()
    code, labels = assemble(source, CODE, symbols, audit=False)
    helpers["audit_mn10300_code"](code[:labels["data_start"]-CODE], CODE, "Picture Mode button")
    if CODE + len(code) > LIMIT:
        raise RuntimeError("button_picture_mode: code overlaps the vertical-video window")
    put(CODE, b"\xff" * len(code), code, "Picture Mode button code in extended Section 6", stock=False)
    put(ACTION_CLASS, bytes(4), struct.pack("<I", 2), "Picture Mode shooting action class")
    put(ACTION_DISPATCH, struct.pack("<I", 0x60CDC32B), struct.pack("<I", labels["action"]),
        "Picture Mode shooting action dispatcher")

    put(ACTION_CLASS + 12, bytes(4), struct.pack("<I", 2), "Mode Menu shooting action class")
    put(ACTION_DISPATCH + 4, struct.pack("<I", 0x60CDC32B), struct.pack("<I", labels["mode_menu_action"]),
        "Mode Menu shooting action dispatcher")

    for action_offset, label in ((2, "aspect_action"), (3, "border_action")):
        put(ACTION_CLASS + action_offset * 12, bytes(4), struct.pack("<I", 2),
            "Picture Mode button picker action class")
        put(ACTION_DISPATCH + action_offset * 4, struct.pack("<I", 0x60CDC32B),
            struct.pack("<I", labels[label]), "Picture Mode button picker dispatcher")

    shortcut_jump, _ = assemble(".am33_2\n.text\n.global _start\n_start:\n jmp TARGET\n",
                                0x60CEC66F, {"TARGET": shortcut_base})
    put(0x60CEC66F, bytes.fromhex("cff0fafe7cfe4304"), shortcut_jump + b"\xcb" * 3,
        "Shortcut button dispatch")
    put(0x60F25928, struct.pack("<II", 3560, 3560), struct.pack("<II", 571, 571),
        "Shortcut button assignment descriptor")
    put(0x6113745C, struct.pack("<II", 0x61136FE2, 3),
        struct.pack("<II", shortcut_labels["shortcut_rows"], 4), "Shortcut button menu rows")
    put(0x611AE08C, bytes.fromhex("0400f30484601a61"),
        struct.pack("<HHI", 5, 0, shortcut_labels["shortcut_label"]), "Shortcut button row label")
    put(0x604CFF64, struct.pack("<HHIIHHBBH", 571, 128, 0x604CD5C4, 0, 56, 2, 0, 5, 0),
        struct.pack("<HHIIHHBBH", 571, 128, 0x604CD57C, 0, 64, 2, 0, 5, 0),
        "Shortcut button option validator")

    put(0x6112DD04, struct.pack("<I", 0xC3), struct.pack("<I", 0x160),
        "Shortcut button picker transition")
    put(0x61130344, struct.pack("<I", 0x101), struct.pack("<I", 0x160),
        "Shortcut button picker alternate transition")

    for addr, label, _, expected in HOOKS:
        old = bytes.fromhex(expected)
        jump, _ = assemble(".am33_2\n.text\n.global _start\n_start:\n jmp TARGET\n",
                           addr, {"TARGET": (action_labels | labels)[label]})
        if len(jump) != 5:
            raise RuntimeError(f"button_picture_mode: hook at {addr:#x} needs a 5-byte jump")
        put(addr, old, jump + b"\xcb" * (len(old) - len(jump)), f"Picture Mode button {label}")
    return {"name": "feature_button_picture_mode", "edits": edits, "allowlisted_sites": sites}
