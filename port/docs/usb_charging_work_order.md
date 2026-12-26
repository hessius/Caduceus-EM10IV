# Work order: experimental USB charging while the camera is on

For the Antigravity CLI (`agy`). Written 2026-12-26. Read `usb_charging_findings.md`, `AGENTS.md` and `GEMINI.md` first.
Overseen by Claude in the project thread "Investigate USB charging while on". Jesper asked for this feature.

## Goal
An opt-in build option, **off by default in every release**, that lets the E-M10 IV charge from USB while switched on.
The work has two phases. **Do phase 1 only, then stop for review.** Phase 2 is described so phase 1 collects what it needs.

## Rules
1. All rules in `AGENTS.md` apply. Work only in this worktree and on branch `agy/usb-charging`. Never edit the main checkout, another
   worktree, `refs/` or `firmware/`. v0.5.2 is being released from other branches: don't touch them.
2. Never flash, never write to a camera or SD card, never publish a release, never push to `main` or force-push. Jesper flashes by hand.
3. Phase 1 must not write any charger register, call any start or stop charging function, or change `0xa2715d00`. Reads only.
4. The findings are static reading, so `analysis/guess`. Re-check every address you use with `fw.py dis` before you hook or call it.
5. Label claims `camera-tested`, `emulator-only` or `analysis/guess`. om-emu has no charger chip, so it can never prove charging.
6. Keep contexts small. Use the cheapest model that can do each step. Commit after each finished step.

## Phase 1: a build that only logs
Build option `--usb-charge-log`, default off, with its own patch folder `port/patches/feature_usb_charge_log/`.

1. **Confirm the driver.** `0x60060b88` looks like the charger's I2C routine: `d0` = 2 for read or 1 for write, `d1` = register,
   `a0` = data (stock reads pass 19). Confirm the arguments, return value, blocking behaviour, and which task calls it.
   It uses shared state at `0xa2715cd5..`, so a read from another task could collide with the stock 1-tick state machine
   (`0x600607fd`, called from `0x60061435`). Reads must run in that same task or be properly excluded from it. If you can't
   show this is safe, stop and report.
2. **Answer from the code:** does the state machine tick while the camera is on, and how long is a tick? What does it leave in the
   charger at boot (`0x6005fcfa`, `0x600600f0`)? What is source type 4 (`0x60060aa5`, `0x60060ada`)?
3. **Log to the card**, following how `feature_selftest` or `feature_movie_log` writes safely. File `EM10MOD/USBCHG.TXT`, bounded size,
   no more than one sample every 10 s, and silent stock behaviour if the card or folder is missing. Each sample:
   - time, camera state if cheap to read, battery level value (`0xa2715cc2`), temperature value (`0xa2715d06`);
   - `0xa2715d00` (permission), `0xa2715d02` (charge state), `0xa2715d04` (source type), `0xa2715cfc`, `0xa2715cfe`;
   - charger registers 0x14, 0x15, 0x39, 0x3A, 0x3B, 0x3C, 0x3D, 0x3E, 0x3F, 0x4D, 0x4E. Skip any whose read has side effects.
4. **Test:** build with the option on and off. Off must be byte-identical to the same recipe without your change. Run the regression
   and audit that `AGENTS.md` requires, and show in om-emu that the hook returns cleanly when the chip doesn't answer.
5. **Write up** in `port/docs/usb_charging_log.md`: addresses, hook site, section and space used, load-order argument (hard rule 5), test
   results, and a camera test sheet of at most 8 steps covering: on with no USB, on with a computer, on with the wall adapter.
6. Commit, push `agy/usb-charging`, and **stop**. Report in at most 20 lines.

**Stop and report instead of guessing** if a read can't be made safe, a rule would have to bend, or something contradicts the findings.

## Phase 2: charging while on (not approved to start; needs phase 1 camera results)
Design requirements, for information:
- Start through the stock path and leave the stock state machine in charge. Never raise a current, voltage, time or temperature limit.
- Default off, a separate build option, and also a setting the user must turn on.
- Stop on: USB unplugged, charge error, battery temperature warning, camera heat warning, power-off or sleep, and firmware update.
- Hand over cleanly to stock charging when the camera is switched off.
- Settle what happens on a freeze. Chips of this family have an SMBus timeout (Control0 0x39 bit 7, 0 = enabled) that may stop
  charging when the processor goes quiet. Check the datasheet and the logged value. Without a working timeout, stop and report.
- First camera test: attended, short, stock battery, wall adapter, camera on a surface that can't burn.
