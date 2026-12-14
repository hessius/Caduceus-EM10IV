"""Stage 2 safety patch: Harmless reversible rec_limit 1740s -> 7200s constant edit."""
from __future__ import annotations



def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    hk = cfg["hooks"]["rec_limit"]
    imm_addr = int(hk["imm_1740"], 16)
    return {
        "name": "safety_step4_data",
        "edits": [
            {
                "kind": "0x100",
                "addr": f"0x{imm_addr:08x}",
                "expect": "cc06",
                "new": "201c",
                "why": "Safety Step 4 reversible data edit: movie rec_limit 1740s -> 7200s",
            }
        ],
        "allowlisted_sites": [(imm_addr, imm_addr + 2)],
    }
