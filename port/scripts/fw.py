#!/usr/bin/env python3
"""fw.py - one-shot E140 v1.1 firmware inspection helpers (use instead of ad-hoc inline scripts).

All addresses are runtime addresses in the main 0x100 component (base 0x60020020).
The decoded 0x100 blob is cached in tmp/fwcache/ (gitignored) after a verified stock decode.

  fw.py dis  ADDR [END|+LEN]        disassemble (am33-2), default +0x40
  fw.py read ADDR LEN [--as hex|u16|u32|s16|ascii|utf16]
  fw.py find (HEXBYTES | --ascii STR | --utf16 STR | --u32 VAL) [--max N]
  fw.py xref ADDR [--max N]         abs32 literals + rel call/jmp/calls targeting ADDR (leads only!)
  fw.py info                        base/size/sha of the cached 0x100 blob
  fw.py --ep7 dis|read|find|xref …  same, on the upstream E-P7 (E142) image: reference for porting only

xref/find hits are LEADS, not proof (AGENTS.md rule 6): confirm with `dis`.
"""
from __future__ import annotations

import argparse
import hashlib
import re
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as b  # noqa: E402

CACHE = b.ROOT / "tmp/fwcache/e140_0100.dec.bin"
EP7_IMAGE = b.ROOT / "refs/om-emu/unpacked/E142/OLY_E_142_1100_0000_0000.BIN.blk00000000.OE.0100.bin"


def load_main() -> tuple[bytes, int]:
    cfg = b.load_cfg()
    base = int(cfg["stock"]["main_base"], 16) if isinstance(cfg["stock"]["main_base"], str) else cfg["stock"]["main_base"]
    want = cfg["stock"]["main_sha256"]
    if CACHE.exists():
        data = CACHE.read_bytes()
        if hashlib.sha256(data).hexdigest() == want:
            return data, base
    _, _, by_kind = b.check_stock_and_decode(cfg)  # verifies stock size + SHA-256
    data = by_kind[0x100]["dec"]
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_bytes(data)
    return data, base


def num(s: str) -> int:
    return int(s, 0)


def off(addr: int, base: int, size: int) -> int:
    o = addr - base
    if not 0 <= o < size:
        sys.exit(f"address {addr:#x} outside 0x100 [{base:#x}..{base + size:#x})")
    return o


def cmd_dis(a, data, base):
    start = num(a.addr)
    end = start + 0x40
    if a.end:
        end = start + num(a.end[1:]) if a.end.startswith("+") else num(a.end)
    lo, hi = off(start, base, len(data)), min(off(end - 1, base, len(data)) + 9, len(data))
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "w.bin"
        p.write_bytes(data[lo:hi])
        out = subprocess.run(
            [str(b.OBJDUMP), "-b", "binary", "-m", "am33-2", "-D", "-z", f"--adjust-vma={start:#x}", str(p)],
            capture_output=True, text=True, check=True,
        ).stdout
    for line in out.splitlines():
        m = re.match(r"^\s*([0-9a-f]+):\t", line)
        if m and int(m.group(1), 16) < end and "out of bounds" not in line:
            print(line.rstrip())


def cmd_read(a, data, base):
    start, n = num(a.addr), num(a.len)
    o = off(start, base, len(data))
    buf = data[o:o + n]
    if a.as_ == "ascii":
        print(buf.split(b"\0")[0].decode("ascii", "replace"))
    elif a.as_ == "utf16":
        print(buf.decode("utf-16le", "replace").split("\0")[0])
    elif a.as_ in ("u16", "s16", "u32"):
        fmt, w = {"u16": ("<H", 2), "s16": ("<h", 2), "u32": ("<I", 4)}[a.as_]
        for i in range(0, len(buf) - w + 1, w * 8):
            vals = [struct.unpack_from(fmt, buf, i + j)[0] for j in range(0, min(w * 8, len(buf) - i) - w + 1, w)]
            print(f"{start + i:08x}: " + " ".join(f"{v:#x}" if a.as_ != "s16" else str(v) for v in vals))
    else:
        for i in range(0, len(buf), 16):
            print(f"{start + i:08x}: {buf[i:i + 16].hex(' ')}")


def scan(data: bytes, needle: bytes, limit: int):
    hits, i = [], data.find(needle)
    while i != -1 and len(hits) < limit:
        hits.append(i)
        i = data.find(needle, i + 1)
    return hits


def cmd_find(a, data, base):
    if a.ascii:
        needle = a.ascii.encode()
    elif a.utf16:
        needle = a.utf16.encode("utf-16le")
    elif a.u32:
        needle = struct.pack("<I", num(a.u32) & 0xFFFFFFFF)
    elif a.hex:
        needle = bytes.fromhex(a.hex.replace(" ", ""))
    else:
        sys.exit("find: give HEXBYTES, --ascii, --utf16 or --u32")
    hits = scan(data, needle, a.max)
    for h in hits:
        print(f"{base + h:08x}")
    print(f"# {len(hits)} hit(s){' (truncated)' if len(hits) == a.max else ''}", file=sys.stderr)


def cmd_xref(a, data, base):
    tgt = num(a.addr)
    out = []
    for h in scan(data, struct.pack("<I", tgt), a.max):
        out.append((base + h, "abs32 literal"))
    # Relative branches: pc-relative displacement measured from the opcode address.
    forms = [  # (prefix, disp size, label)
        (b"\xcd", 2, "call d16"), (b"\xdd", 4, "call d32"),
        (b"\xcc", 2, "jmp d16"), (b"\xdc", 4, "jmp d32"),
        (b"\xfa\xff", 2, "calls d16"), (b"\xfc\xff", 4, "calls d32"),
    ]
    n = len(data)
    for pre, w, label in forms:
        lp = len(pre)
        i = data.find(pre)
        while i != -1 and len(out) < a.max:
            if i + lp + w <= n:
                d = int.from_bytes(data[i + lp:i + lp + w], "little", signed=True)
                if base + i + d == tgt:
                    out.append((base + i, label))
            i = data.find(pre, i + 1)
    for addr, label in sorted(out):
        print(f"{addr:08x}  {label}")
    print(f"# {len(out)} lead(s) - byte-pattern heuristic, confirm each with `fw.py dis`", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ep7", action="store_true",
                    help="read the upstream E-P7 (E142 v1.1) 0x100 image from refs/om-emu instead (reference only: "
                         "never copy its addresses, AGENTS.md rule 6)")
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("dis"); p.add_argument("addr"); p.add_argument("end", nargs="?")
    p = sp.add_parser("read"); p.add_argument("addr"); p.add_argument("len")
    p.add_argument("--as", dest="as_", default="hex", choices=["hex", "u16", "s16", "u32", "ascii", "utf16"])
    p = sp.add_parser("find"); p.add_argument("hex", nargs="?")
    p.add_argument("--ascii"); p.add_argument("--utf16"); p.add_argument("--u32"); p.add_argument("--max", type=int, default=40)
    p = sp.add_parser("xref"); p.add_argument("addr"); p.add_argument("--max", type=int, default=60)
    sp.add_parser("info")
    a = ap.parse_args()
    if a.ep7:
        data, base = EP7_IMAGE.read_bytes(), 0x60020020
    else:
        data, base = load_main()
    if a.cmd == "info":
        print(f"0x100 base={base:#x} size={len(data):,} sha256={hashlib.sha256(data).hexdigest()}")
        return
    {"dis": cmd_dis, "read": cmd_read, "find": cmd_find, "xref": cmd_xref}[a.cmd](a, data, base)


if __name__ == "__main__":
    main()
