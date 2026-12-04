# Agent Execution Plan (Follow-On Module): Clean HDMI & Webcam Mode for Olympus OM-D E-M10 Mark IV (`E140`)

> **AUDIENCE:** Antigravity CLI (`agy`) — Autonomous Engineering Agent  
> **PREREQUISITE:** Complete Phases 0–4 of `PROJECT_PLAN.md` (workspace, `AGENTS.md`, `om-emu` harness, `port/docs/space_audit.md`, and proven `E140` real-camera flashing/restore loop).  
> **TARGET HARDWARE:** Olympus OM-D E-M10 Mark IV (`E140`, official firmware `v1.1`, TruePic VIII / MN10300 AM33)  
> **PRIMARY GOAL:** Unlock true **Clean HDMI output** (no battery icon, shooting HUD, or AF box overlays on the Micro-HDMI feed) compatible with live **Caduceus film simulations**, turning the E-M10 Mark IV into a driverless 1080p60 plug-and-play USB webcam when paired with an inexpensive HDMI-to-USB UVC capture dongle.

---

## 0. Autonomous Execution Protocol & Inherited Guardrails

This module runs inside the existing `E140` Caduceus workspace and strictly inherits **all rules in `AGENTS.md`**, including:
* Immutable `firmware/stock/` `E140` v1.1 binary.
* **Section Tails Only — NEVER Inter-Section Gaps** (all new code/data verified against `port/docs/space_audit.md`).
* Zero bootloader/updater modifications.
* Modular, composable patch architecture under `port/patches/clean_hdmi/` so Clean HDMI can be built **standalone** (for isolated verification) or **combined with Caduceus film simulations**.
* Deterministic builds with `SHA256SUMS`, byte-diff audits, and two mandatory stops:
  * **`[HUMAN GATE H-A]`** (End of Phase H1): Approve the exact Clean HDMI mechanism (Stock Record Mode unlock vs. Direct HDMI OSD/Battery Suppression) before writing code.
  * **`[HUMAN GATE H-B]`** (End of Phase H2): Approve emulator verification + binary audit before flashing to the real camera.

---

## 1. Key Reference Starting Points

Before disassembling from scratch, mine the already-cloned reference repositories in `refs/`:

| Source | Path / Target | What to Extract |
| :--- | :--- | :--- |
| **Upstream Caduceus (`E142` E-P7)** | `refs/caduceus-ep7/docs/VIDEO_HIDDEN.md` (§1 & HDMI/Video sections) | Documents that TruePic VIII firmware already contains the stock **HDMI Record Mode** (`sid 1276` on E-P7), along with **multiple feature gates** that hide or bypass it on consumer bodies, plus notes on HDMI overlay suppression (battery icon removal). |
| **Upstream Caduceus (`E142`)** | `refs/caduceus-ep7/` menu/config/OSD patch files & `docs/PORT_EM10IV.md` | Shows how menu visibility flags, feature-gate tables, and OSD draw hooks are structured on TruePic VIII (`E142` shares ~47% direct signature overlap with `E140`). |
| **E-M1 Mark II Fork (PR #44)** | `refs/caduceus-em1ii/` | E-M1 Mark II natively supports Clean HDMI (`HDMI Output → Output Mode → Record Mode`) on TruePic VIII. Compare its HDMI menu/record-mode dispatch against `E140` to identify missing gates or flags. |
| **Existing `E140` Audit Docs** | `port/docs/space_audit.md`, `port/docs/address_map.md` | Reuse proven section tails, `gapprobe`-verified RAM, and verified MN10300 toolchain. |

---

## 2. Phased Execution Plan

### Phase H0: Research & HDMI Subsystem Mapping (`E140` v1.1)
**Objective:** Map how `E140` handles HDMI output, menu gating, OSD drawing, and live-view sleep timers.

- [ ] **H0.1 Study Upstream HDMI Findings:**
  - Read `refs/caduceus-ep7/docs/VIDEO_HIDDEN.md` (especially §1 on Clean HDMI / `sid 1276`) and inspect any related issues/PRs or patch files in `refs/caduceus-ep7/` and `refs/caduceus-em1ii/`.
  - Summarize every known gate (menu visibility gate, capability/model-ID flag, HDMI output mode selector, OSD draw path) in `port/docs/clean_hdmi_research.md`.
- [ ] **H0.2 Locate `E140` HDMI Record Mode & Feature Gates:**
  - Port the `E142` (`sid 1276` / HDMI Record Mode) addresses to `E140` using `port_sigmatch.py`, instruction-shape matching, string/menu-ID xrefs (e.g., `HDMI`, `1080p`, `HDMI Control`), and MN10300 disassembly.
  - Trace **all** upstream and downstream callers of the HDMI Output Mode state so no hidden secondary gate (model capability table, runtime clamp, or menu gray-out check) is missed.
- [ ] **H0.3 Map HDMI OSD & Overlay Draw Paths (Fallback & Complement):**
  - Locate the routines responsible for compositing the **battery icon**, shooting info HUD, and **AF/face-detect frames** onto the HDMI framebuffer/plane when `INFO` is cycled to the cleanest stock view.
  - Determine whether the HDMI output plane uses a separate OSD layer bit/register or shared UI draw calls that check an HDMI-connected flag.
- [ ] **H0.4 Map Webcam Ergonomics (Sleep / Auto-Power-Off & Film Sim Pipeline):**
  - Check whether `E140` already allows `Sleep: Off` and `Auto Power Off: Off` in stock menus while HDMI is connected, or if a firmware timeout still forces standby during long video calls.
  - Verify that the Caduceus 3×3 color matrix / tone curve hook runs on the **live-view pipeline feeding HDMI out**, not only on still-JPEG capture.

---

### Phase H1: Architecture Selection & Design
**Objective:** Choose the cleanest, lowest-risk patch strategy for Clean HDMI on `E140`.

- [ ] **H1.1 Evaluate Implementation Tracks** in `port/docs/clean_hdmi_architecture.md`:
  - **Track A — Native HDMI Record Mode Unlock (Preferred if all gates are cleanly reachable):**
    - Unlock the dormant stock **HDMI Output → Output Mode → Record Mode** setting (mirroring `E-M1 II` / `E-M5 III` behavior) by patching only the identified capability/menu gates.
    - *Pros:* Uses Olympus's own Clean HDMI pipeline, preserves normal menus when you press `MENU` (or keeps them on the LCD), and stays toggleable in-camera without reflashing.
  - **Track B — Direct HDMI OSD / Battery Icon Suppression (Fallback or Toggleable Option):**
    - Patch the HDMI OSD compositor / battery-icon draw routine so that cycling `INFO` to the minimal view suppresses **100% of overlays** (including the battery icon and AF box) on the HDMI feed.
    - *Pros:* Minimal code footprint; works even if native Record Mode hardware paths were partially stripped on `E140`.
  - **Track C — Optional Webcam Quality-of-Life Tweaks:**
    - Disable any forced HDMI live-view idle timeout if discovered in Step H0.4.
    - Document optimal in-camera settings for webcam use (Movie mode vs. P/A mode, 1080p60 output, C-AF + Face Priority without green box on HDMI, Caduceus look active).
- [ ] **H1.2 Define Composable Build Targets:**
  - Extend `port/scripts/build_em10iv.py` to support feature flags:
    - `--clean-hdmi-only` (isolated test build against stock `E140` v1.1)
    - `--caduceus --clean-hdmi` (combined build with Film Simulations + Clean HDMI)
- [ ] **[HUMAN GATE H-A]:** Present `port/docs/clean_hdmi_research.md` and `port/docs/clean_hdmi_architecture.md` to the user. Wait for explicit sign-off on Track A vs. Track B (and any Track C tweaks) before coding.

---

### Phase H2: Implementation & Emulator Verification (`om-emu`)
**Objective:** Implement the approved Clean HDMI patch and verify menu/state/OSD behavior cleanly in `om-emu`.

- [ ] **H2.1 Implement Modular Patch (`port/patches/clean_hdmi/`):**
  - Keep all injected trampoline code (if any is needed beyond simple gate flips) strictly inside proven **section tails** from `port/docs/space_audit.md`.
  - Ensure zero conflicts with Caduceus patch addresses or RAM buffers.
- [ ] **H2.2 Emulator Verification (`om-emu`):**
  - **Isolated test (`--clean-hdmi-only`):** Verify clean boot, navigating `MENU` → HDMI settings (confirming Record Mode appears and persists across reboot if Track A), simulating HDMI-connected state/registers if supported by `om-emu`, cycling `INFO`, and verifying normal S1/S2 still capture and movie recording remain unaffected.
  - **Combined test (`--caduceus --clean-hdmi`):** Run the full Phase 3 Caduceus regression suite with Clean HDMI enabled to prove zero regressions in `LOOKS.BIN` loading, Color Creator look switching, or shutter capture.
- [ ] **H2.3 Build & Binary Audit:**
  - Generate `firmware/builds/clean_hdmi_only/DCOLYMP/E1409999.BIN`, `firmware/builds/caduceus_plus_hdmi/DCOLYMP/E1409999.BIN`, and updated `SHA256SUMS`.
  - Run the automated byte-diff & section-tail audit (`port/docs/test_logs/clean_hdmi_binary_audit.md`) proving 0 bootloader changes and 0 bytes in inter-section gaps.
- [ ] **[HUMAN GATE H-B]:** Present emulator test results, diff audit, and `SHA256SUMS` to the user before any hardware flashing.

---

### Phase H3: Real-Camera HDMI & Webcam Verification
**Objective:** Verify clean video output, Caduceus look rendering, thermal stability, and continuous power on the real E-M10 Mark IV.

> **Hardware Reminder:** Battery at 100%, Stock Restore SD card ready, never power off while LED is solid, delete `.BIN` from active SD card after flashing.

- [ ] **H3.1 Stage 1 — Isolated Clean HDMI Flash Test:**
  - Flash `clean_hdmi_only`, connect Micro-HDMI to a monitor or USB capture dongle, and verify:
    1. Output resolution & frame rate (`1920×1080` @ 60p/50p/30p).
    2. **Zero overlays** on the HDMI feed (no battery icon, no exposure bar, no AF/face box, no audio meter).
    3. Toggling back to normal HDMI playback/menu mode works cleanly.
- [ ] **H3.2 Stage 2 — Combined Caduceus + Clean HDMI Test:**
  - Flash `caduceus_plus_hdmi`, select a high-contrast Caduceus film simulation (e.g., Monochrome or warm film look), and confirm the **film simulation appears live on the HDMI webcam feed**.
  - Test switching looks while HDMI is live to ensure no signal drop or freeze.
- [ ] **H3.3 Stage 3 — 60-Minute Webcam Soak Test:**
  - Run the camera continuously on a **BLS-50 dummy battery** into OBS / Zoom / Google Meet for 60 minutes.
  - Confirm: no sleep/power-off interruption, no overheating warning at 1080p live view (note: live view without internal SD recording runs significantly cooler than internal 4K recording), and clean AF tracking without box overlays.
  - Log all results in `port/docs/test_logs/phaseH3_hardware.md`.

---

## 3. Companion Hardware & Host Setup Guide (For the User)

Because Clean HDMI outputs a standard video signal over Micro-HDMI, you need a few inexpensive accessories to complete a reliable desk webcam setup:

1. **Continuous Power (Mandatory for calls >45–60 min):**
   * The E-M10 Mark IV's Micro-USB port **only charges while powered off**.
   * Get a **BLS-50 dummy battery (DC coupler)** with a regulated **USB-C PD (9V/12V → 8.4V)** or wall AC adapter.
2. **Micro-HDMI Cable:**
   * A thin, flexible **Micro-HDMI (Type D) to Full HDMI (Type A)** cable (1.5–2m) to avoid putting mechanical strain on the camera's Micro-HDMI port.
3. **USB HDMI Capture Dongle (Driverless UVC):**
   * Look for a **MacroSilicon MS2130-based USB 3.0 HDMI capture dongle** (~$15–$25; true 1080p60 uncompressed YUY2/NV12, zero drivers needed on macOS/Windows/Linux) or an Elgato Cam Link 4K. *(Avoid the ultra-cheap $8 USB 2.0 MS2109 dongles if you want smooth 1080p60—they max out at 1080p30 MJPEG.)*
4. **Host Software:**
   * Appears natively as a standard **UVC USB Camera** in macOS, Windows, and Linux—works directly in Zoom, Teams, Google Meet, Slack, and OBS with **no Olympus drivers required**.

---

## 4. Kickoff Instructions for `agy` (When Ready)

Once your Caduceus film simulation MVP is working on your E-M10 Mark IV, start this module by instructing `agy`:
> `Read clean_hdmi_em10iv_plan.md and begin executing from Phase H0 inside the existing E140 workspace, strictly following AGENTS.md and stopping at [HUMAN GATE H-A].`