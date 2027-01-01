"""Crash record dump (EM10MOD/CRASH.BIN, issue #142) for E140 v1.1.

Three pieces:
  - C0 (`hk`, 34 B span, 22 B live) IN PLACE inside `nmi_handler` (`0x60059aab..0x60059acd`), replacing its two
    debug prints. No Section 0 padding is used (AGENTS.md rule 5; the #142 safety review, git history 1.3).
    Tests COPIED (`0xa272e474`) bit 0 (Sec 1 copied, layout v2) or bit 5 (Sec 6 copied, layout legacy)
    before jumping to `cl_nmi`; closed gate = the stock CPU dispatch minus the two prints.
  - C1 (`cl_nmi`, ~600 B): transparent, lock-free, call-free NMI hook (Sec 1 tail `0x60210080`
    in `--layout v2` for full early-boot coverage; Sec 6 ext `0x61228800` in `--layout legacy`
    for post-Sec-6 coverage). Writes per-CPU 3,132-B slots at uncached `R = 0xa2ae8100`.
  - C2 (`cl_first`, ~250 B) in Sec 6 ext (`0x61228c00`), called from `feature_sd_loader`'s
    `sd_gate` once `LOOKS.BIN` loads. Clears RAM marks BEFORE `fopen("C:\\EM10MOD\\CRASH.BIN", "wb")` and brackets the
    file I/O with a write-in-progress word (a crash inside the write cannot loop; see `cl_first.s.in`).

All addresses and stock-byte assertions are verified on stock E140 v1.1 (`port/docs/crash_log.md`).
"""
from __future__ import annotations

import importlib.util
import re
import struct
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def _load_fmt():
    p = ROOT / "port/scripts/e140_crash.py"
    spec = importlib.util.spec_from_file_location("e140_crash_fmt", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


F = _load_fmt()

BASE = 0x60020020

# Verified E140 v1.1 runtime addresses (port/docs/crash_log.md)
R = 0xA2AE8100
FIXED_RAM_RANGES = [(R, R + F.NCPU * F.SLOT)]
R_FREE = (0x62AE80C0, 0x63000000)
FRAMES = 0x62AE8000
RING = 0xA26A089C
ABORT = 0xA26A0890
RECBLK = 0xA26A1AA4
TCB = (0x621A630C, 0x62661684, 0x6267C09C)
STATE_LO = 0x622CA680
P_BASE = 0xA1B00000
P_POOL1_LO = 0xA1F8D800
P_POOL1_HI = 0xA1F98440
P_MAGIC = 0x50343145  # 'E14P'
XCODE = 0x8FF000B0
SECT = 0xA272E474
WMODE = 0xA2715FF0
ADDEC = 0x9A000000
RAM = 0x08000000

# C0 in-place hook span in nmi_handler (0x60059a9d..0x60059cee): two dbg_printf calls + CPU dispatch
SITE = 0x60059AAB
SITE_END = 0x60059ACD
SITE_OLD = bytes.fromhex(
    "fcdcfc740760dd4e8afcfff01c" "3250801eaa00c927" "fcdc187507" "60dd398afcfff01c")
assert len(SITE_OLD) == SITE_END - SITE == 34
BACK = SITE_END - 8          # 0x60059ac5: displaced CPU dispatch inside the hook (closed-gate path)
CPU1_PATH = 0x60059AE5       # stock `bne` target of the CPU dispatch
DBG_PRINTF = 0x600224FF
HANDLER = (0x60059A9D, 0x60059CEE)

# Write-in-progress word (boot-loop guard): the 4 B right after the 3 slots, uncached, outside every slot
GUARD_MAGIC = 0x57524954  # 'WRIT'

# Placement addresses
C1_V2_AT = 0x60210080       # Sec 1 tail (0x60210078..0x60210800, 8 B head guard)
C1_V2_LIMIT = 0x60210480
C1_LEGACY_AT = 0x61228800   # Sec 6 ext window (0x61228800..0x61228c00)
C1_LEGACY_LIMIT = 0x61228C00
CL_FIRST_AT = 0x61228C00    # Sec 6 ext window (0x61228c00..0x61229000, both layouts)
CL_FIRST_LIMIT = 0x61229000

BAD_INSNS = {
    "mul", "mulu", "div", "divu", "ext", "setlb", "llt", "lne", "leq", "lra",
    "lcc", "lcs", "trap", "rti", "rets", "retf", "calls",
}

# Stock E140 v1.1 byte checks (port/docs/crash_log.md section 9)
NEED = (
    (0x60020068, "fccd884b79a2fccc00af1c62ddf9030000e04c", "boot .bss clear (zeroes COPIED 0xa272e474)"),
    (0x600201DB, "fccc00080d60fc8180d91862fcdc00006b40fcdd000003a0fcc00000fd9fcd5512f020", "stage-0 loads 0x60030000..0x600d0800"),
    (0x600219D5, "6070a000c807db70a000d9de0000", "wdt_hw_set tail: d0=0 with cmp 0,d0 flags"),
    (0x60022782, "fac88000c505", "malloc: <= 128 B is class 0"),
    (0x600227B1, "df0004", "malloc: ret [],4"),
    (0x600227B6, "fcc8c0e7bca1c40dfcc8406dbda1c605", "free: class-0 pool bounds"),
    (0x600227C9, "fcc800d8f8a1c40efcc84085f9a1c606", "free: class-1 pool bounds"),
    (0x600227DD, "fcc8408ddda1c413fcc80058e8a1c60b", "free: class-2 pool bounds"),
    (0x60022801, "df0004", "free: ret [],4"),
    (0x60045864, "178001f29cfca574e472a2f214fc8174e472a2df", "load_section: sets bit id-1 of COPIED 0xa272e474"),
    (0x60055250, "fc812080ae62fc803080ae62", "NMI stub CPU0: d0->+0x20, a0->+0x30"),
    (0x60055293, "5800fc810880ae625804fc810c80ae623cfc800480ae62", "NMI stub CPU0: PSW/PC/SP"),
    (0x600552C0, "fc816080ae62fc807080ae62", "NMI stub CPU1"),
    (0x60055330, "fc81a080ae62fc80b080ae62", "NMI stub CPU2"),
    (0x6005616F, "fca40800009a", "ADDEC CPU0 ADDR"),
    (0x60056182, "fca40c00009a", "ADDEC CPU0 R DATA"),
    (0x60056195, "fca41000009a", "ADDEC CPU0 W DATA"),
    (0x600561A8, "fca41400009a", "ADDEC CPU0 STATUS"),
    (0x600561F8, "fca40801009a", "ADDEC CPU1 +0x100"),
    (0x6005627A, "fca40802009a", "ADDEC CPU2 +0x200"),
    (0x600589D9, "fc81b000f08f", "sys_down_req: XCODE 0x8ff000b0"),
    (0x60059AA2, "8001dd077ffcff0000", "nmi_handler: mov 1,d0; call wdt_hw_set,[],0"),
    (0x60059AAB, SITE_OLD.hex(), "C0 span: 2x (mov imm,a0; call dbg_printf) around the CPU dispatch"),
    (0x60059ACD, "fca00c631a62fccf0080ae62f8601018", "nmi_handler CPU0 TCB/frame/tid"),
    (0x60059AF6, "fca084166662fccf4080ae62f8601018", "nmi_handler CPU1 TCB/frame/tid"),
    (0x60059B1F, "fca09cc06762fccf8080ae62f8601018", "nmi_handler CPU2 TCB/frame/tid"),
    (0x60059C18, "300089", "nmi_handler: NMIINTREG"),
    (0x60059C28, "304480", "nmi_handler: SYSERRREG"),
    (0x600668C1, "305080fcdcf05f71a21c54f300", "bus_modeget: WMODE 0xa2715ff0"),
    (0x603EC95C, "fca490086aa2", "REC abort word 0xa26a0890"),
    (0x603F1D0D, "fb154804fcc19c086aa2", "capture history ring 0xa26a089c"),
    (0x603F98BD, "fca5a41a6aa2", "REC working block 0xa26a1aa4"),
    (0x60634D6B, "00cd9b13f02cdf0004", "fopen: ret [],4"),
    (0x60634DED, "dfb010", "fclose: ret [d2,a2,a3],16"),
    (0x60634DF0, "4704878293", "fwrite: a0/d0/d1/a1"),
    (0x60634E7B, "dff018", "fwrite: ret [d2,d3,a2,a3],24"),
)


def _disasm(objdump: Path, blob: bytes, base: int) -> list[tuple[int, str, str]]:
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "b.bin"
        p.write_bytes(blob)
        txt = subprocess.run(
            [str(objdump), "-b", "binary", "-m", "am33-2", "-D", f"--adjust-vma={base:#x}", str(p)],
            capture_output=True, text=True, check=True,
        ).stdout
    out = []
    for line in txt.splitlines():
        m = re.match(r"^\s*([0-9a-f]+):\s+[0-9a-f ]+?\t(\S+)\s*(.*)$", line)
        if m:
            args = re.sub(r"\s+", " ", m.group(3).split("#")[0].strip()).replace(", ", ",")
            out.append((int(m.group(1), 16), m.group(2), args))
    return out


def _subst(template: str, mapping: dict) -> str:
    def repl(m):
        k = m.group(1)
        if k not in mapping:
            raise KeyError(f"Missing template key {{{k}}}")
        return str(mapping[k])
    return re.sub(r"\{([a-zA-Z0-9_]+)\}", repl, template)


def _check_stock(main_dec: bytes, objdump: Path) -> None:
    for addr, hex_b, what in NEED:
        raw = bytes.fromhex(hex_b)
        got = main_dec[addr - BASE : addr - BASE + len(raw)]
        if got != raw:
            raise RuntimeError(f"feature_crash_log: stock mismatch at {addr:#x} ({what}): got {got.hex()}, want {hex_b}")
    # NMI handler linear decode: the span is exactly the two prints + CPU dispatch, and nothing enters it
    ins = _disasm(objdump, main_dec[HANDLER[0] - BASE : HANDLER[1] - BASE], HANDLER[0])
    at = {a for a, _, _ in ins}
    if not {SITE, SITE_END, CPU1_PATH} <= at:
        raise RuntimeError("feature_crash_log: hook span/targets not on instruction boundaries in nmi_handler")
    if any(op.startswith(".") or op == "(bad)" for _, op, _ in ins):
        raise RuntimeError("feature_crash_log: undecodable instruction in nmi_handler")
    span = [(a, op, args) for a, op, args in ins if SITE <= a < SITE_END]
    ops = [op for _, op, _ in span]
    calls = [args for _, op, args in span if op == "call"]
    if ops != ["mov", "call", "mov", "exthu", "cmp", "bne", "mov", "call"] or any(
        not c.startswith(f"{DBG_PRINTF:#x},") for c in calls
    ) or span[5][2] != f"{CPU1_PATH:#x}" or span[2][0] != SITE + 13 or span[6][0] != SITE + 21:
        raise RuntimeError(f"feature_crash_log: nmi_handler span is not 2 prints + CPU dispatch: {span}")
    for a, op, args in ins:
        if op[:1] in "bjl" and not SITE <= a < SITE_END:
            for t in re.findall(r"0x([0-9a-f]{8})", args):
                if SITE < int(t, 16) < SITE_END:
                    raise RuntimeError(f"feature_crash_log: nmi_handler branch from {a:#x} lands inside the hook span")
    # no 32-bit literal (cached/uncached/physical alias) pointing into the span anywhere in the main image
    for tgt in range(SITE, SITE_END):
        for alias in (tgt, tgt | 0x80000000, tgt & 0x1FFFFFFF, (tgt & 0x1FFFFFFF) | 0xA0000000):
            pos = main_dec.find(struct.pack("<I", alias))
            if pos >= 0:
                raise RuntimeError(f"feature_crash_log: literal {alias:#x} into the hook span at file+{pos:#x}")


def _store_ops(ins: list[tuple[int, str, str]]) -> list[tuple[int, str]]:
    out = []
    for a, op, args in ins:
        if op in ("mov", "movhu", "movbu") and args.endswith(")"):
            out.append((a, f"{op} {args}"))
        elif op == "movm" and args.endswith("(sp)"):
            out.append((a, f"{op} {args}"))
    return out


def _sub_map(version: str, sect_mask: int) -> dict:
    if F.PSTATE_LEN != 128 or F.RING_LEN != 0x448 or F.FRAMES_LEN != 0xC0 or F.NCPU != 3:
        raise RuntimeError("feature_crash_log: format constants mismatch")
    if not (R_FREE[0] <= R - 0x40000000 and R - 0x40000000 + F.FILE_LEN <= R_FREE[1]):
        raise RuntimeError("feature_crash_log: record region R outside audited free window")
    if not (2048 < F.FILE_LEN <= 16384):
        raise RuntimeError("feature_crash_log: FILE_LEN must fit Class-2 malloc")
    if not (-128 <= ABORT - RING < 128 and 0 <= RECBLK - RING < 0x8000):
        raise RuntimeError("feature_crash_log: ring displacements out of d8/d16 range")
    off = {k.lower(): hex(v) for k, v in vars(F).items() if k.startswith("O_") and isinstance(v, int)}
    off.update({f"o_wmode{4 * i}": hex(F.O_WMODE + 4 * i) for i in (1, 2)})
    off.update({f"o_addec{4 * i}": hex(F.O_ADDEC + 4 * i) for i in (1, 2, 3)})
    flags = {k.lower(): v for k, v in vars(F).items() if k.startswith("F_") and isinstance(v, int)}
    magic_ok = struct.unpack("<I", F.MAGIC_OK)[0]
    magic_busy = struct.unpack("<I", F.MAGIC_BUSY)[0]
    return dict(
        off,
        **flags,
        f_pm_pstate=F.F_PM | F.F_PSTATE,
        r=hex(R),
        slot=hex(F.SLOT),
        frames=hex(FRAMES),
        ring=hex(RING),
        ring_len=hex(F.RING_LEN),
        magic_ok=hex(magic_ok),
        magic_busy=hex(magic_busy),
        magic_busy_neg=hex((-magic_busy) & 0xFFFFFFFF),
        ram0_neg=hex((-0x60000000) & 0xFFFFFFFF),
        version=F.VERSION,
        tcb0=hex(TCB[0]),
        tcb1=hex(TCB[1]),
        tcb2=hex(TCB[2]),
        tcb_lim=hex(RAM - 0x100),
        sp_lim=hex(RAM - F.STACK_LEN),
        state_lo=hex(STATE_LO),
        p_base=hex(P_BASE),
        p_pool1_lo=hex(P_POOL1_LO),
        p_pool1_neg=hex((-P_POOL1_LO) & 0xFFFFFFFF),
        p_pool1_span=hex(P_POOL1_HI - P_POOL1_LO),
        p_magic=hex(P_MAGIC),
        xcode=hex(XCODE),
        sect=hex(SECT),
        sect_mask=hex(sect_mask),
        abort_d=ABORT - RING,
        recblk_d=RECBLK - RING,
        wmode=hex(WMODE),
        addec=hex(ADDEC),
        body=hex(F.BODY),
        body_words=(F.SLOT - F.BODY) // 4,
        frames_words=F.FRAMES_LEN // 4,
        ring_words=F.RING_LEN // 4,
        pstate_words=F.PSTATE_LEN // 4,
        stack_words=F.STACK_LEN // 4,
        guard=hex(R + F.FILE_LEN),
        guard_magic=hex(GUARD_MAGIC),
        build_tag=hex(F.build_tag(version)),
        ncpu=F.NCPU,
        file_len=F.FILE_LEN,
        slot_words=F.SLOT // 4,
    )


def _audit_c0(objdump: Path, blob: bytes, base: int, cl_nmi_addr: int, sect_mask: int) -> None:
    ins = _disasm(objdump, blob, base)
    if any(op.startswith(".") or op == "(bad)" or op in BAD_INSNS | {"call", "ret"} for _, op, _ in ins):
        raise RuntimeError(f"feature_crash_log: forbidden/bad insn in hk: {ins}")
    if _store_ops(ins):
        raise RuntimeError(f"feature_crash_log: hk must not store: {_store_ops(ins)}")
    if len(blob) != SITE_END - SITE:
        raise RuntimeError(f"feature_crash_log: hk must be exactly {SITE_END - SITE} B, got {len(blob)}")
    got = [(op, args) for _, op, args in ins]
    want = [
        ("btst", f"{sect_mask},({SECT:#x})"),
        ("beq", f"{BACK:#x}"),
        ("jmp", f"{cl_nmi_addr:#x}"),
    ] + [("nop", "")] * 12 + [
        ("mov", "(0x8050),d2"),
        ("exthu", "d2"),
        ("cmp", "0,d2"),
        ("bne", f"{CPU1_PATH:#x}"),
    ]
    if got != want:
        raise RuntimeError(f"feature_crash_log: hk mismatch: got {got}, want {want}")
    if ins[3][0] != SITE + 14 or [a for a, op, _ in ins if op == "mov"][0] != BACK:
        raise RuntimeError("feature_crash_log: hk layout does not put the displaced dispatch at BACK")


def _audit_c1(objdump: Path, blob: bytes, base: int) -> None:
    ins = _disasm(objdump, blob, base)
    if any(op.startswith(".") or op == "(bad)" or op in BAD_INSNS | {"call", "ret"} for _, op, _ in ins):
        raise RuntimeError("feature_crash_log: forbidden/bad instruction in cl_nmi")
    if any(blob[a - base] == 0xFB for a, _, _ in ins):
        raise RuntimeError("feature_crash_log: 0xfb-prefixed instruction in cl_nmi")
    end = base + len(blob)
    exits = [(a, int(args, 16)) for a, op, args in ins if op == "jmp" and not (base <= int(args, 16) < end)]
    if exits != [(ins[-1][0], BACK)]:
        raise RuntimeError(f"feature_crash_log: unexpected cl_nmi exits: {exits}")
    for a, op, args in ins:
        if op.startswith("b") and not op.startswith(("btst", "bset", "bclr", "bsch")):
            for t in re.findall(r"0x([0-9a-f]{8})", args):
                if not (base <= int(t, 16) < end):
                    raise RuntimeError(f"feature_crash_log: cl_nmi branch out at {a:#x}: {op} {args}")
    for a, txt in _store_ops(ins):
        if not (
            txt == "movm [d2,d3,a2,a3],(sp)"
            or re.fullmatch(r"mov (d[01]|a1),\(([48],)?sp\)", txt)
            or re.fullmatch(r"mov d[0-3],\((\d+,)?a2\)", txt)
            or txt == "mov d0,(a1)"
        ):
            raise RuntimeError(f"feature_crash_log: unexpected cl_nmi store at {a:#x}: {txt}")
    stack = [(op, args) for _, op, args in ins if "sp" in args]
    if stack[:2] != [("movm", "[d2,d3,a2,a3],(sp)"), ("add", "-12,sp")] or stack[-2:] != [
        ("add", "12,sp"), ("movm", "(sp),[d2,d3,a2,a3]")
    ]:
        raise RuntimeError(f"feature_crash_log: cl_nmi stack frame mismatch: {stack}")
    if [(op, args) for _, op, args in ins[-2:]] != [
        ("movm", "(sp),[d2,d3,a2,a3]"), ("jmp", f"{BACK:#x}")
    ]:
        raise RuntimeError(f"feature_crash_log: cl_nmi exit tail mismatch: {ins[-2:]}")


def _audit_c2(objdump: Path, blob: bytes, base: int, code_end: int, path_addr: int, syms: dict) -> None:
    ins = _disasm(objdump, blob[: code_end - base], base)
    if any(op.startswith(".") or op == "(bad)" or op in BAD_INSNS | {"ret"} for _, op, _ in ins):
        raise RuntimeError("feature_crash_log: forbidden/bad instruction in cl_first")
    calls = [(args.split(",")[0], args.split(",", 1)[1]) for _, op, args in ins if op == "call"]
    want_calls = [
        (hex(int(syms[k], 0)), fr)
        for k, fr in (
            ("e140_malloc", "[],4"),
            ("e140_fopen", "[],4"),
            ("e140_fwrite", "[d2,d3,a2,a3],24"),
            ("e140_fclose", "[d2,a2,a3],16"),
            ("e140_free", "[],4"),
            ("e140_debug_log", "[d2,d3,a2,a3],36"),
        )
    ]
    if calls != want_calls:
        raise RuntimeError(f"feature_crash_log: cl_first calls mismatch: {calls} != {want_calls}")
    if ins[-1][1] != "jmp" or int(ins[-1][2], 16) != int(syms["e140_gate_exit"], 0):
        raise RuntimeError(f"feature_crash_log: cl_first must end with jmp e140_gate_exit, got {ins[-1]}")
    tail = blob[path_addr - base :].rstrip(b"\x00")
    want_str = b"C:\\EM10MOD\\CRASH.BIN\x00wb"
    if not blob[path_addr - base :].startswith(want_str + b"\x00"):
        raise RuntimeError(f"feature_crash_log: cl_first strings mismatch: {tail!r}")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    objdump = helpers["objdump"]
    layout = helpers.get("layout", "legacy")
    version = str(helpers.get("version", "0.5"))
    prev_syms = helpers.get("symbols", {})
    svc = cfg["services"]

    if "debug_log" not in prev_syms or "gate_exit" not in prev_syms:
        raise RuntimeError("feature_crash_log requires feature_sd_loader (missing debug_log/gate_exit symbols)")

    _check_stock(main_dec, objdump)

    # Placement: v2 -> Sec 1 tail (early boot, COPIED bit 0); legacy -> Sec 6 ext (post-Sec-6, COPIED bit 5)
    if layout == "v2":
        c1_at, c1_limit, sect_mask, c1_where = C1_V2_AT, C1_V2_LIMIT, 0x01, "Sec 1 tail (v2, early-boot coverage)"
    else:
        c1_at, c1_limit, sect_mask, c1_where = C1_LEGACY_AT, C1_LEGACY_LIMIT, 0x20, "Sec 6 ext (legacy, post-Sec-6 coverage)"

    sub = _sub_map(version, sect_mask)

    # 1. Assemble C1 (cl_nmi)
    c1_src = _subst((HERE / "cl_nmi.s.in").read_text(), sub)
    c1_blob, c1_syms = assemble_asm(c1_src, c1_at, {"e140_nmi_back": hex(BACK)}, audit=True)
    if c1_syms["cl_nmi"] != c1_at or c1_at + len(c1_blob) > c1_limit:
        raise RuntimeError(f"feature_crash_log: cl_nmi ({len(c1_blob)} B) overflowed {c1_at:#x}..{c1_limit:#x}")
    _audit_c1(objdump, c1_blob, c1_at)

    # 2. Assemble C0 (hk: in-place gate over the two debug prints in nmi_handler)
    c0_src = _subst((HERE / "hk.s.in").read_text(), sub)
    c0_blob, c0_syms = assemble_asm(
        c0_src, SITE, {"e140_cl_nmi": hex(c1_syms["cl_nmi"]), "e140_cpu1_path": hex(CPU1_PATH)}, audit=True
    )
    if c0_syms["hk_site"] != SITE or c0_syms["hk_closed"] != BACK or len(c0_blob) != SITE_END - SITE:
        raise RuntimeError(f"feature_crash_log: hk layout wrong ({len(c0_blob)} B, {c0_syms})")
    _audit_c0(objdump, c0_blob, SITE, c1_syms["cl_nmi"], sect_mask)

    # 3. Assemble C2 (cl_first in Sec 6 ext at fixed 0x61228c00)
    c2_link = {
        "e140_malloc": svc["malloc"],
        "e140_free": svc["free"],
        "e140_fopen": svc["fopen"],
        "e140_fwrite": svc["fwrite"],
        "e140_fclose": svc["fclose"],
        "e140_debug_log": prev_syms["debug_log"],
        "e140_gate_exit": prev_syms["gate_exit"],
    }
    c2_src = _subst((HERE / "cl_first.s.in").read_text(), sub)
    _, c2_pre = assemble_asm(c2_src, CL_FIRST_AT, c2_link, audit=False)
    c2_blob, c2_syms = assemble_asm(
        c2_src, CL_FIRST_AT, c2_link, code_ranges=[(CL_FIRST_AT, c2_pre["cl_code_end"])], audit=True
    )
    if c2_syms["cl_first"] != CL_FIRST_AT or CL_FIRST_AT + len(c2_blob) > CL_FIRST_LIMIT:
        raise RuntimeError(f"feature_crash_log: cl_first ({len(c2_blob)} B) overflowed {CL_FIRST_AT:#x}..{CL_FIRST_LIMIT:#x}")
    _audit_c2(objdump, c2_blob, CL_FIRST_AT, c2_syms["cl_code_end"], c2_syms["cl_path"], c2_link)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{c1_at:08x}",
            "expect": "ff" * len(c1_blob),
            "new": c1_blob.hex(),
            "why": f"feature_crash_log C1 cl_nmi ({len(c1_blob)} B, {c1_where}, cl_nmi=0x{c1_syms['cl_nmi']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{CL_FIRST_AT:08x}",
            "expect": "ff" * len(c2_blob),
            "new": c2_blob.hex(),
            "why": f"feature_crash_log C2 cl_first ({len(c2_blob)} B, Sec 6 ext, cl_first=0x{c2_syms['cl_first']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{SITE:08x}",
            "expect": SITE_OLD.hex(),
            "new": c0_blob.hex(),
            "why": f"feature_crash_log C0 hk ({len(c0_blob)} B in place over nmi_handler 0x{SITE:08x}..0x{SITE_END:08x}: btst {sect_mask:#x},(0xa272e474); replaces 2 debug prints)",
        },
    ]

    all_syms = {
        "hk": hex(SITE),
        "hk_closed": hex(BACK),
        "cl_nmi": hex(c1_syms["cl_nmi"]),
        "cl_first": hex(c2_syms["cl_first"]),
        "cl_path": hex(c2_syms["cl_path"]),
    }
    metadata = {
        "crash_log": {
            "version": version,
            "build_tag": hex(F.build_tag(version)),
            "format": F.VERSION,
            "layout": layout,
            "file": "EM10MOD/CRASH.BIN",
            "file_len": F.FILE_LEN,
            "slot": F.SLOT,
            "record": [hex(R), hex(R + F.FILE_LEN)],
            "guard": [hex(R + F.FILE_LEN), hex(GUARD_MAGIC)],
            "site": hex(SITE),
            "back": hex(BACK),
            "gate": {
                "addr": hex(SITE),
                "len": len(c0_blob),
                "test": f"btst {sect_mask:#x},({SECT:#x})",
                "sect_mask": sect_mask,
            },
            "c1": {"addr": hex(c1_at), "len": len(c1_blob), "where": c1_where},
            "c2": {"addr": hex(CL_FIRST_AT), "len": len(c2_blob)},
            "symbols": all_syms,
        }
    }
    return {
        "name": "feature_crash_log",
        "edits": edits,
        "allowlisted_sites": [(SITE, SITE_END)],
        "symbols": all_syms,
        "metadata": metadata,
    }
