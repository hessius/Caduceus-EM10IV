# Automatic colour test for looks

**Status (2026-12-30):** the emulator part works and is in the regression (`testColour`), `emulator-only`. The camera part is built and tried only with pictures
drawn by the script itself. No camera has developed the test RAW yet (`analysis/guess` that it will).

**Why:** up to v0.5.3 looks turned every colour's hue the wrong way ([hue_direction.md](hue_direction.md)). The emulator tests passed all along, because they
compared the firmware with a table that had the same mistake in it. This test compares with the look format's own meaning, taken from the Control Panel
preview, and judges *colours*, not table values.

**Idea from** [EPM2Mod](https://github.com/cfu288/EPM2Mod) (E-PM2, MIT; `docs/dev/lut-fitter.md`, `docs/dev/colour-pipeline.md`): let the camera develop a RAW file made of known colours, so the lens, the light
and the white balance add no error.

## The two parts
| | Emulator | Camera |
|---|---|---|
| Runs | with every regression, nobody needed | someone develops one RAW 10 times, about 10 minutes (estimate) |
| Checks | the tables our code builds: hue, lightness, saturation, colour mix, blacks, whites, highlights, midtones, shadows | what the finished JPEG looks like, also split toning and base curve |
| Cannot see | the image processor: om-emu does not develop colours. What a table value *means* must be known from a camera | live view, movie, grain, glow |

It uses 10 test looks, one per kind of setting. For each the script works out how about 3,000 to 4,900 colours should change, and prints:
- **agreement:** 1 = the right change, 0 = unrelated, -1 = the opposite. Pass from 0.8, and from 0.4 for each of the 12 colours.
- **strength:** size of the change against the expected one. Pass from 0.4 to 2.2.
- **ΔE:** mean colour difference (CIEDE2000; about 1 is just visible). For information only: the preview is an approximation.

**The limits are provisional.** They come from the model. The first camera run shows how far the preview is from the camera, then they can be tightened.

## Proof that it finds the fault (`emulator-only`)
| Firmware | Hue | Everything else | Result |
|---|---|---|---|
| v0.5.4-test2 (reversed hue) | agreement -0.96, "goes the opposite way" | pass | FAIL |
| v0.5.4-test3 (fixed) | 1.00 | pass | PASS |

`test_colour_test.py` also checks that shifted or mirrored colours, one wrong colour, missing effects and a turned colour mix are found.

## Emulator
```bash
node port/scripts/colour/dump_look_tables_emu.mjs dev tmp/tables.json        # or an edits.json in place of dev
python3 port/scripts/colour/colour_test.py tables tmp/tables.json
```
Python needs numpy and Pillow; without them the regression says SKIPPED.

## Camera
Use a build with the hue fix (v0.5.4-test3 or later). Not tried yet.

1. **Prepare**, with any normal RAW from an E-M10 IV: `python3 port/scripts/colour/colour_test.py prepare P1010001.ORF tmp/colour`.
   The script uses only its header, and blanks owner texts and serial numbers. The result stays on your computer (RAW files are never committed).
2. **Card:** keep a copy of your own `EM10MOD/LOOKS.BIN`. Copy the folders `DCIM` and `EM10MOD` from `tmp/colour` to the card.
3. **Settings:** Natural, WB Auto, image quality Large Fine, aspect 4:3, Gradation Normal, Noise Filter Off, everything else 0.
4. **Develop:** play the test picture (small coloured squares), OK, RAW Data Edit, Current, OK, Yes. This is the picture without a look.
5. **Repeat for the 10 looks:** Picture Mode, ART, the look (CT Neutral, CT Hue, ... CT Curve), then step 4 again. ART BKT is not used: our code takes the look from the
   Picture Mode in use, so its frames would probably all get the same look (`analysis/guess`).
6. **Judge:** copy the JPEGs into a folder: `python3 port/scripts/colour/colour_test.py score tmp/colour/layout.json FOLDER --save run1.json`.
   Later builds: add `--baseline run1.json`, which fails if any colour moved by more than ΔE 1 on average.
   If the JPEGs carry no look names, leave out the one from step 4 and add `--in-order`.
7. Put your own `LOOKS.BIN` back.

**Open questions for the first run**
- Does the camera open and develop a made-up RAW? The pixel format is right: encoding a real E-M10 IV RAW again gives the same file, and LibRaw reads ours.
- Does RAW Data Edit use the active look? Its save path names the look in the EXIF ([exif_name.md](exif_name.md)); whether our colour code runs is not known.
- Is CT Neutral the same as Natural?

RAW Data Edit is a stock function of this camera (manual, page 126), so issue #44 does not need to find it.
The key presses could later come from the script player (`--play`, #199); the steps above must first work by hand.

## Step 2, later: fit the film looks
Do this only after the camera part works.
1. **Camera model:** develop the test RAW with many known settings and fit the model's constants to the JPEGs. EPM2Mod's model cannot be copied: another processor, other stages.
2. **Fit:** search for the settings of each film look that come closest to the film's colours, on colours not used for fitting too.
3. **Correct** once with the camera's own JPEG of the result.

| | E-PM2 (EPM2Mod) | E-M10 IV (our looks) |
|---|---|---|
| Hue, saturation | 6 colours, before the tone curves | 12 colours, and lightness too |
| Tone | 3 curves with 16 points | base curve, 5 tone settings, 5-point R/G/B curves (v0.5.4) |
| Matrix | free | free, 1/128 steps |
| Chroma curves | yes | no |

EPM2Mod's films land 0.9 to 1.4 ΔE from their target on natural colours. Ours may differ more or less; not known before step 1 is done.

**Film data:** the targets are simulations of film, not measured film. Spectral Film LUT is MIT; spektrafilm and RawTherapee are CC BY-SA 4.0; the Fujifilm profiles forbid commercial use.
Prefer the first, and settle the licence before shipping any fitted look. No film data has been taken.

## Files
`port/scripts/colour/`: `colour_test.py` (commands), `look_model.py` (what a look should do), `orf.py` (RAW files), `dump_look_tables_emu.mjs`, `test_colour_test.py`, `tone_hsm.json`.
