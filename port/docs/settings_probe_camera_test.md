# Camera test: does our data survive in the settings memory? (#198)

Image `v0.5.5-probe1` (SHA-256 `a9c5fd77…681d`) is v0.5.4-test4 plus one test. It keeps 4 KB of test data in the unused end of the camera's settings
memory and writes what it found to a log on the card. About 5 minutes. `emulator-only` until this has been done.

**What can go wrong:** the camera may go back to its default settings, Custom Modes included. Note any settings you would miss.
Flashing the original firmware does not bring lost settings back.

## Before flashing
- Battery 100%, and a separate, labelled restore card: `restore/E1409999.BIN` copied to `DCOLYMP/E1409999.BIN` on it.
- Shooting card: `DCOLYMP/E1409999.BIN`, and `EM10MOD/DEBUG.TXT` next to your looks. `DEBUG.TXT` must be there, or nothing is tested.
- Flash as usual (hold OK, switch on). Do not switch off, open the battery door or pull the card while the lamp is solid; wait for steady blinking.
- Afterwards delete `DCOLYMP/E1409999.BIN` from the shooting card. Setup > Firmware shows `Caduceus : 0.5.5`.

### Commands on the Mac
In `.worktrees/setprobe`; change the card name if yours differs. Restore card first:
```bash
CARD="/Volumes/NO NAME"; mkdir -p "$CARD/DCOLYMP" && cp dist/v0.5.5-probe1/restore/E1409999.BIN "$CARD/DCOLYMP/" && diskutil eject "$CARD"
```
Then the shooting card (your looks stay as they are):
```bash
CARD="/Volumes/NO NAME"; mkdir -p "$CARD/DCOLYMP" "$CARD/EM10MOD" && cp dist/v0.5.5-probe1/DCOLYMP/E1409999.BIN "$CARD/DCOLYMP/" && cp dist/v0.5.5-probe1/card/EM10MOD/DEBUG.TXT "$CARD/EM10MOD/" && diskutil eject "$CARD"
```
## Steps
"One round" = switch on in P, half-press the shutter once, leave the camera alone for 30 seconds, switch off with the lever.

1. One round.
2. One round. Then take the battery out for 30 seconds and put it back.
3. One round. Before switching off, check that your settings are as you left them.
4. Put the card in the computer and send `EM10MOD/CADLOG.TXT` and `EM10MOD/CADLOG1.TXT`.

Optional, and it erases your settings: menu Reset, then one more round and the two files again. It tells us whether looks survive a Reset.

## Reading the log
| Line | Meaning |
|---|---|
| `SETMEM a 0001 b 00000002` after step 3 | **Passed:** the data survived both switch-offs and the battery pull |
| `SETMEM a 0000` after step 3 | The data was gone at that start. `CADLOG1.TXT` (the start before) shows whether it was already gone then |
| `SETMEM a 0002` | The data was there but damaged |
| `SETROOM a 0000` | Nothing else uses the area. Any other number: the camera does, and we need another place |
| `SETROOM ... b` | The camera's own save counter |
| No `SETMEM` line | `DEBUG.TXT` missing, or no half-press |

`b` in `SETMEM` counts the starts before this one, in hex.

## How it works
`feature_settings_probe` (`--settings-probe`, needs `--debug-log`, off by default) runs from the debug log's once-a-second tick. At the
first tick it checks the block at image offset `0x30000` and counts non-zero words in `0x24400..0x40000` around it. It then writes the block
once per start, cached and uncached, with interrupts off, and only when the camera's save counter stood still since the last tick: a save counts
up before it sums the image, so our write can't fall inside one. The camera saves by itself at switch-off. We never write flash.

Emulator: `verify_settings_probe_emu.mjs` passes (3 starts, damaged block, write held back during a save, and the camera's own
settings byte for byte the same as without the probe). Built without the option, v0.5.4-test4 is unchanged.
