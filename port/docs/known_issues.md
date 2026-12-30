# Known Issues (open)

## 1. Full 12-hue on-camera tint not available (5-value presets shipped instead)
- **Status:** RESOLVED with a limitation. The on-camera split-tone sliders now use four
  free **5-value "slider" sids** (462/887/888/464 — standard setter, verified storage),
  with Tint = Look/Off + 3 hue presets and Amount = Look/Off/Low/Med/High.
- **Limitation:** the 12-hue wheel is not reachable because the firmware's "slider"
  setting type (w4=0x0100) only exists as 5-value lists; 14-value sids are "mode"/"list"/
  "shift" types with different setters, and there are no free settings-table records to
  register a fresh 14-value slider.
- **Workaround:** the 3 tint presets are build-configurable via
  `port/config/e140.json` -> `ui.split_tint_presets` (default `[1,10,6]` = Orange, Green,
  Blue; 0=Yellow .. 11=Yellow-green). Full hue selection remains available in
  LOOKS.BIN / Control Panel.

## 2. ART sidebar limited to 5 rows
- **Symptom:** the 9-row sidebar experiment rendered 5 visible rows + 4 invisible rows.
- **Solved in v0.5.0** by scrolling: `art_sidebar_scroll.md`, `art_sidebar_rows.md`, `art_sidebar_values.md` (12 rows with live value icons, `camera-tested` in v0.5.0-rc9..rc11).
- **Root cause:** `Art_Select_Menu_Viewer` is a fixed 5-row layout (row descriptors at
  1820..1836). Reverted to 5 rows (commit 8552638). Revisit if a scrollable/9-row viewer
  layout is ever reverse-engineered.

## 2b. ART badges / thumbnails stock for a whole session after a flash (seen once)
- `camera-tested` 2026-12-14, `v0.4.1-test-cc2`: after flashing, the ART badges, Atlas thumbnails and the SCP CC name
  stayed stock in every check. Reflashing the identical file later: all correct. Cause unknown. If it recurs, record
  the preceding flash and settings, and reflash before debugging (phase4 §19.4).

## 3. Boot-time "Art Effect" frame on the first ART slot (#137) — RESOLVED (settings, no firmware change)
- **Symptom (`camera-tested`, v0.3.x → v0.4.0 and every v0.4.1 test build, both `full-ux` and `full-art`):**
  booting straight into ART slot 1.1 (Pop Art I) shows a stock ART frame; switching away and back clears it
  until the next boot. Only slot 1.1 seen. Cosmetic.
- **Cause (`camera-tested` 2026-12-14 by the fix below; mechanism `analysis/guess`):**
  1. The camera held a stock Add Effect (Frame) for Pop Art I. With `LOOKS.BIN` active, sidebar row 2 is
     Grain (sid 461), so the stock Add Effect row is never shown and the value can't be cleared there. How it
     got set (stock use, an old build, the stock sidebar before the looks load at boot) is unknown.
  2. `effect_key_map` is event-driven, not per-frame (`emulator-only`: calls only on Picture Mode change, menu
     open and capture). Live view starts before every section is copied, so before `LOOKS.BIN` loads (#114,
     `v0.3.0_bootloop_analysis.md`). At boot `art_key_hook` sees no `P` and returns the stock ART key, so
     Pop Art I + its Add Effect latch. The per-frame colour hooks (`fs_hook`/`cc_sel`) pick the look up once it
     loads, so only the frame stays stale. The next Picture Mode change re-runs the key with `P` loaded →
     Natural → frame gone.
- **Storage (static, `fw.py dis`):** Pop Art I Add Effect = sid 370 = `0x44D1` idx 0; Pop Art II = sid 873 =
  `0xF5E1` idx 0 (`0x44D1` idx n / `0xF5E1` / `0xF5F1` = variation I / II / III). The stock settings snapshot
  (`0x60c661b1`, jump table `0x60f12ec0`, pm 100 → `0x60c661f5`) copies the variant into `+24776` and its Add
  Effect into `+24777`; the Art Effect converter `0x603f799e` switches on `+24777` (0..9). Stock default 0 =
  none (`emulator-only`, blank om-emu body).
- **Fix (`camera-tested` 2026-12-14, user):** take `EM10MOD/LOOKS.BIN` off the card (the firmware is then 100%
  stock), boot in ART on the affected filter, open the ART sidebar, set Art Effect (row 2) to Off, put
  `LOOKS.BIN` back. The frame no longer appears at boot. User-facing steps: `docs/TROUBLESHOOTING.md`.
- **om-emu couldn't show it then:** no saved settings on E140 (v2026.12.28 and later keep them, `om_emu.md`; this case was not tried again).
  The ART live-view and capture setup (`effect_key_map` from `0x603f78d6`, snapshot, Art Effect converter)
  never runs there: zero trace hits in Pop Art I.
- **Not done (only if it recurs for others):** (a) after `LOOKS.BIN` loads, trigger the stock Picture Mode
  refresh (needs the notifying setter, not located); (b) after load, clear the stored Add Effect of ART slots
  that have a look (`prop_setter`; changes the user's stock setting, only effective from the next boot). Either
  needs a camera test; the stale stock key at boot (cause 2) would still latch any other stock ART effect.

## 3b. Left-over stock Add Effect in a film sim slot (found with Split Glow, rc5 camera test 2026-12-15)
- **Symptom (`camera-tested` for the rate; cause `analysis/guess`, very likely):** 4K 30p with "Split Glow" (Grainy Film I) records a steady 10 fps
  (1 new frame in 3). The slot holds a stock Add Effect (3) that nothing shows or clears while `LOOKS.BIN` is active (same situation as #137).
- **4K rate:** rc5 kept the stock rate divider whenever the stock Add Effect was not Off. **Fixed in `v0.5.0-rc6-test2`** (the test is removed; camera result below). Details: `movie_glow_stutter.md`.
- **Stills (`camera-tested` symptom on `v0.5.0-rc7`, 2026-12-16; fixed and `camera-tested` from `v0.5.0-rc8` onward):** the border disappeared from the photos on Split Glow with
  Halation High, while live view still showed it. Two ways to the same result, both end in job+16 != 0 (`0x603f799e`), and then `hl_wl` / `gr_wl` left the
  photo to the stock path: no grain, glow, halation or border.
  - **Our own sliders (matches the report):** on Grainy Film and Dramatic Tone stock copies `0xDD61[i]` / `0xDD71[i]` into capture `+24046/+24047`
    (`0x60c6657b` run in om-emu, `0x60c665d8` only read), which sets bit 0x200000. Those are our rows: Grainy Film I = Grain, Halation; II = Shadow Tint, Halo Color; Dramatic Tone I = Shadow
    Amount, Highlight Amount; II = Highlight Tint, Glow. Any value other than Look switched everything off.
  - **The left-over Add Effect** of this section: 1..9 set 0x80, 0x400, 0x8000, 0x2000, 0x40, 0x100, 0x200, 0x800, 0x1000.
  - **Fix (from `v0.5.0-rc8`):** `hl_wl` drops exactly these bits (`ART_FX_FLAGS`) for a still job with an active look; the live-view Bloom preview does the same.
    Other bits still keep the job stock. Test: `verify_stock_effect_flags_emu.mjs` (fails on the rc7 recipe).
- **Workaround (as #137):** take `EM10MOD/LOOKS.BIN` off the card, boot in ART on the affected filter, set Art Effect to Off in the sidebar, put the file back.
- **Fixed, `camera-tested` 2026-12-15 (`v0.5.0-rc6-test2`):** Split Glow, Gold 200 and HP5 Plus record smooth 4K 30p.

## 4. ART-sidebar `sd_state` guards reverted (a0 corruption / emulator fault)
- **Finding (`emulator-only`, 2026-12-10):** the #114 defensive guards added in `e34b0ad`
  (and narrowed in the PR #112 review commit) skipped the stock `E140_SETTINGS_MGR` /
  `E140_SB_VIEWER_INIT` calls while `sd_state` was still probing. That is unsafe:
  `SETTINGS_MGR` returns the settings object in **a0**, and the stock resume block
  dereferences it (`0x60d5e8a2`: `mov (a0),a2` then `0x60d5e8a6`: `mov (8,a2),a2`).
  Skipping the call leaves `a0 = P` (the SD-loader block, magic `E14P`), so the next
  dereference faults: emulator `fault 3 at pc 0x60d5e8a6, address 0x5034314d`.
- **Reachability:** `sd_state == 0` is the early-boot state the guards were meant to
  protect, and it is permanent on a body with no SD card, so the skip crashes exactly
  where it was supposed to help. It also broke `verify_art_ux_emu.mjs`'s missing-LOOKS
  label test, because the stock `SB_VIEWER_INIT` call was skipped.
- **Fix:** the guards are removed. All 10 ART-sidebar sites make the stock
  `SETTINGS_MGR` / `SB_VIEWER_INIT` call unconditionally. `verify_art_ux_emu.mjs` now
  forces `sd_state=0` and asserts a0 is the settings object for rows/icons and that the
  label hook still reaches `SB_VIEWER_INIT`.
- **#114 root cause found (2026-12-12):** hooks jumping into sections the camera has not copied
  yet at boot (load order 1,2,3,4,5,6,7,8,9; the original text said 1,7,2,..., wrong, corrected 2026-12-15). Fixed by `port/scripts/section_gate.py`; see
  `v0.3.0_bootloop_analysis.md`. **`camera-tested` fixed 2026-12-12.**
- **Status:** `emulator-only`; the reverted behavior is camera-tested only in the
  pre-guard build `c3cf266` (PASS), not at HEAD.

## 5. Color Creator looks do not apply per-look grain in v0.3.0
- **Symptom:** in Color Creator + P, a look with heavy grain (`grain: 3` — HP5 Plus,
  Tri-X 400, Delta 3200) crashed the camera after the shutter (nothing saved, display
  task recovered to live view). Reproduced every time.
- **Root cause:** `feature_grain` forced the Grainy Film II work-list and texture into a
  Color Creator still job; the CC job's device entries are not the GF device, so the grain
  texture tile was never allocated while the work-list still referenced it (`gr_alloc`
  bailed on the GF-device check).
- **Fix (v0.3.0):** Color Creator grain level 3 is **skipped** in `gr_wl` (the Grainy Film II
  work-list is not built for a CC + `grain: 3` look). CC grain 1/2 (Combiner 1 gain only, no
  texture) remain enabled, and ART-mode grain is unchanged and `camera-tested`. Color Creator
  looks still apply HSL, matrix, tone, base curve, split tone and halation.
- **Re-enable path:** make the grain texture allocation valid for the Color Creator job
  (allocate the GF tile without forcing `GF_II_KEY`, or gate on the job device table),
  then camera-test CC + a `grain: 3` look.
- **Status:** fix applied; CC + HP5 re-test pending (`camera-tested`).
- **Reference:** `port/docs/history/v0.3.0_crash_bisect.md`.

## 6. Color Creator film-sim integration disabled in v0.3.0 and v0.4.0 (CC still-capture crash)
- **Symptom:** in the `full-ux` build, every Color Creator still-capture crashed after the
  shutter (JPEG written, `.ORF` missing, black screen, hard power-cycle needed). Live view
  and ART mode were fine.
- **Root cause (best hypothesis):** `feature_art_ux`'s slider helpers (`ux_grain_level`,
  `ux_hl_read`) call the stock prop-getter from the still-capture image path; a CC capture
  performs ~8 prop-getter calls vs 1 in working builds. ART mode also does them but does not
  crash, so the exact CC-specific interaction is unresolved.
- **Fix (v0.3.0):** Color Creator film-sim integration is **removed**. The release ships
  ART-mode only (`--film-entry full-art`). Color Creator is 100% stock; ART keeps the full
  pipeline (split tone, grain, halation, halo-colour sliders, atlas).
- **Status:** `camera-tested` crash; ART-only build is `emulator-only` until the camera
  re-test.
- **Re-enable (v0.4.0, #117, `emulator-only`):** revised mechanism (`analysis/guess`): the
  ART Grain/Halation sliders pushed ART-only passes (GF II work-list, 0x80 Soft Focus, CPU halo)
  onto every Color Creator (key 11) job. The prop-read count is not the cause (ART captures do more
  reads and work). Grain/halation gates now accept key 2 only, so Color Creator keeps colour,
  tone, base curve and the look's own split tone, without grain/halation/glow. See
  `port/docs/cc_quick_menu.md`.
- **Camera re-test 2026-12-13 (`camera-tested`): NOT fixed.** `v0.4.0-rc1` still crashes, and now saves
  nothing. The crash needs a look resolved in Color Creator **and** RAW recording: JPEG-only, stock CC Hue and
  no `LOOKS.BIN` all work, and the ART sliders don't matter. Two diagnostic builds (no CC prop reads; no
  art_ux OSD hooks) also crash. v0.4.0 ships ART-only. Next steps: `cc_quick_menu.md` "Camera results".
- **Fix attempt 2 (v0.4.1, `emulator-only`; mechanism `analysis/guess`):** the two pieces of code that run only
  in a Color Creator look capture, are new since the camera-tested minimal CC build, and stayed active in both
  crashing diagnostic builds are now off the CC capture path:
  1. `feature_sharp_off` forced Sharpness −5 on CC looks too (outside CC's −2..+2; the value goes into the
     settings the RAW recording reads). Sharpness Off is now **ART-only**: picture mode 9 keeps stock Sharpness.
  2. `cc_trim` (#117) built a trimmed copy for every CC look. With Vividness, Highlight and Shadow all 0 it now
     hands back the `LOOKS.BIN` record itself (the minimal-CC data path), so the camera can bisect without a
     reflash: neutral dials vs one dial moved.
  This assumes two causes: v0.3.0's (ART passes on key-11 jobs, fixed by #117) and a new one in rc1 (the
  symptom changed from "JPEG saved" to "nothing saved"). If a neutral-dial CC capture still crashes, the
  remaining suspects are the art_ux data tables, the gamma stage on CC jobs and the halation_cpu WDT edits.
  Camera plan: `phase4_hardware.md` §16 (`v0.4.1-test-cc`).
- **Fix attempt 2 camera result 2026-12-13 (`camera-tested`): NOT fixed.** `v0.4.1-test-cc`, CC Hue 0, dials 0,
  RAW+JPEG: the first shot saved nothing and the SD icon kept blinking. Live view did not freeze this time.
  Sharpness Off and the `cc_trim` copy are ruled out. Next: module bisection, `phase4_hardware.md` §17 (five
  `v0.4.1-diag-cc-*` builds: base, +art_ux, all-but-art_ux, +gamma, +grain/halation/halation_cpu).
- **Module bisection result 2026-12-13 (`camera-tested`, §17):** base, +art_ux and +gamma PASS. Builds with
  grain/halation/halation_cpu/min_ss FAIL and boot-loop in P. Round 4 (§18) splits that group per module.
- **Cause (`camera-tested` 2026-12-13, §18): `feature_grain`** (base + grain alone freezes; halation, CPU halo,
  min_ss pass). Mechanism (`analysis/guess`): the #117 job-key gate is not a picture-mode test; a key-2 job in a CC
  capture took the CC look's grain and the Grainy Film II work-list. **Fix 3 (`emulator-only`):** ART-only passes use
  `resolve_art_look` ("no look" in Color Creator). Camera plan §19 (`v0.4.1-diag-cc-grain2`, `v0.4.1-test-cc2`).
- **P boot loop in D3/D5 (`camera-tested`, both with grain):** unexplained; check again on test-cc2 (§19.2).
- **Reference:** `port/docs/v0.3.0_cc_crash_issue.md`, `port/docs/history/v0.3.0_crash_bisect.md`,
  `port/docs/cc_quick_menu.md`.

## 7. Freeze after rapid shots with a Bloom look (seen once, not reproduced)
- **Symptom:** v0.3.0 image `0dd624ac…` (flashed as provisional `v0.3.1`) in P mode with test-pack `Bloom 5`
  (ART1 II, stock base Pop Art II). After about 3 shots back to back the screen went black, input stopped working,
  and a battery pull was needed. About 2 frames were saved. The user could not reproduce it in later attempts
  (2026-12-13). `camera-tested` (single occurrence).
- **Leads (`analysis/guess`):** (1) live-view Bloom forces the stock LV Soft Focus route on a non–Soft Focus
  ART base, and its buffers may collide with the previous still's 3-pass Soft Focus processing; (2) the ART builder
  takes the still route for `job+11341` classes 0..3, so an LV job with such a class would run the still route;
  (3) the same symptom as #6 (black screen after the shutter, prop-getter calls from the capture path), which Glow adds
  to (sid 890 read).
- **Status:** tracking only. Details and the A/B plan are in `test_logs/phase4_hardware.md` §10.

## 8. 4K 150M clips stutter in in-camera playback (2026-12-15, `camera-tested`)
The recorded files are fine: rc4 Muted 360 of 360 frames unique at 139.7 Mbit/s, test-v2 Muted 90 of 90 at 135.7, and they play perfectly on a computer. Only in-camera playback stutters. Separate, addressed in v0.5.0-rc5 (`camera-tested`): the 4K film-sim clip of `v0.5.0-probe-space` recorded at about 10 fps (each picture stored three times); the movie-rate hooks and the still-only effects option fixed that, see `movie_4k_stutter.md`.

## 9. Video with a film sim has no grain, halation or glow (by design, v0.5.0+, `camera-tested`)
- With `feature_movie_still_fx` (default in full-ux / full-art releases) grain, halation, glow and clarity run only for
  still jobs; movie and movie live view keep colour, tone, base curve and split tone. This is what lets a film sim in
  an ART slot record 4K 30p at full frame rate together with `feature_movie_rate` (docs/movie_4k_stutter.md).
- Build without it: `--no-movie-still-fx`. Layout legacy releases do not include `feature_movie_rate`: film sims in the
  Soft Focus / Key Line ... slots then keep the stock ART movie rate (10 fps etc. at 4K 30p).

## 2c. Video recording crashes in ART mode with Neon Night (rc8)
- **Symptom (`camera-tested` 2026-12-16, `v0.5.0-rc8`):** recording video in ART mode with Neon Night crashes (Grain Low, Halation High, Halo Color Blue, Glow Bloom, Shadow Tint Blue, Shadow Amount Med, Highlight Tint Orange, Highlight Amount High, Sharpness Med, Border White +2). Not reported: the kind of crash, the movie size, `CRASH.BIN`.
- **Suspected cause (`analysis/guess`):** the two Diorama slots use the stock per-ART-filter movie rate, which the emulator shows at double frame rate there (`emulator-only`, `movie_artcrash.md`).
- **Fixed, `camera-tested` (`v0.5.0-rc9`, and v0.5.0):** hook at 0x60314c39, so active looks in those slots record at the normal frame rate without crashing. rc5..rc8 still have the fault.
- **Remaining limit, `camera-tested` 2026-12-17:** video with a look in the two Diorama slots (Neon Night and Teal & Orange in the starter pack), recorded from e.g. P mode, has no sound. The looks can't be selected in video mode. Likely cause (`analysis/guess`): stock sets prop `0x8b91` to 0 for picture mode 106.
- **FIXED in v0.5.1 (`camera-tested` 2026-12-21 on rc1, recorded in ART mode):** these videos now have sound and follow the Movie Sound setting ([v0.5.1_diorama_sound.md](v0.5.1_diorama_sound.md)). Film looks can also be selected in movie mode (entry 11).
- **Workaround, `camera-tested` 2026-12-17:** pick the same look in Color Creator; the video comes out fine.

## 10. `--no-border` also removes other ART sidebar rows (v0.5.0, #150)
- Glow, Shadow/Highlight Tint and Amount, and Sharpness disappear from the ART quick-menu sidebar along with Border, because the scrolling sidebar is built only with `feature_border`. They stay in *Picture Mode → Art Filter → right*. The default build is not affected.

## 11. Movie mode: ART looks missing from the picture mode strip (SOLVED; time-lapse mode still excluded, #161)
- **Status: SOLVED** (`camera-tested` 2026-12-21, `v0.5.1-rc1`). Reported once with the mode dial on movie; after a reflash it can't be reproduced and film looks can be selected there. The cause of the first report is unknown.
- **Still so, on stock and Caduceus alike (`camera-tested`):** the time-lapse movie mode doesn't offer ART modes. Follow-up for 0.5.2 or later: #161.
- **Leads for #161 (`analysis/guess`, trace stopped before an om-emu check):**
  - The picture mode list builders (0x60dde062, 0x60ddfd50) and their tables include the ART modes, so the lists are not what excludes them.
  - Likely cause: stock value rule 0 at 0x6044850c (rule record 0x60467558 for sid 111). With sid 1438 = 4 and sid 44 = 1 (movie), ART 8..19, 26, 27, 60 and also 7, 20, 63 become Natural; 0, 1, 2, 3, 5, 6, 28 and 21 (Color Creator) stay allowed. Rule 5 does the same with sid 1438 = 4 alone.
  - Sid 1438 (values 2/1/4) is a movie size/speed setting; 4 also turns movie sound off (sid 102 = 0). Whether 4 is time-lapse or high-speed movie is not confirmed.
  - The first report listed the same allowed set, so sid 1438 may have been 4 at the time (guess).
  - rc1 is byte-identical to stock in these rules, the value check, the list builders and their tables.

## 12. v0.5.1 items not checked on a camera
- Shipped as `emulator-only`: recordings past 30:00 and the shown time past 1:59:18 (#143), `_` in Edit Filename (#42), Noise Filter per look (#146), the hidden settings Focus Ring, Lens Info Settings, EV Step and Peaking page (#145). Open rows: [v0.5.1_camera_checklist.md](v0.5.1_camera_checklist.md).
- Panasonic/Leica aperture ring (`--panapring`, #127): on by default from v0.5.2. `camera-tested` only with the DJI 15 mm (contributor reports on #127); other lenses are untested. Opt out with `--no-panapring`.
- The EXIF Noise Filter tag shows the camera-wide setting, not the per-look value (0.5.2).

## 13. Jittery live view in ART with Glow = Bloom (#166)
- **Symptom (`camera-tested`, reporter, v0.5.1):** live view shakes with Glow Bloom or Bloom+; calm during half-press; fine through Color Creator.
- **Likely cause (`analysis/guess`):** the stock Soft Focus pass runs at the slot's 60 fps; stock limits it to 30.
- **Fix (`emulator-only`):** Bloom preview at 30 fps, option `--lv-bloom` / `--no-lv-bloom`. Waiting for the camera check: [lv_bloom_jitter.md](lv_bloom_jitter.md).
- **Workaround now:** Glow Off in the Art menu while framing (the photo then has no glow either).

## 14. One Touch WB on Delete or SCP does not open; with Live ND it shoots the series
Both seen by the user on a v0.5.3 test build (`camera-tested` 2026-12-29: Delete, and Live ND; SCP and High Res Shot not tried). **Fixed for v0.5.4 (`emulator-only`); v0.5.3 still has both.**

- **Delete / SCP:** One Touch WB works while its button is held, and stock asks for that (`ca_get_key_state` `0x60cc5ddc`). Delete and SCP are sent on as FN9 / FN10, buttons this body lacks, so the
  answer was always "not held". Now `bf_key` (`feature_btn_fn`) asks about the real button. Workaround in v0.5.3: put One Touch WB on REC.
- **Live ND, High Res Shot:** they turn every shot in their drive mode into a burst and did not look at the camera's shooting type (`0x61fa7504`: 2, 3 = One Touch WB). Now `hr_st` takes the burst away when that type
  is set and `hr_sid` does not bring it back while it lasts (`feature_high_res`). Workaround in v0.5.3: switch them Off for the reading.
- **Not known:** the reading itself. om-emu does not take it, and the drive mode is still a silent sequential one during it, as stock allows (`analysis/guess`: stock then takes the reading as usual).

## 15. Looks turn colours the wrong way (blue goes teal, warm light goes pink)
- **Affects:** every release up to v0.5.3 (`camera-tested` 2026-12-29). **Fixed for v0.5.4 (`emulator-only`).** Cause, the changed starter looks and what to do with existing packs: [hue_direction.md](hue_direction.md).

## 16. High Res Shot / Live ND: a second shot during saving may restart the camera
- Never seen or tried on an E-M10 IV; it happens on the E-P7. The same faulty path is in this firmware and stops the emulated camera when its state is set by hand (`emulator-only`). v0.5.3 and v0.5.4-test2 have no guard.
- **Guard for v0.5.4 (`emulator-only`):** such a sequence now ends as a normal one; also when the camera is switched off during the burst. A second shot during merging may still spoil a picture (`analysis/guess`).
- **Workaround:** wait until the card light is off. Details and camera steps: [v0.5.4_high_res_guard.md](v0.5.4_high_res_guard.md).

## 17. After Next / Prev Look on ART, live view and the quick menu show the old look
- **Affects:** releases with Next / Prev Look up to v0.5.4-test3 (`camera-tested` 2026-12-30). The look itself is applied; P/A/S/M and Video are fine.
- **Fixed for v0.5.4 (`emulator-only`), from test4:** [v0.5.4_look_step_display.md](v0.5.4_look_step_display.md). **Workaround:** choose the look in the quick menu.
