# Live Info: focus distance, depth of field, focus meter (`feature_live_info`, `--live-info`)

Off by default. Test builds, made locally (not in the repository) and run on an E-M10 IV by their owner:

| Build | Result |
|---|---|
| `v0.9.1-live-info`, 2027-01-01 (`camera-tested`) | FD 24.5cm, DoF 9mm shown. Bar: moves in S-AF without a half-press and in C-AF, falls to one cell when blurred, usually 8 and at most 9 cells, never green. During a half-press in S-AF it did not change until the release. In MF it goes out after 3 to 4 s. Extra line once: `F02 c56 m59 k174` |
| `v0.9.2-live-info`, 2027-01-01 (`camera-tested`) | Ten green cells for a sharp subject. MF: the bar stays on and follows, the ring focuses normally; pictures, playback and video seem to work. S-AF half-press: 3 or 4 cells while held, and moving the camera changes nothing |
| `v0.9.3-live-info`, 2027-01-01 (`camera-tested`) | S-AF: green once focused with the button held, below green where it cannot focus. C-AF: 2 to 4 cells while half-pressed, ten after the release. Values of an S-AF run + 4.5 (log2), taken from the 3 or 4 cells above; the E-M10 II version has such an offset too (1.5) |
| `v0.9.4-live-info`, 2027-01-01 (`camera-tested`) | No extra line. C-AF as in 0.9.3: the correction looked for order `0x1200` only |
| `v0.9.5-live-info`, 2027-01-01 (`camera-tested`) | Works, the owner's word for the build as a whole. The correction for every order except live view `0x1700` and video `0x1400`, so also `0x1202`, which C-AF starts too |

Port of the "Live Info" of the E-M10 II (`feature_osd`) without its battery percentage. The method comes from fovea (MIT; credit in
NOTICE, licence in `LICENSE.fovea`). No E120 address is used: those of the E-M10 II served only to find the same routine here.

## Use
Give a button the function "Live Info" (Custom Menu B, Button Function). Each press turns it on or off; the choice is kept after
switching off. In live view for photos, at the left (x 100, y 233 to 289), on the monitor and in the viewfinder:

| | |
|---|---|
| FD | distance the lens is focused on, as the lens reports it. Nothing without a lens that reports it |
| DoF | depth of field for that distance, focal length and the aperture of the photo; circle of confusion 0.015 mm |
| Bar | sharpness at the AF point (the sharpest point with area All). Green = all ten cells, yellow = best of the last 1.5 s |

Not shown with the information screen that has only the picture, in video, menus and playback.

**S-AF:** before a press the bar follows the camera's live view measuring. During a half-press it follows the focusing run; when that is
over the lens goes to the sharpest place it passed, and the bar shows the value of that place until the button is let go (20 s at most).
**C-AF:** follows all the time. **MF:** the camera does not measure by itself; Live Info asks it to (below). Otherwise the bar stays 3 s
after the last picture.

## Found on E140
| What | Where | Why it is believed |
|---|---|---|
| Focus distance in mm | `0x601fdd6d`, entered with `call ..,[],4`, no arguments -> d0; `0xffffffff` = infinity, limit applied there | reads lens record +12 (record = `0x601f23d8(0)`, 0 without a lens). The lens status parser stores it at `0x601f5b1e..0x601f5b31`: u16 x 5, 65535 -> -1. Without a lens the getter falls back to `0x601f2452(0)` +8: check the record first |
| Lens there | `0x601f23d8(0)` (`[d2],8`) -> a0, 0 = none | same record as `feature_lens_corr` |
| Focal length in mm | `0x600f94d9`, `call ..,[],4` -> d0 | 28 of 33 code windows equal the E120 routine, same order; starts with the same lens record test |
| AF state | pointer `(0xa2786fc0)`: +6 mode (0 S-AF, 1 MF, 2 C-AF), +8 movie | `v0.5.2_halfpress_ghidra.md` |
| Contrast driver | unit pointer `(0x621f33a4)`, attach `0x6012b986`, frame walk `0x6012b9b9`, request `0x60128835` (type 7 of `0x601287cc`), registers `0x9b300000` | same shape as E120 |
| Kernel calls, screen | `feature_screenshot` (task, sleep, wait, wake, lock, flush); `feature_border` + `feature_lens_corr/sign.s` draw a sign in live view | the sign works on the camera (`camera-tested`, lens_correction.md); reuse for the text is an idea |

## Different from the E-M10 II: do not carry over
- The client's setting is larger: results at +480 (228 bytes), on E120 +0x18C. The error event is 0x400, on E120 0x200. The request layout is not read yet.
- The autofocus statistics code is a different one (Sec 4, about `0x6065..0x606d`). Grid size, buffers and the area of each focus point are not found.
  Leads: log texts "AF(1) AF(2) AF(3)" (used at `0x60665a7b`), "HPF1 .. Y SATU" (`0x60671f4c`, `0x60677a17`), `afval_raw_hpf1` (`0x60687b35`, a parameter block).

## The autofocus's numbers (`analysis/guess`, disassembly)
| What | Where |
|---|---|
| Record of the autofocus | pointer `0x622C3ECC` (getter `0x606bacef`), alive while its first word is `0xDEADBEEF`. 0 in om-emu, which has no autofocus |
| Its copy of the numbers | record +44: 11 x 11 areas, u32 each, 544 bytes for each of the filters HPF1, HPF2, HPF3; written by `0x60688f56` after each picture it evaluates. Live Info reads HPF3 |
| AF point, area | properties `0x88B2` (0..120, 11 a row, 60 = centre) and `0x84D1` (2 = All): seen changing in om-emu |
| State of the contrast part | `0x622C0010`: 0 idle, 1 starting, 2 running, 3 / 4 stopping |
| Its request | `0x622C0014` (168 bytes, type 7): +32 setting, +64 done, +92 frame callback, +136 events `0x403`; sent with `0x601e7484` (`[d2,d3,a2],32`), cleared by `0x601e746c` |
| Its setting | `0x622C00BC`, 708 bytes; 0 = let go at the next frame, `0xFFFF` = endless |
| Where the hardware writes | 4 buffers in turn, 8 addresses each at `0x622C04E4`: 704 bytes (11 rows of 16) for each filter; +0..3 and +16..28 |
| Time in microseconds | `0x60022319` (`[],4`), 30 bits |

| One picture evaluated | the only call of `0x60688f56` is at `0x606884a6`; `0x60688e13` has just copied the picture's columns and rows to `0xA2786D78` / `7A` |
| How the areas lie | pointer `0x622BFFC8` to one of 13 records from `0x6071F42C` (48 bytes, u16: 6 columns, 7 rows, 9 and 10 area size): 11 x 11 (one a point), 12 x 12 (half a step off, so that four meet in a point; lower areas) or a single one |
| Order the autofocus works on | record +4 -> u16: `0x1100` S-AF, `0x1200` C-AF, `0x1700` live view. `0x1700` is started by `lv_start`, `lv_update`, `mode_update` (`0x606d2dfa`, order, 0) in S-AF and C-AF, not in MF, and ended by `0x606d3890`(1) |
| The autofocus's task | takes messages at `0x606bba21` (queue `(0x60040D70)`, {answer to, -, number, parameter}), table `0x60728064`, number 0x903 `z_af_test` only logs. State block `(0xA2786FC0)`: +13 step (1 = nothing pressed), +17 live view runs, +24 order |

Likely cause of the bar that stood still during a half-press (guess): the focusing run measures with another grid than 11 x 11, so that the
number at the AF point's place in the copy stayed the old one.

Scale: cells = (log2 - 11) x 10 / 6.25, chosen so that what gave 8 cells in 0.9.1 (17.0 to 17.8) gives ten. Numbers of other area sizes are
converted by the size. Not known: whether a focusing run's numbers then compare with those before the press.

## Checked in om-emu on the stock firmware (`emulator-only`)
- Aperture: property `0xA03A`, APEX x 256 (1276 while the screen showed F5.6); it moves with the exposure (1020 after a program shift).
- Focal length routine gives 25, focus distance routine 8000 (mm) for the emulator's lens.
- Information screen: property `0x8321`; 0 = picture only, 1 / 17 / 18 = the others. Live Info hides at 0.
- The lens parser stores the raw distance at `0x601F5B1E` and five times that at `0x601F5B31`: one wrong read is possible, hence the filter (disassembly).
- RAM `0xA2794890` (64 bytes): 0 after the start, not written by `probe_ram_bytes.mjs`; no direct address of `0xA2794800..F2` in the image. Bursts, video and Wi-Fi not covered.

## How it works
- **Three hooks in the autofocus** (Section 4, code in the Section 1 extension, which loads earlier): `0x606884a6` runs the stock evaluation, then
  `li_scan` notes the picture's value and the best of an S-AF run. `0x606bba69` and `0x606bbf3f` are before and after each message of its task.
- **MF:** with Live Info on, `li_tick` sends message 0x903 with parameter 1; after it `li_after` starts order `0x1700`, as the camera does in S-AF.
  Every other message except the focus ring's two ends it first, so half-press, release and video find the autofocus idle, as in the stock
  firmware; then `li_tick` asks again. Four tries without a picture, then no more until Live Info or the focus mode is switched.
  Nothing of this runs in S-AF and C-AF. Not known: whether the ring and the order get along on a camera.
- **Screen:** `lv_bdr_build` of `feature_border` runs about 5 times a second (om-emu) and calls
  `li_tick`; `lv_bdr_draw` calls `li_paint` (the route of the Lens Corr. sign).
- **Redraw:** tag `0xB007` when nothing else is shown; bit `0x400` flips with every change. `lv_bdr_bind` accepts that bit and clears it
  before it stores the tag.
- **Letters:** drawn from lines by `font.py`, as three layers of rectangles (outline, edge, ink).
- **Switch:** button value `0x7C0F`, property `0xF5F1` index 18 (only 1 = on). Name and help are the last two of the 32 text ids.
- **Room:** about 4 KB in the Section 1 extension, state and message 64 bytes at `0xA2794890`. All reserved in `reservations.json`.
- A build without the option is byte for byte the same as before (compared for `caduceus_both_full_ux_high_res`).

## Test
`node port/scripts/emu_harness/verify_live_info_emu.mjs`. The focus distance and the autofocus's numbers are made up there.

`regen.sh GCC` makes `live_info.gen.s` from `live_info.c`. With `-DLI_DIAG` one more line shows `F` state of the contrast part, `c` pictures,
`m` grid (columns, rows), `k` level x 10 (log2), `D` best level of the S-AF run (`o` outside a run). The test builds 0.9.1 to 0.9.3 have that line. om-emu has no autofocus: the hooks' code is called with made-up data, the hooks themselves never run there.

## Open
1. S-AF+MF and pictures while the bar runs in C-AF: not tried on purpose.
2. The dev check "every option" has no room for Live Info (3.7 KB short); the builder refuses that combination.
3. Video: not shown.
