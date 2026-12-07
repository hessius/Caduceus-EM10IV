# Handoff — E140 grain/halation (updated 2026-12-07)

## Current state on branch `feat/grain-texture-combiner1`

Project: Caduceus port for Olympus OM-D E-M10 Mark IV (`E140`, fw 1.1, TruePic VIII).
Full suite (`node port/scripts/test_em10iv_emu.mjs`): **16 targets**, 0 inter-section gap bytes, 0 `clr aN`, OE re-parse PASS, deterministic `SHA256SUMS` hash `91ec0f80cd55db61dd8e0dd9754d81933d7951c1f244b422e1deffc70ecc17c9`.

Hard rules: never modify `refs/` or `PROJECT_PLAN.md`; never flash hardware or instruct flashing; every address must be E140-verified; code/data only in proven loaded section tails; label everything `camera-tested`, `emulator-only`, or `analysis/guess`.

## Resolved since initial handoff

1. **Root cause of prior ART5/6 & ART2 host results (`analysis/guess` + `camera-tested`):**
   `art_key_hook` (`0x6035712a`) rewrites active ART slots to Natural `{0, 0, 2}`, so Grainy Film (`0x01010068`/`0x01020068`) and Soft Focus (`0x01010065`) hosts never built grain/bloom work lists.
2. **Dead/misidentified grain routes disproved (`analysis/guess`):**
   - `feature_grain_gain` (`0x604ed5fe`/`0x604ed604`): **0 code xrefs** in E140 `0x100` (leftover E-P7 combiner 31/32 tables).
   - `feature_grain_select` (`0x603c2290`): belongs to `0x0102007b` **Bleach Bypass II** (not Grainy Film), and writes into `.text` globals.
3. **Working `feature_grain` route (`camera-tested`, #98):**
   - Ported from OM-3's `0x8001` texture + Combiner 1 (`0x603ad9a2`) route into proven Section 5 tail `0x60b8ee50..0x60b8efda` (`394` B).
   - **v1 (`98028379…`, `B_Y = 512/768/1024`) `camera-tested` PASS:** colour preserved, monotonic scaling, `>= 6` consecutive shots + stock Grainy Film control clean; gains felt heavy (`512` ≈ mid-high, `768` ≈ high, `1024` ≈ xx-high).
   - **v2 (`529790ac…`, `B_Y = 160/352/640`) `camera-tested` PASS:** `gr_gains` LUT recalibrated in `grain.s`; verified in `om-emu` (`verify_grain_emu.mjs` + 16-target regression + boot/S1/S2) and confirmed on real E140 (`2026-12-07`, user reported Low/Med/High levels good).
   - **Default status:** `feature_grain` is now **ON by default** in `caduceus_art`, `caduceus_cc`, `caduceus_both`, and `caduceus_install.py` (isolated target `caduceus_both_grain`).

## Camera-tested verification pack (`camera_test/`)

- Package dir: `camera_test/SD card files (grain-tex)/` (default `base-curve + lcd-tint + grain` stack v2, **`camera-tested` PASS**)
- `DCOLYMP/E1409999.BIN`: `529790aca522cc77988c2abe5031bdac35b7ed522e511a7353bffde8ac94f8e2`
- `EM10MOD/LOOKS.BIN` (`LOOKS_grain_tex.bin`, 384 B, unchanged): `b2e7e3364f25f332940beb003a881dccae694ae601f3b5577df29bc9a9bf8ae8`
- Results documented in `camera_test/GRAIN_TEX_TEST.md`.

## Next: Halation (`#99`, `analysis/guess`)

Halation remains separate and requires E140's `0x80` Soft Focus flag + work-list + Combiner 11/12 route:
- Job ctor sets `job+16 |= 0x80` around `0x60361880` (`0x6051f99c`).
- ART work-list builder checks `btst 128, (job+16)` at `0x60365d1d`.
- Corrected combiner table (`0x605221ac`, `{id, handler}`): **11 = `0x603adcb8`**, **12 = `0x603add06`** (weight fn `0x603ad6db`).

## Files to read

- `port/docs/grain_texture_experiment.md` — `#98` E140 `0x8001` + Combiner 1 design & verification.
- `port/docs/grain_bloom_port_status.md` — corrected `0x605221ac` combiner map & `#99` halation leads.
- `port/patches/feature_grain/grain.s` & `patch.py` — Section 5 tail implementation (`394` B).
- `port/scripts/emu_harness/verify_grain_emu.mjs` — direct MN10300 verifier.
