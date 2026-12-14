# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-14T17:18:18.362Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## 1. Deterministic Build Hash Check
- Build 1 SHA256SUMS hash: 97c99cb91cc58af5b8e5516060ecd625146f64eba5ff2d1501eb769e3ca8ddfd
- Build 2 SHA256SUMS hash: 97c99cb91cc58af5b8e5516060ecd625146f64eba5ff2d1501eb769e3ca8ddfd
- **DETERMINISTIC: PASS**

## 2. Binary Audit Checks
- Inter-section gap bytes: 0 across all 34 targets (PASS)
- clr aN instructions: 0 (PASS across 34 targets)
- OE re-parse & checksum: PASS across 34 targets
- Bootloader/updater components: untouched (PASS)
- **BINARY AUDIT: PASS**

## 3. Stage 1: safety_step3_text (Version String)
- safety_step3: PASS (fw_val hit 4x; Body='Caduceus', Version='0.1')

## 4. Stage 2: safety_step4_data (rec_limit Edit)
- safety_step4: PASS (rec_limit(6) == 7200s; menu + S1/S2 ok)

## 5. Stage 3: safety_step5_noop (No-Op Trampoline)
- safety_step5: PASS (sec-3 tail trampoline hit 3x across S1/S2)

## 6. Stage 4: feature_sd_loader (9 Edge/Autoload Cases + CADLOG Refresh + Opt-In Logger)
- sd_loader_autoload_no_s1: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=00000101 P=A1F94340 N=00040004 A=00000000
- sd_loader_valid_v4: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=00000101 P=A1F94340 N=00040004 A=00000000
- sd_loader_valid_v3: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=00000101 P=A1F94340 N=00030004 A=00000000
- sd_loader_missing: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000008FF P=00000000 N=00000000 A=00000000
- sd_loader_empty: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000001FF P=00000000 N=00000000 A=00000000
- sd_loader_truncated: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000001FF P=00000000 N=00000000 A=00000000
- sd_loader_bad_magic: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000001FF P=00000000 N=00000000 A=00000000
- sd_loader_bad_crc: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000001FF P=00000000 N=00000000 A=00000000
- sd_loader_bad_count: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=000001FF P=00000000 N=00000000 A=00000000
- sd_loader_apply_refresh: PASS
  CADLOG: E140 C=000001FF M=0000F000 S=00000101 P=A1F94340 N=00040004 A=00000003

### DEBUG.TXT Absent Check (0 SD writes & one-shot P_LGON == 2)
- sd_loader_no_debug: PASS (0 CADLOG.TXT writes, P_LGON=2)
- **feature_sd_loader: PASS** (9/9 edge & autoload cases + CADLOG refresh + DEBUG.TXT absent check)

## 7. Stage 5: feature_film_sims (Direct MN10300 Verifier + End-to-End Session)
  Direct film_sims om-emu verification (fs_apply=0x602102a8)
    [PASS] Scenario 1: Natural mode (sid 111=1) -> 100% stock
    [PASS] Scenario 2: Color Creator + Look 0 (HSL + v4 CCM + Tone LUT)
    [PASS] Scenario 3: LV Tone idempotency (zero compounding)
    [PASS] Scenario 4: Color Creator + Look 1 (Velvia Pop)
    [PASS] Scenario 5: Color Creator + Out-of-range (sid 617=25) -> stock fallback
    [PASS] Scenario 8: Color Creator + Look 1 -> neutral WB (wheel tint bypassed)
    [PASS] Scenario 9: Color Creator + Look 1 + user WB shift -> preserved verbatim
    [PASS] Scenario 10: Color Creator + Out-of-range (sid 617=25) -> stock WB tint active
    [PASS] Scenario 6: v3 non-tone (raw +33..44 sat, HSL, stock CCM/LUT)
    [PASS] Scenario 7: Missing LOOKS.BIN -> 100% stock fallback
    [PASS] Scenario 11: Missing LOOKS.BIN -> stock Color Creator WB tint preserved
    [PASS] 12-look pack: hue 0 -> look 0 (Synthetic 00)
    [PASS] 12-look pack: hue 3 -> look 3 (Synthetic 03)
    [PASS] 12-look pack: hue 4 -> look 4 (Synthetic 04)
    [PASS] 12-look pack: hue 9 -> look 9 (Synthetic 09)
    [PASS] 12-look pack: hue 11 -> look 11 (Synthetic 11)
    [PASS] 12-look pack: hue 12 (>= n) -> 100% stock fallback
    [PASS] 12-look pack: returned to look 0 after fallback (no stale state)
    [PASS] 30-look pack: hue 0 -> look 0 (Synthetic 00)
    [PASS] 30-look pack: hue 3 -> look 3 (Synthetic 03)
    [PASS] 30-look pack: hue 4 -> look 4 (Synthetic 04)
    [PASS] 30-look pack: hue 9 -> look 9 (Synthetic 09)
    [PASS] 30-look pack: hue 12 -> look 12 (Synthetic 12)
    [PASS] 30-look pack: hue 15 -> look 15 (Synthetic 15)
    [PASS] 30-look pack: hue 29 -> look 29 (Synthetic 29)
    [PASS] 32-look pack: hue 0 -> look 0 (Synthetic 00)
    [PASS] 32-look pack: hue 12 -> look 12 (Synthetic 12)
    [PASS] 32-look pack: hue 29 -> look 29 (Synthetic 29)
  ALL 11 CORE + 12/30/32-LOOK MULTI-SLOT SCENARIOS PASSED (emulator-only)
- **feature_film_sims: PASS** (11 core + 12/30/32-look direct MN10300 pipeline scenarios + full session smoke test)

## 8. Stage 6: feature_art_filter (Option B ART Filter UX Direct Verifier)

**REGRESSION FAILED: verify_art_filter_emu.mjs failed:
Direct art_filter om-emu verification (fs_apply=0x60210498)
  [PASS] Auto-load without S1 & 0x622caa00..0x622caa0c untouched
  [PASS] effect_key_map: active slots 0..3 -> {0,0,2}, unassigned Pale II/ART5+/non-ART -> stock
  [PASS] Label Builder A & B: 31-slot picker/menu names + kind=3 initials (PW/VP/CC/DS) + fallbacks
  [PASS] Pop Art I (slot 0) -> Look 0 full HSL + v4 CCM + Tone + LV idempotency
  [PASS] Pop Art II (slot 1, sid 111=8) -> Look 1
  [PASS] Soft Focus (slot 2, sid 111=9) -> Look 2
  [PASS] Pale I (slot 3, sid 111=10) -> Look 3
  [PASS] Unassigned Pale II (slot 4), Color Creator & Natural -> 100% stock untouched

verify_art_filter_emu FAILED: Error: ENOENT: no such file or directory, open '/tmp/e140_art_31looks.bin'
    at Object.openSync (node:fs:785:18)
    at Object.readFileSync (node:fs:631:35)
    at verify31LookSession (file:///Users/jesperhessius/Dev/Caduceus-EM10IV/.worktrees/gates/port/scripts/emu_harness/verify_art_filter_emu.mjs:541:38)
    at main (file:///Users/jesperhessius/Dev/Caduceus-EM10IV/.worktrees/gates/port/scripts/emu_harness/verify_art_filter_emu.mjs:801:11) {
  errno: -2,
  code: 'ENOENT',
  syscall: 'open',
  path: '/tmp/e140_art_31looks.bin'
}
**
