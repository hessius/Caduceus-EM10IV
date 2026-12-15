# XPan / 21:9 strip cells drawn like the stock aspect icons: spec

**Status (2026-12-15): SPEC READY.** A prototype with exactly the bytes below was run in om-emu (`emulator-only`);
nothing here is camera-tested. Other statements are static analysis (`analysis/guess`) unless labelled.
Camera input (`camera-tested`, `v0.5.0-test-xpan2`): strip order/marker/title fixed; "XPan" text a few pixels too
wide; stock icons are filled boxes with inset text while ours are plain text.
om-emu reproduces exactly this picture (`emulator-only`, strip screenshot of the test-xpan2 recipe): the "n" of
XPan is clipped at the cell edge, stock cells are pale blue-grey boxes with black digits (42x26 visible box),
the selected stock cell is a larger (54x33) green gradient box with black digits; our text turns yellow-green.

## 1. Stock icon path

- Row 16 lists: A `0x6114c180`, B `0x6114c1bc`, entry `{u32 value, u16 kind 3, u16 RID, u32 cond}`.
  RIDs by value 1,3,2,9,4: A (50x38) `0x1dd 0x1dc 0x1de 0x1df 0x976`; B (64x48) `0x1d8 0x1d7 0x1d9 0x1db 0x975`.
- `label_by_value 0x60deaeca` copies kind + RID into the 74-B cell; `gui_set_icon 0x60e77623` (a0 widget,
  d0 image idx, d1 RID) calls **`osd_bitmap_get 0x60d0c4ff`** (d0 RID -> a0 = `*(0x61fc0e58) + 4*RID`, leaf, retf)
  and `0x60d444de` stores that **pointer to the record pointer** in the widget (`widget+172+4*idx`).
- Table base is a run-time heap/resource address (om-emu `0xa34e00dc`, set at `0x60e9f3ba`): a resource component
  loaded to DRAM, not part of 0x100, so its records cannot be replaced by a static edit.
- Draw `0x60d05896` (d0 x, d1 y, a0 canvas, a1 = pointer to record pointer) -> `0x60d05939` -> `0x60d05b55`
  (dispatch on fmt, JT `0x60f810f8`, index fmt-1, 1..27).
- Record (24 B): `{u16 fmt, u16 w, u16 h, u16 bpp 8, u16 flags, u16 0, u32 size, u32 data, u32 transparent}`.
  All ten aspect icons are fmt 14, 8 bpp, flags 0 (`emulator-only`, read from RAM); sizes 554..716 B (A),
  1178..1273 B (B). fmt 10 = PackBits rows; flags bit 0 = u16 row offsets (else u32).
- `art_ux` hooks the same draw (`osd_icon_hook`, camera-tested) and blits fmt-10 8 bpp records; it passes any a1
  outside the table (`a1 < table` or RID >= 0x1e00) to stock untouched.

## 2. Approach: PROVEN in om-emu (`emulator-only`)

New RIDs `0x7e00..0x7e03` resolved by a 29-B stub on `osd_bitmap_get` (site `0x60d0c509`, stock
`fca0580efc61` -> `dc rel32 cb`, resume `0x60d0c50f`) to static record pointers in Sec 6 ext; records are fmt 10,
8 bpp, flags 1. Row-16 entries for 6/7 become kind 3 (cond `0x61148f04`). Tested with a colour-ramp 64x48 and a
20x12 test record: strip draws both, selected/unselected switch correctly, records are centred in the cell by w/h.

**Trap:** every PackBits row must end with a `0x00` terminator. The blitter `0x60d05c6d` stops a row only on a
0 byte or past the clip edge; without it the next rows are drawn on and the OSD engine gets an out-of-bounds
rectangle (om-emu: `osd-engine ERROR GUARD`, then a UI fault).

Goal confirmed by the user (2026-12-15): both cells as filled boxes with inset text, stock size and style.

### Palette indices (`emulator-only`: ramp record screenshot vs stock icon RGB)

| Use | Index | RGB |
|---|---|---|
| A box / mid (AA) / dark (AA) | `0x16` / `0x17` / `0x18` | 193,205,219 / 135,144,153 / 74,79,83 |
| digits (A and B) | `0x10` | 0,0,0 |
| B gradient, top to bottom | `0x70 0x6f 0x6e 0x6d 0x66 0x5c 0x5d 0x65 0x67` | 209,241,106 ... 165,213,5 ... 190,224,77 |
| B mid (AA) | `0x5a` | 141,172,42 |
| transparent | `0x00` | - |

Do not use indices below 0x10: they are theme colours that change with the cell state (index 4 is pale grey in an
unselected cell, yellow-green in a selected one). Box geometry: see section 4 (measured
from screenshots; our boxes land on the same pixels as the stock ones).

## 3. Options compared

| Option | Verdict |
|---|---|
| (a) new RIDs + records in Sec 6 ext, small resolver stub | **Recommended.** 2,177 B, one 6-B hook, Sec 6 only, no gate. Looks like stock in both states |
| (b) extend `art_ux` `osd_icon_hook` | Same pixel data plus coupling to art_ux; the RID must still resolve to a valid pointer first. The C3D atlas (`feature_art_atlas`) is live-view GL sprites, not this path |
| (c) unused stock icon | None found: the aspect RIDs seen cover only the stock ratios (no exhaustive picture search was made) |
| (d) kind-5 text, shorter string | Fixes only the overflow; text cells have no box. No inverted text style was looked for, since (a) works |

## 4. Implementation spec (module `feature_aspect_pano`)

### Hook (Sec 6 site -> Sec 6 ext, no section gate)

| Item | Value |
|---|---|
| Site | `0x60d0c509` in `osd_bitmap_get 0x60d0c4ff` |
| Stock bytes | `fc a0 58 0e fc 61` (`mov (0x61fc0e58),a0`) |
| New bytes | `jmp stub; nop` = `dc eb f4 51 00 cb` for a stub at `0x6122b9f4` |
| Resume | `0x60d0c50f` (`exthu d0; asl2 d0; add d0,a0; retf [],0`) |
| Live on entry | d0 = RID, d1 = zero-extended RID, nonzero. The stub writes only a0; no stack, no MDR |

```
stub:  mov  (0x61fc0e58), a0        /* displaced */
       cmp  0x7e00, d1
       bcs  1f                      /* unsigned lower */
       cmp  0x7e03, d1
       bhi  1f
       mov  PTRS - 0x7e00*4, a0     /* the resume adds RID*4 */
1:     jmp  0x60d0c50f
```

29 B, prototype bytes `fca0580efc61 fac9007e c40e fac9037e c508 fcdc14c22061 dc030baeff` (PTRS `0x6122ba14`).
`osd_icon_hook` of art_ux sees a1 = PTRS + 4*i, which is below the table base in om-emu, and passes it to stock.
On camera the base is unknown, but any base at least 0x7800 B away from PTRS also gives the stock path.

### Row-16 lists (existing data, same size)

In A' (`0x6122b808`) and B' (`0x6122b85c`) replace the two kind-5 entries (index 5 and 6):

- A': `{6, 3, 0x7e00, 0x61148f04}`, `{7, 3, 0x7e01, 0x61148f04}`
- B': `{6, 3, 0x7e02, 0x61148f04}`, `{7, 3, 0x7e03, 0x61148f04}`

The strings "XPan"/"21:9" become unused (10 B; the prototype left them in place).

### Data layout (all Sec 6 ext, 2,177 B with the stub)

| Address | Bytes | Content |
|---|---|---|
| `0x61227c00` | 344 | four u16 row-offset tables: A6 (38), A7 (38), B6 (48), B7 (48 rows) |
| `0x61227d58..0x61227ffd` | 677 | row bodies, pool part 1 |
| `0x6122b9f4` | 29 | stub (module window, right after the current data) |
| `0x6122ba14` | 16 | PTRS: four u32 -> the headers, order A6, A7, B6, B7 |
| `0x6122ba24` | 96 | four 24-B headers |
| `0x6122ba84..0x6122bbfd` | 377 | row bodies, pool part 2 |
| `0x6122bcb0..0x6122bf2e` | 638 | row bodies, pool part 3 |

- Windows `0x61227c00..0x61228000` and `0x6122bcb0..0x6122c000` are listed FREE by `fw.py space`; reserve them in
  the layout tooling. They are outside `0x61225000..0x61227000` (layout v2). Remaining free after this: 210 B at
  `0x6122bf2e` and 496 B at `0x61227610`.
- Header: `{u16 10, u16 w, u16 h, u16 8, u16 1, u16 0, u32 size, u32 table address, u32 0}`.
- Row offset = row body address - that icon's table address, u16. So the bodies may sit in any window above the
  tables (< 64 KB), and identical rows are stored once across all four icons.
- `size` (header +12): the prototype stored table + bodies of the icon; the draw path read here does not use it.

### Bitmap source and encoder (reproducible)

Commit the text bands below as `tiles.txt` in the module; the builder adds the box. Band `[A6]` = normal XPan,
`[A7]` = normal 21:9, `[B6]`/`[B7]` = selected. `#` = digit (index `0x10`), `.` = box.

| | Record | Box x, y, w, h | Text band starts at box row |
|---|---|---|---|
| A | 50x38 | 4, 6, 42, 26 | 5 (17 rows) |
| B | 64x48 | 5, 8, 54, 33 | 6 (21 rows) |

1. Pixel = 0 outside the box and at its four corner pixels; box colour A = `0x16`; B by box row: 0-2 `0x70`,
   3-4 `0x6f`, 5-7 `0x6e`, 8-11 `0x6d`, 12-15 `0x66`, 16-21 `0x5c`, 22-26 `0x5d`, 27-28 `0x65`, 29-32 `0x67`.
2. Row body: drop trailing zeros, PackBits, then `0x00`. Run = `0x80|n, value` (n 1..127), literal = `n, n bytes`.
   The prototype uses a run for >= 3 equal pixels, or for 2 when no literal is open. An empty row is just `0x00`.
3. Unique bodies sorted by (length descending, bytes), first fit into pool parts 1, 2, 3. Total bodies 1,692 B.

Build asserts: text inside the box, every body ends in `0x00`, each row decodes to <= w pixels, offsets < 0x10000,
all windows `ff` before writing.

```
[A6]
...##....###..#####.......................
..####...###..######......................
...###..###...#######.....................
...###..###...###..###....................
....######....###..###....................
....######....###..###....###....#####....
.....####.....###..###...#####...######...
.....####.....###..###....#####..#######..
.....####.....#######.....#####..###.###..
.....####.....#######....######..###.###..
.....####.....######....#######..###.###..
....######....###.......###.###..###.###..
....######....###.......###.###..###.###..
...###..###...###.......###.###..###.###..
...###..###...###.......#######..###.###..
...###...###..###........######..###.###..
..###....###..###.........#####..###.###..
[A7]
......###.........###............###......
....######.......####...........#####.....
....#######.....#####..........#######....
...####.####....#####...###...####.####...
....##...###......###...###...###...###...
.........###......###...###...###...###...
.........###......###.........###...###...
.........###......###.........###...###...
........###.......###..........########...
.......####.......###..........########...
.......###........###...........#######...
......###.........###..............####...
.....####.........###...###........###....
....####..........###...###.......####....
...#########......###...###.....#####.....
...#########......###...........#####.....
...#########......###...........###.......
[B6]
...###.....###...#######..............................
..#####....####..#########............................
...####...####...#########............................
...####...####...##########...........................
....####.####....####...###...........................
....#########....####...####..........................
.....#######.....####...####......##......######......
.....#######.....####...####....######....########....
......######.....####...####....#######...#########...
......#####......####...###.....########..##########..
......#####......##########......#######..####..####..
......#####......#########......########..####..####..
......######.....#########.....#########..####..####..
.....#######.....#######......##########..####..####..
.....#######.....####.........####..####..####..####..
....#########....####.........####..####..####..####..
....####.####....####.........####..####..####..####..
...####...####...####.........##########..####..####..
...####...####...####..........#########..####..####..
..#####...#####..####...........########..####..####..
...###.....###...####............#######..####..####..
[B7]
.......####............####................####.......
.....########..........####..............########.....
....##########......#######..............########.....
....##########......#######.............##########....
....####..#####.....#######....####....#####..#####...
....###....####........####....####....####....####...
.....#.....####........####....####....####....####...
...........####........####....####....####....####...
...........####........####............####....####...
..........#####........####............#####..#####...
.........#####.........####.............###########...
.........####..........####.............###########...
........#####..........####..............##########...
.......#####...........####...............#########...
......#####............####...................####....
......####.............####....####...........####....
.....#####.............####....####..........#####....
...############........####....####.......#######.....
...############........####....####.......######......
...############........####...............#####.......
...############........####...............####........
```

### Checks

`emulator-only`, test-xpan2 recipe plus these edits, real SCP strip:
- All seven values step correctly, no engine error or UI fault; normal and selected tiles swap as for stock icons.
- Visible box on screen is identical to stock: A x 12..53, y 13..38; B x 6..59, y 10..42 (cell-relative).
- No text overflow in either state. The stock text has light anti-aliasing; ours has none (adding it costs about
  280 B and leaves almost no room).

`verify_xpan_emu.mjs` needs: the ext window assert extended to the two extra windows; cells 5/6 expected as type 3
with `0x7e00/0x7e01` (normal) or `0x7e02/0x7e03` (selected); a stub test (RIDs 0x1dd, 0x1dff, 0x7dff, 0x7e04 equal
to base, 0x7e00..0x7e03 -> PTRS + 4*i, d1 kept). `highlighted()` should still work, since the box is green.

Camera-only: the CLUT on the real panel and the real OSD engine. Risk is moderate to low: fmt 10 / 8 bpp / u16
offsets through the same blitter is camera-tested by art_ux, but from a stack buffer, not from Sec 6 ext.

## 5. Other aspect icons (note only, not traced)

- **Live Control list** (record `0x6115bbfc`, lists A'/B' in the module data) uses the same stock RIDs
  (`0x1dd..` / `0x1d8..`, stock lists `0x6115a9b4` / `0x6115a9f0`). Our type-4 text entries there could become kind 3
  with RIDs `0x7e00..0x7e03` and cond `0x61159150` at 0 extra bytes. Not tested.
- **Current-value tile in the LV SCP column** and the **info-display icon**: smaller icons, need their own records
  (a 44x32 tile would be roughly 400-450 B each, an estimate) and their value->RID site, which was not found.
  The resolver stub only needs a higher upper bound. Leads: RIDs `0x1da` and `0x977` are 44x32 records;
  `0x61204014` holds a `{RID, 3}` list `0x1d8..0x1de` (its user was not identified).

## Next steps (implementer)

1. Add `tiles.txt`, encoder, stub, hook and lists to `feature_aspect_pano`; reserve the two windows.
2. Update `verify_xpan_emu.mjs`; take strip screenshots for values 1, 6, 7.
3. Optional: Live Control entries (section 5). Then a camera-test tag.

## Symbols to add

| Addr | Name | Kind | Status | Notes |
|---|---|---|---|---|
| `0x60d0c4ff` | osd_bitmap_get | func | emulator-only | d0 RID -> a0 = `*(0x61fc0e58)+4*RID`; RID 0 -> 0; leaf, retf; clobbers d0, d1 |
| `0x60d0c509` | osd_bitmap_get_hook | hook | emulator-only | 6 B `fca0580efc61`, resume `0x60d0c50f` |
| `0x60d444de` | widget_set_image_ptr | func | analysis/guess | a0 widget, d0 idx, a1 record-pointer address -> widget+172+4*idx |
| `0x60d05b55` | osd_icon_blit_dispatch | func | analysis/guess | fmt 1..27 through JT `0x60f810f8` |
| `0x60d05c6d` | osd_icon_blit_packbits | func | emulator-only | fmt 1/5/10/14 target; row ends on 0 or past the clip edge |
| `0x60f810f8` | osd_icon_fmt_jt | table | analysis/guess | 27 x u32, index fmt-1 |
| `0x6114c180` / `0x6114c1bc` | lv_aspect_icons_a / _b | table | emulator-only | 5 x 12 B, RIDs for values 1,3,2,9,4 |
