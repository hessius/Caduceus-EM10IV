# Tier 1 — IR R↔B swap (E140)

**Status:** `analysis/guess`; no code or firmware change.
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
