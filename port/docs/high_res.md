# High Res Shot and Live ND Shooting (`feature_high_res`, `--high-res`)

One press on a tripod gives an 80 MP raw file (10368 x 7776). The camera moves its sensor by half pixels between 8 exposures and puts them
together itself. Ported from the E-P7's `patches/high_res` (caduceus-ep7, Apache-2.0, see `NOTICE`).

**Status:** off by default; needs `--pro-capture` and `--menu-a2`. This code on v0.5.2 is `emulator-only`. On v0.5.2-rc2 (local builds 0.9.0A to 0.9.0, one
E-M10 Mark IV) it takes and saves an 80 MP file and Live ND's 20 MP file, and the menus work (`camera-tested`, 2026-12-27 and 28). The emulator does not run the
burst, the sensor shift, the saving or the raw compressor.

## Use
1. Shooting Menu 1 -> **High Res Shot** -> On. OK switches it on and opens its page: **Shutter Delay** (0 to 30 s, 2 s unless set) and **Charge Time** (a pause between the
   exposures, 0 to 30 s; stock, gives a flash time to recharge). The right key on On opens the page without switching it on.
2. Or, below it, **Live ND Shooting** -> On, with **ND Number** ND2(1EV), ND4(2EV) or ND8(3EV) on its page. Only in S and M; in the other modes the row is grey and it does nothing. Of the two
   only one is On at a time.
3. While one of them is on, the drive mode is **Silent Single** or **Silent Custom Timer** and all others are grey. INFO in the drive list opens the timer's settings, as always. Its seconds then take the place of the Shutter Delay, and there is one
   picture per press whatever number of frames the timer is set to. The quality is RAW. The old drive mode and quality come back after switching off, in the modes where it does not work,
   and while Bracketing is on. If a drive mode was chosen in between, that one stays.
4. Tripod, one press. The screen counts the delay, then shows "BUSY n/8", then "MERGING IMAGES" with a bar.
5. The card gets the normal 20 MP raw file and the 80 MP one, whose name starts with `H` and has the next number. Without a usable name it is `EM10MOD/HRnnnnnn.ORF`.

Both rows are in Shooting Menu 1 because Shooting Menu 2, where other bodies have them, already has its seven rows. There is no LV Simulation: see the end.

**High Res needs a start delay.** Without one two of three pictures were jagged, because the frames were up to 11 pixels off up and down; the one tried with 4 s was good
(`camera-tested`). 2 s is the default. A delay already set in the menu is kept.

**ND2, ND4, ND8** (row text "Live ND Shooting (S/M)"; ND8 `camera-tested` 2026-12-27: 3 of 3 files, moving water blurred, and the noise of flat areas is 1/2.8 of the single frame's, as for 8 frames averaged; ND2 and ND4 `emulator-only`): one press takes 2, 4 or 8 normal exposures without moving the sensor and averages them into one 20 MP raw file whose name starts with `N`.
Moving water or people blur as if the exposure were 2, 4 or 8 times as long, and noise goes down. The brightness is that of one exposure, so set the exposure as for a normal
picture. There are short gaps between the exposures, so fast things show as steps. A bright drop that is white in only some of the frames can get a pink edge. No live preview. Tripod, RAW only, the same start delay and the same waiting as High Res.

**No film grain while one of them is on.** The look's grain goes into the preview of the normal 20 MP file only, never into the 80 MP one. On v0.5.3-test2 with a grain look the capture
worked, but the normal file was destroyed (`camera-tested` 2026-12-29): the first 835,584 bytes of its raw data were the same in two different pictures and hold the grain's noise table
(resource `0x8001`). `analysis/guess`: the noise table is unpacked into memory where this drive mode's compressed raw data still waits to be saved. `hr_grain` now answers level 0 in
drive modes 36 and 37 (`emulator-only`). A stock ART filter with its own grain (Grainy Film) takes the stock path and could still do it; not tried.

**One Touch WB while one of them is on** takes one normal shot for its reading, not the burst (v0.5.4, `emulator-only`; before that it took the whole series, `camera-tested` 2026-12-29, known issue 14).

**The thin frame in playback.** With another aspect ratio than 4:3 the camera draws the chosen ratio as a line on these files. They are raw files and always hold the full 4:3 picture; the
ratio is only noted in the file (tag `AspectFrame`). `analysis/guess`: the same as for any stock raw file.

Limits, all known from the E-P7:
- Tripod, still subject, constant light. Moving things get jagged edges, flickering or changing light gives fine lines.
- RAW only. The camera's own playback may show the 80 MP file only after the next start.
- **Wait until the card light is off before the next shot.** A second High Res shot while the first is still being saved restarted the E-P7. Not seen or tried on the E-M10 Mark IV, but the
  same fault is in its firmware; v0.5.4 has a guard against it, and against the same fault when the camera is switched off during the burst (`hr_pb`, `hr_rl`, `emulator-only`). It does not protect the first picture: [v0.5.4_high_res_guard.md](v0.5.4_high_res_guard.md).
- Super Control Panel: a press straight through with it open restarted the E-P7 twice. On the E-M10 Mark IV a half-press closes the panel first (user), so half-press, wait
  for it to close, then press. One quick full press from the open panel did not restart it either (`camera-tested` 2026-12-27, tried once).
- Bracketing On switches High Res off.
- Flash: the user tested High Res Shot with a flash and a Charge Time of 4 s and it "seems to work fine" (`camera-tested` 2026-12-27; whether it fired for all 8 exposures is not recorded). In
  the emulator, without a flash, sid 1482 (flash allowed) is 0 in this drive mode, so that reading does not tell what the camera does.

## Is the hardware and firmware there?
`analysis/guess` from the E140 image, compared with the E-P7's:
- the sensor position table for the 8 frames (`0x601A9A7C`) is identical, and the code that reads it (`0x6011593B`) and the stabiliser code are the same apart from addresses;
- the 8-frame take mode (continue mode 4), its frame group `0x4F00`, menu page, texts and drive value 36 are all present, only never offered;
- the memory layout for large bursts is the same: every address constant between bus `0xC0000000` and `0xD0000000` that is used in one image is used in the other, equally often except three.

## How it works
| Step | Code |
|---|---|
| Drive modes 36, 37 | our copies of the MySet tables `0x604B2FFC` / `0x604B09C4`: H Silent's row with 12 or 13 in the unused self-timer column (sid 87), because the burst needs a sequential row. They have the names, pictures and signs of 30 and 35. `hr_ls` (`0x60DDE9B0`) lists them instead of 30 / 35 while one of the two settings is on |
| Everything else grey | the camera's own setting rules: `{sid, 0xC80, rules, n, 0, 0}` at `0x604675BC` (drive, 3281) and `0x604670A8` (quality, 10). First rule whose conditions hold decides what each value becomes; the stored value stays, a value that changes is grey. Ours: 775 = 1, or 875 = 1 in mode 5 / 6, with 605 = 0 -> 36 or 37; 87 = 12 / 13 with 1487 = 1 -> RAW. What is looked at again after a write: table `0x60468288` (139 x `{sid, 0, list, n}`), with 775 and 875 added and the quality after the drive mode |
| The two settings | 775 (stock) and 875 (a dropped Add Effect, `0xF5F1` idx 17; idx 15 is the Log button's). `hr_sv` in the UI model's table `0x60ABC97C` switches the other one off. The stock pop-up for 775 also stores drive mode 36; that is taken out at `0x60DE1326`, else the old drive mode would be lost |
| Grey outside S and M | conditions of a menu row: table `0x60AD0C48`, functions `0x60ACF8AC`; `hr_gr` is number 172 |
| The sequence is a High Res one | `hr_sid` answers sid 758 with 1 at `0x6092E1F1` and switches property `0xF0C1` to 1 through the camera's own property override table (`0xA2707A88`). `hr_off` takes it away (called from the live-view tick and after a change of 775 / 875) |
| 8 frames | frame limit and queue sizes in the take code; `hr_ga` / `hr_gb` take the frames from group `0x4F00` |
| Merge | `merge.s`: the first save job is made an 8-frame one, so the stock 20 MP file is written and the frames stay. Then hot pixels, brightness, merge on three CPUs to bus `0xC8000000`, the stock raw compressor, the file |
| ND | setting 876 (ND Number, `0xF5F1` idx 16; 0 = ND8), or 0 for High Res, is copied to the byte `0xA27948F3` when a burst is decided (`hr_mode`). `hr_sr`: sensor position 0, 0, 0 for every frame; `hr_is`: no wait for the sensor; `hr_fc`, `hr_e17`: the burst's end after 2, 4 or 8 frames. `ndh`: the image processor's own two-frame average (`0x60360237`), in pairs, into frame 1's buffer; then the stock raw compressor and the file. No hot-pixel pass (a star would look like a hot pixel) |
| Start delay | value 0, which every camera has that never set it, is 2 s; value 1 is none (`hr_tk`, menu lists) |
| End | the High Res attribute is taken off at the 8th frame, because this camera has no combine step that would end such a sequence; if it is still there when the pictures are taken, `hr_pb` takes it off |

Differences from the E-P7: no file on the card, the code is in the Section 1 extension; only the 12-bit ND modes, in a menu page of their own; no hook in the property lookup, which is in the area that
may not call the extension; the crop entries are searched for in the raw file's header; the save job is at `(20,sp)` instead of `(16,sp)`; `cap` offset 24768 instead of 24776.

Memory: the frames are blocks 0 to 7 of the picture memory pool (20 blocks of 32.5 MB from `0xB0000000`); the merged picture goes to `0xC8000000`, inside blocks 12 to 16, which
nothing else used on the E-P7. One more reason to let a burst finish saving before a High Res shot. Working memory: one 16 KB block from the heap at the first High Res shot (pointer `0xA27948F4`, cleared at every start; checked for range and a mark before each use). Without
one of the two settings On **and** its drive modes, every hook runs the stock instructions.

A stock write of property `0xF0C1` (for example when Bracketing changes) lands in our value while the override is on, so `hr_b` sets it to 1 again before each use.

**RAM:** `0xA27948F3` (1 byte, ND number) and `0xA27948F4` (4 bytes, block pointer), reserved in `port/config/reservations.json`. They are in the same stretch as Pro
Capture's bytes and were checked with them (`pro_capture.md`): a write test in the emulator only, which has no burst, video or Wi-Fi. The local builds
above used them on the camera without a fault seen; nobody has looked at the bytes there.

**Tables that others change too:** many stock tables are too short, so the firmware is pointed at a longer copy. What another module changes in the original goes into the copy
(`copies` in `patch.py`, `_carry_changes` in `build_em10iv.py`): the row Reset / Custom Modes of `feature_myset_menu` and the names of `feature_aspect_pano`'s picture shapes. A change that
no copy takes along refuses the build.

## Tests (`emulator-only`)
`node port/scripts/emu_harness/verify_high_res_emu.mjs`: menus, drive modes on both displays, every position of the mode dial, drive mode and quality there and back, sequence decision, 17 hook cases against the
stock instructions with High Res off, notices in the layer's memory, merged pixels against a reference written from the frame positions (first, middle and last
strip), brightness, hot pixels, file header and names; ND: menu, burst length, sensor position, requests to the image processor, file header and name.

Not covered: the burst, the sensor shift, whether the notices are visible, work shared between the three CPUs, the image processor's averaging, the copy to `0xC8000000`, the compressor, the real file.

## Not possible as far as known (`analysis/guess`)
- **JPEG of the merged picture.** The stock High Res JPEG sizes (sid 867) are in the settings, but the E-P7's notes say that body has no developer for them. The compiled-in `iseq_*.c`
  names are the same on both bodies and hold no High Res module here either. A full-size JPEG on the camera is therefore not expected to be possible. RAW + JPEG in this drive broke the
  header of the 20 MP file on the E-P7. Untested idea: shrink the merged picture to a 20 MP raw frame and give that to the normal development.
- **Live ND with live preview (LV Simulation).** Not possible as far as the image shows. Its function names are there (`iseq_nd_if_dsp_multi_exp_lv` and about 60 more), but only as numbered log texts
  (`0x60705ACC` on): no code, no `iseq_nd*.c`, no menu texts. The ND modes above take its place, without a preview.
