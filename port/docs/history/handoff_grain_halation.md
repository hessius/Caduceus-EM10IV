# Handoff: E140 Grain (`#98`) & Halation/Bloom (`#99`)

## Current State (`feat/halation-bloom`, working tree dirty — uncommitted)

1. **`feature_grain` (default ON — `camera-tested` v2 `529790ac…`):**
   - Calibrated Y-only `0x8001` grain (`160 / 352 / 640`, Combiner 1 chromatic preservation, composed with `0x80` Soft Focus flag). Hardware-verified (`2026-12-07`).

2. **`feature_halation` (opt-in `--features halation` — `camera-tested` `125f900b…`):**
   - Optical Bloom (`effect_id=1`), Clarity (`effect_id=3`), and Combiner-11 tint weights (`effect_id=1..2`). Hardware-verified; standalone build unchanged under `ENABLE_HALATION_CPU=0` (`verify_halation_emu.mjs` PASS `emulator-only`).

3. **`feature_halation_cpu` v1 & v2 (opt-in `--features halation-cpu` — `camera-tested` `284dce91…` & `38f1694b…`, `LOOKS.BIN` `a58631fe…`):**
   - v1 (`284dce91…`, `2026-12-07`): Red & cool halo polarity **PASS**, zero stalls/reboots, active saves ~6 s, `Halo Red H` attenuated by SF pre-blur.
   - v2 (`38f1694b…`, `2026-12-07`): Neutral `1024` SF weight on `effect_id=2` fixed `Halo Red H > Halo Red M` (**PASS**); active save time ~5 s; `Halo Off` / `Halo Cool M` / `Halo + Grain` **PASS**.

4. **`feature_halation_cpu` v3 (speed pass — `camera-tested`, `b1522ea6…`, `2026-12-07`):**
   - Full E-P7 `h6` speed port in `port/patches/feature_halation_cpu/halation_cpu.s` (`1,961` B across 10 proven tails in Sections `1, 2, 3, 4, 5, 6, 7, 9`; `feature_ir_swap` conflict; `0` gap bytes, `0` `clr aN`, `0` `0xf9`/`0xfb`): Pass A 8-sample OR + `T_THR+3` (`227`), `h6_band` `[c0..c1]` column bounds + `h6_z[33]` zero-pair clipping, row-level `h6_map`, shared `g*dY` + 1-compare chroma clamp (`cmp 256` / `asr 31` / `not`) in `h6_p1`, and `budget = 2800` Pass C lock batching.
   - Hardware test (`2026-12-07`, `b1522ea6…`, `LOOKS.BIN` `a58631fe…`): both save-time speed improvement and visual parity/regressions (`Halo Off`, `Halo Red H > Halo Red M`, `Halo Cool M`, `Halo + Grain`) **PASS** with zero stalls/reboots.
   - Local camera bundle at `camera_test/SD card files (halation-cpu)/`:
     - `DCOLYMP/E1409999.BIN`: `b1522ea668d70a08684d516f21bbba079f5e086aec40c326457f8876eb7fc3ae`
     - `restore/E1409999.BIN`: `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`
     - `EM10MOD/LOOKS.BIN`: `a58631fe7edece1d30f6ea71a0b20e1bd7202dcf37be0f7438ee226dd7e68eec`

## Emulator Verification (`emulator-only`)

- `python3 port/scripts/module_layout.py --check`: **16 descriptors OK** (`feature_halation_cpu` `[1, 2, 3, 4, 5, 6, 7, 9]`, `1961` B)
- `python3 port/scripts/build_em10iv.py --package-all`: **18/18 packages PASS**, deterministic `SHA256SUMS` (`83ee4b871e62b711dd8c29b7fedeaa4722fdcbd1428842773a281dd32c785c1f`)
- `node port/scripts/emu_harness/verify_halation_emu.mjs`: **PASS**
- `node port/scripts/emu_harness/verify_halation_cpu_emu.mjs`: **PASS** (`Red Med` `2,651,142` steps / `58` flushes vs v2 `3,385,196` / `77`; `W=336 H=200` `558,911` steps / `19` flushes; `2048x256` `2,205,148` steps / `36` flushes vs v2 `3,078,951` / `48`; coverage cap skip `100,590` steps / `32` flushes; empty dark grid skip `303,021` steps / `32` flushes; Combiner 11/12 neutral `1024` on `effect_id=2` + `748` Bloom4 + `1340` Clarity4; live S1/S2 smoke)
- `node port/scripts/test_em10iv_emu.mjs`: **ALL 18 TARGETS PASS**
- `python3 port/scripts/check_repo_guard.py`: **PASS** (`98` tracked files)

## Next Gate / Remaining Work

- PR opened on `feat/halation-bloom` -> stacked on `feat/grain-texture-combiner1` (#107). Next: evaluate two previously deferred film-sim items for feasibility.
