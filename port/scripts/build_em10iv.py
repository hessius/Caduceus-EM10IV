#!/usr/bin/env python3
"""Modular builder, static safety auditor, and deterministic OE .pkg.bin packager for E140 v1.1.

Usage:
  python3 port/scripts/build_em10iv.py --module safety_step3_text --emit-edits firmware/builds/step3_text/edits.json
  python3 port/scripts/build_em10iv.py --package-all
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import importlib.util
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from array import array
from pathlib import Path
import module_layout as ml
import section_gate

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "port/config/e140.json"
TC_BIN = Path.home() / "ep7fw-toolchains/mn10300/bin"
AS = TC_BIN / "mn10300-elf-as"
LD = TC_BIN / "mn10300-elf-ld"
OBJCOPY = TC_BIN / "mn10300-elf-objcopy"
OBJDUMP = TC_BIN / "mn10300-elf-objdump"
NM = TC_BIN / "mn10300-elf-nm"

# numpy is optional (#40): the double-click installer (`--from-edits`) must run on a stock Python without
# a venv, pip or internet. With numpy installed the vectorised paths are used; set CADUCEUS_NO_NUMPY=1 to
# force the pure-Python paths (tests compare both on the same input).
if os.environ.get("CADUCEUS_NO_NUMPY"):
    np = None
else:
    try:
        import numpy as np
    except ImportError:  # pragma: no cover - depends on the user's Python
        np = None

PERM = [1, 3, 0, 2, 6, 4, 7, 5, 11, 10, 9, 8, 13, 14, 12, 15]
INV = sorted(range(16), key=PERM.__getitem__)  # == numpy.argsort(PERM)
_XOR_FF = bytes(i ^ 0xFF for i in range(256))


def load_cfg() -> dict:
    return json.loads(CONFIG_PATH.read_text())


def _permute16(src: bytes, order: list[int]) -> bytes:
    """Return src with each 16-byte block reordered: out[blk*16 + i] = src[blk*16 + order[i]]."""
    if len(src) % 16:
        raise ValueError(f"OE payload length {len(src)} is not a multiple of 16")
    out = bytearray(len(src))
    for i, j in enumerate(order):
        out[i::16] = src[j::16]
    return bytes(out)


def oe_decode(enc: bytes) -> bytes:
    if np is not None:
        a = np.frombuffer(enc, dtype=np.uint8).reshape(-1, 16)
        return (a[:, PERM] ^ 0xFF).tobytes()
    return _permute16(enc, PERM).translate(_XOR_FF)


def oe_encode(dec: bytes) -> bytes:
    if np is not None:
        a = np.frombuffer(dec, dtype=np.uint8).reshape(-1, 16) ^ 0xFF
        return a[:, INV].tobytes()
    return _permute16(bytes(dec).translate(_XOR_FF), INV)


def wordsum(b: bytes) -> int:
    if np is not None:
        return int(np.frombuffer(b, dtype="<u4").sum(dtype=np.uint64)) & 0xFFFFFFFF
    if len(b) % 4:
        raise ValueError(f"wordsum length {len(b)} is not a multiple of 4")
    words = array("I")
    if words.itemsize != 4:  # pragma: no cover - exotic platforms
        words = array("L")
    words.frombytes(bytes(b))
    if sys.byteorder == "big":  # pragma: no cover
        words.byteswap()
    return sum(words) & 0xFFFFFFFF


def _count_diff_bytes(a: bytes, b: bytes) -> int:
    """Number of byte positions where a and b (same length) differ, without numpy."""
    n, chunk = 0, 1 << 20
    for off in range(0, len(a), chunk):
        x, y = a[off : off + chunk], b[off : off + chunk]
        if x == y:
            continue
        z = (int.from_bytes(x, "little") ^ int.from_bytes(y, "little")).to_bytes(len(x), "little")
        n += len(z) - z.count(0)
    return n


def _first_diff(a: bytes, b: bytes, lo: int, hi: int) -> int | None:
    """First offset in [lo, hi) where a and b differ, or None."""
    if a[lo:hi] == b[lo:hi]:
        return None
    while hi - lo > 64:  # bisect on equal halves, then scan
        mid = (lo + hi) // 2
        if a[lo:mid] != b[lo:mid]:
            hi = mid
        else:
            lo = mid
    return next(i for i in range(lo, hi) if a[i] != b[i])


def oe_parse(data: bytes):
    comps, pos = [], 0
    while pos < len(data):
        hdr = data[pos : pos + 32]
        if len(hdr) < 32 or hdr[:2] != b"OE":
            raise ValueError(f"bad OE header at {pos:#x}: {hdr[:4]!r}")
        addr, length = struct.unpack_from("<II", hdr, 8)
        build, kind = struct.unpack_from("<H2xH", hdr, 16)
        if length % 16 or pos + 64 + length > len(data):
            raise ValueError(f"bad OE component length {length:#x} at {pos:#x}")
        enc = data[pos + 32 : pos + 32 + length]
        trl = data[pos + 32 + length : pos + 64 + length]
        if trl[:28] != hdr[:28]:
            raise ValueError(f"OE header/trailer mismatch at {pos:#x}")
        dec = oe_decode(enc)
        ok = (wordsum(hdr) + wordsum(dec) + wordsum(trl)) & 0xFFFFFFFF == 0
        if not ok:
            raise ValueError(f"OE checksum failed at {pos:#x} kind={kind:#x}")
        comps.append(
            dict(offset=pos, addr=addr, length=length, build=build, kind=kind,
                 hdr=hdr, trl=trl, dec=dec)
        )
        pos += 64 + length
    if pos != len(data):
        raise ValueError(f"trailing bytes after OE parse: {pos} != {len(data)}")
    return comps


def oe_build_component(hdr: bytes, dec: bytes, trl: bytes) -> bytes:
    csum = (-(wordsum(hdr) + wordsum(dec) + wordsum(trl[:28]))) & 0xFFFFFFFF
    new_trl = trl[:28] + struct.pack("<I", csum)
    blob = hdr + oe_encode(dec) + new_trl
    if (wordsum(hdr) + wordsum(dec) + wordsum(new_trl)) & 0xFFFFFFFF != 0:
        raise AssertionError("OE checksum recompute failed")
    return blob


def _memo(fn):
    """Per-process cache for the toolchain steps below. Their result depends on the arguments alone, and a release repeats
    most of them for each of its 512 option combinations. Failures are not cached; callers get their own dict copies."""
    cache: dict = {}

    def key(v):
        if isinstance(v, dict):
            return ("d", tuple((k, key(x)) for k, x in v.items()))   # keeps the order: it is the command-line order
        if isinstance(v, (list, tuple)):
            return ("l", tuple(key(x) for x in v))
        return (type(v).__name__, bytes(v) if isinstance(v, bytearray) else v)

    @functools.wraps(fn)
    def wrapped(*args, **kw):
        k = (key(args), key(kw))
        if k not in cache:
            cache[k] = fn(*args, **kw)
        res = cache[k]
        return tuple(dict(x) if isinstance(x, dict) else x for x in res) if isinstance(res, tuple) else res
    if os.environ.get("CADUCEUS_NO_ASM_CACHE"):
        return fn
    return wrapped


@_memo
def audit_mn10300_code(blob: bytes, base_addr: int, label: str = "code"):
    """Disassemble assembled code and enforce AGENTS.md Rule 11 (no `clr aN`, no unknown udf)."""
    if not blob:
        return
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "code.bin"
        p.write_bytes(blob)
        res = subprocess.run(
            [str(OBJDUMP), "-b", "binary", "-m", "am33-2", "-D",
             f"--adjust-vma={base_addr:#x}", str(p)],
            capture_output=True, text=True, check=True,
        )
        for line in res.stdout.splitlines():
            m = re.match(r"^\s*([0-9a-f]+):\s+([0-9a-f ]+?)\t(.*)$", line)
            if not m:
                continue
            addr_s, hex_s, insn = m.groups()
            insn_clean = " ".join(insn.split())
            if re.search(r"\bclr\s+a[0-3]\b", insn_clean):
                raise RuntimeError(
                    f"OPCODE AUDIT FAIL ({label}) at 0x{addr_s}: forbidden `clr aN` ({insn_clean}) — use `mov 0,aN`!"
                )
            if re.search(r"\budf\d+\b", insn_clean) or ".word" in insn_clean or "unknown" in insn_clean.lower():
                raise RuntimeError(
                    f"OPCODE AUDIT FAIL ({label}) at 0x{addr_s}: unexpected/invalid instruction `{insn_clean}` ({hex_s.strip()})"
                )


@_memo
def assemble_asm(src_text: str, base_addr: int, syms: dict | None = None, *,
                 code_ranges: list[tuple[int, int]] | None = None, audit: bool = True):
    """Assemble .s source with mn10300-elf-as/ld/objcopy and return (blob, sym_map)."""
    with tempfile.TemporaryDirectory() as td:
        t = Path(td)
        (t / "mod.s").write_text(src_text)
        defs = []
        for k, v in (syms or {}).items():
            iv = int(v, 16) if isinstance(v, str) else int(v)
            defs.append(f"--defsym={k}={iv:#x}")
        # Feature flags must be visible to the assembler for `.if`; all other
        # symbols stay linker-only so existing encodings are unchanged.
        as_defs = [d for d in defs if d.startswith("--defsym=ENABLE_")]
        subprocess.run([str(AS), *as_defs, "-o", str(t / "mod.o"), str(t / "mod.s")], check=True)
        ld_cmd = [str(LD), "-Ttext", hex(base_addr), "-e", "_start", *defs]
        ld_cmd += ["-o", str(t / "mod.elf"), str(t / "mod.o")]
        subprocess.run(ld_cmd, check=True)
        subprocess.run([str(OBJCOPY), "-O", "binary", "-j", ".text", str(t / "mod.elf"), str(t / "mod.bin")], check=True)
        blob = (t / "mod.bin").read_bytes()
        nm_out = subprocess.run([str(NM), "-n", str(t / "mod.elf")], capture_output=True, text=True, check=True).stdout
        sym_map = {}
        for line in nm_out.splitlines():
            parts = line.split()
            if len(parts) == 3:
                sym_map[parts[2]] = int(parts[0], 16)
        if audit:
            if code_ranges is None:
                audit_mn10300_code(blob, base_addr, f"@0x{base_addr:08x}")
            else:
                for lo, hi in code_ranges:
                    audit_mn10300_code(blob[lo - base_addr : hi - base_addr], lo, f"@0x{lo:08x}..0x{hi:08x}")
        return blob, sym_map


# Loaded image RAM (sections 1..9 incl. tails and the Sec 1 / Sec 6 extensions), cached alias; +0x40000000 = uncached.
# Stock writable statics, heap and stacks all lie above it (space_sources.md: loaded image ends ~0x6191ffe0).
IMAGE_RAM = (0x60000000, 0x61920000)


def _in_image(v: int) -> bool:
    v &= 0xFFFFFFFF
    return any(IMAGE_RAM[0] + d <= v < IMAGE_RAM[1] + d for d in (0, 0x40000000))


@_memo
def audit_no_image_stores(blob: bytes, base_addr: int, label: str):
    """Refuse stores from module code into the loaded image (v0.5.2-test1 camera crash, docs/v0.5.2_buttons.md).

    om-emu lets code write anywhere; the camera crashed on a store into the Section 1 extension, and the OM-5 port on a
    store into Section 3. Linear scan: a store to an absolute image address, or through an address register last loaded
    with an image address (`mov imm32,aN`), fails the build. Branches do not reset the tracking (conservative)."""
    if not blob:
        return
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "code.bin"
        p.write_bytes(blob)
        res = subprocess.run([str(OBJDUMP), "-b", "binary", "-m", "am33-2", "-D", f"--adjust-vma={base_addr:#x}", str(p)],
                             capture_output=True, text=True, check=True)
    num = r"(-?0x[0-9a-f]+|-?\d+)"
    tainted: dict[str, int] = {}
    for line in res.stdout.splitlines():
        m = re.match(r"^\s*([0-9a-f]+):\s+([0-9a-f ]+?)\t(.*)$", line)
        if not m:
            continue
        addr_s, _, insn = m.groups()
        insn = " ".join(insn.split())
        op, _, args = insn.partition(" ")
        if op in ("mov", "movbu", "movhu"):
            st = re.fullmatch(r"[da][0-3],\(" + num + r"\)", args)          # store to absolute address
            if st and _in_image(int(st.group(1), 0)):
                raise RuntimeError(f"IMAGE STORE AUDIT FAIL ({label}) at 0x{addr_s}: `{insn}` writes into the loaded image")
            st = re.fullmatch(r"[da][0-3],\((?:" + num + r",)?(a[0-3])\)", args)   # store through aN
            if st and st.group(2) in tainted:
                raise RuntimeError(f"IMAGE STORE AUDIT FAIL ({label}) at 0x{addr_s}: `{insn}`: {st.group(2)} = "
                                   f"0x{tainted[st.group(2)]:08x} is inside the loaded image")
            ld = re.fullmatch(num + r",(a[0-3])", args)
            if ld:
                v = int(ld.group(1), 0) & 0xFFFFFFFF
                if _in_image(v):
                    tainted[ld.group(2)] = v
                else:
                    tainted.pop(ld.group(2), None)
                continue
        dst = re.search(r",(a[0-3])$", args) or (re.fullmatch(r"(a[0-3])", args) if op in ("inc", "inc4", "clr") else None)
        if dst and not re.search(r"\(", args.rsplit(",", 1)[-1]):
            tainted.pop(dst.group(1), None)       # any other write to aN ends the tracking
        if op.startswith("call") or op in ("ret", "retf", "rets", "jmp"):
            tainted.clear()


@_memo
def _audit_forbidden_ext_forms(blob: bytes, base_addr: int, label: str):
    """Reject 0xf9 / 0xfb extended forms not emulated/supported cleanly in stock E140."""
    if not blob:
        return
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "code.bin"
        p.write_bytes(blob)
        res = subprocess.run(
            [str(OBJDUMP), "-b", "binary", "-m", "am33-2", "-D",
             f"--adjust-vma={base_addr:#x}", str(p)],
            capture_output=True, text=True, check=True,
        )
        for line in res.stdout.splitlines():
            m = re.match(r"^\s*([0-9a-f]+):\s+([0-9a-f ]+?)\t(.*)$", line)
            if not m:
                continue
            addr_s, hex_s, insn = m.groups()
            first_byte = int(hex_s.strip().split()[0], 16)
            if first_byte in (0xF9, 0xFB):
                raise RuntimeError(
                    f"OPCODE AUDIT FAIL ({label}) at 0x{addr_s}: forbidden 0x{first_byte:02x}-prefixed form `{insn.strip()}`"
                )


@_memo
def assemble_multi_asm(src_text: str, regions: dict[str, tuple[int, int]], syms: dict | None = None, *,
                       code_ranges_by_sec: dict[str, list[tuple[int, int]]] | None = None,
                       audit: bool = True) -> tuple[dict[str, bytes], dict[str, int]]:
    """Assemble multi-section .s source with explicit section-tail starts and return ({sec: bytes}, sym_map)."""
    with tempfile.TemporaryDirectory() as td:
        t = Path(td)
        (t / "mod.s").write_text(src_text)
        defs = []
        for k, v in (syms or {}).items():
            iv = int(v, 16) if isinstance(v, str) else int(v)
            defs.append(f"--defsym={k}={iv:#x}")
        as_defs = [d for d in defs if d.startswith("--defsym=ENABLE_")]
        subprocess.run([str(AS), *as_defs, "-o", str(t / "mod.o"), str(t / "mod.s")], check=True)
        sec_flags = []
        for sec_name, (lo, _) in regions.items():
            if sec_name == ".text":
                sec_flags.extend(["-Ttext", hex(lo)])
            else:
                sec_flags.append(f"--section-start={sec_name}={lo:#x}")
        ld_cmd = [str(LD), "-e", "0", *sec_flags, *defs, "-o", str(t / "mod.elf"), str(t / "mod.o")]
        subprocess.run(ld_cmd, check=True)
        out: dict[str, bytes] = {}
        for sec_name, (lo, hi) in regions.items():
            bin_path = t / f"sec_{sec_name.lstrip('.')}.bin"
            subprocess.run([str(OBJCOPY), "-O", "binary", "-j", sec_name, str(t / "mod.elf"), str(bin_path)], check=True)
            blob = bin_path.read_bytes()
            if lo + len(blob) > hi:
                raise RuntimeError(f"Section {sec_name} overflow: 0x{lo:08x}..0x{lo+len(blob):08x} > 0x{hi:08x}")
            out[sec_name] = blob
        nm_out = subprocess.run([str(NM), "-n", str(t / "mod.elf")], capture_output=True, text=True, check=True).stdout
        sym_map = {}
        for line in nm_out.splitlines():
            parts = line.split()
            if len(parts) == 3:
                sym_map[parts[2]] = int(parts[0], 16)
        if audit:
            for sec_name, (lo, _) in regions.items():
                blob = out[sec_name]
                if code_ranges_by_sec is not None:
                    ranges = code_ranges_by_sec.get(sec_name, [])
                else:
                    ranges = [(lo, lo + len(blob))]
                for r_lo, r_hi in ranges:
                    if r_hi <= r_lo:
                        continue
                    sub = blob[r_lo - lo : r_hi - lo]
                    audit_mn10300_code(sub, r_lo, f"{sec_name}@0x{r_lo:08x}..0x{r_hi:08x}")
                    _audit_forbidden_ext_forms(sub, r_lo, f"{sec_name}@0x{r_lo:08x}..0x{r_hi:08x}")
        return out, sym_map


def check_stock_and_decode(cfg: dict):
    stock_path = ROOT / "firmware/stock" / cfg["stock"]["filename"]
    if not stock_path.exists():
        raise FileNotFoundError(f"Missing stock firmware: {stock_path}")
    stock_bytes = stock_path.read_bytes()
    if len(stock_bytes) != cfg["stock"]["size"]:
        raise RuntimeError(f"Stock size mismatch: {len(stock_bytes)} != {cfg['stock']['size']}")
    sha = hashlib.sha256(stock_bytes).hexdigest()
    if sha != cfg["stock"]["sha256"]:
        raise RuntimeError(f"Stock SHA-256 mismatch: {sha} != {cfg['stock']['sha256']}")
    comps = oe_parse(stock_bytes)
    rebuilt = b"".join(c["hdr"] + oe_encode(c["dec"]) + c["trl"] for c in comps)
    if rebuilt != stock_bytes:
        raise RuntimeError("Stock OE round-trip reconstruction mismatch")
    by_kind = {c["kind"]: c for c in comps}
    main = by_kind[0x100]
    if len(main["dec"]) != cfg["stock"]["main_size"]:
        raise RuntimeError(f"Decoded 0x100 size mismatch: {len(main['dec'])}")
    msha = hashlib.sha256(main["dec"]).hexdigest()
    if msha != cfg["stock"]["main_sha256"]:
        raise RuntimeError(f"Decoded 0x100 SHA-256 mismatch: {msha} != {cfg['stock']['main_sha256']}")
    return stock_bytes, comps, by_kind


def audit_edits_against_tails(cfg: dict, main_dec: bytes, edits: list[dict], allow_sites: set[tuple[int, int]], *,
                              sec6_ext_end: int | None = None, sec1_ext_end: int | None = None):
    """Enforce AGENTS.md Rule 3 (Section Tails Only) + exact expect check + no overlaps."""
    base = int(cfg["stock"]["main_base"], 16)
    tails = [
        (int(s["tail_start"], 16), {6: sec6_ext_end, 1: sec1_ext_end}.get(int(s["section"])) or int(s["loaded_end"], 16), s["section"])
        for s in cfg["proven_section_tails"]["sections"]
    ]
    spans = []
    report_rows = []
    for e in edits:
        if e.get("kind", "0x100") != "0x100":
            raise RuntimeError(f"Non-0x100 component edit disallowed without explicit safety signoff: {e}")
        addr = int(e["addr"], 16)
        exp = bytes.fromhex(e["expect"])
        new = bytes.fromhex(e["new"])
        if len(exp) != len(new) or not new:
            raise RuntimeError(f"Edit {e['addr']}: expect/new length mismatch")
        off = addr - base
        if not (0 <= off <= len(main_dec) - len(new)):
            raise RuntimeError(f"Edit {e['addr']}: outside decoded 0x100 range")
        if main_dec[off : off + len(exp)] != exp:
            raise RuntimeError(f"Edit {e['addr']}: stock bytes {main_dec[off:off+len(exp)].hex()} != expect {exp.hex()}")
        end = addr + len(new)
        for s_lo, s_hi, s_why in spans:
            if addr < s_hi and s_lo < end:
                raise RuntimeError(f"Overlapping edits: 0x{addr:08x}..0x{end:08x} and 0x{s_lo:08x}..0x{s_hi:08x} ({s_why})")
        spans.append((addr, end, e.get("why", "")))

        in_tail = None
        for t_lo, t_hi, sec_num in tails:
            if addr >= t_lo and end <= t_hi:
                in_tail = (sec_num, t_lo, t_hi)
                break
        if in_tail is not None:
            if set(exp) != {0xFF}:
                raise RuntimeError(f"Section tail edit at 0x{addr:08x} has non-0xFF stock bytes!")
            placement = f"section_{in_tail[0]}_tail"
        else:
            # Must be explicitly allowlisted stock hook/data edit
            matched = any(addr >= a_lo and end <= a_hi for a_lo, a_hi in allow_sites)
            if not matched:
                raise RuntimeError(
                    f"SECTION-TAIL POLICY VIOLATION: edit at 0x{addr:08x}..0x{end:08x} ({len(new)} B) "
                    f"is NOT inside any proven loaded section tail and NOT an allowlisted hook/data site!"
                )
            placement = "allowlisted_hook_or_data"
        changed = sum(x != y for x, y in zip(exp, new))
        report_rows.append(dict(addr=f"0x{addr:08x}", end=f"0x{end:08x}", size=len(new),
                                changed=changed, placement=placement, why=e.get("why", "")))
    return report_rows


def sec1_ext_end_for(cfg: dict, modules) -> int | None:
    """Raised Section 1 end for the audits, only when feature_sec1_ext is in the build / recipe."""
    key = "ext2_end" if "feature_sec1_ext2" in modules else "ext_end"
    return int(cfg["hooks"]["sec1_end_imm"][key], 16) if "feature_sec1_ext" in modules else None


def load_patch_module(name: str):
    p = ROOT / "port/patches" / name / "patch.py"
    if not p.exists():
        raise FileNotFoundError(f"Patch module not found: {p}")
    spec = importlib.util.spec_from_file_location(f"e140_patch_{name}", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# #51 layouts. "v2" (default) = allocator-placed relocation window + packed section gates (camera-tested boot in
# v0.5.0-test-v2; rc2 looped because of gate placement, port/docs/load_order_check.md). "legacy" = the pre-#51
# placement with the same safe gate placement, kept as an explicit choice (--layout legacy). A committed recipe
# with no "layout" key still means legacy.
LAYOUTS = ("legacy", "v2")
DEFAULT_LAYOUT = "v2"
# "legacy-frozen" = the pre-load-order-fix gate placement (Sec 7 tail gates for Sec 2 sites, old E-P7 order rule).
# Reproducibility ONLY: check_frozen_layout.py rebuilds committed recipes with it. Not an argparse choice, and
# build_release()/--release refuse it, so no new release can use the unsound placement.
FROZEN_LAYOUT = section_gate.LAYOUT_FROZEN
# v2: Sec 6 extension window for code relocated out of the early tails (#51), placed by the allocator in
# module build order. Taken from the top of the old art_ux menu-data budget (art_ux tables now end below it).
# Table-driven: (lo, hi, module that must be selected); the first selected window is used. Code placed in an
# extension of an early section (a future camera-proven "Sec 1 ext": one row before this one, plus its
# section_gate.SECTION_EXTS line) would need no gate for Sec 2 sites: the audits derive that from the address.
RELOC_WINDOWS = [
    (0x61225000, 0x61227000, "feature_sec6_ext"),
]
RELOC_WINDOW = RELOC_WINDOWS[0][:2]
# v0.5.2: second allocator window in the Section 1 extension (helpers["reloc1"], None without feature_sec1_ext).
# Code there needs no gate for a hook site in any of Sec 1..9 (copied first). `reloc` above keeps its Sec 6 window, so
# the placement of existing modules (and committed recipes) does not change.
RELOC1_WINDOW = section_gate.SEC1_EXT_CODE
RELOC1_WINDOW2 = section_gate.SEC1_EXT2_CODE     # feature_sec1_ext2: used once the first window is full


def make_reloc1(mod_names):
    if "feature_sec1_ext" not in mod_names:
        return None
    if "feature_sec1_ext2" not in mod_names:
        return ml.SectionTailAllocator(*RELOC1_WINDOW, align=4)
    return ml.SpillAllocator(*RELOC1_WINDOW, ml.SectionTailAllocator(*RELOC1_WINDOW2, align=4), align=4)


def build_modules(cfg: dict, main_dec: bytes, mod_names: list[str], *, version: str = "0.1",
                  film_entry: str | None = None, layout: str | None = None, release_tag: str | None = None):
    layout = layout or DEFAULT_LAYOUT
    if layout not in LAYOUTS + (FROZEN_LAYOUT,):
        raise RuntimeError(f"unknown layout {layout!r}; expected one of {LAYOUTS}")
    all_edits = []
    allow_sites = set()
    component_patches: dict[int, object] = {}
    descriptors = ml.load_modules_config()
    ml.validate_module_set([m for m in mod_names if m not in PROBE_MODULES], descriptors, film_entry=film_entry)
    validate_probe_modules(mod_names)
    ml.check_sec6_windows(mod_names)
    helpers = dict(
        assemble_asm=assemble_asm,
        assemble_multi_asm=assemble_multi_asm,
        audit_mn10300_code=audit_mn10300_code,
        audit_forbidden_ext_forms=_audit_forbidden_ext_forms,
        audit_no_image_stores=audit_no_image_stores,
        objdump=OBJDUMP,
        ROOT=ROOT,
        version=version,
        release_tag=release_tag,
        film_entry=film_entry,
        selected_modules=set(mod_names),
        load_module=load_patch_module,
        symbols={},
        layout=layout,
        # v2 + Sec 6 extension: allocator for code relocated out of the early tails (modules opt in).
        reloc=next((ml.SectionTailAllocator(lo, hi, align=4) for lo, hi, need in RELOC_WINDOWS
                    if need in mod_names), None) if layout == "v2" else None,
        reloc1=make_reloc1(mod_names) if layout == "v2" else None,
    )
    for m in mod_names:   # DIAGNOSTIC space probe: feature_sec6_ext loads the rest of the Sec 6 gap too
        if PROBE_MODULES.get(m, {}).get("sec6_load_end"):
            helpers["sec6_ext_load_end"] = PROBE_MODULES[m]["sec6_load_end"]
    built: dict[str, dict] = {}
    ram_claims: dict[str, list[tuple[int, int]]] = {}
    build_order = list(mod_names)
    if "feature_border" in build_order and "feature_halation_cpu" in build_order:
        if build_order.index("feature_border") > build_order.index("feature_halation_cpu"):
            build_order.remove("feature_border")
            build_order.insert(build_order.index("feature_halation_cpu"), "feature_border")
    if "feature_boot_refresh" in build_order:   # sd_loader links against bl_done
        build_order.remove("feature_boot_refresh")
        build_order.insert(build_order.index("feature_sd_loader") if "feature_sd_loader" in build_order else 0,
                           "feature_boot_refresh")
    if "feature_pro_capture" in build_order and "feature_border" in build_order:   # feature_border calls into it
        build_order.remove("feature_pro_capture")
        build_order.insert(build_order.index("feature_border"), "feature_pro_capture")
    if "feature_high_res" in build_order:   # feature_pro_capture calls into it; feature_art_ux copies its popup records; feature_grain calls hr_grain
        build_order.remove("feature_high_res")
        build_order.insert(min([build_order.index(m) for m in ("feature_art_ux", "feature_pro_capture", "feature_grain") if m in build_order],
                               default=len(build_order)), "feature_high_res")
    if "feature_look_curves" in build_order:   # gm_hook and sd_loader link against lc_find / lc_tables / lc_check
        build_order.remove("feature_look_curves")
        build_order.insert(min([build_order.index(m) for m in ("feature_sd_loader", "feature_gamma") if m in build_order],
                               default=len(build_order)), "feature_look_curves")
    if "feature_look_iso" in build_order and "feature_look_wb" in build_order:   # look WB's lw_set jumps to li_set
        build_order.remove("feature_look_iso")
        build_order.insert(build_order.index("feature_look_wb"), "feature_look_iso")
    if "feature_selftest" in build_order:   # sd_loader links against st_run: build the self-test first
        build_order.remove("feature_selftest")
        build_order.insert(build_order.index("feature_sd_loader") if "feature_sd_loader" in build_order else 0,
                           "feature_selftest")
    if "feature_trace" in build_order:      # sd_loader/selftest/btn_fn link against tr_raw/tr_ca/tr_flush_stub; finalize before selftest
        build_order.remove("feature_trace")
        first_dep = min(
            [build_order.index(m) for m in ("feature_selftest", "feature_sd_loader", "feature_btn_fn") if m in build_order],
            default=0,
        )
        build_order.insert(first_dep, "feature_trace")
    if "feature_usb_live" in build_order:   # sd_loader links against ul_probe_stub; finalize before selftest
        build_order.remove("feature_usb_live")
        first_dep = min(
            [build_order.index(m) for m in ("feature_trace", "feature_selftest", "feature_sd_loader") if m in build_order],
            default=0,
        )
        build_order.insert(first_dep, "feature_usb_live")
    if "feature_usb_charge_on" in build_order:  # links against uc_body / uc_dev_state from feature_usb_charge_log
        if "feature_usb_charge_log" not in build_order:
            build_order.insert(build_order.index("feature_usb_charge_on"), "feature_usb_charge_log")
            helpers["selected_modules"].add("feature_usb_charge_log")
        elif build_order.index("feature_usb_charge_log") > build_order.index("feature_usb_charge_on"):
            build_order.remove("feature_usb_charge_log")
            build_order.insert(build_order.index("feature_usb_charge_on"), "feature_usb_charge_log")
    if "feature_play" in build_order:   # last, so the other modules keep their places; before sd_loader only if it links here
        build_order.remove("feature_play")
        if {"feature_selftest", "feature_trace", "feature_usb_live"} & set(build_order) or "feature_sd_loader" not in build_order:
            build_order.append("feature_play")
        else:
            build_order.insert(build_order.index("feature_sd_loader"), "feature_play")
    if "feature_debug_log" in build_order:   # before every module that links to dl_*
        build_order.remove("feature_debug_log")
        build_order.insert(min([build_order.index(m) for m in ("feature_sd_loader", "feature_gamma", "feature_grain",
                                "feature_halation_cpu", "feature_play", "feature_usb_charge_log") if m in build_order],
                               default=len(build_order)), "feature_debug_log")
    if "feature_settings_probe" in build_order:   # needs dl_emit; last, so the other modules keep their places
        build_order.remove("feature_settings_probe")
        build_order.append("feature_settings_probe")
    for mname in build_order:
        mod = load_patch_module(mname)
        res = mod.build(cfg, main_dec, helpers)
        built[mname] = res
        ram_claims[mname] = list(getattr(mod, "FIXED_RAM_RANGES", ())) + list(res.get("fixed_ram", ()))
        helpers.setdefault("symbols", {}).update(res.get("symbols", {}))
        for lo, hi in res.get("allowlisted_sites", []):
            allow_sites.add((lo, hi))
        all_edits.extend(res["edits"])
        for ckind, patch_fn in res.get("component_patches", {}).items():
            if ckind != 0x102:
                raise RuntimeError(f"Unsupported non-0x100 component patch kind {ckind:#x} in {mname}")
            if ckind in component_patches:
                raise RuntimeError(f"Duplicate component patcher for {ckind:#x} in {mname}")
            component_patches[ckind] = patch_fn

    for mname, res in built.items():
        if "copies" in res:
            _carry_changes(mname, res, [e for m, r in built.items() if m != mname for e in r["edits"]])

    # Fail closed on duplicate hook ownership or fixed RAM collisions across modules.
    ml.check_hook_ownership({m: list(res.get("allowlisted_sites", [])) for m, res in built.items()})
    ml.check_fixed_ram(ram_claims)

    # Route every far hook through a section-load gate and fail closed on any hook that can
    # run before its target section is copied (#114; port/scripts/section_gate.py).
    all_edits, gate_allow, gate_report = section_gate.apply(
        all_edits, assemble_asm, have_ext="feature_sec6_ext" in mod_names, objdump=OBJDUMP, layout=layout,
        selected=set(mod_names) | (
            {"cc_entry"} if film_entry in ("both", "color-wheel") and "feature_caduceus" in mod_names else set()),
    )
    allow_sites.update(gate_allow)
    # #51: everything an UNGATED hook can reach must be copied no later than its site (transitive #114 check).
    reach = section_gate.reach_audit(all_edits, OBJDUMP, [g["gate"] for g in gate_report],
                                     frozen=layout == FROZEN_LAYOUT)
    if reach:
        raise RuntimeError("SECTION-ORDER REACH AUDIT FAIL: ungated hook code reaches a later-loaded section:\n  "
                           + "\n  ".join(reach))
    # post-layout passes, after the gates; feature_play relinks first so that the self-test checksums its final bytes
    for _name, res in sorted(built.items(), key=lambda kv: {"feature_play": 0, "feature_debug_log": 1}.get(kv[0], 2)):
        if "finalize" in res:
            all_edits = res["finalize"](all_edits, main_dec)
    if "feature_debug_log" in mod_names:   # its relink happens after the reach audit: audit the final bytes again
        reach = section_gate.reach_audit(all_edits, OBJDUMP, [g["gate"] for g in gate_report])
        if reach:
            raise RuntimeError("SECTION-ORDER REACH AUDIT FAIL (final edits):\n  " + "\n  ".join(reach))

    sec6_ext_end = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in mod_names else None
    sec6_ext_bytes = (sec6_ext_end - 0x6121C000) if sec6_ext_end else 0
    rows = audit_edits_against_tails(cfg, main_dec, all_edits, allow_sites | probe_allow_ranges(mod_names),
                                     sec6_ext_end=sec6_ext_end, sec1_ext_end=sec1_ext_end_for(cfg, mod_names))
    sec1_ext_end = sec1_ext_end_for(cfg, mod_names)
    ml.validate_section_capacity(cfg, rows, sec6_ext_bytes=sec6_ext_bytes,
                                 sec1_ext_bytes=(sec1_ext_end - section_gate.SEC1_EXT[0]) if sec1_ext_end else 0)
    if helpers["reloc"] is not None:
        _check_reloc(helpers["reloc"], all_edits)
    if helpers["reloc1"] is not None and "feature_sec1_probe" not in mod_names:   # the probe fills the whole range
        _check_reloc(helpers["reloc1"], all_edits)
        if getattr(helpers["reloc1"], "spill", None):
            _check_reloc(helpers["reloc1"].spill, all_edits)
    spec = {
        "camera": "E140",
        "modules": mod_names,
        "components": ["0x100"],
        "fw_version": version,
        "edits": all_edits,
        "allowlisted_sites": [[lo, hi] for lo, hi in sorted(allow_sites)],
    }
    if layout == "v2":
        spec["layout"] = layout
    for res in built.values():
        for mk, mv in (res.get("metadata") or {}).items():
            spec[mk] = mv
    return spec, rows, component_patches


def _carry_changes(mname: str, res: dict, others: list[dict]) -> None:
    """A module that points the firmware at its own copy of a stock table hides what other modules change in that table. `copies`
    {stock address, bytes, address of the copy}: their changes go into the copy too. `reads`: every stock range the module was made
    from; a change of another module there that no copy takes along refuses the build."""
    mine = [(int(e["addr"], 16), e) for e in res["edits"]]
    for o in others:
        lo, new = int(o["addr"], 16), bytes.fromhex(o["new"])
        hi, left = lo + len(new), set()
        for a, b in res["reads"]:
            left |= set(range(max(a, lo), min(b, hi)))
        for src, n, dst in res["copies"]:
            hit = range(max(src, lo), min(src + n, hi))
            if not hit:
                continue
            at, e = next((a, e) for a, e in mine if a <= dst and dst + n <= a + len(e["new"]) // 2)
            data = bytearray.fromhex(e["new"])
            for i in hit:
                data[dst - at + i - src] = new[i - lo]
            e["new"] = data.hex()
            e["why"] += f"; with {o['why'].split(':')[0]}'s change of {lo:#x}"
            left -= set(hit)
        if left:
            raise RuntimeError(f"{mname} is made from {min(left):#x}, which another module changes: {o['why'][:120]}")


def build_dev_modules(cfg: dict, main_dec: bytes, mod_names: list[str], **kw):
    """Emulator/audit builds ONLY (never a release): build_modules in the default layout (v2)."""
    return build_modules(cfg, main_dec, mod_names, **kw)


def _check_reloc(alloc, edits: list[dict]) -> None:
    """Every allocator placement must be backed by edits inside it, and no edit of another module may
    overlap the relocation window outside the placements (fail closed on a stale hardcoded address)."""
    lo, hi = alloc.start, alloc.end
    spans = [(p.addr, p.addr + p.size, p.name) for p in alloc.placements]
    for e in edits:
        a = int(e["addr"], 16)
        b = a + len(bytes.fromhex(e["new"]))
        if b <= lo or a >= hi:
            continue
        if not any(pa <= a and b <= pb for pa, pb, _ in spans):
            raise RuntimeError(f"edit {a:#x}..{b:#x} ({e.get('why', '')[:60]}) overlaps the #51 relocation "
                               f"window {lo:#x}..{hi:#x} outside any allocator placement")


def _audit_c102_diff(orig_102: bytes, patched_102: bytes, audit: dict) -> int:
    if len(patched_102) != len(orig_102):
        raise RuntimeError(f"0x102 size changed: {len(patched_102)} != {len(orig_102)}")
    if patched_102[:0x2FE0] != orig_102[:0x2FE0]:
        raise RuntimeError("0x102 safety violation: directory 0x0000..0x2fe0 modified!")
    slots = sorted((int(s["off"], 16), int(s["end"], 16)) for s in audit.get("slots", []))
    if np is not None:
        a_np = np.frombuffer(orig_102, dtype=np.uint8)
        b_np = np.frombuffer(patched_102, dtype=np.uint8)
        diff_mask = a_np != b_np
        changed = int(diff_mask.sum())
        allowed_mask = np.zeros(len(orig_102), dtype=bool)
        for lo, hi in slots:
            allowed_mask[lo:hi] = True
        outside = diff_mask & ~allowed_mask
        bad_off = int(np.flatnonzero(outside)[0]) if outside.any() else None
    else:
        changed = _count_diff_bytes(orig_102, patched_102)
        bad_off, pos = None, 0
        for lo, hi in slots + [(len(orig_102), len(orig_102))]:
            if lo > pos:
                bad_off = _first_diff(orig_102, patched_102, pos, lo)
                if bad_off is not None:
                    break
            pos = max(pos, hi)
    if bad_off is not None:
        raise RuntimeError(f"0x102 safety violation: modified byte at {bad_off:#x} outside allowlisted ART JPEG slots")
    if changed != audit.get("changed_bytes"):
        raise RuntimeError(f"0x102 audit diff count {audit.get('changed_bytes')} != actual {changed}")
    return changed


def emit_pkg(cfg: dict, comps: list[dict], by_kind: dict, edits: list[dict], out_pkg: Path,
             component_patches: dict[int, object] | None = None):
    base = int(cfg["stock"]["main_base"], 16)
    orig_main = by_kind[0x100]
    buf = bytearray(orig_main["dec"])
    total_changed = 0
    for e in edits:
        off = int(e["addr"], 16) - base
        exp = bytes.fromhex(e["expect"])
        new = bytes.fromhex(e["new"])
        assert buf[off : off + len(exp)] == exp
        buf[off : off + len(new)] = new
        total_changed += sum(x != y for x, y in zip(exp, new))

    pkg_blobs = [oe_build_component(orig_main["hdr"], bytes(buf), orig_main["trl"])]
    expected_kinds = [0x100]
    c102_audit = None

    c102_patcher = (component_patches or {}).get(0x102)
    if c102_patcher is not None:
        orig_102 = by_kind[0x102]
        c102_buf, c102_audit = c102_patcher(orig_102["dec"])
        _audit_c102_diff(orig_102["dec"], c102_buf, c102_audit)
        pkg_blobs.append(oe_build_component(orig_102["hdr"], c102_buf, orig_102["trl"]))
        expected_kinds.append(0x102)

    out_bytes = b"".join(pkg_blobs)
    parsed = oe_parse(out_bytes)
    if [p["kind"] for p in parsed] != expected_kinds:
        raise RuntimeError(f"Unexpected OE component kinds {[hex(p['kind']) for p in parsed]} != {[hex(k) for k in expected_kinds]}")
    diff_bytes = sum(a != b for a, b in zip(orig_main["dec"], parsed[0]["dec"]))
    if diff_bytes != total_changed:
        raise RuntimeError(f"Decoded 0x100 diff count {diff_bytes} != expected {total_changed}")
    if c102_audit is not None:
        _audit_c102_diff(by_kind[0x102]["dec"], parsed[1]["dec"], c102_audit)
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes), diff_bytes, c102_audit


def emit_stock_restore(by_kind: dict, out_pkg: Path):
    orig_main = by_kind[0x100]
    out_bytes = oe_build_component(orig_main["hdr"], orig_main["dec"], orig_main["trl"])
    parsed = oe_parse(out_bytes)
    assert len(parsed) == 1 and parsed[0]["dec"] == orig_main["dec"]
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes)


def emit_stock_restore_100_102(by_kind: dict, out_pkg: Path):
    orig_main = by_kind[0x100]
    orig_102 = by_kind[0x102]
    out_bytes = (
        oe_build_component(orig_main["hdr"], orig_main["dec"], orig_main["trl"])
        + oe_build_component(orig_102["hdr"], orig_102["dec"], orig_102["trl"])
    )
    parsed = oe_parse(out_bytes)
    assert [p["kind"] for p in parsed] == [0x100, 0x102]
    assert parsed[0]["dec"] == orig_main["dec"] and parsed[1]["dec"] == orig_102["dec"]
    out_pkg.parent.mkdir(parents=True, exist_ok=True)
    out_pkg.write_bytes(out_bytes)
    return hashlib.sha256(out_bytes).hexdigest(), len(out_bytes)


TARGETS = {
    "step3_text": ["safety_step3_text"],
    "step4_data": ["safety_step4_data"],
    "rec_limit": ["feature_rec_limit"],
    "filename_us": ["feature_filename_us"],
    "button_picture_mode": ["feature_sec1_ext", "feature_sec6_ext", "feature_sd_loader", "feature_btn_fn", "feature_button_picture_mode"],
    "del_yes": ["feature_del_yes"],
    "movie_s2": ["feature_sec1_ext", "feature_movie_s2"],
    "movie_s2_noaf": ["feature_movie_s2", "feature_movie_s2_noaf"],
    "movie_s2_af": ["feature_sec1_ext", "feature_movie_s2", "feature_movie_s2_af"],
    "movie_s2_tolerant": ["feature_sec1_ext", "feature_movie_s2", "feature_movie_s2_tolerant"],
    "movie_s2_focus": ["feature_sec1_ext", "feature_movie_s2", "feature_movie_s2_tolerant", "feature_movie_s2_focus"],
    "iso_floor": ["feature_iso_floor"],
    "ae_bkt": ["feature_sec1_ext", "feature_ae_bkt"],
    "sec1_ext2": ["feature_sec1_ext", "feature_sec1_ext2"],
    "tl_looks": ["feature_tl_looks"],
    "art_types": ["feature_art_types"],
    "focus_ring": ["feature_sec6_ext", "feature_focus_ring"],
    "lens_info": ["feature_sec6_ext", "feature_focus_ring", "feature_lens_info"],
    "ev_iso_step": ["feature_sec6_ext", "feature_min_ss", "feature_ev_iso_step"],
    "peaking_page": ["feature_peaking_page"],
    "btn_fn": ["feature_sec1_ext", "feature_sd_loader", "feature_btn_fn"],
    "myset_recall": ["feature_sec1_ext", "feature_sd_loader", "feature_btn_fn", "feature_myset_recall"],
    "myset_save": ["feature_sec1_ext", "feature_sd_loader", "feature_btn_fn", "feature_myset_recall", "feature_myset_save"],
    "myset_menu": ["feature_myset_menu", "feature_myset_keep_btn"],
    "selftest": ["feature_sec1_ext", "feature_sd_loader", "feature_selftest"],
    "trace": ["feature_sec1_ext", "feature_sd_loader", "feature_trace"],
    "play": ["feature_sec1_ext", "feature_sd_loader", "feature_play"],
    "debug_log": ["feature_sec1_ext", "feature_sec1_ext2", "feature_sd_loader", "feature_usb_charge_log",
                  "feature_debug_log"],
    "settings_probe": ["feature_sec1_ext", "feature_sec1_ext2", "feature_sd_loader", "feature_usb_charge_log",
                       "feature_debug_log", "feature_settings_probe"],
    "btn_fn_shutter": ["feature_sec1_ext", "feature_sd_loader", "feature_movie_s2", "feature_btn_fn"],
    "mix_scale": ["feature_sd_loader", "feature_sec6_ext", "feature_caduceus", "feature_mix_scale"],
    "mix_scale2": ["feature_sd_loader", "feature_sec6_ext", "feature_caduceus", "feature_mix_scale", "feature_mix_scale2"],
    "look_hms": ["feature_sec1_ext", "feature_sd_loader", "feature_sec6_ext", "feature_caduceus", "feature_look_hms"],
    "look_wb": ["feature_sec1_ext", "feature_sd_loader", "feature_sec6_ext", "feature_caduceus", "feature_look_wb"],
    "look_iso": ["feature_sec1_ext", "feature_sd_loader", "feature_sec6_ext", "feature_caduceus", "feature_look_iso"],
    "step5_noop": ["safety_step5_noop"],
    "sd_loader": ["feature_sd_loader"],
    "boot_look": ["feature_sec1_ext", "feature_sd_loader", "feature_boot_look"],
    "scp_toggle": ["feature_sec1_ext", "feature_sd_loader", "feature_btn_fn", "feature_scp_toggle"],
    "boot_refresh": ["feature_sec1_ext", "feature_sd_loader", "feature_boot_look", "feature_btn_fn",
                     "feature_boot_refresh"],
    "usb_charge_log": ["feature_sec1_ext", "feature_usb_charge_log"],
    "usb_live": ["feature_sec1_ext", "feature_sd_loader", "feature_usb_live"],
    "usb_charge_on": ["feature_sec1_ext", "feature_usb_charge_log", "feature_usb_charge_on"],
    "battery_pct": ["feature_sec1_ext", "feature_battery_pct"],
    "battery_pct_raw": ["feature_sec1_ext", "feature_battery_pct", "feature_battery_pct_raw"],
    "mvp_film_sims": ["safety_step3_text", "feature_sd_loader", "feature_film_sims"],
    "mvp_art_filter": ["safety_step3_text", "feature_sd_loader", "feature_art_filter", "feature_art_thumbnails"],
}

UX_TARGETS = {
    "color_creator": "mvp_film_sims",
    "art_filter": "mvp_art_filter",
    "sec1_ext_probe": "sec1_ext_probe",
}
# Test images that stay as small as their target: no release-default modules are added.
DIAGNOSTIC_UX = ("sec1_ext_probe",)

# #36 modular entry points: one shared core, selectable ART / Color Wheel.
FILM_ENTRY_TARGETS = {
    "art-mode": "caduceus_art",
    "color-wheel": "caduceus_cc",
    "both": "caduceus_both",
    "full-ux": "caduceus_both_full_ux",
    "full-art": "caduceus_art_ux",
}
TARGET_FILM_ENTRY = {v: k for k, v in FILM_ENTRY_TARGETS.items()}
TARGETS.update({
    "caduceus_art": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_base_curve", "feature_lcd_tint", "feature_grain",
    ],
    "caduceus_cc": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_base_curve", "feature_lcd_tint", "feature_grain",
        "feature_sec6_ext",  # #115: resolve_art_look (cc_trim.s) keeps grain off CC captures
    ],
    "caduceus_both": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_base_curve", "feature_lcd_tint", "feature_grain",
        "feature_sec6_ext",  # #115: resolve_art_look (cc_trim.s) keeps grain off CC captures
    ],
    "caduceus_both_base_curve": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus", "feature_base_curve",
    ],
    "caduceus_both_lcd_tint": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus", "feature_lcd_tint",
    ],
    "caduceus_both_ir_swap": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_base_curve", "feature_lcd_tint", "feature_grain", "feature_sec6_ext", "feature_ir_swap",
    ],
    "caduceus_both_experimental": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_base_curve", "feature_lcd_tint", "feature_grain", "feature_sec6_ext", "feature_ir_swap",
    ],
    "caduceus_both_grain_host": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus", "feature_grain_gain",
    ],
    "caduceus_both_grain_select": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus", "feature_grain_select",
        "feature_sec6_ext",  # #115
    ],
    "caduceus_both_grain": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus", "feature_grain",
        "feature_sec6_ext",  # #115
    ],
    "caduceus_both_halation": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_lcd_tint", "feature_grain", "feature_halation",
        "feature_sec6_ext",  # #115; base_curve dropped (as in halation_cpu): with it the gates fit neither layout
    ],
    "caduceus_both_halation_cpu": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_lcd_tint", "feature_grain", "feature_halation", "feature_halation_cpu",
        "feature_sec6_ext",  # base_curve dropped (superseded by gamma): Sec 2 tail holds the section gates
    ],
    "caduceus_both_split": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_lcd_tint", "feature_grain",
        "feature_sec6_ext", "feature_gamma",
    ],
    "sec6_ext_probe": [
        "safety_step3_text", "feature_sec6_ext",
    ],
    "caduceus_both_full_ux": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_gamma", "feature_lcd_tint",
        "feature_sec6_ext", "feature_art_atlas", "feature_art_ux",
        "feature_grain", "feature_halation", "feature_halation_cpu",
        "feature_min_ss",
    ],
    "caduceus_art_ux": [
        "safety_step3_text", "feature_sd_loader", "feature_caduceus",
        "feature_gamma", "feature_lcd_tint",
        "feature_sec6_ext", "feature_art_atlas", "feature_art_ux",
        "feature_grain", "feature_halation", "feature_halation_cpu",
        "feature_min_ss",
    ],
})
TARGET_FILM_ENTRY["caduceus_both_base_curve"] = "both"
TARGET_FILM_ENTRY["caduceus_both_lcd_tint"] = "both"
TARGET_FILM_ENTRY["caduceus_both_ir_swap"] = "both"
TARGET_FILM_ENTRY["caduceus_both_experimental"] = "both"
TARGET_FILM_ENTRY["caduceus_both_grain_host"] = "both"
TARGET_FILM_ENTRY["caduceus_both_grain_select"] = "both"
TARGET_FILM_ENTRY["caduceus_both_grain"] = "both"
TARGET_FILM_ENTRY["caduceus_both_halation"] = "both"
TARGET_FILM_ENTRY["caduceus_both_halation_cpu"] = "both"
TARGET_FILM_ENTRY["caduceus_both_split"] = "both"
TARGET_FILM_ENTRY["caduceus_both_full_ux"] = "both"
# #164 part 2: playback look name (opt-in) needs sd_loader + art_ux + sec6_ext: built on the full-ux stack (also makes
# --from-edits accept recipes that carry it).
TARGETS["caduceus_both_full_ux_play_name"] = TARGETS["caduceus_both_full_ux"] + ["feature_exif_name", "feature_play_name"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_play_name"] = "both"
TARGET_FILM_ENTRY["mix_scale"] = TARGET_FILM_ENTRY["mix_scale2"] = TARGET_FILM_ENTRY["look_hms"] = "both"
TARGET_FILM_ENTRY["look_wb"] = TARGET_FILM_ENTRY["look_iso"] = "both"
TARGETS["look_curves"] = ["feature_sec1_ext", "feature_sd_loader", "feature_sec6_ext", "feature_caduceus",
                          "feature_gamma", "feature_look_curves"]
TARGET_FILM_ENTRY["look_curves"] = "both"
TARGET_FILM_ENTRY["caduceus_art_ux"] = "art-mode"
RELEASE_FLAG_MODULES_ORDER = {  # = RELEASE_FLAG_MODULES (defined below), needed earlier for the _max target
    "sharp_off": "feature_sharp_off", "ir_swap": "feature_ir_swap", "movie_4k_150": "feature_movie_bitrate",
    "video_rot": "feature_video_rot", "xpan": "feature_aspect_pano", "movie_log": "feature_movie_log",
    "border": "feature_border", "rs_probe": "feature_rs_probe",
    # docs/movie_4k_stutter.md: fix 1 (frame-rate divider skip, v2 only) and fix 2 (grain/halation/glow still-only gates)
    "movie_rate": "feature_movie_rate", "movie_still_fx": "feature_movie_still_fx",
    "exif_name": "feature_exif_name", "rec_limit": "feature_rec_limit", "filename_us": "feature_filename_us",
    "focus_ring": "feature_focus_ring", "lens_info": "feature_lens_info", "ev_iso_step": "feature_ev_iso_step",
    "peaking_page": "feature_peaking_page", "nf_look": "feature_nf_look",
    "del_yes": "feature_del_yes", "movie_s2": "feature_movie_s2",
    "movie_s2_noaf": "feature_movie_s2_noaf",   # opt-in fallback of movie_s2 (no half-press AF)
    "sec1_ext": "feature_sec1_ext", "sec1_ext2": "feature_sec1_ext2", "btn_fn": "feature_btn_fn",
    "selftest": "feature_selftest",
    "iso_floor": "feature_iso_floor", "tl_looks": "feature_tl_looks",   # opt-in data edits (#42, #161)
    "art_types": "feature_art_types",   # opt-in: every ART type (look slot) in the quick menu lists
    "ae_bkt": "feature_ae_bkt",   # #43, opt-in AE bracketing in P/A/S/M
    "myset_recall": "feature_myset_recall",   # opt-in experiment (#46), not a variant key
    "myset_save": "feature_myset_save",   # opt-in, writes NVRAM (#46), needs myset_recall; not a variant key
    "myset_keep_btn": "feature_myset_keep_btn",   # follows --myset-recall / --myset-menu; not a variant key
    "myset_menu": "feature_myset_menu",   # opt-in, MySet presets in Shooting Menu 1 (#46), not a variant key
    "mix_scale": "feature_mix_scale",   # opt-in wide colour mix (#35), not a variant key
    "mix_scale2": "feature_mix_scale2",   # PROBE build only, needs mix_scale; not a variant key
    "look_hms": "feature_look_hms",   # per-look Highlights/Midtones/Shadows (docs/look_hms.md), not a variant key
    "look_wb": "feature_look_wb",   # #191: white balance per look (docs/v0.5.4_look_wb.md), opt-in, not a variant key
    "look_iso": "feature_look_iso",   # #194: ISO per look (docs/v0.5.4_look_iso.md), opt-in, not a variant key
    "look_curves": "feature_look_curves",   # #193: R/G/B curves per look (docs/v0.5.4_look_curves.md), opt-in, not a variant key
    "look_sharp": "feature_look_sharp",   # sharpness per look (docs/om3_films.md), needs sharp_off, opt-in, not a variant key
    "grid_cross": "feature_grid_cross",   # Cross and Ticks as Displayed Grid (docs/v0.5.4_lines.md), opt-in, not a variant key
    "level_line": "feature_level_line",   # a level line in place of the stock gauge (docs/v0.5.4_lines.md), opt-in, not a variant key
    "lv_bloom": "feature_lv_bloom",   # #166: Bloom preview in live view (docs/lv_bloom_jitter.md)
    "play_name": "feature_play_name",   # #164 part 2: playback look name (opt-in, docs/v0.5.2_exif_recipe.md section 8)
    "movie_s2_af": "feature_movie_s2_af",   # opt-in camera probe: Video half-press AF, not a variant key
    "movie_s2_tolerant": "feature_movie_s2_tolerant",   # opt-in camera test: reliable shutter start, not a variant key
    "movie_s2_focus": "feature_movie_s2_focus",   # opt-in camera test: half-press focus, needs movie_s2_tolerant
    "boot_look": "feature_boot_look",   # opt-in: saved look at boot without a first press, not a variant key
    "button_pickers": "feature_button_picture_mode",
    "scp_toggle": "feature_scp_toggle",   # opt-in Button Function action "Toggle SCP", not a variant key
    "scp_button": "feature_scp_button",   # opt-in: real Off for the SCP button, Toggle SCP on L-Fn / arrows, not a variant key
    "boot_refresh": "feature_boot_refresh",   # opt-in: live view refresh after the boot load, not a variant key
    "trace": "feature_trace",   # opt-in Phase 2 event & CA-state tracer (EM10MOD/TRACE.TXT), off by default
    "play": "feature_play",   # opt-in: key presses from EM10MOD/PLAY.TXT, off by default, emulator-only
    "debug_log": "feature_debug_log",   # #197: opt-in log in EM10MOD/CADLOG.TXT (docs/v0.5.4_debug_log.md), off by default
    "settings_probe": "feature_settings_probe",   # #198: camera probe, test builds only, needs debug_log
}
# #38 Tier 0: --sharp-off variant of the full-art release, built by --package-all for the audit.
TARGETS["caduceus_art_ux_sharp_off"] = TARGETS["caduceus_art_ux"] + ["feature_sharp_off"]
TARGET_FILM_ENTRY["caduceus_art_ux_sharp_off"] = "art-mode"
TARGETS["look_sharp"] = TARGETS["caduceus_art_ux_sharp_off"] + ["feature_look_sharp"]
TARGET_FILM_ENTRY["look_sharp"] = "art-mode"
# #39 Tier 1 opt-in flags (--ir-swap, --movie-4k-150) on the v0.4.0 release set, built by --package-all for the audit.
TARGETS["caduceus_art_ux_tier1"] = TARGETS["caduceus_art_ux_sharp_off"] + ["feature_ir_swap", "feature_movie_bitrate"]
TARGET_FILM_ENTRY["caduceus_art_ux_tier1"] = "art-mode"
TARGETS["caduceus_both_full_ux_tier1"] = TARGETS["caduceus_both_full_ux"] + ["feature_ir_swap", "feature_movie_bitrate"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_tier1"] = "both"
# #125 Tier 1 opt-in flag (--video-rot) on the v0.4.0 release set, built by --package-all for the audit.
TARGETS["caduceus_art_ux_video_rot"] = TARGETS["caduceus_art_ux_sharp_off"] + ["feature_video_rot"]
TARGET_FILM_ENTRY["caduceus_art_ux_video_rot"] = "art-mode"
# All three Tier 1 flags stacked (--ir-swap --movie-4k-150 --video-rot): catches gate-pool exhaustion (Sec 7 tail).
TARGETS["caduceus_art_ux_tier1_rot"] = TARGETS["caduceus_art_ux_tier1"] + ["feature_video_rot"]
TARGET_FILM_ENTRY["caduceus_art_ux_tier1_rot"] = "art-mode"
# #115/#117: ART + Color Creator with --sharp-off (Sharpness Off must stay ART-only), and the full
# v0.4.1 stack (full-ux --sharp-off --ir-swap --movie-4k-150 --video-rot) for the gate-pool audit.
TARGETS["caduceus_both_full_ux_sharp_off"] = TARGETS["caduceus_both_full_ux"] + ["feature_sharp_off"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_sharp_off"] = "both"
TARGETS["caduceus_both_full_ux_all"] = TARGETS["caduceus_both_full_ux_sharp_off"] + [
    "feature_ir_swap", "feature_movie_bitrate", "feature_video_rot"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_all"] = "both"
# #38 Tier 0: XPan 65:24 / 21:9 still aspects (--xpan) on the full v0.4.1 stack, built by --package-all for the audit.
TARGETS["caduceus_both_full_ux_xpan"] = TARGETS["caduceus_both_full_ux_all"] + ["feature_aspect_pano"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_xpan"] = "both"
# #124 Tier 1 opt-in flag (--movie-log) on the full v0.4.1 stack, built by --package-all for the gate-pool audit.
TARGETS["caduceus_both_full_ux_movie_log"] = TARGETS["caduceus_both_full_ux_all"] + ["feature_movie_log"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_movie_log"] = "both"
# --xpan stacked with --movie-log (both v0.5.0 Sec 6 extension windows + the shared gate pools).
TARGETS["caduceus_both_full_ux_xpan_log"] = TARGETS["caduceus_both_full_ux_movie_log"] + ["feature_aspect_pano"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_xpan_log"] = "both"
# #123 camera probe (--rs-probe): the probe release composition (full-ux --sharp-off + default video_rot).
# In the legacy layout it did NOT fit on the full v0.5.0 stack (its 26-B Sec 2 gate found no pool space);
# the #51 v2 layout (core/halation out of the early tails, packed gates) fits everything: see _max below.
TARGETS["caduceus_both_full_ux_rs_probe"] = TARGETS["caduceus_both_full_ux_sharp_off"] + ["feature_video_rot",
                                                                                         "feature_rs_probe"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_rs_probe"] = "both"
# #146: per-look Noise Filter row (--nf-look) on the full-ux --sharp-off base, built by --package-all for the audit.
TARGETS["caduceus_both_full_ux_nf_look"] = TARGETS["caduceus_both_full_ux_sharp_off"] + ["feature_nf_look"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_nf_look"] = "both"
# #144 Phase 1: Photo Borders (--border) on full-ux, built by --package-all for the audit.
TARGETS["caduceus_both_full_ux_border"] = TARGETS["caduceus_both_full_ux"] + [
    "feature_border", "feature_movie_rate", "feature_movie_still_fx", "feature_lv_bloom"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_border"] = "both"
# #51: EVERY opt-in release flag stacked (--sharp-off --ir-swap --movie-4k-150 --video-rot --xpan --movie-log
# --border --rs-probe) in release flag order: the gate-pool / early-tail budget regression (port/docs/space_budget.md).
TARGETS["caduceus_both_full_ux_max"] = TARGETS["caduceus_both_full_ux"] + [
    RELEASE_FLAG_MODULES_ORDER[f] for f in ("sharp_off", "ir_swap", "movie_4k_150", "video_rot", "xpan",
                                            "movie_log", "border", "rs_probe", "movie_rate", "movie_still_fx",
                                            "exif_name", "rec_limit", "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look",
                                            "del_yes", "movie_s2", "sec1_ext", "btn_fn", "selftest", "iso_floor", "tl_looks", "lv_bloom")]
TARGET_FILM_ENTRY["caduceus_both_full_ux_max"] = "both"
# movie_4k_stutter.md: movie frame rate (fix 1) + still-only grain/halation/glow (fix 2) on the two release bases,
# built by --package-all for the audit (the release default for full-ux / full-art in layout v2).
TARGETS["caduceus_both_full_ux_movie_rate"] = TARGETS["caduceus_both_full_ux"] + [
    "feature_movie_rate", "feature_movie_still_fx", "feature_lv_bloom"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_movie_rate"] = "both"
TARGETS["caduceus_art_ux_movie_rate"] = TARGETS["caduceus_art_ux"] + ["feature_movie_rate", "feature_movie_still_fx"]
TARGET_FILM_ENTRY["caduceus_art_ux_movie_rate"] = "art-mode"
# v0.5.2 Section 1 extension boot test: stock firmware + the extension + its checker, no Caduceus features
# (docs/v0.5.2_sec1_ext_probe.md). Release: --ux sec1_ext_probe.
TARGETS["sec1_ext_probe"] = ["safety_step3_text", "feature_sec6_ext", "feature_sec1_ext", "feature_sec1_probe"]
# Patch-space camera probes (--space-probe / --space-probe-early, port/docs/space_sources.md): DIAGNOSTIC, on the
# same base as the rs probe (full-ux --sharp-off + video_rot). Built by --package-all for the audit.
TARGETS["caduceus_both_full_ux_space_probe"] = TARGETS["caduceus_both_full_ux_sharp_off"] + [
    "feature_video_rot", "feature_space_probe"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_space_probe"] = "both"
TARGETS["caduceus_both_full_ux_space_probe_early"] = TARGETS["caduceus_both_full_ux_sharp_off"] + [
    "feature_video_rot", "feature_space_probe_early"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_space_probe_early"] = "both"
# Cross / Ticks and level line (docs/v0.5.4_lines.md): --from-edits only accepts modules that some target names.
TARGETS["caduceus_both_full_ux_lines"] = list(dict.fromkeys(TARGETS["caduceus_both_full_ux"] + [
    "feature_sec1_ext", "feature_sd_loader", "feature_grid_cross", "feature_level_line"]))
TARGET_FILM_ENTRY["caduceus_both_full_ux_lines"] = "both"
# #142 crash record dump (EM10MOD/CRASH.BIN): audited in both v2 (early-boot Sec 1 tail C1) and legacy (Sec 6 ext C1).
TARGETS["caduceus_both_full_ux_crash_log"] = TARGETS["caduceus_both_full_ux_sharp_off"] + [
    "feature_video_rot", "feature_crash_log"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_crash_log"] = "both"
TARGETS["caduceus_both_full_ux_panapring"] = TARGETS["caduceus_both_full_ux_crash_log"] + [
    "feature_panapring"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_panapring"] = "both"
# Button function "Lens Corr." (docs/lens_correction.md), next to panapring (they share the Sec 1 tail).
TARGETS["caduceus_both_full_ux_lens_corr"] = TARGETS["caduceus_both_full_ux_panapring"] + [
    "feature_movie_still_fx", "feature_border", "feature_lens_corr"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_lens_corr"] = "both"
# Button function "Screenshot" (docs/screenshot.md): with every other flag (space), and with only what it needs.
TARGETS["caduceus_both_full_ux_screenshot"] = TARGETS["caduceus_both_full_ux_max"] + [
    m for m in TARGETS["caduceus_both_full_ux_lens_corr"] if m not in TARGETS["caduceus_both_full_ux_max"]
] + ["feature_screenshot"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_screenshot"] = "both"
TARGETS["caduceus_art_ux_screenshot"] = TARGETS["caduceus_art_ux"] + ["feature_screenshot"]
TARGET_FILM_ENTRY["caduceus_art_ux_screenshot"] = "art-mode"
# AF area Small (docs/small_target_af.md), next to every other flag (space).
TARGETS["caduceus_both_full_ux_small_target"] = TARGETS["caduceus_both_full_ux_screenshot"] + ["feature_small_target"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_small_target"] = "both"
# Drive modes Pro CapH / Pro CapL (feature_pro_capture) and Custom Menu page A2 (feature_menu_a2), next to every other flag.
TARGETS["caduceus_both_full_ux_pro_capture"] = TARGETS["caduceus_both_full_ux_small_target"] + ["feature_pro_capture", "feature_menu_a2"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_pro_capture"] = "both"
# The SCP button options (docs/scp_button.md), next to every other flag.
TARGETS["caduceus_both_full_ux_scp_button"] = TARGETS["caduceus_both_full_ux_pro_capture"] + ["feature_scp_toggle", "feature_scp_button"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_scp_button"] = "both"
# High Res Shot and Live ND Shooting (feature_high_res), next to every other flag; feature_myset_menu changes the same menu.
TARGETS["caduceus_both_full_ux_high_res"] = TARGETS["caduceus_both_full_ux_scp_button"] + ["feature_myset_menu", "feature_high_res"]
TARGET_FILM_ENTRY["caduceus_both_full_ux_high_res"] = "both"
TARGETS["caduceus_both_full_ux_crash_log_legacy"] = list(TARGETS["caduceus_both_full_ux_crash_log"])
TARGET_FILM_ENTRY["caduceus_both_full_ux_crash_log_legacy"] = "both"

# Per-target layout override for --package-all. v2 is the default layout; the crash logger's legacy test target is
# pinned to the legacy layout explicitly so both layouts stay covered (the automatic legacy->v2 fallback is gone).
TARGET_LAYOUT: dict[str, str] = {"caduceus_both_full_ux_crash_log_legacy": "legacy"}

# DIAGNOSTIC camera probes kept out of port/config/modules.json: their own requirements here, and the probed
# ranges they alone may write (marker blocks, never product code/data; the audit adds these ranges only when the
# probe module is in the build / recipe).
PROBE_MODULES = {
    "feature_space_probe": {"needs": ("safety_step3_text", "feature_sec6_ext"),
                            "conflicts": ("feature_rs_probe", "feature_space_probe_early"),
                            "sec6_load_end": 0x612C7000, "early": False},
    "feature_space_probe_early": {"needs": ("safety_step3_text", "feature_sec6_ext"),
                                  "conflicts": ("feature_rs_probe", "feature_space_probe"), "early": True},
    "feature_sec1_probe": {"needs": ("safety_step3_text", "feature_sec6_ext", "feature_sec1_ext"),
                           "conflicts": ("feature_rs_probe", "feature_space_probe", "feature_space_probe_early",
                                         "feature_caduceus", "feature_crash_log", "feature_sec1_ext2")},
}


def validate_probe_modules(mod_names) -> None:
    sel = set(mod_names)
    for m in sel & PROBE_MODULES.keys():
        for need in PROBE_MODULES[m]["needs"]:
            if need not in sel:
                raise RuntimeError(f"{m}: missing dependency {need!r}")
        for c in PROBE_MODULES[m]["conflicts"]:
            if c in sel:
                raise RuntimeError(f"{m}: conflicts with selected module {c!r}")


def probe_allow_ranges(mod_names) -> set[tuple[int, int]]:
    out: set[tuple[int, int]] = set()
    for m in mod_names:
        if "early" in PROBE_MODULES.get(m, {}):
            out.update(load_patch_module("feature_space_probe").probe_ranges(PROBE_MODULES[m]["early"]))
    return out

# Release flag -> extra module (order = build order after the film-entry target).
RELEASE_FLAG_MODULES = dict(RELEASE_FLAG_MODULES_ORDER)
RELEASE_FLAG_MODULES.update({
    "crash_log": "feature_crash_log",
    "panapring": "feature_panapring",
    "lens_corr": "feature_lens_corr",
    "screenshot": "feature_screenshot",
    "small_target": "feature_small_target",
    "pro_capture": "feature_pro_capture",
    "menu_a2": "feature_menu_a2",
    "high_res": "feature_high_res",
    "usb_charge_log": "feature_usb_charge_log",
    "usb_live": "feature_usb_live",
    "usb_charge_on": "feature_usb_charge_on",
    "battery_pct": "feature_battery_pct",   # opt-in, not a variant key
    "battery_pct_raw": "feature_battery_pct_raw",   # opt-in calibration, needs battery_pct
    "space_probe": "feature_space_probe",
    "space_probe_early": "feature_space_probe_early",
})


def package_all(cfg: dict, stock_bytes: bytes, comps: list[dict], by_kind: dict):
    builds_dir = ROOT / "firmware/builds"
    sha_lines = []
    audit_lines = [
        "# E140 v1.1 Binary & Section-Tail Audit Report",
        "",
        f"- **Stock Input:** `firmware/stock/{cfg['stock']['filename']}` (`{cfg['stock']['size']:,}` B, SHA-256 `{cfg['stock']['sha256']}`)",
        f"- **Component `0x100` Base / Size:** `{cfg['stock']['main_base']}` / `{cfg['stock']['main_size']:,}` B",
        "- **Proven Section-Tail Rule (`AGENTS.md` Rule 3):** **0 bytes permitted in any of the 9 inter-section gaps (`7,080,832 B` FORBIDDEN).**",
        "- **Opcode Rule (`AGENTS.md` Rule 11):** **0 `clr aN` instructions permitted.**",
        "- **Bootloader / Updater / `OK + Power` Recovery:** bootloader/updater components (`0x101`, `0x106`, `0x10e`) strictly untouched; `0x102` (`RES_MODE_PIC`) modified only in `mvp_art_filter` across the 43 ART sample JPEG slots (0 directory bytes changed).",
        "",
    ]

    # Stock restore packages (0x100 slice + 0x100+0x102 slice)
    rest_path = builds_dir / "restore/E140_stock_restore.pkg.bin"
    rest_sha, rest_len = emit_stock_restore(by_kind, rest_path)
    sha_lines.append(f"{rest_sha}  restore/E140_stock_restore.pkg.bin")
    rest102_path = builds_dir / "restore/E140_stock_restore_100_102.pkg.bin"
    rest102_sha, rest102_len = emit_stock_restore_100_102(by_kind, rest102_path)
    sha_lines.append(f"{rest102_sha}  restore/E140_stock_restore_100_102.pkg.bin")
    audit_lines += [
        "## 1. Stock Restore Packages",
        f"- `firmware/builds/restore/E140_stock_restore.pkg.bin`: `{rest_len:,}` B, SHA-256 `{rest_sha}`, `0` bytes changed vs stock `0x100`.",
        f"- `firmware/builds/restore/E140_stock_restore_100_102.pkg.bin`: `{rest102_len:,}` B, SHA-256 `{rest102_sha}`, `0` bytes changed vs stock `0x100 + 0x102`.",
        "",
        "## 2. Build Matrix & Audits",
        "",
    ]

    not_fitting: list[tuple[str, str]] = []
    for target, mods in TARGETS.items():
        try:
            spec, rows, comp_patches = build_modules(
                cfg, by_kind[0x100]["dec"], mods, film_entry=TARGET_FILM_ENTRY.get(target),
                layout=TARGET_LAYOUT.get(target)
            )
        except RuntimeError as exc:
            if not is_fit_error(exc):
                raise
            print(f"[package-all] {target}: DOES NOT FIT layout {TARGET_LAYOUT.get(target) or DEFAULT_LAYOUT}; "
                  f"not built ({str(exc)[:100]})", file=sys.stderr)
            not_fitting.append((target, str(exc)[:160]))
            audit_lines += [f"### Target `{target}` ({', '.join(mods)})",
                            f"- **DOES NOT FIT** the default layout; not built. {str(exc)[:160]}", ""]
            continue
        tdir = builds_dir / target
        tdir.mkdir(parents=True, exist_ok=True)
        edits_path = tdir / "edits.json"
        edits_path.write_text(json.dumps(spec, indent=2) + "\n")
        pkg_path = tdir / f"E140_{target}.pkg.bin"
        pkg_sha, pkg_len, diff_bytes, c102_audit = emit_pkg(cfg, comps, by_kind, spec["edits"], pkg_path, comp_patches)
        sha_lines.append(f"{hashlib.sha256(edits_path.read_bytes()).hexdigest()}  {target}/edits.json")
        sha_lines.append(f"{pkg_sha}  {target}/E140_{target}.pkg.bin")

        gap_bytes = sum(r["size"] for r in rows if "gap" in r["placement"])
        tail_bytes = sum(r["size"] for r in rows if r["placement"].startswith("section_"))
        hook_bytes = sum(r["size"] for r in rows if r["placement"] == "allowlisted_hook_or_data")
        audit_lines += [
            f"### Target `{target}` ({', '.join(mods)})",
            f"- **Package:** `firmware/builds/{target}/E140_{target}.pkg.bin` (`{pkg_len:,}` B, SHA-256 `{pkg_sha}`)",
            f"- **Edits:** `{len(rows)}` spans, `{diff_bytes}` bytes modified in `0x100` (`{tail_bytes}` B in proven section tails, `{hook_bytes}` B in allowlisted stock hook/data sites, **`{gap_bytes}` B in inter-section gaps**).",
            "- **`clr aN` Check:** PASS (`0` instances).",
            "- **OE Re-parse & Checksum Check:** PASS.",
        ]
        if c102_audit is not None:
            audit_lines.append(
                f"- **Component `0x102` (`RES_MODE_PIC`):** `{c102_audit['slot_count']}` ART JPEG slots (`{c102_audit['unique_labels']}` unique tiles), "
                f"JPEG size `{c102_audit['min_jpeg_len']}..{c102_audit['max_jpeg_len']}` B (0 directory bytes touched, `{c102_audit['changed_bytes']:,}` B changed vs stock `0x102`; `0x101`/`0x106`/`0x10e` untouched)."
            )
        audit_lines += [
            "",
            "| Address Range | Bytes | Changed | Placement | Purpose |",
            "|---|---|---|---|---|",
        ]
        for r in rows:
            audit_lines.append(f"| `{r['addr']}..{r['end']}` | {r['size']} | {r['changed']} | `{r['placement']}` | {r['why']} |")
        audit_lines.append("")

    (builds_dir / "SHA256SUMS.txt").write_text("\n".join(sha_lines) + "\n")
    audit_path = ROOT / "port/docs/test_logs/binary_audit.md"
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    audit_path.write_text("\n".join(audit_lines) + "\n")
    print(f"Packaged all targets -> {builds_dir / 'SHA256SUMS.txt'} & {audit_path}")


RELEASE_LOOKS_GENERATOR = ROOT / "port/scripts/emu_harness/make_looks_bin.py"
# v0.3.0 ships the complete 32-look starter pack (see docs/RELEASE_NOTES.md); older
# release tags keep their 4-look diagnostic sample so their recorded hashes stay
# reproducible.
RELEASE_STARTER_LOOKS_TAGS = {"v0.3.0"}
RELEASE_STARTER_LOOKS_GENERATOR = ROOT / "port/scripts/make_starter_looks.py"
RELEASE_TAG_RE = re.compile(r"^v?[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9._-]+)?$")


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _fw_screen(fw_version: str) -> str:
    """Setup -> Firmware text for README.txt (safety_step3_text.display_strings: 'Caduceus' + the version)."""
    return f"Caduceus {fw_version}"


def _release_readme(cfg: dict, tag: str, fw_version: str, ux: str, notes: list[str] | None = None) -> str:
    extra = "".join(f"NOTE            : {n}\n" for n in notes or [])
    return f"""Caduceus for the Olympus OM-D E-M10 Mark IV (E140) - {tag}
=====================================================================

Firmware screen : {_fw_screen(fw_version)}
Film-look UX    : {ux}
{extra}STATUS          : release build. Check port/docs/test_logs/phase4_hardware.md for the
                  camera-tested status of this tag before flashing.
Stock base      : {cfg['stock']['filename']}
Stock SHA-256   : {cfg['stock']['sha256']}
(Stock firmware is NOT included; each user builds from their own verified v1.1 file.)

SAFETY
------
Unofficial, experimental firmware modification. Flashing can brick the camera or
lose data. Provided "as is", without warranty. Never flash a build for another body.
Read the repository docs/INSTALL.md and keep a dedicated Stock Restore SD card.

CARD LAYOUT
-----------
DCOLYMP/E1409999.BIN   patched update for OK + Power
restore/E1409999.BIN   untouched stock v1.1 (keep on the computer, to undo)
EM10MOD/LOOKS.BIN      sample film-look pack (replace with a Control Panel export)

FLASH
-----
1. Battery 100%. Copy DCOLYMP/ and EM10MOD/ to the card root (next to DCIM).
2. Camera off. Hold OK and switch on; keep holding until the status light comes on.
3. Solid light = writing. Do NOT power off, open the battery door or remove the card.
4. Steady blink (~2 Hz) = finished. Power off, then on.
5. Delete DCOLYMP/E1409999.BIN from the shooting card after flashing.

RESTORE TO STOCK
----------------
Copy restore/E1409999.BIN to DCOLYMP/E1409999.BIN on the card and flash exactly as above.

Files were generated deterministically from the verified stock file; see SHA256SUMS.txt.
"""


def _write_release_tree(cfg: dict, by_kind: dict, spec: dict, dist: Path, *, tag: str,
                        fw_version: str, ux: str):
    if spec.get("components", ["0x100"]) != ["0x100"]:
        raise RuntimeError(f"release expects a 0x100-only edit set, got {spec.get('components')}")
    if any(int(e.get("kind", "0x100"), 16) != 0x100 for e in spec["edits"]):
        raise RuntimeError("release edits must all target 0x100")

    dcolymp = dist / "DCOLYMP"
    restore = dist / "restore"
    mod = dist / "EM10MOD"
    for d in (dcolymp, restore, mod):
        d.mkdir(parents=True, exist_ok=True)

    patch_path = dcolymp / "E1409999.BIN"
    pkg_sha, pkg_len, diff_bytes, c102 = emit_pkg(cfg, [], by_kind, spec["edits"], patch_path, None)
    if c102 is not None:
        raise RuntimeError("release must not patch 0x102")
    restore_path = restore / "E1409999.BIN"
    rest_sha, rest_len = emit_stock_restore(by_kind, restore_path)

    looks_path = mod / "LOOKS.BIN"
    ver = re.match(r"v?(\d+)\.(\d+)", tag)
    starter = tag in RELEASE_STARTER_LOOKS_TAGS or bool(ver and (int(ver[1]), int(ver[2])) >= (0, 4))
    looks_gen = RELEASE_STARTER_LOOKS_GENERATOR if starter else RELEASE_LOOKS_GENERATOR
    subprocess.run([sys.executable, str(looks_gen), "--out", str(looks_path)],
                   check=True, capture_output=True, text=True)
    looks_sha = _sha256(looks_path)

    (dist / "README.txt").write_text(_release_readme(cfg, tag, fw_version, ux, (spec.get("release") or {}).get("notes")))
    sums = (
        f"{pkg_sha}  DCOLYMP/E1409999.BIN\n"
        f"{rest_sha}  restore/E1409999.BIN\n"
        f"{looks_sha}  EM10MOD/LOOKS.BIN\n"
    )

    # #36: new modular entry-point releases record exactly what was built.
    film_entry = (spec.get("release") or {}).get("film_entry")
    if film_entry:
        try:
            git_commit = subprocess.run(
                ["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True,
                cwd=ROOT
            ).stdout.strip()
        except Exception:
            git_commit = "unknown"
        build_info = (
            f"camera: E140\n"
            f"tag: {tag}\n"
            f"firmware_version: {fw_version}\n"
            f"film_entry: {film_entry}\n"
            f"modules: {', '.join(spec.get('modules', []))}\n"
            + (f"variant: {spec['release']['variant']}\n" if spec["release"].get("variant") else "")
            + "".join(f"note: {n}\n" for n in spec["release"].get("notes", []))
            + f"git_commit: {git_commit}\n"
            f"stock_sha256: {cfg['stock']['sha256']}\n"
            f"DCOLYMP/E1409999.BIN: {pkg_sha}\n"
            f"restore/E1409999.BIN: {rest_sha}\n"
            f"EM10MOD/LOOKS.BIN: {looks_sha}\n"
        )
        (dist / "BUILD_INFO.txt").write_text(build_info)
        info_sha = _sha256(dist / "BUILD_INFO.txt")
        sums += f"{info_sha}  BUILD_INFO.txt\n"

    (dist / "SHA256SUMS.txt").write_text(sums)
    return dict(tag=tag, fw_version=fw_version, ux=ux, dist=str(dist), patch_sha=pkg_sha,
                patch_len=pkg_len, restore_sha=rest_sha, restore_len=rest_len,
                looks_sha=looks_sha, diff_bytes=diff_bytes)


def release_modules(ux: str, film_entry: str | None = None,
                    extra_modules: list[str] | None = None) -> tuple[list[str], str, str | None]:
    """Module list, ux label and entry mode of a release build (shared with caduceus_install.py)."""
    entry_mode = None
    if film_entry:
        if film_entry not in FILM_ENTRY_TARGETS:
            raise RuntimeError(f"unknown film entry {film_entry!r}")
        target = FILM_ENTRY_TARGETS[film_entry]
        mods = list(TARGETS[target])
        ux = film_entry
        entry_mode = TARGET_FILM_ENTRY.get(target)
        if entry_mode is None:
            raise RuntimeError(f"film entry {film_entry!r} target {target!r} has no entry mode")
    else:
        mods = list(TARGETS[UX_TARGETS[ux]])
        if ux == "art_filter":
            mods = [m for m in mods if m != "feature_art_thumbnails"]
    for extra in extra_modules or []:
        if extra not in mods:
            mods.append(extra)
    if "feature_border" in mods and "feature_halation_cpu" in mods:
        if mods.index("feature_border") > mods.index("feature_halation_cpu"):
            mods.remove("feature_border")
            mods.insert(mods.index("feature_halation_cpu"), "feature_border")
    return mods, ux, entry_mode


def build_release_spec(cfg: dict, by_kind: dict, tag: str, ux: str, fw_version: str,
                       film_entry: str | None = None, extra_modules: list[str] | None = None,
                       layout: str | None = None, notes: list[str] | None = None):
    """Assemble a release edit set from the patch sources (needs the MN10300 toolchain).
    Writes nothing; returns (spec, rows, ux)."""
    mods, ux, entry_mode = release_modules(ux, film_entry, extra_modules)
    spec, rows, comp_patches = build_modules(
        cfg, by_kind[0x100]["dec"], mods, version=fw_version, film_entry=entry_mode, layout=layout,
        release_tag=tag
    )
    if comp_patches:
        raise RuntimeError("release build unexpectedly produced a non-0x100 component patch")
    spec["release"] = {"tag": tag, "fw_version": fw_version, "ux": ux, "modules": mods}
    if film_entry:
        spec["release"]["film_entry"] = film_entry
    if notes:
        spec["release"]["notes"] = list(notes)
    return spec, rows, ux


# Release options a user can toggle without the toolchain: build_release stores every combination
# (and the ART-only fallback of a Color Creator release) in port/releases/<tag>/variants.json.
# Append new flags at the end: variant keys list flags in this order, so older keys stay valid.
OPTIONAL_RELEASE_FLAGS = ("ir_swap", "movie_4k_150", "video_rot", "xpan", "movie_log", "border", "crash_log", "panapring",
                          "lv_bloom")
ALT_FILM_ENTRIES = {"full-ux": ["full-art"]}


# Messages of "this module combination does not fit" build failures (gate pools / fixed windows / section tails),
# as opposed to real bugs: such an option variant is left out of a release and reported, never a hard failure.
FIT_ERRORS = ("no free gate space", "Overlapping edits", "overflow", "not free", "too small", "requires layout v2")


def is_fit_error(exc: Exception) -> bool:
    return any(m in str(exc) for m in FIT_ERRORS)


def variant_key(film_entry: str, flags) -> str:
    """e.g. 'full-ux:ir_swap,video_rot' (only the optional flags; fixed ones like sharp_off are implied)."""
    return f"{film_entry}:" + ",".join(f for f in OPTIONAL_RELEASE_FLAGS if f in flags)


_VARIANT_ARGS: tuple | None = None


def _variant_init(*shared) -> None:
    global _VARIANT_ARGS
    _VARIANT_ARGS = shared


def _variant_worker(job: tuple):
    """One option combination in a worker process -> (spec, None), or (None, reason) when it does not fit."""
    entry, flags = job
    cfg, by_kind, tag, ux, fw_version, layout, notes = _VARIANT_ARGS
    try:
        spec, _rows, _ux = build_release_spec(cfg, by_kind, tag, ux, fw_version, entry,
                                              [RELEASE_FLAG_MODULES[f] for f in flags], layout, notes)
    except RuntimeError as exc:
        left_out = [RELEASE_FLAG_MODULES[f] for f in OPTIONAL_RELEASE_FLAGS if f not in flags]
        # a module of this release needs an option that this combination leaves out (feature_lens_corr: feature_border)
        needs_option = any(str(exc).endswith(f"missing dependency {m!r}") for m in left_out)
        if not is_fit_error(exc) and not needs_option:
            raise
        return None, str(exc)
    return spec, None


def build_specs_parallel(cfg: dict, by_kind: dict, tag: str, ux: str, fw_version: str, layout: str | None,
                         notes: list[str] | None, jobs: list[tuple]):
    """Yield (spec, reason) per (film_entry, flags) job, in job order (256 combinations at about 5 s each)."""
    main_only = {0x100: {"dec": by_kind[0x100]["dec"]}}
    workers = int(os.environ.get("CADUCEUS_BUILD_JOBS", 0)) or None   # None = one per core
    with ProcessPoolExecutor(max_workers=workers, initializer=_variant_init,
                             initargs=(cfg, main_only, tag, ux, fw_version, layout, notes)) as pool:
        yield from pool.map(_variant_worker, jobs)


def dump_variants(stored: dict) -> str:
    """variants.json text: one line per pool edit and per variant (the index lists would fill 100k lines)."""
    def block(d: dict) -> str:
        return "{\n" + ",\n".join(f"  {json.dumps(k)}: " + json.dumps(d[k], sort_keys=True, separators=(",", ":"))
                                  for k in sorted(d)) + "\n }"
    parts = [' "pool": [\n' + ",\n".join("  " + json.dumps(e, sort_keys=True, separators=(",", ":"))
                                         for e in stored["pool"]) + "\n ]"]
    parts += [f' "{k}": ' + block(stored[k]) for k in ("unavailable", "variants") if k in stored]
    return "{\n" + ",\n".join(parts) + "\n}\n"


def build_release_variants(cfg: dict, by_kind: dict, tag: str, ux: str, fw_version: str,
                           film_entry: str, base_flags: list[str], base_spec: dict,
                           layout: str | None = None) -> dict:
    """Every optional-flag combination as a delta against base_spec: {"pool": [edits not in the base],
    "variants": {key: {changed top-level keys, "drop": [removed ones], "edits": [i >= 0: base edit i, i < 0: pool[-i - 1]]}}}.
    apply_release(variant=...) rebuilds the full spec. Combinations that do not fit are listed (with the
    reason) under "unavailable" (key present only when non-empty) and printed."""
    _refuse_frozen(layout)
    fixed = [f for f in base_flags if f not in OPTIONAL_RELEASE_FLAGS]
    index = {json.dumps(e, sort_keys=True): i for i, e in enumerate(base_spec["edits"])}
    pool: list[dict] = []
    pool_index: dict[str, int] = {}

    def ref(e: dict) -> int:
        k = json.dumps(e, sort_keys=True)
        if k in index:
            return index[k]
        if k not in pool_index:
            pool_index[k] = len(pool)
            pool.append(e)
        return -pool_index[k] - 1

    base_key = variant_key(film_entry, base_flags)
    out = {}
    unavailable = {}
    jobs, keys = [], []
    for entry in [film_entry] + ALT_FILM_ENTRIES.get(film_entry, []):
        if "feature_sec6_ext" not in release_modules(ux, entry)[0]:
            continue
        for n in range(1 << len(OPTIONAL_RELEASE_FLAGS)):
            opts = [f for i, f in enumerate(OPTIONAL_RELEASE_FLAGS) if n >> i & 1]
            flags = [f for f in RELEASE_FLAG_MODULES if f in fixed or f in opts]
            key = variant_key(entry, flags)
            if key == base_key:
                continue
            jobs.append((entry, flags))
            keys.append(key)
    specs = build_specs_parallel(cfg, by_kind, tag, ux, fw_version, layout, base_spec["release"].get("notes"), jobs)
    for key, (spec, reason) in zip(keys, specs):
        if spec is None:
            unavailable[key] = reason
            print(f"[variants] {key}: DOES NOT FIT, left out ({reason})")
            continue
        # allowlisted_sites is informational (apply_release trusts only the config's sites): not stored.
        delta = {k: v for k, v in spec.items()
                 if k not in ("edits", "allowlisted_sites") and v != base_spec.get(k)}
        drop = sorted(k for k in base_spec if k not in spec and k != "allowlisted_sites")
        if drop:
            delta["drop"] = drop   # top-level blocks of a module this combination leaves out (crash_log)
        delta["edits"] = [ref(e) for e in spec["edits"]]
        out[key] = delta
    stored = {"pool": pool, "variants": out}
    if unavailable:
        stored["unavailable"] = unavailable
    return stored


def resolve_variant(spec: dict, stored: dict, key: str) -> dict:
    variants = stored.get("variants", {})
    if key in stored.get("unavailable", {}):
        raise RuntimeError(f"release variant {key!r} does not fit and was not built: {stored['unavailable'][key]}")
    if key not in variants:
        raise RuntimeError(f"no release variant {key!r}; known: {', '.join(sorted(variants)) or 'none'}")
    delta = variants[key]
    base, pool = spec["edits"], stored["pool"]
    out = {**{k: v for k, v in spec.items() if k != "allowlisted_sites" and k not in delta.get("drop", ())},
           **{k: v for k, v in delta.items() if k not in ("edits", "drop")}}
    out["edits"] = [base[i] if i >= 0 else pool[-i - 1] for i in delta["edits"]]
    out["release"] = {**out["release"], "variant": key}
    return out


def _refuse_frozen(layout: str | None) -> None:
    if layout == FROZEN_LAYOUT:
        raise RuntimeError(f"layout {FROZEN_LAYOUT!r} (unsound pre-fix gate placement) is for recipe "
                           "reproducibility only (check_frozen_layout.py) and cannot be used for a release or variants")


def build_release(cfg: dict, by_kind: dict, tag: str, ux: str, fw_version: str, dist: Path,
                  with_thumbnails: bool, force: bool = False, film_entry: str | None = None,
                  extra_modules: list[str] | None = None, layout: str | None = None,
                  notes: list[str] | None = None):
    if not RELEASE_TAG_RE.fullmatch(tag):
        raise RuntimeError(f"invalid release tag {tag!r}; expected vX.Y.Z or vX.Y.Z-suffix")
    _refuse_frozen(layout)
    if with_thumbnails:
        raise RuntimeError(
            "release builds cannot include feature_art_thumbnails yet: the 0x102 patcher is not "
            "serialisable and #20 is not camera-tested. Use --package-all for test builds."
        )
    spec, rows, ux = build_release_spec(cfg, by_kind, tag, ux, fw_version, film_entry, extra_modules, layout, notes)
    # The recipe must also pass the toolchain-free --from-edits audit (config allowlist only), or it could
    # not be rebuilt later (the v0.5.0 --xpan recipes could not until aspect_pano_sites was added).
    sec6_end = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in spec["modules"] else None
    audit_edits_against_tails(cfg, by_kind[0x100]["dec"], spec["edits"], cfg_allow_sites(cfg, spec["modules"]), sec6_ext_end=sec6_end,
                              sec1_ext_end=sec1_ext_end_for(cfg, spec["modules"]))

    rel_dir = ROOT / "port/releases" / tag
    rel_dir.mkdir(parents=True, exist_ok=True)
    edits_path = rel_dir / "edits.json"
    new_spec = json.dumps(spec, indent=2) + "\n"
    if edits_path.exists() and edits_path.read_text() != new_spec and not force:
        raise RuntimeError(
            f"{edits_path} already exists and differs from this build; "
            "bump the tag or pass --force-release to replace the reviewed spec"
        )
    edits_path.write_text(new_spec)
    variants_path = rel_dir / "variants.json"
    if film_entry and "feature_sec6_ext" in spec["modules"]:
        base_flags = [f for f, m in RELEASE_FLAG_MODULES.items() if m in spec["modules"]]
        variants = build_release_variants(cfg, by_kind, tag, ux, fw_version, film_entry, base_flags, spec, layout)
        new_var = dump_variants(variants)
        if variants_path.exists() and variants_path.read_text() != new_var and not force:
            raise RuntimeError(f"{variants_path} already exists and differs from this build; "
                               "bump the tag or pass --force-release")
        variants_path.write_text(new_var)
    elif variants_path.exists():
        variants_path.unlink()
    out = _write_release_tree(cfg, by_kind, spec, dist, tag=tag, fw_version=fw_version, ux=ux)
    out["edits_json"] = str(edits_path)
    out["spans"] = len(rows)
    return out


def cfg_allow_sites(cfg: dict, modules=()) -> set[tuple[int, int]]:
    """Known stock hook/data ranges from the config. Used by --from-edits so a
    committed edits.json cannot widen its own allowlist to arbitrary addresses."""
    out: set[tuple[int, int]] = set()
    for hk in cfg.get("hooks", {}).values():
        if hk.get("only_with") and hk["only_with"] not in modules:
            continue   # e.g. the crash-log NMI span: allowed only in builds that include feature_crash_log
        site, length = hk.get("site"), hk.get("length")
        if site and length:
            a = int(site, 16)
            out.add((a, a + int(length)))
        for k in ("imm_1740", "imm_7200"):
            if hk.get(k):
                a = int(hk[k], 16)
                out.add((a, a + 4))
        for p in hk.get("extra_sites", []):
            a, ln = int(p["site"], 16), int(p["length"])
            out.add((a, a + ln))
    return out


def apply_release(cfg: dict, by_kind: dict, edits_path: Path, dist: Path, variant: str | None = None):
    spec = json.loads(edits_path.read_text())
    if variant:
        vpath = edits_path.parent / "variants.json"
        spec = resolve_variant(spec, json.loads(vpath.read_text()) if vpath.exists() else {}, variant)
    if spec.get("camera") != "E140":
        raise RuntimeError(f"{edits_path}: expected camera E140, got {spec.get('camera')!r}")
    known_mods = {m for mods in TARGETS.values() for m in mods}
    unknown = set(spec.get("modules", [])) - known_mods
    if unknown:
        raise RuntimeError(f"{edits_path}: unknown patch modules {sorted(unknown)}")
    if spec.get("release", {}).get("ux") not in (None, *UX_TARGETS.keys(), *FILM_ENTRY_TARGETS.keys()):
        raise RuntimeError(f"{edits_path}: unknown release ux {spec['release']['ux']!r}")
    # Never trust the JSON's own allowlist: only the target config's known hook/data
    # ranges may sit outside a proven section tail.
    sec6_ext_end = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16) if "feature_sec6_ext" in spec.get("modules", []) else None
    rows = audit_edits_against_tails(cfg, by_kind[0x100]["dec"], spec["edits"],
                                     cfg_allow_sites(cfg, spec.get("modules", [])) | probe_allow_ranges(spec.get("modules", [])),
                                     sec6_ext_end=sec6_ext_end,
                                     sec1_ext_end=sec1_ext_end_for(cfg, spec.get("modules", [])))
    rel = spec.get("release", {})
    out = _write_release_tree(
        cfg, by_kind, spec, dist,
        tag=rel.get("tag", edits_path.parent.name),
        fw_version=rel.get("fw_version", spec.get("fw_version", "0.1")),
        ux=rel.get("ux", "release"),
    )
    out["edits_json"] = str(edits_path)
    out["spans"] = len(rows)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", nargs="+", help="Patch module(s) under port/patches/<name>/")
    ap.add_argument(
        "--ux",
        choices=sorted(UX_TARGETS.keys()),
        help="High-level film simulation UX preset (color_creator or art_filter)",
    )
    ap.add_argument(
        "--film-entry",
        choices=sorted(FILM_ENTRY_TARGETS.keys()),
        help="#36 modular entry point: art-mode, color-wheel, or both",
    )
    ap.add_argument(
        "--no-art-thumbnails",
        action="store_true",
        help="With --ux art_filter, omit feature_art_thumbnails (build 0x100-only)",
    )
    ap.add_argument("--emit-edits", type=Path, help="Output edits.json path")
    ap.add_argument("--package", type=Path, help="Output .pkg.bin path (not E1409999.BIN)")
    ap.add_argument("--package-all", action="store_true", help="Build & audit all Phase 3 targets + restore")
    ap.add_argument("--release", metavar="TAG", help="Build a public release tree (e.g. v0.1.0); writes port/releases/<TAG>/edits.json + dist/")
    ap.add_argument("--fw-version", default="0.1", help="Setup->Firmware version: M.X.Y (v0.5.1 on, shown in a widened version box) or legacy X.Y "
                         "(stock 3-char box), after the 'Caduceus' label. Used by --release and --module (default 0.1)")
    ap.add_argument("--from-edits", type=Path, help="Apply a committed release edits.json (no MN10300 toolchain needed)")
    ap.add_argument("--variant", help="With --from-edits: apply a stored option combination from variants.json, "
                                      "e.g. full-ux:ir_swap,video_rot or full-art:video_rot")
    ap.add_argument("--dist", type=Path, help="Release output directory (default dist/<TAG> for --release, dist/ for --from-edits)")
    ap.add_argument("--with-art-thumbnails", action="store_true", help="Opt into 0x102 thumbnails (not supported in release yet)")
    ap.add_argument("--ae-bkt", action="store_true",
                    help="With --release: add feature_ae_bkt (#43: AE bracketing in P/A/S/M; experimental, OFF by default)")
    ap.add_argument("--sharp-off", action="store_true",
                    help="With --release: add feature_sharp_off (zero sharpening on Caduceus looks, #38)")
    ap.add_argument("--ir-swap", action="store_true",
                    help="With --release: add feature_ir_swap (R<->B CCM column swap for IR-converted bodies only, #39)")
    ap.add_argument("--movie-4k-150", action="store_true",
                    help="With --release: add feature_movie_bitrate (4K UHD 150 Mbit/s instead of 100, needs a V30 card, #39)")
    ap.add_argument("--xpan", action="store_true",
                    help="With --release: add feature_aspect_pano (XPan 65:24 'Panorama' and 21:9 'Wide' still "
                         "aspects; live view framed as 16:9, #38). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-xpan", action="store_true", help="With --release: leave out feature_aspect_pano")
    ap.add_argument("--movie-log", action="store_true",
                    help="With --release: add feature_movie_log (movie mode + Muted records the firmware's hidden "
                         "OM-Log curve, effect id 2001, #124). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-movie-log", action="store_true", help="With --release: leave out feature_movie_log")
    ap.add_argument("--border", action="store_true",
                    help="With --release: add feature_border (White +1..+5 / Black -1..-5 JPEG borders + ART Border row, #144). "
                         "On by default for full-art / full-ux in layout v2; the camera setting starts at Off")
    ap.add_argument("--no-border", action="store_true", help="With --release: leave out feature_border")
    ap.add_argument("--rs-probe", action="store_true",
                    help="With --release: add feature_rs_probe (DIAGNOSTIC camera probe, #123: electronic readout "
                         "only at M 1/4000 single frame, no flash; everything else stock)")
    ap.add_argument("--crash-log", action="store_true",
                    help="With --release: add feature_crash_log (crash record dump to EM10MOD/CRASH.BIN on NMI/WDT, #142). "
                         "On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-crash-log", action="store_true", help="With --release: leave out feature_crash_log")
    ap.add_argument("--space-probe", action="store_true",
                    help="With --release: add feature_space_probe (DIAGNOSTIC camera probe: loads the Sec 1 / Sec 7 "
                         "extensions and the rest of the Sec 6 gap, checks marker blocks there and in the reset-head "
                         "copy tail; result on Setup -> Firmware. port/docs/space_sources.md)")
    ap.add_argument("--space-probe-early", action="store_true",
                    help="With --release: add feature_space_probe_early (as --space-probe without the Sec 6 rest)")
    ap.add_argument("--video-rot", action="store_true",
                    help="With --release: feature_video_rot is now on by default; kept so old commands still work")
    ap.add_argument("--no-video-rot", action="store_true",
                    help="With --release: leave out feature_video_rot (vertical clips get a rotation matrix in the "
                         "MOV video tkhd, #125). On by default from v0.4.1 for targets with the Sec 6 extension "
                         "(full-art, full-ux); camera-tested in v0.4.1-test-all")
    ap.add_argument("--movie-rate", action="store_true",
                    help="With --release: add feature_movie_rate (film sims in ART slots skip the stock per-ART-filter "
                         "movie frame-rate divider; docs/movie_4k_stutter.md fix 1). On by default for full-art / "
                         "full-ux in layout v2 (needs the v2 Sec 6 extension window; does not fit legacy)")
    ap.add_argument("--no-movie-rate", action="store_true",
                    help="With --release: leave out feature_movie_rate (film sims in ART slots then record at the "
                         "stock rate of their ART filter, e.g. 10 fps at 4K 30p in the Soft Focus slot)")
    ap.add_argument("--movie-still-fx", action="store_true",
                    help="With --release: grain, halation and glow only for still jobs (fix 2); on by default for "
                         "full-art / full-ux, kept so commands are explicit")
    ap.add_argument("--no-movie-still-fx", action="store_true",
                    help="With --release: leave out feature_movie_still_fx (grain, halation and glow stay allowed "
                         "in video; docs/movie_4k_stutter.md fix 2)")
    ap.add_argument("--lv-bloom", action="store_true",
                    help="With --release: preview a look's Bloom in the photo live view (feature_lv_bloom, #166; needs "
                         "--movie-rate). On by default for full-art / full-ux in layout v2. Photos keep Bloom either way")
    ap.add_argument("--no-lv-bloom", action="store_true",
                    help="With --release: no Bloom preview in live view (photos keep Bloom)")
    ap.add_argument("--exif-name", action="store_true",
                    help="With --release: add feature_exif_name (write active look name to ImageDescription 0x010E "
                         "and UserComment 0x9286 on JPEG & ORF). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-exif-name", action="store_true", help="With --release: leave out feature_exif_name")
    ap.add_argument("--rec-limit", action="store_true",
                    help="With --release: add feature_rec_limit (#143: movie recording limit 29 min / 2 h -> 9 h, "
                         "data-only). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-rec-limit", action="store_true", help="With --release: leave out feature_rec_limit")
    ap.add_argument("--filename-us", action="store_true",
                    help="With --release: add feature_filename_us ('_' in Setup -> Edit Filename, data-only). "
                         "On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-filename-us", action="store_true", help="With --release: leave out feature_filename_us")
    ap.add_argument("--focus-ring", action="store_true",
                    help="With --release: add feature_focus_ring (#145: Focus Ring direction row in Custom Menu A, "
                         "data-only). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-focus-ring", action="store_true", help="With --release: leave out feature_focus_ring")
    ap.add_argument("--lens-info", action="store_true",
                    help="With --release: add feature_lens_info (#145: Lens Info Settings row in Custom Menu A, "
                         "needs feature_focus_ring, data-only). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-lens-info", action="store_true", help="With --release: leave out feature_lens_info")
    ap.add_argument("--ev-iso-step", action="store_true",
                    help="With --release: add feature_ev_iso_step (#145: EV Step / ISO Step rows in Custom Menu D1, "
                         "needs feature_min_ss). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-ev-iso-step", action="store_true", help="With --release: leave out feature_ev_iso_step")
    ap.add_argument("--peaking-page", action="store_true",
                    help="With --release: add feature_peaking_page (#145: Peaking Color row opens the 3-row peaking "
                         "page, data-only). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-peaking-page", action="store_true", help="With --release: leave out feature_peaking_page")
    ap.add_argument("--nf-look", action="store_true",
                    help="With --release: add feature_nf_look (#146: per-look Noise Filter, ART submenu row Look/Off/Low/Std/Camera). "
                         "On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-nf-look", action="store_true", help="With --release: leave out feature_nf_look")
    ap.add_argument("--sec1-ext", action="store_true",
                    help="With --release: add feature_sec1_ext (+64 KiB of Section 1 for module code and gates). "
                         "On by default for full-art / full-ux in layout v2")
    ap.add_argument("--sec1-ext2", action="store_true",
                    help="With --release: add feature_sec1_ext2 (another 124 KiB of Section 1, used once the first part is full; "
                         "port/docs/v0.5.4_space.md). Opt-in, off by default, needs feature_sec1_ext, layout v2")
    ap.add_argument("--no-sec1-ext", action="store_true", help="With --release: leave out feature_sec1_ext (and feature_btn_fn)")
    ap.add_argument("--btn-fn", action="store_true",
                    help="With --release: add feature_btn_fn (#159: Delete and SCP rows in Button Function, needs "
                         "feature_sec1_ext). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-btn-fn", action="store_true", help="With --release: leave out feature_btn_fn")
    ap.add_argument("--selftest", action="store_true",
                    help="With --release: add feature_selftest (on-camera self-test, runs only if EM10MOD/SELFTEST.TXT exists, "
                         "needs feature_sec1_ext). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-selftest", action="store_true", help="With --release: leave out feature_selftest")
    ap.add_argument("--play-name", action="store_true",
                    help="With --release: add feature_play_name (#164: PLAY -> INFO shows the look name from the picture's "
                         "EXIF UserComment; experimental, OFF by default; needs full-art/full-ux, layout v2)")
    ap.add_argument("--iso-floor", action="store_true",
                    help="With --release: add feature_iso_floor (#42: ISO-Auto Default offers LOW; experimental, OFF by default)")
    ap.add_argument("--tl-looks", action="store_true",
                    help="With --release: add feature_tl_looks (#161: looks stay selected in time-lapse movie mode; "
                         "experimental, OFF by default)")
    ap.add_argument("--art-types", action="store_true",
                    help="With --release: add feature_art_types (every ART type, so all 31 look slots, in the photo, ART "
                         "and movie quick menus; experimental, OFF by default)")
    ap.add_argument("--mix-scale", action="store_true",
                    help="With --release: wide colour mix, LOOKS.BIN matrixScale 1 (#35; experimental, OFF by default; "
                         "port/docs/v0.5.2_mix_range.md)")
    ap.add_argument("--mix-scale2", action="store_true",
                    help="With --release --mix-scale: camera PROBE build (matrixScale 2, coefficient limit opened). "
                         "Not for daily use")
    ap.add_argument("--look-hms", action="store_true",
                    help="With --release: apply a look's Highlights / Midtones / Shadows (LOOKS.BIN +35..37) with the camera's "
                         "own tone control (port/docs/look_hms.md). On by default for full-art / full-ux in layout v2; needs --sec1-ext")
    ap.add_argument("--look-wb", action="store_true",
                    help="With --release or --module: add feature_look_wb, white balance per look (port/docs/v0.5.4_look_wb.md). "
                         "Off by default, emulator-only; needs --sec1-ext (a full build also needs --sec1-ext2)")
    ap.add_argument("--look-iso", action="store_true",
                    help="With --release or --module: add feature_look_iso, ISO per look (port/docs/v0.5.4_look_iso.md). "
                         "Off by default, emulator-only; needs --sec1-ext (a full build also --sec1-ext2)")
    ap.add_argument("--look-curves", action="store_true",
                    help="With --release or --module: add feature_look_curves, red / green / blue tone curves per look "
                         "(port/docs/v0.5.4_look_curves.md). Off by default, emulator-only; needs --sec1-ext (a full build "
                         "also needs --sec1-ext2)")
    ap.add_argument("--look-sharp", action="store_true",
                    help="With --release: add feature_look_sharp, sharpness per look for ART looks (port/docs/om3_films.md). "
                         "Off by default, emulator-only; needs --sharp-off")
    ap.add_argument("--grid-cross", action="store_true",
                    help="With --release or --module: add feature_grid_cross, Cross and Ticks as Displayed Grid "
                         "(port/docs/v0.5.4_lines.md). Off by default, emulator-only; needs --sec1-ext (a full build also --sec1-ext2)")
    ap.add_argument("--level-line", action="store_true",
                    help="With --release or --module: add feature_level_line, a line that turns with the camera in place of the level gauge "
                         "(port/docs/v0.5.4_lines.md). Off by default, emulator-only; needs --sec1-ext (a full build also --sec1-ext2)")
    ap.add_argument("--no-look-hms", action="store_true", help="With --release: leave out feature_look_hms")
    ap.add_argument("--myset-recall", action="store_true",
                    help="With --release: offer MySet 1..4 recall in Button Function (#46 experiment, needs feature_btn_fn)")
    ap.add_argument("--myset-save", action="store_true",
                    help="With --release --myset-recall: 'save MySet 1..4' button actions (#46 experiment, writes the camera's MySet storage)")
    ap.add_argument("--myset-menu", action="store_true",
                    help="With --release: MySet presets C1..C4 in Shooting Menu 1 -> Reset / Custom Modes (#46)")
    ap.add_argument("--panapring", action="store_true",
                    help="With --release: add feature_panapring (Panasonic lens aperture-ring SSC polling & A/M/C(A/M) Av override). "
                         "On by default for full-art / full-ux in layout v2 from v0.5.2 (camera-tested only with the DJI 15 mm, #127)")
    ap.add_argument("--no-panapring", action="store_true", help="With --release: leave out feature_panapring")
    ap.add_argument("--del-yes", action="store_true",
                    help="With --release: add feature_del_yes (#155: single-picture Erase prompt opens on Yes, 1 byte in place). "
                         "On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-del-yes", action="store_true", help="With --release: leave out feature_del_yes")
    ap.add_argument("--movie-s2", action="store_true",
                    help="With --release: add feature_movie_s2 (#156: shutter button always starts/stops recording in Video mode, "
                         "REC no longer does there; 3 x 2 B in place). On by default for full-art / full-ux in layout v2")
    ap.add_argument("--no-movie-s2", action="store_true", help="With --release: leave out feature_movie_s2")
    ap.add_argument("--movie-s2-noaf", action="store_true",
                    help="With --release --movie-s2: Shutter Function without half-press AF (no ReleaseMovie probe, "
                         "registration (0,0,3))")
    ap.add_argument("--movie-s2-af", action="store_true",
                    help="With --release --movie-s2: camera probe, half-press AF in Video with Shutter records "
                         "(port/docs/v0.5.2_video_halfpress_af.md; not with --movie-s2-noaf)")
    ap.add_argument("--movie-s2-tolerant", action="store_true",
                    help="With --release --movie-s2: camera test, a short shutter press starts recording even before the "
                         "recorder is ready (port/docs/v0.5.2_shutter_focus_combined.md A-start; not with "
                         "--movie-s2-noaf or --movie-s2-af)")
    ap.add_argument("--movie-s2-focus", action="store_true",
                    help="With --release --movie-s2-tolerant: camera test, half-press focus in Video with Shutter records "
                         "(port/docs/v0.5.2_shutter_focus_combined.md A5)")
    ap.add_argument("--boot-look", action="store_true",
                    help="With --release: add feature_boot_look (the saved look shows at boot without a first half-press; needs "
                         "feature_sec1_ext, layout v2). Opt-in, emulator-only (port/docs/v0.5.2_10a_boot_look.md)")
    ap.add_argument("--button-pickers", action="store_true",
                    help="Add assignable Picture Mode, Aspect Ratio and Photo Border pickers (layout v2)")
    ap.add_argument("--scp-toggle", action="store_true",
                    help="With --release: add feature_scp_toggle (Button Function action 'Toggle SCP'). Opt-in, emulator-only")
    ap.add_argument("--scp-button", action="store_true",
                    help="With --release --scp-toggle: add feature_scp_button (a real Off for the SCP button, Toggle SCP on L-Fn and the "
                         "arrow buttons, Screenshot on Delete / SCP; port/docs/scp_button.md). Opt-in, off by default")
    ap.add_argument("--high-res", action="store_true",
                    help="With --release --pro-capture --menu-a2: add feature_high_res (Shooting Menu 1 rows High Res Shot, an 80 MP raw file from "
                         "the camera's 8-frame sensor-shift burst, and Live ND Shooting; port/docs/high_res.md). Opt-in, off by default")
    ap.add_argument("--boot-refresh", action="store_true",
                    help="With --release --boot-look: add feature_boot_refresh (refresh the live view look after the boot load, "
                         "and a test button action 'Refresh look'). Opt-in, emulator-only")
    ap.add_argument("--lens-corr", action="store_true",
                    help="With --release: add feature_lens_corr (button function that turns distortion and colour fringe "
                         "correction off and on). Opt-in, off by default, layout v2 only (basic use camera-tested, see the doc)")
    ap.add_argument("--screenshot", action="store_true",
                    help="With --release: add feature_screenshot (button function that saves the screen as a PNG file on the "
                         "card). Opt-in, off by default, layout v2 only (basic use camera-tested, see the doc)")
    ap.add_argument("--small-target", action="store_true",
                    help="With --release: add feature_small_target (AF area Small: one focus point with a focus area about half "
                         "as large). Opt-in, off by default, layout v2 with the Section 1 extension only (see the doc)")
    ap.add_argument("--pro-capture", action="store_true",
                    help="With --release: add feature_pro_capture (drive modes Pro CapH / Pro CapL: the camera's own Pro Capture; opt-in, "
                         "layout v2 with the Section 1 extension and feature_border)")
    ap.add_argument("--menu-a2", action="store_true",
                    help="With --release: add feature_menu_a2 (Custom Menu page A2: AF settings, Preset MF, Drive Mode Customization; opt-in, "
                         "needs --small-target)")
    ap.add_argument("--usb-charge-log", action="store_true",
                    help="With --release: add feature_usb_charge_log (phase-1 read-only USB charger logger to "
                         "EM10MOD/USBCHG.TXT, needs feature_sec1_ext, layout v2). Opt-in, off by default")
    ap.add_argument("--usb-live", action="store_true",
                    help="With --release: add feature_usb_live (phase-2 Part A: keep live view on wall adapter src==4 "
                         "when EM10MOD/USBLIVE.ON is present at start-up; needs feature_sec1_ext + feature_sd_loader, "
                         "layout v2). Opt-in, off by default")
    ap.add_argument("--usb-charge-on", action="store_true",
                    help="With --release: add feature_usb_charge_on + feature_usb_charge_log (phase-2 Part B: "
                         "charge while camera is on when EM10MOD/USBCHG.ON is present and all Decision 7/8 guards "
                         "pass; needs feature_sec1_ext, layout v2). Opt-in, off by default")
    ap.add_argument("--trace", action="store_true",
                    help="With --release: add feature_trace (Phase 2 on-camera event & CA-state ring buffer -> "
                         "EM10MOD/TRACE.TXT; opt-in, off by default, layout v2 + feature_sec1_ext)")
    ap.add_argument("--debug-log", action="store_true",
                    help="opt-in: with EM10MOD/DEBUG.TXT on the card, log to EM10MOD/CADLOG.TXT (#197, off by default)")
    ap.add_argument("--settings-probe", action="store_true",
                    help="opt-in camera probe, test builds only: a marked block in the unused end of the settings memory, "
                         "reported in EM10MOD/CADLOG.TXT (#198; needs --debug-log)")
    ap.add_argument("--play", action="store_true",
                    help="With --release: add feature_play (key presses scripted in EM10MOD/PLAY.TXT; needs feature_sec1_ext + "
                         "feature_sd_loader, layout v2). Opt-in, off by default, emulator-only")
    ap.add_argument("--battery-pct", action="store_true",
                    help="With --release or --module: add feature_battery_pct (battery percentage in live view; needs "
                         "feature_sec1_ext, layout v2). Opt-in, off by default, emulator-only")
    ap.add_argument("--battery-pct-raw", action="store_true",
                    help="With --battery-pct: show the A/D count instead of the percentage (calibration; 10-bit scale in steps of 4)")
    ap.add_argument("--layout", choices=LAYOUTS, default=None,
                    help="Placement layout (#51): v2 (default: relocation window + packed gates) or legacy "
                         "(pre-#51 placement, safe gate placement). Recipes record layout only for v2; no key = legacy")
    ap.add_argument("--force-release", action="store_true", help="Allow --release to replace a differing committed edits.json")
    ap.add_argument("--gate-b", action="store_true", help=argparse.SUPPRESS)  # deprecated no-op (gate removed); kept so old commands still work
    args = ap.parse_args()
    if args.variant and not args.from_edits:
        ap.error("--variant is only valid with --from-edits")
    if args.force_release and not args.release:
        ap.error("--force-release is only valid with --release")
    if args.no_video_rot and (args.video_rot or not args.release):
        ap.error("--no-video-rot is only valid with --release, without --video-rot")
    # #125: from v0.4.1, vertical-video rotation is part of every release build whose target carries the Sec 6
    # extension it lives in (full-art, full-ux) unless --no-video-rot. Older targets build as before.
    if args.release and args.ux not in DIAGNOSTIC_UX and not args.no_video_rot and not args.video_rot and not (args.ux and args.film_entry):
        args.video_rot = "feature_sec6_ext" in release_modules(args.ux or "art_filter", args.film_entry)[0]
    for opt in ("movie_rate", "movie_still_fx", "lv_bloom", "border", "crash_log", "exif_name", "xpan", "movie_log", "rec_limit", "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look", "panapring", "del_yes", "movie_s2", "sec1_ext", "btn_fn", "selftest", "look_hms"):
        if getattr(args, "no_" + opt) and (getattr(args, opt) or not args.release):
            ap.error(f"--no-{opt.replace('_', '-')} is only valid with --release, without --{opt.replace('_', '-')}")
    if args.border and args.no_movie_still_fx:
        ap.error("--border needs the still-only job gate (feature_movie_still_fx): it cannot be combined with "
                 "--no-movie-still-fx, or the border would be painted into video frames")
    # docs/movie_4k_stutter.md: both fixes are part of every release build whose target carries the Sec 6 extension
    # (full-art, full-ux). Fix 1 needs the v2 relocation window; in layout legacy it is left out and the release says so.
    release_notes: list[str] = []
    if args.ux in DIAGNOSTIC_UX:
        release_notes.append("DIAGNOSTIC boot test of the Section 1 extension. No film looks or other Caduceus features. "
                             "Read the result on Setup -> Firmware (port/docs/v0.5.2_sec1_ext_probe.md)")
    elif args.release and not (args.ux and args.film_entry) and "feature_sec6_ext" in release_modules(
            args.ux or "art_filter", args.film_entry)[0]:
        if not args.no_movie_still_fx:
            args.movie_still_fx = True
        if not args.no_movie_rate and not args.movie_rate:
            if (args.layout or DEFAULT_LAYOUT) == "v2":
                args.movie_rate = True
            else:
                msg = ("movie frame rate (feature_movie_rate) is NOT included: it does not fit layout legacy "
                       "(Sec 1/Sec 2 tails are full). Film sims in ART slots keep the stock movie frame rate of "
                       "their ART filter (e.g. 10 fps at 4K 30p in the Soft Focus slot). Use --layout v2.")
                release_notes.append(msg)
                print(f"WARNING: {msg}", file=sys.stderr)
        # #144 / #142: borders, crash logger, EXIF look name, XPan and movie log are on by default from v0.5.0 (layout v2).
        # Diagnostic space probes stay minimal, and a border needs the still-only job gate, so --no-movie-still-fx also leaves it out.
        if (args.layout or DEFAULT_LAYOUT) == "v2" and not (args.space_probe or args.space_probe_early):
            if not args.no_border and args.movie_still_fx:
                args.border = True
            if not args.no_crash_log:
                args.crash_log = True
            # #166: needs the rate hook of feature_movie_rate, so --no-movie-rate also leaves it out.
            if not args.no_lv_bloom and args.movie_rate and "feature_art_ux" in release_modules(
                    args.ux or "art_filter", args.film_entry)[0]:
                args.lv_bloom = True
            if not args.no_exif_name:
                args.exif_name = True
            if not args.no_rec_limit:
                args.rec_limit = True
            if not args.no_filename_us:
                args.filename_us = True
            if not args.no_focus_ring:
                args.focus_ring = True
            if not args.no_lens_info and args.focus_ring:
                args.lens_info = True
            if not args.no_ev_iso_step and "feature_min_ss" in release_modules(
                    args.ux or "art_filter", args.film_entry)[0]:
                args.ev_iso_step = True
            if not args.no_peaking_page:
                args.peaking_page = True
            if not args.no_nf_look and "feature_art_ux" in release_modules(
                    args.ux or "art_filter", args.film_entry)[0]:
                args.nf_look = True
            if not args.no_sec1_ext:
                args.sec1_ext = True
                if not args.no_btn_fn:
                    args.btn_fn = True
                if not args.no_selftest:
                    args.selftest = True
                if not args.no_look_hms:
                    args.look_hms = True
            if not args.no_xpan:
                args.xpan = True
            if not args.no_movie_log:
                args.movie_log = True
            if not args.no_panapring:
                args.panapring = True
            if not args.no_del_yes:
                args.del_yes = True
            if not args.no_movie_s2:
                args.movie_s2 = True
    if args.movie_s2_noaf and not args.movie_s2:
        ap.error("--movie-s2-noaf needs --movie-s2 (on by default for full-art / full-ux)")
    if args.movie_s2_af and (not args.movie_s2 or args.movie_s2_noaf):
        ap.error("--movie-s2-af needs --movie-s2 without --movie-s2-noaf")
    if args.movie_s2_tolerant and (not args.movie_s2 or args.movie_s2_noaf or args.movie_s2_af):
        ap.error("--movie-s2-tolerant needs --movie-s2 without --movie-s2-noaf and --movie-s2-af")
    if args.movie_s2_focus and not args.movie_s2_tolerant:
        ap.error("--movie-s2-focus needs --movie-s2-tolerant")
    if args.mix_scale2 and not args.mix_scale:
        ap.error("--mix-scale2 needs --mix-scale")
    if args.high_res and not (args.pro_capture and args.menu_a2):
        ap.error("--high-res needs --pro-capture and --menu-a2")
    if args.scp_button and not args.scp_toggle:
        ap.error("--scp-button needs --scp-toggle")
    if args.sec1_ext2 and not args.sec1_ext:
        ap.error("--sec1-ext2 needs --sec1-ext")
    if args.look_wb and not args.sec1_ext:
        ap.error("--look-wb needs --sec1-ext")
    if args.look_iso and not args.sec1_ext:
        ap.error("--look-iso needs --sec1-ext")
    if args.look_curves and not args.sec1_ext:
        ap.error("--look-curves needs --sec1-ext")
    if args.look_sharp and not args.sharp_off:
        ap.error("--look-sharp needs --sharp-off")
    if (args.grid_cross or args.level_line) and not args.sec1_ext:
        ap.error("--grid-cross and --level-line need --sec1-ext")
    if args.boot_refresh and not args.boot_look:
        ap.error("--boot-refresh needs --boot-look")
    args.myset_keep_btn = bool(args.release and (args.myset_recall or args.myset_menu))   # presets never touch the buttons
    if args.myset_save and not args.myset_recall:
        ap.error("--myset-save needs --myset-recall")
    if args.usb_charge_on and args.release:
        args.usb_charge_log = True
    if args.battery_pct_raw and not args.battery_pct:
        ap.error("--battery-pct-raw needs --battery-pct")
    rel_flags = [f for f in RELEASE_FLAG_MODULES if getattr(args, f, False)]
    module_flags = ("battery_pct", "battery_pct_raw")   # these also work with a --module dev build
    if rel_flags and not args.release and not (args.module and set(rel_flags) <= set(module_flags)):
        ap.error(f"--{rel_flags[0].replace('_', '-')} is only valid with --release "
                 "(--package-all builds caduceus_art_ux_sharp_off / caduceus_art_ux_tier1)")

    cfg = load_cfg()
    stock_bytes, comps, by_kind = check_stock_and_decode(cfg)

    if args.from_edits:
        if args.ux or args.film_entry or args.module or args.package_all or args.release or args.emit_edits or args.package or args.no_art_thumbnails:
            ap.error("--from-edits cannot be combined with build/edit flags")
        out = apply_release(cfg, by_kind, args.from_edits, args.dist or (ROOT / "dist"), args.variant)
        print(f"Built release tree {out['dist']} from {args.from_edits}")
        print(f"  DCOLYMP/E1409999.BIN  {out['patch_len']:,} B  {out['patch_sha']}")
        print(f"  restore/E1409999.BIN  {out['restore_len']:,} B  {out['restore_sha']}")
        print(f"  EM10MOD/LOOKS.BIN     {out['looks_sha']}")
        return

    if args.release:
        if args.module or args.package_all or args.emit_edits or args.package or args.no_art_thumbnails:
            ap.error("--release cannot be combined with --module/--package-all/--emit-edits/--package/--no-art-thumbnails")
        if args.ux and args.film_entry:
            ap.error("--ux and --film-entry are mutually exclusive")
        ux = args.ux or "art_filter"
        try:
            out = build_release(cfg, by_kind, args.release, ux, args.fw_version,
                                args.dist or (ROOT / "dist" / args.release), args.with_art_thumbnails,
                                args.force_release, film_entry=args.film_entry,
                                extra_modules=[RELEASE_FLAG_MODULES[f] for f in rel_flags] or None,
                                layout=args.layout, notes=release_notes or None)
        except RuntimeError as exc:
            if not is_fit_error(exc):
                raise
            sys.exit(f"{args.release}: this option combination DOES NOT FIT in layout "
                     f"{args.layout or DEFAULT_LAYOUT}; nothing built. ({exc})\n"
                     "Layout legacy is tighter than v2 (Sec 7 tail is no gate pool for Sec 2..6 sites): try --layout v2 "
                     "(port/docs/movie_log.md, space_budget.md).")
        print(f"Built {args.release} ({out['ux']}, firmware {args.fw_version}) -> {out['dist']}")
        print(f"  DCOLYMP/E1409999.BIN  {out['patch_len']:,} B  {out['patch_sha']}")
        print(f"  restore/E1409999.BIN  {out['restore_len']:,} B  {out['restore_sha']}")
        print(f"  EM10MOD/LOOKS.BIN     {out['looks_sha']}")
        print(f"  edits.json            {out['edits_json']} ({out['spans']} spans)")
        return

    if args.with_art_thumbnails:
        ap.error("--with-art-thumbnails is only valid with --release (and is not supported yet)")

    if args.package_all:
        if args.ux or args.film_entry or args.module or args.no_art_thumbnails:
            ap.error("--package-all cannot be combined with --ux, --film-entry, --module, or --no-art-thumbnails")
        package_all(cfg, stock_bytes, comps, by_kind)
        return

    if args.ux and args.module:
        ap.error("--ux cannot be combined with --module")
    if args.film_entry and args.module and "feature_caduceus" not in args.module:
        ap.error("--film-entry with --module is only valid for feature_caduceus")
    if args.ux and args.film_entry:
        ap.error("--ux and --film-entry are mutually exclusive")

    entry_mode = args.film_entry
    if args.ux:
        modules = list(TARGETS[UX_TARGETS[args.ux]])
        if args.no_art_thumbnails:
            if args.ux != "art_filter":
                ap.error("--no-art-thumbnails is only valid with --ux art_filter")
            modules = [m for m in modules if m != "feature_art_thumbnails"]
    elif args.module:
        if args.no_art_thumbnails:
            ap.error("--no-art-thumbnails is only valid with --ux art_filter")
        modules = args.module + [RELEASE_FLAG_MODULES[f] for f in rel_flags]
    elif args.film_entry:
        target = FILM_ENTRY_TARGETS[args.film_entry]
        modules = list(TARGETS[target])
        # "full-ux" selects the full-ux target but the core module's entry mode is "both".
        entry_mode = TARGET_FILM_ENTRY.get(target, args.film_entry)
    else:
        ap.error("Specify --ux, --film-entry, --module, or --package-all")

    spec, rows, comp_patches = build_dev_modules(
        cfg, by_kind[0x100]["dec"], modules, film_entry=entry_mode, layout=args.layout, version=args.fw_version
    )
    if args.emit_edits:
        args.emit_edits.parent.mkdir(parents=True, exist_ok=True)
        args.emit_edits.write_text(json.dumps(spec, indent=2) + "\n")
        print(f"Wrote {args.emit_edits} ({len(rows)} edits)")
    if args.package:
        if args.package.name.upper() == "E1409999.BIN":
            raise RuntimeError("Phase 3 safety guard: do not emit card-flashable E1409999.BIN before Gate B!")
        sha, length, diff_b, c102_audit = emit_pkg(cfg, comps, by_kind, spec["edits"], args.package, comp_patches)
        c102_note = f", 0x102 diff {c102_audit['changed_bytes']} B" if c102_audit else ""
        print(f"Wrote {args.package} ({length} B, 0x100 diff {diff_b} B{c102_note}, sha256 {sha})")


if __name__ == "__main__":
    main()
