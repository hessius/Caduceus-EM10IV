# E140 early-tail space budget (#51, layout v2)

**Camera update (2026-12-15, `camera-tested`):** movie-log is the proven cause of the rc3 loop (`v0.5.0-rc3` looped, `v0.5.0-rc3-nolog` booted) and the prime suspect for rc2. Layout v2 without movie-log is untested on camera, so v2 is neither cleared nor blamed.

**Layout v2 is the builder default.** Its first camera build (`v0.5.0-rc2`) boot-looped (gate placement, see
[load_order_check.md](load_order_check.md)); with the safe gate placement `v0.5.0-test-v2` boots on camera (2026-12-15).
`--layout legacy` stays available explicitly (same safe gate placement). Known legacy limit: `--rs-probe` does not fit
next to `--movie-log` (26 B gate, 24 B free: 2 B short).

**Legacy fit of all release-flag combinations** (`emulator-only`, build-time check 2026-12-15; flags `sharp_off`,
`ir_swap`, `movie_4k_150`, `video_rot`, `xpan`, `movie_log`, `rs_probe`, 128 per film entry): every combination
**without `rs_probe` fits** (`full-ux` and `full-art`). Only `rs_probe` combinations fail: `full-ux` 16/128 (minimal
sets, each with `rs_probe`: `ir_swap`+`sharp_off`+`video_rot`; `movie_log`+`sharp_off`+`video_rot`;
`ir_swap`+`movie_log`+`video_rot`), `full-art` 4/128 (`ir_swap`+`movie_log`+`sharp_off`+`video_rot`). Among
`--package-all` targets only `caduceus_both_full_ux_max` does not fit; it is built in v2 (`TARGET_LAYOUT`, audit
only). A release variant that does not fit is listed under `unavailable` in `variants.json` and reported by the
builder and the installer; a `--release` whose own combination does not fit exits with a message and writes nothing.

Labels: everything here is `analysis/guess` (static) or `emulator-only` (builds + om-emu); **nothing is camera-tested**
until §25 of `test_logs/phase4_hardware.md` passes. Regenerate the tables with
`python3 port/scripts/space_budget.py [--frozen-layout] --flags <release flags>` (this script budgets v2 unless
`--frozen-layout` is given).

## 1. Why the early tails are the scarce resource

Sections are copied **1,2,3,4,5,6,7,8,9** at boot (corrected 2026-12-15, `analysis/guess` from disassembly; see `load_order_check.md`; older text said 1,7,2,...). A hook at a stock site in section S may only jump into code that is
copied no later than S, otherwise it needs a **section gate** (`port/scripts/section_gate.py`) in a pool copied no later
than S. Almost every image-pipeline hook site is in **Sec 2**, so its gate must live in the **Sec 1 or Sec 2
tail** (Sec 7 is copied after Sec 2 and does NOT count; correction 2026-12-15; the Sec 7 tail only serves Sec 7-9 sites or code reached through a gate, plus the proven-safe `0x603e0f40` gate). Sec 3/4/5/9 tails cannot host a gate for a Sec 2 site; the Sec 6 extension (64 KiB, copied
with Sec 6) serves only Sec 6+ sites, but is a fine home for any code reached *through* a gate.

Before #51 these three pools also held module code (the shared core 1,860 B in Sec 1, halation 400 B + halation_cpu
413 B in Sec 7, small halation_cpu pieces), so the gates of the opt-in flags ran out of room: `--rs-probe` (26 B gate)
did not fit on the full v0.5.0 stack, and the Tier 1 flags only fitted in one particular flag order.

## 2. Before / after (early pools)

Compositions: **rc1** = `--film-entry full-ux --sharp-off --xpan --movie-log` (+ default video_rot) = `v0.5.0-rc1`;
**max** = rc1 + `--ir-swap --movie-4k-150` (+ `--rs-probe` in v2: it did not fit in legacy).

| Pool (load order) | Size | rc1 legacy used / free | rc1 v2 used / free | max legacy used / free | max v2 (+rs-probe) used / free |
|---|---:|---:|---:|---:|---:|
| Sec 1 tail `0x60210078..0x60210800` | 1928 | 1893 / 35 | **0 / 1928** | 1917 / 11 | **0 / 1928** |
| Sec 7 tail `0x61378c68..0x61379000` | 920 | 881 / 39 | 194 / 726 | 883 / 37 | 246 / 674 |
| Sec 2 tail `0x6055b690..0x6055b800` | 368 | 348 / 20 | 363 / 5 | 348 / 20 | 363 / 5 |
| **Gate-capable for Sec 2 sites (1+7+2)** | **3216** | **3122 / 94** | **557 / 2659** | **3148 / 68** | **609 / 2607** |
| Sec 3 tail `0x605b18c0..0x605b2000` | 1856 | 1766 / 90 | 1400 / 456 | 1766 / 90 | 1400 / 456 |
| Sec 4 tail `0x607477c0..0x60747800` | 64 | 54 / 10 | 0 / 64 | 54 / 10 | 0 / 64 |
| Sec 5 tail `0x60b8ee40..0x60b8f000` | 448 | 388 / 60 | 388 / 60 | 388 / 60 | 388 / 60 |
| Sec 6 tail `0x6121bd88..0x6121c000` | 632 | 582 / 50 | 582 / 50 | 582 / 50 | 582 / 50 |
| Sec 9 tail `0x6143a1d4..0x6143a800` | 1580 | 1498 / 82 | 1176 / 404 | 1498 / 82 | 1176 / 404 |
| Sec 6 extension `0x6121c000..0x6122c000` | 65536 | 29937 / 35599 | 33385 / 32151 | 29983 / 35553 | 33537 / 31999 |

**Freed:** 2,539 B (max) / 2,565 B (rc1) of gate-capable early space, i.e. room for ~95 more gates at ~27 B each;
plus 366 B Sec 3, 64 B Sec 4, 322 B Sec 9. In v2 the Sec 1/7/2 pools hold **only gates** (the regression asserts it).
Cost: 3,524 B of the Sec 6 extension (relocation window, §4) and 5 new gates (141 B) for the core hooks.

## 3. Gate scheme (v2) and what compaction buys

Per gate: `btst 1,(0xa272e475)` (7 B) · `beq stock` (2) · `jmp target` (5) · displaced stock instructions · `jmp back`
(5) — ~19 B + displaced bytes (19..31 B, avg 26.5 B). A shared check routine reached by `call`/`calls` was rejected:
both write the return address to `(0,sp)` (live caller stack at a mid-function site) and `call` overwrites MDR; there is
no free register to pass a return address through a `jmp`; `btst` has no shorter form for an address this high; AM33
has no conditional branch longer than d8. A runtime "install hooks after boot" scheme (no gates at all) was rejected:
it needs icache/dcache maintenance on code another task may be executing (unprovable without a camera test).

What v2 changes (`layout="v2"`, the default):
- **Byte packing:** gates are not 4-byte aligned and have no 4 B guard between each other (AM33 code needs no
  alignment; a gate is entered only at its first byte). Saves ~1.5 B/gate (the legacy max stack needed a 24 B gate in
  Sec 1 that now packs into Sec 2).
- **Placement:** most-constrained site first (earliest-loaded site section), into the latest-loaded eligible pool
  (6x → 2 → 7 → 1), so Sec 1 (the only pool for a Sec 1 site) stays free.
- **Proof obligations (`port/scripts/test_section_gate.py`, every template):** the template's displaced text equals the
  stock firmware at the site; the closed path is control-flow equivalent to it (same instructions, a conditional branch
  may only be inverted around a `jmp` to the same target, ends with `jmp site+len` unless the stock sequence ends in a
  transfer); the gate assembles to `btst/beq/jmp`. Flags: each displaced sequence sets the flags before reading them
  (checked by hand for the 5 new core sites: `cmp` / `mov`+`btst` / `call` / `movhu`+`cmp` / `extbu`+`cmp`), and the
  stock path re-creates the flags the resume point reads. MDR: no gate uses `call` except where the displaced stock
  instruction is itself a `call` (same effect as stock).
- **Transitive reach audit (`section_gate.reach_audit`, run by every build):** code reached by an *ungated* hook (and
  everything it reaches by direct branch/call, and every Caduceus address it loads) must be copied no later than the
  site. One justified runtime-guarded edge is allow-listed (core `resolve_look` → Sec 3 CC continuation, only with a
  valid heap P, i.e. after the gated SD loader). It is what keeps the core in Sec 1 when `feature_base_curve` (an
  ungated Sec 2 caller of `resolve_look`) is built.

## 4. Relocation window (Sec 6 extension `0x61225000..0x61227000`, 8 KiB)

Taken from the top of the old `feature_art_ux` menu-data budget (`UX_MENU_DATA_LIMIT` now `0x61225000`: 24 KiB,
14.7 KiB used). `0x61227000..0x61227800` (split-tone / SD loader RAM) is untouched. Placed by
`module_layout.SectionTailAllocator` in module build order (`helpers["reloc"]`, no hardcoded addresses; `_check_reloc`
fails on any other edit inside the window). Max stack:

| Addr | Bytes | Module | Was |
|---|---:|---|---|
| `0x61225000` | 1860 | `feature_caduceus` core (cc_sel/cc_hl/fs_hook/art_key/lv_mono + resolve_look) | Sec 1 `0x60210090` |
| `0x61225744` | 400 | `feature_halation` | Sec 7 `0x61378c80` |
| `0x612258d4` | 368 | `feature_halation_cpu .hlc_entry` | Sec 9 `0x6143a68c` |
| `0x61225a44` | 372 | `.hlc_passb` | Sec 3 `0x605b1e88` |
| `0x61225bb8` | 424 | `.hlc_hot` | Sec 7 `0x61378e54` |
| `0x61225d60` | 60 | `.hlc_box` | Sec 4 `0x607477c0` |
| `0x61225d9c` | 40 | `.hlc_ztab` (data) | Sec 1 `0x602107d4` |
| `0x61225dc4..0x61227000` | 4668 | free | |

Relocation only happens with `feature_sec6_ext` (all full-ux / full-art builds). Without it, or with
`feature_base_curve` (core), modules keep their legacy addresses.

## 5. Remaining early items (max stack, v2) and their class

| Pool | Item | Bytes | Class | Note |
|---|---|---:|---|---|
| Sec 1/7/2 | 23 section gates | 609 | must-be-early | per site, pool ≤ site section |
| Sec 3 | `feature_sd_loader` | 1344 | movable | gated (appevent); Sec 3 is not gate-capable for Sec 2 sites, so moving gains no gate room |
| Sec 3 | `feature_caduceus` entry_cc | 56 | movable | gated (wb); same |
| Sec 5 | `feature_grain` | 388 | movable | gated; same |
| Sec 9 | `feature_caduceus` ART labels | 1176 | movable | Sec 6 sites → would drop the 2 Sec 9 gates (60 B, 6x pool) |
| Sec 6 tail | `feature_halation_cpu` run/open/data, step-3 text | 582 | movable / ungated (Sec 6 site) | not gate-capable for early sites; no gain |

## 6. Frozen layout

`--layout legacy` reproduces the pre-#51 placement exactly: `port/scripts/check_frozen_layout.py` rebuilds 13 committed
recipes from source byte-identically (v0.4.0 … v0.5.0-rc1; older recipes were already built from older sources and
rebuild only via `--from-edits`, unchanged). v2 is the default; only v2 recipes record `"layout": "v2"`, a recipe with no layout key means legacy.
v2 recipes (`v0.5.0-rc2`) stay rebuildable with `--from-edits` (the builder warns).

## 7. Adding early pools later (table-driven)

Gate pools (`section_gate.POOLS_V2`), section extensions (`section_gate.SECTION_EXTS`) and relocation windows
(`build_em10iv.RELOC_WINDOWS`) are tables. Once a Sec 1 / Sec 7 `section_end` extension (note 2026-12-15: a Sec 7 extension is usable only for code reached through a gate or from Sec 7-9 sites; the Sec 1 extension stays the valuable early one) is camera-proven
(research/v050-space-sources: Sec 1 → `0x6023f800`, Sec 7 → `0x613bd000`, `emulator-only`, NOT used here), adding it is
one row in each: the load-order and reach audits then treat the range as that section, so code moved there needs **no
gate** for Sec 2 sites, and the range becomes a gate pool. The v2 Sec 6 extension gate pool stops at `0x6122bc00`
(`0x6122bc40..0x6122c000` = rs_probe / space-probe code).

## 8. Remaining #51 work

- Allocator-placed so far: `feature_caduceus` core, `feature_halation`, `feature_halation_cpu` early pieces (v2 + Sec 6
  extension). Still at fixed addresses: `feature_sd_loader` (`0x605b1900`), entry_cc (`0x605b1e40`), ART labels
  (`0x6143a1f0`), `feature_grain` (`0x60b8ee50`), and every Sec 6 extension window (atlas, art_ux, gamma, min_ss,
  ir_swap, sharp_off, video_rot, aspect_pano, movie_log, rs_probe). Next step: one allocator per pool for all of them,
  with the legacy addresses kept only under `--layout legacy`.
- Optional: ART labels Sec 9 → Sec 6 extension (drops 2 gates / 60 B in the 6x gate pool; frees Sec 9).
- Legacy pre-gate recipes (v0.1.0 … v0.3.x) rebuild only via `--from-edits` (unchanged), not from source.

## Camera status (2026-12-15, `camera-tested`)
Layout v2 with safe gate placement boots on camera (`v0.5.0-test-v2`, and `v0.5.0-probe-space` with the extensions). Number of cold boots was not reported, and the Body row of probe-space (`1?7?6?`) has not been reported, so the extension memory areas themselves are not yet confirmed. See `test_logs/phase4_hardware.md` sections 26 and 30.

The three probe ranges (Sec 1 ext, Sec 7 ext, Sec 6 rest) are confirmed loaded and executable on camera (Body row `1Y7Y6Y : 002`, 2026-12-15) with the limits in `space_sources.md`. Sec 1 is the valuable early one. Not used by any feature yet.

## 7. `--border` (#144, `emulator-only` build numbers)

| Item | Pool | Bytes | Note |
|---|---|---|---|
| `feature_border` (bd_run, cr_bdc, lv_bdr_*, tables, 21-entry LV rect table) | v2 reloc window `0x61225000..0x61227000` at `0x612258a8` | 2404 | code + data; no early-pool use, no gates |
| Reloc window total (8192 B), full-ux + movie_rate base | | 3467 used / 4725 free | rc5 release default |
| Reloc window, + `--border` | | 5817 used / 2375 free | `caduceus_both_full_ux_border` |
| Reloc window, max stack (+ xpan, movie_log, rs_probe, ...) | | 5908 used / 2284 free | `caduceus_both_full_ux_max` |
| `feature_art_ux` sidebar scroll + Border row | Sec 6 ext | included in `feature_art_ux` | 5 + 1 hooks in Sec 6 sites, 0 gates |
| Hook sites | Sec 6 | 8 + 7 + 8 B displaced (LV) | `0x60e2755c`, `0x60d9a1b6`, `0x60d058a0` |

## 10. Free space at v0.5.0 (counted from built recipes, 2026-12-16)

| Area | Size | v0.5.0 defaults, free | rc7 + IR swap, free |
|---|---:|---:|---:|
| Sec 1 tail (early) | 1928 | 1139 | 1106 |
| Sec 2 tail (early) | 368 | **5** | **5** |
| Sec 3 tail | 1856 | 456 | 456 |
| Sec 5 tail | 448 | 88 | 88 |
| Sec 6 tail | 632 | 50 | 50 |
| Sec 7 tail | 920 | 895 | 895 |
| Sec 9 tail | 1580 | 404 | 404 |
| Movable window `0x61225000..0x61227000` | 8192 | 2299 | 2299 |
| `art_ux` code / tables | 8192 / 24576 | 1932 / 7932 | 1932 / 7932 |

Borders and the crash logger together use 586 B of the Sec 1 tail, 2441 B of the movable window and none of the Sec 2 tail.
All 256 installer combinations fit. The three ranges from the space probe (192,512 B after Sec 1, 278,528 B after Sec 7,
634,880 B after Sec 6) are still unused; check them once more on camera after heavy use before building on them.
