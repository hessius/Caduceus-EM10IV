# Lens correction button (`feature_lens_corr`, `--lens-corr`)

Status: works on an E-M10 IV (`camera-tested` 2026-12-23 in a local test build, reported by the user as a whole, not step by step). Not in a release. The same idea works on the E-M10 II (camera-tested there with the
DJI 15mm F1.7); every address below was found and checked again on E140.

Custom Menu B > Button Function > a button (AEL/AFL, magnifier, movie button, arrow buttons, or L-Fn on lenses that have it) > **Lens Corr.**
(just before Off; with `--screenshot` built in, **Screenshot** comes between them on the buttons that offer it). Each press in live view turns the corrections off or on
again, for every lens. They are on at every start. While they are off, live view shows **LENS CORR OFF** at the top left, on the monitor and
in the viewfinder; not in movie mode, menus, playback or photos.

Off means: no distortion correction in live view, no distortion or colour fringe correction in photos and in-camera raw development.
Not changed: lens-dependent sharpening, Shading Comp. (own menu setting), the correction data in the EXIF and raw file (a raw program may
still correct the picture), and the button functions of movie mode, which have their own lists.

## With `feature_btn_fn` (0.5.2)

That module gives AEL/AFL, magnifier, movie button, Delete and SCP lists and name tables of its own. It adds Lens Corr. to all five (and
Screenshot to the first three), with our texts; this module then leaves those five lists alone. Lens Corr. on Delete and SCP works in still live
view; in movie standby, playback and menus the two buttons keep their normal job. `emulator-only`:
`node port/scripts/emu_harness/verify_button_mix_emu.mjs`.

## Where the corrections come from (`analysis/guess`, routines called in om-emu)

| What | Where |
|---|---|
| Lens record | `0x601f23d8(0)`; LensProperties at `+1088`, sizes at `+1135`, the lens's distortion data at `+4312` |
| Live view and coordinates | `0x601f8ac1` (d0 what, a0 request, a1 answer: 6 coefficients + scale) -> d0 valid. Five callers: the live view frame data `0x601f63cb` and four coordinate routines `0x601f8648`, `0x601f8697`, `0x601f8715`, `0x601f87b1` |
| Shot record | `+6294` flags (bits 0-2 = 3 distortion, bit 5 colour fringes), `+6368` distortion, `+6388` fringes, `+6440` sharpness; written by `0x600f1287`, which uses `0x601f8bba` (left stock) |
| Photo, raw development | `0x603f8015` copies them to the developer's input: on/off bytes `+104` distortion, `+105` fringes, `+106` sharpness. Its three callers are `0x603f0aa6`, `0x603f6319`, `0x603f83d1` |

## Hooks

| Site | Section | Off does |
|---|---|---|
| `0x601f8b21` `c805cc9200` -> `lc_live` | 1 | The routine has already filled in "no change" (0, scale 1.0) and knows the data is valid: return that. It must stay **valid**: on the E-M10 II "not valid" blanked live view |
| `0x603f802a` `f042f8e007` -> `lc_dist` | 2 | same path as a lens without distortion data |
| `0x603f809b` `f042f8e020` -> `lc_ca` | 2 | same path as a lens without fringe data |
| `0x60f34f3c` (button action switch, action 28) -> `lc_btn` | 6 | flips the switch |

- Switch: byte `0xa2682cd8`, 0 = stock, 1 = off. It lies in the alignment gap below the lens context buffer (`0xa2682d00`), after the 16 bytes of
  `feature_panapring`, inside the main `.bss` that is cleared at every start.
- Code: Sec 1 tail `0x60210768..0x602107b0` (72 B, between panapring and `.hlc_ztab`); button code and texts in the Sec 6 relocation window.

## The menu entry

E140 has a button function nobody can choose: **285 / TFT_BACKLIGHT / action 28**. It is in the dispatch table (`0x60f25af0`), both option lists
(`0x6119d3b0`, `0x611a9fe8`) and the help lists (`0x611b86fc`, `0x611b89cc`), but in no list of allowed values. The module gives it new texts and a new
action, so no table has to grow. The permission checks of action 28 stay stock (among others: no lens error, no picture being taken).

Value lists: the lists of settings 571, 573, 572, 1266, 54 and 55 hold the same 28 values, one copy each, at `0x604cd5c4..0x604cd714`. One longer
copy now serves all six; the room of the others holds the longer lists of 47 (AEL/AFL), 49 (magnifier), 48 (movie button), 56 (L-Fn), 51 and
53 (arrows) (162 of 336 B used). With `feature_screenshot` this module writes the lists for both ([screenshot.md](screenshot.md)).
With `feature_btn_fn` (v0.5.2) that module owns the lists and picker tables of 47, 49, 48, 572 and 573: there 572 / 573 are the Delete and SCP
buttons, with the movie button's choices, and get Lens Corr. too. In Video mode Delete and SCP stay stock.

## The sign

Drawn by `feature_border` (needed) on live view widget 29, which it already uses for its preview ([photo_borders_lv.md](photo_borders_lv.md)): tag bit `0x80` = sign,
level 7 = no border. The drawing routine is `sign.s`, placed in the Section 1 extension when the build has it. Letters are filled rectangles, 162 x 22 at (100, 50). Builds without this module are byte-identical to before.

## Checked in om-emu

`node port/scripts/emu_harness/verify_lens_corr_emu.mjs` (about 20 s): 9 button settings, movie button / magnifier / right / down, value lists against stock, photo data and
live view routines with made-up data (on = stock), focus point positions, sign against stock screens on both displays, sign with border.

## To check on a camera

The emulator has no lens corrections, so none of this is known yet:

1. DJI 15mm F1.7 (it sends its own distortion data on the E-M10 II): live view stays on when switched off, and a straight line near the edge bends.
2. The sign comes and goes with the press, on the monitor and in the viewfinder.
3. JPEG with and without; raw development in the camera; a movie; focus points near the edge; a burst.
4. After switching off and on: corrections are on again.
