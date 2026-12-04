# Release QA — `v0.1.0`

> **Status:** `emulator-only` QA complete; **independent review and final hardware gate pending**.
> Branch: `feat/art-filter-ux` (PR #19) · candidate commit: `375fa84`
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
| Exact release `0x100` artifact boots in om-emu (ART + CC, 0 errors) | PASS | `verify_release_artifact.mjs` |

**Full suite command:** `node port/scripts/test_em10iv_emu.mjs` → `ALL PHASE 3 TESTS PASSED (emulator-only)`.

## 2. Release artifact

| File | Size | SHA-256 |
|---|---:|---|
| `dist/v0.1.0/DCOLYMP/E1409999.BIN` | 26,214,400 | `4342ea577cc57bfba641d390b65f2760f0a93c6a8e0179e122906aa10a75a90a` |
| `dist/v0.1.0/restore/E1409999.BIN` | 26,214,400 | `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579` |
| `dist/v0.1.0/EM10MOD/LOOKS.BIN` | 384 | `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e` |

- 17 edit spans, **0x100-only**; `0x102` (ART thumbnails) is not touched.
- `port/releases/v0.1.0/edits.json` is committed and reproducible.
- Source base: `OLY_E_140_1100_0000_0000.BIN` v1.1 (`73b42ea5…d212cd`).
- **Exact artifact boot:** `node port/scripts/emu_harness/verify_release_artifact.mjs` assembles the release
  `0x100` component with the stock remainder, boots the real patched main block (81 runs / 4,399 B changed,
  main SHA-256 after `52bbec56…`), drives MENU → ART1 → S1/S2 and reports zero errors (`emulator-only`).
  The CC build (`B_CC_12LOOKS`, 58 runs / 2,872 B, main `88d18459…`) boots into Color Creator and applies
  Hue 0/3/4/9/11 with zero errors.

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

Reviewer 1 (ABI / hook / release-path correctness) completed at `0567339`. Findings and resolutions:

| Sev | Finding | Resolution |
|---|---|---|
| HIGH | Docs told users to flash the un-gated candidate (AGENTS Rule 4) | prominent **release candidate — not hardware-gated** banners added to README, INSTALL, RELEASE_NOTES, `dist/README.txt`; flash instructions tied to #27 |
| HIGH | 31-slot ART claim lacked a matching hardware-log row | added the camera-tested `34ea206e…` build row + #20 evidence to `phase4_hardware.md`; current artifact explicitly pending #27 |
| MEDIUM | `LB_MAX` bound removed; unbounded `LOOKS.BIN` allocation | size is rejected before `malloc` (`LB_MAX=2624`); `looks_check` rejects `n > 32` |
| MEDIUM | `--release` could overwrite a reviewed spec / path-traverse | tag regex (`vX.Y.Z[-suffix]`), refuse differing overwrite without `--force-release` |
| MEDIUM | Docs said out-of-range Hue is “clamped”; it falls back to stock | README/LOOKS wording corrected; >4 looks labelled `emulator-only` |
| LOW | Version validator accepted non-digits | `re.fullmatch(r"\d\.\d", version)` |
| LOW | Multi-look gaps (no 30-look out-of-range, no 31/32 case) | 30-look now covers 0/3/4/9/12/15/29; 32-look covers ext alignment + clamp behaviour |
| LOW | Control Panel target accepted mono / advertised curve | `supports()` rejects mono; note says base curve is ignored |
| LOW | Restore called “official v1.1 byte-for-byte” but is `0x100` only | wording corrected to the official `0x100` component |
| LOW | Hygiene: untracked experiments | `tmp/` ignored; experimental atlas patches remain untracked work for #20 |

**Extra bug found while adding the 31/32-look case:** a 32-look v4 pack was accepted but `P_LOOKS_META` clamped
`n` to 31, so `fs_apply` computed the v4 extension at `64 + 64*31` instead of `64 + 64*32` — every look's
matrix was read from the wrong record (wrong CCM). Fixed by storing the file's `n` (bounded 1..32 by
`looks_check`); ART tops out at slot 30 and Color Creator at Hue 29, so no caller can reach a bad slot. The
new 32-look test asserts exact CCM for looks 0/12/29.

- [x] Reviewer 1 — re-checked at `985b23c`: all HIGH/MEDIUM resolved; verdict: may proceed to the #27 gate.
- [x] Reviewer 2 (docs accuracy + safety labeling) — found v0.1.0/CC overstatement, Hue wording, ART8 slot example, stale roadmap/audit, advisory-only Gate B; all fixed (CC scoped to `--ux color_creator`, `--gate-b` now enforced, audit/logs committed).

## 6. Open items / deferrals

- **#20** ART numbered thumbnails: excluded from `v0.1.0`; stock thumbnails.
- **#22** Color Creator >4 looks: emulator-proven; hardware gate pending.
- **#16** full matrix calibration: deferred by user; #18 neutral-WB fix is included.
- **#25** Control Panel target: draft + tests ready; upstream PR pending.
- **#27** final hardware gate: awaiting explicit user approval.
- **#21** PR #19 merge: user-controlled `main`; required before tagging.

## 7. Hardware gate (issue #27)

**`camera-tested` PASS — user-reported 2026-12-04** (Europe/Stockholm). No crashes, freezes, or corruption.

| Gate | Build | SHA-256 |
|---|---|---|
| A — ART | `v0.1.0` ART build | `4342ea577cc57bfba641d390b65f2760f0a93c6a8e0179e122906aa10a75a90a` |
| B — CC >4 | Color Creator + 12-look pack | `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2` |
| C — edge/stress | Color Creator build (tester note) | `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2` |

## 8. Verdict

**RELEASABLE.** Both independent reviews closed, release tree deterministic/0x100-only/reproducible, exact
ART and CC artifacts emulator-verified, and the hardware gate passed on the tested hashes. #28 publishes the
source-only release. Post-release work: combined ART+CC build (#32), numbered thumbnails (#20), full
calibration (#16), upstream Control Panel PR (#25).
