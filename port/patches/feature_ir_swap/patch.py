"""Tier 1: IR R<->B swap at the stock CCM stage (opt-in)."""
from pathlib import Path

SEC2_AT = 0x6055B750
SEC2_LIMIT = 0x6055B7F0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["ir_swap_hook"]
    site = int(hk["site"], 16)
    src = (Path(__file__).resolve().parent / "ir_swap.s").read_text()
    syms = {
        "E140_CCM_STAGE": hk["callee"],
        "E140_CCM_RETURN": hk["resume"],
    }
    _, pre = assemble_asm(src, SEC2_AT, syms, audit=False)
    blob, out = assemble_asm(src, SEC2_AT, syms, code_ranges=[(SEC2_AT, pre["ir_save"])], audit=True)
    if SEC2_AT + len(blob) > SEC2_LIMIT:
        raise RuntimeError(f"ir_swap overflowed Section 2 tail: {len(blob)} B > {SEC2_LIMIT - SEC2_AT}")
    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["ir_e"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError(f"expected 5 B IR hook jump, got {len(jmp_blob)}")
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{SEC2_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_ir_swap wrapper in proven sec-2 tail ({len(blob)} B, ir_e=0x{out['ir_e']:08x}, ir_swap_matrix=0x{out['ir_swap_matrix']:08x})",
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
