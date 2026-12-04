# Execution Progress Log (`E140` Port)

> Note: `PROJECT_PLAN.md` is kept read-only per `AGENTS.md` Rule 0.2. Checklist progress is tracked here.

## Phase 0: Environment Bootstrap, Reference Audit & Emulator Baseline
- [x] **0.1 Workspace & Guardrails:** Directory layout created (`refs/`, `firmware/`, `port/`, `sdcard_staging/`), `.gitignore` configured, `AGENTS.md` authored enforcing all 10 rules (including Section Tails Only).
- [x] **0.2 Clone Reference Repos:** `caduceus-ep7` (+ `pr-44`), `caduceus-em1ii`, `caduceus-om3`, `caduceus-om5`, `om-emu`, and bonus `caduceus-epl9` cloned read-only under `refs/`.
- [x] **0.3 Toolchain & Runtime Setup:** Python `3.14.2` (`PIL`, `numpy`), Node `v26.0.0`, `om-emu` pure unit tests passing (`test-pure.mjs --no-facts`), and GNU Binutils `2.42` (`mn10300-elf-*`) built and verified at `$HOME/ep7fw-toolchains/mn10300/bin/`.
- [x] **0.4 Reference Synthesis:** `port/docs/baseline_notes.md` completed covering all 6 reference repos.
- [x] **0.5 Fetch & Verify Stock `E140` v1.1 Firmware:** Downloaded and verified `OLY_E_140_1100_0000_0000.BIN` (`111,017,984 B`, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd`), locked `chmod 0444` in `firmware/stock/` with `SHA256SUMS.txt`.
- [x] **0.6 Emulator Baseline Test:** Verified clean boot (TFT + EVF), `MENU → Setup → Firmware`, Picture Modes (`Color Creator` & `Art Filters`), `S1`, `S2` capture, and Playback in `om-emu`; logged in `port/docs/test_logs/phase0_baseline.md`.

## Phase 1: Static Binary Analysis, Space Audit & Address Mapping (`E140` v1.1)
- [x] **1.1 Section Layout & Proven Free Section Tails:** Audited via `oe_decode.py`, `om-emu` `sectionLoader`, `mn10300-elf-objdump`, and `port/scripts/e140_sections.py`; `7,796 B` total proven tail space documented in `port/docs/space_audit.md` with all inter-section gaps marked **FORBIDDEN**.
- [x] **1.2 Signature & Instruction-Shape Matching:** `port/scripts/e140_sigmatch.py` executed (`E142` → `E140`), producing unique high-confidence leads for allocators, SD I/O, `appevent_get`, `rec_limit`, `fw_viewer`, and the full dormant `COLOR` engine.
- [x] **1.3 Empirical RAM Workspace Audit (`e140_gapprobe.mjs`):** Confirmed `0` runtime writes across all 8 proven section tails and all 9 gaps in `om-emu`; Class 0/1/2/3 heap pools disassembled; confirmed `0` writes in `OlyHfwEventManager + 174` (`0x622ca682`) and `.bss` `0x61fa7678..0x61fa76c0`.
- [x] **1.4 Map Core Infrastructure:** Disassembly verified `malloc`/`free`/`malloc_unc_128`, SD I/O (`fopen`/`fclose`/`fwrite`/`fread`/`ftell`/`fseek`), `MOUNT_SET`/`MEDIA_STATUS` (`0x61fa9020`), `appevent_get` S1 hook (`0x602d70a1`), `OlyHfwEventManager` (`0x622ca5d4`, `HLS_TID` `0x622ca680`), `rec_limit` (`0x603274b0`), `fw_viewer_draw` (`0x60d79475`) & `Body` descriptor (`0x61142680`).
- [x] **1.5 Map Image Pipeline & Color Engine:** Disassembly verified `dev_stage_list` (`0x603be3c2`), 3×3 CCM (`0x603ba57e`), dormant `COLOR` 12-sector HSL (`color_selector @ 0x603bd2ab` → `color_builder @ 0x603bd0c1`), `tone_lut_build` (`0x603bda3e`), `tone_ctrl_spline` (`0x6035ddef`), `chroma_stage` (`0x603be286`), `gamma_stage` (`0x603bb28a`), and `Color Creator` controller (`0x6116a324`) & view (`0x6116a84c`). Verified `sid 111=21` + `SET:617`/`618` + `S2` in `om-emu` (`emulator-only`).
- [x] **1.6 Deliverable (`port/docs/address_map.md`):** Written with full mapping table, hook ABIs, stack frames, MDR rules, and status labels.

## Phase 2: Architecture Decision for Film Look UX on `E140`
- [x] **2.1 Multi-Target Config (`port/config/e140.json`):** Verified `E140` v1.1 stock constants, proven section tails, services, RAM slots, and hook definitions validated.
- [x] **2.2–2.3 Architecture Deliverable (`port/docs/architecture.md`):** Compared UX Options A/B/C (recommending **Option A: Color Creator Integration + Dormant `COLOR` Engine Pipeline**), documented `EM10MOD/LOOKS.BIN` Control Panel compatibility, section-tail budget, opt-in `DEBUG.TXT -> CADLOG.TXT` logger, builder rules, and hardware safety caveats.
- [x] **[HUMAN GATE A]:** **Approved Option A** (Color Creator Integration + Dormant `COLOR` Engine Pipeline).

## Phase 3: Emulator-Driven Implementation & Automated Verification (`om-emu`)
- [x] **3.1 Emulator Harness, Builder & Packager Setup:** `port/scripts/build_em10iv.py`, `port/scripts/emu_harness/make_looks_bin.py`, `port/scripts/emu_harness/e140_emu.mjs`.
- [x] **3.2 Stage 1 (`safety_step3_text`):** Version string (`Caduceus : C0.1`) / `Setup → Firmware` edit verified in `om-emu` (`emulator-only`).
- [x] **3.3 Stage 2 (`safety_step4_data`):** Reversible `rec_limit` data edit verified in `om-emu` (`emulator-only`).
- [x] **3.4 Stage 3 (`safety_step5_noop`):** Proven Section-3 tail no-op trampoline (`0x605b1900`, hit 3× across S1/S2) verified in `om-emu` (`emulator-only`).
- [x] **3.5 Stage 4 (`feature_sd_loader`):** `C:\EM10MOD\LOOKS.BIN` loader + Pool-1 heap state block `P` (`0x622ca682` `u16` handle, `'E14P'`) + one-shot `DEBUG.TXT -> CADLOG.TXT` logger + 8 SD edge cases + retry exhaustion (`0xff`) + `DEBUG.TXT` absent 0-write verified in `om-emu` (`emulator-only`).
- [x] **3.6 Stage 5 (`feature_film_sims`):** Implemented & verified (`port/patches/feature_film_sims/{film_sims.s,patch.py}`, Section-1 tail `0x60210090`, `fs_apply=0x6021028c`). Uses `cc_sel` (`0x603bd31a`) + `cc_hl` (`0x603bd337`) + `fs_hook` (`0x603be46b`), lock-free `prop_getter` (`0x9481==9`, `0xe8f1`), canonical Control Panel `LOOKS.BIN` v3/v4 layout, and `verify_film_sims_emu.mjs` direct MN10300 execution across all 7 scenarios in `om-emu` (`emulator-only`).
- [x] **3.7 Automated Regression Suite (`port/scripts/test_em10iv_emu.mjs`):** Rebuilt with strict assertions across all stages + direct MN10300 `verify_film_sims_emu.mjs`, logged in `port/docs/test_logs/phase3_regression.md` (deterministic build, binary audit across all targets, Stage 1-5 suites all PASS, `emulator-only`).
- [x] **3.8 Reproducible `.pkg.bin` Packager & Binary Audit:** `build_em10iv.py --package-all` generating `firmware/builds/SHA256SUMS.txt` & `port/docs/test_logs/binary_audit.md` (`0` gap bytes, `0` `clr aN`) — hash-determinism confirmed in regression suite.
- [x] **[HUMAN GATE B]:** Approved after Phase 3 audit and PR #8 verification; hardware safety ladder executed end-to-end.

## Phase 4: Staged Real-Camera Verification (`camera-tested` PASS)
> Logged in `port/docs/test_logs/phase4_hardware.md` and tracked via GitHub Issues #9–#12 (all closed).

- [x] **4.1 Step 1 — Official Stock v1.1 (`#10`):** Upgraded body `1.0 -> 1.1` via full stock `OLY_E_140_1100_0000_0000.BIN` (`OK + Power`); verified `Body: 1.1` (`Lens: 1.0`).
- [x] **4.2 Step 2 — Stock Restore Round-Trip (`#10`):** Verified single-component `0x100` stock slice (`E140_stock_restore.pkg.bin`) via `OK + Power` (`solid -> blinking`, normal boot `Body: 1.1`).
- [x] **4.3 Step 3 — Harmless Version String + Restore (`#11`):** `step3_text` displayed `Caduceus: C0.1` (`C0.1` clipped in 3-char `X.Y` box -> fixed to `0.1` in #15); restored cleanly to `BODY: 1.1`.
- [x] **4.4 Step 4 — Harmless Data Edit (`#11`):** `step4_data` verified clean boot, menus, 2-hour (`7200s`) movie recording limit, and photo/video playback.
- [x] **4.5 Step 5 — Verified Section-Tail Code Cave + No-Op Hook (`#11`):** `step5_noop` verified S1 half-press Section-3 tail trampoline (`0x605b1900`), P/A/S/M, burst, video, playback, and sleep/wake cycles.
- [x] **4.6 Step 6 — MVP Film Simulations (`#12`):** `mvp_film_sims` verified stock fallback without `EM10MOD/`, `CADLOG.TXT` (`E140 C=000001FF M=0000F000 S=00000101 P=A1F96C80 N=00040004 A=00000000`), and real `RAW + JPEG` film-look application with untouched `.ORF` RAWs.

## Post-Phase-4 / First Public Release Roadmap
> Current-state plan: `port/docs/release_roadmap.md`. GitHub milestone: **First Public Release** (#21-#28).
> `PROJECT_PLAN.md` remains the original Phase 0-6 plan and is read-only.

- [x] **#13:** Auto-load `EM10MOD/LOOKS.BIN` on boot + `P_APPLY_COUNT` refresh in `CADLOG.TXT` (merged #17).
- [x] **#15:** Fix Setup -> Firmware version string clipping (`"C0.1"` -> `"0.1"`, merged #17).
- [x] **#18:** Bypass stock Color Creator WB-wheel tint for active looks (`cc_wb` hook, merged).
- [x] **#21 (PR #19):** Merged to `main` (`e3f926f`) with #18 preserved; #14 closed.
- [x] **#22:** 12/30/32-look `LOOKS.BIN` packs + exact HSL/CCM/Tone indexing (32-look ext-offset bug fixed); 12-look build camera-tested (`9929af…`, Gate B).
- [x] **#23:** `build_em10iv.py --release` + committed `port/releases/v0.1.0/edits.json` + toolchain-free
      `--from-edits`; both paths byte-identical; `--gate-b` enforced.
- [x] **#24:** public `README.md`, `docs/INSTALL.md`, `docs/LOOKS.md`, `docs/TROUBLESHOOTING.md`,
      `docs/RELEASE_NOTES.md`; updated for the camera-tested release.
- [x] **#14 / PR #19:** merged to `main`; ART build camera-tested (`4342ea…`, Gate A).
- [ ] **#20:** ART live-view numbered thumbnails (`0x102`) — excluded from `v0.1.0`; post-release work.
- [x] **#22 (hardware):** 12-look Color Creator build camera-tested (`9929af…`, Gate B).
- [x] **#25 (implementation):** validated patch + full webapp suite (196 passed), merged via PR #29; upstream
      PR to `cakelesscoder/caduceus-ep7` still pending.
- [ ] **#25 (upstream):** open the upstream Control Panel PR.
- [x] **#26:** release QA gate (regression, binary audit, two independent reviews, licensing, exact ART+CC artifact emu boot).
- [x] **#27:** final hardware validation: Gate A/B/C PASS (`camera-tested`, 2026-12-04); Gate C on CC build.
- [ ] **#28:** tag + source-only GitHub release + upstream `BODIES.md`/`#21` update (in progress).
- [ ] **#32:** combined ART + Color Creator build (post-release; requires its own camera test).
- [ ] **#16:** full color/matrix calibration (explicitly deferred; neutral-WB fix landed in #18).
