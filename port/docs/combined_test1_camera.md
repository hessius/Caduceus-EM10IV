# Combined Camera Test Sheet — `v0.0.0-autotest1` (USB Charging Log + Toggle SCP Trace)

Build: `v0.0.0-autotest1` (`v0.5.2-test16` exact recipe + `--usb-charge-log` + `--trace`).
All paths below are inside `~/Dev/Caduceus-EM10IV/.worktrees/combined-test1/`. Emulator-tested only, never run on a camera.
- **Flashable image:** `dist/v0.0.0-autotest1/DCOLYMP/E1409999.BIN` (`26,214,400` B)
- **SHA-256:** `dd5999e27f622dad6e806f60477001366363f8c6525e00046246916d09174579` (verify against `dist/v0.0.0-autotest1/SHA256SUMS.txt` before copying)
- **Restore image:** `dist/v0.0.0-autotest1/restore/E1409999.BIN` (stock E-M10 IV v1.1 `0x100`)
- **Setup → Firmware shows:** **`Caduceus`** / **`0.5.2`**

> **Read-only on the charger:** `--usb-charge-log` only reads charger registers to `EM10MOD/USBCHG.TXT` (does not enable charging). `--trace` only records key/CA events when `EM10MOD/TRACE.TXT` already exists on the card.

---

## 1. Pre-flight & Card Preparation

- **Camera:** Olympus OM-D E-M10 Mark IV (`E140`), firmware v1.1 (or an existing Caduceus build). Do not use on any other body.
- **Battery:** **100%** for flashing. *(For Part A charging steps, a battery below ~80% helps ensure stock charging engages in Step 1; flash at 100% first, then use the camera a bit if convenient, or just note the battery %.)*
- **Stock Restore SD card:** Prepare a **separate, labelled SD card** with `dist/v0.0.0-autotest1/restore/E1409999.BIN` copied to `DCOLYMP/E1409999.BIN`.
- **Test SD card:** Use a **spare or backed-up** camera-formatted SD card. Set up the top level of the card like this:
  ```
  SD/
  ├── DCOLYMP/
  │   └── E1409999.BIN      <- copy from dist/v0.0.0-autotest1/DCOLYMP/E1409999.BIN
  └── EM10MOD/
      ├── LOOKS.BIN         <- keep your existing LOOKS.BIN (or copy from dist/v0.0.0-autotest1/EM10MOD/)
      └── TRACE.TXT         <- create an EMPTY 0-byte file (arms the event tracer)
  ```
  - **Delete** any old `EM10MOD/USBCHG.TXT` so the log starts clean.
  - **Keep** `EM10MOD/LOOKS.BIN` (and optionally an empty `EM10MOD/SELFTEST.TXT` if you also want a self-test report; `TRACE.TXT` flushes with or without `SELFTEST.TXT`).
  - Eject the card cleanly.

---

## 2. Flash `v0.0.0-autotest1`

> **Never power off, open the battery door, or pull the SD card while the status LED is solid.**

1. Camera **off**. Insert the test SD card.
2. Hold **OK** and switch the camera **on**. Keep holding **OK** until the status LED lights up.
3. The LED stays **solid** while writing — wait without touching the camera.
4. When the LED **blinks steadily (~2 Hz)**, switch the camera **off**, then **on** normally.
   *(If the LED blinks fast immediately with no solid phase, nothing was written — verify the file hash, re-copy, and retry.)*
5. Confirm **Setup → Firmware** shows **`Caduceus`** and **`0.5.2`**.
6. Switch **off**, put the test card in your computer, **delete `DCOLYMP/E1409999.BIN`** from the shooting card (keep `EM10MOD/` with `LOOKS.BIN` and empty `TRACE.TXT`), eject cleanly, and reinsert the card.

---

## 3. Part A — USB Charging Log (9 steps, grouped by camera state)

Keep the camera attended. Note the battery level at the start.

### Group A1 — Wall adapter, charging while off (Step 1)
1. Switch the camera **on**, plug in the **USB wall adapter**, then switch the camera **off**. Check if the charging lamp lights up; wait **~60 s**. Switch the camera **on before unplugging**, wait **~30 s**, then unplug. *(Note: charging lamp state and what appeared on screen.)*

### Group A2 — Camera on in P mode: idle → wall adapter → unplugged (Steps 2–4)
2. Set mode dial to **P** (no USB cable). Wait **~30 s** in live view (take 1 test shot if desired).
3. Still **on**, plug in the **USB wall adapter**. Wait **~30 s**. *(Note: live view or USB menu?)*
4. Still **on**, unplug the wall adapter; wait **~15 s**.

### Group A3 — Camera on, connected to a computer (Steps 5–8)
5. Plug into a computer so the USB menu appears (**Storage, MTP, Exit**; Swedish UI: **Spara, MTP, Sluta**). Select nothing; wait **~30 s**.
6. Select **Exit** (**Sluta**) — screen shows **Remove USB cable** (**USB-Kabel Bort**). Wait **~30 s**, unplug the cable, and wait **~15 s**.
7. Replug into the computer, select **Storage** (**Spara**), wait **~30 s**, safely eject the camera on the computer, unplug the cable, and wait **~15 s** *(lets the RAM buffer flush to `USBCHG.TXT`)*.
8. Replug into the computer, select **MTP**, wait **~30 s**, unplug the cable, and wait **~15 s** *(lets the RAM buffer flush)*.

*(Step 9 — power off, card filesystem check, and saving `USBCHG.TXT` — is combined with the single card pull at the end of Part B below.)*

---

## 4. Part B — Toggle SCP Trace in ART (~2–3 min)

Power **off** first so the trace ring buffer starts fresh on its own boot.

### Group B1 — ART mode: assign buttons, reproduce Toggle SCP, flush trace
1. Turn the mode dial to **ART** and switch the camera **on**. Wait **~3 s** for live view.
2. Open **Custom Menu B → Button Function** *(the Caduceus action names below are always English regardless of camera menu language; stock row names follow the camera language, e.g. Swedish `Radera` for Delete)*:
   - Set **Delete** (row 4) = **`Toggle SCP`** *(help: `Open / close the SCP`)*
   - Set **REC Function** (row 3) = **`Self-test`** *(help: `Write SELFTEST.TXT now` — flushes `TRACE.TXT` even without `SELFTEST.TXT`)*
   - Exit menus back to **ART** live view and open the ART filter menu / live view where `Toggle SCP` previously failed to close it.
3. Press **Delete** twice (~1 s pause between presses). *(Note what happened on screen.)*
4. Press the real **SCP** button twice (~1 s pause between presses). *(Note what happened on screen.)*
5. Press **REC** (`Self-test`) once, then half-press shutter (**S1**) once and wait **~2 s** so `EM10MOD/TRACE.TXT` flushes to the card.

### Card Check & Collect Files (Charging Step 9 + Trace)
6. Switch the camera **off**, put the SD card in a card reader, run a **filesystem check** on the card, and copy the logs off.

---

## 5. Files & Notes to Send Back

Send back these files from `EM10MOD/`:
- **`EM10MOD/USBCHG.TXT`**
- **`EM10MOD/TRACE.TXT`**
- **`EM10MOD/SELFTEST.TXT`** *(only if you kept one on the card)*
- **`EM10MOD/CRASH.BIN`** *(only if one appeared)*

Include a short note with:
1. Battery % at the start of Part A.
2. Part A Step 1 (charging lamp on/off, screen after switching on) and Step 3 (screen on wall adapter).
3. Part B Steps 3–4 (what happened on screen for **Delete** vs real **SCP**).

*(Mac trace diff command once `TRACE.TXT` is copied off:
`node port/scripts/trace_diff.mjs <path/to/TRACE.TXT> --patch port/releases/v0.0.0-autotest1/edits.json --dial 2 --prop 0xecc2:5=0x7c0a`)*

---

## 6. How to Go Back to Stock

1. Insert the labelled **Stock Restore** card (or copy `dist/v0.0.0-autotest1/restore/E1409999.BIN` to `DCOLYMP/E1409999.BIN` on the card).
2. With battery charged and camera **off**, hold **OK** and switch **on**; wait for solid LED → steady ~2 Hz blink, then switch off and on normally.
3. Confirm **Setup → Firmware** returns to **`1.1`**.
4. Delete `DCOLYMP/E1409999.BIN` from the card (and remove `EM10MOD/` if you no longer want looks or logs).

**Recovery if the camera does not boot:** remove the battery, wait a few seconds, reinsert it, insert the Stock Restore card, and flash with **OK + Power**.
