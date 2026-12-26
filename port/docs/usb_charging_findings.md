# USB charging while the camera is on (E140 v1.1, stock)

Static reading only: everything here is `analysis/guess`. Nothing was patched, emulated or tried on a camera.

## Answer
"Only charges while off" is enforced by firmware. The charger chip appears able to charge while the camera runs, but whether
this camera's board feeds the camera from USB is unproven, and available power is probably too low from a computer port.

## How stock works
- `PowerSupplyControl` vtable `0x60a961e4`: getChargeState `+0x1c`, start `+0x24` (`0x607b3f46`), stop `+0x28` (`0x607b4009`),
  power source `+0x38`.
- Start path: `0x607b3f46` -> `0x6076f184` -> `0x602f5d1f` -> `0x60060a0c(1)`, which sets permission byte `0xa2715d00`.
- Outside debug/factory commands, the only start call found is `0x60cf07c5` (function `0x60cf0763`), in the app's charging state.
  `0x60cd5ffb` first checks the power source and calls `shutDownBeforeChargeStart`. Leaving that state calls stopCharging, then
  `startBootAfterChargeStop` (`0x60cd60a6`).
- The low-level state machine (`0x600607fd`, guards from `0x6005fcd4`) runs on the main CPU. It leaves charging when
  `0xa2715d00` is 0. It does not itself check "camera on".

## Charger
- I2C register layout and write address 0x12 match the Renesas ISL923x family (inferred, chip not seen): 0x14 charge current,
  0x15 max system voltage, 0x3B/0x3F input limits, 0x3C/0x3D control, 0x3E min system voltage.
- The ISL9238C datasheet says system power can come from adapter, battery or both.
- Source type 4 (`0xa2715d04`, probably the wall adapter): input 1360 mA, charge 800 mA. All other types: 448 mA and 400 mA.
- Full-charge setting 8344 mV or 8048 mV depending on a temperature-sensor reading; start voltage setting 6016 mV.
- Time limits: counters 7200 (early stage), 14400 (type 4), 39600 (others). Seconds if the tick is 1 s (not confirmed).
- Temperature window and battery-present checks exist in the same state machine.

## If it were ever tried
1. Measure first: read the charger registers and USB current with the camera on, stock behaviour unchanged.
2. A change would start charging from the camera-on state, stop it on heat, error, unplug, power-off and firmware update, and
   keep all stock limits. Battery level readings and the power-off/charging hand-over would need rework.
3. Risks: charge current shared with a varying camera load can confuse full detection and timers; camera heat adds to battery
   heat; a hang could leave the charger enabled without the state machine supervising it.

Open: board power routing, camera power draw, whether the charger supplies the camera at all in stock camera-on mode.

Sources: OM System E-M10 IV FAQ https://support.jp.omsystem.com/en/support/imsg/digicamera/qa/products/em10m4/index.html ;
ISL9238C datasheet https://www.renesas.com/en/document/dst/isl9238c-datasheet

## What reacts to the USB cable
- `camera-tested` (Jesper, 2026-12-26): powering on connected to a computer shows "Spara, MTP, Sluta". Sluta then only shows
  "USB-Kabel Bort", with no live view or shooting. Not checked: Spara, MTP, a wall adapter, and plugging in after power-on.
- `analysis/guess`: the charging code calls `0x60116927` with 0x400 in two places (`0x60060aa5` power source, `0x6006092a`).
  In `0x60060aa5` a zero result leads to the USB charger-type check (`0x60023639`), and non-zero gives source type 0 (none). So 0 seems to
  mean "cable present". `0x6006092a` stores non-zero as 1 in `0xa2715d15`.
- Forcing that input to "no cable" would also hide the cable from the charging code, so it is the wrong place to keep live view running
  while charging. The app's reaction to `EV_USB_CONNECTED` / `APPEVENT_CAMST_USBCONNECT` is the better lead; not traced yet.
