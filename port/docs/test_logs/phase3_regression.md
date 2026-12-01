# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-01T07:52:23.654Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Generating canonical LOOKS.BIN fixtures...

## 1. Deterministic Build Hash Check
- Build 1 SHA256SUMS hash: 7a8463fba91ea64a02d92a413b47530988940f2e89c7990c3d768fbc7daa5e50
- Build 2 SHA256SUMS hash: 7a8463fba91ea64a02d92a413b47530988940f2e89c7990c3d768fbc7daa5e50
- **DETERMINISTIC: PASS**

## 2. Binary Audit Checks
- Inter-section gap bytes: 0 across all 5 targets (PASS)
- clr aN instructions: 0 (PASS across 5 targets)
- OE re-parse & checksum: PASS across 5 targets
- Bootloader/updater components: untouched (PASS)
- **BINARY AUDIT: PASS**

## 3. Stage 1: safety_step3_text (Version String)
- safety_step3: PASS (fw_val hit 4x; Body='Caduceus', Version='C0.1')

## 4. Stage 2: safety_step4_data (rec_limit Edit)
- safety_step4: PASS (rec_limit(6) == 7200s; menu + S1/S2 ok)

## 5. Stage 3: safety_step5_noop (No-Op Trampoline)
- safety_step5: PASS (sec-3 tail trampoline hit 3x across S1/S2)

## 6. Stage 4: feature_sd_loader (8 Edge Cases + Retry Exhaustion + Opt-In CADLOG)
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

### DEBUG.TXT Absent Check (0 SD writes & one-shot P_LGON == 2)
- sd_loader_no_debug: PASS (0 CADLOG.TXT writes, P_LGON=2)
- **feature_sd_loader: PASS** (8/8 edge cases + retry exhaustion + DEBUG.TXT absent check)

## 7. Stage 5: feature_film_sims (Direct MN10300 Verifier + End-to-End Session)
  Direct film_sims om-emu verification (fs_apply=0x6021028c)
    [PASS] Scenario 1: Natural mode (sid 111=1) -> 100% stock
    [PASS] Scenario 2: Color Creator + Look 0 (HSL + v4 CCM + Tone LUT)
    [PASS] Scenario 3: LV Tone idempotency (zero compounding)
    [PASS] Scenario 4: Color Creator + Look 1 (Velvia Pop)
    [PASS] Scenario 5: Color Creator + Out-of-range (sid 617=25) -> stock fallback
    [PASS] Scenario 6: v3 non-tone (raw +33..44 sat, HSL, stock CCM/LUT)
    [PASS] Scenario 7: Missing LOOKS.BIN -> 100% stock fallback
  ALL 7 DIRECT FILM_SIMS SCENARIOS PASSED (emulator-only)
- **feature_film_sims: PASS** (7/7 direct MN10300 pipeline scenarios + full session smoke test)

## Summary
- Deterministic build: **PASS**
- Binary audit (0 gap bytes across all targets, 0 clr aN, OE checksums, bootloader intact): **PASS**
- safety_step3_text (fw_val hit + descriptor/string verified): **PASS**
- safety_step4_data (rec_limit(6)==7200 verified + menu/S1/S2): **PASS**
- safety_step5_noop (sec-3 trampoline hit verified across S1/S2): **PASS**
- feature_sd_loader (8 edge cases + retry exhaustion + DEBUG.TXT absent 0-write): **PASS**
- feature_film_sims (7 direct MN10300 scenarios + full session smoke): **PASS**

**ALL PHASE 3 TESTS PASSED (emulator-only)**
