# Battery percentage in live view (E140 v1.1): design research

Opt-in patch `--battery-pct` exists but its sample tap is **not wired**: no number on a camera yet (section 8). Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Anything without a label is `analysis/guess`
(disassembly of the stock 0x100 image). The E-M10 II feature (`caduceus-em10ii`, `feature_osd`) was a lead only; no E120 address is used.

## Summary
- `0xa2715cc2` can't show charging: it has five steps and only falls.
- Raw voltage: call `0x6005f444(1)`, or tap the stock 10 s check at `0x6005f680`. The scale is not calibrated on this camera.
- The stock live-view battery panel has hidden "NN" / "100" text widgets. Hook B (number) plus edit C (un-hide) draws them (`emulator-only`, pixels seen). Hook B alone shows nothing.
- Implemented: B, C, D and the sample routine (section 8, `emulator-only`). Missing: the sample tap; section 9 specifies it (`0x6017430c`, no gate).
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
- Counts to volts: **not known for E140**, and not needed for the percentage (section 10). 0xBE/0xB7 below are stock's event 3/9 row, not the live-view anchors. Lead only: 9.77 mV per 10-bit count on E120 would put the default E140 8-bit thresholds 0xBE/0xB7 at 7.43/7.15 V and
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
  or 12 = "100", 20 = "%", and asked for them to be visible. The om-emu picture did not change; the reason and the fix are in section 6 (edit C).

## 4. Design
| Part | Site | Displaced | Resume | Free registers | Section / gate |
|---|---|---|---|---|---|
| A sample tap | `0x6005f680` | `82f8ca0200` (5 B: `mov d0,d2; asr 2,d2; clr d0`) | `0x6005f685` | d1, a0, a1; replay the three instructions | **wrong:** the site is resident (Sec 0), would need a resident gate; use A2 (section 9) |
| B percent supply | `0x60e96c7f` | `82fccc08e01c61` (7 B: `mov d0,d2; mov 0x611ce008,d0`) | `0x60e96c86` | d0, d1, a0, a1; keep d3; d2 = 0 when supplying | Sec 6 -> Sec 1 extension, no gate |

- A: d0 = 10-bit counts. Keep only samples whose event byte `(a2)` is 0 (periodic). Median of 5, then a slow average, then store percent and raw counts in RAM.
- B: with a valid percent write `(120,sp)` = 2, `(122,sp)` = 1..100, `(124,sp)` = 0, d2 = 0. Without one replay stock only: 100 % stock display.
- Refresh: solved in om-emu with GUI message `0x9403`, see section 7. Superseded first idea: when the shown percent changes, A posts the stock level event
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

## 7. Spec for the implementer (`--battery-pct`, default off)
| Edit | Site | Stock -> new | Notes |
|---|---|---|---|
| A2 tap | `0x6017430c` | `dd8dcffefff058` -> jump + 2 B filler | section 9 (replaces A at `0x6005f680`). Sec 1 code and state in the Sec 1 extension |
| B supply | `0x60e96c7f` | `82fccc08e01c61` -> jump + 2 B filler | section 4 |
| C un-hide | `0x60dc9e46` | `5c1000` -> `dff0a4` | rear screen only; the EVF function `0x60dcc8d0` has no unconditional hide (not run) |
| D raw count | `0x60e96df9` | `c915` -> `cbcb` | raw sub-option only: values 100..999 then print as 3 digits |

- **Raw sub-option** (first camera build): B writes the count, clamped to 999, to `(122,sp)`. `emulator-only`: 854 drew as "854", also after 12 s, menu and INFO.
- One battery uses branch `0x60e96dc1`, not `0x60e96cfe` (that one is for two). It prints "0" if the stock call returns status 2 with percent 0.
  With C active that "0" would become visible, so when no valid sample exists B should set d2 = 1 (goes to `0x60e96f41` with empty text). Not run.
- **Refresh:** `0x60e93cf4(d0 = 0x9403, d1 = 0)` -> `0x60e9279c` -> `0x60e92d25` -> `0x60e96b79` -> panel update. `emulator-only`: 64 then 65, each redrawn with no key press.
  `0x60e92d25` skips the update while `0x60d0df45()` or `0x61fc43b0` / `0x61fc43b4` is nonzero.
  Open: whether the battery task may call it. The om-emu calls were injected, not made from that task.
  `0x60e93cf4` is in Sec 6 and A is in Sec 1, so A must first test bit 5 (`0x20`) of the COPIED mask `0xa272e474`, through `section_gate.py`.
- Without the refresh call, om-emu still updates at the shutter press, after the picture review and on leaving playback. It does not on menu, INFO or half press.
  A first camera build without the call is the safer choice: press play twice to update.
- Posting `0x040A0081` three times ran `0x60e96b79` zero times (`emulator-only`): do not use it.
- Digits stay hidden for topic status 0, 4, 5, for power type 3, and in modes where `0x61fc43d0` is 0 and sid 3281 is not 1, 11, 31, 32 or 36.
  Status 4 is a low-battery state by its icon branch (`analysis/guess`), so the number may vanish exactly when the battery is nearly empty.
- "%" is not drawn in om-emu even with its flag set. Reason not found.
- Curve and scale: 9770 uV per count is the uncalibrated E-M10 II lead. Raw mode comes first; percent needs two known points.
  Without a multimeter the owner can note the count right after a full charge (about 8.4 V, less under load) and just before the camera's low-battery warning.
- om-emu never runs the battery task, so A cannot be tested there by running the camera; call A's routine with chosen d0 values instead.

## Refuted
- Live-view panel widget 14 is not the battery icon but the 624x120 warning background (`0x60d9aa09`).
- The 8-child panel (`0x60dce234`, icon record `0x610f7594`, same place as the E120 sign) is slot 2, which was empty in live view in om-emu.

## 8. Implementation (`emulator-only`)
- `port/patches/feature_battery_pct/` (+ `_raw`); flags `--battery-pct`, `--battery-pct-raw` (with `--release` or `--module`). Off by default, no release made.
- State `0xa2682cec..0xa2682cff` (`FIXED_RAM_RANGES`): zero at boot in om-emu and untouched by menu, INFO, shutter, playback. Not checked on a camera.
- `bp_sample(d0 = counts, d1 = event byte)`: periodic only, skips while byte `0xa2715d00` = 1, median of 5, average 1/4, curve, 2-point hysteresis.
  Curve: the section 10 stock anchors, one byte per 2 counts (the mV curve is gone). Percent mode takes counts 400..1023, raw mode 1..1023.
- B without a sample sets d2 = 1: in om-emu the picture is identical to stock. With a sample, "87" (778 counts) and raw "854" draw at (2,21).
- A is hooked as A2 (section 9), `bp_tap` at `0x6017430c`. The first site, `0x6005f680`, was refused: it is resident code, so a jump from it into the
  Section 1 extension needs a resident gate (`SECTION-ORDER AUDIT FAIL`) and no verified room exists.

## 9. Where to take the sample: spec for hook A2 (replaces A at `0x6005f680`)
Static findings are `analysis/guess`; lines marked `emulator-only` were run in om-emu on the stock image. Nothing here was seen on a camera.

**Decision: option 2, a passive tap at `0x6017430c` (Sec 1).** It reads the value stock has just measured. No A/D call of our own, no wait, no resident hook, no gate.

| Option | Verdict |
|---|---|
| 1. Call `0x6005f444(1)` from hook B | Works on paper, kept as fallback. Blocks the GUI task at least 7.5 ms, and forever if a request never completes |
| 2. Tap `0x6017430c`, battery task, right after the stock sample | **Chosen.** Costs resolution: only the 8-bit value (10-bit >> 2) is left |
| 3. Gate in resident code | Rejected: no verified room, and the site can run before Sec 1 is copied. `0x600613fa` belongs to the USB branch |

### Why the tap works
- The stock check brackets every sample with two power-event calls: `0x6005f665` (code 258) and `0x6005f713` (code 259) -> `0x6005f817` -> `call 0x6017430c` at `0x6005f824`.
  So the resident battery code already enters Sec 1 here; hook and target are both Sec 1 (extension), which `section_gate` allows by its same-section rule (not built).
- `0x6017430c` is shared (92 call patterns) and 259 is used by many of them, so the code alone is not enough. The return addresses on the stack identify the caller.
- Stack at the tap (`emulator-only`: `0x6005f5af` run with the A/D call replaced by 854, events 0 and 1): `(4,sp)` = `0x6005f82b`, `(8,sp)` = `0x6005f718`,
  `(18,sp)` u8 = `0xd5` = 854 >> 2, `(23,sp)` u8 = event byte. The 258 call has `(8,sp)` = `0x6005f66a`.
- `0x6005f5af` skips both the sample and the 259 call together, so a match always means a fresh sample.

### Hook A2
| Site | Displaced | New | Resume | Section / gate |
|---|---|---|---|---|
| `0x6017430c` | `dd8dcffefff058` (7 B: `call 0x60161299,[d2,d3,a2,a3],88`) | `jmp` (5 B) + `cbcb` | `0x60174313` | Sec 1 -> Sec 1 extension, no gate |

- At entry d0, d1, a0, a1 are arguments and d2, d3, a2, a3 belong to the caller: keep all eight. MDR and flags are free (the displaced `call` overwrites MDR; the function
  returns with `ret` from the stack).
```
bp_tap:  cmp 259,d0 ; bne replay
         add -20,sp ; save d0,d1,a0,a1 at (4..16,sp)
         mov (24,sp),d0 ; cmp 0x6005f82b,d0 ; bne out
         mov (28,sp),d0 ; cmp 0x6005f718,d0 ; bne out
         movbu (43,sp),d1            ; event byte
         movbu (38,sp),d0 ; asl 2,d0 ; 8 bit -> 10-bit scale
         call bp_sample
out:     restore d0,d1,a0,a1 ; add 20,sp
replay:  call 0x60161299,[d2,d3,a2,a3],88 ; jmp 0x60174313
```
- Offsets after `add -20,sp` are the table values + 20. `call` writes `(0,sp)`, so leave that word unused.
- `bp_sample` stays as it is: event 0 only, charger skip, median, average, curve. Its input now moves in steps of 4 counts (about 39 mV with the uncalibrated scale).
- Raw mode then shows multiples of 4, in 10-bit scale. Say so in the feature text; do not present it as a 10-bit reading.
- Stack: the battery task has only `0x400` B (task table `0x60038af4`). The tap adds about 60 B, but at a depth where stock goes on to use 88 + 184 B (`0x60161299` -> `0x60163de1`),
  and it has returned before that starts. No new peak.
- State is written by the battery task and read by the GUI task, single bytes and halfwords; magic is written last. As designed in section 8.
- **Do not call the GUI refresh from this tap** (it runs with the battery semaphore held). The number updates when stock redraws the battery.
- Remaining risk: the 10 s check has not been proven to run on a camera in live view. If it does not, no number shows and the picture stays stock.

### Tests for the implementer
1. Build; the section-order audit must pass without a new gate template. Check that no selected module edits `0x6017430c..0x60174316` (no hit today in `port/patches/` or release `edits.json`).
2. om-emu: write `2c5603cbcb` at `0x6005f67b` and 100 at `0xa2715cc2`, call `0x6005f5af` with a0 = {u8 2, u8 event}. Event 0: count = 852. Event 1: state unchanged.
   The isolated call ends in a kernel fault inside the stock event code, also on stock; read the state afterwards.
3. A call to `0x6017430c` with d0 = 259 from any other address must leave the state alone and keep d0, d1, a0, a1 at `0x60161299`.

Result (`emulator-only`): all three pass. Both builds (module list of `v0.5.2-test16` plus the flags) pass the packaging audits, and
`verify_battery_pct_emu.mjs` checks 4 and 5 cover tests 2 and 3 (stored count 852). In `session.mjs` the isolated `0x6005f5af` call returned normally
(frame `[0,0]`, stock and patched), not with the fault mentioned in test 2.

### Fallback: option 1, if 8 bits prove too coarse
- Context: B runs in a task with interrupts on (`emulator-only`: PSW `0xf00`, SP `0x61bfa2d8`, more than 12 KB below it never used). Stack is no problem.
- Concurrency with the battery task is safe by design: each call takes its own event bit under a lock (`0xa2715cbc`), its own heap block and its own stack buffer. Requests go through a driver
  queue of 8. Event flag 238 allows several waiting tasks (`emulator-only`: attribute byte `0x02` in its control block, tested at `0x600388fd`).
- ABI: `call 0x6005f444,[d2,d3,a2,a3],60`, d0 = 1 -> d0 = count. Clobbers d0, d1, a0, a1, MDR, flags. At B only d0 (stock result) and d3 are live, d3 survives. `(0,sp)` is free there.
- Danger: `0x6005f444` waits without time-out even when the driver rejects the request (unknown channel table or full queue). In the GUI task that is a frozen camera.
  Guards needed before the call: `0xa2715d1c` != 0, `0xa2715d1d` == 1, `0xa2715fc8` != 0, `0xa2715fa2` < 4. They do not cover an A/D unit that never answers.
- The median of 5 would need 3 redraws to move, so this option also needs another filter.

## Done / Next
- Done: research (questions 1-4, edits C and D, refresh message); section 8; hook A2 and its tests (section 9, `emulator-only`).
- Done: raw camera build (camera result 1); stock thresholds and mapping (section 10).
- Done: section 10 curve in `feature_battery_pct` (`emulator-only`). Merged the v0.5.3/v0.5.4 line; the `v0.5.4-test4` module list plus
  `--battery-pct` or `--battery-pct-raw` passes the audits and packages. Sec 1 extension free: first window 1196 B (pct) / 1187 B (raw),
  1696 B without; second window 111772 B.
- Next: camera check of number against bars (section 10, step 6). No release made.
- Dev build on the newest list: `python3 port/scripts/build_em10iv.py --module $(python3 -c "import json;print(*json.load(open('port/releases/v0.5.4-test4/edits.json'))['modules'])") --battery-pct --film-entry both --fw-version 0.5.4 --emit-edits <pct.edits.json>`.
- Test: build two edit sets with the `v0.5.2-test16` module list plus the flags (`--film-entry art-mode --emit-edits ...`), then
  `OM_EMU_DIR=/home/user/om-emu node port/scripts/emu_harness/verify_battery_pct_emu.mjs <pct.edits.json> <raw.edits.json>`.
- om-emu: checkout at `/home/user/om-emu`, `OM_BIN=<stock .BIN> node emu/bin/session.mjs --model E140 TOKENS`. Wait 2.5 s before writing pokes (Sec 6 data loads late),
  then `play`, `wait:1500`, `play`, `wait:1500`, `shot:FILE`.

## Camera result 1 (2026-12-28, v0.0.0-autotest2, `--battery-pct-raw`)
`camera-tested` (Jesper): the raw number draws under the battery icon, in live view and in Playback's full-information view (not the other
playback views). Read 772 (no charging files), 768 at boot, 764 after 60 s, 780 about a minute after 9 minutes of charging. These match the
USB log's 10-bit column (772-775; 773/767; 775-782). Highest while charging: 807. So tap A2, B, C and D work on camera.
Not yet tested: percentage mode. Scale still open: no full-battery or low-battery reading. With 9.77 mV per count, 772 gives 7.54 V, which looks low for a
"fairly full" battery (`analysis/guess`), so do not release percentage mode before calibrating.
- Calibration point (`camera-tested`, Jesper 2026-12-28): the stock icon had dropped one of its three bars at raw 748. Full-charge and
  low-battery-warning readings still to come.
- Calibration run (`camera-tested`, 2026-12-28, log `USBCHG_autotest2_30min.txt`): drain in live view without cable, 10-bit 767 at 3 min, 760
  at 12, 753 at 18, 747 at 27. Stock level 100 -> 60 at about 29.5 min, at 742-747. After charging: 744 -> 764 (screen) in 30 min. Still no
  low-battery or completely-full reading.
- Further readings (`camera-tested`, `v0.5.3_test2.md` on `claude/project-thread-9xws9k`): 714 before a charge; about 800 from minute 51 of a
  120-minute charge; then 795 falling to 768 over 21 minutes in live view without charging. So about 795 is a usable near-full point.
- Stock thresholds: found, see section 10 (748 / 716 / 644 / 560 counts).

## 10. Stock thresholds and the raw -> percent mapping
Static reading of the stock image unless labelled (`analysis/guess`). "Count" = 10-bit channel 1 value; stock compares count >> 2 (the 8-bit value).

### Where stock keeps the thresholds
- Lowest pair (levels 5 and 1): pointer array at RAM `0x61b213ac`, 15 modes x 11 events. Its initial values are in the image at `0x6002e3ec` (660 B); the RAM after boot
  in om-emu is identical (`emulator-only`). Each pointer leads to 8 bytes in `0x600bb444..0x600bb7ab`: {5-level, 1-level} for temperature index 0..3.
- Upper pair (levels 60 and 30): not in that array. `0x6005f890` takes them from four ROM tables, 20 B per mode, {60-level x4, 30-level x4}:
  `0x600bb7ac` (modes 0-3, event 3; modes 8-11, event 3; row 0 for event 9), `0x600bb7fc` (modes 0-3, event 5), `0x600bb84c` (modes 4-7, event 3), `0x600bb89c` (modes 4-7, event 5).
- Temperature index (`0x6005fbf5`, from `0xa2715ccc`; lower = warmer): > 143 -> 0, 117..143 -> 1, **77..116 -> 2**, <= 76 -> 3.
  The logged battery sensor values 78..96 (`camera-tested`, 2026-12-28) fall in index 2, so that is the normal-use row.
- Mode (`0x6005f7a9`): 0 in the basic still state, 1-3 for higher lens classes, 4-7 when property 56849 is 1, 8 and up for other states. Not read on a camera.
- **The 10 s check (event 0) can only give 100, 5 or 1.** 60 and 30 come only from events 3, 5 and 9. Event 5 is sent from five places in the still-capture code around
  `0x602b65ec`, and from `0x602a8c2f`. The sender of event 3 was not found.

Thresholds at temperature index 2, 8-bit (x4 = count). The level applies when the sample is **below** the value:
| Event, mode | 60 | 30 | 5 | 1 |
|---|---|---|---|---|
| 5 (capture), mode 0 | 187 (748) | 179 (716) | 161 (644) | 140 (560) |
| 5 (capture), modes 1, 2, 3 | 186 (744) | 179 (716) | 162, 163, 163 (648, 652, 652) | 147, 150, 152 (588, 600, 608) |
| 0 (10 s check), mode 0 | - | - | 160 (640) | 139 (556) |
| 3, mode 0 | 190 (760) | 182 (728) | 165 (660) | 148 (592) |

Index 3 (warm) moves the event 5, mode 0 row to 188 / 180 / 163 / 140; index 0 (cold) to 184 / 177 / 157 / 141.

### Does it fit the camera?
Yes for the first step, with a limit. In `usbchg_autotest2_30min.txt` (`camera-tested`) the level stayed 100 while the log read 745-750 for two minutes and became 60 at 1770 s with the
sample at 742 (8-bit 185). Event 5 gives 60 below 748, and the wait is explained by event 0 being unable to give 60: the step needs another event. Which event fired is not in the log, and
the event 3 row (760) would also give 60 at 742, so the log **does not single out** 748. If stock's own sample was the same as the logged one, the threshold was at least 186, which excludes the cold rows.
Levels 30, 5 and 1 have never been seen on this camera.

### Mapping (live view, on battery, normal temperature)
Anchors: event 5, mode 0, index 2. Each anchor is the count where stock changes to that level. Straight lines between them.
| Count | Percent | Source |
|---|---|---|
| 792 and up | 100 | Camera: about 795 just after a charge, in live view. 792 is the largest value the tap can store at or below 795 (it stores multiples of 4) |
| 748 | 60 | stock threshold 187, agrees with the camera |
| 716 | 30 | stock threshold 179, static only |
| 644 | 5 | stock threshold 161, static only |
| 560 and below | 1 | stock threshold 140, static only |

Resulting values: 784 -> 93, 776 -> 85, 768 -> 78, 760 -> 71, 752 -> 64, 744 -> 56, 732 -> 45, 724 -> 38, 714 -> 29, 700 -> 24, 680 -> 18, 660 -> 11, 600 -> 3.

### Proven and not proven
- Proven: the table bytes and the code that picks them (disassembly); the RAM array contents (`emulator-only`); 742 -> level 60, 795 near full, 768 after 21 min (`camera-tested`, one battery).
- Not proven: that stock's "60" and "30" mean 60 % and 30 % of the charge. They are icon steps. No drain below 714 was logged, so the lower half is stock's opinion, not a measurement.
  The result agrees with the camera's own icon; it is not a fuel gauge.
- The stock upper thresholds are for a sample taken at capture, when the load may be higher than in idle live view. At the 1770 s step the sample was about 4 counts below its neighbours, so
  our number can be about 4 points off against the icon.
- 800 or more in live view within minutes of a charge reads 100 for a while. Cold battery: the number reads too low, because stock lowers its thresholds and this mapping does not.
- A lens of class 1-3 makes stock report level 1 up to 608 counts, where this mapping says 3 %.

### Change for the implementer (`feature_battery_pct`, percent mode only)
1. `patch.py`: drop `UV_PER_COUNT` and `CURVE_MV`. Use `CURVE = ((560, 1), (644, 5), (716, 30), (748, 60), (792, 100))` in counts, linear, rounded half up.
2. Table: one byte per **2** counts, `BP_LO` = 560, `BP_N` = 116, entry i = percent at 560 + 2i. That is 59 B smaller than today's 175 B table; one byte per count would need 232 B, and
   Section 1 extension room is short (48 B left in `v0.5.3-test3` with every option on).
3. `bp.s`, curve part: after `cmp 0,d1` / `blt s_pct` add `asr 1,d1`, before `mov 100,d0` / `cmp BP_N,d1`. Below 560 stays 1, from 792 stays 100.
4. Keep as is: median of 5, average 1/4, 2-point hysteresis, event 0 only, charger skip, `BP_MIN` 400, raw mode. Replaying the log's drain through this filter and curve (Python, not the real
   code) gave 90 -> 56 over 28 min, steps of 2-3 points, and four small rises of 2-3 points. Acceptable; no stronger smoothing needed.
5. `verify_battery_pct_emu.mjs`: 778 -> 87 (was 52). Add 748 -> 60, 716 -> 30, 644 -> 5, 560 -> 1, 792 -> 100, and check that the table never falls.
6. Camera check: note number and bars together. Three bars with a number well under 60, or two bars well above it, means the anchor is wrong. The first low-battery warning should come near 5.
