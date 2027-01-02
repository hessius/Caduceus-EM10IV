"""feature_live_info: "Live Info" - focus distance, depth of field and focus meter in live view (port/docs/live_info.md).

No edits of its own: feature_border places li_blob(), because its live view item shows the text and lends its rectangle routine;
the button function is an action of feature_btn_fn. live_info.c is compiled by regen.sh."""
from __future__ import annotations

import base64
import importlib.util
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATE, STATE_LEN = 0xA2794890, 64          # cleared by the camera at every start
FIXED_RAM_RANGES = [(STATE, STATE + STATE_LEN)]
STOCK = {"E140_PROP_GETTER": 0x6005E96F, "E140_LENS_RECORD": 0x601F23D8, "E140_FOCAL": 0x600F94D9, "E140_TIME": 0x60022319,
         "E140_AF_EVALUATE": 0x60688F56, "E140_AF_RESUME": 0x606884AB,
         "E140_MSG_RESUME": 0x606BBA72, "E140_MSG_ANSWER": 0x606BBF45, "E140_MSG_NO_ANSWER": 0x606BBF64, "E140_AF_START": 0x606D2DFA,
         "E140_AF_STOP": 0x606D3890, "E140_MAGNIFIED": 0x604353C7, "E140_AF_QUEUE": 0x60040D70, "E140_QUEUE_SEND": 0x600514B6}
# feature_border writes the jumps: site, stock bytes, symbol, why
SITES = ((0x606884A6, "cdb00af068", "_li_hook", "after the evaluation of an autofocus picture"),
         (0x606BBA69, "5934a500c605", "_li_hook_before", "before a message of the autofocus's task"),
         (0x606BBF3F, "582ca000c821", "_li_hook_after", "after a message of the autofocus's task"))


def with_live_info(border_src: str) -> str:
    """border.s with the calls of li_tick and li_paint (linker symbols)."""
    return f"    .equ ENABLE_LIVE_INFO, 1\n{border_src}\n"


def li_blob(helpers: dict, at: int, fill_rect: int) -> tuple[bytes, dict]:
    """(code, letters and tables, for address at; symbols)"""
    spec = importlib.util.spec_from_file_location("live_info_font", HERE / "font.py")
    font = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(font)
    c = (HERE / "live_info.gen.s").read_text()
    c = re.sub(r'\.base64\s+"([^"]*)"', lambda m: ".byte " + ",".join(map(str, base64.b64decode(m[1]))), c)
    parts = re.split(r"^\s*\.section\s+(\S+?)(?:,.*)?$", c + "\n\t.section .text\n" + (HERE / "glue.s").read_text(), flags=re.M)
    code = parts[0] + "".join(body for name, body in zip(parts[1::2], parts[2::2]) if name.startswith(".text"))
    data = "".join(body for name, body in zip(parts[1::2], parts[2::2]) if name.startswith(".rodata"))
    if {n for n in parts[1::2] if not n.startswith((".text", ".rodata"))}:
        raise RuntimeError("feature_live_info: unknown section in live_info.gen.s")
    src = ("\t.text\n\t.global _start\n_start:\n" + code + "\n\t.text\n\t.balign 4\nli_data:\n" + data + "\n_LETTERS:\n\t.byte "
           + ",".join(map(str, font.table())) + "\n\t.balign 4\n")
    blob, sym = helpers["assemble_asm"](src, at, {**STOCK, "FILL_RECT": fill_rect, "_LI": STATE}, audit=False)
    text = blob[:sym["li_data"] - at]
    for name in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[name](text, at, "feature_live_info")
    return blob, sym


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    for need in ("feature_border", "feature_btn_fn"):
        if need not in helpers["selected_modules"]:
            raise RuntimeError(f"feature_live_info requires {need}")
    if helpers.get("reloc1") is None:
        raise RuntimeError("feature_live_info requires the Section 1 extension (layout v2)")
    return {"name": "feature_live_info", "edits": [], "allowlisted_sites": [], "symbols": {}}
