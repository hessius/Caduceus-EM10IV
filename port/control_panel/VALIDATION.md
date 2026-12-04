# Control Panel E140 target — validation record

**Upstream base:** `cakelesscoder/caduceus-ep7` @ `1bda928` (v0.36.1, 2026-11-29)
**Patch:** [`0001-add-em10iv-target.patch`](0001-add-em10iv-target.patch) (7,288 B)
**Date:** 2026-12-04

## What was tested

A clean copy of `webapp/` was taken from the read-only upstream reference, the patch was applied, and the
normal webapp toolchain was used (Node 26.0.0, npm 12.0.1, vitest 3.2.7):

| Check | Command | Result |
|---|---|---|
| Patch applies to upstream `webapp/` | `git apply --check 0001-add-em10iv-target.patch` | PASS |
| E-M10 IV target tests | `npx vitest run tests/em10iv-target.test.ts` | **3/3 PASS** |
| Registry/profile tests | `npx vitest run tests/targets.test.ts` | **7/7 PASS** |
| Full webapp suite (with repo-root fixtures) | `npm test` | **14/14 files, 196 passed, 4 skipped** |
| Type-check + production build | `npm run build` (`tsc --noEmit && vite build`) | **PASS** |

The E-M10 IV test asserts:

- `targetById('em10iv-caduceus')` is selectable/`ready`;
- `export()` produces exactly `EM10MOD/LOOKS.BIN` and is byte-identical to `encodeLooksBin(pack)`;
- the output round-trips through `decodeLooksBin` without losing supported fields;
- invalid looks are rejected (including monochrome, which the firmware does not apply).

## Full-suite note

The webapp suite is repository-root dependent (it reads `bundles/`, `releases/`, `tools/`, `sim/`, and
`docs/` from the parent checkout). Run from a webapp-only copy it shows unrelated `ENOENT` failures; with
those upstream fixtures present, the **entire** suite passes: 14/14 files, 196 passed, 4 skipped.

## Remaining

Open the upstream PR (or send the patch to `@cakelesscoder`) with:
`src/targets/em10iv.ts`, `tests/em10iv-target.test.ts`, the `cameras.ts` / `targets/index.ts` edits, and the
`tests/targets.test.ts` expectation update. Until it lands, the E-P7 export is byte-compatible: rename
`EP7MOD/LOOKS.BIN` to `EM10MOD/LOOKS.BIN`.
