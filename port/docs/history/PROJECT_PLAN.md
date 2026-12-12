# Agent Execution Plan: Porting Caduceus Film Simulations to Olympus OM-D E-M10 Mark IV (`E140`)

> **AUDIENCE:** Antigravity CLI (`agy`) — Autonomous Engineering Agent  
> **TARGET HARDWARE:** Olympus OM-D E-M10 Mark IV (model code `E140`, official firmware `v1.1`, TruePic VIII / Panasonic MN10300 AM33)  
> **PRIMARY GOAL:** Implement a safe, reversible, Control-Panel-compatible port of **Caduceus** film simulations (`LOOKS.BIN` loaded from SD card, applied via hardware 3×3 color matrix, tone curve, and HSL/color adjustments) verified end-to-end in `om-emu` before any real-camera flashing.

---

## 0. Autonomous Execution Protocol (Read First)

You (`agy`) are the primary implementer of this project. Execute the phases below **in strict sequential order**.

### Execution Rules
1. **Self-Bootstrapping:** Start immediately at **Phase 0**. Create the directory layout, author `AGENTS.md` (using Section 2), clone all reference repositories, ensure an MN10300 (AM33) toolchain is available, fetch/verify stock `E140` v1.1 firmware via `om-emu`, and produce all required artifacts.
2. **State Tracking:** Treat this file (`PROJECT_PLAN.md`) as a living checklist. Check off tasks (`- [x]`) as you complete them and log key findings, verified addresses, and decisions under `port/docs/`.
3. **Human-in-the-Loop Gates (`[HUMAN GATE]`):**
   * You may execute **Phases 0, 1, 2 (research & proposal), and 3** autonomously inside the workspace and emulator (`om-emu`).
   * **STOP and ask the user for explicit approval** at every `[HUMAN GATE]`:
     * **Gate A (End of Phase 2):** Present the recommended UI/profile home for film looks on `E140` (Color Creator vs. dormant COLOR engine vs. Art Filter / Picture Mode slots) and obtain user sign-off before writing feature hooks.
     * **Gate B (Before Phase 4 — Hardware Flashing):** Never ask the user to flash anything until all Phase 3 emulator regression tests pass cleanly and binary/section-tail audits are complete. Provide exact step-by-step instructions and `SHA256SUMS` for each step of the 5-step hardware safety ladder.
4. **Evidence Over Assumption:** Never guess an MN10300 address, loader copy range, calling convention, or register state. Every patched address and free-space allocation must be backed by section tables, disassembly, xrefs, and an emulator test run in `om-emu`.

---

## 1. Reference Ecosystem & What to Extract From Each

Clone these repositories as **read-only references** under `refs/` during Phase 0 and mine them specifically for the capabilities listed below:

| Reference | URL / Ref | Role in This Port |
| :--- | :--- | :--- |
| **Upstream Caduceus (PEN E-P7)** | `https://github.com/cakelesscoder/caduceus-ep7` | **Primary codebase & format authority.** `E142` (E-P7) shares TruePic VIII, 20 MP sensor, identical firmware file size and load address with `E140`, and ~47% direct signature match. Source of `docs/PORT_EM10IV.md`, `docs/BODIES.md`, `AGENTS.md`, `CONTROL_PANEL.md`, `tools/port_sigmatch.py`, and `LOOKS.BIN` / `BUNDLES.BIN` specs. |
| **E-M1 Mark II Target PR (#44) / Fork** | `https://github.com/cakelesscoder/caduceus-ep7/pull/44` (repo: `https://github.com/emudojo/caduceus`, branch `omdem12-implement-colors-more`) | **High-value architectural blueprint.** Adds multi-camera target support and analysis tools to Caduceus. Crucially, E-M1 II also lacks E-P7's physical Color/Mono switch and `COLOR 1–4` screens, and **`emudojo` achieved real-camera SD look loading hooked into the Color Creator wheel**. Study how PR #44 structures target configs, analysis scripts, and Color Creator look selection (E-M10 IV also has Color Creator!). |
| **OM-3 Port (Tooling, Safety & Harness Ref)** | `https://github.com/androidfanman/caduceus-om3` | **Goldmine for MN10300 tooling, hardware-safe space auditing, and emulator automation.** Do **not** copy OM-3 (`E147`, TruePic X) addresses or Creative Dial UI hooks. Instead, reuse its **AM33/MN10300 engineering infrastructure**: `research/setup.sh` (GNU binutils AM33 build), `research/tools/sections.py` & `oe_decode.py` (proven *section tail* discovery), `research/porting/` (instruction-shape matching), `gapprobe.mjs` (empirical RAM write-probing), `card_add_file.py`/`card_get_file.py` & `session_ed1.mjs` (automated emulator SD & UI harness), `CLAUDE.md` deterministic verification rules, opt-in `DEBUG.TXT` → `CADLOG.TXT` SD logging, and `research/film-grading/` calibration docs. |
| **OM-5 Port (Safety Ladder Ref)** | `https://github.com/tadejs/caduceus-om5` (branch `om5-port`) | **Process & safety scaffolding reference.** Paused after passing the **first 5 real-camera safety steps** (stock update, restore round-trip, harmless version string edit, small data edit, no-op hook). Do **not** copy OM-5 binary offsets (TruePic IX, ~22–28% match), but inspect how its 5-step safety test builds are structured and verified. |
| **MN10300 Emulator (`om-emu`)** | `https://github.com/flatpanda/om-emu` | **Primary test harness.** Verified support for `E140` (boot, menus, TFT/EVF, S1/S2 shutter, playback, `--patch` overlays, headless scripting via `nav.mjs`, and `fetch-fw.mjs`). |
| **Optional Bonus Ref: E-PL9 / E-M10 I** | `JuiceLee999/caduceus-epl9` & `Meghnus/om10mi-mods` (inspect if accessible) | E-PL9 (same TruePic VIII generation and firmware size) reportedly contains a **dormant `COLOR` engine** inside firmware without UI screens. Check whether `E140` retains the same dormant engine before locking Phase 2 architecture. |

---

## 2. Required Workspace Layout & `AGENTS.md` Specification

### Target Directory Layout
Create the following structure in the project root:
```text
.
├── AGENTS.md                 # Hard safety guardrails (create in Phase 0)
├── PROJECT_PLAN.md           # This execution plan
├── refs/
│   ├── caduceus-ep7/         # Upstream Caduceus (read-only; also fetch PR #44 ref)
│   ├── caduceus-em1ii/       # emudojo/caduceus (omdem12-implement-colors-more, read-only)
│   ├── caduceus-om3/         # androidfanman/caduceus-om3 (tooling/safety ref, read-only)
│   ├── caduceus-om5/         # tadejs/caduceus-om5 (om5-port, read-only)
│   └── om-emu/               # flatpanda/om-emu (emulator + firmware fetcher)
├── firmware/
│   ├── stock/                # Untouched official E140 v1.1 .BIN + SHA-256 checksum
│   └── builds/               # Emulator overlay patches, built .BIN outputs, SHA256SUMS
├── port/
│   ├── config/               # E140 target definitions (modeled after PR #44)
│   ├── patches/              # Modular MN10300 assembly/C/binary patch definitions
│   ├── scripts/              # Signature/shape matching, section audit, builder, emu harness
│   └── docs/                 # baseline_notes.md, address_map.md, architecture.md, test_logs/
└── sdcard_staging/           # Staging mirror for SD card tests (DCOLYMP/ + looks folder)
```

### Mandatory Rules to Write Into `AGENTS.md`
During Phase 0, generate `AGENTS.md` in the workspace root enforcing these non-negotiable rules:
1. **Immutable Stock Firmware:** Files in `firmware/stock/` are strictly read-only. Builders must verify model ID `E140` and exact SHA-256 of the stock input binary before doing any work, and refuse to run on mismatch.
2. **Never Touch Bootloader / Updater:** No patch may modify bootloader regions, flash update routines, or early reset vectors. The `OK + Power` SD recovery path must remain 100% stock.
3. **Section Tails Only — NEVER Inter-Section Gaps (Critical Hardware Rule from `caduceus-om3`):** Empty gaps between firmware sections may appear writable and executable inside `om-emu`, **but are NOT copied into RAM by the real camera's loader**, causing immediate crashes on real hardware. Every byte of injected code or static data **must** reside strictly inside a proven *free section tail* within the loader's verified copy range (audited via `sections.py` / `oe_decode.py` on `E140`).
4. **Never Flash E-P7 (`E142`), OM-3 (`E147`), or Other Body Binaries:** All generated binaries must be built exclusively from verified `E140` v1.1 stock firmware. Never copy raw addresses from `E142`, `E147`, or `OM-5`.
5. **Emulator-First & Deterministic Verification:** Every single patch must first be loaded in `om-emu` (`--patch`) and pass automated boot, menu navigation, and S1/S2 shutter tests before generating a flashable `.BIN`. Every build must emit deterministic output verified via `SHA256SUMS` and a region/diff audit.
6. **Verify Every Signature/Shape Match & RAM Workspace:** A `port_sigmatch.py` or instruction-shape hit is a lead, never proof. Confirm surrounding MN10300 disassembly, xrefs, stack frame, and register clobbering on `E140` before hooking. Any RAM workspace must be empirically verified as untouched via `gapprobe.mjs`-style write probing in `om-emu`.
7. **Preserve Shared Look Formats:** Keep `LOOKS.BIN` (and `BUNDLES.BIN` if used) strictly compatible with Caduceus Control Panel (`refs/caduceus-ep7/webapp/README.md` & `CONTROL_PANEL.md`).
8. **Graceful SD Fallback:** Any SD card loader must validate file existence, magic bytes, version, bounds, and checksums. Missing or corrupt files must silently fall back to 100% stock behavior without crashing or stalling boot.
9. **Attribution & Licensing:** Retain upstream `NOTICE` and credit `cakelesscoder/caduceus-ep7`, `flatpanda/om-emu`, `emudojo`, `androidfanman/caduceus-om3`, and `tadejs/caduceus-om5` per upstream `AGENTS.md`.
10. **Hardware Safety Gate:** Never instruct the user to skip any step of the 5-step hardware safety ladder in Phase 4.

---

## 3. Phased Execution Plan

### Phase 0: Environment Bootstrap, Reference Audit & Emulator Baseline
**Objective:** Establish the workspace, enforce guardrails, install/verify the MN10300 toolchain, extract prior research from all reference repos, and confirm stock `E140` runs cleanly in `om-emu`.

- [ ] **0.1 Workspace & Guardrails:** Create the directory tree above and author `AGENTS.md` incorporating Section 2's rules plus any additional constraints found in `refs/caduceus-ep7/AGENTS.md` and `refs/caduceus-om3/CLAUDE.md` once cloned.
- [ ] **0.2 Clone Reference Repos:**
  - Clone `https://github.com/cakelesscoder/caduceus-ep7` into `refs/caduceus-ep7` and fetch PR #44 (`git fetch origin pull/44/head:pr-44`).
  - Clone `https://github.com/emudojo/caduceus` (branch `omdem12-implement-colors-more`) into `refs/caduceus-em1ii`.
  - Clone `https://github.com/androidfanman/caduceus-om3` into `refs/caduceus-om3`.
  - Clone `https://github.com/tadejs/caduceus-om5` (branch `om5-port`) into `refs/caduceus-om5`.
  - Clone `https://github.com/flatpanda/om-emu` into `refs/om-emu`.
- [ ] **0.3 Toolchain & Runtime Setup:**
  - Verify `python3`, `node`, `npm`, and `git`, and install `om-emu` dependencies if needed.
  - Check for MN10300 (`am33_2.0-linux-gnu-*` / `mn10300-elf-*`) binutils (`as`, `objdump`, `ld`). If missing, inspect and adapt `refs/caduceus-om3/research/setup.sh` (or `caduceus-ep7`'s toolchain setup) to install/build an MN10300 assembler/disassembler locally.
- [ ] **0.4 Reference Synthesis:** Read and synthesize into `port/docs/baseline_notes.md`:
  - `refs/caduceus-ep7/docs/PORT_EM10IV.md`, `docs/BODIES.md`, `AGENTS.md`, `CONTROL_PANEL.md`, and `webapp/README.md`.
  - Diff and architecture of **PR #44** + `refs/caduceus-em1ii`: document multi-target config layout, analysis scripts, and exact Color Creator wheel hook design.
  - Tooling & safety lessons from `refs/caduceus-om3/research/README.md` and `CLAUDE.md`: document the *section tails vs. inter-section gaps* loader trap, `sections.py` / `oe_decode.py`, `research/porting/` instruction-shape matching, `gapprobe.mjs`, SD card image helpers (`card_add_file.py` / `card_get_file.py`), and `DEBUG.TXT` → `CADLOG.TXT` opt-in logging.
  - Safety-step scaffolding from `refs/caduceus-om5`.
- [ ] **0.5 Fetch & Verify Stock `E140` v1.1 Firmware:** Use `refs/om-emu` (`fetch-fw.mjs` or equivalent) to download official Olympus OM-D E-M10 Mark IV (`E140`) v1.1 firmware, verify its SHA-256 against `om-emu`'s `BLOBS.sha256`, and store an untouched read-only copy in `firmware/stock/`.
- [ ] **0.6 Emulator Baseline Test:** Boot stock `E140` in `om-emu` and verify: clean boot, opening `MENU` → `Setup → Firmware`, navigating Picture Modes (specifically confirming **Color Creator** and **Art Filters**), `S1` half-press, `S2` capture, and playback. Save baseline verification output in `port/docs/test_logs/phase0_baseline.md`.

---

### Phase 1: Static Binary Analysis, Space Audit & Address Mapping (`E140` v1.1)
**Objective:** Produce a verified, disassembly-backed address map and hardware-safe free-space map for `E140`.

- [ ] **1.1 Section Layout & Proven Free Section Tails (Critical Safety Step):**
  - Adapt/run `refs/caduceus-om3/research/tools/sections.py` and `oe_decode.py` (or equivalent `E140` unpacking scripts) on unpacked `E140` v1.1 firmware.
  - Enumerate every section, its ROM offset, RAM load address, loader copy length, and trailing zero/free bytes (**section tails**).
  - Explicitly mark all **inter-section gaps as FORBIDDEN** in `port/docs/space_audit.md`.
- [ ] **1.2 Signature & Instruction-Shape Matching:**
  - Run `refs/caduceus-ep7/tools/port_sigmatch.py`, PR #44's analysis tools, and `refs/caduceus-om3/research/porting/` instruction-shape matchers against `E140` v1.1 to cross-correlate `E142` (E-P7) functions with `E140`.
- [ ] **1.3 Empirical RAM Workspace Audit (`gapprobe.mjs`):**
  - Adapt `refs/caduceus-om3`'s `gapprobe.mjs` to run against `E140` in `om-emu` across full boot, menu browsing, mode changes, S1/S2 capture, and playback.
  - Identify a guaranteed-untouched static RAM region for the `LOOKS.BIN` buffer, active slot state, and loader flags. Document findings in `port/docs/space_audit.md`.
- [ ] **1.4 Map Core Infrastructure:** Locate and verify via MN10300 disassembly + xrefs:
  1. **Firmware Version String** (`Setup → Firmware` display text — for Safety Step 3).
  2. **Safe Data Edit Target** (harmless non-critical config/UI table — for Safety Step 4, modeled on `caduceus-om5` / `BODIES.md`).
  3. **Verified Code Cave(s):** Strictly inside proven loaded *section tails* from Step 1.1.
  4. **SD Card File I/O Primitives:** Open/read/write/close/stat functions (for `LOOKS.BIN` loading and optional opt-in `DEBUG.TXT` → `CADLOG.TXT` diagnostics, triggered safely after boot on first S1 half-press).
- [ ] **1.5 Map Image Pipeline & Color Engine:** Locate and verify:
  1. **3×3 Hardware Color Matrix** write/dispatch path (live view + JPEG capture).
  2. **Tone Curve** (highlight/shadow/base curve) parameters and dispatch.
  3. **12-Sector HSL / Color Profile Engine:** Explicitly investigate whether `E140` retains the dormant PEN E-P7 `COLOR` engine in binary (as observed on E-PL9) or relies on Color Creator + matrix/curve registers.
  4. **Picture Mode & Color Creator Dispatcher:** Locate where Picture Mode selection, **Color Creator** wheel/dial input, and Art Filter dispatch occur.
- [ ] **1.6 Deliverable:** Write `port/docs/address_map.md` containing a structured table with: `Component`, `E142 (E-P7) Addr`, `E140 Addr`, `Match Method`, `Disassembly Verified (Y/N)`, `Risk Level`, and `Notes`.

---

### Phase 2: Architecture Decision for Film Look UX on `E140`
**Objective:** Select the cleanest, safest, and most usable home for film simulations on E-M10 Mark IV.

- [ ] **2.1 Compare Candidate Architectures** in `port/docs/architecture.md` based on Phase 1 findings:
  - **Option A — Color Creator Integration (Primary Candidate, inspired by `emudojo` PR #44):** Hook into E-M10 IV's native **Color Creator** mode/wheel so turning the dial selects film looks from `LOOKS.BIN` (displaying the look name/index on screen) and applies the 3×3 matrix + tone curve (+ HSL if supported). Keeps standard Picture Modes (`Natural`, `Vivid`, `Muted`, `Monotone`) untouched.
  - **Option B — Dormant `COLOR` Engine Activation (if discovered in Phase 1):** Determine if E-P7's `COLOR` engine exists and can be cleanly surfaced via Color Creator or a Picture Mode slot.
  - **Option C — Minimal MVP Slot Override (Fallback):** Map 2–4 specific Picture Mode / Art Filter slots (e.g., unused Art Filters like Watercolor) directly to Look Slots 1–4 from `LOOKS.BIN`.
- [ ] **2.2 Define SD Card Layout, Logging & Compatibility:** Specify SD card folder/file paths (e.g., `EM10MOD/LOOKS.BIN` and optional `BUNDLES.BIN`), exact binary compatibility with Caduceus Control Panel, silent fallback when files are missing/malformed, and optional opt-in diagnostic logging (`DEBUG.TXT` present → append concise boot/load trace to `CADLOG.TXT`; zero writes when absent).
- [ ] **2.3 Multi-Target Builder Design:** Design `port/scripts/build_em10iv.py` (aligned with PR #44's target architecture and `caduceus-om3`'s deterministic verification) so it cleanly builds:
  - Stock restore package (`restore/E1409999.BIN`)
  - Individual incremental safety-step builds (Steps 3, 4, 5)
  - Full MVP film simulation build (`DCOLYMP/E1409999.BIN` + staged `LOOKS.BIN` + `SHA256SUMS`)
- [ ] **[HUMAN GATE A]:** Present `port/docs/architecture.md`, `port/docs/space_audit.md`, and `port/docs/address_map.md` summary to the user. Wait for explicit approval of the chosen UX architecture (Option A / B / C) before implementing Phase 3 patches.

---

### Phase 3: Emulator-Driven Implementation & Automated Verification (`om-emu`)
**Objective:** Implement each component incrementally, testing every layer in `om-emu` using automated SD/UI harness scripts before producing any hardware `.BIN`.

Build and verify each stage as isolated, composable patch modules under `port/patches/`:

- [ ] **3.1 Emulator Harness Setup (`port/scripts/emu_harness/`):**
  - Adapt `refs/caduceus-om3`'s `card_add_file.py` / `card_get_file.py` and `session_ed1.mjs` patterns for `E140` in `om-emu` so tests can automatically inject SD card files (`LOOKS.BIN`, `DEBUG.TXT`), drive buttons/dials, capture screenshots, and dump RAM/hardware registers.
- [ ] **3.2 Stage 1 — Harmless Version String Patch (`safety_step3_text`):**
  - Patch `Setup → Firmware` text (e.g., append `C0.1` / `Caduceus`).
  - Verify programmatically/visually in `om-emu` that boot succeeds and the modified string renders cleanly in Setup → Firmware.
- [ ] **3.3 Stage 2 — Harmless Data Edit (`safety_step4_data`):**
  - Implement a minimal, verifiable, reversible data-only edit (modeled on `caduceus-om5` / `BODIES.md`).
  - Verify clean boot + S1/S2 in `om-emu`.
- [ ] **3.4 Stage 3 — Verified Section-Tail Code Cave + No-Op Hook (`safety_step5_noop`):**
  - Place a clean, register-preserving no-op trampoline inside a **proven loaded section tail** (from `space_audit.md`) and hook the target dispatch site.
  - Verify zero register/stack corruption across full boot, menu navigation, mode changes, S1/S2 capture, and playback in `om-emu`.
- [ ] **3.5 Stage 4 — SD Card `LOOKS.BIN` Loader + Opt-In Logger (`feature_sd_loader`):**
  - Load `LOOKS.BIN` from the emulated SD card on first S1 half-press into the `gapprobe`-verified RAM workspace.
  - Include lightweight opt-in `DEBUG.TXT` → `CADLOG.TXT` logging (no-op unless `DEBUG.TXT` exists on SD).
  - Test **5 edge cases** in `om-emu`: (1) valid `LOOKS.BIN`, (2) missing file, (3) 0-byte/truncated file, (4) corrupted magic header / out-of-range values, (5) `DEBUG.TXT` present vs. absent. All failure modes must fall back silently to stock.
- [ ] **3.6 Stage 5 — Film Simulation Pipeline & UI Selection (`feature_film_sims`):**
  - Hook the selected UI entry point (from Gate A, e.g., Color Creator wheel) to pick active looks from the loaded `LOOKS.BIN`.
  - Inject the active look's 3×3 color matrix, tone curve, and (if present/verified) 12-sector HSL values into the hardware image pipeline during live view and capture.
  - Verify in `om-emu` (via register/memory inspection traces) that:
    - Stock modes write 100% unmodified stock matrix/curve values.
    - Active film simulation mode writes the exact expected look matrix/curve values to hardware registers.
    - Switching between multiple looks updates registers cleanly without leakage or crash.
- [ ] **3.7 Automated Regression Suite (`port/scripts/test_em10iv_emu.mjs` or `.py`):**
  - Create a single deterministic command that runs all static audits + emulator checks (Stages 1–5 + SD edge cases) and outputs a pass/fail report to `port/docs/test_logs/phase3_regression.md`.
- [ ] **3.8 Reproducible Firmware Packager, Section-Tail & Diff Audit:**
  - Build the `.BIN` artifacts for Safety Steps 3, 4, 5 and the MVP build, writing deterministic `firmware/builds/SHA256SUMS`.
  - Generate an automated **byte-diff & region-audit report** (`port/docs/test_logs/binary_audit.md`) proving that:
    - Only expected offsets inside application blocks were modified.
    - **100% of injected code/data lies inside proven loaded section tails** (0 bytes in inter-section gaps).
    - Bootloader / updater regions have **0 bytes changed**.
    - Firmware headers/checksums expected by `E140` are valid and verified by `om-emu`.
- [ ] **[HUMAN GATE B]:** Present the Phase 3 regression report, binary/section-tail audit, and `SHA256SUMS` to the user. Provide clear flashing instructions and wait for user feedback after each individual step of Phase 4.

---

### Phase 4: Staged Real-Camera Verification (5-Step Safety Ladder)
**Objective:** Validate flashing, recovery, and MVP film simulations on the user's physical Olympus OM-D E-M10 Mark IV with minimal risk.

> **Mandatory Hardware Pre-Flight Checklist (Remind user before EVERY step):**
> * Battery charged to **100%**.
> * Dedicated **Stock Restore SD card** prepared and labeled separately with untouched official `E140` v1.1 in `DCOLYMP/`.
> * Never power off, open battery door, or remove SD card while the status LED is **solid/steady**. Wait until the LED **blinks steadily** before powering off.
> * Always delete `DCOLYMP/*.BIN` from the active shooting SD card after a flash completes.

Execute strictly one step at a time, recording user-reported outcomes in `port/docs/test_logs/phase4_hardware.md`:

- [ ] **4.1 Step 1 — Official Stock Update:** User verifies camera is on official `v1.1` (or runs official `v1.1` through the camera's SD updater).
- [ ] **4.2 Step 2 — Stock Restore Round-Trip:** User performs an `OK + Power` flash with the untouched stock restore `.BIN` to confirm recovery works cleanly on this exact camera body.
- [ ] **4.3 Step 3 — Harmless Version String + Restore:** Flash `safety_step3_text`. Confirm new string in `Setup → Firmware`. Immediately flash Stock Restore and confirm original `v1.1` string returns.
- [ ] **4.4 Step 4 — Harmless Data Edit:** Flash `safety_step4_data`. Verify clean boot, menus, and test shots.
- [ ] **4.5 Step 5 — Verified Section-Tail Code Cave + No-Op Hook:** Flash `safety_step5_noop`. User takes 10–20 test shots across P/A/S/M, burst, video, playback, and sleep/wake cycles to confirm zero instability and prove the section tail is loaded properly on real hardware.
- [ ] **4.6 Step 6 — MVP Film Simulations:** Flash `feature_sd_loader + feature_film_sims`:
  1. First boot **without** `LOOKS.BIN` on SD card → verify 100% stock behavior.
  2. Place a high-contrast diagnostic `LOOKS.BIN` (e.g., bold channel shift + classic film presets) on SD card, boot, half-press shutter (S1), select look, and shoot **RAW + JPEG**.
  3. Confirm JPEG shows the simulated film look while `.ORF` RAW remains clean and uncorrupted. *(If anything behaves unexpectedly, user can drop an empty `DEBUG.TXT` on the SD card to capture `CADLOG.TXT` for rapid diagnosis.)*

---

### Phase 5: Calibration, Stability & Control Panel Integration
**Objective:** Validate visual accuracy, day-to-day camera stability, and seamless browser-based look editing.

- [ ] **5.1 Color & Matrix Calibration:** Analyze user-provided RAW + JPEG test pairs across 3–5 reference Caduceus looks (e.g., Portra 400, Velvia, Classic Chrome, Monochrome) to verify matrix sign/row ordering, scaling factors, neutral grey balance, and tone curve mapping (optionally adopting ColorChecker profiling methods from `refs/caduceus-om3/research/film-grading/`).
- [ ] **5.2 Edge-Case Hardware Stress Test:** Verify WB shift, AF stability, exposure metering, sleep/wake persistence, SD card swap, and in-camera card formatting.
- [ ] **5.3 Control Panel Profile:** Draft an `E140` camera profile and export target specification following `refs/caduceus-ep7/CONTROL_PANEL.md` so looks and share codes work seamlessly with the shared Caduceus Control Panel.

---

### Phase 6: Stretch Features & Community Contribution (Post-MVP)
**Objective:** Expand capabilities only after the MVP is rock-solid on hardware.

- [ ] **6.1 On-Camera Editing / Extra Slots / Persistence:** Add per-look tweaking (HSL / extras), expanded look slot persistence (`BUNDLES.BIN`), and optionally investigate `caduceus-om3`'s in-camera persistent storage approach so looks survive card swaps/formatting.
- [ ] **6.2 Effects & Aspect Ratios:** Investigate grain, halation/bloom, vignette control, and XPan (65:24) / 21:9 aspect overlays (referencing `emudojo`'s E-M1 II implementation and noting `om-emu`'s known grain+S2 emulation caveats).
- [ ] **6.3 Community Upstream Feedback:** Prepare clean documentation, `NOTICE` attribution, and a status report for `cakelesscoder/caduceus-ep7` Issue #21.

---

## 4. Immediate Kickoff Instructions for `agy`

When instructed to start this project:
1. Begin **Phase 0** immediately without asking unnecessary setup questions.
2. Create the workspace structure and `AGENTS.md` (strictly including the Section-Tails-Only rule).
3. Clone `caduceus-ep7` (with PR #44), `caduceus-em1ii`, `caduceus-om3`, `caduceus-om5`, and `om-emu`.
4. Verify or bootstrap the MN10300 (AM33) toolchain (referencing `refs/caduceus-om3/research/setup.sh`), fetch and verify official `E140` v1.1 firmware, and run the `om-emu` baseline test.
5. Produce `port/docs/baseline_notes.md`, then proceed directly into **Phase 1** (`port/docs/space_audit.md` + `port/docs/address_map.md`) and **Phase 2** (`port/docs/architecture.md`), stopping at **[HUMAN GATE A]** with a concise architectural recommendation for user sign-off.