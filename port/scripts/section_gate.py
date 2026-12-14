"""Section-load gates for Caduceus hooks (#114).

Why: at boot the camera copies the main block's sections from flash to DRAM one at a
time, in the order 1, 7, 2, 3, 4, 5, 6, 8, 9 (`load_section` 0x600457f5 ORs bit n-1 into
COPIED 0xa272e474; stock code that needs a section waits on that bit, 0x6004587a). Stock
code in an early section can therefore run while a later section is still unloaded. A hook
whose site is in section S but whose code lives in a later-loaded section T jumps into
memory that has not been copied yet -> crash/hang/panic. om-emu pre-loads every section, so
it never shows this (`refs/om-emu/emu/src/fw/facts.mjs`, "the lab does not run" the loader).

Fix: every far hook is routed through a gate placed in a tail that loads no later than the
hook site's section. The gate tests COPIED bit 8 (section 9, copied last) with
`btst 1,(0xa272e475)` (no register clobbered, only flags, which are dead at every site):
not set -> run the displaced stock instructions and resume; set -> jump to the feature code.

Fail-closed: after gating, any hook whose target section loads later than its site's section
is a build error. Each template's `stock` text must re-assemble at the site to exactly the
config's stock bytes, so a misread displaced sequence cannot slip through.
"""
from __future__ import annotations

import re
import struct
import subprocess
import tempfile
from pathlib import Path

COPIED_HI = 0xA272E475           # byte 1 of the COPIED mask; bit 0 = section 9 (copied last)
LOAD_ORDER = (1, 7, 2, 3, 4, 5, 6, 8, 9)
RANK = {s: i for i, s in enumerate(LOAD_ORDER)}
HEAD_END = 0x600D7800            # below section 1: resident from reset (always present)
SECTIONS = {                     # (start, loaded_end), port/docs/space_audit.md section 3
    1: (0x600D7800, 0x60210800), 2: (0x6028F800, 0x6055B800), 3: (0x6057B200, 0x605B2000),
    4: (0x605BAA00, 0x60747800), 5: (0x6075A800, 0x60B8F000), 6: (0x60BA7000, 0x6121C000),
    7: (0x612C7000, 0x61379000), 8: (0x613BD000, 0x613BD000), 9: (0x613C1000, 0x6143A800),
}
SEC6_EXT = (0x6121C000, 0x6122C000)   # copied with section 6 when feature_sec6_ext raises its end
CADUCEUS_REGIONS = [               # where injected code may live (proven tails + Sec 6 extension)
    (0x60210078, 0x60210800), (0x6055B690, 0x6055B800), (0x605B18C0, 0x605B2000),
    (0x607477C0, 0x60747800), (0x60B8EE40, 0x60B8F000), (0x6121BD88, 0x6121C000),
    (0x61378C68, 0x61379000), (0x6143A1D4, 0x6143A800), SEC6_EXT,
]
# Gate pools, in preference order. A pool may serve a site only if its section loads no later.
POOLS = [
    (2, 0x6055B690, 0x6055B800),     # Sec 2 tail (same section as the image-pipeline sites)
    (7, 0x61378C68, 0x61379000),     # Sec 7 tail gaps (loads before Sec 2)
    (6, 0x6122B000, 0x6122C000),     # top 4 KiB of the Sec 6 extension (Sec 6 sites only)
    (1, 0x60210078, 0x60210800),     # Sec 1 tail leftovers (copied first): last resort once Sec 2/7 are full (#124)
]

# site -> (name, stock sequence at the site, relocated stock path ending in a jmp back
#          [, modules (any one) whose presence makes the hook transitively unsafe: its code then calls into
#             a later section, e.g. halation (Sec 7) -> art_ux helpers (Sec 6 extension). "cc_entry" = the
#             Color Creator entry is built: the ART-only passes then call resolve_art_look in the Sec 6
#             extension (#115, 2026-12-13)])
JMP_TEMPLATES = {
    0x602D70A1: ("appevent_s1 -> step-5 trampoline",
                 "call 0x602d71ce,[d2,d3,a2,a3],36",
                 "call 0x602d71ce,[d2,d3,a2,a3],36\n jmp 0x602d70a6"),
    0x602D70A6: ("appevent_any -> sd_hook",
                 "mov (16,sp),d0\n btst 33554432,d0",
                 "mov (16,sp),d0\n btst 33554432,d0\n jmp 0x602d70ae"),
    0x603C2862: ("wb_gain_calc -> cc_wb",
                 "mov (4,sp),d0\n cmp 9,d0\n beq 0x603c286b\n jmp 0x603c2c09",
                 "mov (4,sp),d0\n cmp 9,d0\n bne 1f\n jmp 0x603c286b\n1:\n jmp 0x603c2c09"),
    0x603BBDD0: ("gamma_stage -> gm_hook",
                 "call 0x603bb8fd,[d2,d3,a2,a3],28",
                 "call 0x603bb8fd,[d2,d3,a2,a3],28\n jmp 0x603bbdd5"),
    0x6036248A: ("work-list -> gr_wl",
                 "mov a2,a0\n call 0x6037494c,[],4",
                 "mov a2,a0\n call 0x6037494c,[],4\n jmp 0x60362492"),
    0x603624F0: ("tile alloc -> gr_alloc",
                 "cmp 0,d1\n beq 0x603624fd\n bra 0x603624fe",
                 "cmp 0,d1\n bne 1f\n jmp 0x603624fd\n1:\n jmp 0x603624fe"),
    0x60362502: ("tile free -> gr_free",
                 "movbu (12,a0),d0\n cmp 1,d0\n bne 0x6036250e",
                 "movbu (12,a0),d0\n cmp 1,d0\n beq 1f\n jmp 0x6036250e\n1:\n jmp 0x60362509"),
    0x603C21A2: ("combiner selector -> gr_sel",
                 "mov (52,a0),d0\n cmp 16842856,d0",
                 "mov (52,a0),d0\n cmp 16842856,d0\n jmp 0x603c21ab"),
    0x603AD9B2: ("Combiner 1 -> gr_c1",
                 "mov 2097153,d0",
                 "mov 2097153,d0\n jmp 0x603ad9b8"),
    0x60362471: ("work-list -> hl_wl",
                 "movbu (8,a3),d1\n cmp 1,d1\n beq 0x60362482",
                 "movbu (8,a3),d1\n cmp 1,d1\n bne 1f\n jmp 0x60362482\n1:\n jmp 0x60362478",
                 ("feature_art_ux", "cc_entry")),
    0x603AD6DB: ("Soft Focus weight -> hl_w",
                 "mov (52,a0),a1\n mov 600,d0",
                 "mov (52,a0),a1\n mov 600,d0\n jmp 0x603ad6e1",
                 ("feature_art_ux", "cc_entry")),
    0x603ADCFD: ("Combiner 11 tail -> hl_c11",
                 "mov d3,d1\n asl 16,d1\n or d1,d0\n jmp 0x603ade6e",
                 "mov d3,d1\n asl 16,d1\n or d1,d0\n jmp 0x603ade6e",
                 ("feature_art_ux", "cc_entry")),
    0x603C2290: ("grain selector -> grain_select (experimental)",
                 "mov 34,d0\n ret [a2],8",
                 "mov 34,d0\n ret [a2],8",
                 "cc_entry"),
    0x603BE3FB: ("swap stage -> ir_swap (experimental)",
                 "call 0x603ba57e,[d2,d3,a2,a3],84",
                 "call 0x603ba57e,[d2,d3,a2,a3],84\n jmp 0x603be400"),
    0x6031C64E: ("+929 writer -> movie_log ml_e (#124)",
                 "mov 352,a2\n add a0,a2",
                 "mov 352,a2\n add a0,a2\n jmp 0x6031c653"),
    0x602AC1C2: ("rs decider call -> rs_probe rs_e (#123)",
                 "call 0x602b6200,[],8",
                 "call 0x602b6200,[],8\n jmp 0x602ac1c9"),
    0x603E0F40: ("AVM command dispatch -> rot_disp (#125)",
                 "mov (4,a0),a0\n jmp (a0)",
                 "mov (4,a0),a0\n jmp (a0)"),
    0x61308AD0: ("video tkhd serialiser -> rot_mat (#125)",
                 "add 144,a0\n mov a0,(4,sp)",
                 "add 144,a0\n mov a0,(4,sp)\n jmp 0x61308ad6"),
    0x602B6F86: ("capture Sharpness getter -> sh_get",
                 "call 0x6005e96f,[d2,d3],12",
                 "call 0x6005e96f,[d2,d3],12\n jmp 0x602b6f8d"),
    0x60DEAF1E: ("label_by_value -> hookA",
                 "movhu (a3),d0\n cmp 1,d0\n beq 0x60deaf48",
                 "movhu (a3),d0\n cmp 1,d0\n bne 1f\n jmp 0x60deaf48\n1:\n jmp 0x60deaf24"),
    0x60DEAF9B: ("label_from_src -> hookB",
                 "movhu (a3),d0\n cmp 1,d0\n beq 0x60deafb1",
                 "movhu (a3),d0\n cmp 1,d0\n bne 1f\n jmp 0x60deafb1\n1:\n jmp 0x60deafa1"),
}
# site -> (name, stock pointer value): a data word holding a function pointer
PTR_TEMPLATES = {
    0x60365D97: ("SF final work-list word -> hlc_sf_final", 0x6036AE23),
}


def section_of(addr: int) -> int:
    """Section number holding addr; 0 = resident head; -1 = unknown/outside."""
    if addr < HEAD_END:
        return 0
    if SEC6_EXT[0] <= addr < SEC6_EXT[1]:
        return 6
    for n, (lo, hi) in SECTIONS.items():
        if lo <= addr < hi:
            return n
    return -1


def loads_later(target_sec: int, site_sec: int) -> bool:
    if target_sec <= 0 or site_sec < 0:
        return False
    if site_sec == 0:              # resident code can run before any section is copied
        return True
    return RANK[target_sec] > RANK[site_sec]


def in_caduceus(addr: int) -> bool:
    return any(lo <= addr < hi for lo, hi in CADUCEUS_REGIONS)


def _branch_target(addr: int, new: bytes) -> int | None:
    if len(new) >= 5 and new[0] in (0xDC, 0xDD):
        return (addr + struct.unpack("<i", new[1:5])[0]) & 0xFFFFFFFF
    if len(new) >= 3 and new[0] in (0xCC, 0xCD):
        return (addr + struct.unpack("<h", new[1:3])[0]) & 0xFFFFFFFF
    return None


def _hook_edges(edits: list[dict]):
    """Yield (edit, kind, site, target) for every edit that transfers control into Caduceus code."""
    for e in edits:
        new = bytes.fromhex(e["new"])
        exp = bytes.fromhex(e["expect"])
        if len(new) > 12 or not exp or set(exp) == {0xFF}:
            continue
        site = int(e["addr"], 16)
        if in_caduceus(site):
            continue
        t = _branch_target(site, new)
        if t is not None and in_caduceus(t):
            yield e, "jmp", site, t
            continue
        if len(new) == 4:
            v = struct.unpack("<I", new)[0]
            if in_caduceus(v) or site in PTR_TEMPLATES:
                yield e, "ptr", site, v


def _free_ranges(edits: list[dict], have_ext: bool) -> list[list[int]]:
    """Free [sec, lo, hi) spans in the gate pools: not written by any edit, 4 B guard after
    each written span, 4-byte aligned, at least 16 B long."""
    used = sorted((int(e["addr"], 16), int(e["addr"], 16) + len(bytes.fromhex(e["new"]))) for e in edits)
    res = []
    for sec, lo, hi in POOLS:
        if sec == 6 and not have_ext:
            continue
        cur = lo
        for ulo, uhi in used:
            if uhi <= lo or ulo >= hi:
                continue
            if ulo - cur >= 16:
                res.append([sec, cur, ulo])
            cur = max(cur, (uhi + 4 + 3) & ~3)
        if hi - cur >= 16:
            res.append([sec, cur, hi])
    return res


def _disasm(objdump: Path, blob: bytes, base: int) -> list[str]:
    """objdump text of blob at base, one normalised instruction per entry."""
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "b.bin"
        p.write_bytes(blob)
        txt = subprocess.run([str(objdump), "-b", "binary", "-m", "am33-2", "-D",
                              f"--adjust-vma={base:#x}", str(p)],
                             capture_output=True, text=True, check=True).stdout
    out = []
    for line in txt.splitlines():
        m = re.match(r"^\s*[0-9a-f]+:\s+[0-9a-f ]+?\t(.*)$", line)
        if m and m.group(1).strip():
            out.append(_norm(m.group(1)))
    return out


def _norm(insn: str) -> str:
    return re.sub(r"\s+", " ", insn.split("#")[0].strip()).replace(", ", ",")


def _symbolize(text: str) -> tuple[str, dict]:
    """Absolute 0xXXXXXXXX operands -> linker symbols (as rejects numeric branch targets)."""
    syms = {}

    def sub(m):
        name = f"T_{m.group(1).lower()}"
        syms[name] = int(m.group(1), 16)
        return name
    return re.sub(r"0x([0-9a-fA-F]{8})", sub, text), syms


def apply(edits: list[dict], assemble_asm, *, have_ext: bool, objdump: Path, selected=()) -> tuple[list[dict], list[tuple[int, int]], list[dict]]:
    """Gate every far hook; return (new_edits, allowlisted gate ranges, report rows)."""
    free = _free_ranges(edits, have_ext)
    gate_edits: list[dict] = []
    report: list[dict] = []
    allow: list[tuple[int, int]] = []

    for e, kind, site, target in list(_hook_edges(edits)):
        tmpl = JMP_TEMPLATES.get(site) if kind == "jmp" else PTR_TEMPLATES.get(site)
        site_sec = section_of(site)
        if tmpl is None:
            continue                          # audited below (fails if unsafe)
        deps = tmpl[3] if kind == "jmp" and len(tmpl) > 3 else ()
        deps = (deps,) if isinstance(deps, str) else deps
        if not (loads_later(section_of(target), site_sec) or any(d in selected for d in deps)):
            continue                          # target already copied whenever the site runs
        if kind == "jmp":
            name, stock_asm, path_asm = tmpl[:3]
            got = _disasm(objdump, bytes.fromhex(e["expect"]), site)
            want = [_norm(x) for x in stock_asm.split("\n")]
            if got != want:
                raise RuntimeError(
                    f"section gate {name}: stock bytes at {site:#x} disassemble to {got}, template says {want}")
            body = f"    btst 1,({COPIED_HI:#x})\n    beq 9f\n    jmp {target:#x}\n9:\n {path_asm}\n"
        else:
            name, stock_ptr = tmpl
            if bytes.fromhex(e["expect"]) != struct.pack("<I", stock_ptr):
                raise RuntimeError(f"section gate {name}: stock pointer mismatch at {site:#x}")
            body = f"    btst 1,({COPIED_HI:#x})\n    beq 9f\n    jmp {target:#x}\n9:\n    jmp {stock_ptr:#x}\n"
        body, bsyms = _symbolize(body)
        src = f".am33_2\n.text\n.global _start\n_start:\n{body}"

        placed = None
        for fr in sorted(free, key=lambda f: f[0] != site_sec):   # own section first
            sec, a, b = fr
            if site_sec > 0 and RANK[sec] > RANK[site_sec]:
                continue
            blob, _ = assemble_asm(src, a, bsyms, audit=True)
            if blob[:7] != bytes.fromhex("fe0275e472a201"):
                raise RuntimeError(f"section gate {name}: unexpected gate encoding {blob[:7].hex()}")
            if a + len(blob) <= b:
                placed = (a, blob)
                fr[1] = (a + len(blob) + 3) & ~3
                break
        if placed is None:
            raise RuntimeError(f"section gate {name}: no free gate space for site {site:#x}")
        gaddr, blob = placed
        gate_edits.append({
            "kind": "0x100", "addr": f"0x{gaddr:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
            "why": f"section gate ({name}): wait for all sections before 0x{target:08x}",
        })
        allow.append((gaddr, gaddr + len(blob)))
        if kind == "jmp":
            old = bytes.fromhex(e["new"])
            jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", site, {"tgt": gaddr}, audit=False)
            e["new"] = (jmp + old[len(jmp):]).hex()
        else:
            e["new"] = struct.pack("<I", gaddr).hex()
        e["why"] += f" [via section gate 0x{gaddr:08x}]"
        report.append({"name": name, "site": site, "target": target, "gate": gaddr, "len": len(blob)})

    out = edits + gate_edits
    audit(out)
    return out, allow, report


def audit(edits: list[dict]) -> None:
    """Fail if any hook reaches code in a section that loads later than the hook's site."""
    bad = []
    for e, kind, site, target in _hook_edges(edits):
        if loads_later(section_of(target), section_of(site)):
            bad.append(f"{site:#x} (sec {section_of(site)}) -> {target:#x} (sec {section_of(target)}): {e['why'][:70]}")
    if bad:
        raise RuntimeError("SECTION-ORDER AUDIT FAIL: hooks into later-loaded sections without a gate:\n  "
                           + "\n  ".join(bad))
