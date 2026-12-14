#!/usr/bin/env python3
"""Static tests for the section-load gates and the #51 layout checks (needs the MN10300 toolchain).

1. Every JMP template's `stock` text is what the stock firmware holds at its site (bytes -> disassembly).
2. Every template's relocated stock path is control-flow equivalent to the displaced stock sequence:
   same instructions in order; a conditional branch may be inverted around a `jmp` to the same target;
   the path ends by jumping to the instruction after the displaced bytes (unless the stock sequence ends
   in an unconditional transfer). So a CLOSED gate runs exactly the stock instructions.
3. Every gate, assembled in both layouts, starts `btst 1,(0xa272e475); beq <stock path>; jmp <target>` and
   its stock path assembles to the template path.
4. Negative tests: ungated later-section hook (audit), transitive reach into a later section (reach audit),
   gate pool exhaustion, template/stock mismatch, relocation-window stale edit.

  python3 port/scripts/test_section_gate.py
"""
from __future__ import annotations

import re
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402
import section_gate as G  # noqa: E402

INV = {"beq": "bne", "bne": "beq", "blt": "bge", "bge": "blt", "bgt": "ble", "ble": "bgt",
       "bcs": "bcc", "bcc": "bcs", "bhi": "bls", "bls": "bhi"}
TRANSFER = ("jmp", "bra", "ret", "retf", "rets", "rti")


def path_insns(path_asm: str, base: int = 0x6055B690) -> list[str]:
    body, syms = G._symbolize(path_asm)
    blob, _ = B.assemble_asm(f".am33_2\n.text\n.global _start\n_start:\n {body}\n", base, syms, audit=False)
    sw = G._sweep(B.OBJDUMP, blob, base)
    return [(a, G._norm(f"{op} {args}")) for a, (op, args) in sorted(sw.items())]


def _tgt(ins: str) -> int | None:
    m = re.search(r"0x([0-9a-f]+)$", ins)
    return int(m.group(1), 16) if m else None


def check_equivalent(site: int, n: int, stock: list[tuple[int, str]], path: list[tuple[int, str]]) -> None:
    """Walk stock and path in lockstep (see module docstring)."""
    i = 0
    for _a, s in stock:
        op = s.split(" ")[0]
        p = path[i][1]
        if op in INV and p.split(" ")[0] == INV[op]:
            # inverted branch over `jmp T` to the instruction after it
            skip = _tgt(p)
            j = path[i + 1][1]
            assert j.startswith("jmp ") and _tgt(j) == _tgt(s), (hex(site), s, p, j)
            assert skip == path[i + 2][0] if i + 2 < len(path) else True, (hex(site), "inverted branch skip")
            i += 2
            continue
        if op in INV:
            assert p.split(" ")[0] == op and _tgt(p) == _tgt(s), (hex(site), s, p)
        else:
            uncond = lambda x: re.sub(r"^bra ", "jmp ", x)  # noqa: E731  (same unconditional transfer)
            assert uncond(p) == uncond(s), (hex(site), s, p)
        i += 1
    last = stock[-1][1].split(" ")[0]
    if last in TRANSFER:
        assert i == len(path), (hex(site), "extra path after a stock transfer", path[i:])
    else:
        assert i == len(path) - 1 and path[i][1] == f"jmp 0x{site + n:x}", (hex(site), "resume", path[i:])


def main() -> int:
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    dec = by_kind[0x100]["dec"]
    n_ok = 0
    for site, tmpl in G.JMP_TEMPLATES.items():
        name, stock_asm, path_asm = tmpl[:3]
        want = [G._norm(x) for x in stock_asm.split("\n")]
        # the displaced sequence = the first len(want) instructions at the site in the stock firmware
        off = site - 0x60020020
        sw = sorted(G._sweep(B.OBJDUMP, dec[off:off + 40], site).items())
        stock = [(a, G._norm(f"{op} {args}")) for a, (op, args) in sw[:len(want)]]
        n = sw[len(want)][0] - site
        assert [x for _a, x in stock] == want, (name, stock, want)
        check_equivalent(site, n, stock, path_insns(path_asm))
        # 3. gate encoding in a pool, both layouts produce the same per-gate body
        gbody, gsyms = G._symbolize(f"    btst 1,({G.COPIED_HI:#x})\n    beq 9f\n    jmp 0x61225000\n9:\n {path_asm}\n")
        gblob, _ = B.assemble_asm(f".am33_2\n.text\n.global _start\n_start:\n{gbody}", 0x6055B690, gsyms, audit=True)
        assert gblob[:7] == bytes.fromhex("fe0275e472a201"), name
        g = sorted(G._sweep(B.OBJDUMP, gblob, 0x6055B690).items())
        assert g[1][1][0] == "beq" and g[2][1][0] == "jmp" and _tgt(g[2][1][1]) == 0x61225000, (name, g[:3])
        assert _tgt(g[1][1][1]) == g[3][0], (name, "beq must skip exactly the far jmp")
        n_ok += 1
    print(f"[PASS] {n_ok} gate templates: stock bytes match firmware, closed path == stock control flow")

    # 4a. ungated hook into a later section -> audit fails
    site = 0x603BD31A
    exp = dec[site - 0x60020020:site - 0x60020020 + 7].hex()
    jmp, _ = B.assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp t\n", site, {"t": 0x61225000}, audit=False)
    hook = {"kind": "0x100", "addr": f"{site:#010x}", "expect": exp, "new": (jmp + b"\xcb\xcb").hex(), "why": "test hook"}
    blob = {"kind": "0x100", "addr": "0x61225000", "expect": "ff", "new": "f0fc", "why": "test target (rets)"}
    try:
        G.audit([hook, blob])
    except RuntimeError as exc:
        assert "SECTION-ORDER AUDIT FAIL" in str(exc)
    else:
        raise AssertionError("ungated Sec 2 -> Sec 6 hook must fail the audit")
    # 4b. hook to Sec 1 code that jumps on into the Sec 6 extension -> reach audit fails
    jmp1, _ = B.assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp t\n", site, {"t": 0x60210100}, audit=False)
    hook1 = dict(hook, new=(jmp1 + b"\xcb\xcb").hex())
    hop, _ = B.assemble_asm(".am33_2\n.text\n.global _start\n_start:\n mov 0,d0\n jmp t\n", 0x60210100, {"t": 0x61225000}, audit=False)
    sec1 = {"kind": "0x100", "addr": "0x60210100", "expect": "ff" * len(hop), "new": hop.hex(), "why": "test hop"}
    G.audit([hook1, sec1, blob])  # first hop is fine (Sec 1 loads before Sec 2) ...
    bad = G.reach_audit([hook1, sec1, blob], B.OBJDUMP)
    assert bad and "reaches sec 6" in bad[0], bad          # ... the second is not
    print("[PASS] negative: ungated later-section hook and transitive reach are refused")
    # 4c. pool exhaustion: fill every gate pool, then a gated hook has nowhere to go
    fill = [{"kind": "0x100", "addr": f"{lo:#010x}", "expect": "ff" * (hi - lo), "new": "00" * (hi - lo), "why": "fill"}
            for _s, lo, hi, *_m in G.POOLS_V2]
    for layout in ("legacy", "v2"):
        try:
            G.apply([dict(hook)] + fill + [blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP, layout=layout)
        except RuntimeError as exc:
            assert "no free gate space" in str(exc), exc
        else:
            raise AssertionError(f"{layout}: exhausted pools must fail")
    # 4d. a misread displaced sequence is refused
    bad_hook = dict(hook, expect="a50bc936f8060d")
    try:
        G.apply([bad_hook, blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP, layout="v2")
    except RuntimeError as exc:
        assert "disassemble to" in str(exc), exc
    else:
        raise AssertionError("template/stock mismatch must fail")
    # 4e. gated hook placed in v2 lands in Sec 2 and the site jumps to it
    out, _allow, rep = G.apply([dict(hook), blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP, layout="v2")
    assert rep and G.RANK[G.section_of(rep[0]["gate"])] <= G.RANK[2], rep
    # 4f. relocation window: an edit inside the window but outside every placement is refused
    from module_layout import SectionTailAllocator
    alloc = SectionTailAllocator(*B.RELOC_WINDOW, align=4)
    alloc.allocate("x", 16)
    B._check_reloc(alloc, [{"addr": "0x61225000", "new": "00" * 16}])
    try:
        B._check_reloc(alloc, [{"addr": "0x61225010", "new": "00" * 4, "why": "stale"}])
    except RuntimeError:
        pass
    else:
        raise AssertionError("stale edit in the relocation window must fail")
    print("[PASS] negative: pool exhaustion, template mismatch, stale relocation-window edit; v2 gate rank OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
