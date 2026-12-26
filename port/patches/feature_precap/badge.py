"""Live-view circular two-arrow Pre-Capture badge (placed in Sec 1 ext via feature_border)."""
from __future__ import annotations

import math
from pathlib import Path

PC_BADGE_AT = 0xA27948FC


def _pack_rects(grid: list[list[int]], size: int) -> list[tuple[int, int, int, int]]:
    left = {(x, y) for y in range(size) for x in range(size) if grid[y][x]}
    rects: list[tuple[int, int, int, int]] = []
    while left:
        x, y = min(left, key=lambda p: (p[1], p[0]))
        w = 1
        while (x + w, y) in left:
            w += 1
        h = 1
        while all((x + dx, y + h) in left for dx in range(w)):
            h += 1
        rects.append((x, y, x + w - 1, y + h - 1))
        left -= {(x + a, y + b) for a in range(w) for b in range(h)}
    return rects


def badge_rects() -> tuple[list[tuple[int, int, int, int]], list[tuple[int, int, int, int]]]:
    """24x24 two circular arrows (head-to-tail), matching upper-right AF confirmation circle size."""
    w = h = 24
    cx = cy = 11.5
    radius = 7.8
    fg = [[0] * w for _ in range(h)]

    def add_pt(px: float, py: float) -> None:
        ix, iy = int(round(px)), int(round(py))
        if 1 <= ix < w - 1 and 1 <= iy < h - 1:
            fg[iy][ix] = 1

    for start_deg, end_deg in ((-145, -25), (35, 155)):
        steps = 120
        for i in range(steps + 1):
            ang = math.radians(start_deg + (end_deg - start_deg) * i / steps)
            for dr in (-1.0, -0.5, 0.0, 0.5, 1.0):
                r = radius + dr
                add_pt(cx + r * math.cos(ang), cy + r * math.sin(ang))
        ah = math.radians(end_deg)
        hx, hy = cx + radius * math.cos(ah), cy + radius * math.sin(ah)
        tx, ty = -math.sin(ah), math.cos(ah)
        nx, ny = math.cos(ah), math.sin(ah)
        for u_step in range(-2, 18):
            u = u_step * 0.25
            half_w = 3.4 * (4.2 - u) / 4.7 if u <= 4.2 else 0.0
            if half_w < 0:
                continue
            for n_step in range(-16, 17):
                offset = n_step * 0.25
                if abs(offset) <= half_w:
                    add_pt(hx + u * tx + offset * nx, hy + u * ty + offset * ny)

    # Dilated solid silhouette for crisp 1px dark outline behind foreground arrows
    bg = [[0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if fg[y][x]:
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if 0 <= x + dx < w and 0 <= y + dy < h:
                            bg[y + dy][x + dx] = 1

    return _pack_rects(bg, w), _pack_rects(fg, w)


def with_badge(border_src: str) -> str:
    """Enable feature_precap badge hooks in feature_border/border.s."""
    return f"    .equ ENABLE_PRECAP, 1\n    .equ PC_BADGE_AT, {PC_BADGE_AT:#x}\n{border_src}\n"


def badge_blob(helpers: dict, at: int, fill_rect: int) -> bytes:
    """Assemble badge.s + rectangle tables at `at` with audited MN10300 code."""
    bg_rects, fg_rects = badge_rects()
    tbl = "".join("    .byte " + ", ".join(map(str, r)) + "\n" for r in bg_rects + fg_rects)
    src = (
        (Path(__file__).resolve().parent / "badge.s").read_text()
        + f"\n    .equ PC_BADGE_AT, {PC_BADGE_AT:#x}"
        + f"\n    .equ PC_BG_N, {len(bg_rects)}"
        + f"\n    .equ PC_FG_N, {len(fg_rects)}"
        + f"\n    .balign 4\npc_badge_tbl:\n{tbl}"
    )
    blob, sym = helpers["assemble_asm"](src, at, {"FILL_RECT": fill_rect}, audit=False)
    code = blob[: sym["pc_badge_tbl"] - at]
    for name in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[name](code, at, "feature_precap badge")
    return blob
