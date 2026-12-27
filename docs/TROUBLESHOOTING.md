# Troubleshooting

## The camera rejected the update (fast blink, no solid phase)

Nothing was written. Causes:

- `DCOLYMP/E1409999.BIN` is missing, truncated, or copied with the wrong name.
- The card is not FAT/exFAT or not camera-formatted.
- The build was made from a different stock file (the builder checks this, but a hand-edited file will not).
- The card was removed or the battery died during the write.

Rebuild, verify `SHA256SUMS.txt`, re-copy, and retry with a freshly charged battery.

## The camera does not boot normally

1. Remove the battery, wait a few seconds, reinsert.
2. Insert the **dedicated Stock Restore SD card** (untouched official v1.1 in `DCOLYMP/`).
3. Hold **OK** and switch on; wait for the steady blink.
4. Boot normally and check *Setup → Firmware* shows `1.1`.

Do not keep retrying a modified build. If the stock restore does not start, stop and seek repair advice; do
not flash anything else.

## *Setup → Firmware* does not show `Caduceus`

- The build may not contain `safety_step3_text`; use the release build.
- The update may not have been applied (check the LED sequence).
- `Caduceus 0.8.0` is expected for v0.8.0. Versions before v0.5.1 show only two numbers, for example `Caduceus 0.5` for v0.5.0.

## Looks do not appear / are not applied

Check, in order:

1. `EM10MOD/LOOKS.BIN` exists at the card root (not inside `DCIM/`).
2. The file is a valid **v3/v4** Control Panel export; a truncated or renamed JPEG will be ignored.
3. You are in the right UX:
   - `v0.8.0` includes both the **Art Filter** menu (full film look) and **Color Creator** (colour only) by default.
   - Builds made with `--art-only` apply looks in *Art Filter* only and leave *Color Creator* stock.
4. The slot is inside the pack:
   - ART: slots `0..min(n,31)-1`; higher slots keep the stock ART effect.
   - Color Creator: Hue `0..min(n,30)-1`; higher Hues keep stock Color Creator.
5. The pack has the look you expect: `N=00040004` in `CADLOG.TXT` means v4 with 4 looks (so Hue 0–3 only).

## A frame (or other ART effect) appears when the camera starts in an ART slot

Seen on slot 1.1. The frame is gone after you switch to another film sim and back, and returns at the next
power-on. Cause: the stock ART filter behind that slot still has an **Art Effect** (e.g. Frame) saved. The
camera applies it for a moment at power-on, before Caduceus has loaded your looks. Caduceus hides the Art
Effect row while looks are loaded, so you can't clear it from there.

Fix (once per affected slot):

1. Take `EM10MOD/LOOKS.BIN` off the card (copy it to your computer), or use a card without it. The camera now
   behaves as stock.
2. Switch on in **ART**, choose the affected filter (slot 1.1 = Pop Art I) and open the ART menu.
3. Set **Art Effect** (the second row) to **Off**.
4. Put `LOOKS.BIN` back in `EM10MOD/`.

Your looks and captures are unaffected; this only changes the hidden stock setting.

## RAW is fine but JPEG does not change

- The look may have no HSL/tone/matrix values (empty record).
- The camera may be in a Picture Mode that the patch does not touch (Natural/Vivid/etc.). Use ART or Color
  Creator.
- Very small changes can be hard to see; use the diagnostic `Diag Shift` look or a strong tone change.
- `.ORF` is intentionally left untouched; this is expected and desired.

## `CADLOG.TXT` is missing

- `EM10MOD/DEBUG.TXT` must exist at boot/shutter time.
- The card must be writable (not locked, not full).
- The log is written once per boot configuration; take one shot after inserting `DEBUG.TXT`.

## Color Creator shows a colour tint I did not ask for

Caduceus bypasses the stock Color Creator **hue-wheel tint** for active looks, but the camera's own WB
fine-tune still applies. Set WB shift to zero if you want a neutral comparison. Full matrix calibration is
tracked in issue #16.

## Live view stops during a half-press

This happens in 0.7.0 with Pre-Capture on and a look or Art filter selected. Switch the camera off and on, and update to the current version.

## Which build do I have?

*Setup → Firmware* shows the version, for example **Caduceus 0.8.0**. It can't show which options or which test build you
have. For that, open `BUILD_INFO.txt` in the folder you built: it lists the version and everything included.

## The camera crashed or restarted by itself

1. If it doesn't respond, take the battery out and put it back.
2. Start the camera with the same card in, and wait about 10 seconds.
3. On a computer, look for `EM10MOD/CRASH.BIN` on the card. It is only saved if the card also has a valid `LOOKS.BIN`,
   and not every crash leaves one.
4. [Open an issue](https://github.com/hessius/Caduceus-EM10IV/issues): attach `CRASH.BIN` and `BUILD_INFO.txt`, and say what
   you did just before.

`CRASH.BIN` holds technical data about what the firmware was doing. It contains no photos. A `CRASH.BIN` that
appears without a crash you noticed is worth reporting too.

## A video stutters

- **Only in the camera, recorded at 150 Mbit/s:** the file is fine. Play it on a computer.
- **On a computer too:** check *Setup → Firmware*. Versions before 0.5 recorded some looks at 10 frames per second or
  less. If you have 0.5 or newer, report it with the look, resolution and frame rate.

## A video has no sound

- Check that **Movie Sound** is on in the camera's menu.
- In v0.5.0 and older, looks in the two Diorama slots (Neon Night and Teal & Orange in the starter pack) record video
  without sound. This is fixed in v0.5.1.
- The camera's own Diorama Art Filter always records without sound.

## A photo has no border

- Borders are added only to JPEGs taken with a look from the Art menu: not to RAW files, videos, Color Creator photos,
  stock Art Filters, or RAW files converted in the camera.
- Check that **Border** in the Art menu isn't **Off**. One setting applies to all looks.
