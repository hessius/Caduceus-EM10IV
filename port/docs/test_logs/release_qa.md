# Release QA — `v0.1.0`

> **Status:** `emulator-only` QA complete; **independent review and final hardware gate pending**.
> Branch: `feat/art-filter-ux` (PR #19) · candidate commit: `37500dc` + QA fixes
> Date: 2026-12-04

## 1. Automated regression

| Check | Result | Evidence |
|---|---|---|
| Deterministic build (`--package-all` twice) | PASS | `phase3_regression.md` |
| Binary audit: 0 inter-section gap bytes, 0 `clr aN`, OE re-parse/checksums | PASS | `binary_audit.md` |
| Bootloader / updater / `0x101` / `0x106` / `0x10e` untouched | PASS | `binary_audit.md` |
| Safety stage 1 (version string), 2 (data edit), 3 (no-op tail) | PASS | `phase3_regression.md` |
| SD loader: 9 edge/autoload cases, DEBUG.TXT 0-write | PASS | `phase3_regression.md` |
| Film sims: 11 core + 12/30-look indexing, stock fallbacks | PASS | `phase3_regression.md` |
| ART Filter: 31 slots, labels/initials, fallbacks, `--ux` | PASS | `phase3_regression.md` |
| Release build: `--release` vs `--from-edits` byte-identical | PASS | `phase3_regression.md` §9 |

**Full suite command:** `node port/scripts/test_em10iv_emu.mjs` → `ALL PHASE 3 TESTS PASSED (emulator-only)`.

## 2. Release artifact

| File | Size | SHA-256 |
|---|---:|---|
| `dist/v0.1.0/DCOLYMP/E1409999.BIN` | 26,214,400 | `ee58201b57ade118260f0816c2be610d5c8933192d30160c20e183724db58d0e` |
| `dist/v0.1.0/restore/E1409999.BIN` | 26,214,400 | `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579` |
| `dist/v0.1.0/EM10MOD/LOOKS.BIN` | 384 | `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e` |

- 17 edit spans, **0x100-only**; `0x102` (ART thumbnails) is not touched.
- `port/releases/v0.1.0/edits.json` is committed and reproducible.
- Source base: `OLY_E_140_1100_0000_0000.BIN` v1.1 (`73b42ea5…d212cd`).

## 3. Negative-path checks

| Attack / mistake | Result |
|---|---|
| `--fw-version 10.0` (4 chars, would clip the 3-char box) | refused with `ValueError` |
| `--release … --with-art-thumbnails` | refused until #20 is camera-tested |
| `--from-edits` with an appended edit outside any tail/hook | refused: `SECTION-TAIL POLICY VIOLATION` |
| `--from-edits` self-widened allowlist | ignored; only `e140.json` hook ranges are accepted |

## 4. Repository hygiene

| Check | Result |
|---|---|
| No `*.BIN` / `firmware/stock` / `firmware/builds` / `refs/` / `sdcard_staging/` tracked | PASS (`git ls-files`) |
| `PROJECT_PLAN.md` unchanged vs `main` | PASS |
| Tracked repo size | ~584 KB (source only) |
| `NOTICE` credits upstream (E-P7, om-emu, E-M1 II, OM-3, OM-5) + no-firmware statement | PASS |
| README attribution near top (`AGENTS.md` Rule 9) | PASS |
| Public docs relative links resolve | PASS |
| `dist/`, `tmp/`, firmware/build dirs git-ignored | PASS |

## 5. Independent review

- [ ] Reviewer 1 (ABI / hook / release-path correctness) — pending
- [ ] Reviewer 2 (docs accuracy + hardware-safety policy) — pending

Findings must be triaged here before the hardware gate.

## 6. Open items / deferrals

- **#20** ART numbered thumbnails: excluded from `v0.1.0`; stock thumbnails.
- **#22** Color Creator >4 looks: emulator-proven; hardware gate pending.
- **#16** full matrix calibration: deferred by user; #18 neutral-WB fix is included.
- **#25** Control Panel target: draft + tests ready; upstream PR pending.
- **#27** final hardware gate: awaiting explicit user approval.
- **#21** PR #19 merge: user-controlled `main`; required before tagging.

## 7. Verdict

**Conditional PASS for the hardware gate.** No P0/P1 findings in the emulator/binary/QA checks; release tree
is deterministic, 0x100-only, and reproducible without the toolchain. Not releasable until: independent review
is signed off, #27 camera-tests this exact hash, and PR #19 is merged.
