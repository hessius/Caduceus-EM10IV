# AF area "Small" (`feature_small_target`, `--small-target`)

One focus point with about half the focus area of Single. Status: works on an E-M10 IV (`camera-tested` 2026-12-25 in the local build 0.5.2J,
reported by the user as a whole: "Tested on camera, looks good"). Dim light, C-AF, video and other lenses were not reported one by one.

## Use
Arrow pad (AF target screen), INFO, up / down to `[·]s`, INFO or OK. The dial that changes the area works too. The choice is kept
after switching off. All, Single and Group work and look as before.

## What E140 already has (`analysis/guess` from disassembly, partly run in om-emu)
E140 has no Small in its menus, but the rest is there: value 2 of setting 163, setting 1557 (small flag), property `0x9a41`, and
small sizes in the AF driver. Only the row in the list of allowed values is missing.

| | Single, Group | Small, stock driver | Small, this module |
|---|---|---|---|
| Focus window (640 x 480 units) | 47 x 33 | 34 x 34 (75%) | 26 x 26 (44%) |
| Evaluation window | 46 x 30 | 34 x 34 (84%) | 26 x 26 (49%) |

The evaluation window applies to lenses that report their data (Micro Four Thirds AF lenses). Other lenses get 72 x 72 whatever the area is.
If 26 x 26 turns out to hunt, 34 x 34 is the size the driver was written for: `WINDOW` in `patch.py`.

## Changes
- Setting 163: the validator record `0x604cf500` accepts 0..3.
- AF driver: three sizes, 34 to 26 (`0x606627a5`, `0x606627a7`, `0x60685cff`), and the drawn AF box (`0x60873709`..`0x60873720`).
- Screen tables with a row for value 4 (five points, not on E140): that row becomes the row of Small with the result of Single.
- Own pictures: icon `[·]s`, yellow box, corners, frame. Ids `0x7e10`..`0x7e13`, answered by a hook on `osd_bitmap_get`
  (`0x60d0c4ff`). Three hooks in the box drawing replace the picture of one target while setting 1557 is 1.
- Grid of the AF target screen: with Small, one dashed square (27 x 27) for every AF point instead of the lines, after the look of the
  E-M10 Mark II's screen (drawn anew, no data from that camera). The stock grids are pictures `0x14ac`..`0x14af` (viewfinder) and
  `0x14b0`..`0x14b4` (screen). The widget's drawing call at `0x60d4400e` goes to `st_grid`, which draws one strip of squares for
  every row. The camera does not draw the grid again when the area changes, so `st_refresh` marks it when the box changes to or from
  the box of Small.
- Code and pictures are in the Section 1 extension (about 9 KB), so no gate is needed.

## Limits
- The squares are up to one pixel off the middle of the yellow box in some shapes.
- The boxes are 29 x 29 pixels in every picture shape. In 3:2, 16:9, 21:9 and XPan the screen shows the area about 10% larger, so the real area
  is slightly larger than the box there.
- The larger box pictures `0x1a73`..`0x1a7a` are not replaced; the emulator never drew them on the screen or in the viewfinder.
- Going back to a firmware without this option while Small is chosen: the area shown there is Group and the small flag stays set
  until an area is chosen again. Choose another area before or after going back.

## Test
`node port/scripts/emu_harness/verify_small_target_emu.mjs`. The emulator has no autofocus; the case `area` runs the camera's own routines
from the setting to the size.

On a camera: focus on a small thing in front of a detailed background with Single and with Small, in good and in low light; S-AF, C-AF, touch AF,
video; try a second lens.
