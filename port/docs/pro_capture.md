# Pro Capture (`--pro-capture`) and Custom Menu A2 (`--menu-a2`)

Opt-in, off by default; `--menu-a2` needs `--small-target` (its icons are drawn there). Builds and version numbers named here are local test builds
of the contributor's fork, on v0.5.2-rc2. Everything is `emulator-only` or `analysis/guess` unless marked. Test: `verify_pro_capture_emu.mjs`.
Idea, names and table layout from the E-P7's `patches/pro_capture`, `patches/menu_a2` and `patches/drive_menu`; every address was found again in
the E140 image.

On the camera (`camera-tested`, 0.8.0B, 2026-12-27): Pro CapH took 10 pictures at about 11.5 a second, Pro CapL 9 at 5.0. Preset MF as AF mode moves the
lens to the saved distance, and its distance can be typed or taken from the INFO screen. The other rows, the arrows, AF Limiter and Preset MF on
a button were not reported one by one.

## feature_pro_capture
- **Which code takes the pictures.** The drive rows 38 / 39 set sid 1158 = 1, and the stock code then runs its own sequence (`JudgeSeqAtt` flag `0x20000`).
  om-emu names it `MODE_ZERO_TIME_LAG` and stops at the full press, because it does not model it. High took 12 pictures twice in a first test build (`camera-tested`).
- **Drive modes.** Column 9 of a drive row is sid 1158 (property `0x53F1`). The MySet drive tables (rows `0x604B2FFC`, values `0x604B09C4`)
  hold rows 38 / 39 = Silent Sequential H / L with sid 1158 = 1, in the wanted order. The camera's own descriptors `0x604CEED4` / `0x604CEEE8`
  now point there (without the last row, 36). Show tables `0x6113A05C` / `0x60251FD8`: third sid (1195 / 1199, stored 0) removed.
- **Icons.** The shooting screens' drive icon lists end at value 35, so 38 / 39 fell back to "single". Six lists copied to the Sec 1 extension
  with bitmaps 6374 / 6375 added.
- **Silent rules.** Five rule conditions "sid 1158 = 0 and silent" became "silent", so the limits of the silent modes hold in 38 / 39 too.
- **Full press in High:** the HsCont states have no entry for take command 20 (the full press), as on the E-P7, where nothing was saved without a fix.
  Hook in the command search `0x60298A4D` -> handler `0x602B2411`, only while sid 1158 = 1 and the sequence keeps frames. Stock speeds: L 5.0, H 11.0 fps.
- **Arrows.** The live-view sign builder runs about 5 times a second and on every change. It switches the arrows on when the shutter button is at
  least half pressed (`0xA272BD31` = 1), sid 1158 = 1, the sequence keeps frames (`0x6223DED0` not 0) and the take task is in a state from 14 to 28
  (`0x62234E80`). They stay on until the button is let go. One byte of state, `0xA27948FC`. That those states are the ones Pro Capture goes through on the
  camera is `analysis/guess`.
- **RAM.** `0xA27948FC` (1 B, arrows) and `0xA27948F8` (u16, width of the live view widget), reserved in `port/config/reservations.json`. A search of the
  stock image finds no direct address in `0xA2794800..0xA27948FF`; its nearest static objects start at `0xA2794940` (`analysis/guess`). The write test in
  `v0.5.3_groundwork.md` sees no stock write there (`emulator-only`). Bursts, video recording and Wi-Fi are not covered by it.
- **Redraw.** Without a border the redraw tag of live view carries the arrows and the Lens Corr. sign, so every change of either one redraws; with a border,
  the arrows have a bit of their own in the tag (`emulator-only`).

## feature_menu_a2
- The firmware has a node for page 5072 "A2. AF/MF" in both menu trees, but nothing opens it. The E-P7 gave it the entries of page 5076 "H. EVF"; this
  body uses that page. Page 3333, a second name of the EVF page (2CNL kind 88, column mode 105), is on no tab here: A2 takes its entries.
- Kind 88 has no 2CNL record, so the record of kind 36 (the second of the six stock drive pages, not reachable) becomes one.
- Tables with a fixed length are copied to the Sec 1 ext with one entry more, and the code that reads them gets the new address and count:
  page -> column mode `0x61163756`, page -> icons `0x61163782`, `0x61146170`. The tab's list, too. The cases of the function that opens a page
  (`0x60DD5EFC`, table `0x61134100`, hashed by `& 15`) had free places.
- **More rows** the firmware has but lists on no page, with their own texts and pickers: AF Scanner (setting 1101), C-AF Lock (598), MF Clutch (1039),
  Preset MF distance (1303), AF Area Pointer (570) and Release Priority (79 for S-AF, 80 for C-AF). The first five are records of page A; Release Priority
  is a new row, 5085, that opens the third stock drive page (kind 37), filled with the two settings. All of these settings except 169 are read in the
  E140 AF code around `0x606D3000..0x606D7000`; 169 is read at `0x602B3D11` and in the UI (`analysis/guess`: found by their numbers, effect not seen). On an
  E-P7, Release Priority worked on the camera; the others were only seen in the menu. C-AF Lock's list has no scale picture, only the marker.
- **AF Limiter** (setting 1149; distances 1151 .. 1156) is on page A1, as on the E-P7. The page holds seven rows, so **Lens Info Settings** moved to page I,
  whose lists and records already had it. A further check, `0x60302579` -> `0x60690C7F`, allows the values only with a lens that reports its focus
  range. om-emu's lenses do not, so there both values stay locked; that a real AF lens passes is `analysis/guess` (On an E-P7 it did).
  The columns 183 / 184 of the distance editor name their row list as a transition table; on the E-P7 that crashed the camera. Here the list lies on a
  4-byte boundary, but the word is set to 0 as well.
- **Bulb/Time Focusing** (169), also a record of page A, went to page D2 (5068), next to Bulb/Time Timer, Live Bulb, Live Time and Composite Settings:
  a page holds seven rows and A2 is full.
- **Preset MF.** The row opens the stock distance screen (8, 344); the distance is property `0x5642`, in 0.1 m, 999.9 at first. It needs a way to be used:
  - AF mode 9 is in the firmware (name, text, AF code that drives the lens, `0x60691493`), but the lists of what the AF mode settings (25, 290, 291, 537, 540)
    and the remembered mode (1641) take end at 5. They got a sixth entry. An entry holds the parts of a mode, {S-AF 0 / MF 1 / C-AF 2, +MF, +TR, preset};
    that mode 9 is MF with the preset part set was worked out from the lists; it works on the camera (0.8.0B, `camera-tested`).
  - The AF mode list then offers "Preset MF", with INFO to set the distance on what is in focus. This body has no pictures
    for it (bitmaps 6372, 6670 are empty); from 0.8.0C ours, "Pre" above "MF" (`icons.py`), 0.8.0B showed those of MF. The help line of the INFO screen
    (string 3147) uses the symbol `@A0B3@`, which this body draws as other text; from 0.8.0C it is our own string.
  - The Super Control Panel's AF mode tile showed S-AF for it (`camera-tested` 2026-12-29, v0.5.3-test2). Its widget (`0x6108B268`, list `0x61087E98`) has five pictures and table
    `0x611527B0` asks for a sixth. The list is now a copy with a sixth one, "Pre MF" (`icons.preset_mf_panel`, `emulator-only`).
  - Button function 1303 (`0x60821990`, "startFixedFocussetting") switches to mode 9 and back to the mode before. `feature_btn_fn` offers it on its five buttons.
    It asks for the take sequence in standby, movies and recording off; om-emu never reaches that standby, so the test writes `0x61FA74FC` = 1.
  - The lens goes to the saved distance by itself (0.8.0B, `camera-tested`); om-emu does not model it.
- Release Priority's row took its grey-out conditions from row 578 (AF Focus Adj., on no page) instead of 1303, which is used now.
- **Drive Mode Customization** is a new row, 5081. An id must not be in the grey-out conditions (`0x60AD2460` ..), or the row is grey and the page does not open.
- It opens screen (14, 35) with the 14 rows of all six stock pages. The two value drawers (`0x60E7D9FF`, `0x60E8067E`, one a menu tree) chose the numbers by
  the page; now by the row, and other rows draw their plain value.
- **Max fps lists.** Pro CapL 1 to 10; Pro CapH 5 to 11 and 15; Sequential H 4 to 8 and 8.7; L Silent 1 to 10, 6.3 and 15. Stored values without a label
  (8.7, 6.3) got one. The lists the settings allow were changed to match.
- **Icons.** The firmware has "A1" / "A2" only for the open page. The other two pairs are drawn by `icons.py` and served by `feature_small_target`'s picture table.

## Places that look like the Preset MF text number but are not
Only `0x60df692a` is the instruction `mov 3147,d0`. The same bytes at `0x60dd1d74` lie inside the `call` at `0x60dd1d73`, and `0x60e35f4c` is the second byte of a branch.
Early test builds changed them too, and Right on the AF target screen with the AF area on All then ran into unloaded code (`camera-tested`; gone in 0.9.0, also
`camera-tested`). Test: job `af_target` of `verify_pro_capture_emu.mjs`; `check_code_sites.py` finds both places.
