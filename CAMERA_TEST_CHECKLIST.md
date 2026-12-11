# Camera Test Checklist — Caduceus E-M10 Mark IV v0.3.0 (Split Tone + ART UX)

**Build:** `v0.3.0`, `full-ux` entry point (ART + Color Wheel), firmware string `0.3`  
**Flash artifact:** `dist/v0.3.0/DCOLYMP/E1409999.BIN`  
**SHA-256:** `27ac1248183ac4cbdeacd1af3c8f68d01bc9ee8b2a03746099e6274a961e3e33`  
**LOOKS.BIN (32-look starter pack):** `dist/v0.3.0/EM10MOD/LOOKS.BIN` — `2ccf30a0a7ce9028708404bf38a3de3f6f315597c8d8b2cade82ebd222179b86`  
**Stock restore:** `dist/v0.3.0/restore/E1409999.BIN` — `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`  
**Build commit:** `617b05f6b3a94650eb94bf9f1f3175e7a5ad6013`  
**Edits JSON:** `port/releases/v0.3.0/edits.json` (277 spans)  
**Modules:** `safety_step3_text`, `feature_sd_loader`, `feature_caduceus`, `feature_gamma`, `feature_lcd_tint`, `feature_sec6_ext`, `feature_art_atlas`, `feature_art_ux`, `feature_grain`, `feature_halation`, `feature_halation_cpu`  
**Verification Status:** `emulator-only` at HEAD (`test_em10iv_emu.mjs` → ALL PASSED). The pre-guard build `c3cf266` was `camera-tested` PASS; HEAD's sidebar-guard revert and the 0.3 version string still need this camera run.

---

## ⚠️ Hardware Safety Ladder (Mandatory — Do Not Skip)

| Step | Action | Verification |
|------|--------|--------------|
| 1 | **Official Stock Update** — Confirm camera is on v1.1 | Menu → Setup → Firmware Version = 1.1 |
| 2 | **Stock Restore Round-Trip** — Flash official `E140` v1.1 via `OK + Power` with untouched stock | Camera boots, version shows 1.1, all functions work |
| 3 | **Harmless Version String + Restore** — Flash `C0.1` / `Caduceus` version string edit | Version shows `C0.1` or `Caduceus`, then restore to stock |
| 4 | **Harmless Data Edit** — Flash reversible non-critical config/UI table edit | Edit visible, restore works |
| 5 | **Verified Section-Tail Code Cave + No-Op Hook** — Flash section-tail hook that does nothing | Camera boots, hook executes (verified via log), restore works |
| 6 | **MVP Film Simulations** — Flash this build (`v0.3.0`, `full-ux`) | **THIS BUILD** — Proceed only after Steps 1–5 pass |

> **Pre-Flight (Before EVERY Step):**
> - Battery **100% charged**
> - Dedicated **Stock Restore SD card** prepared & labeled with untouched official `E140` v1.1 in `DCOLYMP/`
> - Never power off / open battery door / remove SD while status LED is **solid/steady** — wait for **blinking**
> - After flash completes, **delete `DCOLYMP/*.BIN`** from the active shooting SD card

---

## 📦 Flash Procedure for This Build

1. Copy `dist/v0.3.0/DCOLYMP/E1409999.BIN` → SD card at `DCOLYMP/E1409999.BIN`
2. Copy `dist/v0.3.0/EM10MOD/LOOKS.BIN` → SD card at `EM10MOD/LOOKS.BIN`
3. Insert SD card, power off camera
4. Hold `OK` + press `Power` → release both when LED blinks
5. Wait for update to complete (LED blinks steadily)
6. Power off, remove SD card, delete `DCOLYMP/E1409999.BIN` from SD
7. Reinsert SD card, power on
8. Setup → Firmware Version should read **`0.3`**

Keep `dist/v0.3.0/restore/E1409999.BIN` on the computer for the undo step.

---

## ✅ Functional Tests (Run In Order)

### 1. Basic Boot & Menu Navigation
- [ ] Camera powers on normally, no error messages
- [ ] Main menu accessible, all tabs present
- [ ] Status LED behavior normal (blinks on activity, solid only during write)

### 2. SD Loader & LOOKS.BIN
- [ ] `EM10MOD/LOOKS.BIN` (32-look starter pack) is detected on boot
- [ ] Check `EM10MOD/CADLOG.TXT` if debug logging is enabled
- [ ] No "File Error" or "Cannot Read" messages

### 3. Film Simulation Entry Points
- [ ] **Color Creator** (Color Wheel) lists the 32 starter looks
- [ ] **ART** mode lists the film-sim names/initials in the ART picker and sidebar
- [ ] Select a look → confirms "Set" / "Apply"
- [ ] Switching between ART and Color Creator keeps the selected look

### 3b. Color Creator Grain-3 Crash Regression (required — was the v0.3.0 blocker)
> This build disables the per-look grain texture for **Color Creator + `grain: 3`** looks only
> (HP5 Plus, Tri-X 400, Delta 3200). The previous build crashed the camera after the shutter on
> these looks. Grain 1/2 in Color Creator and all ART grain remain enabled.
- [ ] **Color Creator + P** → select **HP5 Plus** (hue 20) → shoot **several** shots → JPEG **and** ORF saved, preview keeps the look, **no black screen / crash**
- [ ] Repeat for **Tri-X 400** and **Delta 3200** (the other `grain: 3` looks)
- [ ] Switch to a `grain: 1/2` look (e.g. Portra 400 / Superia) in CC → shoot → still works, grain visible (subtle)
- [ ] **ART mode** → a `grain: 3` look → shoot → grain texture still applied (ART grain unchanged)

### 4. Split Tone Controls (new in v0.3.0)
Location: **ART mode → Picture Mode → right** (the four split rows are the last four rows of the ART submenu).

| Control | Page-fixed SID | Values |
|---------|----------------|--------|
| **Shadow Tint** | 887 | Look / Off / Orange (preset 0) / Green (preset 1) / Blue (preset 2) |
| **Shadow Amount** | 462 | Look / Off / Low / Med / High |
| **Highlight Tint** | 888 | Look / Off / Orange (preset 0) / Green (preset 1) / Blue (preset 2) |
| **Highlight Amount** | 464 | Look / Off / Low / Med / High |

> **Important:** each row's popup page is fixed to the SID above. Do not expect the
> tint list to contain all 12 hues on-camera; only the three build presets are exposed.
> Full hue control remains available in `LOOKS.BIN` / the Control Panel.

**Emulator split-word matrix** (internal check; the camera equivalent is "does the image
change and does the slider read back correctly?"):

| Shadow Tint | Shadow Amt | Highlight Tint | Highlight Amt | Expected split word |
|-------------|------------|----------------|---------------|---------------------|
| Look | Look | Look | Look | `0x5158` (look's built-in split) |
| Orange (preset 0) | High | Look | Look | `0x5151` (Orange +5 / look highlight) |
| Off | any | Look | Look | `0x5100` (shadow = 0) |
| Look | Look | Green (preset 1) | Med | `0x3A00` (Green +3 highlight) |
| Off | Off | Off | Off | `0x0000` |

**On-camera checks:**
- [ ] Shadow Tint / Amount visibly change the shadow colour/strength in live view
- [ ] Highlight Tint / Amount visibly change the highlight colour/strength
- [ ] All four rows display the selected value after leaving and re-entering the menu
- [ ] Values persist when switching to another ART filter and back
- [ ] A test JPEG matches the live-view split (shoot the same scene before/after)

### 5. ART UX Sliders (Grain / Halation / Halo Color)
- [ ] ART sidebar shows the extra rows: **Grain** (sid 461), **Halation** (sid 463), **Halo Color** (sid 889)
- [ ] Each slider offers Look / Off / Low / Med / High
- [ ] Changing Grain / Halation / Halo Color changes the live image and the JPEG
- [ ] "Off" suppresses the look's built-in grain/halation

### 6. Base Curve Selection
- [ ] Select a look with `curve: "pop"` / `"flat"` / `"log"` etc.
- [ ] Verify gamma curve changes (shadows lift / highlights compress per curve)
- [ ] Switch to `curve: "standard"` → reverts to stock curve

### 7. LCD Tint
- [ ] Color Creator → LCD Tint submenu
- [ ] Adjust R/G/B sliders; live-view colour shifts accordingly

### 8. Persistence Across Power Cycle
- [ ] Set split tone + ART sliders to non-default values
- [ ] Power off → power on
- [ ] Verify all settings retained

### 9. #114 Boot-Loop Stress Test (required for this build)
The broken `sd_state` guards from `e34b0ad`/`74c3f75` were reverted in `a3835c6` because
they corrupted `a0` (emulator fault at `0x60d5e8a6`). This build makes the stock
`SETTINGS_MGR` / `SB_VIEWER_INIT` calls unconditionally. Verify the original #114 symptom
does not return:

- [ ] **P mode, LOOKS.BIN present:** 10 cold power-ons; camera always reaches live view
- [ ] **P mode, no LOOKS.BIN:** 10 cold power-ons; camera always reaches live view
- [ ] **P mode, no SD card:** 5 cold power-ons; camera always reaches live view
- [ ] **No SD card:** open the ART menu / sidebar and move through the rows; no freeze or reboot
- [ ] **ART mode:** enter/leave the ART menu 10× with LOOKS.BIN; no freeze
- [ ] Record any boot loop: mode, card state, number of occurrences

### 10. Revert to Stock
- [ ] Flash `dist/v0.3.0/restore/E1409999.BIN` (copy to `DCOLYMP/E1409999.BIN`) via `OK + Power`
- [ ] Camera boots to stock v1.1
- [ ] All custom looks gone, UI back to stock

---

## 📝 Logging & Evidence Collection

| Artifact | Location | Required |
|----------|----------|----------|
| `CADLOG.TXT` | `EM10MOD/CADLOG.TXT` on SD | Yes — loader debug output |
| Test photos | Camera SD / computer | Yes — at least 3 per split-tone combo, LV vs JPEG |
| Video of UI navigation | Phone / camera | Recommended |
| `SHA256SUMS.txt` verification | `sha256sum -c dist/v0.3.0/SHA256SUMS.txt` | Yes — before flash |

---

## 🚨 Known Limitations / Emulator-Only Verified

| Feature | Status | Notes |
|---------|--------|-------|
| Split-tone defaults + four sliders | `camera-tested` at `c3cf266`; `emulator-only` at HEAD | HEAD only changed the sidebar guard (reverted) and the version string |
| Split-tone override in emulator | `emulator-only` | `verify_split_ui.mjs` drives the page-fixed sids 887/462/888/464 |
| Section 6 extended RAM curves | `emulator-only` | Bend verified in `om-emu`; not re-verified on camera at HEAD |
| 32-look starter pack | `emulator-only` | Built & packed; UI listing verified in `om-emu` |
| #114 intermittent P-mode boot loop | **OPEN** | Not fixed by the reverted guard; the stress test above is the evidence run |
| Color Creator grain level 3 | `emulator-only` fix | CC + `grain: 3` GF texture disabled (crash); needs §3b camera re-test |
| IR swap | not in this build | `feature_ir_swap` is not part of `full-ux` |

---

## 📞 Escalation

If **any** of the following occur, **STOP** and restore stock immediately:
- Camera fails to boot / shows "System Error" / freezes
- Status LED stays solid > 30 seconds during/after flash
- Split tone UI shows garbled values or crashes menu
- JPG output corrupted (green/magenta tint, banding, artifacts)
- Settings not retained after power cycle

**Restore procedure:** Insert Stock Restore SD card → `OK + Power` → wait for blink → power off → delete `.BIN` → verify stock v1.1.

---

## 📋 Sign-Off

| Test | Pass/Fail | Notes |
|------|-----------|-------|
| Basic boot |  |  |
| SD loader / 32 looks |  |  |
| Color Creator + ART entry points |  |  |
| CC grain-3 crash regression (§3b) |  |  |
| Split tone readout + image (4 sliders) |  |  |
| ART Grain / Halation / Halo Color |  |  |
| Base curve |  |  |
| LCD tint |  |  |
| Persistence |  |  |
| #114 boot-loop stress (P / no-LOOKS / no-card) |  |  |
| Stock restore |  |  |

**Tester:** ___________________  **Date:** ___________

**Firmware SHA-256:** `27ac1248183ac4cbdeacd1af3c8f68d01bc9ee8b2a03746099e6274a961e3e33`
