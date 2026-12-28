# Release notes — Caduceus for the OM-D E-M10 Mark IV

## v0.9.0 — High Res Shot and Live ND Shooting

> **Status:** works on an E-M10 IV (`camera-tested`, user, 2026-12-28), with the AF target screen fix. High Res Shot, ND8 and the menus were tested in 0.9.0A to
> 0.9.0C. ND2 and ND4 were not reported and count as `emulator-only`. The release image `DCOLYMP/E1409999.BIN` = `a73ff563…`. Checklist: `port/docs/v0.9.0_checklist.md`.
> Build: `--release v0.9.0 --film-entry full-ux --fw-version 0.9.0 --sharp-off --ir-swap --lens-corr --screenshot --small-target --pro-capture --menu-a2 --high-res`.
> Firmware screen: Caduceus 0.9.0.

- **High Res Shot** (Shooting Menu 1): 8 exposures with a moved sensor become one 80 MP raw file, `H....ORF`. Start delay 2 s unless changed; 4 s was good on the camera.
- **Live ND Shooting** (Shooting Menu 1, S and M only): ND2, ND4 or ND8 averages 2, 4 or 8 exposures into one 20 MP raw file, `N....ORF`.
- While one of them is on, only *Silent Single* and *Silent Custom Timer* can be chosen; the old drive mode and quality come back afterwards.
- **Buttons:** SCP as a button function; Screenshot on Delete and SCP; *Off* on the SCP button really switches it off.
- **Fixed:** with the AF area on *All*, Right on the AF target screen ran into memory without code (v0.8.0; confirmed on the camera). A second wrong change of v0.8.0, in
  code for the phone app, is gone too ([details](../port/docs/pro_capture.md)).
- **Fixed:** the title of page A2 reads *A2. AF/MF*.
- High Res Shot is ported from the E-P7 project (see `NOTICE`). Details: [high_res.md](../port/docs/high_res.md), [scp_button.md](../port/docs/scp_button.md).

## v0.8.0 — Pro Capture and Custom Menu A2

> **Status:** Pro CapH, Pro CapL and PreMF are `camera-tested` (user, 2026-12-27, in the test builds 0.8.0B and 0.8.0C; v0.8.0 is 0.8.0C with another version
> number). The other new settings are `emulator-only`. The release image `DCOLYMP/E1409999.BIN` = `dd796787…`. Checklist: `port/docs/v0.8.0_checklist.md`.
> Build: `--release v0.8.0 --film-entry full-ux --fw-version 0.8.0 --sharp-off --ir-swap --lens-corr --screenshot --small-target --pro-capture --menu-a2`.
> Firmware screen: Caduceus 0.8.0.

- **Pro Capture:** drive modes **Pro CapH** and **Pro CapL**, with the camera's own code that the firmware had but did not offer. On the camera: 10 pictures at
  about 11.5 a second in High, 9 at about 5 in Low. Green arrows show while a half-press keeps pictures.
- **Removed:** the Pre-Capture button function of v0.7.0 and v0.7.1, and its code. A button that was set to it needs another function.
- **Custom Menu A2:** AF Scanner, C-AF Lock, MF Clutch, Preset MF distance, AF Area Pointer, Release Priority and Drive Mode Customization. Page A is now A1 and has
  **AF Limiter**; *Lens Info Settings* moved to page I. *Bulb/Time Focusing* is on page D2.
- **PreMF:** an AF mode and a button function that send the lens to the distance you set.
- The ideas for the drive modes and menu pages come from the E-P7 project (piratenpanda, see `NOTICE`). Details: [pro_capture.md](../port/docs/pro_capture.md).

## v0.7.1 — Pre-Capture works with looks

> **Status:** works on an E-M10 IV (`camera-tested` 2026-12-26: the user reports that it solves the problem below; single checks were not reported). The
> release image `DCOLYMP/E1409999.BIN` = `d1cc8cab…`. Checklist: `port/docs/v0.7.1_checklist.md`.
> Build: `--release v0.7.1 --film-entry full-ux --fw-version 0.7.1 --sharp-off --ir-swap --lens-corr --screenshot --small-target --precap`.
> Firmware screen: Caduceus 0.7.1.

- **Fixed:** with a look or Art filter on, live view stopped about 1 second into a Pre-Capture half-press. The camera has less picture memory
  free there; Pre-Capture now keeps fewer pictures (about 5 from before the press; that number is `emulator-only`)
  ([details](../port/docs/precap_re.md)).
- Otherwise the same as v0.7.0.

## v0.7.0 — Pre-Capture

> **Do not use:** live view stops when Pre-Capture is used with a look or Art filter. Use v0.7.1.

> **Status:** Pre-Capture is `camera-tested` in test build 0.7.0L (user, 2026-12-26: 9 pictures before and 6 after with a quick press). v0.7.0 is that build plus
> *Sharpness Off* and *IR swap* from v0.6.0; **this exact build is `emulator-only`** until it has been flashed. The release image
> `DCOLYMP/E1409999.BIN` = `a248b24d…`. Checklist: `port/docs/v0.7.0_checklist.md`.
> Build: `--release v0.7.0 --film-entry full-ux --fw-version 0.7.0 --sharp-off --ir-swap --lens-corr --screenshot --small-target --precap`.
> Firmware screen: Caduceus 0.7.0.

- **Pre-Capture (new):** a button function for *Silent Sequential H*. A half-press keeps the last pictures in memory; a full press saves them,
  followed by new ones. Letting go of a half-press saves nothing ([details](../port/docs/precap_re.md)).
- Everything from v0.6.0 is included. The code for Pre-Capture is based on fovea (MIT, see `NOTICE`).

## v0.6.0 — small focus point, Lens Corr. and Screenshot buttons

> **Status:** works on an E-M10 IV (`camera-tested` 2026-12-25, reported by the user as a whole: "Tested on camera, looks good"; single checks were
> not reported). The release image `DCOLYMP/E1409999.BIN` = `b82e4385…`. Checklist: `port/docs/v0.6.0_checklist.md`.
> Build: `--release v0.6.0 --film-entry full-ux --fw-version 0.6.0 --sharp-off --ir-swap --lens-corr --screenshot --small-target`.
> Firmware screen: Caduceus 0.6.0.

- **Based on the original project's v0.5.2-rc2** (main build). Everything in [its release notes](../port/docs/v0.5.2_rc2_release_notes.md) for the main
  build applies, with its known issues and its labels.
- **Small focus point:** an AF area with about half the focus area of *Single* ([details](../port/docs/small_target_af.md)).
- **Screenshot button:** faster than in rc2. Live view is copied first, and SAVING shows from the press until the file is finished. The left edge of live
  view screenshots is black instead of pink or green ([details](../port/docs/screenshot.md)).
- **Lens Corr. button:** as in rc2 ([details](../port/docs/lens_correction.md)).
- **Recording with the shutter button** is a choice here: *Button Function > Shutter in Video*. It starts on Stock, unlike the first 0.5.2 test versions below.
- **Installer:** IR swap is shown as what it is here, a button function that starts off. A build without photo borders is not possible, because Lens Corr.
  draws its sign with them.

## v0.5.2 (test versions, part of v0.6.0)

### New, on by default
- **Panasonic/Leica lens aperture ring (#127, by jbierling):** the ring on these lenses sets the aperture in A and M
  modes. Contributors reported it working with the DJI 15 mm (`camera-tested`, reported on #127); **other lenses are untested**.
  `--no-panapring` (installer: answer **n**) leaves it out. v0.5.0 and v0.5.1 recipes still install exactly as before.
- **Delete asks with Yes selected (#155):** deleting a single picture opens the confirmation with **Yes** highlighted, so
  one OK erases it. All Erase, Format and the reset prompts still start on **No**. Status: `emulator-only`
  (1 byte in place; `--no-del-yes` leaves it out).
- **Shutter button starts and stops video (#156):** in **Video mode** the shutter button now always starts and stops
  recording. **The REC button then does nothing in Video mode** (only one trigger can be registered). In P/A/S/M the REC
  button records as before. Half-press focus is expected to be unchanged. Status: `emulator-only` (the emulator cannot
  record video; 3 x 2 bytes in place; `--no-movie-s2` leaves it out). Please test: shutter starts, shutter stops,
  half-press AF before and during recording.

## v0.5.1 — 9-hour video, Noise Filter per look, hidden settings, sound and mono fixes

> **Status:** short camera test passed 2026-12-21 (`camera-tested`). The release image `DCOLYMP/E1409999.BIN` = `5a77fa9f…`
> is byte-identical to `v0.5.1-rc2`, which passed start-up, 4K and Full HD recording with the on-screen time, and playback.
> rc1, which differs only in six recording-time constants, passed the items marked `camera-tested` below. Everything marked
> `emulator-only` has not been checked on a camera (`port/docs/v0.5.1_camera_checklist.md`).
> Build: `--release v0.5.1 --film-entry full-ux --sharp-off --fw-version 0.5.1`. Firmware screen: Caduceus 0.5.1.

### New, on by default
- **9-hour video recording limit (#143):** the 29-minute (and 2-hour) recording caps are raised to 9 hours, and the
  movie remaining-time estimate no longer stops at 29 minutes (`camera-tested` on rc1: more than 29 minutes shown). The
  recording time shown while filming, on screen and over Wi-Fi, no longer goes wrong above 1:59:18 (`emulator-only`).
  The 4 GB file split, battery and heat limits stay stock. A recording longer than 30 minutes has not been tested on a
  camera yet. `--no-rec-limit` leaves it out.
- **`_` in Edit Filename (#42):** the file-name character picker offers `_` after `Z`. `--no-filename-us` leaves it out.
  Status: `emulator-only`.
- **Noise Filter per look (#146):** a **Noise Filter** row in the Art menu (Look / Off / Low / Std / Camera). *Look* uses the
  value stored in the look, *Camera* the normal setting. Stills with ART looks only; Color Creator is unchanged. The EXIF
  Noise Filter tag still shows the camera-wide setting. `--no-nf-look` leaves it out.
  Status: `emulator-only`.
- **Hidden stock settings (#145):** **Focus Ring** and **Lens Info Settings** in Custom Menu A, **EV Step** in Custom Menu D1,
  and the full three-row **Peaking** page (press right on a row to change it). `--no-focus-ring`, `--no-lens-info`,
  `--no-ev-iso-step` and `--no-peaking-page` leave them out.
  Status: `emulator-only`.

### New, off by default (not tested on a camera)
- **Panasonic/Leica lens aperture ring (#127, by jbierling):** `--panapring`, or the installer option, lets the ring on
  these lenses set the aperture in A and M modes. **Tested in the emulator only, never on a camera.** If you have such a
  lens, please try it and report how it works in #127. If the feedback is good, it is planned to be on by default in a
  later version.

### Fixed
- **Sound in videos with a look in the Diorama slots** (`camera-tested` on rc1, recorded in ART mode): the camera switches Movie Sound off while Diorama is
  selected, which also muted looks in those two slots. They now follow your Movie Sound setting; stock Diorama is unchanged.
- **Monochrome starter looks (#151):** Tri-X 400 and HP5 Plus now use a mono 3x3 colour matrix (identical rows), so they
  are grey instead of keeping blue/green colour (`camera-tested` on rc1). Copy the
  new `EM10MOD/LOOKS.BIN` to the card to get this fix. Control Panel exports still need the same values upstream.

### Changed
- **Firmware screen:** Setup → Firmware shows `Caduceus : 0.5.1`, the full version (`camera-tested` on rc1; `--fw-version 0.5.1`; the
  version box is widened to fit). Older recipes (`--fw-version X.Y`) build byte-identically.
- **Installer needs no `numpy` (#40):** the double-click launchers and `--from-edits` run on a plain Python 3.9+
  with no venv, pip or internet. `numpy` is still used when installed (faster); the pure-Python path gives the
  same bytes (`port/scripts/test_no_numpy.py`, random data). An existing `.venv` is still used.

### Known limits, planned for later
- Time-lapse movie mode doesn't offer the film looks, as in stock (#161).
- The EXIF Noise Filter tag doesn't show the per-look value yet, and spot metering at the AF target is not included. Both are
  planned for 0.5.2.

## v0.5.0 — Photo borders, smooth video, XPan, Log video, SCP & sidebar controls, EXIF look names (`camera-tested`)

> **Status:** `camera-tested` 2026-12-17. The release image `DCOLYMP/E1409999.BIN` = `3abd58fd…` is byte-identical
> to `v0.5.0-rc11`, which passed camera testing (`port/docs/test_logs/phase4_hardware.md` §41; earlier checks on
> rc9 §39, rc10 §40). Build: `--release v0.5.0 --film-entry full-ux --sharp-off --fw-version 0.5`.
> Firmware screen: Caduceus 0.5.

### New, on by default
- **Photo borders (#144):** a **Border** row in the Art menu (and **Bd** tile in LV-SCP) adds a white (+1 to +5) or
  black (-1 to -5) frame to the JPEG, with a live-view preview. Starts at Off. RAW, video and Color Creator are
  unchanged. `--no-border` leaves it out.
- **Full ART quick-menu sidebar with live value icons:** on the ART dial position, scroll down past Halo Color for
  **Glow** (Bloom, Bloom+, Clarity), **Shadow Tint**, **Shadow Amount**, **Highlight Tint**, **Highlight Amount**,
  **Sharpness** and **Border** — all with live value labels on every card, matching *Picture Mode → Art Filter → right*.
- **LV Super Control Panel (SCP) Film Sim controls:** in P/A/S/M with LV-SCP enabled, the four tiles below the Film
  Sim badge control **Glow** (`Gl:*`), **Border** (`Bd:*`, or **Halo Color** `HC:*` in `--no-border` builds),
  **Grain** (`Gr:*`), and **Halation** (`Ha:*`) across all 31 assigned Film Sim slots — with live sub-dial cycling
  and full-text OK popups. Monochrome, standard Picture Modes, unassigned ART slots, and boots without `LOOKS.BIN`
  stay 100% stock.
- **Full frame rate for video with looks (incl. Diorama slots):** some looks inherited a stock limit of 10 frames per
  second or less at 4K 30p, and Diorama-slot looks crashed in ART-mode recording. Active looks now record at the full
  normal frame rate across all slots.
- **Grain, halation and glow are for photos only:** videos keep the look's colours, tone, base curve and split tone.
- **XPan (65:24) and 21:9 photo formats (#38):** live view, tap-to-focus, menus, Super Control Panel tile and
  live-view icon follow the format. `--no-xpan` leaves it out.
- **Log video (#124):** Movie mode with Picture Mode **Muted** records the firmware's hidden flat log curve for
  colour grading (Muted stills stay stock). `--no-movie-log` leaves it out.
- **EXIF look name:** writes the active look's name to `ImageDescription` (`0x010E`) and `Caduceus <name>` to
  `UserComment` (`0x9286`) on both JPEG and ORF files for ART and Color Creator looks (`--no-exif-name` leaves it out
  when building from source).
- **Clearer Color Creator labels:** Color Creator shows `Color: <name>` in the Picture Mode menu and `C:<name>` in
  the Super Control Panel so Hue 0 is clearly distinct from Art Filter slot 0 below it.
- **Crash logger (#142):** saves `EM10MOD/CRASH.BIN` at the first start after a crash. `--no-crash-log` leaves it
  out. Normal use is `camera-tested`; saving a real crash is `emulator-only`, because none has happened on camera yet.

### Changed
- **Installer:** builds `v0.5.0` with XPan, Log video, photo borders and the crash logger on by default, and asks
  about each optional feature except the crash logger. New flags: `--no-xpan`, `--no-movie-log`, `--no-border`, `--no-crash-log` (`--xpan`
  and `--movie-log` remain accepted). All 255 option combinations build without extra tools via `variants.json`.
- **Start-up:** code is placed in layout v2 (#51) behind section-copy gates. This fixes the start-up loops seen in
  early 0.5 test builds.
- The docs now match v0.5.0; several pages still described v0.1.

### Fixed
- **Grain, glow, halation and borders missing from photos in some slots:** on Grainy Film and Dramatic Tone (e.g.
  Split Glow in the starter pack), changing sliders such as Halation — or a left-over stock Art Effect — switched all
  of them off in the photo. Fixed.
- **ART-mode video crash in Diorama slots:** active looks assigned to Diorama I/II slots (e.g. Neon Night) now record
  as normal full-rate movies instead of crashing in ART mode.

### Known issues
- 4K clips at 150 Mbit/s (`--movie-4k-150`, opt-in) stutter when played in the camera. The files play normally on a computer.
- **No sound in video with looks in the two Diorama slots** (Neon Night and Teal & Orange in the starter pack), for
  example when recording from P mode. The frame rate is normal. Workaround: pick the same look in **Color Creator**;
  the video then records normally, with sound.
- XPan and 21:9: no grid lines in live view, and the focus area outline in the Super Control Panel keeps its 4:3 shape.

## v0.4.1 — Color Creator looks, upright vertical videos, installer options (`camera-tested`)

> **Status:** `camera-tested` 2026-12-14: the release image passed the smoke test
> (`port/docs/test_logs/phase4_hardware.md` §20). Build:
> `--release v0.4.1 --film-entry full-ux --sharp-off --fw-version 0.4` (vertical-video rotation on by default).
> `DCOLYMP/E1409999.BIN` = `cd5b6184…`. Firmware screen: Caduceus 0.4. It is the `camera-tested` `v0.4.1-test-cc2`
> (§19) plus the vertical-video spans, which are byte-identical to the `camera-tested` `v0.4.1-test-all` (§15).

### New
- **Color Creator looks (#115, #117):** Color Creator is the *colour-only* way to use a look. *Picture Mode →
  Color Creator*, turn **Hue** to pick the look (same order as the Art menu); the Super Control Panel shows its
  name. **Vividness**, **Highlight** and **Shadow** adjust the selected look (0 = as designed). It applies the
  look's colour and tone (HSL, matrix, Blacks/Whites, base curve, split tone); grain, halation, glow, clarity and
  Sharpness Off stay in the Art menu, and Sharpness is the camera's own setting. Hue past the last look, or no
  `LOOKS.BIN`, gives stock Color Creator. `--art-only` builds without it. `camera-tested` on `v0.4.1-test-cc2`
  (2026-12-14): RAW+JPEG captures, the trims and the name.
- **Fixed: the Color Creator capture freeze (#115).** Earlier ART + Color Creator builds froze on the first RAW+JPEG
  shot with a look. The grain pass (an Art-filter stage) ran in a Color Creator capture, because its gate tested a
  per-job key instead of the picture mode. The Art-only passes now check the picture mode.
- **Vertical video (#125):** a movie started with the camera on its side or upside down gets a rotation in its
  MOV header, so it plays upright on computers and phones. Level clips are unchanged.
- **Feature table:** `docs/INSTALL.md` → *Features and options* lists every feature, whether it is on, and how to
  change it.

### Changed
- **Installer rewritten.** The double-click launchers set up Python (`.venv` + `numpy`) on first run and ask about
  each optional feature (Color Creator looks, vertical video, 4K 150 Mbit/s, IR swap), defaulting to the release's
  choice. Terminal flags: `--art-only`, `--no-video-rot`, `--movie-4k-150`, `--ir-swap`. No toolchain is needed for
  any combination: `--release` now also writes `variants.json` (every option combination, plus the Art-menu-only
  build), and `--from-edits … --variant KEY` applies one. With the defaults, the output is byte-identical to
  `--from-edits`. The old installer built a v0.2-era feature set and failed with "no free gate space" for
  `--features halation-cpu`.
- `build_em10iv.py --release` includes `feature_video_rot` for full-art/full-ux unless `--no-video-rot`.
- **Python 3.9** (the `python3` built into macOS) works for building (#134).

### Known issues
- Booting straight into ART slot 1.1 can show a stock Art Effect frame until you switch film sims (#137; also in
  v0.4.0). It's a stored stock Art Effect, not a firmware fault. Fix: take `EM10MOD/LOOKS.BIN` off the card, boot
  in ART on Pop Art I, set **Art Effect** (the second row) to **Off**, then put `LOOKS.BIN` back. See
  [TROUBLESHOOTING.md](TROUBLESHOOTING.md#a-frame-or-other-art-effect-appears-when-the-camera-starts-in-an-art-slot).
- Menus showing stock after a flash (seen once): reflash the same file (`port/docs/known_issues.md` §2b).

## v0.4.0 — Lowest S/S, Sharpness Off + Sharpness row, Control Panel looks (`camera-tested`)

> **Status:** `camera-tested` 2026-12-13. The release image `55c7115a…` passed the smoke test
> (`port/docs/test_logs/phase4_hardware.md` §12), and Lowest S/S and Sharpness Off also passed on rc1 (§11).

Build: `--film-entry full-art --sharp-off --fw-version 0.4`. Firmware screen: Caduceus 0.4. Color Creator stays
stock (see Known issues).

### New
- **Lowest S/S Setting (#101):** Custom Menu D1 row under ISO-Auto Set. Auto = stock; a set speed keeps the
  shutter at or above it in P/A with ISO Auto and raises ISO first.
- **Sharpness Off (#38):** stills taken with a Caduceus look use zero in-camera sharpening (Sharpness -5 in
  EXIF). Live view is unchanged.
- **ART Sharpness row (#119):** ART submenu page 2, under Glow: Look / Off / Low / Med / Camera
  (capture Sharpness -5 / -5 / -3 / -1 / the camera's own). Look = Off until looks carry their own sharpness.
- **Starter pack:** six looks exported from the Control Panel (cakelesscoder/caduceus-ep7#96) replace Eterna 500T,
  Delta 3200, Pastel Pop, Acid Green, Electric Blue and Night Vision: Split Glow (Grainy Film I), Split Only
  (Pin Hole II), Glow Only (Vintage I), Halo Red (Vintage II), Clarity Pop (Vintage III), HSL Shift (Bleach Bypass II). The other looks keep their slots.

### Changed
- Starter `LOOKS.BIN` values clamped to the shared Control Panel ranges, so the pack opens in the panel.
- `--from-edits` rebuilds the v0.3.0 and v0.4.0 recipes without the toolchain (allowlist fixes).

### Known issues
- **Color Creator film sims are still disabled (#115, #117).** The v0.4.0-rc1 camera test (ART + Color Creator)
  still crashed on Color Creator capture, so the #117 fix did not address the cause. The crash needs a look in
  Color Creator and RAW recording (JPEG-only works). The investigation continues
  on #117; the Color Creator code stays in the tree and is left out of this build.

## v0.3.0 — split toning, Glow, starter pack (`camera-tested`)

> **Unofficial, experimental firmware.** Flashing can brick the camera or lose data. Read
> [`INSTALL.md`](INSTALL.md). Never flash on a body other than the OM-D E-M10 Mark IV (`E140`) v1.1.
>
> **Hardware status:** `camera-tested` PASS on 2026-12-09 (build at `c3cf266`) — split tone bends
> correctly (LV + JPEG), all four on-camera sliders read out and apply, built-in `LOOKS.BIN` split
> works, firmware version reads `0.3`. No crashes, freezes, or corruption reported.
>
> **Final build:** `camera-tested` PASS on 2026-12-12 — the section-gate build boots in P, A, S, M and
> ART (the #114 P-mode boot loop is fixed) and ART capture with grain / halation / split looks works.
> Color Creator film-sim stays disabled in v0.3.0 (#115).
>
> **Release image** (`0dd624ac…`): `camera-tested` PASS on 2026-12-13. It is the section-gate build plus the #113
> Glow row, live-view Bloom and the LV Super Control Panel Picture Mode tile. It was flashed under the provisional tag
> `v0.3.1` and is byte-identical to `v0.3.0`. One freeze after rapid shots with a Bloom look was seen once
> and could not be reproduced (`port/docs/known_issues.md` #7).

### Highlights

- **Split toning** (`feature_gamma`): per-channel 256×u16 gamma bend (OM-3 `st_run` formula) driven by
  `LOOKS.BIN` v4 `ext[7]`/`ext[8]` — separate shadow/highlight tint and strength, applied in live view
  and JPEG, `.ORF` untouched. **Status:** `camera-tested` (LV + JPEG output verified on E140 v1.1).
- **Four on-camera ART sliders** (Menu → Picture Mode → `right`): **Shadow Tint / Shadow Amount /
  Highlight Tint / Highlight Amount**, each `Look / Off / …`, persisting across Film Sim switches.
  Tint presets are build-configurable (`port/config/e140.json` → `ui.split_tint_presets`, default
  Orange/Green/Blue). **Status:** `camera-tested` (all 4 sliders read out and apply on E140 v1.1).
- **v0.3.0 starter pack** — a full 32-look `LOOKS.BIN` (every available slot): 16 classic film
  stocks (Portra 400, Ektar 100, Velvia 50, Kodachrome 64, CineStill 800T, Tri-X/HP5/Delta B&W…)
  plus 16 bold stylised looks (Cross Process, Bleach Bypass, Infrared, Cyanotype, Sepia, Pastel Pop,
  Acid Green, Electric Blue, Duotone Teal, Prism…) so every slot is distinct, exercising every
  supported field: 12-sector HSL, 3×3 matrix, Blacks/Whites/HL/Mid/Shadow tone, base curve, split
  tone, grain, bloom tint.
  Generator: `port/scripts/make_starter_looks.py`. **Status:** `emulator-only` (starter pack
  generated and verified in om-emu; individual looks camera-tested in prior testing).
- **Bonus 2 fix:** synchronous `LOOKS.BIN` load before the first ART-menu thumbnail repaint (no more
  blank thumbnails on the first open). **Status:** `emulator-only` fix, `camera-tested` behavior
  verified implicitly (no blank thumbnails observed).
- **Glow row** (#113, Menu → Picture Mode → `right`, 8th row): `Look / Off / Bloom / Bloom+ / Clarity`,
  independent of and stacking with Halation. **Live-view Bloom** preview through the stock LV Soft Focus path.
  **Status:** `camera-tested` 2026-12-13.
- **LV Super Control Panel Picture Mode tile** (P/A/S/M with Control Settings = LV-SCP): shows the look name
  and the slot badge instead of the stock ART tag/name. **Status:** `camera-tested` 2026-12-13.
- **Firmware version** now reports `0.3` in Setup → Firmware. **Status:** `camera-tested`.
- ART sidebar remains the 5-row layout (the viewer is a fixed 5-row design; see
  `port/docs/known_issues.md`). **Status:** `emulator-only` (sidebar layout verified in om-emu).
- **Color Creator film-sim disabled in v0.3.0.** The `full-ux` (ART + CC) build crashed every Color
  Creator still-capture (see `port/docs/v0.3.0_cc_crash_issue.md`), so v0.3.0 ships **ART-mode only**
  (`--film-entry full-art`). Color Creator is 100% stock; ART keeps split tone, grain, halation, the
  halo-colour sliders and atlas. A separate Color Creator grain-3 crash was fixed earlier
  (`port/docs/known_issues.md` #5).

### Verification status (v0.3.0)

| Feature | Status | Notes |
|---|---|---|
| Split tone gamma bend (LV + JPEG) | `camera-tested` | Verified on E140 v1.1, 2026-12-09 |
| Split tone 4 on-camera sliders | `camera-tested` | All 4 read out and apply correctly |
| Split tone LOOKS.BIN v4 ext[7]/ext[8] | `camera-tested` | Built-in look split works |
| Split tone prop override (sliders) | `camera-tested` | On-camera override drives gamma |
| Base curve selector (v4 ext[0]) | `emulator-only` | Verified in om-emu |
| v0.3.0 starter pack (32 looks) | `emulator-only` | Generated & verified in om-emu |
| ART sidebar 5-row layout | `emulator-only` | Viewer is fixed 5-row |
| Firmware version 0.3 | `camera-tested` | Setup → Firmware reads 0.3 |
| Glow row + live-view Bloom (#113) | `camera-tested` | 2026-12-13, phase4 §10 |
| LV SCP Picture Mode tile | `camera-tested` | 2026-12-13, phase4 §10 |
| Synchronous LOOKS.BIN load | `camera-tested` | No blank thumbnails observed |
| Binary audit (0 gap bytes, 0 clr aN) | `emulator-only` | Deterministic build, OE checksums PASS |
| Full Phase 3 regression | `emulator-only` | `test_em10iv_emu.mjs` → ALL PASSED |
| Release image `0dd624ac…` | `camera-tested` | 2026-12-13 (flashed as provisional `v0.3.1`) |

### Build

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.3.0/edits.json \
  --dist dist/v0.3.0
```

The builder emits the 32-look starter pack into `EM10MOD/LOOKS.BIN` and writes the
matching `SHA256SUMS.txt` / `BUILD_INFO.txt`; do not regenerate `LOOKS.BIN` afterwards.

Source builds use `--release v0.3.0 --film-entry full-art --fw-version 0.3`.

Release hashes:

```
0dd624ac16e07ba33ea05487f3cf60e7bc228086698a1741e78f2c25538f6959  DCOLYMP/E1409999.BIN
9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579  restore/E1409999.BIN
bf17d2780b7f07df0f0344a04ad66c3748d025b3d9a6a13a31064b04099324b2  EM10MOD/LOOKS.BIN  (32-look starter pack)
```

### Split-tone wiring note (for future settings)

The ART submenu's current-value readout is driven by the firmware's **fixed popup page → sid** table,
not by the sid in the action/item list. Each split slider therefore uses its page's fixed sid:
`405→461, 406→887, 407→462, 408→888, 409→463, 410→889, 411→464, 412→890`. Full table and rationale in
`port/docs/address_map.md`.

---

## v0.2.0 — full ART UX (`camera-tested`)

> **Unofficial, experimental firmware.** Flashing can brick the camera or lose data. Read
> [`INSTALL.md`](INSTALL.md). Never flash on a body other than the OM-D E-M10 Mark IV (`E140`) v1.1.
>
> **Hardware status:** `camera-tested` PASS on 2026-12-08 — full-UX build `40a0157e…` (Section 6 extension,
> ART atlas strip, menu/SCP/Quick-Menu names, 3 sliders + composition/persistence, dynamic icon badges).
> No crashes, freezes, or corruption reported. Evidence: `port/docs/test_logs/phase4_hardware.md`.

### Highlights

- **One `0x100`-only build** (`caduceus_art_ux`) carrying the **ART Filter** film
  simulations with the full UX.
- **Extended Section 6** (`+64 KiB` loaded, `0x6121c000..0x6122c000`) hosting new code/data in a proven
  loaded tail.
- **Runtime ART Atlas thumbnails** (Atlases #1/#2/#3) for Film Sim, Grain, Halation, and Halo Color tiles.
- **Global OSD GetString (#100)** look names in Quick Menu / SCP / active indicator.
- **Three independent ART sliders** — Grain (`sid 461`), Halation (`sid 463`), Halo Color (`sid 889`) —
  in the ART sidebar and Menu → Picture Mode → `right`, persisting across Film Sim switches.
- **Dynamic OSD icon badges** (`osd_icon_hook` @ `0x60d05896`): Live View ART touch button (`54x54` white
  badge) and Quick Menu pills (dark, gray border) with orange `1.1`/`1.2` slot tag and look initials;
  `1.1` vs `1.2` variation; stock `fmt=14` fallback.
- **Halation / bloom / clarity** + **CPU Y>224 halation**; **base curve + LCD tint** included by default.
- Shared Caduceus `LOOKS.BIN` v3/v4, auto-loaded on boot; `.ORF` untouched; silent stock fallback.

### Build

Requires the official E-M10 IV v1.1 firmware (not distributed) and Python 3.10+ with `numpy`:

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.2.0/edits.json \
  --gate-b --dist dist/v0.2.0
```

Source builds use `--release v0.2.0 --film-entry full-ux --gate-b` (needs the MN10300 binutils; see
[`INSTALL.md`](INSTALL.md)).

Release-candidate hashes (regenerate and compare at tag time):

```
40a0157ec6ee99b93a5c6e2841c00475004721417e4865f8529426b11e52b43e  DCOLYMP/E1409999.BIN
9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579  restore/E1409999.BIN
bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e  EM10MOD/LOOKS.BIN
```

### Verification status

- `camera-tested` (2026-12-08): full-UX build `40a0157e…` — Section 6 extension, ART atlas strip tiles,
  menu/SCP/Quick-Menu names, 3 sliders + composition/persistence, and dynamic icon badges (`1.1 KC` ↔
  `1.2 PW` on LV touch button + Quick Menu, stock fallbacks).
- `emulator-only`: full Phase 3 regression (`test_em10iv_emu.mjs` → ALL PASSED), deterministic build,
  0 inter-section gap bytes, 0 `clr aN`.

### Known issues

- Full colour/matrix calibration beyond the neutral-WB fix remains in progress (#16).
- IR R↔B swap is opt-in and still `emulator-only`.

### Upgrade / uninstall

Replace `DCOLYMP/E1409999.BIN` with the new build and flash. To uninstall, flash
`restore/E1409999.BIN` and remove `EM10MOD/`.

### Credits

Based on [Caduceus for the Olympus PEN E-P7](https://github.com/cakelesscoder/caduceus-ep7) by
**cakelesscoder**. Research/tooling from `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3`,
and `tadejs/caduceus-om5`. See `NOTICE`. Licensed Apache-2.0; Olympus firmware is not distributed.

---

## v0.1.0 — first public release (`camera-tested`)

> **Unofficial, experimental firmware.** Flashing can brick the camera or lose data. Read
> [`INSTALL.md`](INSTALL.md). Never flash on a body other than the OM-D E-M10 Mark IV (`E140`) v1.1.
>
> **Hardware status:** `camera-tested` PASS on 2026-12-04 — Gate A (ART, `4342ea…`), Gate B (Color Creator
> 12-look build, `9929af…`) and Gate C (edge/stress, Color Creator build). No crashes, freezes, or corruption
> reported. Evidence: `port/docs/test_logs/phase4_hardware.md`.

### Highlights

- **ART Filter film simulations**: 31 slots (ART1..ART16 with I/II/III variations), look names and initials
  in the camera UI, stock ART preserved for unassigned slots.
- **Color Creator film simulations** (separate `--ux color_creator` build; **not** in the `v0.1.0` ART artifact):
  Hue selects a look from `LOOKS.BIN`.
- **Auto-loading** of `EM10MOD/LOOKS.BIN` (shared Caduceus v3/v4 format, Control Panel share codes).
- **12-sector HSL + v4 colour matrix + Blacks/Whites tone** applied to JPEG; `.ORF` left untouched.
- **Silent stock fallback** for missing, truncated, corrupt, or out-of-range looks.
- **Opt-in `DEBUG.TXT` → `CADLOG.TXT`** diagnostics; zero writes when absent.
- **Stock restore** file included.

### Build

Requires the official E-M10 IV v1.1 firmware (not distributed) and Python 3.10+ with `numpy`:

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.1.0/edits.json \
  --gate-b --dist dist/v0.1.0
```

Source builds (`--release v0.1.0 --ux art_filter --gate-b`) additionally need the MN10300 binutils; see
[`INSTALL.md`](INSTALL.md). `--gate-b` is a release-safety interlock: the builder refuses to write a
card-flashable image without it. The `v0.1.0` hardware gate is recorded in #27.

Release-candidate hashes (regenerate and compare at tag time):

```
4342ea577cc57bfba641d390b65f2760f0a93c6a8e0179e122906aa10a75a90a  DCOLYMP/E1409999.BIN
9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579  restore/E1409999.BIN
bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e  EM10MOD/LOOKS.BIN
```

### Verification status

- `camera-tested`: stock v1.1 update/restore, safety steps 3–5, 4-look Color Creator MVP, 31-slot ART
  pipeline, `v0.1.0` ART build (`4342ea…`), Color Creator 12-look build (`9929af…`), Color Creator 31-look
  pack (latest Color Creator build, 2026-12-04), and an ART 31-look pack (ART implementation, earlier build).
- Gate C (edge/stress) was run on the Color Creator build per the tester's note.
- Not included: ART live-view numbered thumbnails (`0x102`, issue #20); combined ART+CC build (issue #32).

### Known issues

- Color Creator >4 looks is camera-tested with 12-look and 31-look packs; the 31-look test used the latest
  Color Creator build, not the `v0.1.0` ART artifact. The 32-look pack remains emulator-only.
- Colour matrix calibration beyond the neutral-WB fix is in progress (#16).
- One combined ART+CC build is not available; use the two separate builds (issue #32).
- ART live-view thumbnails are stock in this release.
- Glow/halation/grain/clarity/aspect overlays are not implemented.
- Monochrome looks are not applied in this release.

### What's next

Post-`v0.1.0` work — modular entry points, extended look effects, inherited photography features, video
unlocks, the public installer, and the Tier 2 features — is tracked in
[#35](https://github.com/hessius/Caduceus-EM10IV/issues/35).

### Upgrade / uninstall

Replace `DCOLYMP/E1409999.BIN` with the new build and flash. To uninstall, flash
`restore/E1409999.BIN` and remove `EM10MOD/`.

### Credits

Based on [Caduceus for the Olympus PEN E-P7](https://github.com/cakelesscoder/caduceus-ep7) by
**cakelesscoder**. Research/tooling from `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3`,
and `tadejs/caduceus-om5`. See `NOTICE`. Licensed Apache-2.0; Olympus firmware is not distributed.
