#!/usr/bin/env python3
"""Deterministic section-tail layout + module dependency checks for #36.

This is the first allocator/validator used by the builder:

- `SectionTailAllocator` packs module blobs into one proven loaded tail with
  head/tail guards, alignment, and fail-closed overflow detection.
- `validate_module_set` checks module dependencies, conflicts, and entry-point
  rules before any bytes are assembled.
- The builder additionally verifies that no two modules claim the same stock
  hook site and that actual section usage does not exceed the proven tail.

The legacy patch modules still carry explicit base addresses; the allocator is
used for validation and for the new `feature_caduceus` layout. Moving every
legacy module to dynamic placement is a follow-up within #36.
"""
from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODULES_PATH = ROOT / "port/config/modules.json"


class LayoutError(RuntimeError):
    pass


@dataclass
class Placement:
    name: str
    addr: int
    size: int


class SectionTailAllocator:
    """Pack blobs into [start, end) with optional head/tail guards."""

    def __init__(self, start: int, end: int, *, head_guard: int = 0, tail_guard: int = 0,
                 align: int = 4):
        if end <= start + head_guard + tail_guard:
            raise LayoutError(f"tail {start:#x}..{end:#x} is too small for its guards")
        self.start = start
        self.end = end
        self.head_guard = head_guard
        self.tail_guard = tail_guard
        self.align = align
        self.cursor = self._align(start + head_guard)
        self.placements: list[Placement] = []

    def _align(self, value: int) -> int:
        return (value + self.align - 1) & ~(self.align - 1)

    @property
    def limit(self) -> int:
        return self.end - self.tail_guard

    @property
    def free(self) -> int:
        return max(0, self.limit - self.cursor)

    def _reserve(self, name: str, addr: int, size: int) -> int:
        if size <= 0:
            raise LayoutError(f"{name}: size must be positive, got {size}")
        if addr < self.start + self.head_guard or addr + size > self.limit:
            raise LayoutError(
                f"{name}: {size} B at {addr:#x} is outside "
                f"{self.start + self.head_guard:#x}..{self.limit:#x}"
            )
        for p in self.placements:
            if addr < p.addr + p.size and p.addr < addr + size:
                raise LayoutError(
                    f"{name}: overlap at {addr:#x}..{addr + size:#x} with "
                    f"{p.name} at {p.addr:#x}..{p.addr + p.size:#x}"
                )
        self.placements.append(Placement(name, addr, size))
        self.cursor = max(self.cursor, addr + size)
        return addr

    def allocate(self, name: str, size: int, *, align: int | None = None) -> int:
        a = self._align(self.cursor) if align is None else (self.cursor + align - 1) & ~(align - 1)
        return self._reserve(name, a, size)

    def allocate_at(self, name: str, addr: int, size: int) -> int:
        """Reserve an explicit address (for legacy fixed-placement modules)."""
        return self._reserve(name, addr, size)

    def report(self) -> str:
        lines = [
            f"tail {self.start:#010x}..{self.end:#010x}  "
            f"head_guard={self.head_guard} tail_guard={self.tail_guard}  free={self.free} B"
        ]
        for p in self.placements:
            lines.append(f"  {p.name:<28} {p.addr:#010x}  {p.size:5d} B")
        return "\n".join(lines)


class SpillAllocator(SectionTailAllocator):
    """The first window, then `spill` for whatever no longer fits it. Placements that fit keep their addresses."""

    def __init__(self, start: int, end: int, spill: SectionTailAllocator, **kw):
        super().__init__(start, end, **kw)
        self.spill = spill

    def allocate(self, name: str, size: int, *, align: int | None = None) -> int:
        n = align or self.align
        if size > 0 and ((self.cursor + n - 1) & ~(n - 1)) + size > self.limit:
            return self.spill.allocate(name, size, align=align)
        return super().allocate(name, size, align=align)


# Fixed Sec 6 extension windows that modules write with hardcoded addresses (both layouts: the v2 relocation window
# 0x61225000..0x61227000 and the gate pools are separate and checked by the builder). Two selected modules whose
# windows overlap are refused up front with a clear message; the edit audit would also catch it, less readably.
SEC6_EXT_WINDOWS = {
    # feature_min_ss data (0x61229000..0x612295c4 used) is reserved to 0x61229600; 0x61229600..0x61229e00 is the aspect module's
    # SCP tile block (docs/xpan_scp_tile.md). Neither touches the v2 relocation window 0x61225000..0x61227000.
    "feature_min_ss": [(0x61229000, 0x61229600)],
    "feature_aspect_pano": [(0x6122B600, 0x6122BC00), (0x61227C00, 0x61228000), (0x6122BCB0, 0x6122C000),
                            (0x61229600, 0x61229E00)],
    "feature_focus_ring": [(0x61229E00, 0x61229E10)],
    # code + the feature_art_ux menu-data spill that only nf_look builds use (UX_SPILL_AT)
    "feature_nf_look": [(0x6122AF00, 0x6122B000), (0x61227610, 0x61227800)],
    "feature_movie_log": [(0x6122BC00, 0x6122BC40)],
    "feature_rs_probe": [(0x6122BC40, 0x6122BCB0)],
    "feature_space_probe": [(0x6122BC40, 0x6122C000)],
    "feature_space_probe_early": [(0x6122BC40, 0x6122C000)],
    "feature_sec1_probe": [(0x6122BC40, 0x6122C000)],
    # layout v2 uses 0x61228c00..0x61228d40 only; the legacy layout (cl_nmi at 0x61228800) has no feature_screenshot.
    "feature_crash_log": [(0x61228C00, 0x61228D40)],
    # the last one: end of the sidebar icon data's budget, unused by feature_art_atlas (0x61224f00 up stays free for a verifier)
    "feature_screenshot": [(0x61228400, 0x61228C00), (0x61228D40, 0x61229000), (0x61229E10, 0x6122A000),
                           (0x61224D80, 0x61224F00)],
}


def check_sec6_windows(selected) -> None:
    names = [m for m in selected if m in SEC6_EXT_WINDOWS]
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            for alo, ahi in SEC6_EXT_WINDOWS[a]:
                for blo, bhi in SEC6_EXT_WINDOWS[b]:
                    if alo < bhi and blo < ahi:
                        raise LayoutError(
                            f"{a} ({alo:#x}..{ahi:#x}) and {b} ({blo:#x}..{bhi:#x}) reserve overlapping Sec 6 "
                            f"extension windows: build them separately")


def load_modules_config(path: Path = MODULES_PATH) -> dict:
    data = json.loads(path.read_text())
    mods = data.get("modules")
    if not isinstance(mods, dict):
        raise LayoutError(f"{path}: missing top-level 'modules' object")
    return mods


def _estimate(desc: dict, film_entry: str | None) -> int:
    est = desc.get("estimated_bytes", 0)
    if isinstance(est, dict):
        if not film_entry or film_entry not in est:
            raise LayoutError(
                f"{desc.get('name', '?')}: missing byte estimate for entry mode {film_entry!r}"
            )
        return int(est[film_entry])
    return int(est)


def validate_module_set(selected: list[str], descriptors: dict, *,
                        film_entry: str | None = None) -> None:
    if not selected:
        raise LayoutError("no patch modules selected")
    if len(selected) != len(set(selected)):
        dup = sorted({m for m in selected if selected.count(m) > 1})
        raise LayoutError(f"duplicate module(s): {dup}")

    unknown = [m for m in selected if m not in descriptors]
    if unknown:
        raise LayoutError(f"unknown module(s): {unknown}")

    sel = set(selected)
    for name in selected:
        desc = descriptors[name]
        for dep in desc.get("depends_on", []):
            if dep not in sel:
                raise LayoutError(f"{name}: missing dependency {dep!r}")
        for conflict in desc.get("conflicts", []):
            if conflict in sel:
                raise LayoutError(f"{name}: conflicts with selected module {conflict!r}")

    has_core = "feature_caduceus" in sel
    if has_core:
        modes = descriptors["feature_caduceus"].get("entry_modes", [])
        if film_entry not in modes:
            raise LayoutError(
                f"feature_caduceus: film_entry must be one of {modes}, got {film_entry!r}"
            )
    elif film_entry is not None:
        raise LayoutError("--film-entry requires feature_caduceus in the selected module set")

    # The legacy entry modules are mutually exclusive by their own conflicts.
    legacy_entries = [m for m in ("feature_art_filter", "feature_film_sims") if m in sel]
    if len(legacy_entries) > 1:
        raise LayoutError(f"multiple legacy entry modules selected: {legacy_entries}")


def check_hook_ownership(claims: dict[str, list[tuple[int, int]]]) -> None:
    """Fail closed when two modules claim overlapping stock hook/data ranges ({module: [(lo, hi), ...]})."""
    claimed: list[tuple[int, int, str]] = []
    for mname, spans in claims.items():
        for lo, hi in spans:
            for olo, ohi, oname in claimed:
                if lo < ohi and olo < hi:
                    raise LayoutError(
                        f"hook collision: {mname} claims {lo:#x}..{hi:#x}, "
                        f"already claimed by {oname} {olo:#x}..{ohi:#x}"
                    )
            claimed.append((lo, hi, mname))


def check_fixed_ram(claims: dict[str, list[tuple[int, int]]]) -> None:
    """Fail closed when two selected modules claim overlapping fixed RAM bytes (comparing 29-bit physical aliases)."""
    claimed: list[tuple[int, int, int, int, str]] = []
    for mname, spans in claims.items():
        for lo, hi in spans:
            if hi <= lo:
                raise LayoutError(f"fixed RAM range invalid in {mname}: {lo:#x}..{hi:#x}")
            plo = lo & 0x1FFFFFFF
            phi = plo + (hi - lo)
            for oplo, ophi, olo, ohi, oname in claimed:
                if plo < ophi and oplo < phi:
                    raise LayoutError(
                        f"fixed RAM collision: {mname} claims {lo:#x}..{hi:#x}, "
                        f"overlapping {oname} {olo:#x}..{ohi:#x}"
                    )
            claimed.append((plo, phi, lo, hi, mname))


def validate_descriptors(descriptors: dict) -> None:
    for name, desc in descriptors.items():
        for dep in desc.get("depends_on", []):
            if dep not in descriptors:
                raise LayoutError(f"{name}: dependency {dep!r} is not a known module")
        for conflict in desc.get("conflicts", []):
            if conflict not in descriptors:
                raise LayoutError(f"{name}: conflict {conflict!r} is not a known module")
        if not desc.get("sections"):
            continue
        for sec in desc["sections"]:
            if not isinstance(sec, int) or sec < 1:
                raise LayoutError(f"{name}: invalid section {sec!r}")
        if "estimated_bytes" not in desc:
            raise LayoutError(f"{name}: missing estimated_bytes")


def section_usage(rows: list[dict]) -> dict[int, int]:
    """Sum written bytes per proven section from audit rows (placements only)."""
    out: dict[int, int] = {}
    for row in rows:
        placement = row.get("placement", "")
        if not placement.startswith("section_"):
            continue
        try:
            sec = int(placement.split("_")[1])
        except (IndexError, ValueError):
            continue
        out[sec] = out.get(sec, 0) + int(row.get("size", 0))
    return out


def validate_section_capacity(cfg: dict, rows: list[dict], *, sec6_ext_bytes: int = 0,
                              sec1_ext_bytes: int = 0) -> None:
    caps = {
        int(s["section"]): int(s["bytes"])
        for s in cfg["proven_section_tails"]["sections"]
    }
    if sec6_ext_bytes:
        caps[6] = caps[6] + sec6_ext_bytes
    if sec1_ext_bytes:
        caps[1] = caps[1] + sec1_ext_bytes
    for sec, used in sorted(section_usage(rows).items()):
        cap = caps.get(sec)
        if cap is None:
            raise LayoutError(f"edit placed in unknown section {sec}")
        if used > cap:
            raise LayoutError(
                f"section {sec}: {used} B written but only {cap} B proven tail exists"
            )


def _selftest() -> None:
    a = SectionTailAllocator(0x1000, 0x1100, head_guard=16, tail_guard=16)
    assert a.allocate("a", 64) == 0x1010
    assert a.allocate("b", 64) == 0x1050
    assert a.free == 0x60
    try:
        a.allocate("c", 0x100)
    except LayoutError:
        pass
    else:
        raise AssertionError("allocator must fail on overflow")

    b = SectionTailAllocator(0x2000, 0x2040)
    b.allocate("x", 0x30, align=4)
    # Deliberate overlap fixture: the same address must be refused.
    try:
        b.allocate_at("y", 0x2000, 0x10)
    except LayoutError:
        pass
    else:
        raise AssertionError("allocator must fail on overlapping placements")

    mods = load_modules_config()
    for bad in (
        ["feature_sd_loader", "safety_step5_noop"],  # explicit conflict
        ["missing_module"],                          # unknown module
        ["feature_caduceus"],                        # missing loader dependency
    ):
        try:
            validate_module_set(bad, mods, film_entry="both" if "feature_caduceus" in bad else None)
        except LayoutError:
            pass
        else:
            raise AssertionError(f"module set must be rejected: {bad}")

    # Duplicate hook ownership: two modules claiming overlapping stock bytes must be refused.
    try:
        check_hook_ownership({"m1": [(0x603BD31A, 0x603BD321)], "m2": [(0x603BD320, 0x603BD325)]})
    except LayoutError:
        pass
    else:
        raise AssertionError("duplicate hook ownership must be rejected")
    check_hook_ownership({"m1": [(0x603BD31A, 0x603BD321)], "m2": [(0x603BD321, 0x603BD325)]})  # adjacent: ok

    # Fixed RAM ownership: exact, partial, and cached/uncached alias overlaps must be refused; adjacent is ok.
    for bad_ram in (
        {"m1": [(0xA2682CE0, 0xA2682CE6)], "m2": [(0xA2682CE0, 0xA2682CE4)]},
        {"m1": [(0xA2682CE0, 0xA2682CE6)], "m2": [(0x62682CE4, 0x62682CE8)]},  # cached vs uncached alias
    ):
        try:
            check_fixed_ram(bad_ram)
        except LayoutError:
            pass
        else:
            raise AssertionError(f"overlapping fixed RAM must be rejected: {bad_ram}")
    check_fixed_ram({"m1": [(0xA2682CE0, 0xA2682CE6)], "m2": [(0xA2682CE8, 0xA2682CEC)]})  # disjoint: ok
    check_fixed_ram({"m1": [(0xA2682CE0, 0xA2682CE6)], "m2": [(0xA2682CE6, 0xA2682CEA)]})  # adjacent: ok

    # Relocation placement (#51): sequential, aligned, fail-closed at the window end.
    r = SectionTailAllocator(0x61225000, 0x61227000, align=4)
    assert r.allocate("core", 1858) == 0x61225000
    assert r.allocate("halation", 400) == 0x61225744       # 1858 rounded up to the 4-byte boundary
    try:
        r.allocate("too_big", 0x2000)
    except LayoutError:
        pass
    else:
        raise AssertionError("relocation window must fail on overflow")

    print("module_layout selftest: PASS")
    print(a.report())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="validate the descriptor table")
    ap.add_argument("--selftest", action="store_true", help="run allocator tests")
    args = ap.parse_args()
    if args.selftest:
        _selftest()
        return 0
    mods = load_modules_config()
    if args.check:
        validate_descriptors(mods)
        for name, desc in sorted(mods.items()):
            est = desc.get("estimated_bytes")
            print(f"{name:<28} kind={desc.get('kind'):<8} sections={desc.get('sections')} bytes={est}")
        print(f"module_layout: {len(mods)} descriptors OK")
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
