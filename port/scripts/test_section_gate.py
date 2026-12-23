#!/usr/bin/env python3
"""Static tests for the section-load gates and the #51 layout checks (needs the MN10300 toolchain).

1. Every JMP template's `stock` text is what the stock firmware holds at its site (bytes -> disassembly).
2. Every template's relocated stock path is control-flow equivalent to the displaced stock sequence:
   same instructions in order; a conditional branch may be inverted around a `jmp` to the same target;
   the path ends by jumping to the instruction after the displaced bytes (unless the stock sequence ends
   in an unconditional transfer). So a CLOSED gate runs exactly the stock instructions.
3. Every gate, assembled in both layouts, starts `btst 1,(<gate word>); beq <stock path>; jmp <target>`
   (gate word: READY 0xa272e471 in v2, COPIED 0xa272e475 in legacy/frozen) and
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
        # 3. gate encoding in a pool, both gate words produce the same per-gate body
        for layout in ("legacy", "v2"):
            gbody, gsyms = G._symbolize(
                f"    btst 1,({G.gate_word(layout):#x})\n    beq 9f\n    jmp 0x61225000\n9:\n {path_asm}\n")
            gblob, _ = B.assemble_asm(f".am33_2\n.text\n.global _start\n_start:\n{gbody}", 0x6055B690, gsyms, audit=True)
            assert gblob[:7] == G.gate_prefix(layout), name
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
    assert rep and not G.loads_later(G.section_of(rep[0]["gate"]), 2), rep
    for layout, prefix in (("v2", "fe0271e472a201"), ("legacy", "fe0275e472a201"),
                           (G.LAYOUT_FROZEN, "fe0275e472a201")):
        o, _a2, r2 = G.apply([dict(hook), blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP, layout=layout)
        gate = next(e for e in o if int(e["addr"], 16) == r2[0]["gate"])
        assert gate["new"].startswith(prefix), (layout, gate["new"][:14])
    # 4g. both-orders rule: a Sec 2 site may use gates only in Sec 1/2, never Sec 7 (loaded after Sec 6 in 1..9)
    for site_sec in (2, 3, 4, 5, 6):
        assert G.loads_later(7, site_sec) and not G.loads_later(1, site_sec), site_sec
    assert not G.loads_later(7, 7) and not G.loads_later(1, 7) and G.loads_later(2, 7) and G.loads_later(6, 7)
    assert not G.loads_later(7, 8) and not G.loads_later(6, 8) and G.loads_later(9, 8) and G.loads_later(1, 0)
    assert G.loads_later(2, 7, frozen=True) and not G.loads_later(7, 2, frozen=True), "frozen = EP7 order"
    # 4h. Sec 2 site, only the Sec 7 tail has space: refused in legacy and v2 (the old placement would use it)
    sec7_only = [{"kind": "0x100", "addr": f"{lo:#010x}", "expect": "ff" * (hi - lo), "new": "00" * (hi - lo), "why": "fill"}
                 for sec, lo, hi, *_m in G.POOLS_V2 if sec != 7]
    for layout in ("legacy", "v2"):
        try:
            G.apply([dict(hook)] + sec7_only + [blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP, layout=layout)
        except RuntimeError as exc:
            assert "no free gate space" in str(exc), exc
        else:
            raise AssertionError(f"{layout}: a Sec 2 site must not get a Sec 7 gate")
    out7, _a, rep7 = G.apply([dict(hook)] + sec7_only + [blob], B.assemble_asm, have_ext=True, objdump=B.OBJDUMP,
                             layout=G.LAYOUT_FROZEN)
    assert G.section_of(rep7[0]["gate"]) == 7, rep7          # frozen layout: old placement, reproducibility only
    # 4i. an ungated/gated direct jump from a Sec 2 site into Sec 7 code is an audit failure (new rule), fine frozen
    sec7blob = {"kind": "0x100", "addr": "0x61378c68", "expect": "ff", "new": "f0fc", "why": "test target (rets)"}
    jmp7, _ = B.assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp t\n", site, {"t": 0x61378C68}, audit=False)
    hook7 = dict(hook, new=(jmp7 + b"\xcb\xcb").hex())
    try:
        G.audit([hook7, sec7blob])
    except RuntimeError as exc:
        assert "SECTION-ORDER AUDIT FAIL" in str(exc)
    else:
        raise AssertionError("Sec 2 -> Sec 7 jump must fail the audit")
    G.audit([hook7, sec7blob], frozen=True)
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
    # 4j. the frozen (unsound) layout can never reach a release, its variants, or the CLI; a non-fitting release fails
    import subprocess
    cfg_ = B.load_cfg()
    _, _, bk_ = B.check_stock_and_decode(cfg_)
    for fn, args in ((B.build_release, (cfg_, bk_, "v9.9.9-t", "art_filter", "0.5", Path("/nonexistent"), False, True)),
                     (B.build_release_variants, (cfg_, bk_, "v9.9.9-t", "art_filter", "0.5", "full-ux", [], {"edits": []}))):
        try:
            fn(*args, layout=B.FROZEN_LAYOUT)
        except RuntimeError as exc:
            assert "reproducibility only" in str(exc), exc
        else:
            raise AssertionError(f"{fn.__name__} accepted the frozen layout")
    assert B.FROZEN_LAYOUT not in B.LAYOUTS
    r = subprocess.run([sys.executable, str(Path(B.__file__)), "--release", "v9.9.9-t", "--film-entry", "full-ux",
                        "--layout", B.FROZEN_LAYOUT], capture_output=True, text=True)
    assert r.returncode != 0 and "invalid choice" in r.stderr, r.stderr[-200:]
    r = subprocess.run([sys.executable, str(Path(B.__file__)), "--release", "v9.9.9-t", "--film-entry", "full-ux",
                        "--sharp-off", "--ir-swap", "--layout", "legacy", "--dist", "/nonexistent/x"], capture_output=True, text=True)
    assert r.returncode != 0 and "DOES NOT FIT in layout legacy" in r.stderr + r.stdout, (r.stdout + r.stderr)[-300:]
    assert not (B.ROOT / "port/releases/v9.9.9-t").exists()
    print("[PASS] negative: pool exhaustion, template mismatch, stale relocation-window edit; v2 gate rank OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
