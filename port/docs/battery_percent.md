# Battery percentage in live view (E140 v1.1): design research

No patch exists. Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Anything without a label is `analysis/guess`
(disassembly of the stock 0x100 image). The E-M10 II feature (`caduceus-em10ii`, `feature_osd`) was a lead only; no E120 address is used.

## Summary
- `0xa2715cc2` can't show charging: it has five steps and only falls.
- Raw voltage: call `0x6005f444(1)`, or tap the stock 10 s check at `0x6005f680`. The scale is not calibrated on this camera.
- The stock live-view battery panel already has hidden "NN%" / "100%" text widgets. One hook that supplies a number makes stock code fill them (`emulator-only`). Pixels were not seen.
- With stock USB behaviour the number can only be compared before and after charging: any cable replaces live view with the USB menu, and switching on
  stops charging (`camera-tested`, `usb_charging_phase2.md`).

## 1. `0xa2715cc2`: stepped, falling-only level
- Values: 100, 60, 30, 5, 1 (`0x6005faa8`: 8-bit reading against 4 thresholds), and 0 = not read yet (`0x6005f71d`).
- Writer `0x6005fb48` stores a new level only when it is lower than the old one or the old one is 0. Event `0x040A0081` is posted with it.
- Other writers: `0x6005f71d` (0 at task init), `0x6005f727` (restore from property 4978), `0x6005f745` (used with 0 when charging is stopped, `0x60060a0c(0)`).
- So 100 in every log row (`camera-tested` reading) only means "above the first threshold when first read, not seen below it since".

## 2. Raw pack voltage
- `0x6005f444(d0 = channel)` -> d0: 5 A/D samples 1500 us apart, first dropped, mean of 4. Frame `[d2,d3,a2,a3],60`. Channel table `0x600bb43c`.
  Channel 1 = pack voltage (stock debug command "vbat", `0x613c38d5`, prints it as VBAT16, and >>2 as VBAT8), 4 = battery temperature, 6 = its reference.
  It allocates memory and waits on an event flag without time-out: task context only, never from an interrupt or with interrupts locked.
- No global holds the raw value. `0xa2715cc1` is an 8-bit start-up copy (`0x6005f769`).
- Periodic check: task `0x60061217`, delay argument 10 x 1000 in states 1-4, 2 x 1000 in state 5 (taken as ms: 10 s / 2 s). Needs state `0xa2715d1c` != 0 and
  enable `0xa2715d1d` == 1. Chain: `0x60061324` -> `0x6005f5af`, sample at `0x6005f67b`. Extra checks at record and AF events use the same path with another event byte.
- The sample is skipped when the source `0xa2715d20` is 256 (AC). The periodic path always sets 512 (battery) (`0x600614c8`), and only a debug command was seen
  setting anything else, so a USB cable should not stop sampling. Not checked on a camera.
- Counts to volts: **not known for E140.** Lead only: 9.77 mV per 10-bit count on E120 would put the default E140 8-bit thresholds 0xBE/0xB7 at 7.43/7.15 V and
  8344 mV at 854 counts, which is plausible. Needs a multimeter reading at two charge levels.
- om-emu does not run the battery task (state 0, no hit on `0x6005f444` in 12 s, `emulator-only`): the voltage side can only be tested on a camera.
- Charge state `0xa2715d02` read 3 in stock-charging rows and 2 otherwise (`camera-tested` readings). It means the charger is enabled, not that current flows.

## 3. The stock icon and its hidden digits
- Info windows: slots at RAM `0x61fc43fc + 8*slot` {window, u16 id}, dispatcher at `0x60e943c7`. In om-emu live view only slot 0 is filled (`emulator-only`): panel
  `GCWnd_Battery_Card`, update handler `0x60dca7f6`, child getter `0x60dc911a(a0 panel, d0 id)`, 27 children at `panel+792+4*id`, widget table RAM `0x61fc09ec` (id 0).
- Icons: id 1 (2,5 39x15) and id 10 (2,3 39x14). Digits: id 11 "NN" (2,20 26x22) + id 19 "%" (28,20 13x22); id 12 "100" (2,20 39x22) + id 20 "%" (41,20).
  The nearest live-view items start at x 77 (top row) and y 56 (left column), so there is no overlap.
- Digit updater `0x60dc94e6` works on a copy of GUI topic 0 at `panel+904` (38 B): byte 0 status, +12 "100", +18 "NN", +22/+28 minutes (UTF-16; shown when nonzero).
- `0x60e96b79` (`guiUtility::Update_Percent_Minute_Battery_Value`) fills topic 0. It gets a record {u8 status, +2 u16 percent, +4 u16 minutes} at `(120,sp)`
  from the virtual call at `0x60e96c7d`; d0 = 0 and status 2 are needed. Power type 3 (AC) blanks the digits.
  Still mode shows percent. In movie mode sid 1103 chooses: 0 percent, 1 minutes (then nothing would show).
- Result code at `0x60e96f4f` 0..5 -> status 6, 2, 3, 7, 4, 5; status 4 also blanks the digits.
- Icon show/hide: `0x60dc9edf` / `0x60dca157`. When status is 2 a 10 s GUI timer (702) starts. The exact hide rule was not traced, nor whether the digits stay when the icon goes.
- The EVF panel (`0x60dce019`, digits `0x60dcc8d0`) reads the same topic, so the EVF should follow. Not run.
- **`emulator-only` proof:** with 64 and 100 poked in at `0x60e96c7f` and `0x60e96b79` called, after a menu round trip the stock handler set widget 11 = "64", 19 = "%",
  or 12 = "100", 20 = "%", and asked for them to be visible. **The om-emu picture did not change** (frames identical), so drawing, colour and position are not proven.

## 4. Design
| Part | Site | Displaced | Resume | Free registers | Section / gate |
|---|---|---|---|---|---|
| A sample tap | `0x6005f680` | `82f8ca0200` (5 B: `mov d0,d2; asr 2,d2; clr d0`) | `0x6005f685` | d1, a0, a1; replay the three instructions | Sec 1 -> Sec 1 extension, no gate |
| B percent supply | `0x60e96c7f` | `82fccc08e01c61` (7 B: `mov d0,d2; mov 0x611ce008,d0`) | `0x60e96c86` | d0, d1, a0, a1; keep d3; d2 = 0 when supplying | Sec 6 -> Sec 1 extension, no gate |

- A: d0 = 10-bit counts. Keep only samples whose event byte `(a2)` is 0 (periodic). Median of 5, then a slow average, then store percent and raw counts in RAM.
- B: with a valid percent write `(120,sp)` = 2, `(122,sp)` = 1..100, `(124,sp)` = 0, d2 = 0. Without one replay stock only: 100 % stock display.
- Refresh is **open**: `0x60e96b79` runs on screen entry and battery events, not on a proven timer. First idea: when the shown percent changes, A posts the stock level event
  the way `0x6005fb5b` does (`0x600459c2(d0 0x040A0081, d1 level, a0 0)`). Whether the GUI reacts to an unchanged level is not traced.
- Size estimate: 450-600 B code and curve, about 24 B RAM (not in the image; must be write-probed first).
- Space: `reloc1` = `0x60211000..0x60220800` (63,488 B). `v0.5.2-test16` uses 16,669 B, highest byte `0x60215148`. Needs `feature_sec1_ext`.
- Conflicts: none of the 848 edits in `v0.5.2-test16` touch `0x6005f440..0x6005fbb0`, `0x60e96b70..0x60e97023`, `0x60dc9100..0x60dca920` or the widget records.
  The USB logger/charging branch was not compared.

## 5. Can it show that the battery is charging?
- Voltage under charge is pushed up by the charge current, so a percentage read while charging is too high at once. A jump is not proof; a steady rise at the same load is.
- With stock USB behaviour: read it, switch off, charge 15-20 min, unplug, wait a minute in live view, read again.
- Cheaper fallback that answers the question better: add the raw count `0x6005f444(1)` as a column in the USB logger. No UI, no curve, no calibration needed.
  Compare rows with charge state 3 over time, and rows before and after.

## 6. Implementer notes (second research pass; `analysis/guess` unless labelled)
- Both sites re-read byte for byte: A `82f8ca0200`, B `82fccc08e01c61`. Neither site has a branch target inside the displaced bytes in the disassembled range.
  A: the next instruction is a `call`, so d1/a0/a1/MDR/flags are dead. B: `cmp 0,d2` follows after a call, so flags are dead; a2 is reloaded before use.
- B supply path: d2 = 0 and `(120,sp)` = 2 -> battery branch `0x60e96cca`; `(122,sp)` 1..99 -> "NN", 100 -> "100", 0 or > 100 -> nothing.
- `0x60e96b79` has about 24 call sites, all in GUI code. A must not call it: A runs in the battery task.
- `0x6005fb48` posts `0x040A0081` only when the level falls or was 0, so stock posts almost nothing while the voltage rises.
- Digit branch for one battery is `0x60dc98b8`. The panel handler works only when the 38 B topic copy changed (compare at `0x60dca81d`).
- State RAM: the Sec 1 extension is loaded RAM, so the state block can sit in the module's own window there (same idea as the cc_trim/cc_rec RAM in the Sec 6 extension).
  Writing there from the battery task is not proven on a camera.

### Third pass: drawing solved (`emulator-only`)
- om-emu does draw this panel. With the visible flag of widgets 1 and 11 set through `0x60e775d5`, the frame shows the green battery and "64" under it, white, no overlap.
  The "%" flag was set too, but no sign was drawn in that test (its text was not filled).
- Visible flag = bit 0 of the u32 at widget `+16` (setter `0x60cf9918`), not the u16 at `+4`.
- Why the digits were missing: `0x60dc94e6` sets widget 11 visible and clears it again before it returns (flag trace). The condition is in its tail, see below.
- om-emu's level is 0, which gives status 6; status 6 hides the icon too (`0x60dca157`), so the stock om-emu frame has no battery at all.
- Refresh: a menu round trip did NOT run `0x60e96b79` in om-emu. It ran on leaving playback. This replaces "runs on screen entry" in section 4.
  Posting `0x040A0081` with `0x600459c2` started panel redraws but no `0x60e96b79` hit was seen (trace capped at 100 hits, so not conclusive).

### Fourth pass: the design needs a third edit, hook B alone shows nothing
- `0x60dc94e6` ends with a block at `0x60dc9e46` that hides all 16 digit widgets. The "show" path jumps there too (`0x60dc9da3: jmp 0x60dc9e46`), so stock never shows
  digits on this body.
- **Edit C:** `0x60dc9e46`, 3 B, `5c1000` -> `dff0a4` (`ret [d2,d3,a2,a3],164`, the function's own epilogue). Sec 6, no gate. The hide path has already hidden everything
  before it falls into this address.
- `emulator-only`: B pokes (64, 100) + C, then leaving playback: "64" and "100" drawn under the icon position, still there after 12 s, a menu round trip and INFO. Changed pixels
  only in (2,21)-(41,42). C without B: all four frames identical to stock. "%" was never drawn although its flag was set.

## Refuted
- Live-view panel widget 14 is not the battery icon but the 624x120 warning background (`0x60d9aa09`).
- The 8-child panel (`0x60dce234`, icon record `0x610f7594`, same place as the E120 sign) is slot 2, which was empty in live view in om-emu.

## Done / Next
- Done: questions 1-4 by disassembly; text path in om-emu.
- Next: (1) raw count column in the USB logger and two multimeter points; (2) find why om-emu shows no digits (visible flag, palette or layer of slot 0);
  (3) trace the refresh event; (4) find and write-probe 24 B RAM; (5) then patch A + B, off by default.
- om-emu: checkout at `/home/user/om-emu`, `OM_BIN=<stock .BIN> node emu/bin/fetch-fw.mjs --model E140`, then `emu/bin/session.mjs --model E140 TOKENS`.
