# SCP current-value aspect tile and live-view aspect icon for XPan / 21:9: spec

**Status (2026-12-15): SPEC READY for an implementer.** A prototype with exactly the bytes below ran in om-emu on top of the
`v0.5.0-test-v2` recipe. Labels: `[emu]` = `emulator-only`, `[static]` = `analysis/guess`. Nothing here is camera-tested except the
symptom: with XPan active the Super Control Panel (SCP) tile shows "4:3" (`camera-tested`, `v0.5.0-test-v2`).

## 1. Why 4:3 is shown

Path for the SCP tile [static, values checked in om-emu]:

1. `0x60df93e6..0x60df9402` reads sid 270 and looks the value up with `0x60deae96` (d0 value, a1 table, d1 count, (12,sp) -> u16 out)
   in table `0x61152fc8`, 6 x `{u32 value, u32 state}`: 1:2, 3:6, 2:3, 4:5, 9:4, 10:7. **Values 6/7 miss and the state stays 0.**
   A twin writer at `0x60dff758` uses the identical table `0x61156018`; it was never hit in om-emu.
2. `0x60da4e62..0x60da4e6e` calls `gui_select_icon 0x60e775f9` with image index u8(state - 2), so 0xfe for 6/7.
3. `gui_select_icon` ignores an index >= the image count. The widget keeps image 0 of a newly opened SCP, which is 4:3.
   (If the aspect changes while the SCP is open, the previous tile stays [emu].)

| Aspect (value) | state | image idx | RID |
|---|---|---|---|
| 4:3 (1) | 2 | 0 | `0x16ef` |
| 3:2 (2) | 3 | 1 | `0x16ee` |
| 3:4 (9) | 4 | 2 | `0x16ed` |
| 1:1 (4) | 5 | 3 | `0x16ec` |
| 16:9 (3) | 6 | 4 | `0x16eb` |

- Image list `0x61087ef4`, 16 B per image `{ffff0000, 7, 7, u32 RID}`. Widget record at `0x6108b2c0`:
  `{u8 2, u8 count, u16 0, u32 list, u32 styles}`.
- **Trap: `styles` is not the end of the list.** It points to a u16 array with one entry per image (stock: zeros). With 7 images it must
  point to at least 14 zero bytes. Pointing it at `0xff` or at unrelated data made om-emu fault at `0x60d0d86b` / `0x60d0765b`. [emu]
- Records are 106x31, 8 bpp, fmt 14 (compressed). The visible box is 54x27 (66x27 for 16:9), record rows 2..28. [emu]
- One record per aspect covers both states; the palette changes with the cell [emu]:

| Use | Index | Normal | Highlighted |
|---|---|---|---|
| box | `0x16` | ffffff | 141a00 |
| AA 2/3 box | `0x17` | aaaaaa | 455400 |
| AA 1/3 box, corners | `0x18` | 555555 | 8dab00 |
| digits (cut out) | 0 | cell background | cell background |

- Greyed state: the two writers set only style 1 (normal) or 2 (cursor on the tile). No grey style for this tile was found or seen.

## 2. Live-view aspect icon (right column of the info display)

Separate widget, and it can reuse the strip records `0x7e00` / `0x7e01` (50x38) with no new pixels. [emu]

- Lookup `0x60e24eec..0x60e24f89` with `0x60deaeb0` (u8 out), table `0x6116efbc`: 1:2, 2:4, 9:6, 4:5, 3:3. A second case starts at entry 1
  (`0x6116efc4`, count 4). 6/7 miss, so the state is 0 and the icon is hidden.
- Stock shows the icon at 4:3 too (state 2, image 0): the 4:3 live-view icon area is pixel-identical in unpatched stock, the `v0.5.0-test-v2` recipe and the xpan-tile build [emu]. Only a miss (state 0) hides it.
- Draw `0x60d994e1`: state byte (a0 + 1945), 0 = hidden, else a compare chain gives the image index. List `0x610744b0`
  (`0x1dd 0x1de 0x1df 0x1dc 0x976`), widget record `0x610779c4`.
- The same two counts also serve a second table, `0x6116efe4`. With the larger counts it reads up to two more entries
  (`{3,0x1a}`, `{0x101,0xb}`). Neither matches a new value (3 already matched earlier), so that table stays stock.

## 3. Fix

All code and data sites are in Sec 6 and the new data is in the Sec 6 extension: **no section gate, no new hook** (the existing
`osd_bitmap_get` stub only gets a higher limit and a new pointer base).

### 3.1 Window

**`0x61229600..0x61229e00`** (2,048 B, 1,916 used). It is the unused rest of the `feature_min_ss` reservation: that block ends at `0x612295c4`, but
`0x61229000..0x6122a000` is reserved. Needed changes: `DATA_LIMIT` in `feature_min_ss/patch.py` to `0x61229600`; add the window to `EXT_WINDOWS`
(aspect module), `SEC6_EXT_WINDOWS` (`module_layout.py`), the `fw.py` map, `FACTS.md`, and the window assert in `verify_xpan_emu.mjs`.

- No v0.5.0 recipe writes there. After boot, live view and SCP the whole extension still equals the written data. [emu]
- It does not touch layout v2 (`0x61225000..0x61227000`), rs_probe or art_ux.
- The windows `fw.py space` calls free do not work: `0x6122bf2e..0x6122c000` is stale (this module already writes to `0x6122bfd7`), and
  `0x61227610..0x61227800` (496 B) is too small; the boot-diag log also reads `0x61227620/24` there.

### 3.2 Data block (one edit, 1,916 B, expect all `ff`)

| Address | Bytes | Content |
|---|---|---|
| `0x61229600` | 24 | PTRS': `0x6122ba24 0x6122ba3c 0x6122ba54 0x6122ba6c` (existing headers), `0x61229618`, `0x61229630` |
| `0x61229618` | 48 | headers for RID `0x7e04` (XPan), `0x7e05` (21:9): `{10, 106, 31, 8, 1, 0, u32 size, u32 row table, u32 0}` |
| `0x61229648` | 56 | SCP value table: 1:2, 3:6, 2:3, 4:5, 9:4, **6:7, 7:8** (the unselectable value 10 is dropped) |
| `0x61229680` | 112 | SCP image list: the 5 stock entries + `0x7e04`, `0x7e05` |
| `0x612296f0` | 124 | two u16 row-offset tables (31 rows each), offset = body address - that icon's table address |
| `0x6122976c` | 1,367 | row bodies (+1 pad byte) |
| `0x61229cc4` | 16 | zeros: style array shared by both widgets |
| `0x61229cd4` | 56 | live-view value table: 1:2, 2:4, 9:6, 4:5, 3:3, **6:7, 7:9** (keep this order, the second case starts at entry 1) |
| `0x61229d0c` | 112 | live-view image list: the 5 stock entries + `0x7e00`, `0x7e01` |

Prototype block SHA-256: `34f07438edaf814ac2b7a6f4dc5f64f98d896e905e8234ac68f0cfaa99fd845d`. Header `size` = row table + unique bodies of that icon.

### 3.3 Sites

| Site | Stock | New | What |
|---|---|---|---|
| `0x60df93f8` | `c82f1561` | `48962261` | SCP table literal, writer A |
| `0x60df93fc` | `8506` | `8507` | count 6 -> 7 |
| `0x60dff75a` | `18601561` | `48962261` | SCP table literal, writer B |
| `0x60dff75e` | `8506` | `8507` | count 6 -> 7 |
| `0x6108b2c0` | `02050000f47e0861447f0861` | `0207000080962261c49c2261` | SCP widget: 7 images, list, styles |
| `0x60e24eee` | `bcef1661` | `d49c2261` | live-view table, case 1 |
| `0x60e24ef4` | `8a05` | `8a07` | count 5 -> 7 |
| `0x60e24f1f` | `c4ef1661` | `dc9c2261` | live-view table + 8, case 2 |
| `0x60e24f25` | `8a04` | `8a06` | count 4 -> 6 |
| `0x610779c4` | `02050000b044076100450761` | `020700000c9d2261c49c2261` | live-view widget |
| `0x60d994f4` (36 B) | `a002c822a004c810a006c810a005c810a003c810ca108a01ca0c8a02ca088a04ca048a03` | `82f8ec01c8042a052afef8c601ca17` + 21 x `cb` | state -> index |

Resolver stub (own code of this module, `0x6122b9f4`): `cmp 0x7e03,d1` -> `cmp 0x7e05,d1`, literal -> `0x61229600 - 0x7e00*4`. New 29 B:
`fca0580efc61fac9007ec40efac9057ec508fcdc009e2061dc030baeff`. The old PTRS at `0x6122ba14` (16 B) become unused.

Replacement for the compare chain (same results for the stock states 2,4,6,5,3 -> 0,1,2,4,3; new 7 -> 5, 9 -> 6; writes only d2, as stock):

```
 mov d0,d2 ; btst 1,d0 ; beq L ; add 5,d2
L: add -2,d2 ; lsr 1,d2 ; bra 0x60d99518 ; nop x 21
```

Nothing overlaps an edit of any committed `v0.5*` recipe (checked by address).

**Byte cost:** 1,916 B of Sec 6 extension, 0 B in section tails. SCP tile alone: 1,748 B; the live-view icon adds 168 B plus the last six
sites of the table and can be left out on its own.

### 3.4 Tiles

Record 106x31, box x 20..85, y 2..28 (66x27, same as stock 16:9), text band from box row 3 (21 rows). `.` = `0x16`, `+` = `0x17`, `=` = `0x18`, `#` = 0, the
four box corners = `0x18`, outside the box 0. Encode with the existing `packbits_row` (each row ends in `0x00`), unique bodies sorted by (length
descending, bytes). Bands come from `gen_tiles.py` `band()` with `S6 = ('XPan', 66, 21, (14,11,10,10), 2, 3.6)`,
`S7 = ('21:9', 66, 21, (12,8,4,13), 5, 3.6)` and levels `(.17 '.'), (.5 '+'), (.83 '='), '#'`. Add them to `tiles.txt`:

```
[S6]
.......+###......###+..####=#=+...................................
.......=###+....+###=..########=..................................
........####....####...#########=.................................
........=###+..+###=...###=++####.................................
.........####..####....###=...###=................................
.........=###++###=....###=...=##=................................
..........########.....###=...+###....+====.....======+...........
..........=######=.....###=...=##=...+######+...########+.........
...........######......###=...=##=....#######+..#########+........
...........=####=......###=..+###+....=#######..#########=........
............####.......####==####.....+===####..####..####........
...........=####=......#########+....+########..###=..=###........
...........######......########+.....#########..###=..=###........
..........=######=.....###===+......=###=#####..###=..=###........
..........########.....###=.........###=..####..###=..=###........
.........=###++###=....###=.........###+..=###..###=..=###........
.........####..####....###=.........###+..####..###=..=###........
........=###+..+###=...###=.........=###==####..###=..=###........
........####....####...###=.........+#########..###=..=###........
.......=###+....+###=..###=..........+########..###=..=###........
.......+###......###+..###=...........+=#=####..###=..=###........
[S7]
..........+=##=+............=###.................+=###=+..........
.........=######=..........=####................+#######+.........
........=########=.......=######...............+#########+........
.......+####==####+.....+#######...............#####=#####........
.......=###+..+###=......=#==###.....####.....=###=...=###=.......
.......+##=....####......+..=###.....####.....####.....####.......
.........+.....=###.........=###.....####.....###=.....=###.......
...............=###.........=###.....====.....###=.....=###.......
...............####.........=###..............####.....####.......
..............=###=.........=###..............=###=...=####.......
.............+####..........=###...............####===#####.......
............+####+..........=###...............=###########.......
............####=...........=###................=##########.......
...........=###=............=###.................+=###=###=.......
..........+####.............=###......................+###+.......
.........+####+.............=###.....####.............####........
.........####+..............=###.....####............=###=........
.......+=####++++++.........=###.....####........+==#####.........
.......############.........=###.....====........=######+.........
.......############.........=###.................=#####+..........
.......============.........=###.................=###=............
```

## 4. om-emu results (`emulator-only`)

- SCP, cursor elsewhere (4:3, XPan, 21:9) and on the tile (all seven): XPan and 21:9 show their own tile; box and text match the stock style.
- The five stock aspects are pixel-identical to the unpatched recipe in the SCP, live view and strip screenshots (full 720x480 frame).
- For 6/7 only the tile area changes: SCP x 455..520, y 274..300; live view x 655..696, y 262..287.
- No UI fault in the final version.
- Not covered: writer B (static only), the resolver's `d1`/register check for the two new RIDs, a full regression run.

## 5. Test plan

1. `verify_xpan_emu.mjs`: add the window; RIDs `0x7e04/0x7e05` -> PTRS' + 4*i, `0x7e06` -> stock. The test's `PTRS` becomes `0x61229600`, and `0x7e04`, `0x7e05` leave `BITMAP_RIDS`.
   Header check with 106x31; assert 14 zero bytes at both style pointers.
2. New screenshots: LV -> `SET:270=v` -> `ok` (SCP) for v = 1,3,2,9,4,6,7, then `right down down right right` (cursor on the tile), leave with `s1`.
   Compare with the base build: None for the stock five, tile area only for 6/7.
3. Call `0x60deae96` directly with both literals/counts for all values (covers writer B).
4. Live view: `SET:270=v`, `wait:500`, screenshot for all seven, in the orders 6 -> 7 -> 1 and 1 -> 7.
5. Camera: SCP tile and live-view icon for XPan, 21:9, 4:3 and 16:9; open the SCP with each already active and after changing it.

## 6. Not fixed / other sites

- **Badge in the right column while the aspect strip is open:** still empty for 6/7 [emu]. Draw `0x60dc02d1..0x60dc0300` (state byte (a3) - 1 = index), widget record
  `0x610d4ee8`, list `0x610d3a64` (same RIDs). The writer of its state was not found (stock states 1:1, 2:2, 9:3, 3:4, 4:5). Once found: about
  2 sites and 0 new pixels, since the live-view list and style array can be shared. The strip itself already shows the value.
- **AF grid frame in the SCP** (132x82): stays the 4:3 frame for 6/7, while the module uses 16:9 for AF. Its value tables are chosen at
  `0x60df9249..0x60df9264` (`0x611528d0`, `0x61152870`, `0x611528a0`) and `0x60dff5ad..0x60dff5c8` (`0x61155920`, `0x611558c0`, `0x611558f0`), count 6 at
  `0x60df9269` / `0x60dff5cd`. Adding 6 and 7 with the 16:9 state needs three 8-entry tables (192 B), 6 literals and 2 counts, no pixels. Not
  prototyped; decide together with `xpan_af.md`.
- **Playback info:** not traced. Two more widgets use the same RIDs and may belong to it: record `0x6104731c` (list `0x61046a30`, 5 images) and
  `0x610490c4` (list `0x6104836c`, 9 images). Each would need its value -> state site first.

## Symbols to add

| Addr | Name | Kind | Status | Notes |
|---|---|---|---|---|
| `0x60deae96` | lookup_u32_to_u16 | func | emulator-only | d0 value, a1 `{u32,u32}` table, d1 count, (12,sp) out; a miss writes nothing |
| `0x60deaeb0` | lookup_u32_to_u8 | func | analysis/guess | same, u8 out |
| `0x61152fc8` / `0x61156018` | scp_aspect_states_a / _b | table | emulator-only / analysis/guess | 6 entries |
| `0x60df93f6` / `0x60dff758` | scp_aspect_state_site_a / _b | site | emulator-only / analysis/guess | table literal at +2, count at +6 |
| `0x60da4e62` | scp_aspect_tile_draw | site | emulator-only | index = u8(state - 2) |
| `0x61087ef4` / `0x6108b2c0` | scp_aspect_images / scp_aspect_widget | table | emulator-only | 5 x 16 B / `{2, count, 0, list, styles}` |
| `0x6116efbc` / `0x6116efe4` | lv_aspect_states / lv_aspect_states2 | table | emulator-only / analysis/guess | 5 entries each |
| `0x60d994e1` | lv_aspect_icon_draw | func | emulator-only | state u8 at a0 + 1945 |
| `0x610744b0` / `0x610779c4` | lv_aspect_images / lv_aspect_widget | table | emulator-only | |
| `0x610d3a64` / `0x610d4ee8` | strip_badge_images / strip_badge_widget | table | emulator-only / analysis/guess | |
| `0x611528a0` / `0x611558f0` | scp_af_grid_states_a / _b | table | analysis/guess | |
