# OM-3 film looks, converted (v0.5.4, issue 195)

Status 2026-12-30: 67 film looks from [androidfanman/caduceus-om3](https://github.com/androidfanman/caduceus-om3) (Apache-2.0) in `port/looks/om3_films.json`.
Conversion `analysis/guess`, sharpness per look and loading of the packs `emulator-only`. **No converted film has been on a camera.**

## How each setting is carried over
| Theirs | Ours | Match |
|---|---|---|
| Colour mix (21 films) | the look's `matrix` | same 3 x 3, exact in 1/128 |
| Contrast (44 films) | Highlights, Midtones, Shadows, Blacks, Whites, chosen together so that the tone curve comes closest | 2 to 3 of 255 on average (RMS); Eterna 6 |
| Sharpness | new: record +31 bits 4..7, `--look-sharp` | same numbers, -5 (off) .. +2 |
| Hue | `hue`, sign flipped, x 0.86 (their step is 860 units, ours 1000) | to the nearest step |
| Halation (CineStill 800T) | the look's Halation effect | ART dial, photos only |
| Light, saturation, RGB curves, white balance shift, split toning | same numbers | half steps of split toning are rounded down |

Contrast needs no firmware code: any build with `--look-hms` (default since v0.5.3) shows it. The curve to match is their own measurement of the OM-3's
Contrast +1 / +2; negative Contrast is its mirror there, not a measurement, so Eterna and the other soft films are the least certain.

Left out: Aerochrome (already in the starter pack, done by hand).

## How close (their colour model, 599 colours)
Mean colour difference (CIE94) between the OM-3 look and ours, on the same picture: no look 4.2, first conversion of 2026-12-30 1.9, **now 0.6**. Worst: Eterna 1.8,
CineStill 800T 1.2. About 1 is just visible side by side. This says that the settings are carried over, **not** that the photos match: it assumes that our camera's
picture without a look equals theirs, and it leaves out sharpness, grain, halation and noise reduction. Only a camera can show that.

## Sharpness per look (`--look-sharp`, off by default, needs `--sharp-off`)
- Look key `sharpness` (-5..2, 0 = the camera's normal). Stored as value + 6 in +31 bits 4..7. No key = 0 = unsharpened, as all looks were until now.
- Applies on the ART dial, photos, while the ART menu's Sharpness row is on **Look**. Off / Low / Med / Camera still win. Live view and Color Creator: no change.
- Marker module `feature_look_sharp`; the code is in `feature_sharp_off/sharp_off.s` (119 B with it). Without the option the bytes are as before.
- Builds without the option ignore the bits. The Control Panel and E-P7 firmware refuse such a file (they allow only bits 0 and 1), as they do for split toning.

## Files
- `python3 port/scripts/convert_om3_films.py --om3 REPO --ep7 REPO --out port/looks/om3_films.json --packs DIR` (needs numpy; REPO = checkouts of
  androidfanman/caduceus-om3 and cakelesscoder/caduceus-ep7). `--packs` writes card folders of 31, 31 and 5 looks. Always copy `LOOKS.BIN` and `CURVES.BIN`
  together, and delete `CURVES.BIN` from the card where a pack has none.

## Checked (`emulator-only`, 2026-12-30)
- `verify_sharp_off_emu.mjs`: values -5..+2 reach the capture setting; no value or a damaged code gives -5; without the option always -5. Also passes on the full
  v0.5.4-test4 option set plus `--look-sharp`.
- That build with each pack: files accepted, names and sharpness right for every slot reached directly by the ART dial (35), curves loaded, no strict finding.
- `check_frozen_layout.py`, `check_release_audit.py`, `check_reservations.py`, `check_code_sites.py`, `check_repo_guard.py` pass. Not run: the full regression.

## Left
1. Camera: checklist step 20 in [v0.5.4_camera_checklist.md](v0.5.4_camera_checklist.md).
2. Next combined image: add `--look-sharp`; full regression.
3. Once the camera's own neutral picture is measured ([colour test](https://github.com/hessius/Caduceus-EM10IV/issues/219)), correct for its difference from the OM-3.
