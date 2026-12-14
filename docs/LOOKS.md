# Film looks (`LOOKS.BIN`) on the E-M10 Mark IV

Caduceus reads the shared Caduceus look file from the SD card:

```
EM10MOD/LOOKS.BIN
```

The file is **not** a new format: it is the same Control Panel `EP7B` v3/v4 container used by the E-P7,
OM-3 and E-M1 II ports. Looks and `pk1_` share codes stay portable.

## 1. Getting looks

1. Open the live **[Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/)**.
2. Pick/tweak looks, or paste a share code.
3. Export `LOOKS.BIN`. Until the E-M10 IV target lands upstream, choose the **E-P7** target.
4. Copy it to `EM10MOD/LOOKS.BIN` on the card (create `EM10MOD/` at the card root if needed). The E-P7 export
   is byte-identical; only the folder name changes (`EP7MOD/` → `EM10MOD/`).
5. Reboot the camera (looks auto-load on boot).

The sample pack in `dist/<version>/EM10MOD/LOOKS.BIN` contains four diagnostic looks:
`Portra Warm`, `Velvia Pop`, `Classic Chrome`, `Diag Shift`. Replace it with your own pack.

A pack can contain **1–32** looks. A **31-look pack** has been camera-tested on the ART implementation and
on the latest Color Creator build (the pack loads and its looks apply); the 32-look pack remains
emulator-verified. Color Creator exposes up to 30 look positions via its Hue wheel, while ART has 31 slots.

## 2. What a look carries

| Field | Applied on E-M10 IV | Notes |
|---|---|---|
| 12-sector Hue / Lightness / Saturation | ✅ | full `color_selector` → `color_builder` path |
| Blacks / Whites tone | ✅ | 256-entry u16 tone LUT remap |
| v4 colour matrix (6 values) | ✅ | `N = L * M` on the stock CCM |
| Base curve (`v4` +0) | ❌ | ignored; the stock tone curve is used |
| Highlights / Midtones / Shadows | ❌ | camera-native H/S still works |
| Glow / halation / clarity / vignette | ❌ | not implemented on this port |
| Grain / art effect | ❌ | not implemented on this port |
| Monochrome class/tint | ❌ | colour looks only in `v0.1.0` |
| WB shift (A–B / G–M) | ⚠️ | the camera's own WB shift still applies; Color Creator's stock wheel tint is bypassed for active looks |

Unsupported fields are ignored, not corrupted. They stay in the file so the same look can be exported to
other bodies.

## 3. ART Filter slot map (31 slots)

Select *Picture Mode → Art Filter* and choose the filter + variation. The film look replaces the ART
effect; the stock effect is **not** stacked.

| Slot | ART filter | Variation |
|---:|---|---|
| 0 | Pop Art | I |
| 1 | Pop Art | II |
| 2 | Soft Focus | — |
| 3 | Pale & Light | I |
| 4 | Pale & Light | II |
| 5 | Light Tone | — |
| 6 | Grainy Film | I |
| 7 | Grainy Film | II |
| 8 | Pin Hole | I |
| 9 | Pin Hole | II |
| 10 | Pin Hole | III |
| 11 | Diorama | I |
| 12 | Diorama | II |
| 13 | Cross Process | I |
| 14 | Cross Process | II |
| 15 | Gentle Sepia | — |
| 16 | Dramatic Tone | I |
| 17 | Dramatic Tone | II |
| 18 | Key Line | I |
| 19 | Key Line | II |
| 20 | Watercolor | I |
| 21 | Watercolor | II |
| 22 | Vintage | I |
| 23 | Vintage | II |
| 24 | Vintage | III |
| 25 | Partial Color | I |
| 26 | Partial Color | II |
| 27 | Partial Color | III |
| 28 | Bleach Bypass | I |
| 29 | Bleach Bypass | II |
| 30 | Instant Film | — |

If the pack has fewer looks than a slot index, that slot keeps the **stock** ART effect. A missing or
invalid `LOOKS.BIN` restores stock ART behaviour everywhere.

Look names (up to 15 ASCII characters) are shown in the ART picker/menu; two-letter initials are used for the
small badge.

## 4. Color Creator slot map (up to 30)

> Color Creator is a **separate build** (`--ux color_creator`); the `v0.1.0` ART artifact does not include
> `feature_film_sims` and leaves Color Creator stock.

Select *Picture Mode → Color Creator*. The **Hue** value selects the look:

| Color Creator Hue | Look |
|---:|---|
| 0 | `LOOKS.BIN` look 0 |
| 1 | look 1 |
| … | … |
| 29 | look 29 |

Hue values at or above the number of looks in the file keep **stock** Color Creator behaviour. Vividness
and Highlight/Shadow remain camera controls.

> **Coming with the ART + Color Creator build (not yet released):** Color Creator becomes the *colour mode*.
> It applies the look's colour and tone (HSL, matrix, Blacks/Whites, base curve, split tone), and Vividness,
> Highlight and Shadow trim the selected look. Grain, halation, glow and Sharpness Off are applied in the ART
> rows only, so pick a look in Color Creator for the colour alone and in ART for the full film sim. Sharpness
> in Color Creator is the camera's own control.

The stock Color Creator wheel tint is bypassed when a Caduceus look is active **in the `--ux color_creator`
build** (the `cc_wb` hook lives in `feature_film_sims`, not in the ART release), so the look's own colour
matrix is not contaminated. Manual WB shift (A–B / G–M) is still applied.

## 5. Diagnostics

Put an empty file named `DEBUG.TXT` in `EM10MOD/`, take one shot, then read `EM10MOD/CADLOG.TXT`:

```
E140 C=000001FF M=0000F000 S=00000101 P=A1F96C80 N=00040004 A=00000003
```

| Field | Meaning |
|---|---|
| `C` | firmware-section copy bitmask (all 9 sections copied = `000001FF`) |
| `M` | SD mount state (`0000F000` = mounted) |
| `S` | `LOOKS.BIN` load state (`...0101` = loaded on try 1; `...08FF` = failed/missing) |
| `P` | heap pointer to the loaded pack |
| `N` | `n_looks` and format version (`00040004` = v4, 4 looks) |
| `A` | applied-look counter |

No `DEBUG.TXT` = zero SD writes. Delete `DEBUG.TXT` when finished.

## 6. Compatibility notes

- `LOOKS.BIN` must be **v3 or v4**. The v4 extension (matrix/curve) is what enables the colour matrix on
  this port; v3 files still provide HSL (+ tone in the v3 record).
- The file is validated (magic, header, count, size, extension CRC, main CRC) before use. Any failure is a
  silent stock fallback.
- Do not rename the folder: it must be `EM10MOD` at the card root.
- Same format, same panel, same share codes — please do not fork the format. See the upstream
  [`CONTROL_PANEL.md`](https://github.com/cakelesscoder/caduceus-ep7/blob/main/CONTROL_PANEL.md).
