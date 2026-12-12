# Per-look grain selector experiment

**Status:** **Superseded / do not ship (`analysis/guess`).** Not in default/release targets.

> **2026-12-07 update:** E140 v1.1 disassembly at `0x603c21d8` shows `0x603c227d` / `0x603c2290` (`2561->34`, `2562->35`) is **Bleach Bypass II** (`0x0102007b`), NOT Grainy Film (`0x01010068`/`0x01020068` -> Combiner 1). Moreover `select.s` stores registers into `.text` globals (`gs_a2`/`gs_d2`/`gs_d3`), which is unsafe on real hardware. Superseded by `feature_grain` (`grain_texture_experiment.md`).

## What it does

Hooks the E140 combiner selector's Grainy Film I path at `0x603c2290`:

- Stock: `mov 34,d0; ret [a2],8`.
- New: resolve the active look; `effect_id == 2` -> combiner **35**, otherwise **34**.

The selector mapping is `2561 -> 34`, `2562 -> 35`; 34/35 is the likely Fine/Film grain pair
(E-M5 II uses 35 Fine / 36 Film on its architecture).

## Build

- Target `caduceus_both_grain_select`
- Installer opt-in `--features grain-select`
- Code in sec-3 free tail `0x605b1e90`

## Verification

- `om-emu` boot/S1/S2 PASS.
- The selector path is not reached on a stock S1 (no Grainy Film), so this is `emulator-only` until a
  Grainy look is selected on camera or the selector is exercised synthetically.

## Risk

The 34/35 = Fine/Film mapping is inferred from E-M5 II; if wrong, the hook changes an unrelated
combiner. Keep opt-in until camera-tested.

## Camera result — 2026-12-07

Not included in the tested halved-gain host build. The host test established colour on ART5/6 but only subtle/absent grain, so the selector's 34/35 Fine/Film choice is still unproven. The stock-gain host comparison comes first.
