# Camera test 3: up to 2 hours of charging, battery number, trace (`v0.0.0-autotest3`)

Tested in the emulator only. It is v0.5.2 plus the test options.

- Image: `dist/v0.0.0-autotest3/DCOLYMP/E1409999.BIN` in `~/Dev/Caduceus-EM10IV/.worktrees/combined-test3/`
- SHA-256: `751b36ac02cc73683ebd238a5a033440b6005b4358ea0cb01ecd4b6da103610e`
- Stock restore image: `dist/v0.0.0-autotest3/restore/E1409999.BIN`

Five parts. **Do them on different days if you like**; each says what to put on the card and what to send. Part A comes first, because it includes flashing. The rest can come in any order.

| Part | What | Time |
|---|---|---|
| A | Flash, number on a full battery | 10 min |
| B | Computer on the cable (optional) | 5 min |
| C | Short trace, no cable | 5 min |
| D | Run the battery down | as long as it takes, mostly waiting |
| E | Charge for up to 2 hours | 2 h 20 min, mostly waiting |

## Good to know
- **The number** under the battery icon is a raw reading in steps of 4, not a percentage. It stands still while the camera charges.
- To make it update: press **Playback**, wait 2 seconds, press **Playback** again. This is called "refresh the number" below.
- **The bars only go down while the camera is on.** To see them go up, switch off and on again.
- **Mode dial on P** in every part.
- `.ON` files on the card = charging while on is allowed. No `.ON` files = the camera behaves as normal.

---

## A. Flash, and the number on a full battery
**Card:** in `EM10MOD`, keep `LOOKS.BIN`. Delete `USBCHG.TXT`, `TRACE.TXT`, `SELFTEST.TXT`, `CRASH.BIN`, `USBLIVE.ON` and `USBCHG.ON` if they are there. Copy the image to `DCOLYMP/E1409999.BIN`.
Also have a separate card ready with the stock restore image as `DCOLYMP/E1409999.BIN`.

1. Charge the battery **completely**, with the camera switched off, until the orange light goes out. Unplug.
2. Camera **off**, card in. Hold **OK** and switch on until the light comes on. While the light is solid, touch nothing. When it blinks steadily, switch **off**.
3. Switch **on**. Wait 30 seconds in live view. Refresh the number and **write it down, with the bars**.
4. Setup > Firmware should say `Caduceus 0.5.2`.
5. In **Anpassad meny** (Custom Menu, the gears):
   - **K. Hjälpprogram > Pausläge**: **Av**. Note the old value.
   - **B. Knapp/Ratt > Knappfunktion > Radera** (the Delete button): **`Self-test`**. It is in English in the list; scroll until you see it. Check that the REC button still records movies.
6. Switch **off**. Delete `DCOLYMP/E1409999.BIN` from the card.

**Send:** the number and the bars.

---

## B. Computer on the cable (optional)
Shows whether the camera can tell a computer from a wall adapter. Needs a cable that carries data.

**Card:** **no** `USBLIVE.ON`, **no** `USBCHG.ON`.

1. No cable. Switch **on**, wait 10 seconds.
2. Plug the camera into the Mac. The USB menu appears. Leave it for **30 seconds**.
3. Choose **Spara**. If the card shows up on the Mac, the cable carries data. If it says "Ett ögonblick" for more than a minute, it doesn't: note that.
4. Eject the card on the Mac (if it showed up) and unplug. Wait 15 seconds. Switch **off**.

**Send:** `EM10MOD/USBCHG.TXT`, and whether the card showed up on the Mac.

---

## C. Short trace, no cable
**Card:** no `.ON` files. Put a new, **empty** `TRACE.TXT` in `EM10MOD`. In Terminal, with your card's name instead of `CARD`:
```bash
rm -f /Volumes/CARD/EM10MOD/TRACE.TXT; touch /Volumes/CARD/EM10MOD/TRACE.TXT
```

1. No cable. Switch **on**. Wait 5 seconds in live view.
2. Press these, **about 2 seconds apart**, and nothing else:
   1. **MENU**, then **MENU** again
   2. **INFO** once
   3. **SCP**, then **SCP** again
   4. **OK**, then **OK** again
   5. half-press the shutter for 1 second, let go
3. Press **Radera** (Delete) once. That saves the trace. Then half-press the shutter once. Wait 5 seconds.
4. Switch **off** and take the card out. **Copy `TRACE.TXT` to the Mac before you switch the camera on again with this card**: every start begins a new, empty trace.
5. Delete `TRACE.TXT` from the card.

**Send:** `TRACE.TXT`, and anything on screen that surprised you.

---

## D. Run the battery down
**Card:** no `.ON` files. No cable.

1. Switch **on** and leave it in live view. Check that Pausläge is still **Av**.
2. Look now and then. **Each time a bar disappears**, refresh the number and write it down. The first one goes at about 745.
3. **One bar left: decide here.**
   - **Doing part E next? Stop now.** Switch off. One steady bar is enough for charging to start; less is not.
   - **Going on for the low-battery reading?** Leave it on until the icon **warns that the battery is low**. Write the number down, then switch **off at once**.
     Before part E, charge with the camera **switched off** for at least 30 minutes, until it shows at least one steady bar when you switch it on.

**Send:** the number at each step, and `EM10MOD/USBCHG.TXT`.

---

## E. Charge for up to 2 hours
**Rules**
- **Wall adapter only.** Never a computer, hub or power bank.
- Original battery (BLS-50), with **one or two steady bars** when you start. Not full, and not at the low-battery warning.
- **Stay nearby the whole time**, and keep the camera on a hard surface, not on fabric.
- **Unplug at once** if it feels hot, smells, flickers or does anything odd. Then switch it off, stop and tell me.

**Card:** camera off and unplugged. Add the two empty files:
```bash
touch /Volumes/CARD/EM10MOD/USBLIVE.ON /Volumes/CARD/EM10MOD/USBCHG.ON
```

1. No cable. Switch **on**. Wait 60 seconds. Refresh the number. **Write down the time, the number and the bars.**
2. Plug in the wall adapter. **Live view should stay.** No light is expected. If the USB menu shows instead, unplug and tell me.
3. Leave it in live view. **Don't press Playback, record a movie or unplug**: that would stop or restart the charging.
4. Feel the grip and the battery door every **15 minutes for the first hour**, then every **30 minutes**. Write down the time and how warm it is (cool, warm, hot).
   The number and the bars won't change while it charges; the log keeps the voltage.
5. Charging **stops by itself after 2 hours, or earlier if the battery is full**. You see nothing on screen when it does.
6. After **2 hours 10 minutes**, unplug. Wait 60 seconds. Refresh the number and write it down.
7. Switch **off**, then **on** without the cable. Wait 30 seconds, refresh the number, and write down **the number and the bars**. Switch **off**.

**Send:** `EM10MOD/USBCHG.TXT`, `CRASH.BIN` if there is one, your notes, and how warm it got.

**Afterwards:** delete `USBLIVE.ON` and `USBCHG.ON` from the card to turn charging off again.

---

## When you're done with everything
- Set Pausläge and the Radera button back.
- To go back to stock: restore card in, camera off, hold **OK** and switch on, and wait as when flashing.

---

## Build record (for the project, not needed for the test)
- Branch `agy/combined-test3` = `agy/usb-charge-round3` + v0.5.2 (`225a2af`) + battery display (`9cb26a0`), `CHG_LIMIT_MIN = 120`.
- 963 edits, 60 modules. The image is identical to one rebuilt from the edit list that passed the full regression (`emulator-only`).
- With all the new options off, the edits give exactly the released v0.5.2 image (`73a7861a…`).
- Merge conflicts: `e140.json`, `check_release_audit.py` and the screenshot `patch.py` were settled by hand. In `e140_atlas.json` and the regression log this branch's lines were kept, so a few v0.5.2 disassembly labels may be missing. Neither file goes into the firmware.
- The stock 2-hour charging timer (T1) doesn't clash harmfully with ours: `usb_charging_round3.md`.
- Not yet tested on a camera: this image, the 2-hour run and its stop, a full-battery stop, a computer as the source, and charging with the USB menu open.
