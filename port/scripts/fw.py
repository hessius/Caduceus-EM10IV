#!/usr/bin/env python3
"""fw.py - one-shot E140 v1.1 firmware inspection helpers (use instead of ad-hoc inline scripts).

All addresses are runtime addresses in the main 0x100 component (base 0x60020020).
The decoded 0x100 blob is cached in tmp/fwcache/ (gitignored) after a verified stock decode.

  fw.py dis   ADDR [END|+LEN] [--no-atlas]           disassemble (am33-2), default +0x40, atlas-annotated
  fw.py func  ADDR [--max-bytes 0x800] [--no-atlas]  disassemble whole function + callees/refs/strings
  fw.py read  ADDR LEN [--as hex|u16|s16|u32|ascii|utf16]
  fw.py find  (HEXBYTES | --ascii STR | --utf16 STR | --u32 VAL) [--max N]
  fw.py xref  ADDR [--max N]                         abs32 literals + rel call/jmp/calls (leads only!)
  fw.py sym   [QUERY] [--subsystem S] [--verified-only] [--limit N]
  fw.py sym   --add ADDR NAME --kind K --status S [...]
  fw.py sid   SID [SID ...]                          sid -> prop key/idx + validator record/values
  fw.py space                                        proven section tails, Sec 6 ext layout, free windows
  fw.py batch SPEC [SPEC ...]                        run multiple subcommands in one process startup
  fw.py info                                         base/size/sha of the cached 0x100 blob
  fw.py --ep7 dis|func|read|find|xref|sym|info ...   upstream E-P7 (E142) image: reference only

xref/find hits and [ep7-lead] symbols are LEADS, not proof (AGENTS.md rules 6, 7, 9): confirm with `dis`.
"""
from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import re
import shlex
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
sys.path.insert(0, str(SCRIPT_DIR))
import build_e140_atlas as atlas_mod  # noqa: E402
import build_em10iv as b  # noqa: E402

EP7_IMAGE_REL = "refs/om-emu/unpacked/E142/OLY_E_142_1100_0000_0000.BIN.blk00000000.OE.0100.bin"
EP7_ATLAS_REL = "refs/caduceus-ep7/docs/atlas.json"
E140_ATLAS_REL = "port/config/e140_atlas.json"

SID_PROP_TABLE = 0x604D8814
VALIDATOR_TABLE = 0x604CEED4
VALIDATOR_RECORDS = 1214
VALIDATOR_STRIDE = 20

LINE_RE = re.compile(r"^\s*([0-9a-f]+):\t(.*)$")
INSN_LINE_RE = re.compile(r"^\s*([0-9a-f]+):\t((?:[0-9a-f]{2} )+)\s*(?:\t(\S+)\s*(.*))?$")
HEX_RE = re.compile(r"0x([0-9a-f]{6,8})\b")
DEC_RE = re.compile(r"(?<![\w(])(-?\d{9,10})(?=[,\s)]|$)")
BRANCH_RE = re.compile(r"^(b(?!set|clr|tst|sch)\w*|call|calls|jmp|jsr)$")
STOP_INSNS = {"ret", "retf", "rets", "rti", "rtm"}

# Extended Section 6 (0x6121c000..0x6122c000) documented sub-ranges from FACTS.md / space_audit.md
SEC6_EXT_SLOTS = [
    (0x6121C000, 0x6121C040, "sec6_ext sentinel ('E14S') + header"),
    (0x6121C040, 0x6121D000, "feature_art_atlas code/data"),
    (0x6121D000, 0x6121ED00, "feature_art_ux code"),
    (0x6121ED00, 0x6121F000, "feature_button_picture_mode dispatch and ART snapshots"),
    (0x6121F000, 0x61227000, "feature_art_ux menu/popup tables"),
    (0x61227000, 0x61227610, "feature_gamma split-tone RAM headroom"),
    (0x61227610, 0x61227800, "feature_art_ux menu-data spill, nf_look builds only (#146, 492 B; boot-diag log only reads 0x61227620/24)"),
    (0x61227800, 0x61227BC0, "cc_trim RAM (#117)"),
    (0x61227BC0, 0x61227C00, "cc_rec scratch RAM (#115/#117)"),
    (0x61227C00, 0x61228000, "feature_aspect_pano XPan/21:9 label row tables + bodies (docs/xpan_labels.md)"),
    (0x61228000, 0x61229000, "feature_gamma code (legacy layout: feature_crash_log cl_nmi 0x61228800 / cl_first 0x61228c00 sit here, see crash_log.md)"),
    (0x61229000, 0x61229600, "feature_min_ss data (#101, used to 0x612295c4)"),
    (0x61229600, 0x61229E00, "feature_aspect_pano SCP aspect tile + LV info icon data (1,916 B, to 0x61229d7c)"),
    (0x61229E00, 0x6122A000, "free (min_ss reservation remainder; 512 B)"),
    (0x6122A000, 0x6122A100, "feature_halation_cpu entry"),
    (0x6122A100, 0x6122AD80, "relocated #119 popup descriptor table"),
    (0x6122AD80, 0x6122AE00, "feature_ir_swap (#39)"),
    (0x6122AE00, 0x6122AF00, "feature_sharp_off sh_get (#38/#119)"),
    (0x6122AF00, 0x6122B000, "feature_nf_look nf_get (#146)"),
    (0x6122B000, 0x6122B100, "Sec 6 section-gate pool"),
    (0x6122B100, 0x6122B400, "feature_button_picture_mode editor hooks (otherwise section-gate pool)"),
    (0x6122B400, 0x6122B600, "feature_video_rot code (#125)"),
    (0x6122B600, 0x6122BC00, "feature_aspect_pano stubs, option lists, label stub/headers/rows (#38, to 0x6122bbfd)"),
    (0x6122BC00, 0x6122BC40, "feature_movie_log ml_e (#124)"),
    (0x6122BC40, 0x6122BCB0, "feature_rs_probe rs_e (#123 diagnostic)"),
    (0x6122BCB0, 0x6122BFD8, "feature_aspect_pano XPan/21:9 label rows part 3 (807 B, to 0x6122bfd7); space_probe code also starts at 0x6122bc40 (conflict)"),
]


def num(s: str) -> int:
    return int(s, 0)


def off(addr: int, base: int, size: int) -> int:
    o = addr - base
    if not 0 <= o < size:
        sys.exit(f"address {addr:#x} outside 0x100 [{base:#x}..{base + size:#x})")
    return o


class Context:
    """Lazy cache for 0x100 blob, atlas symbols, and validator index (shared across batch commands)."""

    def __init__(self, *, ep7: bool = False, root: Path = ROOT, atlas_override: Path | None = None):
        self.ep7 = ep7
        self.root = root
        self.atlas_override = atlas_override
        self._main: tuple[bytes, int] | None = None
        self._atlas_loaded = False
        self._atlas_symbols: list[dict[str, Any]] = []
        self._atlas_by_addr: dict[int, dict[str, Any]] = {}
        self._atlas_addrs: list[int] = []
        self._validators: dict[int, list[dict[str, Any]]] | None = None

    def main(self) -> tuple[bytes, int]:
        if self._main is None:
            if self.ep7:
                p = atlas_mod.resolve_input(EP7_IMAGE_REL, self.root)
                if not p.exists():
                    sys.exit(f"Missing E-P7 image: {p}")
                self._main = (p.read_bytes(), 0x60020020)
            else:
                data, base, _ = atlas_mod.load_e140_main(self.root)
                self._main = (data, base)
        return self._main

    def atlas_path(self) -> Path:
        if self.atlas_override is not None:
            return self.atlas_override
        rel = EP7_ATLAS_REL if self.ep7 else E140_ATLAS_REL
        return atlas_mod.resolve_input(rel, self.root)

    def load_atlas(self) -> tuple[list[dict[str, Any]], dict[int, dict[str, Any]], list[int]]:
        if not self._atlas_loaded:
            self._atlas_loaded = True
            p = self.atlas_path()
            if p.exists():
                raw = json.loads(p.read_text())
                syms = raw.get("symbols", [])
                by_addr: dict[int, dict[str, Any]] = {}
                for s in syms:
                    try:
                        a = int(s["addr"], 16)
                    except (KeyError, ValueError):
                        continue
                    # Normalize verified flag for E-P7 atlas (where all entries are E-P7 native)
                    if self.ep7 and "verified" not in s:
                        s = dict(s)
                        s["verified"] = True
                        s.setdefault("status", f"ep7:{s.get('confidence', '?')}")
                    by_addr[a] = s
                addrs = sorted(by_addr)
                self._atlas_by_addr = by_addr
                self._atlas_addrs = addrs
                self._atlas_symbols = [by_addr[a] for a in addrs]
        return self._atlas_symbols, self._atlas_by_addr, self._atlas_addrs

    def invalidate_atlas(self) -> None:
        self._atlas_loaded = False
        self._atlas_symbols = []
        self._atlas_by_addr = {}
        self._atlas_addrs = []

    def validators(self) -> dict[int, list[dict[str, Any]]]:
        if self._validators is None:
            data, base = self.main()
            idx: dict[int, list[dict[str, Any]]] = {}
            for i in range(VALIDATOR_RECORDS):
                o = VALIDATOR_TABLE - base + i * VALIDATOR_STRIDE
                key, ptr, zero, count, typ, flags = struct.unpack_from("<IIIHHI", data, o)
                sid = key & 0xFFFF
                idx.setdefault(sid, []).append({
                    "record": i,
                    "sid": sid,
                    "key": key,
                    "ptr": ptr,
                    "zero": zero,
                    "count": count,
                    "type": typ,
                    "flags": flags,
                })
            self._validators = idx
        return self._validators


def load_main() -> tuple[bytes, int]:
    """Backwards-compatible entry point."""
    data, base, _ = atlas_mod.load_e140_main(ROOT)
    return data, base


def fmt_sym_label(sym: dict[str, Any]) -> str:
    if sym.get("verified") is True:
        return f"{sym['name']}:"
    return f"~{sym['name']} [ep7-lead]:"


def fmt_sym_inline(sym: dict[str, Any]) -> str:
    if sym.get("verified") is True:
        return sym["name"]
    return f"~{sym['name']} [ep7-lead]"


def fmt_sym_tag(sym: dict[str, Any]) -> str:
    if sym.get("verified") is True:
        return f"{sym['name']} [{sym.get('status', 'verified')}]"
    return f"~{sym['name']} [ep7-lead {sym.get('confidence', '?')} {sym.get('method', '?')}]"


def annotate_line(line: str, addr: int | None, by_addr: dict[int, dict[str, Any]]) -> list[str]:
    out: list[str] = []
    if addr is not None and addr in by_addr:
        out.append(fmt_sym_label(by_addr[addr]))
    hits: list[str] = []
    parts = line.split("\t", 2)
    body = parts[2] if len(parts) >= 3 else line
    for h in HEX_RE.findall(body):
        a = int(h, 16)
        if a in by_addr and (addr is None or a != addr):
            hits.append(fmt_sym_inline(by_addr[a]))
    for dnum in DEC_RE.findall(body):
        a = int(dnum) & 0xFFFFFFFF
        if a in by_addr and (addr is None or a != addr):
            hits.append(f"{fmt_sym_inline(by_addr[a])} (0x{a:08x})")
    suffix = "    ; " + ", ".join(dict.fromkeys(hits)) if hits else ""
    out.append(line.rstrip() + suffix)
    return out


def objdump_slice(data: bytes, base: int, start: int, end: int, *, insn_width: int | None = None) -> str:
    lo = off(start, base, len(data))
    hi = min(off(max(start, end - 1), base, len(data)) + 9, len(data))
    cmd = [str(b.OBJDUMP), "-b", "binary", "-m", "am33-2", "-D", "-z", f"--adjust-vma={start:#x}"]
    if insn_width is not None:
        cmd.append(f"--insn-width={insn_width}")
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "w.bin"
        p.write_bytes(data[lo:hi])
        cmd.append(str(p))
        return subprocess.run(cmd, capture_output=True, text=True, check=True).stdout


def read_cstring(data: bytes, base: int, addr: int, min_len: int = 4, max_len: int = 96) -> str | None:
    if not (base <= addr < base + len(data)):
        return None
    o = addr - base
    if o > 0 and 0x20 <= data[o - 1] < 0x7F:
        return None
    e = data.find(b"\0", o, min(len(data), o + 256))
    if e < 0 or e - o < min_len:
        return None
    raw = data[o:e]
    if not all(0x20 <= c < 0x7F or c in (9, 10, 13) for c in raw):
        return None
    if sum(1 for c in raw if 0x21 <= c < 0x7F) < min_len:
        return None
    s = raw.decode("ascii", "replace").replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t")
    if len(s) > max_len:
        s = s[: max_len - 3] + "..."
    return s


def cmd_dis(a, ctx: Context) -> None:
    data, base = ctx.main()
    start = num(a.addr)
    end = start + 0x40
    if a.end:
        end = start + num(a.end[1:]) if a.end.startswith("+") else num(a.end)
    out = objdump_slice(data, base, start, end)
    by_addr: dict[int, dict[str, Any]] = {}
    if not a.no_atlas:
        _, by_addr, _ = ctx.load_atlas()
    for line in out.splitlines():
        m = LINE_RE.match(line)
        if not m:
            continue
        addr = int(m.group(1), 16)
        if addr < end and "out of bounds" not in line:
            if by_addr:
                for al in annotate_line(line, addr, by_addr):
                    print(al)
            else:
                print(line.rstrip())


def cmd_func(a, ctx: Context) -> None:
    data, base = ctx.main()
    start = num(a.addr)
    max_bytes = num(a.max_bytes) if isinstance(a.max_bytes, str) else int(a.max_bytes)
    limit_end = min(start + max_bytes, base + len(data))
    out = objdump_slice(data, base, start, limit_end, insn_width=8)

    insns: list[tuple[int, bytes, str, str, str]] = []
    for ln in out.splitlines():
        if "out of bounds" in ln:
            continue
        m = INSN_LINE_RE.match(ln)
        if not m:
            continue
        addr = int(m.group(1), 16)
        if addr >= limit_end:
            continue
        raw_b = bytes.fromhex(m.group(2).replace(" ", ""))
        mn = m.group(3)
        ops = (m.group(4) or "").strip()
        if mn is None and insns and insns[-1][0] + len(insns[-1][1]) == addr:
            p_a, p_b, p_mn, p_ops, p_ln = insns[-1]
            insns[-1] = (p_a, p_b + raw_b, p_mn, p_ops, p_ln)
        elif mn is not None:
            insns.append((addr, raw_b, mn, ops, ln.rstrip()))

    if not insns:
        sys.exit(f"func: no instructions decoded at {start:#x}")

    walked: list[tuple[int, bytes, str, str, str]] = []
    reach = start
    hit_stop = False
    for addr, raw_b, mn, ops, ln in insns:
        if mn in (".byte", "(bad)") or mn.startswith("."):
            break
        walked.append((addr, raw_b, mn, ops, ln))
        end = addr + len(raw_b)
        if BRANCH_RE.match(mn) and mn not in ("call", "calls"):
            mt = re.match(r"0x([0-9a-f]+)", ops)
            if mt:
                tgt = int(mt.group(1), 16)
                if start < tgt < limit_end and tgt > reach:
                    reach = tgt
                if mn in ("jmp", "bra") and end > reach:
                    if not (start <= tgt < limit_end) or tgt <= addr:
                        hit_stop = True
                        break
        if mn in STOP_INSNS and end > reach:
            hit_stop = True
            break

    func_end = walked[-1][0] + len(walked[-1][1]) if walked else start
    _, by_addr, _ = ctx.load_atlas()
    ann_map = {} if a.no_atlas else by_addr

    for addr, _raw_b, _mn, _ops, ln in walked:
        if ann_map:
            for al in annotate_line(ln, addr, ann_map):
                print(al)
        else:
            print(ln)

    # Collect Callees, Data/Atlas refs, and Strings across walked instructions
    callees: list[int] = []
    callee_set: set[int] = set()
    data_refs: list[int] = []
    data_ref_set: set[int] = set()
    strings: list[tuple[int, str]] = []
    str_set: set[int] = set()

    for addr, _raw_b, mn, ops, _ln in walked:
        if mn in ("call", "calls", "jmp"):
            mt = re.match(r"0x([0-9a-f]+)", ops)
            if mt:
                tgt = int(mt.group(1), 16)
                if not (start <= tgt < func_end):
                    if tgt not in callee_set:
                        callee_set.add(tgt)
                        callees.append(tgt)
            continue

        vals: list[int] = []
        for h in HEX_RE.findall(ops):
            vals.append(int(h, 16))
        for dnum in DEC_RE.findall(ops):
            vals.append(int(dnum) & 0xFFFFFFFF)

        for v in vals:
            if v == addr:
                continue
            if v in by_addr and v not in callee_set and v not in data_ref_set:
                data_ref_set.add(v)
                data_refs.append(v)
            if base <= v < base + len(data) and v not in str_set:
                s = read_cstring(data, base, v, min_len=4)
                if s is not None:
                    str_set.add(v)
                    strings.append((v, s))

    trunc = "" if hit_stop else f" [capped at --max-bytes={max_bytes:#x}]"
    print(f"--- func 0x{start:08x}..0x{func_end:08x} ({func_end - start} B, {len(walked)} insns){trunc} ---")
    if callees:
        c_parts = [
            f"0x{t:08x} ({fmt_sym_tag(by_addr[t])})" if t in by_addr else f"0x{t:08x}"
            for t in callees
        ]
        print("Callees: " + ", ".join(c_parts))
    else:
        print("Callees: (none)")

    if data_refs:
        d_parts = [f"0x{r:08x} ({fmt_sym_tag(by_addr[r])})" for r in data_refs]
        print("Data/Atlas refs: " + ", ".join(d_parts))
    else:
        print("Data/Atlas refs: (none)")

    if strings:
        s_parts = [f'0x{sa:08x} "{st}"' for sa, st in strings]
        print("Strings: " + ", ".join(s_parts))
    else:
        print("Strings: (none)")


def cmd_read(a, ctx: Context) -> None:
    data, base = ctx.main()
    start, n = num(a.addr), num(a.len)
    o = off(start, base, len(data))
    buf = data[o : o + n]
    if a.as_ == "ascii":
        print(buf.split(b"\0")[0].decode("ascii", "replace"))
    elif a.as_ == "utf16":
        print(buf.decode("utf-16le", "replace").split("\0")[0])
    elif a.as_ in ("u16", "s16", "u32"):
        fmt, w = {"u16": ("<H", 2), "s16": ("<h", 2), "u32": ("<I", 4)}[a.as_]
        for i in range(0, len(buf) - w + 1, w * 8):
            vals = [
                struct.unpack_from(fmt, buf, i + j)[0]
                for j in range(0, min(w * 8, len(buf) - i) - w + 1, w)
            ]
            print(f"{start + i:08x}: " + " ".join(f"{v:#x}" if a.as_ != "s16" else str(v) for v in vals))
    else:
        for i in range(0, len(buf), 16):
            print(f"{start + i:08x}: {buf[i:i + 16].hex(' ')}")


def scan(data: bytes, needle: bytes, limit: int) -> list[int]:
    hits, i = [], data.find(needle)
    while i != -1 and len(hits) < limit:
        hits.append(i)
        i = data.find(needle, i + 1)
    return hits


def cmd_find(a, ctx: Context) -> None:
    data, base = ctx.main()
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


def cmd_xref(a, ctx: Context) -> None:
    data, base = ctx.main()
    tgt = num(a.addr)
    out = []
    for h in scan(data, struct.pack("<I", tgt), a.max):
        out.append((base + h, "abs32 literal"))
    forms = [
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
                d = int.from_bytes(data[i + lp : i + lp + w], "little", signed=True)
                if base + i + d == tgt:
                    out.append((base + i, label))
            i = data.find(pre, i + 1)
    for addr, label in sorted(out):
        print(f"{addr:08x}  {label}")
    if len(out) >= a.max:
        print(f"# truncated at --max {a.max}; raise --max for more", file=sys.stderr)
    print(f"# {len(out)} lead(s) - byte-pattern heuristic, confirm each with `fw.py dis`", file=sys.stderr)


def is_hex_query(q: str) -> int | None:
    s = q.strip()
    if re.fullmatch(r"0[xX][0-9a-fA-F]{1,8}", s):
        return int(s, 16)
    if re.fullmatch(r"[0-9a-fA-F]{8}", s) and s[0].lower() in ("0", "4", "6", "9", "a"):
        return int(s, 16)
    return None


def print_sym_detail(sym: dict[str, Any], offset: int = 0, next_dist: int | None = None) -> None:
    ver = sym.get("verified") is True
    name_disp = sym["name"] if ver else f"~{sym['name']}"
    off_s = f" (+0x{offset:x})" if offset else ""
    print(f"{sym['addr']}{off_s}  {name_disp}  [{sym.get('kind', '?')}]  subsystem={sym.get('subsystem', '?')}")
    if ver:
        print(f"  verified=true  status={sym.get('status', '?')}")
    else:
        print(
            f"  verified=false  status={sym.get('status', 'ep7-lead')}  "
            f"conf={sym.get('confidence', '?')}  score={sym.get('score', '?')}  method={sym.get('method', '?')}"
        )
    if sym.get("ep7_addr"):
        print(f"  ep7_addr={sym['ep7_addr']}")
    if sym.get("sig"):
        print(f"  sig={sym['sig']}")
    if sym.get("notes"):
        print(f"  notes={sym['notes']}")
    if sym.get("source"):
        print(f"  source={sym['source']}")
    if next_dist is not None:
        print(f"  next_symbol=+0x{next_dist:x}")


def cmd_sym(a, ctx: Context) -> None:
    if a.add:
        if ctx.ep7:
            sys.exit("sym --add cannot modify the read-only upstream E-P7 atlas")
        atlas_path = Path(a.atlas) if a.atlas else (ctx.root / E140_ATLAS_REL)
        addr = num(a.add[0])
        name = a.add[1]
        sym = atlas_mod.add_or_promote_symbol(
            atlas_path,
            addr,
            name,
            kind=a.kind,
            status=a.status,
            subsystem=a.subsystem or "",
            sig=a.sig or "",
            notes=a.notes or "",
            source=a.source or "manual",
        )
        ctx.invalidate_atlas()
        print(f"added/promoted: {sym['addr']} {sym['name']} ({sym['kind']}, {sym['status']})")
        return

    if a.atlas:
        ctx = Context(ep7=ctx.ep7, root=ctx.root, atlas_override=Path(a.atlas))
    syms, by_addr, addrs = ctx.load_atlas()
    if not syms:
        sys.exit(f"No atlas found at {ctx.atlas_path()} (run `python3 port/scripts/build_e140_atlas.py --seed`)")

    filtered = syms
    if a.verified_only:
        filtered = [s for s in filtered if s.get("verified") is True]
    if a.subsystem:
        sub_l = a.subsystem.lower()
        filtered = [s for s in filtered if sub_l in (s.get("subsystem") or "").lower()]

    if a.query:
        q_addr = is_hex_query(a.query)
        if q_addr is not None:
            f_by_addr = {int(s["addr"], 16): s for s in filtered}
            f_addrs = sorted(f_by_addr)
            if q_addr in f_by_addr:
                pos = bisect.bisect_right(f_addrs, q_addr)
                nd = (f_addrs[pos] - q_addr) if pos < len(f_addrs) else None
                print_sym_detail(f_by_addr[q_addr], 0, nd)
                return
            pos = bisect.bisect_right(f_addrs, q_addr) - 1
            if pos >= 0:
                prev_a = f_addrs[pos]
                nd = (f_addrs[pos + 1] - q_addr) if pos + 1 < len(f_addrs) else None
                print_sym_detail(f_by_addr[prev_a], q_addr - prev_a, nd)
                return
            print(f"No symbol at or before 0x{q_addr:08x}")
            return

        ql = a.query.lower()
        hits = []
        for s in filtered:
            nm = (s.get("name") or "").lower()
            sub = (s.get("subsystem") or "").lower()
            notes = (s.get("notes") or "").lower()
            sig = (s.get("sig") or "").lower()
            src = (s.get("source") or "").lower()
            if ql in nm or ql in sub or ql in notes or ql in sig or ql in src:
                rank = (
                    0 if s.get("verified") is True else 1,
                    0 if nm == ql else (1 if ql in nm else 2),
                    int(s["addr"], 16),
                )
                hits.append((rank, s))
        hits.sort(key=lambda x: x[0])
        matched = [s for _, s in hits]
    else:
        matched = filtered

    shown = matched[: a.limit]
    for s in shown:
        ver = s.get("verified") is True
        nm = s["name"] if ver else f"~{s['name']}"
        tag = s.get("status", "?") if ver else f"ep7-lead {s.get('confidence', '?')} {s.get('score', '?')}"
        desc = s.get("sig") or s.get("notes") or ""
        if len(desc) > 72:
            desc = desc[:69] + "..."
        print(f"{s['addr']}  {nm:<28}  {s.get('kind', '?'):<5}  {s.get('subsystem', '?'):<9}  [{tag}]  {desc}".rstrip())
    if len(matched) > len(shown):
        print(f"# showing {len(shown)} of {len(matched)} match(es) (use --limit N)")
    else:
        print(f"# {len(matched)} symbol(s)")


def decode_validator_values(data: bytes, base: int, ptr: int, count: int, typ: int) -> Any:
    o = ptr - base
    if count == 0:
        return []
    if not (0 <= o < len(data)):
        return None
    if typ == 1 and o + count <= len(data):
        return list(struct.unpack_from(f"<{count}b", data, o))
    if typ == 2 and o + 2 * count <= len(data):
        return list(struct.unpack_from(f"<{count}h", data, o))
    return {"raw": data[o : o + min(count, 64)].hex()}


def cmd_sid(a, ctx: Context) -> None:
    if ctx.ep7:
        sys.exit("sid: E140-specific table addresses (0x604d8814 / 0x604ceed4); omit --ep7")
    data, base = ctx.main()
    vmap = ctx.validators()
    for raw_sid in a.sids:
        sid = num(raw_sid)
        prop_addr = SID_PROP_TABLE + 4 * sid
        prop_o = prop_addr - base
        if 0 <= prop_o <= len(data) - 4:
            val = struct.unpack_from("<I", data, prop_o)[0]
            pkey = val & 0xFFFF
            pidx = val >> 16
            print(f"sid {sid}: prop=0x{pkey:04x} idx={pidx} (raw=0x{val:08x} @ 0x{prop_addr:08x})")
        else:
            print(f"sid {sid}: prop=<out of range @ 0x{prop_addr:08x}>")
        recs = vmap.get(sid, [])
        if not recs:
            print("  validator: (none)")
            continue
        for r in recs:
            vals = decode_validator_values(data, base, r["ptr"], r["count"], r["type"])
            print(
                f"  validator rec={r['record']} type={r['type']} count={r['count']} "
                f"ptr=0x{r['ptr']:08x} flags=0x{r['flags']:04x}"
            )
            print(f"  values: {vals}")


def cmd_space(a, ctx: Context) -> None:
    cfg = json.loads((ctx.root / "port/config/e140.json").read_text())
    mods = json.loads((ctx.root / "port/config/modules.json").read_text()).get("modules", {})

    tails = cfg["proven_section_tails"]["sections"]
    total = cfg["proven_section_tails"]["total_bytes"]
    print("== Proven Section Tails (stock loaded; inter-section gaps FORBIDDEN) ==")
    print("Load order: 1,2,3,4,5,6,7,8,9   COPIED bitmask: 0xa272e474 (bit n-1 = section n)")
    print(f"{'Sec':>3}  {'Mask':<6}  {'Range':<23}  {'Bytes':>6}  Role")
    for s in tails:
        rng = f"{s['tail_start']}..{s['loaded_end']}"
        print(f"{s['section']:>3}  {s['bit_mask']:<6}  {rng:<23}  {s['bytes']:>6}  {s.get('role', '')}")
    print(f"Total proven tail capacity: {total:,} B ({total / 1024:.2f} KiB)")

    print("\n== Extended Section 6 (feature_sec6_ext: 0x6121c000..0x6122c000, 65,536 B) ==")
    cursor = 0x6121C000
    free_wins: list[tuple[int, int]] = []
    for lo, hi, desc in sorted(SEC6_EXT_SLOTS):
        if lo > cursor:
            free_wins.append((cursor, lo))
        print(f"  0x{lo:08x}..0x{hi:08x}  {hi - lo:>6} B  {desc}")
        cursor = max(cursor, hi)
    if cursor < 0x6122C000:
        free_wins.append((cursor, 0x6122C000))
    print("Free windows in Extended Sec 6:")
    free_total = 0
    for lo, hi in free_wins:
        free_total += hi - lo
        print(f"  0x{lo:08x}..0x{hi:08x}  {hi - lo:>6} B  FREE")
    print(f"  Total documented free windows in Sec 6 ext: {free_total:,} B")

    print("\n== Modules by Section (port/config/modules.json estimates) ==")
    by_sec: dict[int, list[str]] = {}
    for mname, mdesc in sorted(mods.items()):
        est = mdesc.get("estimated_bytes", 0)
        est_s = f"{est}B" if isinstance(est, int) else "/".join(f"{k}:{v}B" for k, v in est.items())
        for sec in mdesc.get("sections", []):
            by_sec.setdefault(sec, []).append(f"{mname}({est_s})")
    for sec in sorted(by_sec):
        print(f"  Sec {sec}: " + ", ".join(by_sec[sec]))


def build_subparser(ap: argparse.ArgumentParser) -> None:
    sp = ap.add_subparsers(dest="cmd", required=True)

    p = sp.add_parser("dis", help="disassemble (am33-2), default +0x40, atlas-annotated")
    p.add_argument("addr")
    p.add_argument("end", nargs="?")
    p.add_argument("--no-atlas", action="store_true", help="disable atlas inline annotation")

    p = sp.add_parser("func", help="disassemble a whole function + callees/refs/strings footer")
    p.add_argument("addr")
    p.add_argument("--max-bytes", default="0x800", help="maximum bytes to walk (default 0x800)")
    p.add_argument("--no-atlas", action="store_true", help="disable atlas inline annotation")

    p = sp.add_parser("read", help="read memory at ADDR")
    p.add_argument("addr")
    p.add_argument("len")
    p.add_argument("--as", dest="as_", default="hex", choices=["hex", "u16", "s16", "u32", "ascii", "utf16"])

    p = sp.add_parser("find", help="search 0x100 image for bytes/string/u32")
    p.add_argument("hex", nargs="?")
    p.add_argument("--ascii")
    p.add_argument("--utf16")
    p.add_argument("--u32")
    p.add_argument("--max", type=int, default=40)

    p = sp.add_parser("xref", help="find abs32 literals and rel call/jmp/calls targeting ADDR")
    p.add_argument("addr")
    p.add_argument("--max", type=int, default=60)

    p = sp.add_parser("sym", help="query or add/promote symbols in e140_atlas.json")
    p.add_argument("query", nargs="?", help="hex address or case-insensitive text query")
    p.add_argument("--subsystem", default="", help="filter by subsystem")
    p.add_argument("--verified-only", action="store_true", help="only return E140-verified symbols")
    p.add_argument("--limit", type=int, default=30, help="max results to print (default 30)")
    p.add_argument("--atlas", help="override atlas JSON path")
    p.add_argument("--add", nargs=2, metavar=("ADDR", "NAME"), help="add or promote a verified E140 symbol")
    p.add_argument("--kind", choices=atlas_mod.VALID_KINDS, default="func")
    p.add_argument("--status", choices=atlas_mod.VALID_VERIFIED_STATUSES, default="analysis/guess")
    p.add_argument("--sig", default="")
    p.add_argument("--notes", default="")
    p.add_argument("--source", default="manual")

    p = sp.add_parser("sid", help="lookup E140 setting ID -> prop key/idx + validator record/values")
    p.add_argument("sids", nargs="+", metavar="SID")

    sp.add_parser("space", help="print proven section tails, Sec 6 ext layout, and free windows")

    p = sp.add_parser("batch", help="run multiple subcommands in one process startup")
    p.add_argument("specs", nargs="+", metavar="SPEC")

    sp.add_parser("info", help="base/size/sha256 of the cached 0x100 blob")


def dispatch(a, ctx: Context) -> None:
    if a.cmd == "info":
        data, base = ctx.main()
        print(f"0x100 base={base:#x} size={len(data):,} sha256={hashlib.sha256(data).hexdigest()}")
        return
    if a.cmd == "batch":
        sub_ap = argparse.ArgumentParser(prog="fw.py")
        build_subparser(sub_ap)
        for spec in a.specs:
            print(f"=== {spec} ===")
            tokens = shlex.split(spec)
            if not tokens:
                continue
            if tokens[0] == "batch":
                sys.exit("batch: nested batch is not supported")
            sub_a = sub_ap.parse_args(tokens)
            dispatch(sub_a, ctx)
        return
    {
        "dis": cmd_dis,
        "func": cmd_func,
        "read": cmd_read,
        "find": cmd_find,
        "xref": cmd_xref,
        "sym": cmd_sym,
        "sid": cmd_sid,
        "space": cmd_space,
    }[a.cmd](a, ctx)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument(
        "--ep7",
        action="store_true",
        help="read the upstream E-P7 (E142 v1.1) 0x100 image from refs/om-emu instead (reference only: "
        "never copy its addresses, AGENTS.md rule 6)",
    )
    build_subparser(ap)
    a = ap.parse_args(argv)
    ctx = Context(ep7=a.ep7, root=ROOT)
    dispatch(a, ctx)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
