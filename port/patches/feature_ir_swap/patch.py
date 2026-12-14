"""Tier 1 #39: IR R<->B swap at the stock CCM stage (opt-in build flag --ir-swap).

Code lives in the Sec 6 extension (the old Sec 2 tail slot 0x6055b750 now holds
feature_halation_cpu .hlc_pc); the Sec 2 hook site is routed through section_gate.py.
"""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x6122AD80          # Sec 6 ext, free in every full-ux/full-art build (0x6122abe0..0x6122ae00)
CODE_LIMIT = 0x6122AE00


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["ir_swap_hook"]
    site = int(hk["site"], 16)
    src = (Path(__file__).resolve().parent / "ir_swap.s").read_text()
    syms = {
        "E140_CCM_STAGE": hk["callee"],
        "E140_CCM_RETURN": hk["resume"],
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
            "why": f"feature_ir_swap wrapper in Sec 6 ext ({len(blob)} B, ir_e=0x{out['ir_e']:08x}, ir_swap_matrix=0x{out['ir_swap_matrix']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e",
        },
    ]
    return {
        "name": "feature_ir_swap",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
        "symbols": {k: hex(v) for k, v in out.items()},
    }
