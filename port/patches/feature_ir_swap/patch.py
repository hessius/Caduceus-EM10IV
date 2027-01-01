"""Tier 1 #39: IR R<->B swap at the stock CCM stage (opt-in build flag --ir-swap).

Code lives in the Sec 6 extension (the old Sec 2 tail slot 0x6055b750 now holds
feature_halation_cpu .hlc_pc); the Sec 2 hook site is routed through section_gate.py.

Two builds (docs/v0.5.2_buttons.md "IR swap action"):
  toggle  feature_btn_fn and feature_art_ux also selected: sid 880 (an Add Effect art_ux drops) becomes the
          On/Off setting {0xF5F1, 13}, default Off = stock colours, assignable to Delete / SCP ("Channel").
  always  otherwise (v0.5.0 / v0.5.1 composition): swap on every develop, same bytes as before.
"""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x6122AD80          # Sec 6 ext, free in every full-ux/full-art build (0x6122abe0..0x6122ae00)
CODE_LIMIT = 0x6122AE00
PROP_GETTER = 0x6005E96F
# (address, stock, new, why); 0x604CE5AF is the stock s8 list [0, 1] (sid 789's)
TOGGLE_DATA = (
    (0x604D95D4, "e1f50900", "f1f50d00", "#158 sid 880 (dropped Add Effect) -> {0xF5F1, 13}: IR swap toggle"),
    (0x604D191C, "8ee04c60000000000700", "afe54c60000000000200", "#158 validator record 541 (sid 880) -> stock [0, 1]"),
)
VREC_541 = (0x604D1918, "700380008ee04c600000000007000100")
LIST_01 = (0x604CE5AF, "0001")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["ir_swap_hook"]
    site = int(hk["site"], 16)
    src = (Path(__file__).resolve().parent / "ir_swap.s").read_text()
    toggle = {"feature_btn_fn", "feature_art_ux"} <= set(helpers.get("selected_modules", ()))
    syms = {
        "E140_CCM_STAGE": hk["callee"],
        "E140_CCM_RETURN": hk["resume"],
        "E140_PROP_GETTER": PROP_GETTER,
        "ENABLE_IR_TOGGLE": int(toggle),
    }
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"ir_swap overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    base = int(cfg["stock"]["main_base"], 16)
    if bytes(main_dec[CODE_AT - base:CODE_AT - base + len(blob)]) != b"\xff" * len(blob):
        raise RuntimeError("feature_ir_swap: code range is not erased flash")
    if bytes(main_dec[site - base:site - base + 5]).hex() != hk["stock_hex"]:
        raise RuntimeError("feature_ir_swap: hook site not stock")
    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["ir_e"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError(f"expected 5 B IR hook jump, got {len(jmp_blob)}")
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{CODE_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_ir_swap wrapper in Sec 6 ext ({len(blob)} B, {'toggle' if toggle else 'always'}, ir_e=0x{out['ir_e']:08x}, ir_swap_matrix=0x{out['ir_swap_matrix']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e",
        },
    ]
    allow = [(site, site + 5)]
    if toggle:
        def stock(a, n):
            return bytes(main_dec[a - base:a - base + n]).hex()
        for a, want in (VREC_541, LIST_01) + tuple((a, old) for a, old, _new, _why in TOGGLE_DATA):
            if stock(a, len(want) // 2) != want:
                raise RuntimeError(f"feature_ir_swap: {a:#x} is not stock: {stock(a, len(want) // 2)}")
        for a, old, new, why in TOGGLE_DATA:
            edits.append({"kind": "0x100", "addr": f"0x{a:08x}", "expect": old, "new": new, "why": f"feature_ir_swap: {why}"})
            allow.append((a, a + len(old) // 2))
    return {
        "name": "feature_ir_swap",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {k: hex(v) for k, v in out.items()},
    }
