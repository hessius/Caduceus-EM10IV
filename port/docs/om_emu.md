# om-emu: which version, how to update, what it can test

Everything here is `emulator-only` unless it says otherwise. Checked 2026-12-29 with om-emu **v2026.12.28.2** (`9aa22f3d`).

## Version and place
- Use v2026.12.28 or later. `refs/om-emu` is the old read-only pin `c28f641` (2026-11-28); it stays only as a source of the
  extracted firmware (`unpacked/`) and for `prepare_om_emu.py`.
- The tests look in `$OM_EMU_DIR`, then `.worktrees/om-emu`, `../om-emu`, `../om-emu-main`, and last `refs/om-emu` (`om_emu.mjs`).
- New clone, from the repository folder: `git clone https://github.com/flatpanda/om-emu .worktrees/om-emu`, then
  `ln -s ../../refs/om-emu/unpacked .worktrees/om-emu/unpacked`.
- Update: `git -C .worktrees/om-emu pull --ff-only`, then run the emulator regression. om-emu changes daily: update at the start of
  a release cycle, not in the middle of one, and write the commit in the test build's notes.

## What the new version adds for the E-M10 IV
| Use | How |
|---|---|
| Settings survive power-off | `nvram` file, `power:off`, `restart` |
| REC makes a movie file | `rec`; about 1 MB of `.MOV`, playback works |
| MySet recall, by button and menu | the menu needs `camapp: 3` (the camera's own receiver) |
| ART and Video quick menus open and draw | seen by eye in v0.5.3-test3 |
| Load order and loaded memory | `secReady: true`: lists every branch from patched code into a section that loads later |
| Memory and cache faults | `strict: 'on'` and `'cache'` |

`verify_flows_emu.mjs` (`testFlows`) runs all of these except the quick menus. Run it on a release recipe with `E140_EDITS=<edits.json>`.
Its load-order case has a list of branches read and accepted by hand; a new one fails the test.

## Camera tests that can be dropped or shortened
| Now in the emulator | Camera still needed for |
|---|---|
| MySet save and recall, menu and buttons | nothing beyond one look at the release build |
| Settings kept after power-off | - |
| REC button starts and stops a movie | picture and sound in the file |
| Screenshot on each screen | - |
| Menus, tiles and button assignments | how the lists feel in use |

**Camera only:** colours (Highlights/Midtones/Shadows, Aerochrome), focus and AF area, Pro Capture with real frames, Preset MF moving the
lens, High Res and Live ND, the shutter button starting a movie (om-emu's own release takes a photo), charging and USB
(refused for E140), battery, speed, heat, and real boot timing. The load-order check reads the code, it does not time a boot.

## Faults it showed
- **One Touch WB on Delete / SCP does not open** (REC works). The action runs, then the firmware asks whether key `0x1226` is held for
  Delete; this camera's Delete key has another code. The older om-emu did not open the screen for REC either, which hid the
  difference. That the camera behaves the same is `analysis/guess`. testBtnFn logs it as KNOWN FAULT.
- **SELFTEST.TXT "INFO ca state" can be wrong.** `feature_selftest` reads the fixed address `0x61bfe2cc`, but the object is allocated
  and moves between om-emu versions. Only that information line is affected. Live address: `*(*(0x6233a3a0)+76)+172`.

## Differences that broke our tests (none was a firmware fault)
- The screen state object moved: `e140_session.mjs` replaces `0x61bfe2cc` in tokens with the live address.
- A trace can list one arrival twice (`hook`, then `pc`): the wrapper drops the first.
- The viewfinder shows menu layers darker (register `0x9c0002e0`), and the playback picture sits at an address our code can't read.
- New cards need `--model E140`.
- **Still open:** `verify_usb_charge_log_emu.mjs` (run by hand, not part of the regression) stops at its forced charging sample. The new
  eye-sensor stand-in refuses the charger chip's address on the shared bus. Run it with `OM_EMU_DIR=refs/om-emu` until om-emu has the charger chip.
