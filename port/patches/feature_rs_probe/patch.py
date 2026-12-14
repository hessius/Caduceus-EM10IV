"""#123 camera probe: electronic readout at M 1/4000 (diagnostic build flag --rs-probe).

Research spike v0.5.0 (port/docs/hybrid_shutter_research.md, H2 only): the per-capture
electronic/rolling readout flag rs_flg (0x6223d972) is decided by one call at 0x602ac1c2
(`call 0x602b6200,[],8`, Sec 2). This probe wraps that call and forces rs_flg = 1 ONLY when
the stock decision is mechanical AND: M mode (sid 24 == 6), capture Tv == 3072 (1/4000),
single frame, strobe off, not silent, no dark-frame NR. Everything else is stock. No AE change.

Code: Sec 6 extension window 0x6122bc40..0x6122c000 (v0.5.0 #123 window; movie_log owns
0x6122bc00..0x6122bc28). The Sec 2 site goes through a section gate (section_gate.py).
"""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x6122BC40
CODE_LIMIT = 0x6122C000

# rs_e conditions (see rs_probe.s); constants checked against stock bytes below where possible.
RS_TV = 3072          # 1/4000 (APEX x 256)
RS_MODE = 6           # sid 24 value for M (emulator-only: om-emu mode dial position 5)
SYMS = {
    "E140_SHUTTER_MODE": 0x6223DAAA,
    "E140_CONT_MODE": 0x6223D97D,
    "E140_STB_ONOFF": 0x6223D986,
    "E140_FPN_FLG": 0x6223D95E,
    "E140_CTX_PTR": 0x6223D2D4,
    "E140_STATE": 0x6223D2DC,
    "E140_PROP_GETTER": 0x6005E96F,
    "E140_MODE_KEY": 0xC011,
}
# Context around the site: d0/a0 set up for the call, rs_flg store after it.
CTX_BEFORE = (0x602AC1BB, "71fcdcdcd22362")      # mov (a1),d0; mov 0x6223d2dc,a0
CTX_AFTER = (0x602AC1C9, "fc8272d92362")         # movbu d0,(0x6223d972)
DECIDER_HEAD = (0x602B6200, "4200fa408e06")      # mov d0,(sp); movbu (1678,a0),d0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["rs_probe_hook"]
    site, length = int(hk["site"], 16), int(hk["length"])
    resume, callee = int(hk["resume"], 16), int(hk["callee"], 16)
    base = int(cfg["stock"]["main_base"], 16)

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n]).hex()

    if length != 7 or stock(site, 7) != hk["stock_hex"] or resume != site + 7:
        raise RuntimeError("feature_rs_probe: rs decider call site not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER, DECIDER_HEAD):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_rs_probe: context at {a:#x} not stock")
    src = (Path(__file__).resolve().parent / "rs_probe.s").read_text()
    src = src.replace(".text\n", f".text\n    .equ RS_TV, {RS_TV}\n    .equ RS_MODE, {RS_MODE}\n", 1)
    syms = {**SYMS, "E140_RS_DECIDE": callee, "E140_RS_RESUME": resume}
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_rs_probe overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if stock(CODE_AT, len(blob)) != "ff" * len(blob):
        raise RuntimeError("feature_rs_probe: code range is not erased flash")
    jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", site, {"tgt": out["rs_e"]},
                          audit=False)
    if len(jmp) != 5:
        raise RuntimeError(f"feature_rs_probe: expected a 5-B jmp, got {len(jmp)}")
    edits = [
        {"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
         "why": f"feature_rs_probe rs_e in Sec 6 ext ({len(blob)} B): rs_flg = 1 only at M 1/4000 single, "
                "no strobe, not silent (#123 camera probe)"},
        {"kind": "0x100", "addr": f"0x{site:08x}", "expect": hk["stock_hex"], "new": (jmp + b"\xcb\xcb").hex(),
         "why": "rs decider call 0x602ac1c2 -> feature_rs_probe rs_e"},
    ]
    return {"name": "feature_rs_probe", "edits": edits, "allowlisted_sites": [(site, site + 7)],
            "symbols": {k: hex(v) for k, v in out.items()}}
