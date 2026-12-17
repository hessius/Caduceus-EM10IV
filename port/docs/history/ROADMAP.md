# Agent Execution Plan: Feature Audit, Modular Expansion, Public Release Gate & Issue Roadmap (`E140`)

> **AUDIENCE:** Antigravity CLI (`agy`) — Autonomous Engineering Agent  
> **TARGET HARDWARE:** Olympus OM-D E-M10 Mark IV (`E140`, official firmware `v1.1`, TruePic VIII / Panasonic MN10300 AM33)  
> **CURRENT PROJECT STATE:** Working Caduceus MVP on `E140` with film simulations implemented in **two UI entry points** — **Art Mode** and the **Color Wheel (Color Creator)** selector. Actively polishing UI/UX, decoupling these two entry points so users can enable either one or both in the installer, and preparing for a safe, legal, modular public release to share with the community and gather feedback.  
> **IMMEDIATE OBJECTIVE (STEP 1):** Audit what has already been ported from `caduceus-ep7`, audit how our **Art Mode** and **Color Wheel** film-simulation entry points can be cleanly decoupled as selectable installer options, scan git history for any accidentally committed firmware binaries, perform additional feasibility & memory-budget research across all tiers below, and create a **Coordinating Tracking Issue (Epic)** plus **individual execution issues** (including a mandatory **Public Release Checkpoint**) before implementing new patches.

> **TRACKING:** GitHub tracker [#35](https://github.com/hessius/Caduceus-EM10IV/issues/35) and its child
> issues are the durable execution record. This file is the internal agent plan; the user-facing summary
> lives in `README.md`.

---

## 0. Inherited Guardrails & Execution Protocol

All work strictly inherits `AGENTS.md`:
* **Immutable Stock Binary & Zero Redistribution:** Never modify `firmware/stock/`, and **never commit or distribute** stock `.BIN` files, patched `.BIN` outputs, unpacked ROM dumps, or large verbatim disassemblies of OM firmware. All end-user builds must patch official firmware locally on the user's machine.
* **Section Tails Only — NEVER Inter-Section Gaps:** Every injected byte must live inside a verified loaded section tail (`port/docs/space_audit.md`). Track remaining byte budget across *all* enabled modules.
* **Zero Bootloader / Updater Changes:** Keep the `OK + Power` SD recovery path 100% stock.
* **Clean-Room Licensing Hygiene:** Retain upstream `Apache-2.0` / `NOTICE` attribution for `cakelesscoder/caduceus-ep7`, `flatpanda/om-emu`, `androidfanman/caduceus-om3`, and `emudojo`. **Critical:** `azqeurio/om-c-firmware` has **no open-source license** — never copy code, templates, or assets from it; only reference verified factual addresses/concepts independently re-verified in `E140`, with attribution.
* **Emulator-First (`om-emu`) & Deterministic Builds:** Every batch or feature must pass automated `om-emu` regression tests and produce deterministic `SHA256SUMS` + byte-diff audits before hardware testing.
* **Modular by Design (Including Film Sim Entry Points):** Separate the shared Caduceus look engine (`caduceus_core`) from its UI entry points (`entry_art_mode`, `entry_color_wheel`) and all optional feature modules so users can choose **Art Mode only**, **Color Wheel only**, or **Both** — plus any optional feature checkboxes — with zero conflicts and 100% stock behavior for any unselected mode.

### Batch, Public Checkpoint & Single-Feature Cadence
* **Step 1 (Immediate):** Repository Parity Audit + Entry-Point Decoupling Audit (`Art Mode` / `Color Wheel`) + Git History Binary Scan + Deep Research + GitHub Issue Creation → **`[HUMAN GATE 0]`** (Stop and present audit findings, git hygiene findings, and issue links for approval before coding).
* **Early Infra Foundation (Before or Immediately Alongside Tier -1 / Tier 0):** Decouple `caduceus_core` from `entry_art_mode` and `entry_color_wheel`, set up the modular builder & automatic section-tail allocator, and verify all 3 entry-point combinations (`Art Mode only`, `Color Wheel only`, `Both`) in `om-emu`.
* **Tier -1 (Batch):** Run as a single batch (audit + complete all Extended Caduceus Effects across both enabled entry points) → `om-emu` verify → **`[HUMAN GATE]`**.
* **Tier 0 (Batch):** Run as a single batch (audit + ensure `caduceus-ep7` inherited features) → `om-emu` verify → **`[HUMAN GATE]`**.
* **★ CHECKPOINT — Public Beta Release Gate (Can run right after Tier 0 OR right after Tier 1):** Complete the full **Legal / IP Audit**, **Git History Scrub (`git filter-repo`) + CI Binary Guard**, **Turnkey Double-Click Installer (`Mac`/`Windows`/`Linux`) with Film Sim Entry-Point Picker (`Art Mode` / `Color Wheel` / `Both`)**, `INSTALL.md`, `DEBUG.TXT` feedback workflow, and Hardware-Limitations FAQ → **`[HUMAN GATE — GO PUBLIC]`**. *(Allows sharing the repository early to gather real-world feedback without waiting for all of Tier 2!)*
* **Tier 1 (Batch):** Run as a single batch (remaining Tier 1 features + Video Unlocks + Modular Installer wiring) → `om-emu` verify → **`[HUMAN GATE]`**.
* **Tier 2 (One Feature at a Time):** Execute strictly **one issue at a time** in the user's exact priority order (**`3 → 6 → 4 → 1 → 5 → 2`**). Each feature has its own research/feasibility check, implementation, `om-emu` test, and hardware gate before starting the next.

---

## 1. Step 1 — Immediate Audit, Git Hygiene Check, Research & Issue Creation (Start Here)

Execute these tasks immediately upon receiving this document:

### 1.1 Codebase, Entry-Point, Upstream Parity & Git History Audit
1. **Sync/Check References:**
   * Inspect local `refs/caduceus-ep7` against latest upstream (`v0.34–v0.36+`) and note newly added features, fixes, and installer launcher scripts (`Build Caduceus (Mac).command`, `.bat`, `.sh`).
   * Inspect `refs/caduceus-om3/docs/INSTALL.md` and launcher scripts for UX best practices (auto-downloading official firmware from OM's server, SHA-256 verification, auto-generating `restore/E1409999.BIN`, and opt-in `DEBUG.TXT`).
   * Review factual `E140 v1.1` research notes for `Lowest S/S`, `Panasonic Lens Aperture Ring`, `IR R↔B Swap`, and `Hybrid Shutter` (strictly adhering to Clean-Room Licensing Hygiene).
   * Check `clean_hdmi_em10iv_plan.md` in the workspace (if present) so Clean HDMI stays aligned with Tier 1.
2. **Audit Current `E140` Implementation & Dual Entry Points (`Art Mode` + `Color Wheel`):**
   * Inspect all existing patches, hooks, UI/UX code, and builder scripts in the current repo.
   * **Entry-Point Decoupling Audit:** Map every hook, RAM variable, and UI routine belonging to:
     * `caduceus_core` (shared `LOOKS.BIN` loader, 3×3 matrix / tone curve / HSL / effects pipeline, active-look state)
     * `entry_art_mode` (Art Mode film-simulation selector & hooks)
     * `entry_color_wheel` (Color Creator / Color Wheel film-simulation selector & hooks)
   * Document any shared hooks, state-synchronization edge cases (when **both** are enabled), or side effects to resolve so that:
     * Enabling **Art Mode only** leaves stock **Color Creator** 100% untouched.
     * Enabling **Color Wheel only** leaves stock **Art Filters** 100% untouched.
     * Enabling **Both** works cleanly without hook clashes, stale look state, or unexpected pipeline leakage between modes.
   * Classify every item in **Tier -1**, **Tier 0**, and **Tier 1** as one of:
     * `ALREADY_PORTED` (verified working in `E140`)
     * `PARTIAL` (hook or data present, missing UI/wiring/calibration)
     * `MISSING` (not yet ported)
     * `NOT_APPLICABLE` (requires concrete hardware/binary evidence)
3. **Audit Section-Tail & RAM Capacity:**
   * Calculate total **currently used bytes** vs. **remaining free bytes** across all verified loaded section tails (`port/docs/space_audit.md`) and `gapprobe`-verified RAM — broken down by `caduceus_core`, `entry_art_mode`, `entry_color_wheel`, and remaining feature headroom.
   * Confirm the design for the **dynamic section-tail allocator** so toggling entry points and feature checkboxes never causes hardcoded address collisions.
4. **Early Git History & Legal Hygiene Scan (Read-Only in Step 1 — DO NOT rewrite history yet!):**
   * Scan the full git object database (`git rev-list --objects --all`) across all branches and tags for:
     * Any `.BIN` / `.bin` / `.rom` / `.dump` / `.elf` / `.img` / `.orf` / `.jpg` files or blobs > 500 KB.
     * Any committed `firmware/stock/`, `firmware/builds/`, `refs/`, unpacked firmware sections, or verbatim OM disassembly dumps.
     * Any personal data (local usernames/paths, EXIF/GPS in test photos, tokens/keys).
   * Record every flagged path/commit in `port/docs/feature_expansion_audit.md` so the **Public Release Checkpoint** issue has an exact scrub list ready.
5. **Write Audit Report:** Save all findings to `port/docs/feature_expansion_audit.md`.

### 1.2 Targeted Pre-Research for All Tiers
Before creating issues, gather concise, evidence-backed notes (exact references, likely `E140` candidates, unknowns, and risk level) for each tier so every created issue is immediately actionable:
* **Infra (Early):** Blueprint for splitting `caduceus_core`, `entry_art_mode`, and `entry_color_wheel`, plus automated `om-emu` testing across all 3 configurations (`art-mode`, `color-wheel`, `both`).
* **Tier -1:** Compare `E140` Caduceus pipeline against `caduceus-ep7` v0.36 (`Split Toning`, `Base Curve & Blacks/Whites`, `Film Grain / Bloom / Clarity / Halation`, `LCD Colour Fix`, Control Panel format parity) and confirm all effects work identically whether triggered via Art Mode or Color Wheel.
* **Tier 0:** Check whether `Lowest S/S Setting`, `Shading Comp Off`, `Sharpness Off`, and `XPan 65:24 / 21:9` were already brought over or need porting.
* **Tier 1:** Research `Panasonic Lens Aperture Ring`, `Hybrid Shutter` (auto mech→elec above 1/4000s), `IR R↔B Swap`, and Video Unlocks (`True Log/Flat`, `4K Bitrate 150/100/60 Mbps`, `Vertical Video Flag`, `Clean HDMI`).
* **Tier 2 (Quick Feasibility Recon):** Perform initial string/xref reconnaissance in `E140` for all 6 Tier 2 items (`Button/Fn`, `Auto-ISO floor` / EXIF text, `AP Bracketing lockout`, `RAW Data Edit`, `Live ND`, and `MySets` — noting any interaction if a user chooses `entry_art_mode`).

### 1.3 Create Coordinating Issue & Step Issues
Check `git remote -v` and `gh auth status` to verify GitHub CLI access. *(If no GitHub remote or `gh` auth is configured, create structured Markdown issue files under `port/docs/issues/` and ask the user how they want them synced.)*

Create the following exact issue hierarchy using clear labels (e.g., `epic`, `infra`, `tier--1`, `tier-0`, `tier-1`, `tier-2`, `batch`, `modular-installer`, `public-release`, `legal-hygiene`, `research`):

1. **Coordinating Meta-Issue (Tracker):**
   * **Title:** `[Roadmap] E-M10 Mark IV (E140) Modular Feature Expansion & Public Release Tracker`
   * **Body:** Master checklist linking every issue below in execution order (`Early Infra (Dual Entry Points & Modular Builder) → Tier -1 → Tier 0 → [Optional Early Public Beta Gate] → Tier 1 → [Public Release Gate] → Tier 2.1..2.6`), summary table of current parity audit, Art Mode / Color Wheel decoupling plan, git-hygiene status, and section-tail/RAM budget tracker.
2. **Early Infrastructure & Dual Entry-Point Issue (Prioritize Early!):**
   * **Title:** `[Infra | Early] Decouple Art Mode & Color Wheel Film-Sim Entry Points + Modular Builder & Section-Tail Allocator`
3. **Tier -1 Batch Issue:**
   * **Title:** `[Tier -1 | Batch] Audit & Complete Extended Caduceus Effects Parity`
4. **Tier 0 Batch Issue:**
   * **Title:** `[Tier 0 | Batch] Audit & Verify Inherited caduceus-ep7 Features`
5. **Tier 1 Batch Issue:**
   * **Title:** `[Tier 1 | Batch] Additional Photography Mods & Hidden TruePic VIII Video Unlocks`
6. **Public Release Readiness Checkpoint Issue (Mandatory before making repo Public):**
   * **Title:** `[Checkpoint | Public Release] Legal Audit, Git History Scrub, Double-Click Installer (with Entry-Point Picker) & Public Launch`
7. **Six Individual Tier 2 Feature Issues (strictly numbered in user's priority order):**
   * **Title:** `[Tier 2.1 | Prio 1] Extended Button & Dial Customization (Fn/REC, Look Cycle, Lens Fn)`
   * **Title:** `[Tier 2.2 | Prio 2] Quality-of-Life Tweaks (Auto-ISO ISO 100/LOW 64 Floor & Custom EXIF/Startup Text)`
   * **Title:** `[Tier 2.3 | Prio 3] Unlock Drive Mode, 2s Self-Timer & Anti-Shock in AP Modes (Bracketing)`
   * **Title:** `[Tier 2.4 | Prio 4] In-Camera RAW → JPEG Conversion (RAW Data Edit)`
   * **Title:** `[Tier 2.5 | Prio 5] Live ND (AP Multi-Exposure ND3/ND4 & Dormant Live ND Recon)`
   * **Title:** `[Tier 2.6 | Prio 6] Custom Modes / MySets (Dormant Tables or SD-Backed Quick Profiles)`

Each issue body **must** contain:
* **Scope & Acceptance Criteria** (checklist)
* **Current Status** (from Step 1.1 audit)
* **Technical Notes / Reference Pointers** (from Step 1.2 research)
* **Estimated Section-Tail & RAM Impact** (where applicable)
* **Verification Plan** (`om-emu` automated checks + real-camera checks)
* **Link back to Coordinating Tracker Issue**

> **`[HUMAN GATE 0]`:** After writing `port/docs/feature_expansion_audit.md` and creating all issues, **STOP** and present a concise summary (parity audit table, Art Mode / Color Wheel decoupling plan, git history scan findings, memory budget, and links to the Tracker + all step issues) to the user before beginning implementation.

---

## 2. Detailed Tier & Checkpoint Specifications

### Early Infrastructure: Selectable Film-Sim Entry Points (`Art Mode` / `Color Wheel` / `Both`) & Modular Builder
Execute early so that all subsequent tiers (Tier -1, Tier 0, Tier 1, and the Public Release installer) plug cleanly into one unified modular architecture:

* **Selectable Film-Simulation Activation Target (First-Class Installer Choice):**
  Decouple the shared Caduceus look engine (`caduceus_core`) from its two UI activation hooks so users explicitly pick where Film Simulations live on their camera:
  1. **Color Wheel (`Color Creator`) only (`--film-entry=color-wheel`):** Activates Caduceus looks on the Color Creator wheel; stock **Art Filters** remain 100% unmodified.
  2. **Art Mode only (`--film-entry=art-mode`):** Activates Caduceus looks in Art Mode; stock **Color Creator** remains 100% unmodified.
  3. **Both (`--film-entry=both`):** Activates Caduceus looks in both Color Creator and Art Mode cleanly with synchronized look handling and zero hook collisions.
  *(If the user disables film simulations entirely in a future minimal utility build, neither entry point is injected.)*
* **Core vs. Modular Feature Descriptors (`port/patches/modules/*.json` or `.py`):**
  * **Core (mandatory):** Version string tag, `LOOKS.BIN` SD loader, opt-in `DEBUG.TXT` → `CADLOG.TXT` logging, shared hook dispatcher.
  * **Entry-Point Modules:** `entry_color_wheel`, `entry_art_mode` (independently toggleable; at least one selected whenever `caduceus_core` is enabled).
  * **Optional Feature Modules:** Self-contained descriptors containing **only our newly added patch bytes/metadata (zero OM code)**, declaring hook addresses, dependencies, incompatibilities, and byte size.
* **Automatic Section-Tail Allocator & Conflict Detector:** Pack enabled modules dynamically into proven section tails; **fail the build loudly** on hook collision or space overflow.
* **3-Way `om-emu` Entry-Point Verification:** Add automated `om-emu` matrix tests verifying clean boot, look selection, and stock-mode preservation for all three modes (`color-wheel`, `art-mode`, `both`).
* **Local-Only Output Bundle (gitignored):** Every build outputs `DCOLYMP/E1409999.BIN`, untouched `restore/E1409999.BIN`, `EM10MOD/`, `SHA256SUMS`, and `BUILD_INFO.txt` (explicitly recording the chosen Film Sim entry point — `color-wheel`, `art-mode`, or `both` — plus all enabled modules, git commit, and checksums).
* **Installer Presets (combined with the user's Film-Sim Entry-Point choice):**
  * *Minimal / Safe:* Caduceus Core + user's chosen Entry Point (`Color Wheel` / `Art Mode` / `Both`) + `Lowest S/S` + `Panasonic Aperture Ring`
  * *Full Creative:* All above + Tier -1 effects (`Split Toning`, `Base Curve`, `Grain/Halation`), `XPan/21:9`, `Shading Comp Off` / `Sharpness Off`
  * *Creator / Video:* Adds Video Unlocks (`True Log/Flat`, `4K Bitrate`, `Vertical Video`, `Clean HDMI`)

---

### Tier -1 (Batch): Extended Caduceus Effects Audit & Parity
**Goal:** Before auditing anything else, verify and ensure 100% parity with the extended color/look effects from `caduceus-ep7` (v0.32–v0.36) and Caduceus Control Panel — working consistently across **both** `Art Mode` and `Color Wheel` entry points.

> Cross-port references for grain, halation, OSD naming, and menu rows: [`port/docs/cross_port_research.md`](port/docs/cross_port_research.md).

* [ ] **Core Look Pipeline Parity Check:** Confirm 3×3 matrix, tone curve, HSL, `LOOKS.BIN` / `BUNDLES.BIN`, and Control Panel compatibility are complete with no missing fields in both `Art Mode` and `Color Wheel`.
* [ ] **Split Toning:** Separate shadow/highlight tinting in live view + JPEG.
* [x] **Base Curve:** Per-look base curve selector (`Standard`, `Auto`, `Pale`, `Light`, `Pop`, `Flat`, `Log`) — `camera-tested` (user-reported, 2026-12-05) on the controlled 7-curve pack in Color Creator and ART slots 0..3. [#37](https://github.com/hessius/Caduceus-EM10IV/issues/37)
* [ ] **Blacks/Whites endpoint shifts:** still open.
* [ ] **Film Grain (Hardware combiner 35/36):** Port the E-M5 II Fine/Film grain path (job ctor, work-list, selector) to E140; stock Grainy Film proves the stage exists but has no strength control. Optional/toggleable; watch JPEG latency, section-tail footprint, and `om-emu` grain quirks. [#98](https://github.com/hessius/Caduceus-EM10IV/issues/98)
* [ ] **Bloom/Clarity & Halation (combiners 11/12):** Port the E-M5 II Soft Focus pass and red/amber tint table, driven by per-look `effect_id`/strength/tint. [#99](https://github.com/hessius/Caduceus-EM10IV/issues/99)
* [ ] **Quick-menu/localized OSD look names:** Hook E140's global OSD GetString for ART string IDs so the OK strip shows look names in English and Swedish. [#100](https://github.com/hessius/Caduceus-EM10IV/issues/100)
* [x] **LCD Colour Fix:** E140 panel-table green/magenta trim implemented as a data-only target (`caduceus_both_lcd_tint`) — `camera-tested` (user-reported, 2026-12-05); Monitor Adjust PASS and 0 neutral enough. [#37](https://github.com/hessius/Caduceus-EM10IV/issues/37)

---

### Tier 0 (Batch): Ensure Inherited `caduceus-ep7` Features Are Present
**Goal:** Audit and verify that the core non-color photography unlocks from `caduceus-ep7` actually made it into the `E140` port, and implement/wire any missing pieces cleanly as selectable modules.

* [ ] **Auto ISO Minimum Shutter Speed (`Lowest S/S Setting`):** AE builder already implements `sid1146 ? sid1147 : unset`; stock Custom Menu D1 → ISO-Auto Set hides the row. Menu exposure still open. Menu-table row injection (OM-3/E-M10 recipe) is the next approach: [#101](https://github.com/hessius/Caduceus-EM10IV/issues/101). Parent: [#38](https://github.com/hessius/Caduceus-EM10IV/issues/38)
* [ ] **Vignetting Compensation Off (`Shading Comp Off`) & `Sharpness Off`:** Restores natural optical vignetting and removes digital oversharpening for film-like JPEGs.
* [ ] **XPan (`65:24`) & `21:9` Aspect Ratios:** Unlocks dormant panorama aspect slots with live-view crop guides.

---

### Tier 1 (Batch): Additional Photography Mods & Hidden Video Unlocks
**Goal:** Implement the remaining high-value Tier 1 modules and TruePic VIII video unlocks as toggleable checkboxes.

> **Default + opt-in:** per-look base curve and LCD green/magenta trim are now in the default entry-point builds and are `camera-tested` (user-reported, 2026-12-05). IR R↔B swap remains opt-in (`--features ir-swap`) for IR-converted bodies and is `emulator-only`; `caduceus_both_experimental` combines all three for testing.

#### Photography Modules
* [ ] **Panasonic Lens Aperture Ring Support:** Enables physical aperture rings on Panasonic Lumix/Leica lenses in A and M modes without disrupting P/S.
* [ ] **Hybrid Shutter (Auto Mechanical → Electronic > 1/4000s):** Automatically switches from mechanical shutter (1/4000s cap) to silent electronic shutter (up to 1/16000s) in bright light with fast lenses (`f/1.2–1.8`), without manual drive-mode switching.
* [x] **IR R↔B Channel Swap (Niche Opt-In Checkbox):** Experimental `caduceus_both_ir_swap` hook at the stock CCM stage; matrix swap verified in `om-emu`; camera gate pending. [#39](https://github.com/hessius/Caduceus-EM10IV/issues/39)

#### Video Unlocks (Dormant in TruePic VIII)
* [ ] **True Log / Flat Video Profile:** Port from `caduceus-ep7`.
* [ ] **Selectable 4K Bitrate:** `SF 150 Mbps` (V30 cards), `F 100 Mbps` (stock), `N 60 Mbps` (port from `caduceus-ep7` v0.34).
* [ ] **Vertical Video Rotation Flag:** Writes rotation metadata for portrait-orientation video clips (port from `caduceus-ep7`).
* [ ] **Clean HDMI Output:** Follow `clean_hdmi_em10iv_plan.md` (unlock dormant HDMI Record Mode `sid 1276` or fallback HDMI OSD/battery suppression) and integrate as a Tier 1 checkbox.

---

### ★ Mandatory Checkpoint: Public Repository & Community Beta Release Gate
**Goal:** Make the repository legally clean, beginner-friendly to install, safe for community testers, and ready to flip from **Private → Public** (recommended immediately after **Tier 0** for an early public beta, or after **Tier 1** for a feature-rich public launch — **do not wait for Tier 2**).

#### A. Legal, Copyright & Git History Scrub (Non-Negotiable Pre-Public Gate)
* [ ] **Zero Proprietary Firmware Anywhere:** Confirm **0** stock `.BIN` files, patched `.BIN` files, unpacked firmware sections, RAM/ROM dumps, or large verbatim disassemblies of OM code exist in the working tree, tags, branches, GitHub Releases, or GitHub Actions artifacts.
* [ ] **Full Git History Scrub (if Step 1.1 found any leaks):**
  1. Create a full local mirror backup before rewriting history.
  2. Run `git filter-repo` to permanently purge all prohibited paths/extensions (`*.BIN`, `*.bin`, `firmware/stock/`, `firmware/builds/`, `refs/`, raw dumps, private logs/EXIF images) across **every** commit, branch, and tag.
  3. Run `git reflog expire --expire=now --all && git gc --prune=now --aggressive`.
  4. Re-run the full `git rev-list --objects --all` verification scan and confirm **0 prohibited objects remain** across history.
  5. Force-push cleaned refs (only after user approval) and verify GitHub's network/cache/releases hold no old blobs.
* [ ] **Permanent Anti-Leak Guardrails:**
  * Harden `.gitignore` (block `*.BIN`, `*.bin`, `firmware/`, `refs/`, `sdcard_staging/`, `SD card files/`, `*.dump`, `*.rom`, `*.ORF`).
  * Add a lightweight **GitHub Actions CI check + optional pre-commit hook** that automatically fails any commit/PR containing `.BIN` files, Olympus firmware magic headers, or unapproved blobs > 500 KB.
* [ ] **License & Attribution Compliance:**
  * Add `LICENSE` (`Apache-2.0`, matching upstream `caduceus-ep7`) and `NOTICE` crediting `cakelesscoder/caduceus-ep7` ("Based on Caduceus for the Olympus PEN E-P7 by cakelesscoder"), `flatpanda/om-emu`, `androidfanman/caduceus-om3`, and `emudojo`.
  * Verify **zero** code/assets were copied from unlicensed repos (such as `azqeurio/om-c-firmware`).

#### B. Turnkey End-User Installer & Scripts (Community Standard)
Modeled directly on `caduceus-ep7` and `caduceus-om3` so non-technical photographers can install safely in under 5 minutes:
* [ ] **Cross-Platform Double-Click Launchers (Python 3.10+ only, zero heavy dependencies):**
  * `Build Caduceus (Mac).command` (with clear macOS Gatekeeper right-click → Open guidance)
  * `Build Caduceus (Windows).bat`
  * `build-caduceus-linux.sh`
  * Plus documented CLI mode (`python3 build.py --film-entry=color-wheel|art-mode|both ...`) and an interactive guided menu.
* [ ] **Interactive Entry-Point & Feature Selection:**
  * Step 1 of the interactive installer clearly asks **where to activate Film Simulations**:
    1. **Color Wheel (`Color Creator`) only** *(keeps stock Art Filters)*
    2. **Art Mode only** *(keeps stock Color Creator)*
    3. **Both Color Wheel + Art Mode**
  * Step 2 lets the user pick a preset (*Minimal / Safe*, *Full Creative*, *Creator / Video*) or toggle individual feature checkboxes.
* [ ] **Automatic Official Firmware Fetch & Verification:**
  * Checks locally (script folder / `Downloads`) first; if absent, automatically fetches official `E140` v1.1 (`OLY_E_140_...`) directly from OM Digital Solutions' update server (same flow as OM Workspace / `caduceus-ep7`).
  * Verifies exact file size and official **SHA-256** before patching; refuses any mismatched file or wrong camera body.
* [ ] **Safe Local Output & Rollback Package:**
  * Outputs a ready-to-copy folder (`SD card files/`) containing:
    * `DCOLYMP/E1409999.BIN` (patched firmware)
    * `EM10MOD/` (default `LOOKS.BIN` & support files)
    * `restore/E1409999.BIN` (untouched official 1.1 stock firmware for instant rollback)
    * `BUILD_INFO.txt` (exact selected Film Sim entry point, enabled modules, version, commit hash, and output SHA-256)
  * Offers optional guided copy to SD card and prints an explicit reminder to delete `DCOLYMP/E1409999.BIN` after flashing.

#### C. Public Documentation, Feedback Loop & Safety Disclaimers
* [ ] **`README.md` (Front Page):**
  * Prominent **Warning / Disclaimer** ("Unofficial experimental beta firmware; use at your own risk; may void warranty; no OM System firmware is distributed — patches are applied locally to official firmware fetched from OM's server").
  * Clear explanation of the **two Film Simulation entry points** (**Color Wheel** vs. **Art Mode** vs. **Both**) so users know which fits their shooting workflow.
  * Clear feature matrix (Core + selectable modules + presets) and screenshots/sample photos.
  * **"Won't Fix / Hardware Limitations" FAQ** explaining upfront why these cannot be added:
    * **PDAF & AI Subject Tracking:** CDAF-only sensor & TruePic VIII (no phase-detect pixels or TruePic X NPU).
    * **Handheld High Res Shot (HHHR):** Requires extra RAM and a secondary ARM coprocessor absent on E-M10 IV.
    * **USB Charging During Operation / Native USB UVC Webcam:** Hardware power circuit only charges when powered off; TruePic VIII has no UVC stack (recommend Clean HDMI + BLS-50 dummy battery + MS2130 dongle).
* [ ] **`docs/INSTALL.md`:** Step-by-step illustrated guide covering prerequisites (E-M10 IV on v1.1, 100% battery, Python 3), choosing your Film Sim entry point & modules, building, copying to SD, `OK + Power` flashing (steady LED → blinking LED, plus fast-blink rejection behavior), post-flash cleanup, first-use half-press (S1), and **Restore Stock Firmware**.
* [ ] **Community Feedback & Diagnostics:**
  * Provide a downloadable opt-in `DEBUG.TXT` switch + brief instructions for submitting `CADLOG.TXT` + `BUILD_INFO.txt` in GitHub Issue templates (Bug Report / Feature Feedback / Camera Compatibility Report).
  * Prepare a clean upstream status update / link for `cakelesscoder/caduceus-ep7` Issue #21 and Control Panel `E140` profile integration.

> **`[HUMAN GATE — GO PUBLIC]`:** Do **not** change repository visibility or force-push rewritten git history automatically. Present the completed Legal/Git Scrub verification report, tested launcher outputs (Mac/Win/Linux across `color-wheel`, `art-mode`, and `both`), and draft `README.md`/`INSTALL.md` for final user sign-off before the user flips the repo to Public.

---

### Tier 2 (Feature-by-Feature): Strict User Priority Order (`3 → 6 → 4 → 1 → 5 → 2`)
**Rule:** Work strictly on **one feature issue at a time**. Complete deep reverse engineering, `om-emu` verification, and real-camera sign-off (or document a clean "Not Feasible" verdict if dormant code is absent/space-prohibitive) before moving to the next priority.

| Priority | Orig Catalog # | Feature | Primary Research Focus in `E140` |
| :---: | :---: | :--- | :--- |
| **1** | **#3** | **Extended Button & Dial Customization** | Expand `Button Function` options for `Fn`/`REC` (quick Caduceus look cycling, `Live View Boost`, `Peaking`, `Magnify`) and check `Lens Fn` button support for Pro lenses + manual lens ergonomics. |
| **2** | **#6** | **Quality-of-Life (QoL) Tweaks** | (a) Lower Auto-ISO floor to ISO 100 / LOW (ISO 64); (b) Custom EXIF owner/copyright text or custom startup screen text. |
| **3** | **#4** | **Unlock Drive Mode / 2s Self-Timer / Anti-Shock in `AP` Modes (Bracketing)** | Locate the mode-lockout check that clears/disables 2s self-timer, silent shutter, and anti-shock inside `AP → Bracketing`. |
| **4** | **#1** | **In-Camera RAW → JPEG Conversion (`RAW Data Edit`)** | Investigate whether Olympus left the RAW-develop engine and playback menu item dormant behind a model flag in `E140` (huge synergy with Caduceus looks). |
| **5** | **#5** | **Live ND** | **Level A (Proven on E-P7):** Port `caduceus-ep7` v0.30 `AP → Multiple Exposure` `ND3`/`ND4` averaging (~2-stop ND). **Level B (Quick Check):** Search `E140` for dormant OM-5 / E-M5 III Live ND routines (cf. `caduceus-ep7` issue #45). |
| **6** | **#2** | **Custom Modes / MySets (or SD Quick Profiles)** | Check if dormant MySet tables exist in `E140`; if stripped, design 2–4 lightweight SD-backed shooting profiles (exposure/ISO/AF/drive + active look) triggered via shortcut or unused `SCN`/`ART` slots (documenting any conflict if `entry_art_mode` is also enabled). |

---

## 3. Kickoff Prompt for `agy`

To continue, instruct `agy`:
> `Read ROADMAP.md and continue from the GitHub tracker (#35). If the tracker or child issues are missing, create them first (Step 1.3); otherwise execute Sections 1.1 and 1.2: audit our current E140 port against upstream caduceus-ep7, audit how our Art Mode and Color Wheel film-simulation entry points can be cleanly decoupled into selectable modules (art-mode / color-wheel / both), scan git history read-only for any accidentally committed firmware binaries or dumps, calculate our remaining section-tail and RAM budget, research all tiers, and write port/docs/feature_expansion_audit.md. Stop at [HUMAN GATE 0] and present the audit summary, entry-point decoupling plan, git-hygiene status, and issue links before writing any patch code or modifying git history.`

---

## 4. Post-Release: Film-Simulation-Aware ART Indicators & Real Previews (Appended 2026-12-05)

> **Status:** proposed post-release workstream. This section is appended after Tier 2 and does **not**
> renumber or reorder any existing tier. It begins with open issue **#20** and adds the follow-on work
> requested by the project owner: **[#60](https://github.com/hessius/Caduceus-EM10IV/issues/60)** tracker, **[#61](https://github.com/hessius/Caduceus-EM10IV/issues/61)** active OSD indicator, **[#62](https://github.com/hessius/Caduceus-EM10IV/issues/62)** optional
> build-time `LOOKS.BIN` profile, and **[#63](https://github.com/hessius/Caduceus-EM10IV/issues/63)** real preview thumbnails.

### 4.1 Why this is a separate workstream

`#20` replaces the **false stock ART previews** in the ART live-view strip with numbered tiles. That is only
the first step. The strip still needs a truthful identity for the overridden filter, and the owner reports
that the shooting OSD still indicates the stock `ART n` filter. The desired end state is:

1. **#20:** numbered tiles prove the live-view atlas path is controllable.
2. **#61:** the two ART indicators show the real film simulation — **(A)** the picker/SCP badge (already
   showing initials) and **(B)** the active shooting OSD indicator (still stock per the owner): name on the
   OSD, abbreviation on the small badge if the width demands it.
3. **#62:** an optional build step reads a specific `LOOKS.BIN` and bakes the per-slot display names, so a
   pack-locked build can carry the indicators without a runtime name lookup.
4. **#63:** replace the numbered tiles with real previews rendered from the film pack, while the OSD keeps the
   name/abbreviation.

This is deliberately **post-release**: none of it is required for `v0.1.0`, and `#20` / `#63` are excluded
until camera-tested.

### 4.2 Feasibility verdict

| Piece | Verdict | Evidence / label |
|---|---|---|
| Picker / SCP / Live Control ART badges | **Already controlled** | `art_labels.s` rewrites the 50×38, 64×48, 44×32 `kind == 3` icon labels to 1–2 letter initials; `camera-tested` (#20 / Phase 4). |
| Active ART status indicator | **Feasible, medium confidence** | Static candidate `0x60d8331b` reads `object+808`, maps 0..47 through the `u16` table `0x61049680` (entries 17..47 = the 31 ART string ids `0x0a75..`), then calls the generic OSD label setter `0x60e7759f`. The existing label hooks do not cover this direct path. `analysis/guess` — needs an emulator/hardware probe. |
| Build-time `--looks-profile` | **Feasible, low risk** | The shared v3/v4 `LOOKS.BIN` already stores a 15-char ASCII name at record `+48`; the repo already has a canonical packer/validator for it. No new field, no panel fork. |
| Real previews in the `0x102` picker strip | **Feasible, low–medium risk** | `feature_art_thumbnails/patch.py` already renders 256×192 tiles and re-encodes them in place into the 43 stock JPEG slots with zero directory changes. The Control Panel has `renderLook()` and sample images for offline rendering. |
| Real previews in the live-view C3D atlas (`0x106`) | **Feasible but high risk** | The atlas repaint path is open in #20; `0x106` is intentionally untouched. Runtime repaint keeps the safety rule, while a build-time `0x106` patch would need an explicit safety re-review. The section-tail budget is tight (Section 7: 748 B used, leaving 116 B in the 864 B placement budget). |

**Bottom line:** yes, this is possible. The only genuine unknown is whether the active ART indicator can accept
runtime text without a `0x101` string-table edit. The look data, the pack format, and the `0x102` preview
encoder are already available; the live-view preview storage is the expensive part.

### 4.3 Step 0 — #20 (existing first step)

- [ ] Finish the numbered-tile atlas repaint and get it **`camera-tested`**.
- [ ] Keep the current `0x100`-only release fallback (no `0x102`) until that test passes.
- [ ] Record the runtime atlas geometry, guard values, and sprite mapping in `port/docs/address_map.md`.

**Gate:** #61 can start in parallel (it does not depend on the atlas), but **#63 must not start** until #20 is
camera-tested.

### 4.4 Step 1 — `#61`: control the active ART indicator and show the look name

- [ ] Prove which indicator is still stock with a focused emulator trace or one-shot diagnostic.
- [ ] Hook the ART-specific path and substitute the `LOOKS.BIN` name/abbreviation for active slots; replay
      the stock `ART n` text for unassigned slots or a missing/corrupt pack.
- [ ] Reuse the existing `P_LOOKS_PTR` heap name (`looks_ptr + 112 + (slot << 6)`) so no new RAM or pack
      format is needed.
- [ ] Keep the current `kind == 3` initials badges unchanged; document both indicators in `README.md`.

**Fallback if runtime text substitution fails:** add the optional build-time name table from #62 or patch the
`0x101` ART strings. Do not ship a build that loses the stock fallback.

**Budget:** ~120–250 B of code, zero heap allocation. Section 9 has ~404 B free after the current labels;
Section 6 has 632 B if the debug/version modules are disabled. Section 7 is effectively full with the atlas
painter.

### 4.5 Step 2 — `#62`: optional build-time `--looks-profile`

- [ ] Add `--looks-profile <LOOKS.BIN>` to the builder and installer (ART-mode / both only).
- [ ] Validate the shared v3/v4 format and refuse corrupt / wrong-body / wrong-firmware files loudly.
- [ ] Derive a display name (existing `+48` field, ≤ 15 chars) and a deterministic 1–2 letter abbreviation.
- [ ] Emit a compact read-only table (or a `0x101` string patch only if #61 proves runtime text impossible).
- [ ] Record the pack SHA-256 and per-slot names in `BUILD_INFO.txt`.
- [ ] A build without the option stays byte-identical to the current build.

**Budget:** a full 31 × (16 B name + 2 B abbrev) table is 558 B and does not fit Section 9 alongside the
current labels. Prefer runtime names from the loaded pack, or store only abbreviations (62 B), or land #51’s
dynamic allocator first.

### 4.6 Step 3 — `#63`: real previews from the film pack

- [ ] Render deterministic 256×192 previews offline with the Control Panel `renderLook()` + a fixed sample.
- [ ] Replace the numbered tiles in the `0x102` picker strip first; keep the stock JPEG header/encoder and
      zero directory changes.
- [ ] For the live-view atlas, choose and document **one** path:
      - **B (default):** runtime repaint from a compact preview payload; `0x106` stays untouched.
      - **A:** build-time `0x106` atlas patch; only after explicit owner safety approval.
      - **C:** parameter-derived swatch if a real image is not affordable.
- [ ] Keep the OSD name/abbreviation visible while previews are enabled.
- [ ] Make the preview module opt-in and exclude it from the default release until camera-tested.

**Budget:** the current atlas painter already uses 748 B of the 864 B Section 7 placement budget; a real
preview payload cannot live in the ~7.8 KB section tails. Path B needs a compact RLE payload or a new `0x102` resource with a restore
story; Path A needs a large `0x106` change and a separate safety decision.

### 4.7 Dependencies, risks, and gates

- **Dependencies:** #20 → #63; #61 → #63 for the retained name; #62 is optional for #61 and useful for #63’s
  preview manifest. #51 (dynamic section-tail placement) becomes relevant if more than one of these modules is
  enabled in the same build.
- **Hard constraints:** no new `LOOKS.BIN` field; no Control Panel fork; no bootloader/updater changes; no
  inter-section-gap placement; no `0x106` edit without explicit approval.
- **Main risks:** the active indicator may be a bitmap or a shared OSD field rather than a normal label; the
  `0x101` string edit is multi-language and needs a restore story; the live-view atlas preview is the largest
  storage and safety risk; preview fidelity depends on the offline renderer matching the camera pipeline.
- **Gates:** #61 and #62 → emulator regression + one hardware build; #63 → #20 camera-tested first, then its
  own hardware gate. Any `0x106` proposal requires a separate review before it is even prototyped.

### 4.8 Definition of done for the workstream

- [ ] With a named pack, the active ART OSD indicator and the badge show the real look identity.
- [ ] The thumbnail strip shows numbered tiles or real look previews — never the old stock preview for an
      overridden slot.
- [ ] No pack / unassigned slot / corrupt pack = 100% stock UI.
- [ ] `BUILD_INFO.txt` records the pack and the chosen display mode.
- [ ] Emulator matrix and real-camera tests are recorded with the required status labels.
- [ ] `README.md`, `docs/LOOKS.md`, and release notes describe the optional profile and previews.

---

## 5. Cross-Fork Atlas Expansion & Diagnostics Track (Appended 2026-12-15)

> **Source:** Audit of [`xulfr/om-firmware-atlas`](https://github.com/xulfr/om-firmware-atlas) and upstream forks (`caduceus-ep7` v0.37, `caduceus-om3` v0.41.1 / v0.41.1-sd, `omkit` v0.3.0, `em1-iii-mod-builder` 1.32, `em5-iii-notes`, `epm2mod` v2026.12.11, `fenykl`, `fovea`, `phocean-ep7`). Clean-room rule applies: zero code/assets copied from unlicensed repos (`db-firmware` / `om-c-firmware`).
> **Tracking:** GitHub [#35](https://github.com/hessius/Caduceus-EM10IV/issues/35) and new issues **#142–#148** (plus scope updates on **#40, #41, #42, #43, #45, #48, #109**).

### 5.1 Immediate Diagnostics Priority (Before Tier 1.5 / Tier 2)

- [ ] **#142 — `[Infra | Immediate]` Crash Record Dump (`EM10MOD/CRASH.BIN`):** Port `caduceus-ep7` v0.33 `patches/crash_log/` (`cl_nmi` + `cl_first`) + `e140_crash.py` decoder so hardware faults, freezes, and bootloops leave a post-mortem register/stack/history dump on the SD card. Runs immediately to accelerate every subsequent hardware test.

### 5.2 Tier 1 Addition (Video Unlocks)

- [ ] **#143 — Longer Video Recording Limit (29:59 → 9 hours):** Data-only edit around `rec_limit` (`0x603274b0`, `FACTS.md`); 0 early gates.

### 5.3 New Tier 1.5 — Creative Polish & E-P7 v0.37 Sibling Unlocks (Target `v0.6.0`)

High-ROI, low-risk features requiring 0–1 early gates (reusing `feature_halation_cpu`, `#119` spare ART popup slots, and `feature_min_ss` menu-table injection):

- [ ] **#144 — Photo Borders (`White +1..+5` / `Black -1..-5` JPEG frames + optional LV preview):** Port `caduceus-om3`'s `bd_run` inside our existing CPU YCbCr `0x0c02` pass (`feature_halation_cpu`) with one ART submenu row (`0xF5F1` free slot); RAW untouched, 0 early gates. Phase 2: live-view frame band preview.
- [ ] **#145 — E-P7 v0.37 Dormant Settings Pack (Batch):** Port `caduceus-ep7` PRs #77–#82 (`Spot Metering at AF Target`, `Full Peaking Page` [Intensity + Brightness Adj], `Lens Info Settings` manual-lens EXIF, `Focus Ring Direction`, `EV Step & ISO Step`). All five UTF-16 string sets confirmed in stock E140 `0x101` (`analysis/guess`).
- [ ] **#146 — Per-Look Noise Filter Row in ART Submenu:** `Look / Off / Low / Std / Camera` override for ART film-sim stills, mirroring `feature_sharp_off` (#119).

### 5.4 Strategic Infrastructure Track (Post-`v0.5.0`)

- [ ] **#147 — `[Infra | Research]` SD-Card Code Loader ("Flash Once, Load `CADUCEUS.BIN` from Card"):** Research & prototype a ~1 KB one-time flashed loader (modeled on `OMKit` and `caduceus-om3` `v0.41.1-sd` PR #149/#151). Updates become SD file copies, no card / hold `OK` boots 100% stock, and early-tail gate space limits (`#51`) are eliminated. Keep the traditional flashed build supported alongside it.

### 5.5 Existing Issue Scope Upgrades (No Renumbering)

- **#40 (Public Release Checkpoint):** Add zero-dependency (`numpy`-free) `--from-edits` installer cleanup (ref: `caduceus-om3` PR #138).
- **#41 (Tier 2.1 Button & Dial):** Add front-dial ISO/Flash Comp, M-mode manual-lens free dial (`phocean-ep7` / `caduceus-ep7`), optional Dial Swap (`caduceus-om3`), and `Preset MF` / Snap Focus (`epm2mod`; 6 `Preset MF` strings found in E140 `0x101`, `analysis/guess`).
- **#42 (Tier 2.2 QoL):** Add EXIF Film Name (& optional recipe) tagging (`caduceus-om3` / `fovea` / `epm2mod`), ISO-Auto Upper Limit up to 25600, and `_` in Edit Filename (`em1-iii-mod-builder`).
- **#43 & #48 (Bracketing):** Adopt `caduceus-ep7` v0.37 PRs #83/#84 blueprint (full AE BKT + 15-frame any-lens Focus BKT directly in P/A/S/M; 243 `AE BKT` and 102 `Focus BKT` strings in E140 `0x101`, `analysis/guess`).
- **#45 (Tier 2.5 Live ND):** Expand primary research path to `caduceus-ep7` v0.37 PR #75 (**80 MP Tripod High Res Shot + Computational ND2/ND4/ND8 20 MP / 14-bit RAW** via `HIGHRES.BIN` on E140's dormant High Res sequencer + 5-axis IBIS).
- **#109 (Halation Tint Palette):** Add **Halation Radius** (CPU box-blur parameter in `feature_halation_cpu`) as a companion enhancement while keeping `LOOKS.BIN` v4 compatibility.

### 5.6 New Tier 3 — Shooting Aids & Experimental Research

- [ ] **#148 — `[Tier 3 | Research]` Shooting Aids & HUD Enhancements:** Time-boxed feasibility recon for Enhanced Focus Peaking modes (half-press / auto-restore, `caduceus-om3` PR #132), Centre Lines in Displayed Grid (`Cross` & `Ticks`), live-view Focus Distance / DoF / numeric Battery % (`fenykl` / `fovea`), `5:4` & `2:1` aspect ratios (after `#38` XPan is `camera-tested`), and dormant `Pro Capture` check (24 strings in E140 `0x101`, `analysis/guess`; discard if engine stripped or DRAM-starved).

### 5.7 Explicitly Deferred / Discarded from Cross-Fork Audit

- **Discarded:** Forking LookLab / own web editor (stay on upstream Control Panel `#25`), RAW-stage DSP bloom/halation/lenses (`OMKit`, TruePic IX), Focus Stacking with any lens (no stacking compositor on E140), Handheld High Res / Live GND / Subject Detection / SH2 bursts / USB UVC webcam / Open Gate video (hardware/SoC-blocked or unproven), Film Rolls mode (pulled on OM-3 for rework), Doom / pixel-art modes.
- **Deferred (only on user request):** Separate `MOVIE.BIN` / `AP.BIN` colour editors, JPEG-only look mode, Digital TC 3×, menu accent colour, Disable IBIS toggle, non-English Caduceus UI translations.
