# Phase 4 Hardware Verification Log (E140 v1.1)

- **Dates:** 2026-12-01 – 2026-12-05
- **Hardware:** Olympus OM-D E-M10 Mark IV (`E140`, TruePic VIII / MN10300 AM33-2)
- **Baseline Tested Before Flash:** `Body: 1.0`, `Lens: 1.0`
- **Workflow:** Single camera-formatted SD card with untouched stock packages retained safely on host Mac
- **Issue Tracking:** [#9](https://github.com/hessius/Caduceus-EM10IV/issues/9) (Master Tracker), [#10](https://github.com/hessius/Caduceus-EM10IV/issues/10) (Steps 1–2), [#11](https://github.com/hessius/Caduceus-EM10IV/issues/11) (Steps 3–5), [#12](https://github.com/hessius/Caduceus-EM10IV/issues/12) (Step 6)

> **Status Labeling (`AGENTS.md` Rule 12):** Every Phase 4 step below (Steps 1–6) is **`camera-tested`** on the physical E-M10 Mark IV body. Subsequent fixes (#13, #15) on this branch are **`emulator-only`** until re-flashed on hardware.

---

## 1. Summary Table (`camera-tested` PASS — All 6 Steps)

| Step | Target / Package | Size (B) | SHA-256 | Hardware Outcome | Status |
|---|---|---:|---|---|---|
| **1 + 2A** | Full stock v1.1 (`OLY_E_140_1100_0000_0000.BIN`) | 111,017,984 | `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd` | `OK + Power` updated Body `1.0 -> 1.1` (Lens `1.0` unaffected); clean boot | `camera-tested` PASS (#10) |
| **2B** | Single-component `0x100` restore (`E140_stock_restore.pkg.bin`) | 26,214,400 | `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579` | `OK + Power` solid -> steady blink LED; clean boot to `Body: 1.1` | `camera-tested` PASS (#10) |
| **3A / 3B** | `step3_text` (`E140_step3_text.pkg.bin`) + restore | 26,214,400 | `6f7e0e8ccb9f253e6a475d207d8cc67a8acc0796172f62aab14c49dc0f47736a` | Displayed `Caduceus: C0.1` (`C0.1` clips slightly in 3-char box); `2B` restored `BODY: 1.1` | `camera-tested` PASS (#11) |
| **4** | `step4_data` (`E140_step4_data.pkg.bin`) | 26,214,400 | `e89c2ea9a5d6e1270b19cf16818433ded42ebfebc2d1e230decdc2785e490d30` | Clean boot; 2-hour (`7200s`) movie limit confirmed; photo & video playback normal | `camera-tested` PASS (#11) |
| **5** | `step5_noop` (`E140_step5_noop.pkg.bin`) | 26,214,400 | `ecaa18cc1f0676ddea92203b3532692d4242c5bec60e20e29fc9d56637f4dbce` | S1 half-press trampoline in sec-3 tail + P/A/S/M, burst, video (29m stock), playback, sleep/wake stable | `camera-tested` PASS (#11) |
| **6.1–6.4** | `mvp_film_sims` (`E140_mvp_film_sims.pkg.bin`) | 26,214,400 | `19e53e8d93c2180ec1a604bd546d2105c739f6ce8823de343d68dc194e532aa1` | Stock fallback without `EM10MOD/` OK; `LOOKS.BIN` v4 loaded & modified JPEGs while `.ORF` RAWs remained untouched | `camera-tested` PASS (#12) |
| **ART follow-up** | `mvp_art_filter` 31-slot ART UX | — | `34ea206e4ab128ad83f8bbb48dbc03c02e7cb5ba3bef50b7e31d4aa7c5534162` | Full 31-slot LOOKS.BIN, names/initials, stock fallback reported on hardware | `camera-tested` PASS (#20) |
| **31-look follow-up** | ART implementation + latest Color Creator build | — | not captured | 31-look `LOOKS.BIN` pack applied and rendered in both; 32-look pack remains emulator-only | `camera-tested` (user report, 2026-12-04) |
| **both follow-up** | `caduceus_both` (#36 / #50) | — | `3e5f1a2acf5906eb686732af6716cbfcc342b3679591e156e30ed4409790f05e` (workspace build) | Film simulations present in both ART Filter and Color Creator; both function as expected | `camera-tested` (user report, 2026-12-05) |

---

## 2. Key Hardware Findings & Telemetry

### 2.1 Bootloader, `OK + Power`, and Single-Component `0x100` Packaging (`#10`)
- Unlike TruePic VIII sibling `E-PL9` (which refused even official stock via `OK + Power`), `E140` accepts both the 5-component full stock container (`1.0 -> 1.1`) and single-component `0x100` (`26,214,400` B) packages cleanly via `OK + Power` (`solid LED -> steady ~2 Hz blink`).

### 2.2 Section-Tail Loading & `CADLOG.TXT` Telemetry (`#11`, `#12`)
- **Step 3** proved Section 6 tail code + strings (`0x6121bf00..0x6121bfca`) load and execute cleanly on hardware.
- **Step 5** proved Section 3 tail (`0x605b1900`) loads and executes cleanly on hardware across repeated S1 half-presses and full camera stress testing.
- **Step 6 `DEBUG.TXT -> CADLOG.TXT` output** (captured with `DEBUG.TXT` present and 1 shot taken):
  ```text
  E140 C=000001FF M=0000F000 S=00000101 P=A1F96C80 N=00040004 A=00000000
  ```
  - `C=000001FF`: all 9 firmware sections (`bits 0..8`) copied into RAM on real hardware.
  - `M=0000F000`: SD slot mounted (`0xf000`).
  - `S=00000101`: `EM10MOD/LOOKS.BIN` loaded cleanly on try `1` (`state = 1`).
  - `P=A1F96C80`, `N=00040004`: v4 `LOOKS.BIN` (`n=4`) allocated on heap.
  - `A=00000000`: explained by `sd_loader.s`'s initial `dbg_check_sig` only hashing `P_SD_TRIES` / `P_SD_STATE` (writing once on first `S1` before `S2` incremented `P_APPLY_COUNT`) — addressed in [#13](https://github.com/hessius/Caduceus-EM10IV/issues/13).

### 2.3 Real-Hardware RAW + JPEG Analysis (`PC020039` & `PC020040`, `#12`)
Measured from user-captured RAW + JPEG pairs (note: no `EM10MOD/` test also passed stock fallback first):

- **`PC020039` (`CamSet 0x532` Color=`3` `Diag Shift`, `Vivid=0`, `blacks=+4, whites=-4`):**
  - `.ORF` (`19,343,951` B) decoded cleanly (`sips`, neutral wood/floor, untouched `ImgProc 0x200` `(378, 65448, 65502, 65482, 364, 65482, 0, 65452, 340)`).
  - RGB histogram comparison: RAW `p0.1 = 0/0/0`, `max = 237/247/251` -> JPEG (`10,116,517` B) `p0.1 = 13/12/13`, `max = 240/231/230` (lifted black floor and compressed highlight ceiling).
- **`PC020040` (`CamSet 0x532` Color=`2` `Classic Chrome`, `Vivid=0`, `blacks=+3, whites=-2, sat=-2..-5`):**
  - `.ORF` (`19,339,922` B) decoded cleanly (`sips`, untouched `ImgProc 0x200`).
  - RGB histogram comparison: RAW `p0.1 = 4/1/0`, median `R=134 / G=96 / B=39` -> JPEG (`8,815,504` B) `p0.1 = 12/12/12`, median `R=122 / G=87 / B=78`.
- **Calibration observation (`analysis/guess`):** Both `Hue=2` and `Hue=3` JPEGs exhibited a rosy/magenta tint on yellow wood compared to RAW, likely because stock Color Creator's active CCM `M` at `Hue=2/3` already applies a red/magenta shift underneath `N = L * M`.

### 2.4 Real-Hardware UX & Polish Findings (`#11`, `#12`)
- **Version box width (`#15`):** `"Caduceus: C0.1"` clipped slightly on both sides in the 3-char `"X.Y"` center-aligned Setup -> Firmware widget -> tracked & fixed to `"0.1"` in [#15](https://github.com/hessius/Caduceus-EM10IV/issues/15).
- **Manual S1 trigger (`#13`):** User had to exit Color Creator, half-press in another mode, then re-enter Color Creator to load `LOOKS.BIN` -> boot auto-load implemented in [#13](https://github.com/hessius/Caduceus-EM10IV/issues/13).
- **ART Filter UX (`#14`):** Implemented and reported `camera-tested` in [#20](https://github.com/hessius/Caduceus-EM10IV/issues/20) (build SHA-256 `34ea206e4ab128ad83f8bbb48dbc03c02e7cb5ba3bef50b7e31d4aa7c5534162`): 31 slots, look names/initials, stock fallback. Numbered live-view thumbnails remain open in #20 and are excluded from `v0.1.0`.
- **Phase 5 calibration (`#16`):** The Color Creator neutral-WB fix is merged (#18); full matrix/curve calibration is deferred by the user.

---

## 3. Release Candidate `v0.1.0` (`camera-tested` PASS — issue #27)

**Status:** user-reported **PASS** on 2026-12-04 (Europe/Stockholm). No crashes, freezes, or corruption
observed. The release build is **0x100-only**; ART live-view thumbnails (`0x102`) are not included.

> Attribution: these are the hardware tester's reported results, recorded verbatim below. Gate C was run on
> the **Color Creator** build (tester note), not separately on the ART build.

| Gate | Build | SHA-256 | Result |
|---|---|---|---|
| **A — ART** | `v0.1.0` ART Filter (31 slots) | `4342ea577cc57bfba641d390b65f2760f0a93c6a8e0179e122906aa10a75a90a` | **PASS** |
| **B — CC >4** | Color Creator + 12-look pack | `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2` | **PASS** |
| **C — edge/stress** | Color Creator build (tester note) | `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2` | **PASS** |
| **Restore** | official v1.1 `0x100` | `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579` | included / verified |

Checklist: [`port/docs/hardware_release_checklist.md`](../hardware_release_checklist.md).

### Reported results

- Gate A: Pass.
- Gate B: Pass.
- Gate C: Pass — tested with the Color Creator release.
- No crashes, freezes, or corruption observed.

### Not covered

- A combined ART + Color Creator build (new feature; see issue #32) was not tested.
- ART live-view numbered thumbnails (#20) remain excluded.
- The ART build was not separately re-run for Gate C.

---

## 4. 31-Look Pack Follow-Up (`camera-tested`, 2026-12-04)

User-reported hardware results:

- **ART implementation (earlier build, not the final `v0.1.0` artifact):** a 31-look `LOOKS.BIN` pack was
  applied and rendered correctly.
- **Latest Color Creator build:** a 31-look pack was applied and rendered correctly on hardware.
- No crashes, freezes, or corruption were reported.
- The exact build SHA-256 for this follow-up was not captured; the 12-look Gate B build remains
  `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2`.
- The 32-look pack remains `emulator-only` (see #22).

---

## 5. Combined ART + Color Wheel (`--film-entry=both`) — `camera-tested` (2026-12-05)

User-reported hardware result:

- **Build:** `caduceus_both` from #36 / #50. The workspace build is
  `3e5f1a2acf5906eb686732af6716cbfcc342b3679591e156e30ed4409790f05e`; the exact flashed hash was not
  independently captured.
- **Result:** film simulations appear in **both** the ART Filter menu and Color Creator, and both function
  as expected. No crash, freeze, or corruption was reported.
- **Scope:** functional confirmation of the combined entry-point build, not a full Gate A/B/C edge/stress
  pass. A full combined-build gate is still required before a release that includes `both`.
- **Status:** `camera-tested` for the combined build; the release artifact remains `v0.1.0` (ART only).

---

## 6. Experimental Base Curve + LCD Tint (`camera-tested`, 2026-12-05)

User-reported hardware result for the opt-in Tier -1 build:

- **Build:** `caduceus_both` + `feature_base_curve` + `feature_lcd_tint`; the package is
  `02ac3a2178a86f78dbda83d64bdfc3b3b427a1f44675f5f3863d076d49096f86`.
- **Test pack:** `LOOKS_curves_controlled.bin`
  (`be5f65fb3c9aecdfc8257551f43df8592580382d1b66870d252076d06955cbde`), seven looks with
  identical HSL/tone/matrix and only the base curve differing.
- **Results:**
  - Baseline boot, ART and Color Creator film simulations: **PASS**.
  - Base curve in Color Creator, C1..C7: **PASS**.
  - Base curve in ART slots 0..3: **PASS**.
  - Monitor Adjust: **PASS**; at 0 the LCD is neutral enough.
- **IR swap:** not tested; the tester has no IR-converted body. The tested build does not contain
  `feature_ir_swap`.
- **Status:** `camera-tested` (user-reported). Base curve and LCD tint are no longer emulator-only;
  IR swap remains `emulator-only`.
- **Not covered:** objective LCD measurements, every Monitor Adjust step, long-run stress, and IR
  bodies. The report is a functional visual check, not a full Gate A/B/C pass.

**Promotion:** base curve and LCD tint are now part of the default `caduceus_art`, `caduceus_cc`, and
`caduceus_both` targets. The default `caduceus_both` package hashes to
`02ac3a2178a86f78dbda83d64bdfc3b3b427a1f44675f5f3863d076d49096f86` — byte-identical to the tested
package above. IR swap remains opt-in (`--features ir-swap`) and is not in the default targets.

---

## 7. Full UX (`caduceus_both_full_ux`) — `camera-tested` (2026-12-08)

User-reported hardware results for the full `0x100`-only UX build:

- **Build:** `caduceus_both_full_ux` (`safety_step3_text`, `feature_sd_loader`, `feature_caduceus`,
  `feature_base_curve`, `feature_lcd_tint`, `feature_sec6_ext`, `feature_art_atlas`, `feature_art_ux`,
  `feature_grain`, `feature_halation`, `feature_halation_cpu`). Package
  `40a0157ec6ee99b93a5c6e2841c00475004721417e4865f8529426b11e52b43e`.
- **Results (emulator regression + hardware):**
  - **Track 3** (Section 6 +64 KiB extension, boot/version, cold fallback): `camera-tested` PASS.
  - **Track 1** (runtime ART Atlas live-view strip tiles): `camera-tested` PASS.
  - **Track 2** (menu/SCP/Quick-Menu names, Picture Mode submenu, Grain/Halation/Halo Color sliders,
    composition & persistence, Look-default reset): `camera-tested` PASS.
  - **Track 4** (`osd_icon_hook` @ `0x60d05896` dynamic Film Sim badges — Live View ART touch button
    `54x54` white badge + Quick Menu pills, `1.1`/`1.2` variation, stock fallback): `camera-tested`
    PASS (2026-12-08).
- **Status:** `camera-tested` (user-reported functional PASS; this build is the basis for release
  `v0.2.0`).

---

## 8. v0.3.0 section-gate build (#114 fix) — `camera-tested` PASS (2026-12-12)

User-reported hardware results:

- **Build:** `v0.3.0` full-art + section gates (`port/scripts/section_gate.py`), version label `0.5`,
  `DCOLYMP/E1409999.BIN` = `de62a56ae6257dc2b2ffa7aa4861b0bd92f209428e2fe83bef1044dadfab0b45`.
- **Results:** boots in **ART** and in **P** (the #114 P-mode boot loop is gone); "everything passes"
  on the checklist (repeated P cold boots with a film look, A/S/M/ART boots, ART capture with
  grain / halation / split looks).
- **Version label:** a `0.1`-labelled build then installed over this `0.5` build — the updater does
  **not** require a higher version (the old AGENTS rule was wrong).
- **Release artifact:** `v0.3.0` rebuilt with label `0.3`
  (`aabd0f0c85a04803566976defd50b9a17b1a0b8f4adb66e8cce62c55183c13c0`); its only byte difference from
  the tested build is the UTF-16 version string at `0x6121bfc0` (`0.5` → `0.3`).
- **Earlier failures, same root cause:** `v0.3.0-bootdiag` (fw 0.4) looped in every mode — its hook in the
  Section 1 LV-init jumped into the not-yet-copied Section 2 tail. Do not flash that recipe.
- **Not covered:** Color Creator film-sims (disabled in v0.3.0, #115).

## 9. #113 Bloom / Clarity "Glow" row + live-view Bloom — superseded by §10 (camera-tested in v0.3.0)

- **Build:** `v0.3.0-glow` (= `v0.3.0` + #113), fw label `0.3`, `dist/v0.3.0-glow/DCOLYMP/E1409999.BIN` =
  `53f3e46511da77ec0e7810d58059e3fada46b6e2aaf1b4997574b244bff97d68`. Recipe `port/releases/v0.3.0-glow/edits.json`.
- **Test pack:** `dist/v0.3.0-glow/test_looks/EM10MOD/LOOKS.BIN` (`port/scripts/make_glow_test_looks.py`):
  ART slots 1.1 `Bloom 2`, 1.2 `Bloom 5`, 2 `Clarity 3`, 3.1 `Clarity 5`, 3.2 `Bloom Red 4`, 4 `Halo Red 4`,
  5.1 `Grain+Bloom 3`, 5.2 `No Effect`. The shipping starter pack (`EM10MOD/LOOKS.BIN`) sets no effect, so use
  it only for the Glow-row checks.
- **What changed (all `emulator-only`, `verify_glow_emu.mjs`):** new 8th ART-submenu row **Glow**
  (page 412 / sid 890: Look / Off / Bloom / Bloom+ / Clarity); Glow and Halation are independent
  (Halation `Off` no longer removes a look's Bloom/Clarity; Glow + Halation stack); stills-LV (`0x0030`)
  Bloom preview through the stock LV Soft Focus entry.

| # | Check | Expect | Result |
|---|---|---|---|
| G1 | Boot in ART, P, A, S, M (cold, twice each) | no loop / hang (#114 regression) | |
| G2 | Picture Mode → ART → `right`: last row reads **Glow**, value shows `Look`; pick each value, back out, reopen | readout follows the picked value (page→sid rule) | |
| G3 | Starter pack, any look, Glow `Bloom` vs `Off` (JPEG) | soft glow vs none | |
| G4 | Glow `Bloom+` vs `Bloom` | stronger glow | |
| G5 | Glow `Clarity` vs `Off` | crisper large-scale local contrast, no colour shift beyond mild halos | |
| G6 | Test pack 1.1/1.2 with Glow `Look` | Bloom 2 weaker than Bloom 5 | |
| G7 | Test pack 2 / 3.1 with Glow `Look` | Clarity 3 weaker than Clarity 5 | |
| G8 | Test pack 4 (`Halo Red 4`) + Glow `Bloom` | red halo **and** glow together | |
| G9 | Test pack 1.2 + Halation `Off` | Bloom still present (independent rows) | |
| G10 | Live view with Glow `Bloom` vs `Off` | glow visible in LV; LV smooth (frame rate ~unchanged), colours match the non-glow LV | |
| G11 | Live view with Glow `Clarity` / test pack 4 | no LV change (stills only) | |
| G12 | Movie in ART mode with Glow `Bloom` (FHD record a few s) | records normally; note whether the glow is in the clip | |
| G13 | Burst (Sequential L) 5 frames with Bloom + Grain (test pack 5.1) | all frames saved, no stall | |
| G14 | RAW+JPEG with Glow `Bloom` | `.ORF` saved, untouched | |
| G15 | Remove `LOOKS.BIN`, reboot | stock ART behaviour, no Glow effect | |

## 10. v0.3.0 (final) = #114 gates + #113 Glow + LV SCP Picture Mode tile — `camera-tested` PASS (2026-12-13)

- **Build:** flashed as provisional tag `v0.3.1`, fw label `0.3`, `DCOLYMP/E1409999.BIN` =
  `0dd624ac16e07ba33ea05487f3cf60e7bc228086698a1741e78f2c25538f6959`. Renamed to **`v0.3.0`**:
  `port/releases/v0.3.0/edits.json` was rebuilt with `--force-release` (the tag was never published) and gives
  that **same SHA**. The `v0.3.1` recipe was removed. The earlier `v0.3.0` recipe (§8, `aabd0f0c…`) is in git
  history at `13ec395`. Test pack: `dist/v0.3.0/test_looks/EM10MOD/LOOKS.BIN`.
- **Result:** user reports that the intended features (Glow row, live-view Bloom, SCP tile) pass on camera.
  The detailed §9/§10 checklists were not returned item by item.
- **Open issue, seen once:** P mode, test-pack `Bloom 5` (ART1 II slot, stock base Pop Art II), about 3 shots
  back to back. The screen went black, the camera stopped responding, and only a battery pull recovered it.
  About 2 of the frames were saved. Repeating it did not trigger the freeze again. Leads (`analysis/guess`,
  not proven):
  1. Live-view Bloom (`hl_wl_lv`) sets `job+16 |= 0x80` on stills-LV jobs (`0x0030`) for any ART base, so a
     Pop Art slot runs the stock LV Soft Focus route (`0x6036b00d`, C12) instead of its own LV route. Stock
     only does that for the Soft Focus filter. If the LV Soft Focus buffers are planned only for a Soft Focus
     picture mode, LV restarting while the previous still is still in the 3-pass Soft Focus route could
     collide. That would fit "rapid shots only, intermittent".
  2. The ART builder (`0x60365d27`) picks LV SF only for `job+11341` classes 4..8 and otherwise picks the 3-pass still
     route. If a `0x0030` job ever carries class 0..3 (e.g. during rec-view → LV transition), the still route
     would run on an LV frame. The class is a byte in the struct at `job+11308` (+33), with no direct store found
     in stock code.
  - Next data to collect if it recurs: slot, drive mode (single/sequential), image quality (JPEG/RAW+JPEG),
    rec-view setting, and whether the card-access LED was lit when it froze. A/B test: the same rapid-fire
    sequence with Glow `Off` (no LV Bloom) vs `Bloom`, and on the Soft Focus slot (ART2) vs a Pop Art slot.
- **SCP tile (emulator-only so far):** P mode, Custom Menu C1 → Control Settings → P/A/S/M = LV-SCP, Picture Mode =
  an assigned ART slot (e.g. ART3 II = Kodachrome 64 with the starter pack). OK → Super Control Panel:
  - [ ] Picture Mode tile shows the slot badge (same dark pill as Live View / Live Control), no "ART3 II" text.
  - [ ] Cursor on the tile → header (long line) shows the film name ("Kodachrome 64"), not "Pale&Light Color II".
  - [ ] Switch to a non-ART mode (Vivid, Monotone, e-Portrait) from the panel: tile looks stock, nothing misplaced.
  - [ ] Picture Mode = an empty slot / no `LOOKS.BIN`: stock "ARTn" tag + stock name.

## 11. v0.4.0 camera test = ART + Color Creator (#117) + Lowest S/S (#101) + Sharpness Off (#38) — `camera-tested` 2026-12-13: CC FAIL, rest PASS

- **Build:** `dist/v0.4.0-rc1/` (built as `dist/v0.4.0/`), recipe `port/releases/v0.4.0-rc1/edits.json` (committed as `port/releases/v0.4.0/`, renamed after the CC fail), fw label `0.4`,
  `--film-entry full-ux --sharp-off` (target `caduceus_both_full_ux` + `feature_sharp_off`; `feature_min_ss` is in
  the target). `DCOLYMP/E1409999.BIN` = `cc80315071022456e1b119ca73f17a50431ed1beeab6b9f4b556c59fe53b42ee`,
  restore `9de6891f…`. Starter pack (clamped to the panel ranges) in `EM10MOD/LOOKS.BIN` (`e998cd21…`). Recipe rebuilds
  byte-identical via `--from-edits` (`emulator-only` checks on this exact recipe/tree: Phase 3 regression, binary audit,
  release-artifact ART + CC boots, sharp_off, min_ss, CC quick menu, ART UX, Glow, split, section gates).
- **Result (user-reported, 2026-12-13, build `cc803150…`):**
  - **11.1 FAIL:** the Color Creator capture crash (#115) is **still there** on the first item (colour look,
    ART sliders non-Look). 11.1–11.4 not run. The #117 Phase 1 hypothesis (ART-only passes on key-11 jobs) is
    therefore **wrong or incomplete**.
  - **11.5 PASS:** Lowest S/S (#101).
  - **11.6 PASS:** Sharpness Off (#38), visual. EXIF of the two test shots (`PC130241.JPG`, `PC130242.JPG`,
    Natural picture mode with a look, ISO 200 / 3200): `SharpnessSetting -5`, `PictureModeSharpness -5`.
  - **11.7 ART PASS** for all 6 panel looks (the user wants them in the shipped pack). Color Creator: crashes
    on Hue 0, so not testable.
- **Follow-up discriminators on rc1 (user-reported, 2026-12-13, no reflash):**
  1. Crash comes after pressing the shutter; **no image saved** (v0.3.0 saved the JPEG).
  2. All ART rows on Look, CC Hue 0: still crashes. The SD icon blinks with live view for 20+ s, then a freeze
     that needs a battery pull. The ART sliders are not the trigger.
  3. CC Hue past the last look (stock CC, `LOOKS.BIN` loaded): **no crash**.
  4. No `LOOKS.BIN`: **no crash**.
  5. **JPEG only**, same settings as 2: **no crash**.
  → Needs a Caduceus look resolved in Color Creator **and** RAW recording. The long hang points to an image
  job that never completes (deadlock/timeout), not a data fault. Diagnostic builds: §13.
- **Pre-flight:** battery 100%; separate labelled restore card with `dist/v0.4.0/restore/E1409999.BIN` in
  `DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid; delete
  `DCOLYMP/*.BIN` from the shooting card after flashing. RAW+JPEG for every shot below.

### 11.1 Color Creator capture safety (#115 / #117 Phase 1) — the crash that blocked v0.3.0
Before you start: in an ART slot's submenu set **Grain = Med, Halation = Med, Glow = Bloom, Shadow Tint = any colour**.
These are the settings that crashed v0.3.0 CC captures. Then switch Picture Mode to **Color Creator**.
- [ ] Hue on a colour look (e.g. Portra 400): 3 shots in a row. JPEG **and** ORF saved, rec-view returns to live
      view, no black screen.
- [ ] Hue on a mono look (HP5 Plus / Tri-X): 3 shots. JPEG + ORF, no black screen.
- [ ] Sequential low (burst) 5 frames on a colour look: all saved, camera keeps responding.
- [ ] Power-cycle, shoot once in CC: no boot loop, look still applied.
- Expected by design: CC looks show **no grain, halation or glow** (ART-only in 0.4.0). The ART sliders do not
  affect CC.

### 11.2 Color Creator values drive the look (#117 Phase 2)
Same scene, tripod if possible, one look:
- [ ] Vividness −4 / 0 / +3: saturation visibly lower / as designed / higher in live view **and** the JPEG.
- [ ] Highlight −7 / +7: highlights visibly darker / brighter. Note whether +7 clips harshly (it moves both the
      stock curve and the look's Whites).
- [ ] Shadow −7 / +7: shadows visibly crushed / lifted.
- [ ] ORF opened in a raw converter looks the same at every setting (RAW untouched).
- [ ] Remove `EM10MOD/LOOKS.BIN`: Color Creator behaves 100% stock (the ring tints the image, Vividness is stock).

### 11.3 Color Creator shows the film sim (#117 Phase 3a)
- [ ] Shooting Menu → Picture Mode: the Color Creator entry reads the selected look's name instead of
      "Color Creator". Note where else the name appears (SCP tile header, CC screen title, info display).
- [ ] With the 6-look panel pack (§11.7), Hue 6 or higher: stock "Color Creator" text and stock CC colour.
- Not in 0.4.0: the hue ring is not recoloured per look (spike: no-go, `port/docs/cc_quick_menu.md`).

### 11.4 ART regression (unchanged path, must still pass)
- [ ] ART slot with grain + halation look (e.g. starter pack grain 2/3 look): grain and halo visible, JPEG + ORF.
- [ ] Glow = Bloom on an ART slot: live-view Bloom still shows.
- [ ] SCP tile / sidebar / names as in v0.3.0.

### 11.5 Lowest S/S (#101)
- [ ] Custom Menu D1: "Lowest S/S Setting = Auto" under ISO-Auto Set; ISO-Auto Set still opens its stock screen.
- [ ] OK on the row opens the picker (up = faster). Pick 1/250: the row reads 1/250.
- [ ] P/A, ISO Auto, dim light: Auto = stock; 1/250 keeps the shutter at 1/250 or faster and ISO rises first. S/M unaffected.
- [ ] Value survives a power cycle.

### 11.6 Sharpness Off (#38, `--sharp-off`)
Tripod scene with fine text and a dark-on-bright edge, ISO 200 and 3200 (`port/docs/tier0_sharp_shading.md` §4):
- [ ] A look on an ART slot is visibly softer with no halo rim than v0.3.0 (or Natural at Sharpness 0).
- [ ] Natural (0 and −2) and an unassigned ART slot are unchanged.
- [ ] Play back and cycle every INFO page on a look shot: no hang.
- [ ] `exiftool -Olympus:Sharpness` on a look JPEG: report the value (−5 expected).
- [ ] Color Creator look: also softer? (CC job sharpening class not yet checked; report what you see.)
- Live view stays sharpened by design.

### 11.7 Control Panel export (cakelesscoder/caduceus-ep7#96) — optional, second card swap
Copy `dist/v0.4.0/test_looks_panel/EM10MOD/LOOKS.BIN` (`948e1600…`, 6 looks, exported by the PR's panel build) over
`EM10MOD/LOOKS.BIN`, power-cycle. All on-camera rows on "Look". `emulator-only`: all 6 load in ART and CC.
- [ ] ART picker shows the 6 names on ART slots 1..6 (Pop Art I … Light Tone): Split Glow, Split Only, Glow Only,
      Halo Red, Clarity Pop, HSL Shift.
- [ ] ART, live view + JPEG: Split Glow = teal shadows/orange highlights + bloom; Split Only = strongest split;
      Glow Only = amber bloom; Halo Red = red halo; Clarity Pop = crisper + punchy colour; HSL Shift = obvious hue shift.
- [ ] Color Creator Hue 0/1: split + HSL visible, **no** glow (effects are ART-only in CC). Hue 6: stock CC.

## 12. v0.4.0 release smoke test (ART-only) — `camera-tested` PASS (2026-12-13)

- **Build:** `dist/v0.4.0/`, recipe `port/releases/v0.4.0/edits.json`, fw label `0.4`, `--film-entry full-art --sharp-off`
  (target `caduceus_art_ux` + `feature_sharp_off`; `feature_min_ss` included). `DCOLYMP/E1409999.BIN` =
  `55c7115a5443ed5397be95de82ca4857a1f765bcbeafac936e36fd8655e625fb` (includes the #119 ART Sharpness row; same image as the
  peer's `v0.4.0-rc2`), restore `9de6891f…`, `EM10MOD/LOOKS.BIN` =
  `bd30fb34…` (starter pack with the 6 Control Panel looks). Color Creator code is not in this build (stock CC).
- **Result (user-reported, 2026-12-13):** PASS on every §12 item, build `55c7115a…` (the user confirmed the
  #119 Sharpness row was present and worked).
- **Why a smoke test:** compared with rc1, Color Creator is dropped and the shared grain/halation/gamma code has
  shifted, so this is a different binary even though its ART paths match rc1.
- **Pre-flight:** battery 100%; separate labelled restore card with `dist/v0.4.0/restore/E1409999.BIN` in
  `DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid; delete
  `DCOLYMP/*.BIN` from the shooting card after flashing. RAW+JPEG.
- [ ] Setup → Firmware shows Caduceus 0.4. Cold boot in P, A, ART: no boot loop.
- [ ] ART picker: Portra 400 on Pop Art I; Split Glow on Grainy Film I; HSL Shift on Bleach Bypass II.
- [ ] ART captures (JPEG + ORF, no black screen): a grain look (HP5 Plus), Split Glow, Halo Red, Clarity Pop; one
      with the ART submenu Grain = Med + Halation = Med; a 5-frame burst.
- [ ] Lowest S/S row still in Custom Menu D1 and works as in §11.5.
- [ ] A look shot: EXIF `SharpnessSetting -5` (as §11.6).
- [ ] #119 Sharpness row (`port/docs/tier0_sharp_shading.md` §5): ART submenu page 2, under Glow, reads **Look**.
      Off / Low / Med / Camera visibly differ on a detailed scene (EXIF Sharpness -5 / -5 / -3 / -1 / camera's own).
      The value survives a power cycle. Pin Hole III with no `LOOKS.BIN` still shoots (stock).
- [ ] Picture Mode → Color Creator: stock behaviour, stock colours, a capture saves JPEG + ORF.

## 13. Color Creator crash diagnostics (#115/#117) — derived from rc1 — `camera-tested` 2026-12-13: both CRASH

Two `0x100`-only diagnostic builds, made by editing the rc1 recipe (no new code), not releases. Same fw label 0.4,
same restore (`9de6891f…`) and pre-flight as §11. Flash one, test, then the other.

| Tag | DCOLYMP SHA-256 | Change vs rc1 | Tests |
|---|---|---|---|
| `v0.4.0-diag-cc-noprop` | `9bda10dcbb05999fe7bb91d5aa53234ce15d3263533db0abed8d0a6d5400b637` | the 4 prop-getter calls in the CC look path (Hue in `cc_lookup`, Vividness/Highlight/Shadow in `cc_trim`) → `clr d0`: the image always uses look 0 with no trims | do the CC-specific live prop reads during capture trigger the hang? |
| `v0.4.0-diag-cc-noosd` | `faffb34e6c3dfea1f31f5e5bd43c20a31343613864af98cd31d0a0ddf053bf1c` | the 5 global OSD hooks (`osd_string_get`, `osd_icon_draw`, 3 × SCP tile) not installed: stock menus/badges/names | does `feature_art_ux` UI code running during save/rec-view trigger it? |

Per build, RAW+JPEG, all ART rows on Look, Picture Mode Color Creator Hue 0 (`v0.4.0` starter pack):
- [ ] 3 single shots: JPEG + ORF saved, no hang.
- [ ] 5-frame sequential burst.
- [ ] (noprop only) the picture shows look 0 (Portra 400) at any Hue below 30; the menu name may still follow Hue.
- **Result (user-reported, 2026-12-13):** `v0.4.0-diag-cc-noprop` **crashed like before**;
  `v0.4.0-diag-cc-noosd` **crashed like before**. Neither the CC look-path prop reads nor the `feature_art_ux`
  OSD/SCP hooks are the trigger. Analysis and next steps: `port/docs/cc_quick_menu.md` "Camera results".

## 14. v0.4.0 + #39 IR swap + 4K 150M camera test — superseded by §15 (not flashed separately)

- **Build:** `dist/v0.4.0-test-ir-4k/`, recipe `port/releases/v0.4.0-test-ir-4k/edits.json` = the camera-tested v0.4.0
  (`55c7115a…`) + 7 added edits, none changed (`--film-entry full-art --sharp-off --ir-swap --movie-4k-150`, fw label 0.4).
  `DCOLYMP/E1409999.BIN` = `58c0e38e494aa5a69ec4e1faaced09159952a37986d5dbe44e0c66c931ee43bf`, restore `9de6891f…`,
  starter LOOKS `bd30fb34…`. `emulator-only`: ir_swap, movie bitrate, sharp_off, sharp_menu, min_ss, art_ux, release-artifact
  boot, `--from-edits` byte-identical.
- **Pre-flight:** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in `DCOLYMP/`; never power off /
  open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **IR swap (global, every mode):** on a normal (non-IR) body, red and blue are expected to swap.
  - [ ] P mode JPEG of a scene with blue sky / red object: R and B swapped; a grey card stays neutral after WB.
  - [ ] Live view: note whether it is swapped too (the hook is in the dev-stage CCM; LV is unknown).
  - [ ] ORF opened in a raw converter: normal colours (expected: RAW untouched).
  - [ ] ART look shot: still saves JPEG + ORF; no boot loop on a cold boot in P and ART.
- **4K 150M** (V30 or faster card):
  - [ ] Movie 4K 30p, record ≥ 1 min: no "card too slow" stop; the file plays. Bitrate check with
        `exiftool -AvgBitrate` (or file size ≈ 1.1 GB/min; stock 100 M ≈ 0.75 GB/min).
  - [ ] Same for 25p and 24p (short clips).
  - [ ] FHD clip: unchanged, stock bitrate.
- **Afterwards:** flash `dist/v0.4.0/` back (IR swap is global).

## 15. v0.4.1-test-all = v0.4.0 + IR swap + 4K 150M + vertical-video rotation — `camera-tested` 2026-12-13: PASS

- **Build:** `dist/v0.4.1-test-all/`, recipe `port/releases/v0.4.1-test-all/edits.json` = the released v0.4.0 (`55c7115a…`)
  + 12 added edits, none changed (`--film-entry full-art --sharp-off --ir-swap --movie-4k-150 --video-rot`, fw label 0.4).
  `DCOLYMP/E1409999.BIN` = `86c652a774966330193894337913f6936e7e2a3d8aaf36923a049a4d07bc826d`, restore `9de6891f…`,
  starter LOOKS `bd30fb34…`. `emulator-only`: ir_swap, video_rot, movie bitrate, sharp_off, sharp_menu, min_ss, art_ux,
  glow, release-artifact boot, `--from-edits` byte-identical. Supersedes the separate `v0.4.0-test-ir-4k` (§14) and
  `v0.4.1-test-rot2` builds.
- **Pre-flight:** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in `DCOLYMP/`; never power off /
  open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **IR swap:** the §14 IR items (global R↔B swap on a normal body; ORF unaffected; note live view).
- **4K 150M:** the §14 4K items (V30 card, ≥ 1 min 4K 30p, ~1.1 GB/min, 25p/24p, FHD unchanged).
- **Vertical video** (`port/docs/video_rotation.md`; check with `ffprobe -show_streams` or `exiftool -Rotation`):
  - [x] Level clip: no rotation; plays on camera and computer as before.
  - [x] Vertical clips, grip up and grip down: one −90, one +90; each plays upright on a computer and a phone.
  - [x] Upside-down clip: ±180.
  - [x] Level clip straight after a vertical one: no rotation.
  - [x] Start vertical, rotate during the clip: keeps the start orientation (by design).
  - [x] A rotated clip plays on the camera. A clip that won't play: keep it, shoot a level clip, report.
- [x] Stills regression: an ART look shot saves JPEG + ORF; cold boot in P and ART, no loop.
- **Result (user-reported, 2026-12-13):** PASS on all four §15 groups, build `86c652a7…`: IR swap, 4K 150M,
  vertical video, stills regression. The user reported group-level PASS (no per-item detail; IR live-view swap and the
  measured bitrate were not reported separately).

## 16. v0.4.1-test-cc = v0.4.0 + Color Creator film-sim quick menu (#117) with the #115 capture fix — **16.2 FAIL** (2026-12-13)

- **Build (flash this one first):** `dist/v0.4.1-test-cc/`, recipe `port/releases/v0.4.1-test-cc/edits.json`
  (`--film-entry full-ux --sharp-off`, fw label 0.4): the v0.4.0 module set + the Color Creator entry. No Tier-1 flags
  (IR swap hooks the same CCM stage a CC capture runs). `DCOLYMP/E1409999.BIN` =
  `f4e145318363a6c30389c9ddf1cd707e367b3a88d53a6c83b051aefc8732680f`, restore `9de6891f…`, starter LOOKS `bd30fb34…`.
- **Stacked build, only after §16 passes:** `v0.4.1-test-all-cc` (`--film-entry full-ux --sharp-off --ir-swap
  --movie-4k-150 --video-rot`), `DCOLYMP/E1409999.BIN` = `d95bee2ca0d3286c465b19e9d0834bb8800ddf508bc82df80f9b0d032c9a3983`:
  then the §15 items plus one CC look RAW+JPEG capture.
- **The fix (`analysis/guess`, `port/docs/cc_quick_menu.md` "v0.4.1 fix attempt 2"):** Sharpness Off is ART-only
  (Color Creator keeps stock Sharpness), and with Vividness, Highlight and Shadow all 0 a CC look uses the `LOOKS.BIN`
  record directly (the camera-tested minimal-CC data path, no `cc_rec` copy). This assumes two causes: v0.3.0's (fixed
  by #117) and a new one in rc1 (the symptom changed from "JPEG saved" to "nothing saved").
- **`emulator-only`:** Phase 3 regression, binary audit (0 gap bytes, 0 `clr aN`), CC quick menu (36 trim cases incl.
  neutral → LOOKS.BIN record, names, CC gamma ignores the ART split sliders via picture mode), Sharpness: CC look → stock,
  ART look → −5 on this exact recipe; `--from-edits` byte-identical (both recipes). ART-only recipes unchanged
  (v0.4.0 `55c7115a…`, v0.4.1-test-all `86c652a7…` rebuild identical).
- **Pre-flight:** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in `DCOLYMP/`; never power off /
  open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after
  flashing. **RAW+JPEG for every shot**, all ART submenu rows on Look.

### 16.1 Control
- [x] ART slot with a look (Portra 400 on Pop Art I), RAW+JPEG, 2 shots: JPEG + ORF, no hang.
- **Result (`camera-tested` 2026-12-13): PASS**, with one cosmetic regression: booting into ART slot 1.1 (Portra 400)
  shows the stock ART effect frame around the image again (`known_issues.md` §3); switching to another film sim and
  back removes it. The user remembered it as fixed. v0.4.0 uses the `full-art` entry; this build uses `full-ux`, like
  v0.3.0, where §3 was first logged (`analysis/guess`: the frame comes with the `full-ux`/`both` entry).

### 16.2 Color Creator, dials neutral (the sharpness fix alone)
Picture Mode → Color Creator, Hue 0 (Portra 400), **Vividness 0, Highlight 0, Shadow 0**.
- [ ] 3 single shots: JPEG + ORF saved, rec-view returns, no blinking-SD hang.
- [ ] A mono look (HP5 Plus / Tri-X Hue): 2 shots.
- [ ] 5-frame sequential burst on Portra 400.
- [ ] EXIF of one shot: `exiftool -Olympus:Sharpness -Olympus:PictureMode*` (expect the camera's own value, not −5).
- If this crashes, stop and report: neither change was the trigger (next: recipe bisection, `cc_quick_menu.md`).
- **Result (`camera-tested` 2026-12-13): FAIL on the first shot.** RAW+JPEG, CC Hue 0 (Portra 400), dials 0. The SD
  icon kept blinking and no file was saved. New: live view did **not** freeze this time (rc1 froze after 20+ s).
  No further tests on this build (16.3/16.4 not run). Reading: neither Sharpness Off on CC nor the `cc_trim` copy is
  the trigger (fix attempt 2 falsified). Next: §17 module bisection.

### 16.3 Color Creator, one dial trimmed (adds the cc_trim copy)
- [ ] Vividness +1 (Highlight/Shadow 0): 3 shots + a 5-frame burst. JPEG + ORF, no hang.
- [ ] Highlight +3, Shadow −3: 2 shots.
- If 16.2 passes and this crashes, report: the `cc_trim` copy is a trigger.

### 16.4 #117 features (only if 16.2 and 16.3 pass)
- [ ] Vividness −4 / 0 / +3 visibly change saturation (live view and JPEG); Highlight/Shadow ±7 visibly move
      highlights/shadows. ORF in a raw converter looks the same at every setting.
- [ ] Picture Mode menu / SCP tile: the CC entry reads the look name; Hue past the last look → stock "Color Creator"
      and stock colours (and saves JPEG + ORF).
- [ ] Remove `EM10MOD/LOOKS.BIN`: Color Creator is 100% stock.
- [ ] Power-cycle, cold boot in P with CC selected: no boot loop; one more CC look shot.
- Expected by design: CC looks get no grain/halation/glow and no Sharpness Off (ART-only).

## 17. #115 module bisection (v0.4.1-diag-cc-*) — done 2026-12-13: cause is in grain/halation/halation_cpu/min_ss

Fix attempt 2 failed (§16.2), so neither Sharpness Off nor the `cc_trim` copy is the trigger. These five diagnostic
builds each hold a subset of the v0.4.1-test-cc modules. They use the same v0.4 code and are built through the
`--release` path, so each rebuilds byte-identically with `--from-edits port/releases/<tag>/edits.json`. None of them
includes `feature_sharp_off`. Base = `safety_step3_text`, `feature_sd_loader`, `feature_caduceus`,
`feature_sec6_ext` (minimal CC + the `cc_trim` code, which passes the record straight through with the dials at 0).

| # | Tag | Modules on top of base | `DCOLYMP/E1409999.BIN` SHA-256 |
|---|---|---|---|
| D1 | `v0.4.1-diag-cc-base` | none | `d4a0de69e2f9ec5dbd0a4bc7c04c70f75a57b8dbb461813f6822a00d62c9f0fd` |
| D2 | `v0.4.1-diag-cc-artux` | `art_atlas`, `art_ux` | `30595fd0e54428086fe0f3df470c7fde12f37d3bd0301c2ed1376e2591d12dc3` |
| D3 | `v0.4.1-diag-cc-noartux` | everything in v0.4.1-test-cc except `art_ux` and `sharp_off` | `c864c38dabd9d4bbb28346a0a9a32cbe868f648ecec1fcdcb17dd7bbbe4789dc` |
| D4 | `v0.4.1-diag-cc-gamma` | `gamma` | `b61fb35c68fa2812dbaae07bb8ef5cf0d53db06741820ae8b3b7a660230398bb` |
| D2a | `v0.4.1-diag-cc-artux-nodata` | D2 minus the 215 `art_ux` Picture Mode data spans (sid lists, pickers, value labels): `art_ux` code + hooks only. Recipe derived from D2 | `67b3c2a3c1753668ad7f4b223dab3f35955c15162ea7294eb18bfdb7d0bfe3b3` |
| D5 | `v0.4.1-diag-cc-hlcpu` | `grain`, `halation`, `halation_cpu` (WDT 10 → 30 s), `min_ss` | `e43eaa027e7abaad43c17b1ef72374fe42c5f866d523ec27ca95bdcf3a37dbe6` |

All builds use the same stock restore (`9de6891f…`) and the same starter `LOOKS.BIN` (`bd30fb34…`).
`emulator-only`: all five boot and pass the 36 CC trim/resolve cases of `verify_cc_quick_menu_emu.mjs` (later cases
need modules a subset leaves out). The section-gate verifier passes on D3/D4, 0 gap bytes, and `--from-edits` rebuilds
all five byte-identically.

**Pre-flight (every flash):** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in
`DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid, and wait for steady
blinking; delete `DCOLYMP/*.BIN` from the shooting card after flashing.

**Same test on each build:** P mode, **RAW+JPEG**, Picture Mode → Color Creator, Hue 0 (Portra 400), Vividness /
Highlight / Shadow 0. Take 3 single shots; then, if they pass, a 5-frame burst and 2 shots on a mono look (HP5 Plus).
Record PASS (JPEG + ORF saved) or FAIL (blinking SD, nothing saved). A FAIL needs a battery pull, then the next build.

**Order and reading:**
1. D1 base. Expect PASS (it repeats v0.3.0's camera-tested minimal-CC result). A FAIL puts the cause in the v0.4
   caduceus core or `cc_trim`/Sec 6 ext, and the other builds are not needed.
2. D2 + art_ux. A FAIL points at `feature_art_ux` (v0.3.0 bisection row 3 left only it out and passed colour looks).
   If D2 FAILs, flash D2a in the same session. FAIL → `art_ux` code/hooks; PASS → the Picture Mode data edits.
   On D2a stay in Color Creator: the ART menus point at stock item lists and may look wrong.
3. D3 everything except art_ux. Expect the opposite of D2. If D2 PASS and D3 FAIL, run D4 and D5 to split it.
4. D2 and D3 both FAIL → two causes, or one that needs art_ux plus another module; report and stop.

### Results
`camera-tested` 2026-12-13, CC Hue 0 (Portra 400), dials 0, RAW+JPEG:
- [x] D1 base: **PASS** (3 shots + burst; the HP5 shots were skipped, but D2 contains D1 and passed with HP5).
- [x] D2 artux: **PASS** (incl. HP5 Plus). D2a not needed.
- [x] D3 noartux: **FAIL**: first Portra 400 shot freezes the camera. Also **boot loop in P** on the first boot.
  Switching to ART broke the loop; a later power cycle into P booted.
- [x] D4 gamma: **PASS**.
- [x] D5 hlcpu: **FAIL**: freezes on the first Portra 400 shot. **Boot loop in P**; booted fine into ART mode
  and could then switch to P.

Reading: the capture freeze is in `feature_grain`, `feature_halation`, `feature_halation_cpu` (incl. the WDT
10 → 30 s edits) or `feature_min_ss`. `art_ux`, gamma, the core, `cc_trim` and Sharpness Off are cleared for a CC
look capture.

**P boot loop: still unexplained.** My first reading (`analysis/guess`) was that the ungated halation hooks reached
`cc_lookup`/`cc_trim` before those sections were copied. That is **wrong**: `resolve_look` only continues into the
CC path with a valid heap block P, and P exists only after the gated SD loader ran (all sections copied). The
`cc_entry` gate is kept anyway: since the §18 fix, the ART-only passes call `resolve_art_look` in the Sec 6
extension, so those hooks now do need it. Both loop builds had `feature_grain` (D3, D5); E1 (base + grain) was not
reported to loop.

## 18. #115 round 4: single-module split of the D5 group (v0.4.1-diag-cc-*) — done 2026-12-13: `feature_grain`

Same base and same test as §17. Each build adds one suspect (`halation_cpu` needs `halation`). Built with the §17 gate
fix, so the halation hooks are gated. A boot loop here would be new information, not the known gap.

| # | Tag | Adds to base | `DCOLYMP/E1409999.BIN` SHA-256 |
|---|---|---|---|
| E1 | `v0.4.1-diag-cc-grain` | `grain` | `df2f8d3f15fd3d468f59c148eac2da05cbb9570a0567197473712d9c39a304d6` |
| E2 | `v0.4.1-diag-cc-hal` | `halation` | `892c6cac07dcc14499303a465d670a21a256587e20a635441969100c6e692c70` |
| E3 | `v0.4.1-diag-cc-halcpu` | `halation`, `halation_cpu` (CPU halo + WDT 10 → 30 s) | `3c998f6058ea7abd4515a4d35b2ee37a8ddfe46f162c50e686b6596fdc10a186` |
| E4 | `v0.4.1-diag-cc-minss` | `min_ss` | `7fedfa9b10e9aa931a4551531d5bd9c02b7942050d798e26035e28d716ddad5a` |

`emulator-only`: all four boot and pass the 36 CC trim/resolve cases; `--from-edits` byte-identical; regression and
`--package-all` audit (0 gap bytes, 29 targets) pass with the gate fix.

**Test on each:** cold boot into P with Color Creator selected (note any boot loop), CC Hue 0 (Portra 400), dials 0,
RAW+JPEG, 3 shots, then a 5-frame burst and 2 shots on HP5 Plus. Pre-flight as in §17.

### Results
`camera-tested` 2026-12-13:
- [x] E1 grain: **FAIL**, freezes on the first photo.
- [x] E2 hal: **PASS**.
- [x] E3 halcpu: **PASS**.
- [x] E4 minss: **PASS**.

**Cause: `feature_grain` on a Color Creator look capture.** Portra 400 (CC Hue 0) has grain 1. E2/E3 do not clear
halation for CC looks *with* halation (Portra 400 has none). Same code path, so the fix covers it too.

Mechanism (`analysis/guess`, `emulator-only` for the code behaviour): the #117 gates test the job key
(`job+11308 == 2` = ART/Natural) as a stand-in for "not Color Creator". The key is not a picture-mode test. Stock
`effect_key_map` (`0x603570f3`) emits the key per job: for job types `0x100a`/`0x2006` it is the picture-mode code;
for other jobs it comes from a table on `capture+24014` with entries that emit key 2 (caller `0x603f78d6`). A
key-2 job during a CC capture then took `gr_level` → `resolve_look` → the CC look's grain → Grainy Film II
work-list on a job without the GF device/texture, as in v0.3.0. In om-emu, the E1 recipe builds the GF list for a
key-2 job while Color Creator is selected (`verify_grain_emu` #115 case fails on it).

**Fix (`emulator-only`):** `resolve_art_look` (cc_trim.s, Sec 6 ext): resolve_look that returns "no look" when the
picture mode is Color Creator (0x9481 == 9), whatever the job key. Grain, halation, CPU halo and grain-select use
it. Those passes then see a CC capture exactly like a CC capture with no look active, which passed on camera in
every build (rc1 "Hue past the last look"). Colour, tone, gamma and the trims still apply (they keep
`resolve_look`). ART-only builds are byte-identical (v0.4.0, v0.4.1-test-all). A CC-entry build with an ART-only
pass now needs `feature_sec6_ext` (build error otherwise; targets `caduceus_cc`, `caduceus_both`,
`caduceus_both_grain(_select)`, `caduceus_both_halation` gained it).

## 19. v0.4.1-test-cc2: Color Creator with the #115 fix — `camera-tested` 2026-12-14: PASS

| Build | Recipe | `DCOLYMP/E1409999.BIN` SHA-256 |
|---|---|---|
| **A/B first:** `v0.4.1-diag-cc-grain2` = E1 + fix (base + grain) | `port/releases/v0.4.1-diag-cc-grain2/` | `3c0c7bfbb56fe4b50443e0d494811275c29353dc64ed9026ea8986ef50450084` |
| **`v0.4.1-test-cc2`** = v0.4.0 set + Color Creator (`--film-entry full-ux --sharp-off`) | `port/releases/v0.4.1-test-cc2/` | `a072989fc940fc99645ca448c0d3ad53ed0eaea8af88041d7675f4e899cba4e8` |
| `v0.4.1-test-all-cc2` = test-cc2 + IR swap + 4K 150M + video rotation (only after test-cc2 passes) | `port/releases/v0.4.1-test-all-cc2/` | `f72d78eae2b8f222ddac702849a0262589ce60630bd116afe4fb0063735775d8` |

Restore `9de6891f…`, starter LOOKS `bd30fb34…` for all three.

`emulator-only`: Phase 3 regression, `--package-all` audit (29 targets, 0 gap bytes, 0 `clr aN`); on the exact
test-cc2 recipe: CC quick menu (trims, names, gamma, S1/S2), Sharpness (CC stock, ART −5), section gates, grain
and CPU halo verifiers incl. the new #115 cases. Negative controls: the #115 cases fail on the E1/E2 recipes.

**Pre-flight (every flash):** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in
`DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid, and wait for steady
blinking; delete `DCOLYMP/*.BIN` from the shooting card after flashing.

### 19.1 A/B on grain2 (one flash, confirms the mechanism)
- [ ] Cold boot into P with Color Creator selected (note any boot loop). CC Hue 0 (Portra 400), dials 0, RAW+JPEG:
      3 shots + 5-frame burst. E1 froze here. PASS = fix confirmed for grain.

### 19.2 test-cc2: Color Creator (all RAW+JPEG, ART rows on Look)
- [ ] Cold boot into P with CC selected: no boot loop (repeat 3 times).
- [ ] CC Hue 0 (Portra 400, grain 1), dials 0: 3 shots + burst. HP5 Plus (Hue 8, grain 3): 2 shots. Split Glow
      (Hue 6, Bloom) and Halo Red (Hue 23, halation): 2 shots each (E2/E3 never shot a CC look with an effect).
- [ ] Vividness +1, then Highlight +3 / Shadow −3: 2 shots each.
- [ ] #117 features: Vividness −4/0/+3 changes saturation; Highlight/Shadow ±7 move tones; the Super Control Panel shows
      the look name (seen on earlier builds); Hue past the last look → stock CC; no `LOOKS.BIN` → stock CC.
- [ ] ART control: slot 1.1 Portra 400 2 shots (grain still visible in ART), and note whether the boot frame
      (known_issues §3) shows.
- Expected by design: CC looks get no grain/halation/glow and no Sharpness Off (ART-only).

**19.2 result (`camera-tested` 2026-12-14, user report): capture PASS, UI FAIL.**
- Capture "working flawlessly" in Color Creator and ART (RAW+JPEG). ART names show the film names, and ART and CC
  photos get the looks (`LOOKS.BIN` from `dist/v0.4.1-test-cc2`). **#115 capture fix confirmed on camera.**
- (a) The CC look name does not show in the Super Control Panel.
- (b) ART: stock thumbnails and stock OSD icons in the Quick Menu, the ART slider menu and live view (Caduceus badges
  / atlas tiles missing).
- (c) Booting into ART on Portra 400 (slot 1.1) shows the stock ART frame (`known_issues.md` §3).
- All three block v0.4.1. Statically, the atlas (`0x60c50d86`) and badge (`0x60d05896`) hooks and their code are
  byte-identical in v0.3.0, v0.4.0 and test-cc2, and pass in om-emu on the test-cc2 recipe. The badges were last
  checked on camera in v0.2.0 (§7). Whether v0.4.0 shows them is unknown.

### 19.4 UI regression split (camera, 2026-12-14)
`camera-tested` controls: on test-cc2 the badges/thumbnails stay stock every time (re-opening the Quick Menu,
switching slots, booting in P then switching to ART); the CC SCP header reads the stock "Color Creator" (Swedish UI).
**v0.4.0 (full-art): the ART UI is correct everywhere** (OSD, SCP, Quick Menu, ART menu). So the regression comes from
the Color Creator entry. Around the ART UI, the CC entry adds only: (1) 77 B of CC-name code at the top of
`osd_str_hook`, which shifts the rest of the art_ux blob by 78 B (data from 4- to 2-aligned), and (2) the `cc_wb`
hook in `wb_gain_calc` (+ gate). Both builds below are test-cc2 minus one of them; recipes made by
`build_modules` with one module wrapped, rebuild byte-identical with `--from-edits`.

| Build | Change vs test-cc2 | `DCOLYMP/E1409999.BIN` SHA-256 |
|---|---|---|
| F1 `v0.4.1-diag-ui-noccname` | art_ux without the CC-name code (blob byte-identical to v0.4.0's) | `1961a370250da16567d98a59a3f67299b8609344de78b408cc456ca027a5e10a` |
| F2 `v0.4.1-diag-ui-nowb` | no `cc_wb` hook (CC WB wheel tint stays stock) | `b34d6d9c2aa62d8bcff26b6fe44135a63042dccddafd8b1ad3d7f2fa07fa046f` |

`emulator-only`: section gates, grain (#115 cases), art_ux / CC quick menu pass, except F1's expected CC-name checks.
Per build: badges in the Quick Menu, ART slider menu and live view; boot into ART on Portra 400 (frame?); one CC Hue 0
RAW+JPEG shot.
`camera-tested` 2026-12-14 (flash order: test-cc2 → v0.4.0 → F1 → F2):
- [x] F1: all badges and thumbnails correct; CC capture works; SCP CC title not noted; boot frame on Portra 400 present.
- [x] F2: all badges correct; CC capture works; **SCP CC title shows the look name**; boot frame present.
- The boot frame also reproduces on **v0.4.0** → pre-existing (`known_issues.md` §3), not a CC regression.
- The SCP CC name worked in an earlier CC build (user recollection, the v0.4.0 rc era), so (a) is a regression too.
- Reading (`analysis/guess`): removing *either* the CC-name code or the `cc_wb` hook fixes the UI, so no single
  piece is broken by itself; the code paths differ in nothing the ART badges use. Every build after test-cc2 in that
  session was correct, so a persisted camera setting reset by the v0.4.0 flash is as likely. Next: reflash test-cc2.
- [x] **test-cc2 reflashed (same bytes, `a072989f…`; recipe and source rebuild identical): PASS** (`camera-tested`
  2026-12-14). Badges, thumbnails and the SCP Color Creator look name are all correct. The first test-cc2 session's
  stock UI was **not** caused by the build. Cause unknown (`analysis/guess`: camera state at that flash, cleared by
  the next flashes). If it recurs: note the flash order and settings, then reflash before debugging the build.
  F1/F2 were diagnostics only.

**§19.2 verdict: PASS** for capture (#115) and the CC UI (#117): the Vividness / Highlight / Shadow trims also
pass (`camera-tested` 2026-12-14, user report). The boot frame is pre-existing (#137). §19.1 and §19.3 were not
needed (the release build replaces test-all-cc2; see §20).

### 19.3 test-all-cc2 (only after 19.2 passes)
- [ ] §15 items (IR swap, 4K 150M, vertical video) + one CC look RAW+JPEG capture.

## 20. v0.4.1 release smoke test — `camera-tested` 2026-12-14: PASS

- **Build:** `dist/v0.4.1/`, recipe `port/releases/v0.4.1/edits.json` + `variants.json`
  (`--release v0.4.1 --film-entry full-ux --sharp-off --fw-version 0.4`; vertical-video rotation on by default).
  `DCOLYMP/E1409999.BIN` = `cd5b6184328ab17e3dab82282c0af39161dfc17df2118bd7d7a988f1d2a8d826`, restore `9de6891f…`,
  starter LOOKS `bd30fb34…`.
- **What it is:** the camera-tested `v0.4.1-test-cc2` (§19) plus the 5 `feature_video_rot` spans. All other 320
  spans are byte-identical to test-cc2. The 5 video spans are byte-identical to camera-tested `v0.4.1-test-all` (§15).
- **`emulator-only`:** `--from-edits` byte-identical; `verify_release_variants` 15 variants, 0 mismatched; CC quick
  menu, Sharpness (ART −5 / CC stock), section gates, grain and CPU halo (#115 cases), video rotation, ART UX, Atlas,
  SCP, Lowest S/S verifiers pass on this recipe. (`verify_halation_emu` is scoped to the no-CPU-halo target and fails
  the same way on v0.4.0; not applicable.)
- **Pre-flight:** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in `DCOLYMP/`; never power off /
  open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after.

Checklist (RAW+JPEG):
- [x] Setup → Firmware reads Caduceus 0.4. Cold boot in P and in ART (no boot loop).
- [x] ART: badges/thumbnails in Quick Menu, ART slider menu and live view; Portra 400 2 shots (grain visible).
- [x] Color Creator Hue 0 (Portra 400): 2 shots; Super Control Panel shows the look name; Vividness +2: 1 shot.
- [x] Movie with the camera on its side: plays upright on a computer/phone; a level movie unchanged.

**Result (`camera-tested` 2026-12-14, user report): PASS** on `cd5b6184…`, the release image.

## 21. #137 boot-time ART frame on slot 1.1: settings fix — `camera-tested` PASS (2026-12-14)
No build; the user's current build. Cause and mechanism: `known_issues.md` §3.
- [x] `EM10MOD/LOOKS.BIN` taken off the card (stock behaviour), booted in ART on Pop Art I, ART sidebar row 2
  (Art Effect) set to Off, `LOOKS.BIN` put back.
- [x] Booting into slot 1.1 (Portra 400) no longer shows the frame. **PASS.**
- Verdict: a stored stock Add Effect for Pop Art I, applied at boot before the looks load. Not a firmware bug in
  v0.4.x; no v0.4.1 blocker. #137 closed with the documented fix.

> **Do not flash** `v0.5.0-rc1`, `v0.5.0-rc2`, `v0.5.0-rc3`, `v0.5.0-test-flat`, `v0.4.1-test-all-cc` and `v0.4.1-test-all-cc2` (early code in Sec 7; see `port/docs/load_order_check.md`).

## 22. v0.5.0-test-flat: movie Log (#124, `--movie-log`) — not yet camera-tested

- **Build:** `dist/v0.5.0-test-flat/`, recipe `port/releases/v0.5.0-test-flat/edits.json`
  (`--release v0.5.0-test-flat --film-entry full-ux --sharp-off --movie-log --fw-version 0.5`; video rotation on by default).
  `DCOLYMP/E1409999.BIN` = `1db016604251aef27034e20bfaa2f6ecae32715eee0eccbef23d459cc271589a`, restore `9de6891f…`.
- **What it is:** v0.4.1 (§20) plus 3 spans: hook `0x6031c64e` → section gate `0x61378e30` → `ml_e` `0x6122bc00`
  (40 B). All other spans equal v0.4.1 except the firmware-version string (0.5). Detail: `port/docs/movie_log.md`.
- **Expected:** movie mode + picture mode **Muted** records with the firmware's hidden OM-Log curve (id 2001): flat,
  low-contrast, low-saturation image; live view in movie Muted is flat too (no View Assist). Everything else stock.
- **`emulator-only`:** `verify_movie_log_emu` on this recipe (only movie + Muted changes the +929 byte; gate closed =
  stock; E140 mapper/gamma give 2001 → log curve `0x604f59a8`); `verify_release_variants` 15 variants, 0 mismatched.
- **Pre-flight:** battery 100%; separate labelled restore card with `restore/E1409999.BIN` in `DCOLYMP/`; never power off /
  open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after.

Checklist (same scene, tripod, fixed WB and exposure where noted):
- [ ] Setup → Firmware reads Caduceus 0.5. Cold boot in P, ART and movie (no boot loop).
- [ ] Movie, Natural, FHD 10 s clip. Then movie, **Muted**, same exposure, FHD 10 s. Muted clip is clearly flatter
      (histogram bunched toward the middle, no deep blacks; waveform compressed) and less saturated than Natural.
      Live view in Muted already looks flat before recording.
- [ ] Movie Muted again with −1.7 EV: highlights hold, shadows lift in grading (note what the histogram shows).
- [ ] Stock picture modes unchanged in movie: Natural, Vivid, i-Enhance, Monotone, one ART filter, Color Creator
      clip each look as on v0.4.1.
- [ ] Stills Muted (P mode, JPEG): looks like stock Muted, not flat. A still taken in movie mode with Muted: stock Muted.
- [ ] Switch movie Muted → Natural → Muted without power-cycling: each clip follows the current mode (note any clip
      that keeps the previous look; the settings message lags one update on E-P7).
- [ ] 4K 30p Muted 10+ minutes continuous: no stop, no error, normal bitrate (file size ≈ v0.4.1), no unusual heat
      warning. Playback in camera works.
- [ ] HD 120p (High Speed) Muted short clip: records normally (flat or stock both acceptable; note which).
- [ ] Photos and ART looks as v0.4.1 (one Portra 400 shot, grain visible).

**Result:** _pending (user flashes and reports)._

## 23. v0.5.0-test-xpan: XPan 65:24 / 21:9 still aspects (#38, `--xpan`) — not yet camera-tested

- **Build:** `dist/v0.5.0-test-xpan/`, recipe `port/releases/v0.5.0-test-xpan/edits.json`
  (`--release v0.5.0-test-xpan --film-entry full-ux --sharp-off --xpan --fw-version 0.5`; video rotation on by default).
  Design and limits: `port/docs/xpan_aspect.md`. Everything below is `emulator-only` until ticked.
- **Pre-flight:** battery 100 %; labelled restore card with `dist/v0.5.0-test-xpan/restore/E1409999.BIN` in `DCOLYMP/`;
  never power off / open the door while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after flashing.
  If the camera hangs in Panorama/Wide: battery pull; if it then hangs at every boot (the aspect is kept), flash the restore card.

Stop at the first surprise. P mode unless stated, JPEG+RAW.

- [ ] 1. Boot, Setup -> Firmware shows `Caduceus: 0.5`. 4:3 live view, AF, a shot: unchanged.
- [ ] 2. SCP (OK) -> Image Aspect: options 4:3, 16:9, 3:2, 1:1, 3:4 **plus Panorama and Wide** (expected: text, possibly clipped or blank in the icon cell; note which). Also try Live Control (LV-C) and the main menu if it has an Image Aspect row (expected: blank label for Panorama/Wide in Live Control).
- [ ] 3. Select **Panorama**: live view shows the **16:9** view (expected, no XPan bars); the SCP value cell may still show 4:3 (known).
- [ ] 4. Shoot JPEG+RAW in Panorama: JPEG must be **5184 x 1920**, centred band of the 16:9 view; ORF opens; note the rec view and playback (letterbox vs squish), and the size readout ("0x0" expected).
- [ ] 5. Same in **Wide**: JPEG **5184 x 2224**.
- [ ] 6. In Panorama: open the **AF target selector**, move to all four corners, OK, back (upstream crashed here without the fix): no crash, 16:9 grid.
- [ ] 7. In Panorama: S-AF single point, C-AF+TR on a moving subject, face/eye priority on a face, spot metering marks, iAuto (half-press, shot, exposure sane), EVF and rear screen both.
- [ ] 8. Smaller sizes (M / S, e.g. 1280 x 480 / 1280 x 544) and JPEG only.
- [ ] 9. Power off/on in Panorama: comes back in Panorama; live view, AF and the selector work straight away.
- [ ] 10. Switch back to 4:3, 3:2, 16:9, 1:1, 3:4: live view, AF selector and file sizes unchanged from v0.4.1.
- [ ] 11. Movie mode with Panorama set as the still aspect: record a short clip (movie aspect is separate; expect stock).
- [ ] 12. ART filter + a Caduceus look in Panorama: shot completes, look applied.

**Result:** _pending (user flashes and reports)._

## 24. v0.5.0-probe-rs: electronic readout at M 1/4000 (#123 hybrid shutter probe, `--rs-probe`) — not yet camera-tested

- **Build:** `dist/v0.5.0-probe-rs/`, recipe `port/releases/v0.5.0-probe-rs/edits.json`
  (`--release v0.5.0-probe-rs --film-entry full-ux --sharp-off --rs-probe --fw-version 0.5`; video rotation on by default).
  **Diagnostic build, not for everyday use.** Research and design: `port/docs/hybrid_shutter_research.md` (H2).
  Costs: 106 B code (Sec 6 ext `0x6122bc40`) + 26 B section gate (Sec 7 tail `0x61378e30`). The `ir_swap` variants
  (`full-ux:ir_swap,video_rot`, `+movie_4k_150`) do not fit the gate pools and are left out of `variants.json`.
- **What it changes:** only when **M mode, exactly 1/4000, single frame, flash off, not in a silent (♥) drive mode**,
  the camera is told to use the electronic (silent-mode) readout instead of the mechanical shutter. Every other mode,
  speed and drive is stock. No AE change. Emulator checks cover only the decision (`emulator-only`); om-emu cannot run a capture.
- **Pre-flight:** battery 100 %; labelled restore card with `dist/v0.5.0-probe-rs/restore/E1409999.BIN` in `DCOLYMP/`;
  never power off / open the door / pull the card while the LED is solid (wait for steady blinking); delete
  `DCOLYMP/*.BIN` from the shooting card after flashing. If a probe shot hangs: battery pull, then go on with the
  other steps only if it boots normally; if it hangs at every boot, flash the restore card.

Bright daylight scene (sky or a sunlit wall), base ISO 200, flash closed, single-frame drive (□), JPEG+RAW.
Stop at the first surprise.

- [ ] 1. Boot, Setup -> Firmware shows `Caduceus: 0.5`. P mode: a shot is unchanged from v0.4.1 (mechanical click).
- [ ] 2. **M, 1/4000, f/8, single drive:** 3 shots. **Listen:** mechanical shutter click, or silent? Live view comes back
      normally after each shot (no freeze, no black screen, no error)? Image saved?
- [ ] 3. **M, 1/3200, f/8 (control, must be mechanical):** 3 shots. Click heard?
- [ ] 4. **Silent single (♥ □) at M 1/4000, f/8 (stock electronic reference):** 3 shots.
- [ ] 5. Compare 2 vs 3 vs 4 on a computer: exposure of 2 matches 4 (not 1 stop off), no banding, no partial or
      black frame, no double exposure, RAW opens.
- [ ] 6. `exiftool -DriveMode -ShutterType -ExposureTime -ShutterSpeedValue -Olympus:all` on one file of each: report
      DriveMode/shutter fields (expected for 2: "Electronic shutter" like 4; 3: mechanical / no electronic tag) and
      ExposureTime 1/4000 for 2 and 4.
- [ ] 7. M 1/4000 with the **flash up** (flash mode on): the camera should limit or refuse 1/4000 as stock; a shot
      must be mechanical/flash as stock (no hang).
- [ ] 8. M 1/4000 in **Sequential L** (2-3 frame burst): stock mechanical burst (the probe only acts in single drive).
- [ ] 9. A mode in bright light reaching 1/4000: stock mechanical (the probe is M-only).
- [ ] 10. After all steps: power off/on, a P shot, menu and playback work.

**Result (`camera-tested` 2026-12-14, user report, run on `v0.5.0-rc2`, which includes `--rs-probe`): PASS.**
1 PASS; 2 **silent** (electronic readout); 3 audible click; 4 PASS; 5 PASS; 6 files `PC140025/26` (1/4000) and
`PC140027` (1/3200): EXIF DriveMode is `Single Shot` with no electronic-shutter tag on any of them, ShutterType absent;
7 flash up: shutter limited to 1/250 (stock flash sync), so the probe does not act; 8, 9, 10 PASS.

## 25. #51 layout v2 (packed gates, core/halation relocated to the Sec 6 extension) — not yet camera-tested

- **Build:** `dist/v0.5.0-rc2/` (`--film-entry full-ux --sharp-off --xpan --movie-log --ir-swap --movie-4k-150 --rs-probe`,
  fw 0.5, layout v2). Every v2 build moves the shared look core (1,860 B) from the Sec 1 tail and halation +
  halation_cpu (1,664 B) from the Sec 7/3/4/9/1 tails into the Sec 6 extension (`0x61225000..`); the five core hooks
  (`cc_sel`, `cc_hl`, `fs_hook`, `art_key_hook`, `lv_mono_hook`) are now behind section gates; all gates are byte-packed.
  Emulator regression + max-stack boot/S1/S2 pass (`emulator-only`). The camera is the only test of the boot window.
- **Pre-flight:** battery 100 %; labelled restore card with `dist/v0.5.0-rc2/restore/E1409999.BIN` in `DCOLYMP/`;
  never power off / open the door / pull the card while the LED is solid (wait for steady blinking); delete
  `DCOLYMP/*.BIN` from the shooting card after flashing. Stop at the first surprise; a boot loop = restore card.

- [ ] 1. Boot in P, A, S, M, ART and Movie mode dial positions (cold boot each, ×2): no hang, no loop, live view up.
      Setup → Firmware shows `Caduceus: 0.5`.
- [ ] 2. All looks: step through every LOOKS.BIN ART slot and Color Creator look; live view tint/curve matches v0.5.0-rc1;
      one JPEG each for 3 ART looks + 2 CC looks (compare with rc1 shots: identical colour).
- [ ] 3. ART UX: sidebar rows, initials/atlas tiles, ART submenu pages (Grain, Halation, Glow, Sharpness), picker labels.
- [ ] 4. Color Creator: Hue/Vividness/Highlight/Shadow trims change the image as in v0.4.1; LV SCP Picture Mode tile.
- [ ] 5. Grain + Halation/Bloom/Glow look: still capture (RAW+JPEG) completes, effect visible; CC look with grain set
      does NOT freeze (#115 regression).
- [ ] 6. Opt-in smoke tests: `--sharp-off` (EXIF Sharpness −5 on an ART look), `--xpan` (Panorama/Wide aspects + frame),
      `--movie-log` (record 5 s in Muted → flat clip), `--ir-swap` (IR look), `--movie-4k-150` (4K clip records, bitrate),
      vertical video (portrait clip plays rotated), `--rs-probe` (§24 steps 2–3: M 1/4000 single = silent).
- [ ] 7. Lowest S/S menu (Custom D1) and Auto ISO shot.
- [ ] 8. Power off/on ×3, playback, menu, SD card swap with and without EM10MOD/LOOKS.BIN (stock looks without it).
- [ ] 9. Restore: flash `restore/E1409999.BIN`, camera boots stock, then reflash rc2.

**Result (`camera-tested` 2026-12-14, user report, build `dist/v0.5.0-rc2/`; rc1 never flashed):**
1. **FAIL: boot loop** on cold boot in P, A, S and M. ART boots fine, and from ART the dial can then be turned to
   PASM without a crash. Setup -> Firmware reports correctly. Movie-position cold boot not reported.
2. PASS (hard to judge colour with IR swap on). 3. PASS (CC and ART). 4. PASS. 5. PASS. 7. PASS.
6. Sharpness off PASS (`PC140019.JPG`: Sharpness −5 on Pale & Light Color). **XPan FAIL:** the SCP Image Aspect row
   shows 5 slots, right-aligned (looks like two empty slots on the left); one step past the right end the marker
   vanishes and the title reads `0x0`; one more step the same (`109x0` once). Both save very wide files. Live view is
   squished into 4:3. **4K 30p recording very laggy (~6 fps).** Remaining video tests (movie Log) aborted: IR swap
   makes flatness impossible to judge. rs-probe: see §24.
8, 9: not reported.

## 26. v0.5.0-probe-space: patch-space probe (Sec 1 / Sec 7 extensions, Sec 6 rest) — `camera-tested` 2026-12-15: boots, partial testing only

- **Build:** `v0.5.0-probe-space` (full-ux `--sharp-off` + video_rot default + `--space-probe`, fw label 0.5),
  recipe `port/releases/v0.5.0-probe-space/edits.json`, tree `dist/v0.5.0-probe-space/`
  (`DCOLYMP/E1409999.BIN` SHA-256 `9c74db96…3d44126d`). Fallback `v0.5.0-probe-space-early` (same without the Sec 6 rest,
  `--space-probe-early`): `dist/v0.5.0-probe-space-early/` (SHA-256 `4286bf44…92629100`). DIAGNOSTIC: research in
  `port/docs/space_sources.md` §4; emulator checks `emulator-only`.
- **What it changes:** the loader copies three more ranges at boot (Sec 1 +188 KiB, Sec 7 +272 KiB, Sec 6 +620 KiB),
  filled with test markers. Each time **Setup -> Firmware** opens, the probe checks them and shows the result in the
  Body row instead of `Caduceus: 0.5`: `1?7?6? : NNN`, where after each region number (1 = Sec 1, 7 = Sec 7, 6 = Sec 6 rest) **Y** = loaded, intact, its code ran; **N** = damaged/overwritten; **X** = not
  loaded; **C** = intact but its code returned a wrong value; **-** = not probed; NNN = how many checks since power-on.
  Everything else behaves as the v0.4.1-style full-ux build (Caduceus looks, sharpness off on looks).
- **Pre-flight:** battery 100 %; labelled restore card with `dist/v0.5.0-probe-space/restore/E1409999.BIN` in
  `DCOLYMP/`; never power off / open the door / pull the card while the LED is solid (wait for steady blinking);
  delete `DCOLYMP/*.BIN` from the shooting card after flashing. Write down every label you see (a photo of the screen
  is ideal).

- [ ] 1. Flash `v0.5.0-probe-space`. Does it boot normally to live view (no loop, no long black screen)? If it
      loops/hangs: battery out, flash the restore card, then flash `v0.5.0-probe-space-early` and continue with it
      (expect `6-`); note which build booted.
- [ ] 2. Right after boot: Setup -> Firmware. Record the Body row (expected `1Y7Y6Y : 00n`).
- [ ] 3. Use the camera ~5 min: P-mode stills, a RAW+JPEG burst (Sequential, ~20 frames), an ART filter shot with
      a Caduceus look (grain/halation), playback + zoom, a 4K movie of ~30 s, menus (Picture Mode, Color Creator),
      Wi-Fi/Bluetooth connect if handy.
- [ ] 4. Setup -> Firmware again: Body row (expected all `Y`, count higher than in step 2).
- [ ] 5. Power off/on, Setup -> Firmware once more (count restarts; letters must again be `Y`).
- [ ] 6. Restore the normal release (v0.4.1 or current) and delete `DCOLYMP/*.BIN` from the card.

Reading the result: `Y` for `1` / `7` in steps 2 and 4 = the Sec 1 / Sec 7 extensions are usable early space
(`camera-tested`); `X` = that loader word does not work as expected (do not use); `N` = something writes that RAM
(do not use; note when it first appeared). Same for `6` (Sec 6 beyond 0x6122c000). (The reset-head tail is not probed: rejected, AGENTS.md rule 4.)

**Result:** _pending (user flashes and reports)._

**Camera result 2026-12-15 (`camera-tested`, user report):** boots without issue. Photos with looks, grain and halation work. 4K 30p stutters with a film sim (slightly less than test-v2) and does not stutter in Muted; this build has no 150M option. The user said no full testing was done. Body row (user, `camera-tested`): `1Y7Y6Y : 002`, so the Sec 1 extension, the Sec 7 extension and the Sec 6 rest were loaded intact and their code ran. Limits: count 002 means few checks, and it was not stated whether this was before or after the use steps (burst, 4K, playback); a later check after heavy use and after a power cycle is still open. No feature uses these ranges yet. OPEN FAULT: the film-sim 4K clip from this build really records at about 10 fps (each picture stored three times; 30 of 90 frames unique); Muted (no 150M) has 120 of 120 unique at 92.9 Mbit/s. Details in `movie_4k_stutter.md`.

## 27. v0.5.0-rc3: legacy layout, movie Log + 4K 150M (fallback `rc3-nolog`) — `camera-tested` 2026-12-15: rc3 FAIL (boot loop), rc3-nolog boots

- **Build:** `dist/v0.5.0-rc3/`, recipe `port/releases/v0.5.0-rc3/edits.json`
  (`--film-entry full-ux --sharp-off --movie-log --movie-4k-150 --fw-version 0.5 --layout legacy`; video rotation on by
  default). `DCOLYMP/E1409999.BIN` SHA-256 `be177ecae376e39fe66c5d31fcb1473f7695e1a5a89d1d872390e3c30056d847`.
- **Fallback:** `dist/v0.5.0-rc3-nolog/` (same without `--movie-log`), `DCOLYMP/E1409999.BIN` SHA-256
  `f4d0b86674d576acee14701edf9bdaef97fd0575c201421d6fedfc69d39181f4`. Restore (`restore/E1409999.BIN`, both trees): `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`.
- **Against v0.4.1 (§20, camera-good):** same layout, same hooks and gates, plus 4K UHD 24/25/30p at 150 Mbit/s,
  movie Log (rc3 only) and the version label 0.5 (`analysis/guess`, recipe diff).
- **Not in this build:** IR swap (kept off), XPan (failed on rc2, fixed separately), layout v2, rs-probe. rs-probe
  already passed on camera (§24) and does not fit next to movie Log in the legacy layout (26 B gate, 24 B free).
- **Cause of the rc2 boot loop is not proven** (`port/docs/rc3_bootloop.md`); movie Log's hook is one of its leads, so
  step 2 is the real test.
- **Pre-flight:** battery 100 %; a separate, labelled restore SD card with `dist/v0.5.0-rc3/restore/E1409999.BIN` in
  `DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid (wait for steady
  blinking); delete `DCOLYMP/*.BIN` from the shooting card after flashing. Use a V30 card for 4K.
- **Keep the `EM10MOD/LOOKS.BIN` already on your card:** the one in these two trees is the builder's test pack, not the
  v0.4.1 starter pack, and comparisons with v0.4.1 need the same looks.
- **`emulator-only`:** full regression, binary audit, `verify_release_artifact` (boot, menu, S1/S2) on both trees,
  `verify_movie_log_emu` on the rc3 recipe, release variants 15/15 matched for both.

Checklist, most important first:
- [ ] 1. Flash rc3. Report: Setup → Firmware shows `Caduceus: 0.5` (yes/no).
- [ ] 2. **Cold boot ×2** in each of P, A, S, M, ART and Movie (power off, set the dial, wait 10 s, power on). Report per
      position: live view or loop/hang, and the **picture mode** and **Image Aspect** that were set.
      **Stop on any loop:** battery out, flash the restore card, then flash `v0.5.0-rc3-nolog` and repeat step 2.
      If rc3-nolog also loops: restore, stop, report.
- [ ] 3. Movie Log (rc3 only): same scene and exposure, one FHD 10 s clip in **Natural**, one in **Muted**. Report:
      Muted clearly flatter than Natural, in live view and in the file (yes/no). Then a still in Muted: looks stock
      (yes/no). Report any stopped recording or odd colours.
- [ ] 4. **4K 30p** and **FHD 30p**, 10 s each, picture mode Natural (no Caduceus look). Then both again with an ART slot
      that has grain or halation set. Report per clip: file fps and bitrate (ffprobe / exiftool) and whether live view
      or playback was laggy. If laggy, flash v0.4.1, shoot the same clip, and report its fps too.
- [ ] 5. Looks and Color Creator quick regression: two ART slots and one CC look, one JPEG each; a grain + halation
      still (RAW+JPEG) completes; CC look with grain set does not freeze. Report anything different from v0.4.1.
- [ ] 6. Portrait clip plays rotated; power off/on once; playback and menu work. Report pass/fail.

**Result (`camera-tested` 2026-12-15, user report):** `v0.5.0-rc3`: **FAIL, boot loop** (dial positions and picture
mode not reported). `v0.5.0-rc3-nolog`: **no boot loop**. Other checklist items, including 4K/FHD fps, not reported.
The only intended difference between the two is `--movie-log`, so movie-log causes the rc3 loop (the mechanism is
unknown; see `port/docs/movie_log_bootloop.md` when committed).
Extra detail (user, 2026-12-15): the rc3 loop was in **P with the picture mode set to a film sim** (not Muted); other
dial positions not reported. On rc3-nolog **4K 30p was smooth** (no measured fps; whether a look was active was not
stated), so `--movie-4k-150` in the legacy layout did not reproduce the rc2 4K lag; the rc2 lag cause is still unknown.

## 28. v0.5.0-test-xpan2: XPan / 21:9 strip and size title fixes (#38, `--xpan`) — `camera-tested` 2026-12-15: boots, menu fixed, label/preview issues remain

- **Build:** `v0.5.0-test-xpan2` (`--film-entry full-ux --sharp-off --xpan --fw-version 0.5`; video rotation on by
  default, no IR swap), **legacy layout** (not v2, which boot-looped in rc2), recipe
  `port/releases/v0.5.0-test-xpan2/edits.json`, tree `dist/v0.5.0-test-xpan2/`.
  `DCOLYMP/E1409999.BIN` SHA-256 `323b717c14abd14091d809548bf64e237e55859241491c2a407eff3764eed7e2`; restore
  `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`.
- **Against v0.4.1 (§20, camera-good):** same layout; adds `feature_aspect_pano` (XPan / 21:9) and the version label
  0.5; every other module's edits and all section gates are identical (`analysis/guess`, recipe diff).
  Emulator checks `emulator-only` (`verify_xpan_emu.mjs`, port/docs/xpan_aspect.md).
- **Changed since rc2 / test-xpan:** the SCP aspect strip order is 4:3, 16:9, 3:2, 1:1, 3:4, **XPan**, **21:9** (the
  last two are plain text), and the size title has values for XPan and 21:9.
- **Expected, not bugs:** **live view stays squished** for XPan / 21:9 (not changed). On the SCP strip the XPan and
  21:9 cells have **no icon**, only the text "XPan" / "21:9". The SCP grid's current-value aspect tile (shows 4:3 or
  nothing for XPan / 21:9) and the info-display aspect icon (**blank**) are not changed (no bitmaps for them).
- **Keep the `EM10MOD/LOOKS.BIN` already on your card** (the one in this tree is the builder's test pack).
- **Pre-flight:** battery 100 %; labelled restore card with `dist/v0.5.0-test-xpan2/restore/E1409999.BIN` in
  `DCOLYMP/`; never power off / open the door / pull the card while the LED is solid (wait for steady blinking);
  delete `DCOLYMP/*.BIN` from the shooting card after flashing.

- [ ] 1. Flash. Does it boot normally to live view (no loop, no long black screen)? If not, restore and stop.
- [ ] 2. SCP (OK), highlight Image Aspect, OK: seven cells, stock icons first, then "XPan" and "21:9"?
- [ ] 3. Step right through all seven: a highlighted cell at every step, and it wraps from 21:9 back to 4:3?
- [ ] 4. Title above the strip at each step (note it): 4:3 5184x3888, XPan 5184x1920, 21:9 5184x2224 (at L). Repeat
      for XPan with another image size (M or S) set.
- [ ] 5. Shoot one RAW+JPEG each in XPan and 21:9; note JPEG pixel sizes and whether playback shows them unstretched.
- [ ] 6. Photo of the live view in XPan and 21:9 with a round object centred (documents the distortion).
- [ ] 7. Power off/on with XPan set: still XPan?
- [ ] 8. Set aspect back to 4:3; normal stills, playback and a short movie behave as before?

**Result (`camera-tested` 2026-12-15, user report):** boots; the aspect menu is fixed. Remaining, quoting the user:
"The span label is a few pixels too wide and the other labels are inverted I.e. filled square with inset text." and
"when booting into e.g. xpan the preview for half a second looks correct, before applying the film recipe and changing
both the look and the aspect ratio of the preview to be squished into 4:3." Other items not reported.
Extra detail (user, 2026-12-15): the live-view change from correct to squished also happens in Natural, so no Caduceus
look is needed. "Span label" means the XPan label; the stock icons are filled boxes with inset text, while XPan / 21:9
are plain text.
Live view vs JPEG in XPan (user, 2026-12-15): the top and bottom edges of live view match the saved JPEG (no extra
height), but the picture is squished. This is the outcome predicted in `xpan_liveview.md` (source crop already 65:24,
output box wrong). Not reported: 21:9, the measured squeeze ratio, and whether the picture area is 16:9 or 4:3.

## 29. v0.5.0-rc4: legacy layout, in-place movie Log + 4K 150M (flash first) — `camera-tested` 2026-12-15: boots; Log (Muted) works; 4K 150M stutters in in-camera playback only

- **Build:** `dist/v0.5.0-rc4/`, recipe `port/releases/v0.5.0-rc4/edits.json` (`--film-entry full-ux --sharp-off --movie-log --movie-4k-150 --fw-version 0.5`, legacy layout). `DCOLYMP/E1409999.BIN` SHA-256 `547813475bbcd394de239ec93bcf284e2d9d4225be0d9116ed8e19da3551bc8f`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`.
- Movie Log is the 19 B in-place edit at `0x6031c64e` (no `ml_e` code at `0x6122bc00`). IR swap variants "do not fit" (expected).
- **Pre-flight:** battery 100 %; separate labelled restore SD card with `dist/v0.5.0-rc4/restore/E1409999.BIN` in `DCOLYMP/`; never power off / open the battery door / pull the card while the LED is solid; delete `DCOLYMP/*.BIN` from the shooting card after flashing. Keep your own `EM10MOD/LOOKS.BIN`. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report.

Checklist, most important first (`analysis/guess` until reported):
- [ ] 1. Cold boot x5 in **P with a film sim set** (state that looped in rc3; suspected timing race, one good boot proves little), then x2 each in A, S, M, ART, Movie.
- [ ] 2. Same exposure, Movie + Muted vs Movie + Natural: is Muted clearly flatter in live view and in the file? "Picture mode 3 = Muted" is unproven on E140: if Muted looks normal, try the other picture modes and note which turns flat. Stills in Muted must look stock.
- [ ] 3. 4K 30p smoothness.
- [ ] 4. Two film-sim stills plus one grain/halation still.

**Camera result 2026-12-15 (`camera-tested`, user report):** no boot loop (number of cold boots and dial positions not reported). Recording in Muted is much smoother than with a film sim; in-camera playback of the 4K 150M clip stutters, but the recorded file is complete (measured on the computer: rc4 Muted 360 of 360 frames unique at 139.7 Mbit/s, and it plays perfectly there; see `known_issues.md`). Muted in movie mode is clearly flatter than Natural, so the Log look works on camera and picture mode value 3 = Muted is confirmed on E140 for movie. Still NOT reported: stills in Muted, and FHD.

## 30. v0.5.0-test-v2 (flash second): layout v2 + XPan live view + 4K 150M + rs probe — `camera-tested` 2026-12-15: boots, XPan live view and labels fixed, SCP shows 4:3, touch AF misses, 4K film-sim laggy

- **Build:** `dist/v0.5.0-test-v2/`, recipe `port/releases/v0.5.0-test-v2/edits.json` (`--film-entry full-ux --sharp-off --xpan --movie-4k-150 --rs-probe --layout v2 --fw-version 0.5`, video rotation default, no IR swap, no movie log: `0x6031c64e` stock). `DCOLYMP/E1409999.BIN` SHA-256 `f4162f0d9e8d82ad9a97572eaf09ca20579fa753d431cf8533eeb3653e8b2324`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`.
- Layout v2 boot-looped in rc2. Suspected cause (`analysis/guess`, `port/docs/load_order_check.md`): gates for Sec 2 sites in the Sec 7 tail, which loads later. This v2 build has no such gate and no movie log. Includes the XPan live-view edits (`docs/xpan_liveview.md`) and the label hook `0x60d0c509`.
- **Pre-flight:** as section 29 (battery 100 %, separate labelled restore SD with `dist/v0.5.0-test-v2/restore/E1409999.BIN` in `DCOLYMP/`, never power off or pull the card while the LED is solid, delete `DCOLYMP/*.BIN` from the shooting card after flashing). Keep your own `EM10MOD/LOOKS.BIN`. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped, then use the fallbacks in section 31: `v0.5.0-test-v2-min` first, then `v0.5.0-test-xpan3`.

Checklist, most important first (`analysis/guess` until reported):
- [ ] 1. Cold boot x5 in **P with a film sim set**, then x2 each in A, S, M, ART and Movie.
- [ ] 2. Menu labels: XPan and 21:9 are filled boxes with the text fitting inside (rc3-test-xpan had inverted labels and a span label a few pixels too wide).
- [ ] 3. Live view with XPan and with 21:9: at boot and after the first half second it stays a natural-looking wide band (not squished into 4:3), top and bottom match the saved JPEG. Try Natural and a film sim.
- [ ] 4. AF frame and touch AF position in XPan and 21:9 land where you touch.
- [ ] 5. JPEG sizes of XPan and 21:9 stills (expected 5184x1920 / 5184x2224), 4:3 and 16:9 unchanged.
- [ ] 6. 4K 30p smoothness (rc2 lagged at about 6 fps).
- [ ] 7. M mode 1/4000 single frame: silent (electronic readout probe), everything else stock.
- [ ] 8. One grain/halation still.

**Camera result 2026-12-15 (`camera-tested`, user report):** no boot loop (number of cold boots not reported). XPan live view fixed (top and bottom match the saved JPEG, no squish), menu labels fixed. Remaining faults: the Super Control Panel shows 4:3 as the current aspect while XPan is active; tap-to-focus misses, half-press focus hits. Looks work. 4K video with a film sim is very laggy; in Muted much less so, with in-camera playback stutter very similar to rc4 (the file is complete: test-v2 Muted 90 of 90 frames unique at 135.7 Mbit/s). M 1/4000 is silent. Grain and halation work. NOT reported: 21:9 separately, JPEG sizes, the other aspects.

## 31. Fallback `v0.5.0-test-v2-min` (cold boots only) — not needed (test-v2 booted)

- `dist/v0.5.0-test-v2-min/`, `--movie-4k-150 --layout v2`, no xpan/rs-probe. `DCOLYMP/E1409999.BIN` SHA-256 `4728c60eb0c1d972a4fc958f9223c7c5acdabfa97ad4379773b931a41911472d`; restore `9de6891f...bdbb579`. Same pre-flight as section 29.
- [ ] Cold boots as section 29 step 1. Boots = layout v2 is fine; loops = layout itself at fault.
- [ ] **`v0.5.0-test-xpan3`** (only if test-v2 loops): `dist/v0.5.0-test-xpan3/`, recipe `port/releases/v0.5.0-test-xpan3/edits.json`, `--film-entry full-ux --sharp-off --xpan --fw-version 0.5`, legacy layout, no movie log. `DCOLYMP/E1409999.BIN` SHA-256 `2db62cc2ddce25ac854e7636c65db60aa25fd8544af16c2139e2ae742b21fc94`; restore `9de6891f...bdbb579`. Same pre-flight as section 29. Run items 1-5 of section 30 (cold boots, menu labels, XPan/21:9 live view, AF/touch AF, JPEG sizes); `emulator-only` until reported. Boots with the right live view = layout v2 is the problem; loops = the XPan live-view edits are.

**Result 2026-12-15:** the fallbacks were not needed (test-v2 booted); `v0.5.0-test-v2-min` and `v0.5.0-test-xpan3` were not flashed.

## 32. v0.5.0-rc5: layout v2 + movie rate + still-only effects + XPan AF/tile + in-place movie Log + 4K 150M — `camera-tested` 2026-12-15: PASS except Split Glow in 4K and recording in ART mode

- **Build:** `dist/v0.5.0-rc5/`, recipe `port/releases/v0.5.0-rc5/edits.json` (500 spans), built from `release/v0.5.0` merge `ca282cd` with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --fw-version 0.5`; layout v2 (default), video rotation, movie rate (`feature_movie_rate`, hooks `0x60315de6` / `0x6031671f`) and still-only effects (`feature_movie_still_fx`) at their defaults (on); no `--ir-swap`, no `--rs-probe`. `DCOLYMP/E1409999.BIN` SHA-256 `1d12260b81351dedb392ca127261b92039981d8b52bea23b541f950251bc3336`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e`.
- **Contents (`emulator-only`):** movie-rate bypass for the ART rate dividers (4K 30p with a film sim in an ART slot at full frame rate), grain / halation / glow / clarity only for still jobs (video keeps colour, tone, curve, split tone), XPan / 21:9 AF frame hook `0x60baacef` and touch AF mapping, SCP aspect tile and live-view icon for XPan / 21:9 (data block `0x61229600`), XPan live-view blocks, label hook `0x60d0c509`, in-place movie Log edit `0x6031c64e`. Docs: `movie_4k_stutter.md`, `xpan_af.md`, `xpan_scp_tile.md`.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc5/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Keep your own `EM10MOD/LOOKS.BIN`. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallbacks: `v0.5.0-test-v2` (booted on camera 2026-12-15), then `v0.5.0-rc4` (legacy layout).

Checklist, most important first (`emulator-only` until reported):
- [ ] 1. Cold boots: 5x in **P with a film sim set**, then 2x each in A, S, M, ART and Movie.
- [ ] 2. 4K 30p of about 5 s with movement, one clip each: a film sim in an ART slot that was choppy before (Soft Focus position); one in a Key Line position if there is one; the Pop Art position; Muted (Log); Natural. Expected: all smooth in the file when played on a computer. In-camera playback of 150M files may still stutter (known, `camera-tested`). Film sim colours in video match the photo look, without grain, halation or glow (by design).
- [ ] 3. Photos with the same film sims still have grain, halation and glow.
- [ ] 4. XPan and 21:9: the control panel and the live-view icon show the active aspect; tap-to-focus on an object halfway to the right edge: is the frame on the object, and is the object sharp in the photo?
- [ ] 5. 4:3, 3:2, 16:9, 1:1 and 3:4 behave as before (AF frame and icons).
- [ ] 6. Stills in Muted look normal; FHD 30p with a film sim.

Not expected to be fixed: the AF grid outline in the control panel stays 4:3 in XPan and 21:9; the small badge is empty while the aspect strip is open.

**Result (`camera-tested` 2026-12-15, user report; clips measured with ffprobe and frame comparison):**
1. Cold boots PASS. 3. Photo effects PASS. 4. XPan / 21:9 control panel, icon and tap-to-focus PASS. 5. Other aspects PASS.
2. 4K 30p in Movie mode (slots not noted): "Ektar 100" 255/255 unique frames, "Faded film" 135/135, Muted 165/165, Natural 180/180: full
   rate. **This does not show that the movie-rate fix works:** Ektar 100 (Pop Art II) and Faded film (Cross Process II) sit in slots whose stock rate is
   30 fps, and Muted and Natural never had a limit. The fix is **not yet shown on camera** (proof slots: Gold 200 or HP5 Plus, `movie_glow_stutter.md`).
   **FAIL: "Split Glow"**, a steady 1 new frame in 3 (10 fps); about 90 unique of 270 on recount (the 101 was a threshold effect). Very likely cause
   (`analysis/guess`): a left-over stock Add Effect 3 in its slot (Grainy Film I), which `movie_rate.s` rc5 deliberately kept at the stock divider; the
   test is removed in the next build. See `movie_glow_stutter.md`.
   **Open:** with the mode dial on ART, recording appeared to start, then aborted at once without a message. Cause not known.
6. Not reported (Muted stills, FHD 30p).

## 33. v0.5.0-rc5-crashlog: rc5 plus the crash logger, nothing else (fallback to the photo-borders build) — `emulator-only` until reported

- **Build:** `dist/v0.5.0-rc5-crashlog/`, recipe `port/releases/v0.5.0-rc5-crashlog/edits.json` (503 spans), built from `feat/v050-next` `11ccba0` with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --fw-version 0.5`; layout v2 (default), video rotation, movie rate and still-only effects at their defaults (on); no `--ir-swap`, no `--rs-probe`. Differences against `v0.5.0-rc5`: only the crash logger (`0x60059aab`, `0x60210080`, `cl_first` in `0x61228c00`, jump in the SD loader `0x605b1900`) and the early gates moved to `0x602102d0` and up, with the hooks that point to them. `DCOLYMP/E1409999.BIN` SHA-256 `2342fc63c205c04664b2ee1249dfbe63c4bedeff4c285f33998cc6944c6de6f3`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e`.
- **Purpose:** this is the fallback to the combined build with photo borders (`v0.5.0-rc6-test`, built later). Flash it if that one misbehaves, to see whether the crash logger itself is safe and to get a `CRASH.BIN` if something crashes. The logger only writes `EM10MOD/CRASH.BIN` when `EM10MOD/LOOKS.BIN` is on the card.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc5-crashlog/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Keep your own `EM10MOD/LOOKS.BIN`. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc5`.

Checklist, most important first (`emulator-only` until reported):
- [ ] 1. Cold boots as in section 32: 5x in P with a film sim set, then 2x each in A, S, M, ART and Movie (also once with no card).
- [ ] 2. Normal use: 20+ stills incl. half-press and full press, menus, playback, a Setup page; 4K 30p clips of 1 min or more and play one back; one long sequential-H burst until the buffer fills.
- [ ] 3. Power off and on several times, also right after a burst and right after video.
- [ ] 4. Pull the card and look for `EM10MOD/CRASH.BIN` without any crash. A file appearing is a finding, not a success (may be a planned watchdog reboot, stale RAM, or a write by 4K/burst). If it appears, send it and note the step before.
- [ ] 5. If the camera crashes or reboots by itself: restart with the shooting card in, wait about 10 s, then copy `EM10MOD/CRASH.BIN` and send it.
- [ ] 6. Decode: `python3 port/scripts/e140_crash.py CRASH.BIN --spec port/releases/v0.5.0-rc5-crashlog/edits.json`
- [ ] 7. Last: flash the restore card from this build once (`restore/E1409999.BIN`), to confirm that recovery works and stock comes back; then flash what you want to keep.

**Result:** pending.

## 34. v0.5.0-rc6-test: rc5 + crash logger + photo borders (flash this one first) — `emulator-only` until reported

> Replaced by `v0.5.0-rc6-test2` (section 35); this build is still valid if already flashed.

- **Build:** `dist/v0.5.0-rc6-test/`, recipe `port/releases/v0.5.0-rc6-test/edits.json` (515 spans), built from `feat/v050-rc6` (merge of `feat/144-photo-borders` `2c8c1f1` into `feat/v050-next` `7b0cec1`) with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2 (default), video rotation, movie rate and still-only effects at their defaults (on); no `--ir-swap`, no `--rs-probe`. `DCOLYMP/E1409999.BIN` SHA-256 `59b5b031f482de063984a2f3682d75741aa84cc401824c1b2a64b8b9a1285f0a`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e`.
- **Differences against `v0.5.0-rc5` (`emulator-only`):** two new modules, `feature_border` (JPEG border in `hlc_sf_final`, ART Border row and sid 878, live-view preview) and `feature_crash_log` (as section 33). Spans shared with other modules move or change because of them: `feature_art_ux` (sidebar row count 6, row labels, `osd_icon` hook), the ART picture-mode item lists, the SD loader (`0x605b1900`), halation / movie-rate code (repacked), early gates and their hooks, SCP tile. 242 of the rc5 spans are byte-identical.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc6-test/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Keep your own `EM10MOD/LOOKS.BIN`; the logger only writes `EM10MOD/CRASH.BIN` when a `LOOKS.BIN` is on the card. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallbacks: `v0.5.0-rc5-crashlog` (section 33), then `v0.5.0-rc5` (section 32).

Checklist, most important first (`emulator-only` until reported):
- [ ] 1. Cold boots as in section 32: 5x in P with a film sim set, then 2x each in A, S, M, ART and Movie.
- [ ] 2. Border row: in the ART quick menu (row 6) and in Picture Mode -> ART -> Border, with buttons, dial and touch. Readable, scrolls properly, value kept after power off and on.
- [ ] 3. Photos with White +1, White +5 and Black -3 at 4:3, and one each at 16:9, 1:1 and XPan: even border on all sides, RAW unchanged, rec view and playback fine.
- [ ] 4. Border with a film sim that has grain, halation and glow; a burst of about 10 shots with a border (speed, no freeze); Color Creator photos have no border.
- [ ] 5. Live-view preview: matches the photo, icons readable, switching between rear screen and viewfinder, no flicker; off in movie mode.
- [ ] 6. 4K 30p with a film sim and the border on: smooth, no border in the video.
- [ ] 7. Crash logger: is there an `EM10MOD/CRASH.BIN` on the card after normal use? A file appearing is a finding, not a success; send it and note the step before. After any crash: restart with the shooting card in, wait about 10 s, then copy `EM10MOD/CRASH.BIN`. Decode: `python3 port/scripts/e140_crash.py CRASH.BIN --spec port/releases/v0.5.0-rc6-test/edits.json`
- [ ] 8. Anything from section 32 not tested yet.
- [ ] 9. Last: flash the restore card from this build once (`restore/E1409999.BIN`) to confirm recovery works and stock comes back; then flash what you want to keep.

Known limits: no border for Color Creator, stock ART filters or in-camera RAW edits; the preview white is dimmer than in the photo; no grid lines in XPan live view. The Border row in the ART quick menu has not been seen in a screenshot (`emulator-only` byte checks only).

**Result:** pending.

## 35. v0.5.0-rc6-test2: rc6-test plus the movie-rate fix — `camera-tested` 2026-12-15: PASS except two menu icon faults

- **Build:** `dist/v0.5.0-rc6-test2/`, recipe `port/releases/v0.5.0-rc6-test2/edits.json` (515 spans), from `feat/v050-rc6` (head `30c8e1d`) with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2; no `--ir-swap`, no `--rs-probe`. `DCOLYMP/E1409999.BIN` SHA-256 `0936b0e218ce51786850e7d2c57638a8daf75e14abff59216d286f2e8d7d766d`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e`.
- **Difference from rc6-test (`emulator-only`, recipe diff):** only `feature_movie_rate` (91 B -> 76 B, two Add Effect tests removed) and the gate of reader B that points to it. Nothing else differs.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc6-test2/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Keep your own `EM10MOD/LOOKS.BIN`. V30 card for 4K.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallbacks: `v0.5.0-rc6-test` (section 34), `v0.5.0-rc5-crashlog` (section 33), then `v0.5.0-rc5` (section 32).

Checklist (`emulator-only` until reported). Video part first:
- [ ] V1. Movie mode, 4K 30p, about 5 s each with movement: Split Glow (was 10 fps on rc5), Gold 200 (stock limit 10 fps) and HP5 Plus (stock limit 2 fps). Smooth = the rate fix works.
- [ ] V2. Dial on ART, aspect 4:3: the same look in 4K, then FHD; then dial on P with Natural in 4K. On rc5, a recording with the dial on ART aborted right after it started, without a message; the cause is not known. Note which ones abort and whether a `CRASH.BIN` appears.
- [ ] Then the list from section 34 (items 1-9, decode with `--spec port/releases/v0.5.0-rc6-test2/edits.json`).

**Result (`camera-tested`, user, 2026-12-15; no files sent, reported as passing):**
1. Cold boots (5x P with a film sim, 2x each A, S, M, ART, Movie): PASS.
2. Movie rate, 4K 30p with Split Glow, Gold 200 and HP5 Plus: PASS. The rate fix works.
3. Recording with the dial on ART: PASS in 4K, with XPan and with 4:3 set, and in P; the view changes smoothly to the video aspect. The abort
   seen on rc5 did not happen again. Its cause was never found, so it is not known what fixed it.
4. Photo borders: the menu opens, the options show and the effect is applied. **Fault 1:** the Border icon in the sidebar and the option
   tiles read "Grain" with different levels.
5. Crash logger: PASS.

**Fault 2:** in the quick menu (OK in ART mode) the XPan icon is missing; large cut-off text is shown instead.
Both fixed in section 36. Not reported separately: the single points of section 34 items 3-6 (each aspect, RAW, burst, viewfinder), the restore card.

## 36. v0.5.0-rc7: rc6-test2 plus the two menu icon fixes — `emulator-only` until reported

- **Build:** `dist/v0.5.0-rc7/`, recipe `port/releases/v0.5.0-rc7/edits.json` (515 spans), from `feat/v050-rc6` (head `6d4f76a`) with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2; no `--ir-swap`, no `--rs-probe`. `DCOLYMP/E1409999.BIN` SHA-256 `d79df99cf856159cf9b05e3c621d286a18d231219a8910c1ad5fbda3d290930c`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bd30fb342d8116a3fb4b38cd530aa3f142f76c1f4a094054d70d1da193a882ef` (32-look starter pack; all earlier 0.5 builds shipped the 4-look test pack by mistake, builder fixed 2026-12-16, firmware image unchanged).
- **Difference from rc6-test2 (recipe diff):** `feature_art_atlas` (9 Border tiles), `feature_art_ux` (9 icon ids, so 5 hook jumps move) and the option list data of `feature_aspect_pano` (4 entries). Same 515 addresses. No new hooks, no change in boot, capture or movie code.
- **Pre-flight:** as section 35, with `dist/v0.5.0-rc7/restore/E1409999.BIN` on the restore card.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc6-test2`.

Checklist (`emulator-only` until reported):
- [ ] 1. A few cold boots in P with a film sim, and one in ART.
- [ ] 2. ART sidebar -> Border: the sidebar icon and the option tiles read BORDER with OFF, WHITE or BLACK (the level is in the text line). Grain, Halation and Halo Color tiles unchanged.
- [ ] 3. Quick menu (OK) in ART and P with XPan, 21:9 and 4:3: icons, no cut-off text, both when the aspect row is selected and when it is not. om-emu cannot draw this menu.
- [ ] 4. Section 34 points not reported yet: borders at 16:9, 1:1 and XPan, RAW without a border, a burst of about 10 shots, viewfinder preview.
- [ ] 5. Last: flash the restore card once to confirm recovery, then flash rc7 again.

**Result (`camera-tested`, user, 2026-12-16, partial):**
1. **Fault:** a border was in the first photo, but not in the JPEGs after switching to Split Glow with Halation High and Halo Color Warm. Live view still showed it.
   Cause found and fixed in section 38 (`known_issues.md` §3b).
2. Adding items to the Art menu works. Request: all options of the image menu there as well (section 38).

The rest of the checklist was not reported (the user had no time for it). **Replaced by `v0.5.0-rc8`.**

## 37. v0.5.0 release image (superseded draft; rebuilt at §41)

> Superseded by the final `v0.5.0` release build in §41 (byte-identical to `camera-tested` `v0.5.0-rc11`, SHA-256 `3abd58fd…`). The intermediate rc8-era draft (`a0efaed1…`) and rc7-era draft (`641742a4…`) were never released.

## 38. v0.5.0-rc8: rc7 plus the photo fix and the full Art menu — `emulator-only` until reported

- **Build:** `dist/v0.5.0-rc8/`, recipe `port/releases/v0.5.0-rc8/edits.json` (519 spans), from `feat/v050-rc6` with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2. `DCOLYMP/E1409999.BIN` SHA-256 `74e3db7e338c7fa64b1c9cf22631ff620d06975ffad40ebdb7b2663cc0a315f4`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bd30fb342d8116a3fb4b38cd530aa3f142f76c1f4a094054d70d1da193a882ef`.
- **Differences from rc7 (recipe diff):** `feature_halation` (stock effect bits dropped for photos with a look, `known_issues.md` §3b), `feature_art_ux` and `feature_art_atlas` (rows and icons, `art_sidebar_rows.md`), 4 new data spans (icon tables). Border, CPU halation and movie-rate code is the same but moved by 12 bytes, so jumps to it change. No new code hooks, no change in boot code.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc8/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc7` (booted on camera).

Checklist (`emulator-only` until reported), most important first:
- [ ] 1. A few cold boots in P with a film sim, and one in ART.
- [ ] 2. The rc7 fault: border on, one photo with another look, then Split Glow with Halation High and Halo Color Warm, two or three photos. Every JPEG has the border, and Split Glow shows halation and glow. The RAW has none, as intended.
- [ ] 3. Split Glow with Grain High: grain, glow and border in the JPEG.
- [ ] 4. ART menu: scroll down past Halo Color: Glow, Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount, Sharpness, Border. Icons readable and for the right row, the option strip centred, the long text lines (`Highlight Amount: High`) not cut off. Up from the top row goes to Border.
- [ ] 5. Change Glow to Clarity and Shadow Tint to Orange there, then look in Picture Mode -> ART -> right: the same values. Take one photo.
- [ ] 6. The menu opens as quickly as before, and other menus look normal (their shared icon image now has extra tiles).
- [ ] 7. What was left of section 36: XPan icons in the quick menu, borders at 16:9, 1:1 and XPan, a burst of about 10 shots with a border, viewfinder preview.

**Result (`camera-tested` 2026-12-16, as reported by the user):**
- Startup works.
- The border fault is gone.
- ART menu: all rows work. The icons of Glow, Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount and Sharpness show only the name, not the value. Border shows white or black, without the number.
- Extra: video recording crashes in ART mode with Neon Night (Grain Low, Halation High, Halo Color Blue, Glow Bloom, Shadow Tint Blue, Shadow Amount Med, Highlight Tint Orange, Highlight Amount High, Sharpness Med, Border White +2).
- Not reported: the kind of crash (freeze, reboot, stop), the movie size, whether `EM10MOD/CRASH.BIN` exists. The checklist items above were not individually reported and stay unticked.
- Follow-up: rc9 (section 39). Recording crash: `known_issues.md`.

## 39. v0.5.0-rc9: rc8 plus value icons in the ART sidebar and a movie-rate hook for the Diorama slots — `camera-tested` 2026-12-16: PASS

- **Build:** `dist/v0.5.0-rc9/`, recipe `port/releases/v0.5.0-rc9/edits.json` (524 spans), from `feat/v050-rc9` with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2. `DCOLYMP/E1409999.BIN` SHA-256 `a19730d773c126e3b3ed9e67f934064d40a5e4ae54c9813291b8e58729d40b8f`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bd30fb342d8116a3fb4b38cd530aa3f142f76c1f4a094054d70d1da193a882ef`.
- **Differences from rc8 (recipe diff, 5 added and 15 changed spans):** `feature_art_ux` and `feature_art_atlas` (value icons drawn over the name cards, relocated rect and sprite tables, `art_sidebar_values.md`; three allowlisted sites 0x60f0773c, 0x60c50425, 0x60c50476), `feature_movie_rate` (new hook at 0x60314c39 so an active look in the two Diorama slots records at the normal rate, `movie_artcrash.md`; its gate at 0x6021039b in Sec 1, 0x60210078..0x60210800; code moved to 0x61226730, 102 B), plus retargeted callers of moved art_ux code (osd_icon hook, sidebar row/touch hooks, SCP Picture Mode tile hooks). Border, CPU halation and the rest are unchanged.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc9/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc8` (booted on camera).

Checklist (`emulator-only` until reported), most important first:
- [ ] 1. A few cold boots in P with a film sim, and one in ART.
- [ ] 2. ART dial, the movie size that crashed: record Neon Night with the reported settings (Grain Low, Halation High, Halo Color Blue, Glow Bloom, Shadow Tint Blue, Shadow Amount Med, Highlight Tint Orange, Highlight Amount High, Sharpness Med, Border White +2), then Teal & Orange, then Nordic Cool with the same settings. Note sound (stock turns it off for Diorama, so it is expected to be missing on the first two) and normal speed. If recording crashes: note freeze, reboot or stop, and copy `EM10MOD/CRASH.BIN` before using the card again.
- [ ] 3. Sidebar: every row's icon changes with its value, selected and unselected, Border with its number. Names and values readable (tightest: LOOK, BLM+, Shadow Amount, HILITE Amount). Strips blend cleanly over the cards.
- [ ] 4. The menu opens and scrolls as fast as before, other menus look normal.
- [ ] 5. One photo with a border and changed sidebar values.
- [ ] 6. What is still open from section 38: items 2 to 7 of its checklist were not individually reported.

**Result (`camera-tested` 2026-12-16, as reported by the user):**
- **Full PASS** on camera (cold boots, Diorama/Neon Night recording without crash, ART sidebar value icons & Border numbers, photo with border & changed sidebar values).
- Three LV Super Control Panel (SCP) UI quirks noted in ART mode — (a) stock ART Add-Effect tile on cursor 18, (b) unused `"--"` tile on cursor 17 for 28/31 slots, and (c) stock `"F"`/`"T"` icons and Filter/Mono Tone pickers on cursors 19/20 — tracked and analyzed in `port/docs/scp_art_tiles.md` for `v0.5.0-rc10`.

## 40. v0.5.0-rc10: rc9 plus LV SCP Film Sim tiles 17..20 (Glow, Border/Halo Color, Grain, Halation) — `camera-tested` 2026-12-17: PASS

- **Build:** `dist/v0.5.0-rc10/`, recipe `port/releases/v0.5.0-rc10/edits.json` (527 spans), from `feat/v050-rc10` with `--film-entry full-ux --sharp-off --xpan --movie-log --movie-4k-150 --crash-log --border --fw-version 0.5`; layout v2. `DCOLYMP/E1409999.BIN` SHA-256 `9b5b115068845daa4fcd73fcf4c7aefb8bd658236bd7e5ae44f37d60371598c8`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bd30fb342d8116a3fb4b38cd530aa3f142f76c1f4a094054d70d1da193a882ef`.
- **Differences from rc9 (recipe diff, 3 added and 241 changed spans):** `feature_art_ux` (3 new Sec 6 SCP hooks — `0x60dea24f` `scp_sids_hook`, `0x60df896e` `scp_hdr_hook`, `0x60e4d303` `scp_picker_hook`, zero gates, allowlisted in `e140.json` — plus extended `scp_pm_tag_hook`/`scp_pm_show_hook`/`scp_pm_rect_hook` to render focused black-on-yellow / unselected white full-tile labels `Gl:*`, `Bd:*`/`HC:*`, `Gr:*`, `Ha:*` on cursors 17..20 via wid 199, borrowed wid 179 with `P+249` restore flag, wid 200, and wid 201, suppress stock `"F"`/`"T"` circles, open `viewer=0x19` popups on OK, and move sidebar extra-row banner strings to `UX_MENU_DATA_AT`, `scp_art_tiles.md`); `UX_CODE`/`UX_MENU_DATA` layout shifts (`0x6121d000` 7,698→7,206 B, `0x6121f000` 17,444→19,180 B) re-targeted 213 `PM ` tables, 22 hook/label spans, `#119` (`0x6122a100`), `feature_grain` (`0x60b8ee50`), `feature_halation` (`0x61225744`), `feature_border` (`0x612258b4`), and `feature_halation_cpu` (`0x61226218`). All other modules and gates are unchanged. Verified `emulator-only` on `port/releases/v0.5.0-rc10/edits.json` via `verify_scp_pm_emu.mjs` (`PASS`).
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0-rc10/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc9` (booted and verified on camera).

Checklist (`emulator-only` until reported), most important first:
- [ ] 1. A few cold boots in P (with a Film Sim) and in ART.
- [ ] 2. LV-SCP in ART across multiple assigned slots including Pop Art (`pm=8`) and Grainy Film I/II (`pm=12`): verify tiles 17..20 show concise labels `Gl:*`, `Bd:*`, `Gr:*`, `Ha:*` (no stock `"F"`/`"T"` circles or `"--"`), focused tile highlights black-on-yellow, top header shows the matching title, and Tile 18 (`Bd:*`) sits cleanly in its cell without overlapping Tile 14.
- [ ] 3. Sub-dial cycling on each of tiles 17..20 updates the tile value live; pressing OK opens the `viewer=0x19` vertical list popup (`up`/`down` or dial + OK commits, `MENU` exits without changing). On Grainy Film I/II, confirm tiles 19 & 20 control Grain (`461`) & Halation (`463`), not stock GF values.
- [ ] 4. Monochrome (`pm=3` in P/A/S/M) and an unassigned ART slot (e.g. with a smaller `LOOKS.BIN` or slot past assigned count): 100% stock SCP tiles, stock Filter/Mono Tone pickers, and restored Tile 14 / header geometry.

**Result (`camera-tested` 2026-12-17, two independent reviewers):**
- **Full PASS** on all rc10 checks (cold boots in P and ART, LV-SCP Film Sim tiles 17..20 `Gl:*`/`Bd:*`/`Gr:*`/`Ha:*` without `"F"`/`"T"` or `"--"`, sub-dial cycling + `viewer=0x19` popups including Grainy Film I/II, Monochrome and unassigned slot stock behavior).
- Three review findings addressed in `v0.5.0-rc11`:
  1. XPan (`--xpan`) and Log video (`--movie-log`) promoted to default ON in layout v2 releases (4K 150M remains opt-in via `variants.json`).
  2. Still-capture EXIF look name (`feature_exif_name`) added to tag `ImageDescription` and `UserComment` on active ART / Color Creator JPEG + ORF photos.
  3. Color Creator labels prefixed with `"Color: "` in Main Menu Picture Mode (`0x0913`) and `"C:"` in LV-SCP Tile 14 / right column (`0x04f6`) so Hue=0 is clearly distinct from Pop Art I below it.

## 41. v0.5.0-rc11 & final `v0.5.0` release: rc10 plus EXIF look name, Color Creator prefixes, and default-on XPan + Log video — `camera-tested` 2026-12-17: PASS

- **Build:** `dist/v0.5.0-rc11/` (`port/releases/v0.5.0-rc11/edits.json`) and final release `dist/v0.5.0/` (`port/releases/v0.5.0/edits.json`, 526 spans; 255 variants built, 0 unavailable in `variants.json`), from `feat/v050-rc6` with `--film-entry full-ux --sharp-off --fw-version 0.5`; layout v2 (XPan, Log video, Photo borders, Crash logger, EXIF look name, vertical-video rotation, movie-rate, movie-still-fx all default ON; 4K 150M opt-in via `variants.json`). Both produce the exact byte-identical `DCOLYMP/E1409999.BIN` SHA-256 `3abd58fdbc45fa729824c08f8f1910c9f35949589d8617cc460add5a08867b3c`; `restore/E1409999.BIN` `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`; `EM10MOD/LOOKS.BIN` `bd30fb342d8116a3fb4b38cd530aa3f142f76c1f4a094054d70d1da193a882ef`.
- **Differences from rc10 (recipe diff, 3 added, 4 removed, and 218 changed spans):** `feature_exif_name` (`0x61226798`, 208 B in v2 reloc window; hook `0x60310cb4` → Sec 1 gate `0x602103b8`, tags `ImageDescription` `cap+1448` and `UserComment` `cap+1668`, `exif_name.md`); `feature_art_ux` (`osd_str_hook` emits `"@A042@Color: <name>"` into a dedicated 64 B Sec 6 ext buffer for `0x0913` and `"C:<name>"` max 14 chars for `0x04f6`, `cc_label_sites.md`, growing `UX_CODE` `0x6121d000` 7,206→7,264 B and `UX_MENU_DATA` `0x6121f000` 19,180→19,244 B and shifting `#119` `0x6122a100` and 213 `PM ` / 2 label spans); `feature_movie_bitrate` (4 spans removed from default build, opt-in via `variants.json`). Verified `emulator-only` on both `v0.5.0-rc11` and `v0.5.0` via `verify_exif_name_emu.mjs`, `verify_cc_quick_menu_emu.mjs`, `verify_scp_pm_emu.mjs`, and `verify_release_artifact.mjs` (`PASS`), plus `--from-edits` and `caduceus_install.py` byte-identical rebuilds.
- **Pre-flight:** battery 100 %. A separate, labelled restore SD card with `dist/v0.5.0/restore/E1409999.BIN` in `DCOLYMP/`. Never power off, open the battery door or pull the card while the LED is solid; wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing.
- **Stop on any loop:** battery out, flash the restore card, report which mode looped. Fallback: `v0.5.0-rc10` (booted and verified on camera).

Checklist:
- [x] 1. Cold boots in P (with a Film Sim) and in ART.
- [x] 2. EXIF check (`exiftool -ImageDescription -UserComment`) on both JPEG and ORF for: (a) an ART Film Sim photo, (b) a Color Creator Film Sim photo, (c) an unassigned ART slot, and (d) Natural.
- [x] 3. Color Creator labels: Main Menu Picture Mode list shows `Color: <name>` clearly distinct from slot 0 below it at Hue=0; LV-SCP Tile 14 shows `C:<name>` with no clipping.
- [x] 4. Default-on XPan (65:24) / 21:9 in Image Aspect, and Log video in Movie + Muted (while Muted stills remain stock).

**Result (`camera-tested` 2026-12-17, user report): PASS** on `v0.5.0-rc11` (`3abd58fd…`). Final `port/releases/v0.5.0/edits.json` rebuilt from the same commit and confirmed byte-identical (`DCOLYMP/E1409999.BIN` = `3abd58fdbc45fa729824c08f8f1910c9f35949589d8617cc460add5a08867b3c`).

**Sound in the Diorama slots (`camera-tested` 2026-12-17, user report):** video with Neon Night or Teal & Orange, recorded from e.g. P mode, has a normal frame rate but no sound; the looks can't be selected in video mode. With the same look picked in Color Creator the video comes out fine. `known_issues.md` §2c.

## v0.5.2-probe1 (Section 1 extension boot test), user report 2026-12-21, `camera-tested`
- After flashing: `X:Y E:L9`. Cold boots in P, first and last: `X:Y E:Y4`. A/S/M/ART/movie boots: no issue. After the use session (no Wi-Fi): `X:Y E:L9`.
- Extension intact and callable early: PASS. Wi-Fi not tested.
- Open: once, the 14-42 mm lens did not retract on a normal power-off; the next power-on recovered it; not repeated; cause unknown.
- Details: `port/docs/v0.5.2_sec1_ext_probe.md`.

## v0.5.2-test1 (image b9c9e5dd...), camera-tested 2026-12-21 (Jesper)
- 1 boots/battery/lens retract: PASS. 2 delete prompt on Yes: PASS. 3 Erase All on No: PASS. 4 shutter records in Video: PASS.
- 5 REC does nothing in Video: PASS; half-press does not focus in Video (full press focuses). Wanted: half-press focuses.
- 6 REC in P/A/S/M, 7 Button Function rows: PASS.
- 8 FAIL: with a function assigned, pressing Delete or SCP crashes (CRASH.BIN in tmp/crash_t1/: EXT_NMI, PC 0x60211054 = btn_fn wrapper +0x54).
- 9 FAIL (same crash, Delete = peaking). Settings survive menu close, reboot and battery removal; after a crash the session changes are lost.
- 12 PASS. 10, 11, 13-17 skipped.
