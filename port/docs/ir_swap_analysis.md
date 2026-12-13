# Tier 1 — IR R↔B swap (E140)

**Status:** implemented as `feature_ir_swap` (release flag `--ir-swap`), `camera-tested` 2026-12-13 on a normal body (R/B swapped, ORF unaffected; v0.4.1-test-all, phase4 §15); real IR use needs an IR-converted body. See "Implementation" at the end.
**Issue:** #39 (Tier 1 batch).

## Goal

On an IR-converted body the sensor's R and B channels arrive swapped. The JPEG pipeline needs a
channel swap while RAW stays untouched. This is image-only and should be opt-in; it must not change the
look format or Control Panel semantics.

## What is already mapped

- `dev_stage1_ccm @ 0x603ba57e` builds/blends the stock 18-byte (9 × s16) 3×3 matrix and writes it to
  `output+0..17` (`analysis/guess`, from `port/docs/address_map.md`).
- `ccm_pack @ 0x603ba4d3` packs the look's `N = L * M` matrix.
- The static bytes at `0x603ba274` / `0x603ba4d3` are **code**, not a plain stock matrix table, so a
  data-only column swap is not available.

## Options

| Option | Shape | Assessment |
|---|---|---|
| A. Data-only stock CCM table edit | swap columns of a static matrix | **Rejected**: the matrix is built at runtime; no static table found. |
| B. Hook the `dev_stage1_ccm` call/return | wrapper calls stock, then swaps the 18 B output matrix columns | **Preferred**: applies to stock and look modes; no look-format change. |
| C. Compose the swap into the v4 look matrix | `N = L * M * S` inside `fs_apply` | More invasive; per-look only; would not cover stock/no-look modes. |

## Preferred hook

1. Locate the direct/indirect call to `dev_stage1_ccm` from `dev_stage_list` (`0x603be3c2`).
2. Replace a 5-byte call with `jmp ir_e` to a Section 2/3 tail wrapper.
3. `ir_e` saves the output pointer, calls the stock function with the same frame, then swaps
   `(a0 + r*6 + 0)` with `(a0 + r*6 + 4)` for `r = 0..2` (9 × s16 matrix rows).
4. Restore registers and return to the stock continuation.
5. Gate the module behind an opt-in target/flag; no default/release change.

## Verification plan

- Direct wrapper call with a synthetic 18-byte matrix: assert columns 0/2 swapped per row, columns 1
  untouched.
- `om-emu` boot/menu/S1/S2 with the module and a stock look.
- Pixel-level `fs_apply`/JPEG check before any camera test.

## Open questions

- The `dev_stage1_ccm` call site is indirect or table-driven; the exact call instruction is not yet
  located.
- Whether the swap belongs before or after the stock CCM's saturation/WB adjustments needs a pixel test.

## Implementation (2026-12-13, `emulator-only`)

- Hook `0x603be3fb` `call 0x603ba57e,[d2,d3,a2,a3],84` (stock `cd83c1f054`) → 5-B jmp through a section gate
  (site in Sec 2, code in the Sec 6 extension at `0x6122ad80`, 46 B). The gate sits in the Sec 2 tail
  (`0x6055b7e0` in `caduceus_art_ux_tier1`) or the Sec 7 tail where Sec 2 is full.
- `ir_e` repeats the stock call from the same sp (stack args `(4..20,sp)` unchanged), then recomputes the output
  pointer as `(12,d3)+80` (the caller builds a0 that way at `0x603be3ce..f7`; d3 is callee-saved) and swaps columns
  0/2 of the 9 × s16 matrix. No static save area, so it is re-entrant. d0/d1/a0/a1 are dead at the resume `0x603be400`.
- The first version (#75) lived at `0x6055b750` in the Sec 2 tail. That slot now holds `feature_halation_cpu` `.hlc_pc`,
  which is why the two modules were marked as conflicting. The conflict is gone.
- `verify_ir_swap_emu.mjs`: direct swap check, then a real-boot mid-function call entering at the site with the
  stock CCM stage stubbed to `ret` for the call: gate open → swapped and the resume is reached; gate closed (COPIED bit 8
  clear) → stock path, matrix untouched; d2/d3/a2/a3/sp equal on both paths.

**Camera test (IR body only):** a JPEG of a neutral grey card under daylight stays neutral; foliage renders
blue-ish/white instead of red ("false colour" IR look); RAW is unchanged. On a normal body the swap visibly
swaps red and blue, so a quick sanity shot on any body also shows the hook runs. Whether live view is swapped too is
unknown (`analysis/guess`: the stage may be capture-only).
