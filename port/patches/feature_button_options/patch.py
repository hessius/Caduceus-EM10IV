"""Share existing E140 actions across the three stock Button Function controls."""

import struct


LIST = 0x604CD57C
RECORDS = (
    (47, 0x604CFF28, 0x604CD57C),
    (49, 0x604CFF3C, 0x604CD594),
    (48, 0x604CFF50, 0x604CD5AC),
)
STOCK_OPTIONS = (3453, 44, 106, 84, 85, 88, 3461, 34, 3474, 568, 426, 3200)
DONOR_LIST = 0x604CD5C4  # SID 571's existing 28-action list


def build(cfg, main_dec, helpers):
    base = int(cfg["stock"]["main_base"], 16)
    edits = []

    def read(address, size):
        return bytes(main_dec[address - base:address - base + size])

    def edit(address, expected, replacement, description):
        if read(address, len(expected)) != expected:
            raise RuntimeError(f"button_options: expected stock bytes at {address:#x}")
        edits.append({
            "kind": "0x100",
            "addr": f"{address:#010x}",
            "expect": expected.hex(),
            "new": replacement.hex(),
            "why": description,
        })

    short = struct.pack("<12H", *STOCK_OPTIONS)
    donor = struct.unpack("<28H", read(DONOR_LIST, 56))
    if len(set(donor)) != 28 or donor[-1] != 3200 or set(STOCK_OPTIONS) - set(donor) != {426}:
        raise RuntimeError("button_options: unexpected stock donor options")

    # Preserve the dedicated Record assignment, which the donor list lacks.
    options = (*donor[:-1], 426)
    if "feature_button_picture_mode" in helpers.get("selected_modules", ()):
        options += (0x4344, 0x4345, 0x4346, 0x4347)
    expanded = struct.pack(f"<{len(options) + 1}H", *options, donor[-1])
    edit(LIST, (short * 3)[:len(expanded)], expanded, "Button Function shared stock action list")
    for sid, address, pointer in RECORDS:
        expected = struct.pack("<HHIIHHBBH", sid, 128, pointer, 0, len(short), 2, 0, 5, 0)
        replacement = struct.pack("<HHIIHHBBH", sid, 128, LIST, 0, len(expanded), 2, 0, 5, 0)
        edit(address, expected, replacement, f"Button Function SID {sid} uses shared stock action list")

    return {
        "name": "feature_button_options",
        "edits": edits,
        "allowlisted_sites": [(int(e["addr"], 16), int(e["addr"], 16) + len(bytes.fromhex(e["new"]))) for e in edits],
    }
