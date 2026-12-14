"""Stage 3 safety patch: Proven Section-3 tail no-op trampoline at appevent_s1_hook_site."""
from __future__ import annotations



def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["appevent_s1"]
    site = int(hk["site"], 16)
    resume = int(hk["resume"], 16)
    callee = int(hk["callee"], 16)

    # Proven Section 3 tail: 0x605b18c0..0x605b2000 (1,856 B). Leave >=16 B FF guard before 0x605b1900.
    cave_at = 0x605b1900
    cave_src = """
    .am33_2
    .text
    .global _start
_start:
    call stock_callee,[d2,d3,a2,a3],36
    jmp  stock_resume
"""
    cave_blob, _ = assemble_asm(cave_src, cave_at, {"stock_callee": callee, "stock_resume": resume})

    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": cave_at}, audit=False)
    assert len(jmp_blob) == 5, f"expected 5B jmp32, got {len(jmp_blob)}: {jmp_blob.hex()}"

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{cave_at:08x}",
            "expect": ("ff" * len(cave_blob)),
            "new": cave_blob.hex(),
            "why": "Safety Step 5 register-preserving no-op trampoline in proven sec-3 tail",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook appevent_s1_hook_site -> sec-3 no-op trampoline",
        },
    ]
    return {
        "name": "safety_step5_noop",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
    }
