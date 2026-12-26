# USB charging phase 2: camera results and work order

## Camera results, `v0.0.0-autotest1` (Jesper, 2026-12-26)
Log: `test_logs/usbchg_autotest1.txt`. Rows below are `camera-tested` readings; their meaning is `analysis/guess` where marked.

| State | permission / charge state / source | 0x14 | 0x15 | 0x3E | 0x3F | 0x3B | 0x39 | 0x3C | 0x4D |
|---|---|---|---|---|---|---|---|---|---|
| On, no cable | 0 / 2 / 0 (4 once a cable has been in) | 0 | 0 | 0 | 0x1DC | 0x550 | 0x1000 | 0x3A3 | 0x0405 |
| On, cable in, USB screen | 0 / 2 / 4 | 0 | 0 | 0 | 0x1DC | 0x550 | 0x1000 | 0x3A3 | 0x4A25 |
| Off, stock charging | 1 / 3 / 4 | 0x320 (800 mA) | 0x2098 (8344 mV) | 0x1780 (6016 mV) | 0x550 (1360 mA) | 0x550 | 0x1000 | 0x383 | 0x4625 |

- **The driver reading in the findings is confirmed:** charger answers with the camera on, and the stock limits are the ones expected.
- **The tick runs with the camera on** (`en` was 1 in every sample) and is 1 s (10 ticks = 10 s). Stock time limits are therefore seconds.
- **Switching on stops charging:** permission went 1 -> 0 and the charge current 800 mA -> 0 within one sample.
- **Any cable takes away live view, the wall adapter too:** the USB menu appears and live view returns on unplug. Charging during live view
  therefore needs a second change.
- **Freeze timeout:** Control0 bit 7 read 0, which the ISL9238C datasheet calls "timeout enabled": charging ends after 175 s without a write to
  0x14 or 0x15. The stock state machine writes 0x14 every tick. Effect on this camera not tested.
- 0x4D bit 14 (adapter present) followed the cable. Bits 7:5 read "boost" both while charging and with the camera on and a cable in, so the
  converter may be active then. The state bits 11:8 don't fit the ISL9238C table, so the exact chip is still uncertain. Whether USB supplies any of
  the camera's own power is **not known**.
- **The "computer" cable carried no data:** source type was 4 with the Mac too, and Storage and MTP hung at "Ett ögonblick". Storage and MTP detection by
  the logger did hold back card writes (`db` = 0xE6) and the rows were written after unplugging. A real mount is untested.
- Battery level read 100 throughout, so full detection and drain are untested.

## Work order
Rules: everything under "Rules" in `usb_charging_work_order.md`, except rule 3, which is replaced by the limits below.
Two separate build options, both off by default. Build on `agy/combined-test1` in a new branch. No flashing, no release, no change to v0.5.2 branches.

**A. `--usb-live`: keep live view with a wall adapter plugged in.**
Trace how the app goes from cable insertion to the USB menu (leads: `EV_USB_CONNECTED`, `APPEVENT_CAMST_USBCONNECT`, `0x60cd62e0`
`startCheckUsbSelectSeting`). Skip the menu **only for source type 4**; a data connection must behave exactly as stock. Never fake "no cable" at
`0x60116927`, because the charging code needs it. Cover power-on with the adapter in, plugging in while on, unplugging and power-off.

**B. `--usb-charge-on`: charge while on.**
1. Active only when source type is 4, the file `EM10MOD/USBCHG.ON` was on the card at start-up, and the camera is in normal shooting or on the USB screen.
2. Start and stop only through the stock routines (`0x602f5d1f` / `0x602f5d85` or the layer above). The stock state machine stays in charge.
   Never write a charger register directly, and never change a stock current, voltage, time or temperature limit.
3. Stop on: unplug, charge state "full", "temperature" or "error", camera heat warning, movie recording, sleep, power-off, firmware update, and the start of any
   USB data session. Don't restart after full, error or temperature until the cable has been unplugged.
4. The state machine is paused around focusing and shooting (`0xa2715d1e` = 0). Show how long it can stay paused; if longer than 30 s, stop charging first.
5. Switching off with the cable in must hand over to stock charging as before. Show the order of stop, shutdown and stock start.
6. Work out what starting a charge does to the battery level reading and low-battery shutdown. A low battery must still shut down safely.
7. Keep the logger in the build, and add the reason for each start and stop to its rows.

**Tests:** options off byte-identical; each stop condition exercised in om-emu by poking its input; the usual audits; one full regression.
**Stop and report** if a stop condition can't be implemented, a stock limit would have to change, or A can't tell a wall adapter from a computer in time.
Deliver code, tests, a write-up in this file and a camera test sheet. Claude reviews before an image is handed over.
**First camera test:** attended, about 10 minutes, battery at 50-80 %, stock battery and adapter, hand check for heat, unplug at anything unexpected.

## Part B design decisions (review of the tracing at `e9808ef`, 2026-12-26)
These replace the work order where they differ. All of it is `analysis/guess` until tested.

1. **Controller** runs in the existing `BCHK_MAIN` tick, **before** the stock state machine `0x600607fd`, and also when `0xa2715d1e` is 0. It keeps an owner flag
   in its heap block: 1 only while *we* started the charge. It never acts on a charge it doesn't own.
2. **Start:** `0x60060a0c(1)` (layer L1), never L3 or above.
3. **Stop:** if owner, store 0 to `0xa2715d00` and clear owner, then let the stock state machine run in the same tick. Its first guard (`0x6005fd3c`) must
   then zero 0x3E, 0x14 and 0x15. This avoids the 1.5 s wait and the battery level reset of `0x60060a0c(0)`. Prove from every charging sub-state
   that one state-machine call ends with the three zero writes; if any sub-state needs more, say so.
4. **Standby, power-off and firmware update** all send BCHK message 7. Hook that handler (`0x6006119f`) in the same task: if owner, do the stop in 3, call the
   state machine once, then continue as stock. Show for each of the three senders that nothing cuts power or starts flashing before the handler has run.
   If one doesn't wait, add a stop at its entry, or report.
5. **Power-off with the cable in** (`0x60cd5ffb`) sends no message 7. At its entry: if owner, store 0 to `0xa2715d00` and clear owner, without waiting. Stock then starts its own
   charge. Our controller must not touch the permission byte after that.
6. **Paused state machine:** count consecutive ticks with `0xa2715d1e` = 0. At 30, stop as in 3 and call the state machine once from the controller.
7. **Start conditions, all required:** cable present for at least 3 ticks; source type 4, read after that plug-in; `EM10MOD/USBCHG.ON` seen at start-up; battery level 30 or
   higher; camera heat state below 2; no movie; no USB data session; main screen index 2 (shooting), or the USB select menu. If a pointer is null or a value unknown: don't start.
   On unplug, store 0 to `0xa2715d04` so an old 4 can't be reused.
8. **Stop conditions, checked every tick:** any start condition no longer true (except battery level: stop below 5), charge state 1, 4, 5 or 6 outside the first
   40 ticks for state 1 only, more than 30 minutes since the start, or an unreadable charger. After any stop except leaving the shooting screen, stay
   stopped until the cable has been out.
   The missing sensor-overheat signal is accepted: the main heat state and the battery sensor remain.
9. **Freeze:** the 175 s chip timeout is the only protection. Keep Control0 as stock sets it, and log it.
10. **Log:** start and stop reason, owner, heat state, screen index, raw pack voltage. One extra row at each start and stop.
11. **Emulator tests:** each start condition missing in turn, each stop condition in turn, message 7 while charging, power-off hand-over, and a stock charge that the controller
    must leave alone.

Part A keeps its own arming file `EM10MOD/USBLIVE.ON`. A and B must each work without the other.
