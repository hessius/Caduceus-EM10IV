# Camera Test Checklist — Caduceus E-M10 Mark IV v0.3.0 (Split Tone + ART Sliders)

**Build:** `caduceus_both_full_ux` → `firmware/builds/caduceus_both_full_ux/E140_caduceus_both_full_ux.pkg.bin`  
**SHA-256:** `3d509d8805424a8c1b3995ed885d1fa9e9f9ed7a9a3bf52c4725f3f44c841139`  
**Edits JSON:** `firmware/builds/caduceus_both_full_ux/edits.json`  
**Modules:** `safety_step3_text`, `feature_sd_loader`, `feature_caduceus`, `feature_gamma`, `feature_lcd_tint`, `feature_sec6_ext`, `feature_art_atlas`, `feature_art_ux`, `feature_grain`, `feature_halation`, `feature_halation_cpu`  
**Verification Status:** `emulator-only` (basic boot & split tone defaults pass in `om-emu`; override via UI sliders = `analysis/guess`)

---

## ⚠️ Hardware Safety Ladder (Mandatory — Do Not Skip)

| Step | Action | Verification |
|------|--------|--------------|
| 1 | **Official Stock Update** — Confirm camera is on v1.1 | Menu → Setup → Firmware Version = 1.1 |
| 2 | **Stock Restore Round-Trip** — Flash official `E140` v1.1 via `OK + Power` with untouched stock | Camera boots, version shows 1.1, all functions work |
| 3 | **Harmless Version String + Restore** — Flash `C0.1` / `Caduceus` version string edit | Version shows `C0.1` or `Caduceus`, then restore to stock |
| 4 | **Harmless Data Edit** — Flash reversible non-critical config/UI table edit | Edit visible, restore works |
| 5 | **Verified Section-Tail Code Cave + No-Op Hook** — Flash section-tail hook that does nothing | Camera boots, hook executes (verified via log), restore works |
| 6 | **MVP Film Simulations** — Flash this build (`caduceus_both_split`) | **THIS BUILD** — Proceed only after Steps 1–5 pass |

> **Pre-Flight (Before EVERY Step):**
> - Battery **100% charged**
> - Dedicated **Stock Restore SD card** prepared & labeled with untouched official `E140` v1.1 in `DCOLYMP/`
> - Never power off / open battery door / remove SD while status LED is **solid/steady** — wait for **blinking**
> - After flash completes, **delete `DCOLYMP/*.BIN`** from the active shooting SD card

---

## 📦 Flash Procedure for This Build

1. Copy `E140_caduceus_both_split.pkg.bin` → SD card at `DCOLYMP/E1409999.BIN`
2. Insert SD card, power off camera
3. Hold `OK` + press `Power` → release both when LED blinks
4. Wait for update to complete (LED blinks steadily)
5. Power off, remove SD card, delete `DCOLYMP/E1409999.BIN` from SD
6. Reinsert SD card, power on

---

## ✅ Functional Tests (Run In Order)

### 1. Basic Boot & Menu Navigation
- [ ] Camera powers on normally, no error messages
- [ ] Main menu accessible, all tabs present
- [ ] Status LED behavior normal (blinks on activity, solid only during write)

### 2. SD Loader & LOOKS.BIN
- [ ] Place a valid `LOOKS.BIN` (v4 format) in `EM10MOD/LOOKS.BIN` on SD card
- [ ] Camera detects LOOKS.BIN on boot (check `EM10MOD/CADLOG.TXT` if debug enabled)
- [ ] No "File Error" or "Cannot Read" messages

### 3. Color Creator / Film Simulation Entry Point
- [ ] Navigate to **Color Creator** (or configured entry point: Art Filter / Picture Mode)
- [ ] Starter looks (32-pack) appear in the list
- [ ] Select a look → confirms "Set" / "Apply"

### 4. Split Tone Controls (NEW in v0.3.0)
| Control | Location | Test Values | Expected |
|---------|----------|-------------|----------|
| **Shadow Tint** | Color Creator → Split Tone submenu | Off / Look / Orange / Red / Yellow / Green / Cyan / Blue / Magenta | UI reads back correct value |
| **Shadow Amount** | Same submenu | Look / Low / Med / High | UI reads back correct value |
- **Highlight Tint** | Same submenu | Off / Look / Orange / Red / Yellow / Green / Cyan / Blue / Magenta | UI reads back correct value |
| **Highlight Amount** | Same submenu | Look / Low / Med / High | UI reads back correct value |

**Test Matrix:**
| Shadow Tint | Shadow Amt | Highlight Tint | Highlight Amt | Expected Split Word (hex) |
|-------------|------------|----------------|---------------|---------------------------|
| Look (0) | Look (0) | Look (0) | Look (0) | `0x5158` (Cyan+5 / Orange+5 defaults) |
| Orange (preset 0) | High (4) | Look (0) | Look (0) | `0x5151` |
| Off (1) | any | Look (0) | Look (0) | `0x0051` (shadow=0) |
| Look (0) | Look (0) | Green (preset 1) | Med (3) | `0x3A00` (highlight=Green+3) |
| Off (1) | Off (1) | Off (1) | Off (1) | `0x0000` |

> **Note:** Split tone readout uses **fixed popup page→sid mapping** (Page 406→SID 887, 407→462, 408→888, 411→464). The UI slider values shown are from these sids.

### 5. Base Curve Selection (v0.2.0 feature)
- [ ] In Color Creator, select a look with `curve: "pop"` / `"flat"` / `"log"` etc.
- [ ] Verify gamma curve changes (shadows lift / highlights compress per curve)
- [ ] Switch to `curve: "standard"` → reverts to stock curve

### 6. ART Sliders (4 on-camera sliders)
| Slider | Range | Test |
|--------|-------|------|
| **Saturation** | -5..+5 | Adjust, shoot test JPG, verify saturation change |
| **Contrast** | -5..+5 | Adjust, shoot test JPG, verify contrast change |
| **Sharpness** | -5..+5 | Adjust, shoot test JPG, verify sharpness change |
| **Grain** | Off / Low / Med / High | Adjust, shoot test JPG, verify grain texture |

### 7. LCD Tint (v0.2.0 feature)
- [ ] In Color Creator → LCD Tint submenu
- [ ] Adjust R/G/B sliders (-5..+5)
- [ ] Verify live view color shifts accordingly

### 8. Halation & IR Swap (if enabled in look)
- [ ] Load a look with `halation: true` → shoot backlit scene, verify bloom
- [ ] Load a look with `ir_swap: true` → shoot IR test (if IR filter modded)

### 9. Persistence Across Power Cycle
- [ ] Set split tone + ART sliders to non-default values
- [ ] Power off → power on
- [ ] Verify all settings retained

### 10. Revert to Stock
- [ ] Flash stock restore SD card (`OK + Power` with official `E140` v1.1 in `DCOLYMP/`)
- [ ] Camera boots to stock v1.1
- [ ] All custom looks gone, UI back to stock

---

## 📝 Logging & Evidence Collection

| Artifact | Location | Required |
|----------|----------|----------|
| `CADLOG.TXT` | `EM10MOD/CADLOG.TXT` on SD | Yes — contains loader debug output |
| Test photos | Camera SD / computer | Yes — at least 3 per split tone combo |
| Video of UI navigation | Phone / camera | Recommended |
| `SHA256SUMS.txt` verification | `sha256sum -c SHA256SUMS.txt` | Yes — before flash |

---

## 🚨 Known Limitations / Emulator-Only Verified

| Feature | Status | Notes |
|---------|--------|-------|
| Split tone override via UI sliders | `emulator-only` | Prop getter hook not fully verified on hardware; may fall back to defaults |
| Prop getter hook (SID 887/461/462/888) | `analysis/guess` | Hook installed at 0x6005e96f; GETTER call convention `emulator-only` |
| Section 6 extended RAM curves | `emulator-only` | Verified in `om-emu` bend test; not camera-tested |
| 32-look starter pack | `emulator-only` | Built & packed; UI listing verified in `om-emu` |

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
| SD loader |  |  |
| Color Creator entry |  |  |
| Split tone matrix (4×4) |  |  |
| Base curve |  |  |
| ART sliders (4) |  |  |
| LCD tint |  |  |
| Halation |  |  |
| IR swap |  |  |
| Persistence |  |  |
| Stock restore |  |  |

**Tester:** ___________________  **Date:** ___________  **Firmware SHA-256:** `3d509d8805424a8c1b3995ed885d1fa9e9f9ed7a9a3bf52c4725f3f44c841139`