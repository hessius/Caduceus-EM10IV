# Camera test 2: charging while on, plus the battery number (`v0.0.0-autotest2`)

Emulator-tested only. This is the first time the camera is asked to charge while it is on, so stay with it.

- Image: `dist/v0.0.0-autotest2/DCOLYMP/E1409999.BIN` in `~/Dev/Caduceus-EM10IV/.worktrees/combined-test2/`
- SHA-256: `d36f8d88a89dcc8270d6bec85aea9817d191cdaddf34d6870d4fdab05777b9c3`
- Stock restore image: `dist/v0.0.0-autotest2/restore/E1409999.BIN`

About 20 minutes at the camera, plus flashing.

## Rules
- **Wall adapter only.** Never a computer, hub or power bank in this test: we don't know yet whether the camera can tell a computer from an adapter.
- Original battery (BLS-50), roughly 50-80 % full for the test. Not full, or it has nothing to charge.
- **Stay with the camera.** Feel the grip and the battery door every 2 minutes.
- **Unplug at once** if it feels unusually warm, smells, flickers or does anything odd. Then switch it off, stop the test and tell me.

## Before you start
1. Have a separate card ready with the stock restore image as `DCOLYMP/E1409999.BIN`.
2. On the test card, in `EM10MOD`: keep `LOOKS.BIN`. Delete `USBCHG.TXT`, `TRACE.TXT`, `SELFTEST.TXT`, `CRASH.BIN`, `USBLIVE.ON` and `USBCHG.ON` if they are there.
3. Copy the image to `DCOLYMP/E1409999.BIN` on the test card.
4. Flash with a **full** battery: camera off, card in, hold **OK** and switch on until the light comes on. While the light is solid, touch nothing.
   When it blinks steadily, switch off, then on.
5. Setup > Firmware should say `Caduceus 0.5.2`. Switch off and delete `DCOLYMP/E1409999.BIN` from the card.
6. Use the camera until the battery is at 50-80 %, or put in another original battery at that level.
7. Switch on, mode dial on **P**, no cable. In the Custom Menu:
   - **K. Utility > Sleep** (Swedish: **K. Hjälpprogram > Pausläge**): Off. Note the old value. (The E-M10 IV manual, p. 137, lists no Backlit LCD there.) If the camera goes to sleep, charging stops until you unplug.
   - Button Function: **Delete** = `Self-test`. **REC** = normal movie recording (the last test set it to `Self-test`).
8. Switch off.

**The mode dial stays on P for the whole test.**

## A. Everything off (no `.ON` files on the card)
1. Camera **off**, no cable. Switch **on**. Wait 30 seconds in live view.
2. Press Playback, wait 2 seconds, press Playback again. A **number of about 3 digits** should be under the battery icon. Write it down.
   It moves in steps of 4 and is a raw reading, not a percentage. If there is no number, note that and carry on.
3. Camera **on**: plug in the wall adapter. You should see the **normal USB menu** (Spara / MTP / Sluta). Choose nothing. Wait 15 seconds.
4. Unplug. Live view comes back. Wait 15 seconds, then switch **off**.

## B. Turn charging on
5. Camera **off and unplugged**. Put the card in the Mac and add three **empty** files in `EM10MOD`: `USBLIVE.ON`, `USBCHG.ON`, `TRACE.TXT`.
   In Terminal, with your card's name instead of `CARD`:
   ```bash
   touch /Volumes/CARD/EM10MOD/USBLIVE.ON /Volumes/CARD/EM10MOD/USBCHG.ON /Volumes/CARD/EM10MOD/TRACE.TXT
   ```
   Eject the card properly and put it back in the camera.
6. No cable. Switch **on**. Wait 60 seconds. Press Playback, wait 2 seconds, press Playback again. **Write down the battery number.**
7. Camera **on**, live view: plug in the wall adapter. **Live view should stay**, with no USB menu. Charging should start after about 3 seconds. No light is expected.
   If the USB menu shows instead, unplug, note it and go to step 16.
8. Leave it in live view for **8 minutes**. Check the warmth every 2 minutes. **The number does not change while it charges**; that is on purpose, and the log records the voltage.

## C. Use it while it charges
9. Still plugged in, live view: take **two photos**. They should work as usual. Wait 10 seconds.
10. Press **Playback**, wait 5 seconds, press it again to go back. Wait 10 seconds. (Charging stops in Playback and starts again by itself.)
11. **Unplug.** Camera still on. Wait **60 seconds**, then press Playback, wait 2 seconds, press Playback again. **Write down the battery number** and compare it with step 6.
12. Plug the adapter in again. Live view should stay. Wait 10 seconds.
13. Press **REC**, record 5 seconds, press **REC** again. (Recording stops charging until you unplug.) Wait 10 seconds.
14. Unplug, wait 5 seconds, plug in again, wait 10 seconds. (Charging starts again.)

## D. Switch off while charging
15. Press **Delete** once (saves the trace), then half-press the shutter once. Wait 10 seconds.
    Switch the camera **off with the adapter still in**. The **orange charging light** should come on. Wait 15 seconds, then unplug. The light should go out.
16. No cable. Switch **on**. Live view should be normal. Wait 20 seconds. Switch **off**.
    **Correction after the test:** switching on with `TRACE.TXT` on the card always starts a new, empty trace. Copy `TRACE.TXT` off the card before this step.

## Send me
- From `EM10MOD`: `USBCHG.TXT`, `TRACE.TXT`, and `CRASH.BIN` if there is one.
- The battery numbers from steps 2, 6 and 11, roughly how full the battery was, how warm it got, and anything that differed from the steps.

## Turn charging off again
1. Unplug the cable and switch the camera **off**.
2. Delete `EM10MOD/USBLIVE.ON` and `EM10MOD/USBCHG.ON` from the card. The camera then behaves as normal, also with this firmware.
3. Set Sleep (Pausläge) and the Delete button back.

To go back to stock: put the restore card in, camera off, hold **OK** and switch on, and wait as when flashing.

## Build record (for Claude, not needed for the test)
- `agy/combined-test2` = `agy/usb-charge-on` (`f29b51a`) + `claude/project-thread-bmpsgd` (`8125c5f`). Options: the `v0.5.2-test16` set plus `--usb-live --usb-charge-on
  --usb-charge-log --battery-pct --battery-pct-raw --trace`. 870 edits, 60 modules. The recipe stays out of git.
- One merge conflict (`build_em10iv.py`, option lists): both sides kept. No overlap in hook sites, fixed RAM or the Section 1 extension (used up to `0x60216849`).
- The battery branch had not registered its four hook sites in `e140.json`, so a release build would have refused them. Added, with a release audit case. Edits unchanged.
- All `emulator-only`, on the exact edit set: full regression, battery, charge-on, live, trace and section gate verifiers PASS. Charge log and combined verifiers PASS on their
  own builds. Audits PASS. All new options off: `0x100` equals `v0.5.2-test16`. Rebuilding from the tested edits gives the same image.
- Untested off a camera: real charging, the battery task (om-emu has none, so the number was tested by calling its code), and the full plug-in flow with all features at once.
- `bp_sample` skips samples while `0xa2715d00` = 1, so the number stands still while charging. `vbat` in `USBCHG.TXT` has the voltage.

## Result, 2026-12-28 (`camera-tested`, one run, Jesper)
Every step went as written. Battery "fairly full" (stock level 100 throughout), not the 50-80 % asked for. No crash file reported.
- **Charging while on works.** With both `.ON` files: 800 mA / 8344 mV set, state 3, screen in live view, 7.6 min in one stretch. Pack reading (`vbat`, 10 bit):
  falling 773 -> 766 in 3 min before; 795 -> 807 while charging; 782 -> 778 in the 100 s after unplugging. Owner's number: 764 before, 780 after. So the battery gained charge
  with live view on. How much is not known: the reading is not calibrated, and the actual current is not logged.
- Without the `.ON` files: stock USB menu, source 4, no charging.
- Stops seen in the log: Playback (`08`, twice, charging restarted after), unplug (`02`), movie (`06`, stayed off until replug). Four restarts as designed.
  Switch-off with the adapter in: orange light, seen by the owner; not logged, by design.
- Warmth: slightly warm to the touch. Camera heat state 0 throughout. Battery sensor 90 -> 78 (lower is warmer; stock pauses at 48).
- **Battery number** matches the log (772 / 768 / 764 / 780). Without the `.ON` files it was seen only in Playback's full information view; in part B also in live view. Not explained.
- The E-M10 II scale (9770 uV per count) would call this fairly full battery about 44 % (770 counts), so percent mode is not usable yet.
- **`TRACE.TXT` is empty.** Delete was set to Off, so nothing was saved; step 16 would have wiped it anyway (`tr_flush` writes a new header at every start). Sheet error.
- Not tested: a half-empty battery, charge until full, the 30-minute limit, heat stop, a computer on the cable.

## Calibration points for the battery number (`camera-tested`, one battery)
- 2026-12-28, running down in live view, no cable: the camera's icon had gone from three bars to two when the number read **748**. It still showed three at 764.
  So stock drops the first bar somewhere in 748..764 (level 100 -> 60 in the log, `analysis/guess` until a log shows it).
- The log of that run: stock level went 100 -> 60 at 1770 s of live view, reading 748 -> 742 (`camera-tested`). First bar = about 745.
- Live view without a cable used 780 -> 748 in 29 min.

## Result 2, 2026-12-28: 30 minutes from two bars (`camera-tested`, one run, Jesper)
- Number 744 before, 764 after; no more warmth than in the first test. Battery sensor 96 -> 81 in the logged part (stock pauses at 48), heat state 0.
- 800 mA / 8344 mV, state 3, `vbat` 750 -> 791 in the logged 17.6 min, no interruption.
- **The 30-minute stop:** `USBCHG.TXT` ends 17.6 min into charging because it reached its 64 KiB cap. `TRACE.TXT` (saved with Delete = Self-test, works) has CA event
  `03000075` at 86.1 s, one second after the charge start, and again at 812.6 s on the trace clock. That clock is 30 bits of microseconds (`0x60022321`), so it wraps every 1073.74 s;
  the log rules out 12.1 min, which gives **1800.3 s** after the first. Reading the event as "charge state changed" is `analysis/guess`; the exact 30 minutes supports it.
  The registers after the stop were not logged.
- No computer connection in the log (only sources 0 and 4), so that test is still open.
- **Before the next test, delete `USBCHG.TXT`**: at its cap the logger writes nothing more.
