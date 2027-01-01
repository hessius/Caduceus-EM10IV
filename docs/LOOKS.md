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
3. Export `LOOKS.BIN` with the **E-M10 IV** target (upstream ep7#96/#111, merged 2026-12). Per-look grain is not
   exported (written as 0), and black-and-white export is not yet tried on the camera.
4. Copy it to `EM10MOD/LOOKS.BIN` on the card (create `EM10MOD/` at the card root if needed).
5. Reboot the camera (looks auto-load on boot).

The build includes a 32-look starter pack (`Portra 400`, `Ektar 100`, `Gold 200` and more) in
`dist/<version>/EM10MOD/LOOKS.BIN`. Replace it with your own pack whenever you like.

The starter pack's **Aerochrome** look imitates Kodak's colour infrared film: it swaps red and green, so foliage
turns magenta-red. The recipe comes from caduceus-om3. For the full effect set white balance A-B towards blue
(about -5 to -7) on the camera, because a look does not carry a WB shift. It needs the wide colour mix in this
firmware, so do not use this `LOOKS.BIN` with older builds. The look is `camera-tested`, also with its
Highlights, Midtones and Shadows applied.

A pack can contain **1–32** looks. A **31-look pack** has been camera-tested on the ART implementation and
on the latest Color Creator build (the pack loads and its looks apply); the 32-look pack remains
emulator-verified. Color Creator exposes up to 30 look positions via its Hue wheel, while ART has 31 slots.

## 2. What a look carries

| Field | Applied on E-M10 IV | Notes |
|---|---|---|
| 12-sector Hue / Lightness / Saturation | ✅ | full `color_selector` → `color_builder` path. v0.5.3 and older turn Hue the wrong way; fixed from v0.5.4 ([details and what to do with your own looks](../port/docs/hue_direction.md)) |
| Blacks / Whites tone | ✅ | 256-entry u16 tone LUT remap |
| v4 colour matrix (6 values) | ✅ | `N = L * M` on the stock CCM |
| Base curve (`v4` +0) | ✅ | since v0.3.0 |
| Highlights / Midtones / Shadows | ✅ | from v0.5.3 (`camera-tested`). v0.5.2 and older keep them in the file but don't apply them (`analysis/guess`, from the code), so most looks appear a little different after the update |
| Split tone (shadow and highlight tint) | ✅ | since v0.3.0 |
| Grain, halation, glow, clarity | ✅ | Art menu only, photos only |
| Vignette, stock art effect | ❌ | not implemented on this port |
| Monochrome class/tint | ❌ | black-and-white looks use the saturation settings instead |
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

Select *Picture Mode → Color Creator*. The **Hue** value selects the look:

| Color Creator Hue | Look |
|---:|---|
| 0 | `LOOKS.BIN` look 0 |
| 1 | look 1 |
| … | … |
| 29 | look 29 |

Hue values at or above the number of looks in the file keep **stock** Color Creator behaviour.

> Color Creator is the *colour mode* (since v0.4.1; builds made with `--art-only` leave it stock). It applies the look's colour and tone (HSL, matrix, Blacks/Whites, base curve, split tone), and Vividness,
> Highlight and Shadow trim the selected look. Grain, halation, glow and Sharpness Off are applied in the ART
> rows only, so pick a look in Color Creator for the colour alone and in ART for the full film sim. Sharpness
> in Color Creator is the camera's own control. In v0.5.0+, Color Creator shows `Color: <name>` in the Picture
> Mode list and `C:<name>` in the Super Control Panel so it stays clearly distinct from ART slot 0.

The stock Color Creator wheel tint is bypassed when a Caduceus look is active, so it does not change the look's own
colours. Manual WB shift (A–B / G–M) is still applied.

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
- Since v0.5.0, photos shot with an active ART or Color Creator look record the look's name in EXIF
  `ImageDescription` (`0x010E`) and `Caduceus <name>` in `UserComment` (`0x9286`) on both JPEG and ORF files.
  Unassigned slots and stock Picture Modes keep stock EXIF tags.
- Same format, same panel, same share codes — please do not fork the format. See the upstream
  [`CONTROL_PANEL.md`](https://github.com/cakelesscoder/caduceus-ep7/blob/main/CONTROL_PANEL.md).
