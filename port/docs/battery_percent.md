# Battery percentage in live view (E140 v1.1): design research

Status: research in progress, no patch. Labels: `camera-tested` / `emulator-only` / `analysis/guess`.
Everything here is `analysis/guess` (static disassembly of the stock 0x100 image) unless marked otherwise.
Leads only (Rules 6-7): `caduceus-em10ii` `feature_osd` (E120). No E120 address is used here.

## 1. `0xa2715cc2` is a stepped, falling-only level, not a percentage
- Values written: 100, 60, 30, 5, 1 (`0x6005faa8`: 8-bit battery reading against 4 thresholds), 0 = "not read yet" (`0x6005f71d`).
- Writer `0x6005fb48`: stores the new level only when it is LOWER than the old one, or the old one is 0. It never rises
  until reset by `0x6005f71d` (task init). It is saved in / restored from property key 4978 (`0x6005f745`, `0x6005f727`).
- So the "100" in every row of the charge log (`camera-tested` log, usb_charging_phase2.md) only says "above the first
  threshold at start, and not seen below since". **It cannot show charging.**

## 2. Raw reading
- `0x6005f444(d0 = channel)`: 5 A/D samples 1500 us apart, first dropped, mean of 4 returned (10-bit; callers `asr 2` to 8 bit).
  Channel 1 = battery voltage, 4 = battery temperature, 6 = its reference.
- Periodic check: task `0x60061217`, every 10 s (states 1-4) or 2 s (state 5), -> `0x6005f5af`, reads channel 1 at `0x6005f67b`.
  The result stays on the stack; there is no global raw voltage as on E120.

## Done / Next
- Done: 1; first half of 2. Next: other callers, power-source gate `0xa2715d20`, count scale, icon, space.

Notes (turn 9): debug shell command "vbat" (`0x613c38c1`) prints `0x6005f444(1)` as "VBAT16" and >>2 as "VBAT8": confirms channel 1.
Level is cleared to 0 when charging stops (`0x60060a0c(0)` -> `0x6005f745(0)`), so only then can it rise.
Power source `0xa2715d20` is always set to 512 (battery) by the periodic path (`0x600614c8`); USB does not switch it to 256 (AC).
Possible sample hook: `0x6005f680` `82 f8ca02 00` (5 B; resume `0x6005f685`), runs in the battery task, no new task needed.
GUI strings to follow: `Rec_Info_Viewer::Battery` `0x61170fc4`, `GCPanel_Battery_Info` `0x60fc260c..0x60fc2740`,
`guiUtility::Update_Percent_Minute_Battery_Value` `0x611cdfbd`, `EVT_GUI_TIM_10S_BATTERY`.

## 3. Icon (turn 13 notes; CORRECTED at turn 16: widget 14 is NOT the battery icon but the 624x120 warning background at 8,304)
- Live-view panel = 194-widget panel (getter `0x60d97ecd(a0 panel, d0 id)`, table RAM `0x61fb9750` = flash `0x60260a10`, already known from photo_borders_lv.md).
- `GCPnl_Rec::UpdateWarningBaseBattery` body `0x60d9aa09` (own string `0x6107a0e2`), a0 = panel, record `panel+1584`: battery = **widget 14**;
  `0x60e77f3c` returns the state (0 = hide), `gui_set_visible(14, 0/1)`, `gui_select_icon(14, state-2)`, `0x60e776ea` sets position. Widget 150 is hidden in one case (`panel+1790`==55).
  Callers `0x60d984f0`, `0x60d98b0a`, `0x60d9ae8a`. Epilogue `0x60d9aabd` `ret [d2,d3,a2,a3],240`.
- Real battery icon (turn 18): widget record `0x610f7594`, rect (8,11) 35x16, images `0x3a 0x3b 0x3c`, table slot flash `0x60267ef4`
  (RAM `0x61fc0c34` if the same copy offset as the live-view table applies). Same place and size as the E120 sign (lead), separate overlay panel.
- Overlay panel (turn 20): 8 children, getter `0x60dce21f(a0 panel, d0 id<9)`, children at `panel+792+4*id`, creator `0x60dce234` (widget table RAM `0x61fc0c28`);
  battery = id 3, pointer cached at `panel+940`; id 4 (46,5 26x22) cached at `panel+944`. Creator walks ids 1..8 (`cmp 9` at `0x60dce31f`).
  Text setter `0x60d480fe(a0 widget, a1 UTF-16)`, printf-like formatter `0x60d18a33` (lead: existing callers `0x60d602c1..`).
- Battery status for the GUI = GUI topic 0, 38 bytes (getter `0x60cfa5ef(d0 topic, a0 dst, d1 size)`), byte 0 = status (0 hidden, 2, 3, 7 = levels, 4/5 = blinking empty);
  built by `Rec_Info_Viewer::Battery` (`0x60e2164x..0x60e21848`, publishes with `0x60cfa607(0, ..38)`). EVF-panel consumer: `GCWnd_EVF_OM::UpdateBattery` `0x60dcb265`.
- om-emu (E140 stock, `emulator-only`): the battery task does not run (state `0xa2715d1c` = 0, level 0, no hit on `0x6005f444` in 12 s of live view). The voltage side can only be tested on a camera; the drawing can be tested in om-emu.
- Info windows live in slots at RAM `0x61fc43fc + 8*slot` {window, u16 id}; dispatcher `0x60e943c7`: slot 0 -> `0x60dca7f6` (`GCWnd_Battery_Card`), slot 1 -> `0x60dce019` (`GCWnd_EVF_OM`), slot 2 -> `0x60dce374..` (panel above).
  In om-emu in live view (`emulator-only`) only slot 0 is filled (window `0x6243e288`, id 5): the live TFT battery icon belongs to `GCWnd_Battery_Card`, whose
  widget table (flash `0x60267cb0..`) has the icon (2,5 39x15, images `0x13de..`) AND stock number widgets (2,20 26x22 ...). Better target than drawing our own.
- **Key find (turn 29):** the live-view battery panel ships complete with stock percentage digits. `GCWnd_Battery_Card` (panel getter `0x60dc911a`, 27 widgets, all created in om-emu, `emulator-only`):
  1 icon, 11..18 two/three-digit numbers, 22..25 suffix. Updater `0x60dc94e6` (a0 panel, topic-0 copy at `panel+904`), text set by `0x60d43280(a0 widget, a1 UTF-16)`.
  Topic 0 strings: +12 "100", +18 "NN", +22 minutes 3-digit, +28 minutes 2-digit; nonzero = shown. They are filled by `guiUtility::Update_Percent_Minute_Battery_Value` body `0x60e96b79`
  from the record at `(120,sp)` {u8 status, +2 u16 percent, +4 u16 minutes}, returned by virtual call `0x60e96c7d`, d0 = 0 ok, status must be 2.
  So the design is: supply that record, let stock code draw it.
