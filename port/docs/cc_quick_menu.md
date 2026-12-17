# Color Creator as a film-sim quick menu (#117)

Status: implemented on `feat/cc-quick-menu` and merged into `release/v0.4.0`, but **not shipped**: the
camera test of `v0.4.0-rc1` (2026-12-13) showed the **Color Creator capture crash is not fixed**. Fix attempt 2
(v0.4.1) **failed on camera** (2026-12-13, §16.2). The module bisection (§17/§18) found `feature_grain`; fix 3
(below) is `emulator-only` in `v0.4.1-test-cc2`, camera plan §19. Do not flash `v0.4.1-test-cc` / `-test-all-cc`. v0.4.0 ships
ART-only (`--film-entry full-art`); the CC code stays in the tree. Phases 2/3a (trims, names) were never
camera-tested because every CC look capture crashes.

## Design decision (2026-12-14): Color Creator is the colour mode

**#117 scope, final:** Vividness/Highlight/Shadow trims + look name in the Super Control Panel + Hue ≥ n →
stock CC. Ship once `phase4_hardware.md` §19 passes. No dial limit, no ring recolouring/swatches.

Decided with the user: **Color Creator applies a look's colour only; ART rows are the full film sim.** This is
intended behaviour, not a limitation to fix.

| | Color Creator (colour mode) | ART rows (full sim) |
|---|---|---|
| HSL sectors, matrix, Blacks/Whites, base curve, look split tone | yes | yes |
| Vividness / Highlight / Shadow trims (#117) | yes | no (ART split sliders instead) |
| Grain, halation, glow/bloom, clarity, CPU halo | **no** | yes |
| Sharpness | camera's own CC Sharpness (−2..+2) | Sharpness Off (−5) |

Why (`analysis/guess`): grain and halation reuse the ART Grainy Film II / Soft Focus stages, whose device
entries and texture exist only in an ART filter job. Forcing them onto a CC capture froze the camera twice
(v0.3.0, #115 E1). Giving CC captures those stages would mean faking an ART job deep in the capture path, which
om-emu cannot run. `resolve_art_look` enforces the split in code.

Backlog (not planned): Sharpness −2 (the CC minimum) for CC looks, one camera test; a CPU-only grain pass on a
hook that every capture runs, research only.

## Cause found (round 4, `camera-tested` 2026-12-13) and fix 3 (`emulator-only`) — read this first

Bisection (`phase4_hardware.md` §17/§18): base, +art_ux, +gamma, +halation, +halation/halation_cpu, +min_ss all PASS;
**base + `feature_grain` alone FAILS** (freeze on the first CC Portra 400 RAW+JPEG shot). Portra 400 has grain 1.

**Mechanism (`analysis/guess`).** #117 kept the ART-only passes off Color Creator by testing the *job key*
(`job+11308 == 2`). The key is per job, not per picture mode: stock `effect_key_map` (`0x603570f3`) gives jobs of
type `0x100a`/`0x2006` the picture-mode code and others a key from a table on `capture+24014`, which includes key 2
(caller `0x603f78d6`). A key-2 job in a CC look capture therefore passed the gate, `gr_level` resolved the CC
look's grain, and `gr_wl` forced the Grainy Film II work-list onto a job with no GF texture: the v0.3.0 crash,
through a different door. In om-emu, the E1 recipe builds the GF list for a key-2 job while CC is selected.

**Fix 3.** `resolve_art_look` (`cc_trim.s`, Sec 6 ext) = `resolve_look`, but "no look" when the picture mode
(0x9481) is Color Creator. Grain, halation, CPU halo and grain-select call it, so in Color Creator they behave
exactly as in a CC capture with no look, which passed on camera. Colour/tone/gamma/trims keep `resolve_look`. ART-only
builds are byte-identical. Builds: `v0.4.1-diag-cc-grain2` (A/B for E1), `v0.4.1-test-cc2`, `v0.4.1-test-all-cc2`;
camera plan `phase4_hardware.md` §19.

## Fix attempt 2 camera result (2026-12-13, `camera-tested`): FALSIFIED

`v0.4.1-test-cc`, Color Creator Hue 0 (Portra 400), Vividness/Highlight/Shadow 0, RAW+JPEG: the first shot saved
nothing and the SD icon kept blinking. Live view kept running this time (rc1 froze after 20+ s). That is the
"neutral CRASH" branch below: neither Sharpness Off on CC jobs nor the `cc_trim` copy is the trigger.

**Round 3: module bisection** (`phase4_hardware.md` §17). Instead of dropping hook spans from a recipe, each build
is a module subset built through the `--release` code path. None has `sharp_off`; base = minimal CC + `sec6_ext`.
D1 base, D2 +`art_atlas`/`art_ux`, D3 all-but-`art_ux`, D4 +`gamma`, D5 +`grain`/`halation`/`halation_cpu`/`min_ss`.
Reasoning (`analysis/guess`): the only camera-tested passing full-ish build was v0.3.0 bisection row 3 (no
`art_ux`). Every crashing build since has had `art_ux`, so D2/D3 test that first, and D1 re-checks the base with v0.4
code.

**Round 3 result (`camera-tested` 2026-12-13, `phase4_hardware.md` §17):** base, +art_ux and +gamma PASS; all-but-art_ux
and base+grain/halation/halation_cpu/min_ss FAIL (and both boot-loop in P). The trigger is in that group. Round 4
(§18) splits it into one module per build. The P boot loop matches a gap in `section_gate.py`: it gated the
halation hooks only when `art_ux` was selected, and on a CC look `resolve_look` continues into Sec 3 / Sec 6 ext.
Gated in the builder (`cc_entry`). *Correction:* that gap cannot explain the loop (the CC path needs the heap
block, which exists only after all sections are copied); the gate is now required for `resolve_art_look`. The P boot
loop is still unexplained.

## v0.4.1 fix attempt 2 (`emulator-only`; mechanism `analysis/guess`)

**Reasoning.** Minimal CC (`sd_loader` + `feature_caduceus`) saved JPEG + ORF for CC looks on camera (v0.3.0
bisection row 5), and `full-ux minus art_ux` saved colour looks too (row 3, with gamma, grain, halation,
halation_cpu, lcd_tint, sec6, atlas). rc1 crashed with a new symptom (nothing saved, v0.3.0 saved the JPEG), and
the two §13 diagnostic builds crashed too. Code that is new since then, runs **only** when a look resolves in
Color Creator, and was still active in both diagnostic builds:

| Code | What it did in a CC look capture | v0.4.1 |
|---|---|---|
| `feature_sharp_off` `sh_get` (new in v0.4) | capture Sharpness forced to −5 (CC range −2..+2). The capture snapshot copies it into the picture-mode record at capture+24806 (`0x602b8f9f`), which the RAW/ORF side reads; ART captures take a separate `pm ≥ 100` branch there | **ART-only**: picture mode 9 → stock Sharpness |
| `cc_trim` (#117 Phase 2, new in v0.4) | every CC look resolved to a trimmed copy at `cc_rec` (`0x61227bc0`, extended Sec 6) | Vividness, Highlight and Shadow **all 0** → the `LOOKS.BIN` record itself (no copy, minimal-CC data path). Any dial moved → trimmed copy as before |

`feature_gamma` used `rec == cc_rec` to recognise a CC look (ART split sliders ignored); it now also checks picture
mode 9, so neutral dials keep that behaviour. ART-only builds compile both checks out: v0.4.0 and v0.4.1-test-all
rebuild byte-identical (`55c7115a…`, `86c652a7…`).

**This reading needs two causes.** `sh_get` and `cc_trim` did not exist in v0.3.0, yet v0.3.0 full-ux crashed every
CC capture too. The reading is: v0.3.0's cause (ART-only passes forced onto key-11 jobs, ruled out of rc1 by the #117
key-2 gates) was real and is fixed, and rc1 has a second, new cause. The changed symptom supports this (v0.3.0 saved
the JPEG, rc1 saved nothing), but it is not proven.

**Remaining suspects if the neutral-dial capture still crashes.** Also new since minimal CC and live in both §13
diagnostic builds: the `feature_art_ux` data edits (Picture Mode sid lists, including the `pg=0x9` page, which is the
first ART page id and not Color Creator; picker descriptors; the 30 KB ART submenu tables), the gamma stage on CC jobs
(only camera-cleared for colour looks in the v0.3.0 form, bisection row 3), and the `feature_halation_cpu` WDT
10 → 30 s edits.

Ruled out statically (`analysis/guess`): stock code holding pointers into the Sec 6 extension. No
`mov imm32` or aligned data word in the stock image points into `0x6121c000..0x6122c000` apart from the
`section_end(6)` immediate, so no stock buffer is statically placed over `cc_trim`/`cc_rec`. A dynamic pool
overlapping it can't be ruled out (om-emu never runs the RAW write).

**Camera bisect without a reflash** (`phase4_hardware.md` §16): CC look + RAW+JPEG with all three dials at 0
(sharpness fix only, minimal-CC data path), then with Vividness +1 (adds the `cc_trim` copy).
- neutral PASS, trimmed PASS → fixed (Sharpness was the trigger).
- neutral PASS, trimmed CRASH → `cc_trim`/`cc_rec` is a trigger: next, move the copy into the heap `P` block.
- neutral CRASH → neither. Next is the recipe-derived bisection below (the remaining suspects above),
  starting from E0.

## Camera results 2026-12-13 (`camera-tested`)

The Phase 1 mechanism below is **falsified**. What the camera showed (`port/docs/test_logs/phase4_hardware.md`
§11, §13):

| Build / condition | Result |
|---|---|
| rc1 `cc803150…` (full-ux, CC gates key-2 only), colour look Hue 0, ART rows non-Look, RAW+JPEG | **crash** |
| same, all ART rows on Look | **crash** |
| same, CC Hue past the last look (stock CC, `LOOKS.BIN` loaded) | OK |
| same, no `LOOKS.BIN` | OK |
| same as the crashing case but **JPEG only** | **OK** |
| `v0.4.0-diag-cc-noprop` `9bda10dc…`: the 4 CC look-path prop-getter calls → `clr d0` | **crash** |
| `v0.4.0-diag-cc-noosd` `faffb34e…`: `feature_art_ux` global OSD + SCP hooks not installed | **crash** |
| ART mode, same looks, RAW+JPEG (v0.3.0 / v0.4.0) | OK |

Symptom (rc1): shutter → **no file saved** (v0.3.0 saved the JPEG, ORF missing) → SD icon blinks with live
view for 20+ s → freeze, battery pull needed. Looks like an image job that never completes (deadlock or
timeout), not an immediate fault.

**Trigger = a Caduceus look resolved in Color Creator + RAW recording.** Ruled out: the ART sliders, the
ART-only grain/halation/CPU-halo passes (gated off in rc1), live prop reads in the CC look path, the
`feature_art_ux` OSD/SCP hooks. om-emu cannot reproduce it: no image-pipeline hook fires during an
emulated S2 (traced every hook site).

Still standing from v0.3.0 (`history/v0.3.0_crash_bisect.md`): `minimal CC` (sd_loader + caduceus) saved
JPEG + ORF for colour looks; `full-ux minus feature_art_ux` saved colour looks. Caveat: the single-add-on rows
(6–12) only shot HP5 Plus, so colour-look + RAW was never tested with gamma, halation_cpu, atlas, lcd_tint or
sec6 alone.

Remaining candidates (`analysis/guess`), not yet tested:
1. **`feature_art_ux` data edits** that noosd kept: Picture Mode sid lists (`PM multi-var`, `vis_base`,
   `vis_var`, `act`, pages incl. `pg=0x9`), picker descriptors, value labels, the 30 KB ART submenu tables.
   If the capture/ORF path snapshots the picture-mode parameter list, the extra sids could matter.
2. **`feature_gamma`** on a CC job with a look (base curve + split buffers) in the RAW+JPEG flow.
3. **`feature_sharp_off`** (new in v0.4): `sh_get` returns -5 whenever a look is active, including CC jobs.
   It can't explain v0.3.0, but could explain why rc1 saves nothing where v0.3.0 saved the JPEG.
4. **`feature_halation_cpu` WDT edits** (`0x6005b241`, `0x6005bcfd`: 10 s → 30 s, global): don't trigger the
   crash, but may turn a recoverable timeout into the 20+ s hang.
5. **`cc_wb`** (skips the stock CC wheel tint when a look is active) interacting with the RAW develop path.
   Present in minimal CC, which passed, so unlikely alone.

Recommended next step: camera bisection with **recipe-derived builds** (drop hook-site edits from the rc1
recipe so those sites stay stock; no new code, rebuild via `--from-edits`, as the §13 builds were made):
- E0: rc1 with only the minimal-CC hooks left (sd_loader boot hook, core `cc_sel`/`cc_hl`/`fs_hook`,
  `cc_wb`, ART key/mono/label hooks, Sec 6 extension). Expect PASS, which validates the method.
- Then add one group back per build: art_ux data tables; gamma hook; grain + halation + halation_cpu hooks
  (+ WDT); sharp_off + min_ss.
Test each with RAW+JPEG, all ART rows on Look, CC Hue 0 (Portra 400), 3 shots + a 5-frame burst.

## Phase 1: capture safety (#115)

### Mechanism (`analysis/guess`) — FALSIFIED on camera 2026-12-13 (see above)

The old write-up blamed the number of prop-getter reads in the capture task. The evidence does not
support that: minimal CC (2 reads per `resolve_look`) works on camera, and ART captures in the same
full build do 12+ reads (4 slider helpers + 4 gamma split sliders + picmode/variation) and work.

The bisection fits a different cause better: **ART-only image passes forced into a Color Creator
(job key 11) still job.**

| Evidence (`camera-tested`, `v0.3.0_crash_bisect.md`) | Reading |
|---|---|
| minimal + grain: HP5 (grain 3) crashes every time | GF II work-list on a CC job, texture never allocated (fixed for grain 3 by `401ee92`) |
| no `feature_art_ux`: first CC shots fine, HP5 crashes | looks without grain pass, the grain-3 look takes the GF path |
| full-ux with the grain-3 fix: **every** CC look crashes, mono looks too | `feature_art_ux` routes the ART Grain/Halation sliders into `gr_level`/`ux_hl_should_run` for every look, so a slider left on Low/Med/High forces the GF II list (or the 0x80 Soft Focus passes / CPU halo) onto every CC job |
| ART mode with the same looks and sliders works | the ART job is the device those passes were built for |

### Fix

Color Creator jobs never take an ART-only pass. Every gate that accepted key 11 now accepts the
ART/Natural key (2) only:

| Module | Gate |
|---|---|
| `feature_grain` | `gr_wl` (GF II work-list), `gr_sel` (Combiner 1 select), `gr_c1` (Combiner 1 gains) |
| `feature_halation` | `hl_wl` (0x80 Soft Focus + live-view Bloom), `hl_w` (SF weight), `hl_c11` (Combiner 11 tint) |
| `feature_halation_cpu` | `hlc_sf_final` (CPU halo pass) |

Because the gates sit before `resolve_look`, a Color Creator capture now runs the same per-look code
as the camera-tested minimal CC build (HSL, CCM, Blacks/Whites, WB bypass) plus the gamma stage
(base curve + the look's own split tone; `feature_gamma` alone passed in CC, bisection row 10).
The ART split sliders no longer apply to Color Creator looks (see Phase 2), so a CC capture reads
5 props per `resolve_look`: picmode, Hue, Vividness, Highlight, Shadow.

**What Color Creator looks lose:** per-look grain, halation, bloom/clarity (Glow). ART mode keeps
all of them. Re-enabling them in CC needs the work-list/allocation for a key-11 job understood first
(follow-up, not in 0.4.0).

## Phase 2: CC values drive the look

`cc_lookup` (Sec 3) hands the selected record to `cc_trim` (extended Sec 6, `0x61227800`), which
writes a trimmed 64-byte copy to `cc_rec` (`0x61227bc0`) and returns that pointer as the look record.

| Control | Prop (sid) | Value (`emulator-only`) | Effect on the copy |
|---|---|---|---|
| Vividness | `0xe909` (618) | -4..+3, 0 = as designed | +v on all 12 saturation sectors, clamp -5..+5 |
| Highlight | `0x3719` (383) | -7..+7 | Whites += round(v·5/7), clamp -5..+5 |
| Shadow | `0x3739` (384) | -7..+7 | Blacks += round(v·5/7), clamp -5..+5 |

- The copy is always canonical `tone_flag = 1` (B/W/H/M/S + saturation nibbles), so the trims also
  work for raw-saturation (`tone_flag = 0`) records. Every other field is copied verbatim.
- **Stock Highlight/Shadow still apply.** The stock capture getter copies `0x3719`/`0x3739` into
  capture `+24773/+24774` for every picture mode (`0x60c64f4f`, `0x602b8fe8`). So in CC the dial
  shapes the stock tone curve *and* moves the look's Whites/Blacks. Whether that stacks too
  strongly is a camera question (`analysis/guess`). If it does, drop the Whites/Blacks mapping.
- Props are read with the lock-free getter like the Hue (same pattern as the camera-tested minimal CC).
- All three dials at 0 (or any value that maps to no trim) → no copy: `cc_trim` returns the `LOOKS.BIN`
  record itself (#115, v0.4.1). Consumers that need "is this a Color Creator look" check picture mode 9:
  `feature_gamma` ignores the ART split sliders (sids 887/462/888/464) for CC looks; `feature_sharp_off` keeps
  stock Sharpness.
- Concurrency: the live-view and capture tasks both rebuild the copy from the same props. Each byte
  is written once with its final value, so a reader never sees a half-trimmed byte. While the
  user is turning a dial during a capture, the copy can briefly mix two settings (one frame).
- Missing/invalid `LOOKS.BIN`, or Hue ≥ n → `resolve_look` returns 0 → 100% stock CC (Rule 8).
- Builds without `feature_sec6_ext` (`--film-entry color-wheel`/`both`) keep the untrimmed record.

## Phase 3a: CC screen names

`osd_str_hook` (`feature_art_ux`, ART + CC builds only) maps the two "Color Creator" strings to
the look the Hue selects:

| String id | Stock text | With a look at Hue < n |
|---|---|---|
| `0x04f6` | `Color Creator` | `"C:<look>"` (`C:` + look name; 48 B `P_RING_BUF`) |
| `0x0913` | `@A042@Color Creator` | `"@A042@Color: <look>"` (`@A042@Color: ` + look name; 64 B `E140_CC_MENU_BUF` in Sec 6 ext) |

Hue ≥ n or no `LOOKS.BIN` → stock text. **Decided 2026-12-14: showing the name in the Super Control Panel is
sufficient**. `camera-tested` 2026-12-14 on `v0.4.1-test-cc2`: shown (after a reflash; the first session showed
stock UI everywhere, not a build fault, phase4 §19.4).

Phase 3 also asked to "limit the dial to n looks, or show unused slots as stock": unused Hue
positions (≥ n) already fall back to stock CC. **Decided 2026-12-14: no dial limit** (skipped).

## Phase 3b spike: redrawn hue ring / swatches — **dropped (decided 2026-12-14)**

With Color Creator scoped to the colour mode, the stock ring stays. Notes kept for reference:

- om-emu stalls on entering the CC wheel (`SS_MENU_LV/ID_ST_ANIMATION`, no `SCP_CELL` for E140), so
  every widget experiment costs a camera flash round.
- The ring is a stock widget tree (controller `0x6116a324`, view `0x6116a84c`, children
  `0x0269`/`0x026a`). Its draw path, palette and per-step colour table are not traced. Recolouring
  it per slot needs that RE first.
- Phase 3a already identifies the look by name, which meets the acceptance criterion. Swatches move
  to a follow-up issue, starting with tracing the ring's draw calls from the view's vtable on
  camera-dump data.

## Verification

- `port/scripts/emu_harness/verify_cc_quick_menu_emu.mjs` (in the regression): 20 trim cases match a
  JS model of `cc_trim` byte for byte, Hue ≥ n → stock, CC names, CC gamma ignores the ART split
  sliders (negative control: the check fails with the CC test disabled), S1/S2 smoke.
- `verify_grain_emu`, `verify_halation_emu`, `verify_halation_cpu_emu`: key 11 → stock (new
  negative checks); the positive paths now use key 2.
- Camera (0.4.0): see `port/docs/test_logs/` camera plan. Several CC colour + mono shots with every
  ART slider set non-Look, JPEG + ORF saved, no black screen; Vividness/Highlight/Shadow visibly
  change the JPEG; RAW untouched; CC label shows the look name.
