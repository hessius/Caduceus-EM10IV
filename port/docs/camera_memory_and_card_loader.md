# Looks in camera memory (#198) and the SD card loader (#147): evaluation

2026-12-30. Evaluation only: no patch, nothing flashed. OM-3 results come from
[androidfanman/caduceus-om3](https://github.com/androidfanman/caduceus-om3) (Apache-2.0) and are not E140 evidence.

| | Looks in camera memory (#198) | Code from the card (#147) |
|---|---|---|
| Works on E140? | yes in om-emu, with the stock firmware's own save | likely, not tried |
| Main gain | looks survive a card change, a format, an empty card | flash once, update by copying files |
| Main risk | the camera resets its settings | restarts at switch-on |
| Effort | small to medium | large |
| Verdict | do it, after one camera probe | keep for 0.6.0, behind the conditions below |

They pull in opposite directions: with #147 a card without our files gives a stock camera, with #198 any card works.

## 1. Looks in camera memory

The camera keeps its user settings in store M, a RAM image it writes to flash itself. We would add our data to the unused end
of that image and never write flash ourselves. OM-3 does this since v0.29 (camera-tested there, including battery pulls).

### E140 facts

| Fact | Value | Label |
|---|---|---|
| M's live RAM image | `0x624ea400..0x6252a400` (256 KiB) | `analysis/guess`: store set-up `0x6005dc17..0x6005dc80`; saved image confirms it (`emulator-only`) |
| M's flash mirror (not the place to write) | `0xa2a78000` | same; a marker written there was not kept |
| End of the camera's own items | at or before image offset `0x243f4`: the template at `0x60096ef4` (+8) lists 1,055 items and ends there, per-item headers included; last non-zero byte in om-emu `0x2293e` | `analysis/guess` / `emulator-only` |
| Unused end | about `0x24400..0x40000`, 113,664 B (about 110 KB) | follows from the row above |
| Header | +0 format `0x000a`, +2 negated 16-bit sum of the whole image, +4 save counter | `analysis/guess`: `0x6005c7e5`, `0x6005c80f` |
| Save | `0x6005c5bc`: compares the image from +8 with the mirror, skips the write when equal, otherwise counts, sums and writes the whole image | `analysis/guess` |

So the end of the image is saved, checked and loaded like the camera's own settings, and the camera notices a change there by
itself. OM-3 needs a separate "changed" flag for this. Our looks are a few KB.

### Emulator test (`emulator-only`)

Stock v1.1, om-emu's kept-settings mode (`host/nvram.mjs`), a 1,024 B marker at image offset `0x30000`, both RAM aliases:

- Marker only, then power off: M saved, marker present after the next power-on. The same with a menu opened and closed.
- Marker plus dial and menu changes, then three more power-ons with further changes: marker intact, image sum 0 each time.
- One wrong byte in the saved image: the firmware loads M's defaults (boot mark `MlD.` for `MlR.`). A bad image costs the
  user's settings, not the camera.

om-emu does not model the real flash, a power loss during a save, or a battery pull.

### Open

- Whether it survives on a real camera, and whether a menu Reset or a firmware update clears it.
- Whether anything uses the end of the image that om-emu does not run (Wi-Fi settings transfer, service functions).
- Restoring settings from a phone or computer, if E140 supports it, may copy the whole image.

### Camera probe (needs Jesper's go-ahead)

A test build writes one small marked, checksummed block to the unused end and shows its state. Steps: note a few settings,
take a photo, power off and on, pull the battery, check the block and the settings; then a menu Reset. Worst realistic
outcome: the camera's own settings and Custom Modes return to defaults. Reflashing stock does not undo a settings reset.

### Then build

- Copy a card's `LOOKS.BIN` and `CURVES.BIN` into the block when that set is new to the camera; use the block when the card has none.
- Validate magic, version, length and checksum; anything wrong means the card files or stock, as today (hard rule 8).
- Never write while the camera is saving M. The E140 busy state still has to be found.
- #212 (save tuned looks) can use the same block.

## 2. Code from the card

### What OM-3 learned

- A 764 B loader is flashed; about a second after power-on it reads and checks the code on the card.
- Changing over at 1.2 to 1.4 s, in about 3 ms or less, ran. A change-over at 5 s restarted every cold start, and so did
  earlier builds with a half-pressed shutter.
- **Since 2026-12-29 every OM-3 card build is labelled beta:** some still restart right after switch-on, cause unknown
  (their CHANGELOG and issue 277). Everyday users are told to take the flashed build.
- What we do in the first second (look at start, start-up settings) would come late or at the first half-press.

### Space is not a reason to do it

The three areas in [space_sources.md](space_sources.md) (192,512 B after section 1, 278,528 B after section 7, 634,880 B
after section 6: 1,105,920 B together) loaded and ran on a camera (`camera-tested`, 2026-12-15; the check after heavy use is
still open). Our releases use only part of that. OM-3's whole card package is about 560 KB, and the RAM is the same either way.

### What remains in its favour

- One flash, then updates and test builds are file copies. That helps testing most.
- Without the card the camera runs stock plus the loader.

### Conditions before building

1. OM-3 has found the cause of its restarts, or ours is shown to be free of it.
2. Jesper approves changing hard rule 5 in `AGENTS.md` (added code only in the firmware's own section ends).
3. The `OK` + power recovery path stays untouched. OM-3 dropped its "hold OK to skip" key.
4. Steps on the camera: loader that only logs, then a small harmless payload, then the full build with many cold starts.
5. The flashed build stays the normal release.

## 3. Order

1. #198 probe, then #198 (proposed for 0.5.5).
2. #212 on top of it (0.6.0).
3. #147 in 0.6.0 if the conditions are met; nothing else in 0.6.0 should wait for it.
