"""English names and help lines of the Caduceus Button Function actions (docs/v0.5.2_button_labels.md).

Pure data, read by both feature_btn_fn (string ids in its tables) and feature_art_ux (the strings, resolved by its
osd_string_get hook). Ids are fixed per action (position k in LABELS), whether or not the action is offered:
name = BF_XSTR_FIRST + 2k, help = name + 1. Keep help lines <= 28 characters (one line).
"""

from __future__ import annotations

BF_XSTR_FIRST = 0x7FD0
LABELS = [
    (0x7C01, "Border", "Border on / off"),
    (0x7C02, "Log", "Video: Log on / off"),
    (0x7C03, "Next Look", "Next Caduceus look"),
    (0x7C04, "Prev Look", "Previous Caduceus look"),
    (0x7C05, "IR Swap", "Swap red / blue (stills)"),
    (0x7C06, "Save MySet 1", "Save settings to MySet 1"),
    (0x7C07, "Save MySet 2", "Save settings to MySet 2"),
    (0x7C08, "Save MySet 3", "Save settings to MySet 3"),
    (0x7C09, "Save MySet 4", "Save settings to MySet 4"),
]

# sid 789 "Shutter Function" row (feature_movie_s2): picker title, names of values 0 / 1, help of values 0 / 1.
# Ids follow the action block.
SHUTTER_STRINGS = ["Shutter in Video", "Stock", "Shutter records",
                   "REC records, half-press AF", "Shutter starts/stops video"]

# Opt-in actions: ids follow the shutter strings, and the strings are emitted only when one of them is selected.
EXTRA_LABELS = [
    (0x7C0A, "Toggle SCP", "Open / close the SCP"),
    (0x7C0C, "Self-test", "Write SELFTEST.TXT now"),
    (0x7C0D, "Next MySet", "Go to the next saved MySet"),
]

# feature_menu_a2: help line of the stock screen that sets the Preset MF distance from what the lens is focused on. Last id.
FOCUS_HELP = "Focus to update distance"
FOCUS_ID = BF_XSTR_FIRST + 2 * len(LABELS) + len(SHUTTER_STRINGS) + 2 * len(EXTRA_LABELS)

# feature_live_info: after all others, the last two ids.
LIVE_LABELS = [(0x7C0F, "Live Info", "Focus distance, DoF on / off")]


def shutter_id(k: int) -> int:
    return BF_XSTR_FIRST + 2 * len(LABELS) + k


def ids(value: int) -> tuple[int, int]:
    """(name string id, help string id) of an action value."""
    for first, table in ((BF_XSTR_FIRST, LABELS), (shutter_id(len(SHUTTER_STRINGS)), EXTRA_LABELS), (FOCUS_ID + 1, LIVE_LABELS)):
        for k, (v, _n, _h) in enumerate(table):
            if v == value:
                return first + 2 * k, first + 2 * k + 1
    raise KeyError(hex(value))


def strings(extra: bool = False, focus: bool = False, live: bool = False) -> list[str]:
    """All strings in id order: entry i has id BF_XSTR_FIRST + i."""
    return [s for _v, name, hlp in LABELS for s in (name, hlp)] + SHUTTER_STRINGS + (
        [s for _v, name, hlp in EXTRA_LABELS for s in (name, hlp)] if extra or focus or live else []) + ([FOCUS_HELP] if focus or live else []) + (
        [s for _v, name, hlp in LIVE_LABELS for s in (name, hlp)] if live else [])
