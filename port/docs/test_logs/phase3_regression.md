# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-29T17:22:18.044Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## 1. Deterministic Build Hash Check
- Build 1 SHA256SUMS hash: baf096324dec9979cacdd8afce2a323ebdc106340c8495476e81f13423e197d7
- Build 2 SHA256SUMS hash: baf096324dec9979cacdd8afce2a323ebdc106340c8495476e81f13423e197d7
- **DETERMINISTIC: PASS**

## 2. Binary Audit Checks
- Inter-section gap bytes: 0 across all 91 targets (PASS)
- clr aN instructions: 0 (PASS across 91 targets)
- OE re-parse & checksum: PASS across 91 targets
- Bootloader/updater components: untouched (PASS)
- **BINARY AUDIT: PASS**

<!-- group testSafetyStep3, testSafetyStep4, testRecLimit, testFilenameUs, testDelYes, testIsoFloor, testTlLooks, testPlayName, testMovieS2, testMovieS2Af, testMovieS2Tolerant, testFocusRing, testEvIsoStep, testLensInfo, testPeakingPage, testMysetMenu, testMysetKeepBtn, testNfLook, testAeBkt, testBtnFn, testSelftest, testSafetyStep5, testSdLoader, testBootLook, testFilmSims, testArtFilter, testSec1Probe, testFlows: exit 0 -->
# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-29T17:26:20.318Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## 3. Stage 1: safety_step3_text (Version String)
- safety_step3: PASS (fw_val hit 4x; Body='Caduceus', Version='0.1')
- safety_step3_v051: PASS (fw_val hit 4x; Body='Caduceus', Version='0.5.1')

## 4. Stage 2: safety_step4_data (rec_limit Edit)
- safety_step4: PASS (rec_limit(6) == 7200s; menu + S1/S2 ok)

## 4b. feature_rec_limit (#143: 29 min / 2 h -> 9 h)
- rec_limit: PASS (modes 3/6/8/9/4 -> 32400 s; estimate clamp mov 32400,d1; remaining / elapsed time exact 0..32400 s; menu + S1/S2 ok)

## 4c. feature_filename_us (#42: '_' in Edit Filename)
- filename_us: PASS (list ...XYZ_, 8 counts 38, padding byte unread on boot/menu/capture, JPG written)

## 4d. feature_del_yes (#155: single Erase default Yes, All Erase stays No)
- del_yes: PASS (bytes ca04; single Erase + OK erased the JPG; All Erase + OK kept it) (emulator-only)

## 4i. feature_iso_floor (#42: ISO-Auto Default offers LOW)
- iso_floor: PASS (record bytes; Default one step below 200 = LOW, raw Sv 1280; stock wraps to 25600; Upper Limit list stock) (emulator-only)

## 4j. feature_tl_looks (#161: looks survive sid 1438 = 4)
- tl_looks: PASS (map: 8 bytes differ; 8..13/15/16 kept at sid 1438 = 4, Diorama 14 and others -> 1; stock all -> 1) (emulator-only)

## 4k. feature_play_name (#164: look name in PLAY/INFO)
- play_name: PASS (release set + module builds; INFO keeps stock text without a name; parser; injected name -> 0x7ff2 text) (emulator-only)

## 4e. feature_movie_s2 (#156: Shutter Function; registration arguments only, om-emu cannot record)
- movie_s2: PASS (789 = 0 stock in P and Video; 789 = 1 Video 2,0,3/1, P 2,3,11/0) (key_1st,key_2nd,key_movie/msg+48) (emulator-only)
- movie_s2_noaf: PASS (789 = 0 stock in P and Video; 789 = 1 Video 0,0,3/0, P 2,3,11/0) (key_1st,key_2nd,key_movie/msg+48) (emulator-only)
- movie_s2: PASS (789 = 0 stock in P and Video; 789 = 1 Video 2,0,3/1, P 2,3,11/0) (key_1st,key_2nd,key_movie/msg+48) (emulator-only)

## 4e2. feature_movie_s2_af (Video half-press AF probe; bytes + smoke only, hooks do not run in om-emu)
- movie_s2_af: PASS (hook/trampoline bytes; boot, Video standby with Shutter records, S1/S2/REC twice, P live view: no fault) (emulator-only)

## 4e3. feature_movie_s2_tolerant (bytes, real table lookup, n1/n2/n3 in isolation, smoke; no recording)
- movie_s2_tolerant: PASS (bytes; A5 as the recipe says; dispatcher over events 282..1232: only 824 changes, to n1; n1/n2/n3 with flag 0/1 and obj+236 0/1; boot, Video and P presses without a fault) (emulator-only)

## 4d. feature_focus_ring (#145: Focus Ring row in Custom Menu A)
- focus_ring: PASS (CM A column count 6 + list @0x61229e00; row label 139 drawn; setting:38 0->1->0, MENU cancel; row 1 stock; menu + S1/S2 ok)

## 4e. feature_ev_iso_step (#145: EV Step row in Custom Menu D1)
- ev_iso_step: PASS (D1 count 6 + list @0x612295b8; EV Step row changes setting:64 and back; menu + S1/S2 ok)

## 4f. feature_lens_info (#145: Lens Info Settings row in Custom Menu A)
- lens_info: PASS (CM A count 7 + list [..,38,5053]; row 5082 -> 5053 copies; row drawn (2793); OK opens screen (14,92) strings 2793/2796; MENU returns; menu + S1/S2 ok)

## 4g. feature_peaking_page (#145: Peaking page, rows 566/756/757)
- peaking_page: PASS (2 transitions -> (14,84); 3-row page strings 2199/2550/2555/2559; setting:756 changed via its picker; MENU returns; menu + S1/S2 ok)

## 4h. feature_myset_menu (#46: MySet presets in Shooting Menu 1)
- myset_menu: PASS (row 3148 -> page 223/3149/3150; Assign C1..C4 registers slots n and n + 4; Recall Yes requests banks 0..3, No nothing, Yes on a never-saved preset nothing; S1/S2 ok)

## 4i. feature_myset_keep_btn (#46: presets leave the button functions alone)
- myset_keep_btn: PASS (sids 47,48,49,572,573 unchanged by a saved and a never-saved preset, menu side; aspect restored)

## 4h. feature_nf_look (#146: per-look Noise Filter row, capture getter site 0x602b7141)
  [PASS] bytes: sid 879 -> 0xF5F1[12], validator [0..4], state 0x18d -> popup 0x78, site 0x602b7141 -> gate 0x602100f6 -> nf_get 0x6122af00
  [PASS] nr0_art1: Look/Off/Low/Std/Camera -> 1/-2/-1/0/1
  [PASS] nr1_art1: Look/Off/Low/Std/Camera -> -1/-2/-1/0/1
  [PASS] nr2_art1: Look/Off/Low/Std/Camera -> -2/-2/-1/0/1
  [PASS] nr6_art1: Look/Off/Low/Std/Camera -> 0/-2/-1/0/1
  [PASS] nr7_art1: Look/Off/Low/Std/Camera -> 1/-2/-1/0/1
  [PASS] boot_mode: Look/Off/Low/Std/Camera -> 1/1/1/1/1
  [PASS] art1_nolooks: Look/Off/Low/Std/Camera -> 1/1/1/1/1
  [PASS] cc_hue0: Look/Off/Low/Std/Camera -> 1/1/1/1/1
  [PASS] ART submenu draws "Noise Filter: Look" (9 rows down, last row)
  [PASS] popup Look/Off/Low/Std/Camera -> sid 879 = 0xF5F1[12]; capture -2/-1/0/stock/-1 (Look + NR byte 1); [10]/[11] untouched
  [PASS] S1/S2 after menu use
- nf_look: PASS (bytes; Look/Off/Low/Std/Camera x NR byte 0/1/2/6/7; stock for non-ART, no LOOKS.BIN, Color Creator; popup commits 0xF5F1[12]; menu + S1/S2)

## 4k. feature_ae_bkt (#43: AE bracketing in P/A/S/M)
- frame index (key 0x8291) before / after 4 releases in om-emu: 0 1 2 0 1
- sid 24 property sweep: 1 2 3 4 5 6 7 8 9 10 11 12
- ae_bkt: PASS (C2 row, 605 toggle, AE-only page, picker (7,85), stubs in P/A/S/M only, stock with 605 = 0) (emulator-only)

## 4i. feature_btn_fn (#159: Delete / SCP rows in Button Function)
- rows + pickers: PASS (5 titles drawn, the 11 values stock shows for Fn, own setting only, menu-set values run in live view and survive the dial; REC selectable once the REC button is reassigned)
  - shutter row P: page after storing 1 draws 1676: no (96,192,196,197,1267,3602,379,828,807,2515,1755,1756,1454)
  - shutter row V: page after storing 1 draws 1676: no (96,192,196,197,1267,3602,379,828,807,2515,1755,1756,1454)
- Shutter Function row: PASS (P and Video, own sessions; title 2515; 0 -> 1, MENU cancels, 1 -> 0) (emulator-only)
- Off = stock trace; MF / Peaking run: PASS (P, S, movie standby)
- movie standby: 106 / 84 / 3474 stay stock, the other 8 run the REC action: PASS
- KNOWN FAULT: One Touch WB on delete: the action runs, its screen does not open (it does on REC)
- KNOWN FAULT: One Touch WB on scp: the action runs, its screen does not open (it does on REC)
- 10 values x Delete / SCP = the REC trace on stock; a stored 106 = stock trace: PASS
  border action ART: [[10,0,"0051"],[0,0,"0051"],[10,0,"0051"]], saved 0a, LV tag 0000
  log action movie: start 1 -> 2,1
- test2 actions: Border on ART only (P / Video pass to stock), default 10, previous style in 0xF5F1[14]; Log restores any previous look (7, 8, 21, 0, 5), Video only: PASS
- English action labels (art_ux): 18 strings through 0x60d0c550, picker names / help / page draw them, no stock label ids, no LOOKS.BIN: PASS
- IR swap action: PASS (offered only with feature_ir_swap; sid 880 default 0; Delete / SCP 0 -> 1 -> 0 in P; stale 3 -> 1; movie standby = Off, 880 unchanged)
- Toggle SCP on Delete / REC with a forged CA state (13 SCP-row states incl. ART menu candidates): press / release reach ca_dispatch as 0x8a / 0x8b; 0x3000, 0x4003, 0x5009 unchanged: PASS (emulator-only; the real ART menu is not reachable in om-emu)
- Toggle SCP (Delete, REC, SCP key; P and Video: same CA states as the SCP key); Refresh look not offered, boot refresh kept: PASS (emulator-only)
- OK, menu, playback Delete, unknown values, stale latch (P+252), latch set/cleared in P with the blob unwritten, multiple exposure guard: PASS

## feature_selftest (EM10MOD/SELFTEST.TXT, docs/v0.5.2_selftest.md)
CADUCEUS SELFTEST RUN 00000001 BUILD dev E140 1.1
PASS copied 000001ff
INFO P a1f93300
PASS ranges 00000140 bad 00000000
PASS looks 00040004
PASS sid 0000023c = 00000c80
PASS sid 0000023d = 00000c80
PASS sid 00000315 = 00000000
PASS sid 0000036e = 00000000
PASS sid 00000370 = 00000000
PASS sid 000000ac = 00000600
PASS sid 0000025d = 00000000
PASS sid 000001dc = 00000003
PASS sid 000001dd = 00000100
PASS sid 00000bb8 = 00000000
PASS sid 00000bb9 = 00000000
PASS sid 00000bba = 00000000
PASS sid 00000bbb = 00000000
PASS sid 00000bbc = 00000000
PASS sid 00000bbd = 00000000
PASS sid 00000bbe = 00000000
PASS sid 00000bbf = 00000000
INFO bkt armed 00000000
INFO myset set 00000000
INFO ca state 00000000 latch 00000000
INFO crash marks 00000000
PASS card readback
RESULT pass 00000015 fail 00000000
- boot with SELFTEST.TXT on the card: all PASS: PASS
- second boot RUN 2, rerun after live view / capture / playback / menu / movie mode RUN 3, all PASS: PASS
- one byte changed in RAM: exactly that range fails (FAIL r0014 60211000+0000090c a=1a005275/19005275 b=03abe899/7fabe899): PASS
- valid non-default values on sids 572 573 789 878 880 172 605 476 477 3000 3001 3002 3003 3004 3005 3006 3007: all PASS: PASS
- Delete / SCP holding 106 from an older build: PASS
- out-of-range 31759 on sid 572: only that line fails (FAIL sid 0000023c = 00007c0f), value kept: PASS
- out-of-range 31759 on sid 573: only that line fails (FAIL sid 0000023d = 00007c0f), value kept: PASS
- out-of-range 5 on sid 789: only that line fails (FAIL sid 00000315 = 00000005), value kept: PASS
- out-of-range 99 on sid 878: only that line fails (FAIL sid 0000036e = 00000063), value kept: PASS
- out-of-range 3 on sid 880: only that line fails (FAIL sid 00000370 = 00000003), value kept: PASS
- out-of-range 512 on sid 172: only that line fails (FAIL sid 000000ac = 00000200), value kept: PASS
- out-of-range 2 on sid 605: only that line fails (FAIL sid 0000025d = 00000002), value kept: PASS
- out-of-range 2 on sid 476: only that line fails (FAIL sid 000001dc = 00000002), value kept: PASS
- out-of-range 100 on sid 477: only that line fails (FAIL sid 000001dd = 00000064), value kept: PASS
- MySet flag outside the accepted list: that line fails (plus the poked range) (FAIL sid 00000bbf = 00000000): PASS
- Self-test now: live view Delete / SCP / REC, SCP open, movie standby, one run each, press swallowed, LOOKS not reloaded, P_LGON 2 (INFO ca state 00000000 latch 00000004): PASS
- Self-test now with the menu open (INFO ca state 00000000 latch 00000004): PASS
- Self-test now in playback: no run (key does not reach ca_dispatch in om-emu), Delete reaches stock (INFO ca state 00000000 latch 00000000): PASS
- no SELFTEST.TXT on the card: nothing written: PASS
- no LOOKS.BIN: INFO line, fail 0: PASS
- build without crash_log: stub runs the test and goes on to debug_log: PASS
- **feature_selftest: PASS** (emulator-only)

## 5. Stage 3: safety_step5_noop (No-Op Trampoline)
- safety_step5: PASS (sec-3 tail trampoline hit 6x across S1/S2)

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

## feature_boot_look (--boot-look: saved look at boot without a first press)
- **feature_boot_refresh: PASS** (one post after the boot load, swallowed by bf_dispatch, ART look set away and back once; Natural: no set; no / bad LOOKS.BIN: no post) (emulator-only)
- **feature_boot_look: PASS** (stock site without the flag; jmp + trampoline with it; bp_send with READY loads LOOKS.BIN without a key, without READY posts nothing; 64 posts no hang) (emulator-only)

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
    [PASS] mono look Tri-X 400: CCM rows equal within 2/128 [42,64,22] (emulator-only)
    [PASS] 32-look pack: hue 7 -> look 7 (Tri-X 400)
    [PASS] mono look HP5 Plus: CCM rows equal within 2/128 [45,38,45] (emulator-only)
    [PASS] 32-look pack: hue 8 -> look 8 (HP5 Plus)
  ALL 11 CORE + 12/30/32-LOOK MULTI-SLOT SCENARIOS PASSED (emulator-only)
- **feature_film_sims: PASS** (11 core + 12/30/32-look direct MN10300 pipeline scenarios + full session smoke test)

## 8. Stage 6: feature_art_filter (Option B ART Filter UX Direct Verifier)
  Direct art_filter om-emu verification (fs_apply=0x60210498)
    [PASS] Auto-load without S1 & 0x622caa00..0x622caa0c untouched
    [PASS] effect_key_map: active slots 0..3 -> {0,0,2}, unassigned Pale II/ART5+/non-ART -> stock
    [PASS] Label Builder A & B: 31-slot picker/menu names + kind=3 initials (PW/VP/CC/DS) + fallbacks
    [PASS] Pop Art I (slot 0) -> Look 0 full HSL + v4 CCM + Tone + LV idempotency
    [PASS] Pop Art II (slot 1, sid 111=8) -> Look 1
    [PASS] Soft Focus (slot 2, sid 111=9) -> Look 2
    [PASS] Pale I (slot 3, sid 111=10) -> Look 3
    [PASS] Unassigned Pale II (slot 4), Color Creator & Natural -> 100% stock untouched
    [PASS] 31-look pack: slots 0..30, is_lv_mono bypass, menu/picker labels, initials ("AC"/"A") & pipeline OK
    [PASS] Missing LOOKS.BIN -> 100% stock ART effects, labels & pipeline
  
  ## verifyArtAtlasHook (emulator-only)
    Hook edit found at 0x0x61378c80: ART atlas #3 tile drawer in proven sec-7 tail (748 B, art_atlas_hook=0x61378c80 art_atlas_draw=0x61378cb5)
    Hook edit found at 0x0x60c50d86: Hook c3d_load_atlas vgCreateImageDataDMP call -> sec-7 art_atlas_hook (jmp + movm trampoline preserves SP for correct stack args) [via section gate 0x6055b6e7]
    Hook edit found at 0x0x6055b6e7: section gate (atlas load vgCreateImageDataDMP call -> art_atlas_hook (dev-only feature_art_thumbnails, Sec 7 tail code)): wait for all sections before 0x61378c80
    art_atlas_draw at 0x61378cb5
    Hook site (0x60c50d86) after patch: dc61a990ffcbcb
    [PASS] verifyArtAtlasHook (edit verification)
    Note: Full guard logic & drawing verified by verify_art_thumbnails.py (software)
    and code inspection (hook guards: id==3, w==1024, h==512, buf!=0, size==2MiB)
    [PASS] build_em10iv.py --ux {color_creator,art_filter} (+ --no-art-thumbnails) CLI preset selection
  ALL ART_FILTER VERIFICATION CHECKS PASSED (emulator-only)
  ART_THUMBNAILS VERIFY PASS: 43 slots (31 unique tiles), JPEG 9005..13556 B (min headroom 2328 B), 0x102 diff 1,244,731 B, dir untouched, 0x102 sha256 fdcbb4e5899c39bd...
- **feature_art_filter: PASS** (effect_key_map + is_lv_mono + Builder A/B labels/initials + 0x102 numbered tiles + 31-look/missing + --ux CLI + menu/S1/S2 smoke)

## Section 1 extension probe (docs/v0.5.2_sec1_ext_probe.md)
[PASS] A/D: X:Y E:Y2 002; is_lv_mono 68 inputs and effect_key_map 5 inputs equal stock
  [PASS] A: one changed word -> X:N B09, sticky
  [PASS] last word erased -> X:N E:L9 B15
  [PASS] B: late first call -> X:Y E:L9
  [PASS] C: extension not loaded -> X:X E:N-, stock path only, capture and playback work
sec1 probe: PASS (emulator-only)

## Whole uses of the camera: MySets, power-off, movies, load order (verify_flows_emu)
  [PASS] power: aspect, button function and the saved MySet are there after switching off and on
  [PASS] myset_button: three presses: on, off, on; button functions unchanged; a photo afterwards
  [PASS] myset_menu: save C1, change the aspect, recall: Yes brings it back, No changes nothing
  [PASS] audit: every patched byte is loaded; 19 branches into a later section, 18 gated, 1 reviewed
  [PASS] movie: REC in P and in Video makes a file each; photo, playback and menu; no memory or cache fault
- **Flows: MySet saved and recalled by menu and button, settings kept over a power-off, REC makes movies, no memory, cache or load-order fault PASS** (emulator-only)


<!-- group testEntrypointMatrix: exit 0 -->
# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-29T17:26:20.318Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## 9. #36 Entry-Point Matrix (art-mode / color-wheel / both)
  [PASS] standalone --film-entry full-ux (full-ux target, core entry mode "both")
- **art-mode: PASS** (ART key map/labels/pipeline; Color Creator + Natural stay stock)
- **color-wheel: PASS** (Color Creator HSL/CCM/Tone, WB bypass, stock fallback)
- **both: PASS** (Color Creator HSL/CCM/Tone, WB bypass, stock fallback)
- **both: PASS** (ART hooks active alongside Color Wheel)
- **art-mode: boot + S1/S2 PASS**
- **color-wheel: boot + S1/S2 PASS**
- **both: boot + S1/S2 PASS**
  [PASS] pop: curve pop -> 604ef9a8 on all three pointers
  [PASS] pale: curve pale -> 604f53a8 on all three pointers
- **base-curve wrapper: build + boot/S1/S2 + rewrite PASS** (Tier -1; camera-tested user report 2026-12-05)
- LCD tint verify PASS: 225 rows, 3 init G bytes, table sha256 26eee6fade1d60c9
- **LCD tint: build + boot/S1/S2 + data verify PASS** (Tier -1; display-only, camera-tested user report 2026-12-05)
- 1023 variants, 0 mismatched (each == a direct source build)
- **installer: default == recipe; --art-only with everything optional off, --movie-4k-150, --no-xpan/--no-movie-log/--no-border, and --xpan/--movie-log/--no-border == stored variants, no toolchain: PASS**
  --- always-on build ---
  [PASS] bytes: site 0x603be3fb -> gate 0x6055b756 -> ir_e 0x6122ad80
  [PASS] ir_swap_matrix: columns 0/2 swapped per row
  [PASS] A gate open: site -> gate -> ir_e -> swap -> 0x603be400; B gate closed: stock path, matrix untouched; d2/d3/a2/a3/sp equal
  IR swap verify PASS (emulator-only)
- **IR R/B swap: build + matrix verify + boot/S1/S2 PASS** (Tier 1, emulator-only)
- **experimental bundle (base curve + LCD tint + grain + IR swap): build + boot/S1/S2 PASS**
- **feature_grain (0x8001 texture + Combiner 1): verify + boot/S1/S2 PASS** (emulator-only)
- **feature_halation (0x80 bloom/halation/clarity + Combiner 11/12): verify + boot/S1/S2 PASS** (emulator-only)
- **feature_halation_cpu (Y > 224 CPU halation + 30s WDT): verify + boot/S1/S2 PASS** (emulator-only)
- **feature_sec6_ext (+64 KiB loaded Sec 6 0x6121c000..0x6122c000 + E14S): boot + S1/S2 PASS** (emulator-only)
- **#113 Glow (Bloom/Clarity, sid 890 / page 412) + live-view Bloom (`caduceus_both_full_ux_movie_rate`): verify_glow_emu PASS** (emulator-only)
- **feature_art_ux LV SCP Picture Mode tile (`caduceus_both_full_ux`): slot badge + look-name header, unassigned slot stock: PASS** (emulator-only)
- **#101 Lowest S/S (`feature_min_ss`, `caduceus_both_full_ux`): D1 row + stock picker commit, AE builder 2048 = Auto / 0 = 1/250, S1/S2 PASS** (emulator-only)
- **feature_gamma split tone (`caduceus_both_full_ux`, both entry points): verify_split + verify_split_ui PASS** (emulator-only)
- **split tone in both entry points (`caduceus_both_full_ux`): ART key map + LV mono + split stage PASS** (emulator-only)
  === verify_cc_quick_menu_emu ===
    [PASS] CC trims: 36 Hue/Vividness/Highlight/Shadow cases (32 trimmed copies match the cc_trim model, 4 neutral -> LOOKS.BIN record); Hue >= n -> stock
    [PASS] CC names: 0x04f6 ("C:CC Raw Sat", "C:Long Look Name"), 0x0913 ("@A042@Color: Long Look Name1", P+240..249 intact), Hue >= n -> stock
    [PASS] CC gamma (neutral trims = LOOKS.BIN record, CC found by picture mode): ART split sliders ignored, look split 0x5158 kept
    [PASS] CC S1/S2 smoke with trims
- **#117 Color Creator quick menu (`caduceus_both_full_ux`): Vividness/Highlight/Shadow trims, CC look names, CC ignores ART split sliders, S1/S2 PASS** (emulator-only)
- **section-load gates (#114, `caduceus_both_full_ux`): stock path while section 9 not READY, feature path after; S1/S2 PASS** (emulator-only)
  [PASS] bytes: site 0x602b6f86 -> gate 0x602100bd -> sh_get 0x6122ae00
  [PASS] A ART 1 + LOOKS.BIN: Sharpness 0 -> -5
  [PASS] B boot picture mode + LOOKS.BIN: stock 0
  [PASS] C ART 1 without LOOKS.BIN: stock 0
  [PASS] D ART 1 + LOOKS.BIN, READY bit 8 clear: gate stock path 0
  [PASS] E Color Creator Hue 0 + LOOKS.BIN (ART + CC build): stock 0 (Sharpness Off is ART-only)
  [PASS] F ART 1 + LOOKS.BIN (ART + CC build): Sharpness 0 -> -5
- **#38 Sharpness Off (`caduceus_art_ux_sharp_off`): site -> gate -> sh_get, -5 only with an assigned look, stock otherwise and while gated: PASS** (emulator-only)
- **#115 Sharpness Off is ART-only (`caduceus_both_full_ux_sharp_off`): Color Creator look -> stock Sharpness, ART look on the same build -> -5: PASS** (emulator-only)
  [PASS] bytes: site 0x603be3fb -> gate 0x602100d7 -> ir_e 0x6122ad80
  [PASS] ir_swap_matrix: columns 0/2 swapped per row
  [PASS] A gate open: site -> gate -> ir_e -> swap -> 0x603be400; B gate closed: stock path, matrix untouched; d2/d3/a2/a3/sp equal
  [PASS] movie bitrate: 4K UHD 30/25/24p F = 150 Mbit/s, ulMaxBitrate 157.5 M, rest of table + readers stock
- **#39 Tier 1 (`caduceus_art_ux_tier1` = v0.4.0 set + --ir-swap + --movie-4k-150): IR hook path + gate, 4K bitrate words, boot/menu/S1/S2 PASS** (emulator-only)
- **feature_art_atlas + feature_art_ux (`caduceus_both_full_ux` #20 + #100 + 3 sliders): verify + boot/menu/S1/S2 PASS** (emulator-only)
- **3-way entry-point matrix: PASS**


<!-- group testLayout51: exit 0 -->
# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-29T17:26:20.318Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## #51 layout v2, default (packed gates, relocation window, all opt-in flags stack)
  [PASS] 36 gate templates: stock bytes match firmware, closed path == stock control flow
  [PASS] negative: ungated later-section hook and transitive reach are refused
  [PASS] negative: pool exhaustion, template mismatch, stale relocation-window edit; v2 gate rank OK
  frozen legacy layout: 2 committed recipes rebuild byte-identically from source
  release audit: PASS legacy xpan: 488 edits pass both audits
  release audit: PASS legacy xpan: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 xpan: 505 edits pass both audits
  release audit: PASS v2 xpan: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 xpan test-v2 stack: 512 edits pass both audits
  release audit: PASS v2 xpan test-v2 stack: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 xpan+border: 519 edits pass both audits
  release audit: PASS v2 xpan+border: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 movie_rate full-ux: 352 edits pass both audits
  release audit: PASS v2 movie_rate full-art: 347 edits pass both audits
  release audit: PASS v2 movie_rate + every flag: 523 edits pass both audits
  release audit: PASS v2 movie_rate + every flag: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 rc5 flags + crash_log: 356 edits pass both audits
  release audit: PASS v2 every flag + crash_log: 526 edits pass both audits
  release audit: PASS v2 every flag + crash_log: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 rc5 flags + crash_log + border: 527 edits pass both audits
  release audit: PASS v2 rc5 flags + crash_log + border: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 full set + border + ir_swap + rs_probe: 536 edits pass both audits
  release audit: PASS v2 full set + border + ir_swap + rs_probe: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.0 defaults full-ux: 526 edits pass both audits
  release audit: PASS v2 v0.5.0 defaults full-ux: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.0 defaults full-art: 521 edits pass both audits
  release audit: PASS v2 v0.5.0 defaults full-art: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.0 defaults + panapring: 545 edits pass both audits
  release audit: PASS v2 v0.5.0 defaults + panapring: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.0 defaults + screenshot: 586 edits pass both audits
  release audit: PASS v2 v0.5.0 defaults + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.0 defaults + lens_corr: 559 edits pass both audits
  release audit: PASS v2 v0.5.0 defaults + lens_corr: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.1 options + panapring + lens_corr + screenshot: 636 edits pass both audits
  release audit: PASS v2 v0.5.1 options + panapring + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot: 703 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 experimental + lens_corr + screenshot: 934 edits pass both audits
  release audit: PASS v2 v0.5.2 experimental + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.3 defaults + lens_corr + screenshot: 704 edits pass both audits
  release audit: PASS v2 v0.5.3 defaults + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot + small_target: 765 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot + small_target: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + small_target + pro_capture, without lens_corr: 727 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + small_target + pro_capture, without lens_corr: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 experimental + small_target + pro_capture + menu_a2: 1162 edits pass both audits
  release audit: PASS v2 v0.5.2 experimental + small_target + pro_capture + menu_a2: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot + scp_button: 724 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + lens_corr + screenshot + scp_button: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button: 1183 edits pass both audits
  release audit: PASS v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + pro_capture + menu_a2 + high_res: 1038 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + pro_capture + menu_a2 + high_res: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button + high_res: 1348 edits pass both audits
  release audit: PASS v2 v0.5.2 experimental + pro_capture + menu_a2 + scp_button + high_res: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_charge_log: 648 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_charge_log: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_charge_log + trace: 649 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_charge_log + trace: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_live: 649 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_live: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_live + usb_charge_log: 653 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_live + usb_charge_log: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_charge_on (B only): 655 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_charge_on (B only): 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + usb_live + usb_charge_on (A+B): 660 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + usb_live + usb_charge_on (A+B): 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + battery_pct: 648 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + battery_pct: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 experimental + usb A+B + trace + battery_pct_raw: 955 edits pass both audits
  release audit: PASS v2 v0.5.2 experimental + usb A+B + trace + battery_pct_raw: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.2 defaults + battery_pct_raw: 649 edits pass both audits
  release audit: PASS v2 v0.5.2 defaults + battery_pct_raw: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS v2 v0.5.3: every option of the release build: 1376 edits pass both audits
  release audit: PASS v2 v0.5.3: every option of the release build: 12 SCP tile / LV icon / AF frame sites registered and each required
  release audit: PASS legacy crash_log: 331 edits pass both audits
  release audit: PASS legacy movie_rate: refused as a fit error (release says so)
  release audit: PASS negative: unregistered site refused
  release audit: PASS negative: movie_rate window is exactly 5 B
  release audit: PASS negative 3: overlapping fixed RAM refused at build time
  early pools (Sec 1/7/2): 395 B used of 3216 B, gates only (plus the 7 B xpan value list)
  exif_name (max stack): verify_exif_name_emu: PASS (emulator-only)
  verify_nf_look_emu.mjs (max stack): verify_nf_look_emu: PASS (emulator-only)
  verify_sharp_menu_emu.mjs (max stack): verify_sharp_menu_emu: PASS (emulator-only)
  verify_border_emu.mjs (max stack): verify_border_emu: PASS (emulator-only)
  #144 verify_stock_effect_flags_emu.mjs: [PASS] stock per-filter flags do not switch off the film-sim still passes
  #144 verify_border_emu.mjs: verify_border_emu: PASS (emulator-only)
  #144 verify_border_sidebar_emu.mjs: verify_border_sidebar_emu: PASS (emulator-only)
  #144 verify_sidebar_draw_emu.mjs: verify_sidebar_draw_emu: PASS, 71 row icons x 5 slots (emulator-only)
  #144 verify_border_lv_emu.mjs: verify_border_lv_emu: PASS (emulator-only)
  #144 verify_art_atlas_emu.mjs: ART ATLAS EMU VERIFY PASS
  #144 verify_border_sidebar_emu (max stack): verify_border_sidebar_emu: PASS (emulator-only)
  value icons verify_sidebar_draw_emu (max stack): verify_sidebar_draw_emu: PASS, 71 row icons x 5 slots (emulator-only)
  #150 --no-border verify_border_sidebar_emu.mjs: verify_border_sidebar_emu: PASS (emulator-only)
  #150 --no-border verify_sidebar_draw_emu.mjs: verify_sidebar_draw_emu: PASS, 60 row icons x 5 slots (emulator-only)
  #150 --no-border verify_art_atlas_emu.mjs: ART ATLAS EMU VERIFY PASS
  #150 --no-border verify_scp_pm_emu.mjs: verify_scp_pm_emu: PASS (emulator-only)
- **#51 layout v2: 26 gate templates proven equal to the stock control flow, negatives (ungated/transitive/pool exhaustion/mismatch/stale window edit) refused, frozen layout reproduces the committed recipes, ALL opt-in flags stack (`caduceus_both_full_ux_max`): rs probe + movie log + section-gate matrices, boot/menu/S1/S2 PASS** (emulator-only)


<!-- group testReleaseBuild, testVideoRot, testMovieLog, testXpan, testRsProbe, testCrashLog, testPanapring, testLvBloom, testLookLists, testLensCorr, testScreenshot, testSmallTarget, testProCapture, testScpButton, testHighRes: exit 0 -->
# Phase 3 Regression Test Report (E140 v1.1)

**Date:** 2026-12-29T17:26:20.318Z
**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)
**Status:** emulator-only

Creating fresh test card...
Generating canonical LOOKS.BIN fixtures...

## 10. Release Build (`--release` + toolchain-free `--from-edits`)
- **release build: PASS** (deterministic 0x100-only tree; `--from-edits` identical, no toolchain required)

## #125 vertical video (`caduceus_art_ux_video_rot`)
  [PASS] bytes: stubs 0x6122b400 (286 B); gates 0x603e0f40->0x602100d7, 0x61308ad0->0x61378c68
  [PASS] S REC_START: 72 cases (real table states 1..4 = EXIF 1/6/3/8, unknown codes, mute, stale latch)
  [PASS] F REC_FREE: 6 cases (latch cleared, return value and registers kept)
  [PASS] D dispatch: all 32 jump-table entries reach their case (21 distinct; REC_FREE is F) with the stock registers; latch untouched except REC_START
  [PASS] M tkhd: 36 cases (real serialiser; only the 36 matrix bytes differ from stock)
  [PASS] Q sequence: start(6) -> 2x rotated tkhd -> free -> identity; start(level) -> identity
  [PASS] W write-probe: no write to 0x6203c8ba over boot, LV, menu, mode dial 0..8, a still (orientation module not run by om-emu)
  [PASS] X ffprobe/ffmpeg: {"1": {"ffprobe": 0, "frame": [480, 270], "rms": 0.27, "rms_opposite": 129.1}, "6": {"ffprobe": -90, "frame": [270, 480], "rms": 0.27, "rms_opposite": 129.1}, "8": {"ffprobe": 90, "frame": [270, 480], "rms": 0.27, "rms_opposite": 129.1}, "3": {"ffprobe": -180, "frame": [480, 270], "rms": 0.27, "rms_opposite": 129.1}}
  [PASS] `caduceus_art_ux_tier1_rot` (--ir-swap --movie-4k-150 --video-rot stacked): video-rot and IR verifiers PASS
- **#125 vertical video (`caduceus_art_ux_video_rot` = v0.4.0 set + --video-rot): AVM dispatch latch (REC_START/REC_FREE) + tkhd matrix through gates, all jump-table entries stock, ffprobe direction, stacked with all Tier 1 flags, boot/menu/S1/S2 PASS** (emulator-only)

## #124 movie Log (`caduceus_both_full_ux_movie_log`)
  movie rate: [PASS] fix 1 bytes: both 5 B jmps -> gates in the Sec 1/2 tail (not Sec 7)
  movie rate: [PASS] fix 1 16 looks: 4608 cases equal stock, 4032 active-look cases equal the no-divider (Natural) result; d2/d3/a2/a3 preserved
  movie rate: [PASS] fix 1 4 looks: 7632 cases equal stock, 1008 active-look cases equal the no-divider (Natural) result; d2/d3/a2/a3 preserved
  movie rate: [PASS] fix 1 no LOOKS.BIN: 8640 cases equal stock, 0 active-look cases equal the no-divider (Natural) result; d2/d3/a2/a3 preserved
  movie rate: [PASS] fix 2: 0x1000 / 0x0000 / 0x0030 identical to the build without fix 2; 0x32..0x35, 0x2002..0x2005, 0x40 run no grain/halation work
  verify_movie_diorama_emu: verify_movie_diorama_emu: PASS (emulator-only)
  [PASS] bytes: in-place 19 B rewrite at 0x6031c64e (no hook/gate/ml_e), new = fa004c01a001c923f84113a003c91c8002ca19
  [PASS] stock chain: mapper b6=1/2 -> 2000/2001 (b6 wins over ART); gamma_select 2000/2001 -> 0x604f57a8/0x604f59a8, Muted -> 0x604ef3a8
  [PASS] +929 writer matrix (stock/patched): movie Muted=0/2, stills Muted=0/0, A+332=2 Muted=0/0, movie Vivid=0/0, movie Natural=0/0, movie Portrait=0/0, movie Monotone=0/0, movie Custom=0/0, movie i-Enhance=0/0, movie e-Portrait=0/0, movie Color Creator=0/0, movie ART 100=0/0, movie ART 103=0/0, movie Muted, A+8=1=0/2, stock type 1/254 Muted=1/2, stock type 1/255 Natural=2/0, stock type 1/255 A+8=1 Muted=0/2, stock type 1/7 Muted=0/2, stock type 2 Muted=0/2
  [PASS] no gate involved; a0/a1/a2/d1/d2/d3/a3/sp equal stock in all runs
- **#124 movie Log (`caduceus_both_full_ux_movie_log` = v0.4.1 stack + all Tier 1 flags + --movie-log): +929 writer matrix vs stock (only movie + Muted changes, gate-closed = stock), stock 2001 -> log-curve chain, boot/menu/S1/S2 PASS** (emulator-only)

## #38 XPan 65:24 / 21:9 (`caduceus_both_full_ux_xpan`, `caduceus_both_full_ux_xpan_log`)
  [PASS] static: 160 feature_aspect_pano edits, none in the base build; Sec 6 ext 5149 B inside the four reserved windows
  [PASS] V base: SET 270=6 refused, descriptor [1, 3, 2, 4, 9]
  [PASS] Live Control (quick menu) aspect cell: icon cells for all seven values, normal and selected (XPan 0x7e00/0x7e02, 21:9 0x7e01/0x7e03), stock RIDs kept
  [PASS] L osd_bitmap_get: 0x7e00..0x7e05 -> PTRS' 0x61229600 + 4*i (d1 kept; 0x7e06/0x7e07 stock); 20 other RIDs: a0 and every other register equal to stock; 6 records fmt 10 / 8 bpp, all rows 0x00-terminated
  [PASS] T size title: 55 stock-id results identical to base; 6/7 all 10 keys, L 5184x1920 / 5184x2224
  [PASS] V patched: SET 270=6 / 7 accepted and stored; H af_sel: (24,sp) 6/7 -> 3, 3 -> 3, 9 -> 9
  [PASS] W/S/D: 229 stock-id results identical to base; 6/7: L 5184x1920 / 5184x2224, S1-S4/S10 640x240 / 640x272, S5 65:24 / 21:9, S7-S9 = 640x240 / 640x272 (state + stack identical to base for stock ids), AF rows/cols = 16:9 9/11 | 3/5
  [PASS] H ag1/ag2/mt/sv: 6/7 -> 3, 30 other id runs identical to base, replayed registers set
  [PASS] SCP / LV state tables: both SCP writers map 1,3,2,4,9,6,7 -> states 2,6,3,5,4,7,8 (images 0,4,1,3,2,5,6), stock values identical to base, value 10 dropped; LV icon tables 6/7 -> states 7/9, case 2 still starts at entry 1; image-index chain: stock states 2-6 identical to base in every register, 7 -> 5, 9 -> 6; widgets 7 images, 14+ zero style bytes
  [PASS] AF frame hook 0x60baacef: 88 id/kind/point runs, ids 6/7 == id 3 (16:9), the other ids 0-10 identical to base incl. registers and stack; tap 540,240: centre 520 -> 539 px
  [PASS] SCP / LV screens: 1,3,2,9,4 pixel-identical to the build without the module (720x480 frames); XPan / 21:9 change only the tile (455..520 x 274..300) / icon (654..699 x 261..290) area and differ from each other and from 4:3 (orders 1,7,6 after 6,7)
  [PASS] B Panorama set: menu round trip + S1/S2 accepted, setting kept; V 5 still refused, list [1, 3, 2, 4, 9, 6, 7]
  [PASS] U SCP strip: cells 4:3 16:9 3:2 1:1 3:4 XPan 21:9, values stepped 1,3,2,4,9,6,7,1, selected cell highlighted each step
  [PASS] static: 160 feature_aspect_pano edits, none in the base build; Sec 6 ext 5149 B inside the four reserved windows
  [PASS] V base: SET 270=6 refused, descriptor [1, 3, 2, 4, 9]
  [PASS] Live Control (quick menu) aspect cell: icon cells for all seven values, normal and selected (XPan 0x7e00/0x7e02, 21:9 0x7e01/0x7e03), stock RIDs kept
  [PASS] L osd_bitmap_get: 0x7e00..0x7e05 -> PTRS' 0x61229600 + 4*i (d1 kept; 0x7e06/0x7e07 stock); 20 other RIDs: a0 and every other register equal to stock; 6 records fmt 10 / 8 bpp, all rows 0x00-terminated
  [PASS] T size title: 55 stock-id results identical to base; 6/7 all 10 keys, L 5184x1920 / 5184x2224
  [PASS] V patched: SET 270=6 / 7 accepted and stored; H af_sel: (24,sp) 6/7 -> 3, 3 -> 3, 9 -> 9
  [PASS] W/S/D: 229 stock-id results identical to base; 6/7: L 5184x1920 / 5184x2224, S1-S4/S10 640x240 / 640x272, S5 65:24 / 21:9, S7-S9 = 640x240 / 640x272 (state + stack identical to base for stock ids), AF rows/cols = 16:9 9/11 | 3/5
  [PASS] H ag1/ag2/mt/sv: 6/7 -> 3, 30 other id runs identical to base, replayed registers set
  [PASS] SCP / LV state tables: both SCP writers map 1,3,2,4,9,6,7 -> states 2,6,3,5,4,7,8 (images 0,4,1,3,2,5,6), stock values identical to base, value 10 dropped; LV icon tables 6/7 -> states 7/9, case 2 still starts at entry 1; image-index chain: stock states 2-6 identical to base in every register, 7 -> 5, 9 -> 6; widgets 7 images, 14+ zero style bytes
  [PASS] AF frame hook 0x60baacef: 88 id/kind/point runs, ids 6/7 == id 3 (16:9), the other ids 0-10 identical to base incl. registers and stack; tap 540,240: centre 520 -> 539 px
  [PASS] SCP / LV screens: 1,3,2,9,4 pixel-identical to the build without the module (720x480 frames); XPan / 21:9 change only the tile (455..520 x 274..300) / icon (654..699 x 261..290) area and differ from each other and from 4:3 (orders 1,7,6 after 6,7)
  [PASS] B Panorama set: menu round trip + S1/S2 accepted, setting kept; V 5 still refused, list [1, 3, 2, 4, 9, 6, 7]
  [PASS] U SCP strip: cells 4:3 16:9 3:2 1:1 3:4 XPan 21:9, values stepped 1,3,2,4,9,6,7,1, selected cell highlighted each step
- **#38 XPan (`--xpan`): validator, capture W/H, S1-S10 switches, AF chains, 5 Sec 6 lookup hooks vs the same build without the module; stacked with --movie-log: PASS** (emulator-only)

## #123 rs probe (`caduceus_both_full_ux_rs_probe`)
  [PASS] bytes: site 0x602ac1c2 -> gate 0x60210109 (26 B) -> rs_e 0x6122bc40 (106 B)
  [PASS] stock decider 0x602b6200: silent / continue_mode 4 / d96a+0x20 -> 1; mechanical, silent+fpn -> 0
  [PASS] rs decider matrix (stock/patched): M 1/4000 single=0/1, M 1/4000 anti-shock=0/1, M 1/3200=0/0, M 1/5000=0/0, M 1/8000=0/0, M bulb=0/0, P 1/4000=0/0, A 1/4000=0/0, S 1/4000=0/0, iAuto 1/4000=0/0, M 1/4000 sequential=0/0, M 1/4000 strobe=0/0, M 1/4000 fpn=0/0, M 1/4000 silent=1/1, M 1/4000 silent fpn=0/0, M 1/4000 continue_mode 4=1/1, M 1/4000 d96a+flags 0x20=1/1
  [PASS] gate closed (boot window): every case stock; d2/d3/a2/a3/sp equal stock, a0 = 0x6223d2dc in all runs
- **#123 rs probe (`caduceus_both_full_ux_rs_probe` = full-ux + --sharp-off + video_rot + --rs-probe): rs decider matrix vs stock (only M 1/4000 single/no strobe/not silent/no fpn -> 1, gate-closed = stock), boot/menu/S1/S2 PASS** (emulator-only; om-emu does not run the release prep, so the capture itself is camera-only)

## #142 Crash Record Dump (EM10MOD/CRASH.BIN, feature_crash_log)
  [PASS] 9. config scope: NMI span allowed only with feature_crash_log; edit refused without it; Sec 0 padding 0x600cb320 refused in every build
  [PASS] 1. RAM write-probe: 9400 B (record 9396 B + guard word) at 0xa2ae8100 filled before boot; uncached and cached alias 0x62ae8100 untouched after each of 28 steps (58 reads; boot, S1/S2, 3-shot back-to-back burst approximation, menu, playback). NOT covered: 4K video, real burst buffers, Wi-Fi, USB, camera-only DMA
  [PASS] C0+C1 (v2 (Sec 1 tail C1)): gate closed/open, CPU0/1/2 full, 6 fault causes, 16 pointer/SP guards, re-entry, BRSH anti-loop, bad CPU (mmio: nmi=true, sys=true, xc=true, ad=true)
  [PASS] C0+C1 (legacy (Sec 6 ext C1)): gate closed/open, CPU0/1/2 full, 6 fault causes, 16 pointer/SP guards, re-entry, BRSH anti-loop, bad CPU (mmio: nmi=true, sys=true, xc=true, ad=true)
  [PASS] C2-1 no record: 0 CRASH.BIN written, P+30=1, R untouched, LOOKS.BIN + debug_log intact
  [PASS] C2-2 flush: EM10MOD/CRASH.BIN written (9396 B, slots 0+2 valid, slot 1 zeroed), RAM marks cleared, CADLOG intact
  [PASS] C2-3 BRSH incomplete record: flushed to CRASH.BIN and RAM mark cleared
  [PASS] C2-4 no EM10MOD/LOOKS.BIN: no write, RAM marks preserved
  [PASS] C2-5 boot-loop guard: guard set -> marks + guard cleared, no CRASH.BIN, CADLOG still ran
  [PASS] C2-6 decoder: planned watchdog reboots labelled (not crashes); later non-planned entry warned; other PCs/causes stay crashes
  [PASS] 8. Decoder e140_crash.py: full C1+C2 dump, --spec symbolization, damaged/busy, TASKS verified: CPU0=142, CPU1=67, CPU2=28
- **#142 crash record dump (`feature_crash_log`, `--crash-log`): RAM write-probe, C0/C1 v2+legacy, C2 SD flush/mark-clear/no-op, `e140_crash.py` decoder + task tables PASS** (emulator-only)

## Panasonic Aperture-Ring Support (feature_panapring, --panapring)
  [PASS] static: Sec 1 @ 0x60210480 (744 B), AV @ 0x60435af0 -> gate 0x60210361
  [PASS] RAM write-probe: 0xA2682CC8..0xA2682CD8 untouched by stock/Caduceus across LV/menu/S1/S2
  [PASS] pana_cmd_tx_hook: E/T/K/X/Z set bit 0, A untouched, PANA_MAGIC initialized
  [PASS] pana_pkt_parse_hook: 0x8000 A-stop, 512 valid, >4096 invalid, a3+=2
  [PASS] pana_rx_len & pana_init_clr_hook: +2 pass, d1-2 strip+lock, <d1-2 bail 25863, init clear OK
  [PASS] AE Av override (0x60435ae3): Mode A=512, M=768, P/S=stock, valid=0=stock, gate closed=stock
- **Panasonic aperture ring (`feature_panapring`, `--panapring`): 0xA2682CC8 RAM probe, Sec 1 SSC hooks (`TX/PKT_PARSE/RX_LEN/INIT_CLR`), AE 0x60435ae3 A/M override + P/S/A-stop/gate-closed passthrough, S1/S2 PASS** (emulator-only)

## Live-view Bloom preview (feature_lv_bloom)
[PASS] stock: Pop Art 60 fps, Soft Focus 30, Pop Art + Add Effect Soft Focus 30; state byte untouched (was 0)
[PASS] option on: Bloom 30 fps, Glow Off / Clarity stock 60; follows the Glow row on the next frame, no repeated recompute
[PASS] option on, no LOOKS.BIN: every rate as stock
[PASS] option off: no Bloom pass in live view, stock rates, photos keep Bloom
verify_lv_bloom_emu: PASS (emulator-only)

## Look lists and colour mix limit (feature_art_types, feature_mix_scale, feature_look_hms)
verify_art_types_emu: PASS (all 31 ART types listed in P, movie, ART dial, the second strip and the ART quick menu with type switches off; types selectable in movie) (emulator-only)
at most 54 rectangles a tile, 407 OSD commands a strip step (limit 1024)
verify_look_tiles_emu: PASS (31 look tiles in the ART quick menu and all Picture Mode strips) (emulator-only)
[PASS] base: fs_apply matches the reference on 8 looks (emulator-only)
  [PASS] mix: fs_apply matches the reference on 8 looks (emulator-only)
  [PASS] mix2: fs_apply matches the reference on 8 looks (emulator-only)
  [PASS] scale 0 bit-identical to base; unknown -> stock; over-limit -> weakened; limit edge +-511 (84 calls)
  [PASS] selftest INFO mix scale line, RESULT fail 0 (emulator-only)
verify_mix_scale_emu: PASS
[PASS] tone LUT = E-P7 reference model + Blacks/Whites on 17 looks (still, live view, unchanged frame); zero and raw-saturation looks identical to the build without the option (108 cases, emulator-only)
verify_look_hms_emu: PASS

## Lens correction button (feature_lens_corr, --lens-corr)
  [PASS] points: off: focus point positions are not shifted
  [PASS] photos: on = the same as the stock firmware; off = no distortion or fringe data, sharpness data and the shot record untouched
  [PASS] values: every button keeps all its stock choices, plus the new one before Off
  [PASS] live: valid lens data becomes "no change" and stays valid, so live view is not blanked; on = the same as the stock firmware
  [PASS] memory: the byte is 0 after the start and the stock firmware leaves it alone (photo, information screens, menu, playback)
  [PASS] sign_tag: sign and border preview together and apart; no sign in movie mode (0x0 0xb087 0xb082 0xb002 0xb087 0x0)
  [PASS] buttons: accepted by all 9 button settings; movie button, magnifier, right and down flip it once per press
  [PASS] sign_monitor: tft: shown while off (4 of 4 information screens, also after menu and playback), not in menus or playback, gone when on again; nothing else changes
  [PASS] sign_viewfinder: evf: shown while off (4 of 4 information screens, also after menu and playback), not in menus or playback, gone when on again; nothing else changes
- **Lens correction button (`feature_lens_corr`, `--lens-corr`): button action, value lists, live view and photo hooks, live view sign PASS** (emulator-only)

## Screenshot button (feature_screenshot, --screenshot)
  [PASS] lists: the four buttons keep all their stock choices and Lens Corr., plus Screenshot before Off; the arrow buttons do not get it
  [PASS] menu: chosen by key presses for AEL/AFL and the movie button, just before Off; the first press saves the button page
  [PASS] screens_monitor: 720 x 480: live_view_1, live_view_2, menu, submenu, playback, playback_information are saved as shown (7 files)
  [PASS] picture: a menu with the addresses as the camera reports them, colors of a made-up live picture on both displays, scaling, the black edge of live view, a second layer with and without transparency, nothing (15) when the memory is in use or there is no block, the next block of the pool when the first is taken, memory behind the window; nothing on an unknown display
  [PASS] rules: numbers go on after files that are there; AEL/AFL, magnifier, REC and L-Fn; other keys, movie mode and other functions stay the camera's; no half files, no file before the picture is finished, nothing without a card or after a USB cable
  [PASS] screens_viewfinder: 1024 x 768: live_view_1, live_view_2, menu, submenu, playback, playback_information are saved as shown (7 files)
  [PASS] stack: less than half of the 6 KB stack is used
  [PASS] delete_scp: Lens Corr. on Delete and SCP flips once per press, in Video mode too
  [PASS] memory: the pointer word is 0 after a start and never written by the stock firmware; state allocated at the first key event (0xa1f974c0); nothing is written into the image
  [PASS] together: Lens Corr. on one button and Screenshot on the other, both ways round
  [PASS] calls: all 22 stock routines are called as stock code does it
  [PASS] sign: the sign is in the shown menu layer while saving (live view: OSD1 at 628,4; menu: OSD1 at 628,4; playback: OSD1 at 628,4), the color is back afterwards, not in the files; a refused press inverts it
- **Screenshot button (`feature_screenshot`, `--screenshot`): menu entry, files against the screen on both displays, made-up live picture, refused cases, next to Lens Corr., SAVING sign (in the menu layer while saving, not in the file, inverted on a refused press, none in playback). PASS** (emulator-only)

## AF area Small (feature_small_target, --small-target)
  [PASS] list: All, Single, Small, Group with the arrow pad and with the dial; the small flag is on with Small only
  [PASS] grid: tft: one square for every AF point with Small (11 x 11, 11 x 11, 11 x 9, 9 x 11, 7 x 11); the stock lines with Single and Group, right after a change too
  [PASS] grid_viewfinder: evf: one square for every AF point with Small (11 x 11, 11 x 11, 11 x 9, 9 x 11, 7 x 11); the stock lines with Single and Group, right after a change too
  [PASS] shapes: box 29 x 29 of the 720 x 480 screen (Single: 51 x 37 in 4:3) in shapes 1, 2, 3, 4, 9, 6, 7; live view goes on
  [PASS] movie: video mode and back with Small chosen: nothing stops
  [PASS] viewfinder: viewfinder: AF target screen, live view, half and full press
  [PASS] others: All, Single and Group: AF target screen, live view and Super Control Panel are the same pictures as without this module
  [PASS] power: kept after power-off; the stock firmware starts with area 3 and choosing an area there clears the small flag
  [PASS] area: focus area (640 x 480 units): Single and Group 47 x 33, evaluated 46 x 30; Small 26 x 26, evaluated 26 x 26 (44% / 49% of the area)
  [PASS] feature_small_target: 9 cases (emulator-only)
- **AF area Small (`feature_small_target`, `--small-target`): list, icon and boxes, other areas unchanged, size of the focus area PASS** (emulator-only)

## Drive modes Pro CapH / Pro CapL and Custom Menu A2 (feature_pro_capture, feature_menu_a2)
  [PASS] list: Pro CapH right after H Silent, Pro CapL right after L Silent
  [PASS] arrows_low_evf: the same in Pro CapL, viewfinder
  [PASS] arrows_high: on while the sequence runs, off on release (half and full press); never in other drive modes
  [PASS] arrows_border: the same with a look and a border on
  [PASS] native: JudgeSeqAtt picks the camera's own Pro Capture (20001); 5 / 11 fps; full press handled only while Pro CapH keeps frames
  [PASS] restart: Pro CapH kept after switching off and on
  [PASS] menu_titles: pages A1 and A2 with their titles
  [PASS] menu_af: settings 570, 598, 1039, 1101 change as shown
  [PASS] menu_bulb: Bulb/Time Focusing on the page of the Bulb/Time rows
  [PASS] menu_release: settings 79, 80 change as shown
  [PASS] af_target: AF target screen: every direction with every AF area
  [PASS] preset_mf: distance, button function and AF mode, kept after a restart
  [PASS] menu_af_limiter: row on A1, its distance screen and the digits of a distance
  [PASS] menu_lens_info: Lens Info Settings on page I
  [PASS] menu_fps: settings 429, 430, 768, 1159 change as shown
  [PASS] menu_limit_h: settings 1162, 1163, 1164 change as shown
  [PASS] menu_pro: settings 1159, 1160, 1165, 1166 change as shown
  [PASS] menu_limit_l: settings 1161, 1162, 1164 change as shown
  [PASS] menu_limit_seq: settings 1167, 1169, 1171, 1173 change as shown
- **Pro Capture and Custom Menu A2 (`--pro-capture`, `--menu-a2`): drive list, arrows, choice of the camera's own sequence, menu pages and settings PASS** (emulator-only)

## The SCP button: Off, Toggle SCP on more buttons, Screenshot on Delete / SCP (feature_scp_button)
  [PASS] arrows_lens: the right and down arrows open it; the lens button stores it
  [PASS] scp_button: as delivered it opens and closes the panel; Off does nothing; it always closes an open panel
  [PASS] movie: in movie standby the same screen as the SCP button (SS_MENU_LV/ID_ST_MOVIE_SELECT_MODE_CHANGE 0x5307)
  [PASS] names: Toggle SCP, Off, Lens Corr. and Screenshot have the same names and help lines on all eight buttons; on the SCP button 3200 is Toggle SCP
  [PASS] others: Delete, movie button, magnifier: press opens, press closes, one after the other, after a half-press and a picture
  [PASS] screenshot: 5 files from Delete and SCP in live view, the menu and the open panel
  [PASS] menu: chosen by key presses on AEL/AFL, Delete and SCP
  [PASS] playback: Delete and SCP do in playback what the stock camera does; pictures 2, after erasing pictures 1
- **SCP button (`--scp-button`): Off, Toggle SCP on the arrow buttons and L-Fn, Screenshot on Delete / SCP, playback as stock PASS** (emulator-only)

## High Res Shot and Live ND Shooting (feature_high_res, --high-res)
  [PASS] grain: no grain while High Res Shot or Live ND is on, the look's own level otherwise
  [PASS] modes: High Res in P, A, S, M; Live ND in S, M only; not with Bracketing; the drive mode and quality of before in the other modes
  [PASS] menu: Shooting Menu 1, High Res Shot: On opens its page with Shutter Delay (every value) and Charge Time
  [PASS] drive: High Res Shot On: Silent Single (36) or Silent Custom Timer (37) and RAW alone; Off: all drive modes, the quality is back
  [PASS] neighbours: Reset / Custom Modes opens its page; Image Aspect has all its names
  [PASS] tab_title: Custom Menu: the title search takes in A2 (picture title_a2)
  [PASS] settings: Live ND Shooting and ND Number do not share a byte with the Log button and are kept after switching off and on
  [PASS] menu_nd: Live ND Shooting: grey outside S and M, On opens its page with ND Number (ND2, ND4, ND8), one of the two is On at a time
  [PASS] evf: the same in the viewfinder
  [PASS] stock_paths: 26 hooks leave the stock result with High Res off
  [PASS] sequence: High Res sequence only with High Res Shot On, its drive modes and Bracketing Off; stock property otherwise
  [PASS] notices: start delay, frames and merge drawn in both buffers and cleared; attribute taken off at the 8th frame
  [PASS] merge: 9492 merged pixels equal to the reference (first, middle, last strip); with light evened out within 0.57 of it
  [PASS] hot_pixels: 5 hot pixels replaced in all 8 frames, a bright spot in one frame left alone, nothing else changed
  [PASS] light: sum 25129337 of 639611 samples; levels raised only for differences from 0.1 % to a factor 1.5
  [PASS] nd: modes 2, 4, 8: burst length, sensor still, shutter let go early, requests in pairs; High Res unchanged; start delay 0 = 2 s, 1 = none; the custom timer waits its seconds
  [PASS] file: size, crop and length in the header, the name H... (ND: N..., 20 MP) with the next number, fallback name, memory given back
- **High Res Shot and Live ND (`--high-res`): menus, drive modes, stock behaviour when off, notices, merge against a reference, file header and name PASS** (emulator-only; the burst itself is not modelled)


## Summary
- Deterministic build: **PASS**
- Binary audit (0 gap bytes across all targets, 0 clr aN, OE checksums, bootloader intact): **PASS**
- safety_step3_text (fw_val hit + descriptor/string verified): **PASS**
- safety_step4_data (rec_limit(6)==7200 verified + menu/S1/S2): **PASS**
- feature_rec_limit (#143: rec_limit 3/6/8/9/4 == 32400 + estimate clamp + menu/S1/S2): **PASS**
- feature_ev_iso_step (#145: Custom Menu D1 EV Step row, setting:64 changes and back, menu + S1/S2): **PASS**
- feature_lens_info (#145: Custom Menu A 7th row Lens Info Settings opens screen (14,92), menu + S1/S2): **PASS**
- feature_peaking_page (#145: Peaking Color row opens the 3-row peaking page, setting:756 via picker, menu + S1/S2): **PASS**
- feature_myset_menu (#46: Reset / Custom Modes page, Assign / Recall C1..C4): **PASS**
- feature_myset_keep_btn (#46: presets leave the button functions alone): **PASS**
- feature_nf_look (#146: per-look Noise Filter, capture getter 0x602b7141 -> -2/-1/0/stock per row and look NR byte, ART-only, row popup commits 0xF5F1[12], menu + S1/S2): **PASS** (emulator-only)
- feature_btn_fn (#159: Delete / SCP rows, Off = stock, 11 values = REC, OK / playback / menu / unknown value stock): **PASS** (emulator-only)
- feature_focus_ring (#145: Custom Menu A 6th row Focus Ring, setting:38 toggles, menu + S1/S2): **PASS**
- feature_filename_us (#42: Edit Filename list ...XYZ_ + counts 38, padding byte unread): **PASS**
- feature_iso_floor (#42 --iso-floor) and feature_tl_looks (#161 --tl-looks): **PASS** (emulator-only)
- safety_step5_noop (sec-3 trampoline hit verified across S1/S2): **PASS**
- feature_sd_loader (9 edge & autoload cases + CADLOG refresh + DEBUG.TXT absent 0-write): **PASS**
- feature_boot_look (--boot-look: looks loaded at boot without a key press): **PASS** (emulator-only)
- feature_film_sims (11 core + 12/30/32-look direct MN10300 scenarios + full session smoke): **PASS**
- feature_art_filter (Option B 31-slot ART Filter UX: effect_key_map + is_lv_mono + Builder A/B labels/initials + pipeline + 31-look/missing + CLI --ux): **PASS**
- #36 entry-point matrix (art-mode / color-wheel / both; shared core + stock preservation): **PASS**
- feature_sec6_ext (+64 KiB loaded Sec 6 extension): **PASS** (emulator-only)
- feature_art_atlas + feature_art_ux (`caduceus_both_full_ux` live-view tiles + OSD GetString + 3 sliders): **PASS** (emulator-only)
- release build (deterministic `dist/`, 0x100-only, `--from-edits` toolchain-free path identical): **PASS**
- #125 vertical video (`--video-rot`: latch + tkhd matrix through section gates, ffprobe direction): **PASS** (emulator-only)
- #142 crash record dump (`--crash-log`: RAM write-probe, C0/C1 v2+legacy, C2 SD flush, decoder): **PASS** (emulator-only)
- Panasonic aperture-ring support (`feature_panapring`, `--panapring`): **PASS** (emulator-only)
- #166 live-view Bloom (`--lv-bloom`): Bloom 30 fps like stock Soft Focus, option off = no preview pass: **PASS** (emulator-only)
- v0.5.2 Section 1 extension probe (probe logic, stock equivalence of both hooks): **PASS** (emulator-only)
- Lens correction button (`feature_lens_corr`, `--lens-corr`): **PASS** (emulator-only)
- Screenshot button (`feature_screenshot`, `--screenshot`): **PASS** (emulator-only)
- AF area Small (`feature_small_target`, `--small-target`): **PASS** (emulator-only)
- Pro Capture and Custom Menu A2 (`--pro-capture`, `--menu-a2`): **PASS** (emulator-only)

**ALL PHASE 3 TESTS PASSED (emulator-only)**
