# E-M10 IV (`E140`) — Release Roadmap

> **Historical (`v0.1.0`):** this document records the first-public-release workstream (#20–#28). The
> post-`v0.1.0` expansion plan is tracked in GitHub
> [#35](https://github.com/hessius/Caduceus-EM10IV/issues/35) and `ROADMAP.md`.

> **Purpose:** Current-state roadmap for the **first public release** of the Caduceus port.
> `PROJECT_PLAN.md` is the original Phase 0–6 execution plan and is **read-only** (`AGENTS.md` Rule 0.2); this file
> records what is actually left after the color-creator and ART integrations, and links every workstream to a GitHub
> issue in the **First Public Release** milestone.
>
> **Last updated:** 2026-12-04 · **Baseline:** `feat/art-filter-ux` (PR #19) + `main` (#17, #18)

---

## 1. Where the Project Actually Is

| Area | State | Evidence |
|---|---|---|
| Phases 0–3 (bootstrap, analysis, emulator pipeline) | Complete; full regression PASS | `port/docs/progress.md`, `port/docs/test_logs/phase3_regression.md` |
| Phase 4 safety ladder (stock, restore, text, data, no-op, MVP) | **`camera-tested` PASS** | `port/docs/test_logs/phase4_hardware.md`, #9–#12 |
| Color Creator film simulations | **`camera-tested` with 12 looks** (`9929af…`, Gate B); 1–32-look packs tested in om-emu (32-look ext-offset bug fixed) | #12, #22, #27 |
| Color Creator WB-tint fix (#16 root cause) | Merged on `main` via #18 (`cc_wb`) | `feat/cc-wb-neutral` |
| ART Filter 31-slot UX (#14) | Landed via PR #19; `v0.1.0` ART build camera-tested (`4342ea…`, Gate A) | #14, #21, #27 |
| ART live-view numbered thumbnails (#20) | Emulator/software-verified only; not camera-tested; cosmetic | #20, `feature_art_thumbnails` |
| Public install/release docs | Published (`README`, `docs/INSTALL|LOOKS|TROUBLESHOOTING|RELEASE_NOTES`) and updated for the hardware pass | #24 |
| Control Panel E140 support | Validated patch + full webapp suite (196 passed) merged to `main`; upstream PR still pending | #25, PR #29 |
| Release build (`DCOLYMP/E1409999.BIN`) | Released: `--release` / toolchain-free `--from-edits`, `--gate-b` enforced; `4342ea57…` camera-tested | #23, `port/releases/v0.1.0/edits.json` |

**Baseline verification (2026-12-04):** `node port/scripts/test_em10iv_emu.mjs` → **ALL PHASE 3 TESTS PASSED**
(`emulator-only`): deterministic build, 0 gap bytes, 0 `clr aN`, Stages 1–6 + release build PASS,
including 12/30/32-look Color Creator packs.

---

## 2. Definition of “First Releasable State”

A public release is ready when **all** of the following are true:

1. **One build path:** a user with stock `E140` v1.1 can run one documented command and get
   `DCOLYMP/E1409999.BIN`, `restore/E1409999.BIN`, `EM10MOD/LOOKS.BIN`, and `SHA256SUMS.txt` — no private artifacts.
2. **Both UX paths are `camera-tested`:** Color Creator with **more than 4** looks, and ART Filter with the full
   31-slot/named UX and clean stock fallbacks.
3. **No release-blocking defects:** #20 is either fixed and camera-tested, or excluded from the release build.
4. **Audited:** deterministic hashes, 0 inter-section gap bytes, 0 `clr aN`, bootloader/updater untouched,
   independent review, licensing/attribution clean.
5. **Documented:** install, flash, restore, SD layout, looks, troubleshooting, safety, known issues.
6. **Shared ecosystem:** Control Panel E140 profile/export target landed upstream (or a documented, time-boxed gap).
7. **Final artifact is `camera-tested`** on the physical body; release is **source-only** (no Olympus firmware
   redistributed), matching upstream Caduceus.

---

## 3. Workstreams

### R0 — Land the two integrations

| # | Workstream | Issue | Depends on |
|---|---|---|---|
| R0.1 | Rebase/land ART Filter UX (PR #19), preserve #18 `cc_wb`, re-verify | **#21** (closes **#14**) | — |
| R0.2 | ART thumbnail decision: fix + camera-test, or ship `--no-art-thumbnails` | **#20** | #21 (build) |
| R0.3 | Color Creator >4-look support, fixtures and hardware proof (up to 30) | **#22** | — |

### R1 — Release engineering

| # | Workstream | Issue | Depends on |
|---|---|---|---|
| R1.1 | `--release` build tree, version string, deterministic `SHA256SUMS` | **#23** | #21, #22 |
| R1.2 | Public README + `docs/INSTALL.md`, `LOOKS.md`, `TROUBLESHOOTING.md`, release notes | **#24** | #23 |
| R1.3 | Control Panel E140 camera profile + `EM10MOD/LOOKS.BIN` export target (upstream PR) | **#25** | #14, #22 |

### R2 — Verify and publish

| # | Workstream | Issue | Depends on |
|---|---|---|---|
| R2.1 | Release QA gate: regression, binary/section audit, independent review, licensing, hygiene | **#26** | #21–#25 |
| R2.2 | Final hardware validation of the exact release build (Gates A/B/C) | **#27** | #23, #20, #22 |
| R2.3 | Tag, source-only GitHub Release, upstream `BODIES.md` / `#21` update | **#28** | #26, #27 |

---

## 4. Suggested Execution Order

1. **#21** — unblock `main`; closes #14. (Highest priority: everything release-facing builds on it.)
2. **#22** — Color Creator multi-look coverage (parallel with #21 review).
3. **#20** — decide thumbnails; fix only if it can be camera-tested before release.
4. **#23** — release build + version string.
5. **#24** / **#25** — docs and Control Panel (parallel).
6. **#26** — freeze and audit the release tree.
7. **#27** — flash the audited build; log `camera-tested` results.
8. **#28** — publish.

Post-release: **#32** dual ART+CC build, **#20** thumbnails, **#16** calibration, **#25** upstream Control Panel PR.

---

## 5. Release Scope / Explicit Deferrals

**In scope:** Color Creator (multi-look), ART Filter 31-slot UX with names/initials, LOOKS.BIN v3/v4, boot
auto-load, stock fallback, opt-in `CADLOG.TXT`, stock restore, install/flash docs, E140 Control Panel target.

**Deferred (not release blockers):**
- Full color/matrix calibration beyond the #18 neutral-WB fix (**#16** — user explicitly asked to leave it for now).
- Glow, halation, grain, clarity, vignette, XPan/21:9 (`PROJECT_PLAN.md` Phase 6.2).
- `BUNDLES.BIN` slot persistence / in-camera editing (Phase 6.1).
- In-camera look naming beyond the existing Builder A/B labels.

---

## 6. Status Label Legend (`AGENTS.md` Rule 12)

| Label | Meaning |
|---|---|
| `camera-tested` | Observed on the physical E-M10 Mark IV body |
| `emulator-only` | Verified in `om-emu` only |
| `analysis/guess` | Static analysis / signature match / inference |

Every roadmap issue keeps this labeling; no `emulator-only` result may be described as camera-proven.

---

## 7. GitHub Tracking

- **Milestone:** *First Public Release* (milestone #1)
- **Issues:** #20, #21–#28 (plus #14 closed by #21; #16 intentionally untouched)
- **PRs:** #19 (ART UX, to be rebased/landed by #21), #18 (already merged)
