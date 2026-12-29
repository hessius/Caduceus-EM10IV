# USB charging, round 3: fixes after the first camera runs (`agy/usb-charge-round3`)
Input: "For the next build" in `usb_charging_camera_test2.md`. No image built. Tests are `emulator-only`, disassembly is `analysis/guess` unless marked.
This replaces the matching statements in `usb_charging_phase2.md` (USB menu = `0x6000`, log cap 64 KiB).

## Fixes
1. **Log size.** `FILE_CAP` 512 KiB. The row that crosses it is followed by one line, `# FULL: 512 KiB reached, ...`. Later starts add nothing.
2. **Charging on the USB menu.** State table of the USB screen at `0x60f3fee8`, 12 B rows {state, events, count}, events 16 B {event, service, next state, function}:
   - `0x6000` is the entry step (9 events: `startPc`, `startPrint`, `checkUsbSelectSetting`, ...). Its event `09000014` starts service `0x8d` and goes to **`0x6002`**.
   - `0x6002` is the open menu (48 key events, left through `checkEndUsbSelect` `0x60cd6659`). `camera-tested`: the log shows `6002`, screen 7, while the menu is up.
   - `0x6003` waits for the PC connection, `0x6004`/`0x6005` are connected, `0x6007`/`0x6008` print, `0x6009`..`0x600c` leaving or waiting.
   - Charging may start on `0x6002` only. Choosing Storage, MTP or Print stops it on the next tick. `0x6003`..`0x6008` count as a data session.
   - All other conditions still apply, source type 4 included.
3. **Trace clock.** `0x9890014c` counts 30 bits of us (`0x60022321` subtracts it from `0x3fffffff`): wrap every 1073.74 s. Confirmed on the camera: only that wrap fits both the log (still
   charging 17.6 min in) and the trace, and it puts the two charge events 1800.3 s apart. Quiet stretches can exceed one wrap, so order alone cannot undo it: `tr_time` takes the upper bits
   from the OS time (`0x600317f0`). Time column now in 8 us units (9.5 h), stated as `tick 00000008` in the INFO line. `trace_diff.mjs` reads both forms; old files keep their raw 30-bit times.
4. **`ca` column.** The USB screen object is created at start-up (`0x60cc4e0b`) and its state stays uninitialised until used: that was `ffff`, `f7ff`, `c6f5`. It now counts only when the
   state is `0x6000`..`0x600f`; otherwise the active main screen (`mgr+76 -> +172`). The same junk could have been read as a USB state by the charging check; that is closed too.
5. **Trace button rows** used the fixed address `0x61bfe2cc`, which is right in om-emu only (constant `0100` on the camera). They now use the active main screen.
   `feature_selftest` (`INFO ca state`) still uses the fixed address; not changed here.
6. **Time limit:** `CHG_LIMIT_MIN` in `usbco.s`, one constant for ticks and ms. 30 here; 120 from `agy/combined-test3` on (Jesper, 2026-12-28).

## First real trace against om-emu (`trace_autotest2.txt`)
`trace_diff.mjs trace_autotest2.txt --patch <all-on edits> --dial 8 --ignore-boot`: first difference at row 0. A whole-file comparison means nothing for this run:
- 12 of the 21 button rows are `02022301`, others `02021229`, `02022402`, `02020400` (cable), `0301003x`: not key presses. The tool replays only `0200xxxx`, here one half-press and one Delete.
- The camera's button rows carry the wrong state (item 5), so every `R` row differs.
- Start-up, charger, cable and focus events have no counterpart in om-emu.

What can be compared is the half-press:
| | camera | om-emu |
|---|---|---|
| press `02000100` | `01000002` in state `5100` | same |
| autofocus result | `0300000d`, `0300000f`, `03000010`, state `5101` | none, stays `5100` |
| | `03000035`, `03000036` | same |
| release `02010100` | `01000003`, then `0300000e` and a refresh back to `5100` | `01000003` only |

So key translation agrees; om-emu has no focus result and never enters `5101`. Delete = Self-test shows no `C` row because the file is written on the press itself.
A useful comparison needs a trace of deliberate key presses (menu, INFO, SCP, OK) without the cable, from a build with these fixes.

## Tests (all PASS)
Exact combined edit set (870 edits, 60 modules): charge-on, live, trace, battery, section gate. Own builds: charge log, combined. Audits: release, frozen layout, image store, section gate,
repo guard. Options off: `0x100` equals `v0.5.2-test16`. New cases: menu start and leave, eight other USB states refused, uninitialised states ignored, log marker over two starts,
clock over 20 wraps with clocks up to 400 s apart, rows hours apart in order. **No full regression on this branch yet**: needed before an image.

## The 2-hour limit (`agy/combined-test3`)
Older text in `usb_charging_phase2.md` that says 30 minutes means `CHG_LIMIT_MIN`, now 120.
- Size: 7200 ticks fits u16, 7,200,000 ms and twice that fit u32, compares are unsigned with 16/32-bit immediates.
- **Stock T1** (`0x6005ff85`): counts state machine ticks in the CC phase (state 5 sub 6) and fires at 7200. It restarts with every start (`0x600601f4`), does not count while paused and begins a
  few ticks after ours, while our count is per cable insertion and is checked before the state machine. So ours comes first in every case found (`analysis/guess`).
  If T1 did fire first: stock writes 0x3E = 0 and 0x14 = 0 in that tick, error state (charge state 6); our next tick stops for good with reason `0b` and 0x15 = 0 (test B15, `emulator-only`).
- **Stock T2** (CV phase, 14400 for an adapter) cannot be reached within 2 hours.
