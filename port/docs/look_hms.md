# Per-look Highlights, Midtones and Shadows (`--look-hms`)

**Status (2026-12-28):** implemented, `emulator-only`. On by default in release builds from v0.5.3 (Jesper's decision); `--no-look-hms` leaves it out. Needs a camera test.

## Before
`LOOKS.BIN` record bytes +35 Highlights, +36 Midtones, +37 Shadows (s8, -7..7) were stored but no code read them. Only
Blacks +33 and Whites +34 changed the tone LUT. The camera's own Highlight/Shadow setting is separate and always worked.

## How it works
- The stock tone control exists on E140 with all three inputs, midtones included, although the E140 menu has no Midtone item
  (disassembly on E140, `analysis/guess`; run in om-emu, `emulator-only`):
  - `0x6035db2e` `[],16`: a0 = s16 block {0, 0, H, M, S} -> a1 = 8 x s16 knots (writes exactly 16 B).
  - `0x6035ddef` `[d2,d3,a2,a3],16`: bends a 256 x u16 LUT (a0) in place by the knots (a1), d0 = 0. Monotone, 0..1023.
- `core.s` `stage_tone` calls `hms_tone` (`feature_caduceus/look_hms.s`, 175 B, Section 1 extension) where it used to clamp
  Blacks/Whites. It copies the LUT to `output+2612` if needed, bends it, and returns the clamped B/W. Order: camera
  Highlight/Shadow setting, look H/M/S, look Blacks/Whites.
- All three 0, or a look without tone data: LUT untouched, same result as without the option.
- Live view: works only when the stock code has just rebuilt the LUT, like Blacks/Whites, so it never compounds.
- Stack: from `fs_hook` 576 B to the start of the bend, against 560 B plus its caller for the stock `tone_lut_build` path (static count).
- Needs `--sec1-ext` (default in v0.5.2) and layout v2. Core is smaller with the option (1904 B), so the full Sec 6 window still fits.

## Verified (`emulator-only`)
- `node port/scripts/emu_harness/verify_look_hms_emu.mjs`: 108 LUT comparisons, all exact against upstream's independent E-P7
  Python model of the same control (`refs/caduceus-ep7/tools/ep7_tone_model.py`), plus Blacks/Whites.
- `check_release_audit.py` passes with every v0.5.2 option and this one selected.
- Option off: every module of the test17 recipe builds to the committed bytes, except the later `--art-types` fix.
- Full regression (42 tests) passed with the option merged into the final v0.5.2 code, while it was still off by default.
- Not run: any build with this option on a camera.

## What changes for existing packs
Looks that already carry H/M/S values will look different with the option on. Most looks in `make_starter_looks.py` do.
Values beyond +-7 are clamped.

## Camera check
1. A pack with one look at 0/0/0 and copies with only Highlights +7, only Midtones +7, only Shadows +7, and the same at -7.
2. Same scene, tripod, manual exposure: each copy must change its own range, in live view and in the JPEG alike.
3. A 0/0/0 look must match the previous firmware. Color Creator Highlight/Shadow dials must still work on top.
4. Live view must stay smooth when switching looks and turning the dials.

## Next steps
Camera-test in v0.5.3-test1, then relabel it here and in `docs/LOOKS.md`.
