# Color Creator as a film-sim quick menu (#117)

Status: implemented on `feat/cc-quick-menu`, **emulator-only**. Shipped in the ART + CC film entry
(`--film-entry full-ux`, target `caduceus_both_full_ux`). Needs the camera for the capture crash fix
(om-emu does not model the ORF write) and for the CC screen.

## Phase 1: capture safety (#115)

### Mechanism (`analysis/guess`)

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
- No shared mode flag: a record pointer equal to `cc_rec` *is* the "Color Creator look" signal.
  `feature_gamma` uses it to ignore the ART split sliders (sids 887/462/888/464) for CC looks.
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
| `0x04f6` | `Color Creator` | look name |
| `0x0913` | `@A042@Color Creator` | `@A042@` + look name (icon kept) |

Hue ≥ n or no `LOOKS.BIN` → stock text. Which screens use which id is not traced (om-emu cannot
open the CC wheel). The expectation is the Picture Mode menu entry, the SCP tile header and
possibly the CC screen title (`analysis/guess`).

Phase 3 also asked to "limit the dial to n looks, or show unused slots as stock": unused Hue
positions (≥ n) already fall back to stock CC.

## Phase 3b spike: redrawn hue ring / swatches — **NO-GO for 0.4.0**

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
