#!/usr/bin/env python3
"""Check that changes of stock code land on real instructions.

A change found by searching for bytes can hit the middle of another instruction (PR 173: Right on the AF target screen ran
into memory without code, camera-tested). For every in-place change of a recipe that decodes as code, this compares the
stock and the changed instructions with the disassembler and fails when
  * the change starts inside one instruction and ends in another (unless another change replaces the bytes before it), or
  * a changed call / jump / branch leads outside the loaded code.
Tables are skipped: a place counts as code only if disassembly from several starts before it meets there without unknown
opcodes, few bytes around it are 0, and a call or jump near it leads into loaded code. That is a heuristic, so a PASS is not
proof that a change is right.

Usage: python3 port/scripts/check_code_sites.py EDITS.json [...] [-v]      (needs the stock firmware and setup_toolchain.sh)
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as B  # noqa: E402

BACK, AHEAD, CHUNK = 96, 40, 192
FLOW = re.compile(r"^(?:call|calls|jmp|bra|b[a-z]{2}|l[a-z]{2})\b.*?(0x[0-9a-f]+)")
# Checked by hand: tables of feature_aspect_pano that look like code.
TABLES = {0x604EABB6, 0x60AF5A18}
STARTS = (0, 1, 2, 3, 5, 7)


def disassemble(pieces: list[tuple[int, bytes]]) -> list[dict[int, tuple[int, str]]]:
    """[(address, bytes)] -> per piece {address: (length, text)}."""
    blob = bytearray()
    for _addr, data in pieces:
        blob += data + b"\xcb" * (CHUNK - len(data))       # nop
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "c.bin"
        p.write_bytes(blob)
        txt = subprocess.run([str(B.OBJDUMP), "-b", "binary", "-m", "am33-2", "-D", "-z", "--insn-width=8", str(p)],
                             capture_output=True, text=True, check=True).stdout
    out: list[dict[int, tuple[int, str]]] = [{} for _ in pieces]
    for line in txt.splitlines():
        m = re.match(r"^\s*([0-9a-f]+):\t([0-9a-f ]+?)\s*\t(.*)$", line)
        if not m:
            continue
        at = int(m.group(1), 16)
        n, addr = at // CHUNK, pieces[at // CHUNK][0]
        rel = addr - n * CHUNK                              # branch targets are printed for the blob: move them
        text = " ".join(m.group(3).split())
        f = FLOW.match(text)
        if f:
            text = text.replace(f.group(1), hex((int(f.group(1), 16) + rel) & 0xFFFFFFFF), 1)
        out[n][at + rel] = (len(m.group(2).split()), text)
    return out


def inside(v: int, loaded) -> bool:
    return any(lo <= v < hi for lo, hi in loaded)


def check(path: Path, dec: bytes, base: int, loaded, verbose: bool) -> list[str]:
    edits = [e for e in json.loads(path.read_text())["edits"] if e.get("kind") == "0x100"]
    img = bytearray(dec)
    for e in edits:
        a = int(e["addr"], 16) - base
        img[a:a + len(e["new"]) // 2] = bytes.fromhex(e["new"])
    sites = []
    changed = {int(e["addr"], 16) + k for e in edits for k in range(len(e["new"]) // 2)}
    for e in edits:
        a, old = int(e["addr"], 16), bytes.fromhex(e["expect"])
        if len(old) > 64 or not old or set(old) == {0xFF} or a in TABLES:   # free space, or a table
            continue
        sites.append((a, len(old), e["why"]))
    pieces = []
    for a, n, _why in sites:
        for s in STARTS:
            lo = a - BACK + s
            pieces.append((lo, bytes(dec[lo - base:a + n + AHEAD - base])))
    stock = disassemble(pieces)
    code, new_pieces = [], []
    for i, (a, n, why) in enumerate(sites):
        runs = stock[i * len(STARTS):(i + 1) * len(STARTS)]
        near = [{x: v for x, v in r.items() if a - 24 <= x < a + n + 8} for r in runs]
        if any(r.keys() != near[0].keys() for r in near) or any(
                "unknown" in t or t.startswith((".", "udf")) for _l, t in near[0].values()):
            continue
        first = max(x for x in near[0] if x <= a)
        joined = first != a and all(x in changed for x in range(first, a))    # goes on where another change ends: one replaced block
        around = dec[a - 48 - base:a + n + 40 - base]
        flows = [f for f in (FLOW.match(t) for _l, t in runs[0].values()) if f]
        if around.count(0) * 4 > len(around) or not any(inside(int(f.group(1), 16), loaded) for f in flows):
            continue                                       # a table: many zeros, or no call / jump that leads anywhere
        start = a if joined else first
        code.append((a, n, why, near[0], first, start))
        new_pieces.append((start, bytes(img[start - base:a + n + AHEAD - base])))
    bad = []
    for (a, n, why, old, first, start), new in zip(code, disassemble(new_pieces) if new_pieces else []):
        length, text = old[first]
        msg = f"{path.parent.name}: {a:#x} ({why[:80]}): stock `{text}` at {first:#x}"
        if start != a and a + n > first + length:
            bad.append(f"{msg}: the change starts inside this instruction and ends in another")
        for x in sorted(k for k in new if start <= k < a + n):
            f = FLOW.match(new[x][1])
            if f and new[x] != old.get(x) and not inside(int(f.group(1), 16), loaded):
                bad.append(f"{msg}: `{new[x][1]}` at {x:#x} leads outside the loaded code")
        if verbose:
            print(f"  {a:#x} {text}  ->  {new.get(start, (0, '?'))[1]}")
    print(f"{path.parent.name}: {len(sites)} in-place changes, {len(code)} in code, {len(bad)} wrong")
    return bad


def main() -> int:
    args = [a for a in sys.argv[1:] if a != "-v"]
    cfg = B.load_cfg()
    _, _, by_kind = B.check_stock_and_decode(cfg)
    base = int(cfg["stock"]["main_base"], 16)
    loaded = [(0x60020020, 0x6023F800), (0x6028F800, 0x6055B800), (0x6057B200, 0x605B2000), (0x605BAA00, 0x60747800),
              (0x6075A800, 0x60B8F000), (0x60BA7000, 0x6122C000), (0x612C7000, 0x61379000), (0x613C1000, 0x6143A800)]
    bad = []
    for p in args:
        bad += check(Path(p), by_kind[0x100]["dec"], base, loaded, "-v" in sys.argv)
    for b in bad:
        print("FAIL", b)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
