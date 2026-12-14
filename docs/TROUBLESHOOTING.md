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
- The version box is only 3 characters wide: `Caduceus 0.1` is expected for v0.1.0.

## Looks do not appear / are not applied

Check, in order:

1. `EM10MOD/LOOKS.BIN` exists at the card root (not inside `DCIM/`).
2. The file is a valid **v3/v4** Control Panel export; a truncated or renamed JPEG will be ignored.
3. You are in the right UX:
   - `v0.1.0` release is the **ART Filter** build. Use *Art Filter → ART1..*.
   - The Color Creator build (`--ux color_creator`) applies looks only in *Color Creator*.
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

`v0.1.0` bypasses the stock Color Creator **hue-wheel tint** for active looks, but the camera's own WB
fine-tune still applies. Set WB shift to zero if you want a neutral comparison. Full matrix calibration is
tracked in issue #16.

## Which build do I have?

| Feature | `art_filter` | `color_creator` |
|---|---|---|
| ART1..ART16 (31 slots) + names | ✅ | ❌ (stock ART) |
| Color Creator Hue 0..29 | ❌ (stock CC) | ✅ |
| `EM10MOD/LOOKS.BIN` auto-load | ✅ | ✅ |
| Stock fallback without `LOOKS.BIN` | ✅ | ✅ |

The `v0.1.0` release edits are the `art_filter` build.

## Reporting a problem

Please include:

- Camera model and firmware (*Setup → Firmware*).
- Build tag + `SHA256SUMS.txt` hash of `DCOLYMP/E1409999.BIN`.
- Whether a Stock Restore round-trip works.
- `EM10MOD/CADLOG.TXT` (with `DEBUG.TXT`) if the camera boots.
- What you did, what you expected, what happened — with a JPEG + `.ORF` pair if it is a colour issue.

Open an issue at <https://github.com/hessius/Caduceus-EM10IV/issues>. Never attach an Olympus firmware
`.BIN`; a patched build hash plus `edits.json` is enough to reproduce.
