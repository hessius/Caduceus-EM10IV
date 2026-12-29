"""Section-load gates for Caduceus hooks (#114).

Why: at boot the camera copies the main block's sections from flash to DRAM one at a
time, in the order 1..9 on E140 (the old E-P7 assumption 1, 7, 2, 3, 4, 5, 6, 8, 9 is kept as margin, see LOAD_ORDER_SEQ; `load_section` 0x600457f5 ORs bit n-1 into
COPIED 0xa272e474; stock code that needs a section waits on that bit, 0x6004587a). Stock
code in an early section can therefore run while a later section is still unloaded. A hook
whose site is in section S but whose code lives in a later-loaded section T jumps into
memory that has not been copied yet -> crash/hang/panic. om-emu pre-loads every section, so
it never shows this (`refs/om-emu/emu/src/fw/facts.mjs`, "the lab does not run" the loader).

Fix: every far hook is routed through a gate placed in a tail that loads no later than the
hook site's section. The gate tests READY bit 8 (section 9) with
`btst 1,(0xa272e471)` (no register clobbered, only flags, which are dead at every site). COPIED (0xa272e474) is
not enough: the loader copies Sec 8/9 before the Sec 5..9 waits finish, and `wait_section_loaded` sets READY
(0xa272e470, bit n-1) only after narrowing the access monitor and running the constructors (analysis/guess).
Layouts "legacy" and "legacy-frozen" keep the old COPIED test (0xa272e475) so earlier recipes reproduce:
not set -> run the displaced stock instructions and resume; set -> jump to the feature code.

Fail-closed: after gating, any hook whose target section loads later than its site's section
is a build error. Each template's `stock` text must re-assemble at the site to exactly the
config's stock bytes, so a misread displaced sequence cannot slip through.
"""
from __future__ import annotations

import re
import struct
import functools
import os
import subprocess
import tempfile
from pathlib import Path

READY_HI = 0xA272E471            # byte 1 of the READY mask 0xa272e470; bit 0 = section 9 copied AND constructed
COPIED_HI = 0xA272E475           # byte 1 of the COPIED mask; layouts "legacy"/"legacy-frozen" only (reproducibility)


def gate_word(layout: str) -> int:
    """Address the gate tests (bit 0) in this layout."""
    return COPIED_HI if layout in ("legacy", LAYOUT_FROZEN) else READY_HI


def gate_prefix(layout: str) -> bytes:
    """Encoding of `btst 1,(gate_word)`."""
    return b"\xfe\x02" + struct.pack("<I", gate_word(layout)) + b"\x01"
# E140 loads sections 1..9 in sequence (two loader tasks; movie_log_bootloop.md, confirmed independently by
# load_order_check.md, both disassembly = analysis/guess, not camera-proven). The E-P7 order 1,7,2,3,4,5,6,8,9 was the
# old assumption and is kept only as extra margin: a hook/gate may reach a section only if it is loaded no later
# than the site's section in BOTH orders
# (= same section, or an earlier section number that is not Sec 7 for a Sec 2..6 site). LAYOUT_FROZEN keeps the
# old single-order (EP7) rule ONLY so committed pre-fix recipes still rebuild byte-identically.
LOAD_ORDER_SEQ = (1, 2, 3, 4, 5, 6, 7, 8, 9)
LOAD_ORDER = (1, 7, 2, 3, 4, 5, 6, 8, 9)          # E-P7 order (frozen layout / recipes only)
RANK_SEQ = {s: i for i, s in enumerate(LOAD_ORDER_SEQ)}
RANK = {s: i for i, s in enumerate(LOAD_ORDER)}
LAYOUT_FROZEN = "legacy-frozen"                   # reproducibility only; never for a new --release
HEAD_END = 0x600D7800            # below section 1: resident from reset (always present)
SECTIONS = {                     # (start, loaded_end), port/docs/space_audit.md section 3
    1: (0x600D7800, 0x60210800), 2: (0x6028F800, 0x6055B800), 3: (0x6057B200, 0x605B2000),
    4: (0x605BAA00, 0x60747800), 5: (0x6075A800, 0x60B8F000), 6: (0x60BA7000, 0x6121C000),
    7: (0x612C7000, 0x61379000), 8: (0x613BD000, 0x613BD000), 9: (0x613C1000, 0x6143A800),
}
SEC6_EXT = (0x6121C000, 0x6122C000)   # copied with section 6 when feature_sec6_ext raises its end
SEC1_EXT = (0x60210800, 0x60220800)   # copied with section 1 when feature_sec1_ext raises its end
SEC1_END_WORD = 0x600457AC            # section_end(1), written by feature_sec1_ext
SEC1_EXT2 = (0x60220800, 0x6023F800)  # the rest of the gap, only with feature_sec1_ext2 (port/docs/v0.5.4_space.md)
# Section extensions: {section: (lo, hi, module that raises section_end)}. An extension is copied with its section,
# so it counts as that section for the load-order audit, may hold Caduceus code, and (v2) is a gate pool for sites
# in sections loading no earlier, but only in builds that select its module. The Sec 1 extension was intact on camera in
# v0.5.0-probe-space and v0.5.2-probe1 (docs/v0.5.2_sec1_ext_probe.md). Its use: SEC1_EXT_GATES (gate pool) and
# SEC1_EXT_CODE (module code, `helpers["reloc1"]` in build_em10iv.py). The edit audit allows bytes there only when feature_sec1_ext is selected.
SEC1_EXT_GATES = (0x60210880, 0x60211000)   # v2 gate pool (0x60210800..0x60210880 = sentinel + reserve)
SEC1_EXT_CODE = (0x60211000, 0x60220800)    # allocator window for module code/data (build_em10iv.RELOC1_WINDOW)
SEC1_EXT2_CODE = (0x60220810, 0x6023F7F0)   # second window, between the sentinels of feature_sec1_ext2
SECTION_EXTS = {
    1: (SEC1_EXT[0], SEC1_EXT2[1], "feature_sec1_ext"),   # both parts; the edit audit refuses part 2 without its module
    6: (SEC6_EXT[0], SEC6_EXT[1], "feature_sec6_ext"),
}
CADUCEUS_REGIONS = [               # where injected code may live (proven tails + Sec 6 extension)
    (0x60210078, 0x60210800), (0x6055B690, 0x6055B800), (0x605B18C0, 0x605B2000),
    (0x607477C0, 0x60747800), (0x60B8EE40, 0x60B8F000), (0x6121BD88, 0x6121C000),
    (0x61378C68, 0x61379000), (0x6143A1D4, 0x6143A800),
] + [(lo, hi) for lo, hi, _m in SECTION_EXTS.values()]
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
    0x602D70B4: ("appevent key filter -> sh_hook",
                 "call 0x6030b210,[d2],8",
                 "call 0x6030b210,[d2],8\n jmp 0x602d70bb"),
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
    0x602B7141: ("capture Noise Filter getter -> nf_get (#146)",
                 "call 0x6005e96f,[d2,d3],12",
                 "call 0x6005e96f,[d2,d3],12\n jmp 0x602b7148"),
    0x60310CB4: ("cap_exif_setup copyright getter -> ex_get",
                 "call 0x6005e96f,[d2,d3],12",
                 "call 0x6005e96f,[d2,d3],12\n jmp 0x60310cbb"),
    0x602F3163: ("still-info filler -> pn_a (feature_play_name)",
                 "call 0x602f1bbf,[d2,d3,a2,a3],44",
                 "call 0x602f1bbf,[d2,d3,a2,a3],44\n jmp 0x602f3168"),
    0x60435AF0: ("panapring AE Av getter -> pana_av_hook",
                 "call 0x6005e96f,[d2,d3],12",
                 "call 0x6005e96f,[d2,d3],12\n jmp 0x60435af7"),
    0x60C50D86: ("atlas load vgCreateImageDataDMP call -> art_atlas_hook (dev-only feature_art_thumbnails, Sec 7 tail code)",
                 "call 0x6135efd0,[d2,d3,a2,a3],32",
                 "call 0x6135efd0,[d2,d3,a2,a3],32\n jmp 0x60c50d8d"),
    # #51 v2 layout: the shared core (feature_caduceus) moves to the Sec 6 extension, so its five Sec 2 hooks
    # are gated. Flags are dead on entry at each site (each displaced sequence sets them before any read:
    # cmp / mov+btst / call / movhu+cmp / extbu+cmp) and the stock path below re-creates them for the resume.
    0x603BD31A: ("color_selector -> cc_sel (#51)",
                 "cmp 11,d1\n bne 0x603bd352\n mov (12,a2),d1",
                 "cmp 11,d1\n beq 1f\n jmp 0x603bd352\n1:\n mov (12,a2),d1\n jmp 0x603bd321"),
    0x603BD337: ("color_selector -> cc_hl (#51)",
                 "mov (60,a2),d0\n btst 2,d0",
                 "mov (60,a2),d0\n btst 2,d0\n jmp 0x603bd33d"),
    0x603BE46B: ("dev_stage_list -> fs_hook (#51)",
                 "call 0x603bb28a,[d2,d3,a2,a3],52",
                 "call 0x603bb28a,[d2,d3,a2,a3],52\n jmp 0x603be470"),
    0x6035712A: ("effect_key_map -> art_key_hook (#51)",
                 "movhu (a1),d0\n cmp 100,d0\n blt 0x6035713a",
                 "movhu (a1),d0\n cmp 100,d0\n bge 1f\n jmp 0x6035713a\n1:\n jmp 0x60357130"),
    0x6031968F: ("is_lv_mono -> lv_mono_hook (#51)",
                 "extbu d0\n cmp 104,d0\n beq 0x603196a2",
                 "extbu d0\n cmp 104,d0\n bne 1f\n jmp 0x603196a2\n1:\n jmp 0x60319694"),
    # movie_4k_stutter.md fix 1 (feature_movie_rate): both frame-rate divider readers sit in Sec 2, the hook code in
    # the Sec 6 extension. Flags are dead at both sites (cmp is the first displaced instruction) and the stock path
    # re-runs the whole displaced sequence before resuming.
    0x60315DE6: ("rate divider reader A -> movie_rate mr_a",
                 "cmp 100,d3\n blt 0x60315e50\n mov d3,d0",
                 "cmp 100,d3\n bge 1f\n jmp 0x60315e50\n1:\n mov d3,d0\n jmp 0x60315deb"),
    0x6031671F: ("rate divider reader B -> movie_rate mr_b",
                 "cmp 100,d0\n blt 0x60316751\n mov sp,a0",
                 "cmp 100,d0\n bge 1f\n jmp 0x60316751\n1:\n mov sp,a0\n jmp 0x60316724"),
    0x60314C39: ("movie recorder kind pm 106 test -> movie_rate mr_k",
                 "extbu d2\n cmp 106,d2\n bne 0x60314c42",
                 "extbu d2\n cmp 106,d2\n beq 1f\n jmp 0x60314c42\n1:\n jmp 0x60314c3e"),
    # lv_bloom_jitter.md (feature_lv_bloom): stills live-view rate, change check. d0 and flags are dead at the resume.
    0x6031871A: ("live-view rate change check -> movie_rate mr_c",
                 "mov (16,sp),d0\n mov d0,(0x62669390)",
                 "mov (16,sp),d0\n mov d0,(0x62669390)\n jmp 0x60318722"),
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
    for sec, (lo, hi, _m) in SECTION_EXTS.items():
        if lo <= addr < hi:
            return sec
    for n, (lo, hi) in SECTIONS.items():
        if lo <= addr < hi:
            return n
    return -1


def loads_later(target_sec: int, site_sec: int, frozen: bool = False) -> bool:
    """True if code in target_sec may be unloaded while the site's section code runs (in either order unless
    frozen, where only the old E-P7 order counts)."""
    if target_sec <= 0 or site_sec < 0:
        return False
    if site_sec == 0:              # resident code can run before any section is copied
        return True
    if RANK[target_sec] > RANK[site_sec]:
        return True
    return (not frozen) and RANK_SEQ[target_sec] > RANK_SEQ[site_sec]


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
            if site == SEC1_END_WORD and v in (SEC1_EXT[1], SEC1_EXT2[1]):   # the raised end, a bound, not a pointer
                continue
            if in_caduceus(v) or site in PTR_TEMPLATES:
                yield e, "ptr", site, v


def _free_ranges(edits: list[dict], have_ext: bool, pools=None, selected=()) -> list[list[int]]:
    """Free [sec, lo, hi) spans in the gate pools: not written by any edit, 4 B guard after
    each written span, 4-byte aligned, at least 16 B long."""
    used = sorted((int(e["addr"], 16), int(e["addr"], 16) + len(bytes.fromhex(e["new"]))) for e in edits)
    res = []
    for sec, lo, hi, *need in (pools or POOLS):
        if pools is None and sec == 6 and not have_ext:          # legacy table
            continue
        if need and not (need[0] in selected or (need[0] == "feature_sec6_ext" and have_ext)):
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


def _objdump_text(objdump: Path, blob: bytes, base: int) -> str:
    """Raw objdump text; cached per process (it depends on the bytes and base alone, and release builds repeat most of them)."""
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "b.bin"
        p.write_bytes(blob)
        return subprocess.run([str(objdump), "-b", "binary", "-m", "am33-2", "-D",
                              f"--adjust-vma={base:#x}", str(p)],
                             capture_output=True, text=True, check=True).stdout


if not os.environ.get("CADUCEUS_NO_ASM_CACHE"):
    _objdump_text = functools.lru_cache(maxsize=None)(_objdump_text)


def _disasm(objdump: Path, blob: bytes, base: int) -> list[str]:
    """objdump text of blob at base, one normalised instruction per entry."""
    txt = _objdump_text(objdump, bytes(blob), base)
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


# v2 (#51) pool table: (section, lo, hi[, module that must be selected]). Order = preference: latest-loaded
# eligible pool first, so the scarce early tails (Sec 1, copied first, the only pool for a Sec 1 site; Sec 7 for
# Sec 7 sites) stay free for the sites that need them. The Sec 6 extension pool stops at 0x6122bc00 (the window
# above is reserved for movie_log / probe code). A future Sec 1/7 extension pool is one more row, e.g.
# (7, 0x61379000, 0x613BD000, "feature_sec7_ext") before the Sec 7 tail row (plus its SECTION_EXTS line).
POOLS_V2 = [
    (6, 0x6122B000, 0x6122BC00, "feature_sec6_ext"),
    (2, 0x6055B690, 0x6055B800),
    (7, 0x61378C68, 0x61379000),
    (1, *SEC1_EXT_GATES, "feature_sec1_ext"),     # before the Sec 1 tail, so the scarce tail stays free
    (1, 0x60210078, 0x60210800),
]


def _gate_order(hooks: list, frozen: bool = False) -> list:
    """v2: most constrained hook sites first (fewest eligible pool sections); stable within a section so the
    layout is deterministic."""
    def key(h):
        s = section_of(h[2])
        return sum(1 for t in LOAD_ORDER if not loads_later(t, s, frozen)) if s > 0 else 0
    return sorted(hooks, key=key)


def apply(edits: list[dict], assemble_asm, *, have_ext: bool, objdump: Path, selected=(),
          layout: str = "legacy") -> tuple[list[dict], list[tuple[int, int]], list[dict]]:
    """Gate every far hook; return (new_edits, allowlisted gate ranges, report rows).

    layout "legacy": the frozen pre-#51 placement (first fit, own section first, 4-byte aligned gates with a
    4 B guard between them), kept so committed recipes rebuild byte-identically from source.
    layout "v2": gates are byte-packed (AM33 code needs no alignment; a gate is never a branch target except
    its own entry), placed most-constrained site first into the latest-loaded eligible pool."""
    frozen = layout == LAYOUT_FROZEN
    packed = layout not in ("legacy", LAYOUT_FROZEN)
    free = _free_ranges(edits, have_ext, POOLS_V2 if packed else None, selected)
    gate_edits: list[dict] = []
    report: list[dict] = []
    allow: list[tuple[int, int]] = []

    test = gate_word(layout)
    hooks = list(_hook_edges(edits))
    if packed:
        hooks = _gate_order(hooks, frozen)
    for e, kind, site, target in hooks:
        tmpl = JMP_TEMPLATES.get(site) if kind == "jmp" else PTR_TEMPLATES.get(site)
        site_sec = section_of(site)
        if tmpl is None:
            continue                          # audited below (fails if unsafe)
        deps = tmpl[3] if kind == "jmp" and len(tmpl) > 3 else ()
        deps = (deps,) if isinstance(deps, str) else deps
        if not (loads_later(section_of(target), site_sec, frozen) or any(d in selected for d in deps)):
            continue                          # target already copied whenever the site runs
        if kind == "jmp":
            name, stock_asm, path_asm = tmpl[:3]
            got = _disasm(objdump, bytes.fromhex(e["expect"]), site)
            want = [_norm(x) for x in stock_asm.split("\n")]
            if got != want:
                raise RuntimeError(
                    f"section gate {name}: stock bytes at {site:#x} disassemble to {got}, template says {want}")
            body = f"    btst 1,({test:#x})\n    beq 9f\n    jmp {target:#x}\n9:\n {path_asm}\n"
        else:
            name, stock_ptr = tmpl
            if bytes.fromhex(e["expect"]) != struct.pack("<I", stock_ptr):
                raise RuntimeError(f"section gate {name}: stock pointer mismatch at {site:#x}")
            body = f"    btst 1,({test:#x})\n    beq 9f\n    jmp {target:#x}\n9:\n    jmp {stock_ptr:#x}\n"
        body, bsyms = _symbolize(body)
        src = f".am33_2\n.text\n.global _start\n_start:\n{body}"

        placed = None
        order = free if packed else sorted(free, key=lambda f: f[0] != site_sec)   # legacy: own section first
        for fr in order:
            sec, a, b = fr
            if site_sec == 0:
                raise RuntimeError(f"section gate {name}: site {site:#x} is resident code; no pool loads before it")
            if loads_later(sec, site_sec, frozen):          # pool must be loaded no later than the site, both orders
                continue
            blob, _ = assemble_asm(src, a, bsyms, audit=True)
            if blob[:7] != gate_prefix(layout):
                raise RuntimeError(f"section gate {name}: unexpected gate encoding {blob[:7].hex()}")
            if a + len(blob) <= b:
                placed = (a, blob)
                fr[1] = a + len(blob) if packed else (a + len(blob) + 3) & ~3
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
    audit(out, frozen=frozen)
    return out, allow, report


def audit(edits: list[dict], frozen: bool = False) -> None:
    """Fail if any hook reaches code in a section that loads later than the hook's site."""
    bad = []
    for e, kind, site, target in _hook_edges(edits):
        if loads_later(section_of(target), section_of(site), frozen):
            bad.append(f"{site:#x} (sec {section_of(site)}) -> {target:#x} (sec {section_of(target)}): {e['why'][:70]}")
    if bad:
        raise RuntimeError("SECTION-ORDER AUDIT FAIL: hooks into later-loaded sections without a gate:\n  "
                           + "\n  ".join(bad))


# ---------------------------------------------------------------------------------------------------------
# Transitive reach audit (#51). `audit` checks only the first hop (stock site -> Caduceus target). Code
# reached by an UNGATED hook runs whenever its stock site runs, i.e. possibly before later sections are
# copied, so everything it can reach by direct branches/calls (and every Caduceus address it loads as an
# immediate) must also be in a section copied no later than the site. Static, conservative on direct control
# flow; indirect calls through tables are not followed.
# Runtime-guarded edges the static walk cannot see through: (source blob `why` prefix, destination blob `why`
# prefix, reason). Keep this list short and justified.
GUARDED_EDGES = [
    ("caduceus_core", "entry_color_wheel",
     "resolve_look jumps to the Sec 3 Color Creator continuation only after p_get returns a valid heap P with "
     "a loaded LOOKS.BIN; P is created only by the SD loader, which runs behind the appevent section gate "
     "(all sections copied). camera-tested since v0.3 (core in Sec 1, entry in Sec 3)"),
]
_INSN = re.compile(r"^\s*([0-9a-f]+):\s+[0-9a-f ]+?\t(\S+)\s*(.*)$")
_STOP = {"jmp", "bra", "ret", "retf", "rets", "rti"}


def _sweep(objdump: Path, blob: bytes, base: int) -> dict[int, tuple[str, str]]:
    txt = _objdump_text(objdump, bytes(blob), base)
    out = {}
    for line in txt.splitlines():
        m = _INSN.match(line)
        if m:
            out[int(m.group(1), 16)] = (m.group(2), m.group(3).split("#")[0].strip())
    return out


def reach_audit(edits: list[dict], objdump: Path, gate_addrs=(), *, max_insns: int = 50000,
                frozen: bool = False) -> list[str]:
    """Return violations: (site sec S) ungated hook -> ... -> Caduceus code/data in a section loading after S."""
    blobs = []
    for e in edits:
        a = int(e["addr"], 16)
        new = bytes.fromhex(e["new"])
        if in_caduceus(a) and set(new) - {0xFF}:
            blobs.append((a, a + len(new), new, e.get("why", "")))

    def why_of(addr: int) -> str:
        return next((w for lo, hi, _n, w in blobs if lo <= addr < hi), "")

    def guarded(src: int, dst: int) -> bool:
        ws, wd = why_of(src), why_of(dst)
        return any(ws.startswith(a) and wd.startswith(b) for a, b, _r in GUARDED_EDGES)
    gates = set(gate_addrs)
    cache: dict[int, dict[int, tuple[str, str]]] = {}

    def insn_at(addr: int):
        for lo, hi, new, _w in blobs:
            if lo <= addr < hi:
                m = cache.setdefault(lo, {})
                if addr not in m:
                    m.update({k: v for k, v in _sweep(objdump, new[addr - lo:], addr).items() if k not in m})
                nxt = min((k for k in m if k > addr), default=hi)
                return m.get(addr), nxt
        return None, None

    bad: list[str] = []
    for e, _kind, site, target in _hook_edges(edits):
        if target in gates:
            continue
        s = section_of(site)
        todo, seen, n = [target], set(), 0
        while todo and n < max_insns:
            pc = todo.pop()
            while pc is not None and pc not in seen and n < max_insns:
                seen.add(pc)
                n += 1
                ins, nxt = insn_at(pc)
                if ins is None:
                    break
                op, args = ins
                for v in re.findall(r"0x([0-9a-f]{8})|\b(1[56]\d{8})\b", args):
                    val = int(v[0], 16) if v[0] else int(v[1])
                    if in_caduceus(val) and val not in gates and loads_later(section_of(val), s, frozen):
                        if guarded(pc, val):
                            continue
                        bad.append(f"{site:#x} (sec {s}) -> {target:#x} ... {pc:#x}: {op} {args} "
                                   f"reaches sec {section_of(val)}")
                    elif in_caduceus(val) and (op.startswith(("b", "l", "call", "jmp"))) and val not in gates:
                        todo.append(val)
                if op in _STOP or op.startswith("unknown"):
                    break
                pc = nxt
    return sorted(set(bad))
