"""Patch-space camera probe (DIAGNOSTIC build flags --space-probe / --space-probe-early).

Research: port/docs/space_sources.md. Proves on the camera, in one session, which new ranges the
stock loader copies and nothing overwrites:

  1  Sec 1 extension        0x60210800..0x6023f800  (section_end(1) word 0x600457ac -> 0x6023f800)
  7  Sec 7 extension        0x61379000..0x613bd000  (section_end(7) word 0x600457d4 -> 0x613bd000)
  6  Sec 6 rest             0x6122c000..0x612c7000  (feature_sec6_ext's word -> 0x612c7000; not with -early)

Each range is filled with 4 KiB blocks (16-B marker at each block start, 0xFF elsewhere, an 8-B
`mov imm32,d0; rets` stub in the first block). sp_fw (space_probe.s, Sec 6 extension 0x6122bc40, the
rs_probe window) checks them every time Setup -> Firmware opens and shows the result in the Body row:
label "1?7?6?" (Y ok / C stub ran wrong / N damaged / X not loaded / - not probed) and the run
count in the version box. Everything else is the stock / release behaviour.

Data only in the probed ranges (allowlisted for this module alone: config `probe_ranges`); the code
lives in the camera-tested Sec 6 extension. The reset-head copy tail 0x600d00a0..0x600d0800 is NOT probed: it shares
the page with the exception stubs and is copied by the reset head (AGENTS.md rule 4; space_sources.md row 4). The site 0x60d795e1 is in Sec 6 and the code in the Sec 6
extension: no section gate needed.
"""
from __future__ import annotations

import struct
from pathlib import Path

CODE_AT = 0x6122BC40
CODE_LIMIT = 0x6122C000
MAGIC = 0x58343145                 # b"E14X"
BLOCK = 0x1000
LABEL_AT = 0x6121BFB0              # safety_step3_text label_at ("Caduceus\0", 16 B slot)
SFX_AT = 0x6121BFC0                # safety_step3_text sfx_at (UTF-16 "X.Y\0")
FW_TEXT_SETTER = 0x60D480FE

# (name, lo, hi, end-word hook key or None, new end)
REGIONS = [
    ("1", 0x60210800, 0x6023F800, "sec1_end_imm", 0x6023F800),
    ("7", 0x61379000, 0x613BD000, "sec7_end_imm", 0x613BD000),
    ("6", 0x6122C000, 0x612C7000, None, 0x612C7000),   # end word owned by feature_sec6_ext (helper override)
]
SEC6_PROBE_END = 0x612C7000


def regions(early_only: bool):
    return [r for r in REGIONS if not (early_only and r[0] == "6")]


def probe_ranges(early_only: bool) -> list[tuple[int, int]]:
    return [(lo, hi) for _, lo, hi, _, _ in regions(early_only)]


def _stub(idx: int) -> tuple[bytes, int]:
    ret = 0x53500000 | idx            # "SP" << 16 | idx
    return b"\xfc\xcc" + struct.pack("<I", ret) + b"\xf0\xfc", ret   # mov ret,d0 ; rets


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    base = int(cfg["stock"]["main_base"], 16)
    early_only = bool(helpers.get("space_probe_early"))
    sel = helpers.get("selected_modules", set())
    if "safety_step3_text" not in sel or "feature_sec6_ext" not in sel:
        raise RuntimeError("feature_space_probe needs safety_step3_text (display) and feature_sec6_ext (code)")

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    edits = []
    allow = []
    # 1) end words of Sec 1 / Sec 7 (the Sec 6 word is feature_sec6_ext's, raised via helpers)
    for name, lo, hi, key, new_end in regions(early_only):
        if not key:
            continue
        hk = cfg["hooks"][key]
        site = int(hk["site"], 16)
        if stock(site, 4).hex() != hk["stock_hex"] or struct.unpack("<I", stock(site, 4))[0] != lo:
            raise RuntimeError(f"feature_space_probe: {key} not stock")
        if stock(site - 2, 2) != b"\xfc\xcc":
            raise RuntimeError(f"feature_space_probe: {key} is not a mov imm32,d0")
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": hk["stock_hex"],
                      "new": struct.pack("<I", new_end).hex(),
                      "why": f"space probe: section_end({name}) 0x{lo:08x} -> 0x{new_end:08x} (DIAGNOSTIC)"})
        allow.append((site, site + 4))

    # 2) markers + stubs in every probed range (stock must be erased flash)
    table = []
    for idx, (name, lo, hi, _key, _end) in enumerate(regions(early_only)):
        if set(stock(lo, hi - lo)) != {0xFF}:
            raise RuntimeError(f"feature_space_probe: range {name} 0x{lo:08x}..0x{hi:08x} is not erased flash")
        stub, ret = _stub(idx)
        for blk in range(lo, hi, BLOCK):
            mark = struct.pack("<IIII", MAGIC, blk, blk ^ 0xFFFFFFFF, idx)
            if blk == lo:
                mark += stub
            edits.append({"kind": "0x100", "addr": f"0x{blk:08x}", "expect": "ff" * len(mark), "new": mark.hex(),
                          "why": f"space probe marker region {name} block 0x{blk:08x} (DIAGNOSTIC)"})
        w0, w1 = struct.unpack("<II", stub)
        table.append((lo, hi, w0, w1, ret))

    # 3) checker code + data (Sec 6 extension, rs_probe window)
    src = (Path(__file__).resolve().parent / "space_probe.s").read_text()
    names = "".join(r[0] for r in REGIONS)
    data = ["", "    .balign 4", "SP_TAB:"]
    for lo, hi, w0, w1, ret in table:
        data.append(f"    .long {lo:#x}, {hi:#x}, {w0:#x}, {w1:#x}, {ret:#x}, 0")
    data += ["    .long 0, 0, 0, 0, 0, 0",
             f'SP_NAMES: .ascii "{names}"',
             'SP_CHARS: .ascii "-YCNX"',
             "    .balign 4",
             "SP_STATE: .long 0, 0, 0, 0", ""]
    src = src + "\n".join(data)
    syms = {"SP_NREG": len(REGIONS), "SP_MAGIC": MAGIC, "SP_LABEL": LABEL_AT, "SP_SFX": SFX_AT, "E140_FW_TEXT_SETTER": FW_TEXT_SETTER}
    blob, out = assemble_asm(src, CODE_AT, syms, audit=False)
    code_end = out["SP_TAB"]
    helpers["audit_mn10300_code"](blob[:code_end - CODE_AT], CODE_AT, "feature_space_probe@code")
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_space_probe overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if set(stock(CODE_AT, len(blob))) != {0xFF}:
        raise RuntimeError("feature_space_probe: code range is not erased flash")
    edits.append({"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
                  "why": f"feature_space_probe sp_fw checker + region table in Sec 6 ext ({len(blob)} B, DIAGNOSTIC)"})

    # 4) hook: first fw_text_setter call of the Setup -> Firmware builder
    hk = cfg["hooks"]["space_probe_fw_row"]
    site = int(hk["site"], 16)
    if stock(site, 7).hex() != hk["stock_hex"]:
        raise RuntimeError("feature_space_probe: Firmware screen call site not stock")
    call, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n call tgt,[d2,d3,a2,a3],24\n", site,
                           {"tgt": out["sp_fw"]}, audit=False)
    if len(call) != 7:
        raise RuntimeError(f"feature_space_probe: expected a 7-B call, got {len(call)}")
    edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": hk["stock_hex"], "new": call.hex(),
                  "why": "Setup -> Firmware first version-row setter call -> feature_space_probe sp_fw (DIAGNOSTIC)"})
    allow.append((site, site + 7))
    for e in edits:   # AGENTS.md rule 4: nothing in the reset-head copy page with the exception stubs
        a = int(e["addr"], 16)
        if a < 0x600D0800 and a + len(e["new"]) // 2 > 0x600D0000:
            raise RuntimeError(f"feature_space_probe: edit at {a:#x} in the reset-head page 0x600d0000..0x600d0800")
    return {"name": "feature_space_probe", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"sp_fw": hex(out["sp_fw"]), "sp_state": hex(out["SP_STATE"])}}
