# ART quick menu sidebar: show each row's current value (spec for rc9, E140 v1.1, `--border` builds)

Status: **ready to implement**. The appendix is a working diff against `ddf343b` (rc8), built and tested in a scratch copy only (`emulator-only`). Nothing in `port/patches/` was changed on this branch.

Request (`camera-tested`, 2026-12-16, rc8): all rows work, but the sidebar icons of Glow, Shadow/Highlight Tint, Shadow/Highlight Amount and Sharpness never change, and Border shows only white or black, not the number.

## 1. Recommended design

Each extra row's icon is drawn as **two sprites**: the existing 56x48 name card (name in small letters at the top) and a 56x24 **value strip** (large text, plus a colour bar for tints) over its lower half. The menu code puts a composite id in the icon slot; a small stub at the two places where the firmware draws sidebar icons splits it and draws both.

Result per row: `GLOW / BLM+`, `SHADOW TINT / ORG` + orange bar, `SHADOW AMOUNT / MED`, `HILITE ...`, `SHARP / CAM`, `BORDER / W+2` or `B-3`. Selected rows have the lime frame and lime value, unselected rows white, like Grain / Halation / Halo Color. Unselected rows show their value too.

## 2. How the sidebar picks and draws an icon

1. `update_vertical_items` (`0x60d5a3a4`) writes `disp_info+52` = `u32[5]`. Grain, Halation and Halo Color read their value there and take `v_sel` / `v_unsel` from the stock 20 B icon table (`0x60fbb218`): one full tile per value and state. Our rows 5.. are filled by `ux_sb_vfill` (hook `0x60d5a5ef`).
2. The ids are copied as plain `u16`, with no range check: `0x60d59c3a` (u32 -> u16, packet +6), `0x60798174` (10 B memcpy), `0x602ec30c` (movhu) into the 48 B draw command +6. Disassembly only (`analysis/guess`); rc8's own ids reached the screen this way.
3. `0x60c501fd(a0 = command)`, frame `[d2,d3,a2,a3],140`, draws the menu. Per slot, top to bottom: base sprite (set 9, command +16, x 0) then icon (set 5, command +6, x 17). Icon y = 363, 293, 225, 157, 89, origin lower left (`emulator-only`, sprite calls logged).
4. `c3d_draw_sprite` `0x60c50eba(d0 = set, d1 = id, a0 = x float, a1 = y float)`, `[d2,d3,a2],32`: lookup with `0x60c50e37`, then an image draw. Ids >= 442 are ignored, so a composite id without the stub draws nothing and cannot fault.
5. Blending: the loader sets `(0x1104, 0x2001)`, the OpenVG values for source-over (`analysis/guess`). Stock sidebar icons have partly transparent pixels, so the menu depends on blending already (pixels read from the stock atlas).

Because sprites are anchored at their lower left corner, both use the same x, y: no float arithmetic is needed.

In rc8 the per-value ids were simply missing: `v_unsel` was one id per row, `v_sel` one id per row (three for Border).

## 3. Tile budget (rc8 limit re-checked: it is real for full tiles)

| | 56x48 tiles |
|---|---|
| Needed for one full tile per row, value and state | 6 x 5 x 2 + 11 = **71** |
| Already ours (A2[5..9], A2[57..61], A2[76..80]) | 15 |
| Still free after rc8: A0 6, A1 10, A2 4, A3 2 (greedy search against the rect tables) | 22 |
| Available | **37** |

Two-sprite design: 13 name cards (all already ours; A2[58], A2[59] go back to stock) + **34 strips**, and 35+ strips fit in A1 and A2 alone.

Strip rects, no overlap with any stock or rc8 rect, inside the atlas:

| Strip | Atlas sprites | Rects (w 56, h 24) |
|---|---|---|
| 0..9 | A1[32..41] | x 392, y = 24 * n, n = 0..9 |
| 10..19 | A1[42..51] | x 448, y = 24 * n, n = 0..9 |
| 20..28 | A2[81..89] | x = 56 * n, y 480, n = 0..8 |
| 29..33 | A2[90..94] | x 416, y = 48 + 24 * n, n = 0..4 |

Only sprite set 5 uses A1, A2 and A3, so no other screen loads them. Atlas #0 (shared) is not touched further. The atlases are painted before the image is created, through the existing `camera-tested` hook `0x60c50d86`.

### Alternatives rejected

| Option | Why not |
|---|---|
| One tile per value | 71 needed, 37 available. |
| Full tiles for the selected row, name only for the others | Still 41 + 6; and unselected rows would not show their value. |
| Unselected tiles showing only the value | Rows could not be told apart; still does not fit with 41 selected tiles. |
| Repaint a few tiles when a value changes | The pixel buffer stays at `0x626548e4[atlas]`, but whether the GPU reads it again, and cache handling, cannot be checked in om-emu. |
| Replace the base sprite (set 9) by the name card | Loses the stock base plate; needs larger tiles at other offsets. |

## 4. Ids

Strip sprite ids are `0xC0 + strip` (`0xC0..0xE1`), free in set 5 (`0xB7..0x138` is free there; set 8 uses them, lookups are per set).

**Composite id = `0x8000 | strip << 9 | name id`** (name id < 442 fits 9 bits, strip < 34 fits 6 bits).

| Strip | Text (unselected) | Strip | Text (selected) |
|---|---|---|---|
| 0..4 | LOOK, OFF, LOW, MED, HI | 12..16 | same |
| 5..7 | BLM, BLM+, CLR | 17..19 | same |
| 8..10 | tint presets 1..3, 3 to 4 letters + bar | 20..22 | same |
| 11 | CAM | 23 | same |
| | | 24..28 | B-1 .. B-5 (stored 1..5) |
| | | 29..33 | W+5 .. W+1 (stored 6..10) |

Row x stored value -> composite id, unselected / selected:

| Row (name id unsel / sel) | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Glow (`0x24` / `0x59`) | `0x8024` / `0x9859` | `0x8224` / `0x9a59` | `0x8a24` / `0xa259` | `0x8c24` / `0xa459` | `0x8e24` / `0xa659` |
| Shadow Tint (`0x25` / `0x5a`) | `0x8025` / `0x985a` | `0x8225` / `0x9a5a` | `0x9025` / `0xa85a` | `0x9225` / `0xaa5a` | `0x9425` / `0xac5a` |
| Shadow Amount (`0x26` / `0x1a1`) | `0x8026` / `0x99a1` | `0x8226` / `0x9ba1` | `0x8426` / `0x9da1` | `0x8626` / `0x9fa1` | `0x8826` / `0xa1a1` |
| Highlight Tint (`0x27` / `0x1a2`) | `0x8027` / `0x99a2` | `0x8227` / `0x9ba2` | `0x9027` / `0xa9a2` | `0x9227` / `0xaba2` | `0x9427` / `0xada2` |
| Highlight Amount (`0x28` / `0x1a3`) | `0x8028` / `0x99a3` | `0x8228` / `0x9ba3` | `0x8428` / `0x9da3` | `0x8628` / `0x9fa3` | `0x8828` / `0xa1a3` |
| Sharpness (`0x1a0` / `0x1a4`) | `0x81a0` / `0x99a4` | `0x83a0` / `0x9ba4` | `0x85a0` / `0x9da4` | `0x87a0` / `0x9fa4` | `0x97a0` / `0xafa4` |

Border (name id `0x56`, always selected while visible): 0 -> `0x9a56`, 1 -> `0xb056`, 2 -> `0xb256`, 3 -> `0xb456`, 4 -> `0xb656`, 5 -> `0xb856`, 6 -> `0xba56`, 7 -> `0xbc56`, 8 -> `0xbe56`, 9 -> `0xc056`, 10 -> `0xc256`.

## 5. Code changes

### New hooks (Sec 6 site -> Sec 6 ext code, same section: no gate needed)

| Site | Displaced (5 B) | Jump to | Resume |
|---|---|---|---|
| `0x60c50425` (slot 0) | `cd950ae020` = `call 0x60c50eba,[d2,d3,a2],32` | `ux_sb_draw_first` | `0x60c5042a` |
| `0x60c50476` (slots 1..4, loop `0x60c5043f..0x60c50486`) | `cd440ae020` = same call | `ux_sb_draw_next` | `0x60c5047b` |

- On entry: d0 = 5, d1 = id, a0 = x, a1 = y. Live across the site: d3, a2, a3 (preserved). d0, d1, a0, a1 are reloaded at both resume points. MDR was already overwritten by the displaced call.
- Stack: the stub uses 20 B more than stock below the caller's frame.
- `ux_sb_draw_pair` (d1 without bit 15): one call, same arguments as stock. So stock rows and the no-LOOKS menu draw as before.
- Pass all firmware addresses to the assembler as symbols. A bare number (`call 0x60c50eba`) linked to a wrong target in a test.

### feature_art_ux

- Icon entry: the spare 4th `u16` becomes `v_unsel`: `{v_sel, h_sel, h_unsel, v_unsel}`. Row record bytes 12..15 become 0. Table sizes stay the same.
- `ux_sb_vfill`: unselected extra rows read their stored value (`ux_sb_val`, split out of the existing code) and use `v_unsel`. Its frame grows from 28 to **32** (one more local at `(12, sp)`); change the call and the `ret` together.

### feature_art_atlas

- `paint_strips` + `strip_tbl` `{u8 text, u8 sel << 7 | swatch}`; a second header line and "no value" (`0xFF`) in `paint_fixed_table`; `-` glyph; rect table of Atlas #1 relocated as well (descriptor `0x60f0773c`).
- Text offsets are bytes: the label pool must stay <= 254 B (checked with `.error`).

### Space

| Area | rc8 | With this change | Limit |
|---|---|---|---|
| Atlas module `0x6121c040` | 3596 B | **4008 B** | 4032 B (24 B left) |
| art_ux code `0x6121d000` (max stack) | 7602 B | 7698 B | 8192 B |
| Icon data `0x61224000` | 2656 B | 3456 B (to `0x61224d80`) | 4096 B |
| art_ux tables `0x6121f000` | 17444 B | 17444 B | unchanged |

Further tiles would first need room in the atlas module (for example, moving its tables to `0x61224d80..0x61225000`).

## 6. Verifiers

| Verifier | Change | New diff build | rc8 recipe |
|---|---|---|---|
| `verify_border_sidebar_emu.mjs` | expects the composite id for every row, value and state, read from the stored byte | PASS (max stack and border target) | **FAIL** (`border raw=0`) |
| `verify_sidebar_draw_emu.mjs` (new) | runs the stock painter `0x60c501fd` with a sprite logger: stock ids unchanged, all 71 composites in all 5 slots give base, card, strip at the right position | PASS (both) | **FAIL** (`composite ids from 0`) |
| `verify_art_atlas_emu.mjs` | 41 icons + 34 strips found by the stock lookup, painted, all different, right colours, strip background transparent | PASS (both) | **FAIL** (`A2[58] must remain stock`) |

- Add the new verifier to the `for (const v of [...])` list in `test_em10iv_emu.mjs` (~line 1071) and run it for `maxJson` too. It uses `0x61224f00` for its logger; keep that free.
- Text only: the sidebar verifier's PASS lines still print `vicon=0x57` / `0x58`.
- A build without `--border` has identical edits before and after the diff (compared for `caduceus_both_full_ux`).

Not run here: the full regression, `--package-all`, and the space/gate tests.

## 7. Only the camera can show

om-emu does not draw this menu. The two sprites were combined in a test picture from the painted pixels, not by the camera's graphics code. Check on camera:

1. Strip over card: no dark or transparent box around the value, card visible behind it.
2. Every value of every row changes the icon, selected and unselected; Border -5..+5.
3. Two-line names (SHADOW / AMOUNT) are readable at sidebar size.
4. Scrolling stays smooth (up to 5 more sprites per drawn frame).
5. Grain, Halation, Halo Color, ART and EV look as in rc8; without LOOKS.BIN the menu is stock.

Known and unchanged: if looks finish loading after the atlases were created, tiles stay unpainted until the menu is opened again. In that case a strip is empty and the card shows a stock effect icon.

## Done / Next steps / commands

Status: **implemented on `feat/v050-rc9-sidebar`** (commits: verifiers that fail on rc8, implementation, packer test and renderer). Not camera-tested.

Done:
- Appendix applied unchanged (checked: hook bytes `cd950ae020` / `cd440ae020`, resume points, d3/a2/a3 preserved by the stock callee's `[d2,d3,a2]` list, +20 B stack, `(0,sp)` of the stock frame is only the return slot).
- Verifiers: on the rc8 build all three FAIL (`border raw=0`, `composite ids from 0`, `A2[58] must remain stock`); after the change PASS on the border target, the max stack, the rc8 flag set (rc8 recipe module list) and the v0.5.0 module list. Build without `--border` (full_ux target): edits byte-identical before and after.
- `verify_sidebar_draw_emu.mjs` is in `test_em10iv_emu.mjs` (border target list and max stack). `art_sidebar_rows.md` corrected.
- Contact sheet: `python3 port/scripts/render_sidebar_values.py` (needs `tmp/qa_sidebar/icons.json` from `verify_art_atlas_emu.mjs` with `EXPECT_BORDER=1`) -> `tmp/qa_sidebar_values/` (71 PNGs + `contact_sheet.png`). Composed from painted pixels, `emulator-only`.
- Space (border/max/v0.5.0 builds): atlas module 4008 of 4032 B (**24 B free**, ends `0x6121cfe8`), art_ux code 7698 B (max) of 8192 B, icon data 3456 B (ends `0x61224d80`).

Path of the composite id, menu to draw call (step 3):
1. `update_vertical_items` / `ux_sb_vfill` -> `disp_info+52` u32[5].
2. Packer `0x60d59c3a`: `movhu d0,(d1,a0)` stores the low 16 bits, no compare. **Run in om-emu** with composite ids (`verify_sidebar_draw_emu.mjs`): packet +6 holds them unchanged (`emulator-only`).
3. `0x60e94dd5(65515)` -> `0x60d19a80` (46 B packet copied by `0x47001044`, posted via `0x60e95a76`) -> `0x60798098` (switch on the layout kind at +432; case 8 validates only +4 via `0x607999b1` and +44 via `0x607999ec`; icons copied by a 10 B memcpy at `0x60798191`) -> `0x602f0f24` -> `0x602ec167` (`movhu` loop at `0x602ec31a`, 5 icons, 5 bases, 9 horizontal, no compare). Static disassembly only, no compare/extend/consumer of the icon values found (`analysis/guess`).
4. Painter `0x60c501fd` reads `movhu (cmd+6)` (zero-extended, bit 15 kept) and calls `0x60c50eba` at the two hooked sites. **Run in om-emu** with the stock painter and a sprite logger: all 71 ids x 5 slots draw base, card, strip (`emulator-only`).
- Not run: `0x60798098`, `0x602ec167` and the command queue (`0x602cff58` / `0x602d03d3`) in om-emu; hence the middle of the path stays `analysis/guess`. Nothing found that breaks the id.

Next:
- Full regression and `--package-all` after both rc9 branches are merged; release recipe for the next rc.
- Camera checks of section 7.

```sh
awk '/^<!-- diff start -->/{f=1;next} /^<!-- diff end -->/{f=0} f && !/^```/' port/docs/art_sidebar_values.md > /tmp/sidebar_values.diff   # already applied
E140_EDITS=<edits.json> EXPECT_BORDER=1 node port/scripts/emu_harness/verify_sidebar_draw_emu.mjs
python3 port/scripts/render_sidebar_values.py
```

## Appendix: tested diff

<!-- diff start -->
```diff
--- a/port/patches/feature_art_atlas/art_atlas.s
+++ b/port/patches/feature_art_atlas/art_atlas.s
@@ -15,6 +15,8 @@
  *     - With --border (extra sidebar rows Glow / split tone / Sharpness / Border): the tiles of stock effects 5..9
  *       (A2[5..9], A2[57..61], A3[2..6], A3[22..26]; no row shows them while LOOKS.BIN is loaded) plus new sprites in
  *       free atlas area: A2[76..80] and, in Atlas #0 (id=0, 512x512, loaded with the same menu), A0[23..30].
+ *       The row icons are name cards (A2) plus 34 value strips 56x24, A1[32..51] and A2[81..94], drawn on top of them by
+ *       ux_sb_draw_pair (docs/art_sidebar_values.md).
  *       patch.py adds their rects and icon ids (docs/art_sidebar_rows.md). The option tiles of Halation have no header
  *       then: LOOK / OFF / LOW / MED / HIGH are shared by every row with those values.
  *
@@ -32,8 +34,10 @@
     .global art_atlas_draw
     .global data_start
 
-    .equ N_A2_FIXED, (33 + 15 * ENABLE_BORDER)  /* a2_fixed_tbl entries */
+    .equ N_A2_FIXED, (33 + 13 * ENABLE_BORDER)  /* a2_fixed_tbl entries */
     .equ N_A3_FIXED, (27 + 10 * ENABLE_BORDER)  /* a3_fixed_tbl entries */
+    .equ N_A1_STRIPS, 20                        /* strip_tbl entries in Atlas #1 (ENABLE_BORDER) */
+    .equ N_A2_STRIPS, 14                        /* ... and in Atlas #2 */
     .equ N_A0_FIXED, 8                          /* a0_fixed_tbl entries (ENABLE_BORDER) */
 
     .equ COL_TRANS,  0x00000000
@@ -266,6 +270,12 @@
     mov     E140_A1_RECTS + 8, a0    /* &A1[1] */
     clr     d0                       /* focused = 0 */
     call    paint_sb_filmsim, [], 4
+.if ENABLE_BORDER
+    mov     E140_A1_FIXED_RECTS + 8 * 32, a0   /* A1[32..51] value strips 0..19 */
+    mov     strip_tbl, a1
+    mov     N_A1_STRIPS, d0
+    call    paint_strips, [], 4
+.endif
     bra     .Ldone
 
 /* ---------------- Atlas #2: 512x512 (rshift=14), A2[21..51] + Grain/Hal/Tint ------------ */
@@ -289,6 +299,12 @@
     mov     a2_fixed_tbl, a1
     mov     N_A2_FIXED, d0
     call    paint_fixed_table, [], 4
+.if ENABLE_BORDER
+    mov     E140_A2_FIXED_RECTS + 8 * 81, a0   /* A2[81..94] value strips 20..33 */
+    mov     strip_tbl + 2 * N_A1_STRIPS, a1
+    mov     N_A2_STRIPS, d0
+    call    paint_strips, [], 4
+.endif
     bra     .Ldone
 
 /* ---------------- Atlas #3: 1024x512 (rshift=15), A3[37..79] + horiz sub-tiles --------- */
@@ -695,6 +711,19 @@
     beq     3f
     mov     12, d0
 3:
+.if ENABLE_BORDER
+    movbu   (5, a2), d1              /* two header lines: 5 and 14 */
+    cmp     0, d1
+    beq     7f
+    mov     5, d0
+    bra     8f
+7:
+    movbu   (4, a2), d1              /* one header line, value drawn as a strip */
+    cmp     0xFF, d1
+    bne     8f
+    mov     10, d0
+8:
+.endif
     mov     d0, (ST_CY, a3)
     mov     1, d0
     mov     d0, (ST_SCALE, a3)
@@ -703,6 +732,22 @@
     mov     a3, a0
     call    draw_glyphs_p, [], 4
 
+.if ENABLE_BORDER
+    movbu   (5, a2), d0              /* second header line */
+    cmp     0, d0
+    beq     7f
+    mov     1, d1
+    call    prep_label_p, [], 8
+    mov     14, d0
+    mov     d0, (ST_CY, a3)
+    mov     a3, a0
+    call    draw_glyphs_p, [], 4
+7:
+    movbu   (4, a2), d0              /* 0xFF: name card, the value is a separate strip */
+    cmp     0xFF, d0
+    beq     .Lpft_next
+.endif
+
     /* Value text at y = 20 (56x48) or y = 29 (80x64); if swatch present on 56x48 use y = 17 */
     mov     17, d0
     mov     (ST_SWATCHH, a3), d1
@@ -766,7 +811,92 @@
     movm    (sp), [d2, d3, a2, a3]
     ret     [], 4
 
+.if ENABLE_BORDER
+/* prep_label_p(d0 = lbl_pool offset, d1 = scale, a3 = frame_sp): glyphs, ST_SCALE and centred ST_CX. call [], 8 */
+prep_label_p:
+    mov     d1, (ST_SCALE, a3)
+    mov     lbl_pool, a0
+    add     d0, a0
+    mov     a3, a1
+    call    prep_cstr_glyphs_p, [], 4
+    mov     a3, a0
+    mov     (ST_SCALE, a3), d1
+    call    calc_text_width_p, [], 4
+    mov     (ST_SW, a3), d1
+    sub     d0, d1
+    lsr     1, d1
+    mov     d1, (ST_CX, a3)
+    ret     [], 8
+
 /* ============================================================================
+ * paint_strips(a0 = first rect, a1 = strip_tbl cursor, d0 = count)
+ * 56x24 transparent value strips, drawn over the lower half of a 56x48 name card: 2x text at y = 0 (card y 24),
+ * optional 50x5 swatch at y = 16 (card y 40). Entry: {u8 val_off, u8 sel << 7 | swatch_idx}; rects are consecutive.
+ * ============================================================================ */
+paint_strips:
+    movm    [d2, d3, a2, a3], (sp)
+    add     -16, sp
+    mov     a0, (4, sp)
+    mov     a1, a2
+    mov     d0, d3
+    mov     sp, a3
+    add     36, a3                   /* a3 = art_atlas_draw sp */
+.Lps_loop:
+    mov     (4, sp), a0
+    mov     a3, a1
+    call    load_rect_bounds, [], 4
+    cmp     0, d0
+    beq     .Lps_next
+    mov     (ST_SH, a3), d0
+    mov     d0, (ST_PADY, a3)        /* every row transparent */
+    mov     a3, a0
+    call    paint_card, [], 4
+    movbu   (0, a2), d0
+    mov     2, d1
+    call    prep_label_p, [], 8
+    clr     d0
+    mov     d0, (ST_CY, a3)
+    mov     COL_WHITE, d0
+    movbu   (1, a2), d1
+    btst    0x80, d1
+    beq     1f
+    mov     COL_LIME, d0
+1:
+    mov     d0, (ST_FGCOL, a3)
+    mov     a3, a0
+    call    draw_glyphs_p, [], 4
+    movbu   (1, a2), d0
+    and     0x7F, d0
+    beq     .Lps_next
+    add     -1, d0
+    asl     2, d0
+    mov     swatch_colors, a0
+    mov     (d0, a0), d0
+    mov     d0, (ST_FGCOL, a3)
+    mov     5, d0
+    mov     d0, (ST_SCALE, a3)
+    mov     3, d2
+2:
+    mov     d2, d0
+    mov     16, d1
+    mov     a3, a0
+    call    write_scale_block, [d2, d3, a2, a3], 36
+    add     5, d2
+    cmp     53, d2
+    blt     2b
+.Lps_next:
+    mov     (4, sp), d0
+    add     8, d0
+    mov     d0, (4, sp)
+    add     2, a2
+    add     -1, d3
+    bne     .Lps_loop
+    add     16, sp
+    movm    (sp), [d2, d3, a2, a3]
+    ret     [], 4
+.endif
+
+/* ============================================================================
  * load_rect_bounds(a0 = &rect, a1 = frame_sp) -> d0 = 1 if valid, else 0
  * Loads ST_RX, ST_RY, ST_SW, ST_SH and validates against ST_AT_W, ST_AT_H.
  * ============================================================================ */
@@ -982,6 +1112,11 @@
     mov     37, d0                   /* '+' */
     ret     [], 4
 1:
+    cmp     45, d0
+    bne     1f
+    mov     38, d0                   /* '-' */
+    ret     [], 4
+1:
 .endif
     cmp     48, d0
     blt     .Lbad_ch
@@ -1432,6 +1567,7 @@
     .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F  /* Z */
 .if ENABLE_BORDER
     .byte 0x00, 0x04, 0x04, 0x1F, 0x04, 0x04, 0x00  /* 37: '+' */
+    .byte 0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00  /* 38: '-' */
 .endif
 
 sprite_to_slot:
@@ -1492,12 +1628,8 @@
     .asciz "BORDER"
     .equ L_WHITE, (.-lbl_pool)
     .asciz "WHITE"
-    .equ L_WHT,   (.-lbl_pool)
-    .asciz "WHT"
     .equ L_BLACK, (.-lbl_pool)
     .asciz "BLACK"
-    .equ L_BLK,   (.-lbl_pool)
-    .asciz "BLK"
     .equ L_BLOOM, (.-lbl_pool)
     .asciz "BLOOM"
     .equ L_BLOOMP, (.-lbl_pool)
@@ -1510,20 +1642,46 @@
     .asciz "GLOW"
     .equ L_SHARP, (.-lbl_pool)
     .asciz "SHARP"
-    .equ L_NESS,  (.-lbl_pool)
-    .asciz "NESS"
     .equ L_SHADOW, (.-lbl_pool)
     .asciz "SHADOW"
     .equ L_HILITE, (.-lbl_pool)
     .asciz "HILITE"
     .equ L_AMT,   (.-lbl_pool)
-    .asciz "AMT"
+    .asciz "AMOUNT"
     .equ L_T1,    (.-lbl_pool)
     .asciz "@TINT1@"
     .equ L_T2,    (.-lbl_pool)
     .asciz "@TINT2@"
     .equ L_T3,    (.-lbl_pool)
     .asciz "@TINT3@"
+    .equ L_S1,    (.-lbl_pool)
+    .asciz "@TSHORT1@"
+    .equ L_S2,    (.-lbl_pool)
+    .asciz "@TSHORT2@"
+    .equ L_S3,    (.-lbl_pool)
+    .asciz "@TSHORT3@"
+    .equ L_BLM,   (.-lbl_pool)
+    .asciz "BLM"
+    .equ L_BLMP,  (.-lbl_pool)
+    .asciz "BLM+"
+    .equ L_CLR,   (.-lbl_pool)
+    .asciz "CLR"
+    .equ L_CAM,   (.-lbl_pool)
+    .asciz "CAM"
+    .equ L_BDR,   (.-lbl_pool)       /* 10 x 4 B, stored Border value 1..10 */
+    .asciz "B-1"
+    .asciz "B-2"
+    .asciz "B-3"
+    .asciz "B-4"
+    .asciz "B-5"
+    .asciz "W+5"
+    .asciz "W+4"
+    .asciz "W+3"
+    .asciz "W+2"
+    .asciz "W+1"
+    .if (. - lbl_pool) > 254
+    .error "lbl_pool offsets must fit a byte (0xFF = none)"
+    .endif
 .endif
 
 /* Fixed-label entries: {u8 rect_idx, u8 flags, u8 swatch_idx, u8 hdr_off, u8 val_off, u8 0} */
@@ -1569,23 +1727,28 @@
     .byte 74, 0, 0, L_GRAIN, L_OFF,  0
     .byte 75, 0, 0, L_GRAIN, L_LOW,  0
 .if ENABLE_BORDER
-    /* Border foc 56x48 (last row, so always selected when visible: no unfoc tiles) */
-    .byte 57, 1, 0, L_BORDER, L_OFF, 0
-    .byte 58, 1, 0, L_BORDER, L_WHT, 0
-    .byte 59, 1, 0, L_BORDER, L_BLK, 0
-    /* Row name tiles unfoc / foc 56x48: Glow, Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount, Sharpness */
-    .byte  5, 0, 0, 0xFF,     L_GLOW, 0
-    .byte  6, 0, 0, L_SHADOW, L_TINT, 0
-    .byte  7, 0, 0, L_SHADOW, L_AMT,  0
-    .byte  8, 0, 0, L_HILITE, L_TINT, 0
-    .byte  9, 0, 0, L_HILITE, L_AMT,  0
-    .byte 76, 0, 0, L_SHARP,  L_NESS, 0
-    .byte 60, 1, 0, 0xFF,     L_GLOW, 0
-    .byte 61, 1, 0, L_SHADOW, L_TINT, 0
-    .byte 77, 1, 0, L_SHADOW, L_AMT,  0
-    .byte 78, 1, 0, L_HILITE, L_TINT, 0
-    .byte 79, 1, 0, L_HILITE, L_AMT,  0
-    .byte 80, 1, 0, L_SHARP,  L_NESS, 0
+    /* Name cards 56x48 {.., hdr, 0xFF, hdr2}; the value is a strip (strip_tbl) drawn over the lower half */
+    .byte  5, 0, 0, L_GLOW,   0xFF, 0
+    .byte  6, 0, 0, L_SHADOW, 0xFF, L_TINT
+    .byte  7, 0, 0, L_SHADOW, 0xFF, L_AMT
+    .byte  8, 0, 0, L_HILITE, 0xFF, L_TINT
+    .byte  9, 0, 0, L_HILITE, 0xFF, L_AMT
+    .byte 76, 0, 0, L_SHARP,  0xFF, 0
+    .byte 60, 1, 0, L_GLOW,   0xFF, 0
+    .byte 61, 1, 0, L_SHADOW, 0xFF, L_TINT
+    .byte 77, 1, 0, L_SHADOW, 0xFF, L_AMT
+    .byte 78, 1, 0, L_HILITE, 0xFF, L_TINT
+    .byte 79, 1, 0, L_HILITE, 0xFF, L_AMT
+    .byte 80, 1, 0, L_SHARP,  0xFF, 0
+    .byte 57, 1, 0, L_BORDER, 0xFF, 0
+    /* Value strips 0..33 = sprite ids 0xC0..0xE1 (order = STRIP_* in feature_art_ux/patch.py) */
+strip_tbl:
+    .byte L_LOOK, 0, L_OFF, 0, L_LOW, 0, L_MED, 0, L_HI, 0, L_BLM, 0, L_BLMP, 0, L_CLR, 0
+    .byte L_S1, 6, L_S2, 7, L_S3, 8, L_CAM, 0
+    .byte L_LOOK, 0x80, L_OFF, 0x80, L_LOW, 0x80, L_MED, 0x80, L_HI, 0x80, L_BLM, 0x80, L_BLMP, 0x80, L_CLR, 0x80
+    .byte L_S1, 0x86, L_S2, 0x87, L_S3, 0x88, L_CAM, 0x80
+    .byte L_BDR, 0x80, L_BDR + 4, 0x80, L_BDR + 8, 0x80, L_BDR + 12, 0x80, L_BDR + 16, 0x80
+    .byte L_BDR + 20, 0x80, L_BDR + 24, 0x80, L_BDR + 28, 0x80, L_BDR + 32, 0x80, L_BDR + 36, 0x80
 .endif
 
 .if ENABLE_BORDER
--- a/port/patches/feature_art_atlas/patch.py
+++ b/port/patches/feature_art_atlas/patch.py
@@ -25,14 +25,23 @@
 A0_STOCK = (0x60F06BDC, 23)
 A2_STOCK = (0x60F06D94, 76)
 A0_NEW = tuple((x, y, 80, 64) for y in (184, 248, 312, 376) for x in (320, 400))      # A0[23..30]
+A1_STOCK = (0x60F06C94, 32)
 A2_NEW = tuple((448, y, 56, 48) for y in (192, 240, 288, 336, 384))                   # A2[76..80]
+# 56x24 value strips (docs/art_sidebar_values.md), sprite ids STRIP_ID_BASE + 0..33
+STRIP_ID_BASE = 0xC0
+A1_STRIPS = tuple((x, 24 * r, 56, 24) for x in (392, 448) for r in range(10))          # A1[32..51]
+A2_STRIPS = tuple((56 * c, 480, 56, 24) for c in range(9)) + \
+    tuple((416, 48 + 24 * r, 56, 24) for r in range(5))                                # A2[81..94]
 NEW_ICONS = tuple((0x1A0 + i, (2 << 16) | (A2_STOCK[1] + i)) for i in range(len(A2_NEW))) + \
-    tuple((0x1A5 + i, A0_STOCK[1] + i) for i in range(len(A0_NEW)))
+    tuple((0x1A5 + i, A0_STOCK[1] + i) for i in range(len(A0_NEW))) + \
+    tuple((STRIP_ID_BASE + i, (1 << 16) | (A1_STOCK[1] + i)) for i in range(len(A1_STRIPS))) + \
+    tuple((STRIP_ID_BASE + len(A1_STRIPS) + i, (2 << 16) | (A2_STOCK[1] + len(A2_NEW) + i)) for i in range(len(A2_STRIPS)))
 ICON_ID_LIMIT = 442
 # Split-tone preset hues (ui.split_tint_presets, 0..11): tile text (at most 6 letters) and swatch colour
 HUE_TILES = (("YELLOW", 0xF0D838FF), ("ORANGE", 0xF09020FF), ("ORRED", 0xE86028FF), ("RED", 0xE63939FF),
              ("MAGENT", 0xE040B0FF), ("VIOLET", 0x9858E8FF), ("BLUE", 0x3888F0FF), ("AZURE", 0x30B0E8FF),
              ("CYAN", 0x30D0D0FF), ("TEAL", 0x30C890FF), ("GREEN", 0x48C048FF), ("LIME", 0xA0D838FF))
+HUE_SHORT = ("YEL", "ORG", "ORD", "RED", "MAG", "VIO", "BLU", "AZR", "CYN", "TEAL", "GRN", "LIME")   # at most 4 letters
 
 
 def icon_data_edits(main_dec: bytes) -> tuple[list[dict], list[tuple[int, int]], dict[str, int]]:
@@ -63,10 +72,10 @@
 
     emit("sprite_map", raw(pairs_at, 8 * n_pairs) + b"".join(struct.pack("<2I", *p) for p in NEW_ICONS),
          set_desc, (pairs_at, n_pairs), n_pairs + len(NEW_ICONS))
-    for aid, (at, n), new in ((0, A0_STOCK, A0_NEW), (2, A2_STOCK, A2_NEW)):
+    for aid, (at, n), new in ((0, A0_STOCK, A0_NEW), (1, A1_STOCK, A1_STRIPS), (2, A2_STOCK, A2_NEW + A2_STRIPS)):
         stock_rects = [struct.unpack_from("<4H", raw(at, 8 * n), 8 * i) for i in range(n)]
         for x, y, w, h in new:
-            if x + w > 512 or y + h > 512 or any(x < sx + sw and sx < x + w and y < sy + sh and sy < y + h
+            if x + w > 512 or y + h > (256 if aid == 1 else 512) or any(x < sx + sw and sx < x + w and y < sy + sh and sy < y + h
                                                  for sx, sy, sw, sh in stock_rects):
                 raise RuntimeError(f"feature_art_atlas: new A{aid} rect {(x, y, w, h)} overlaps a stock sprite")
         emit(f"a{aid}_rects", raw(at, 8 * n) + b"".join(struct.pack("<4H", *r) for r in new),
@@ -74,7 +83,7 @@
     if ICON_DATA_AT + len(blob) > ICON_DATA_LIMIT:
         raise RuntimeError(f"feature_art_atlas: icon data overflow ({len(blob)} B)")
     edits.insert(0, {"kind": "0x100", "addr": f"0x{ICON_DATA_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
-                     "why": f"ART sidebar icons: sprite map + Atlas #0/#2 rect tables with the new sprites ({len(blob)} B)"})
+                     "why": f"ART sidebar icons: sprite map + Atlas #0/#1/#2 rect tables with the new sprites ({len(blob)} B)"})
     return edits, sites, out
 
 
@@ -116,12 +125,13 @@
         "E140_A3_RECTS": a3_rect_tbl,
         "ENABLE_BORDER": int(border),   # #144 Border tiles and the other extra sidebar rows
         "E140_A2_FIXED_RECTS": icon_at.get("a2_rects", 0x60F06D94),
+        "E140_A1_FIXED_RECTS": icon_at.get("a1_rects", A1_STOCK[0]),
         "E140_A0_RECTS": icon_at.get("a0_rects", A0_STOCK[0]),
         **{f"SW_TINT{i + 1}": HUE_TILES[h][1] for i, h in enumerate(presets)},
     }
     src = (Path(__file__).resolve().parent / "art_atlas.s").read_text()
     for i, h in enumerate(presets):
-        src = src.replace(f"@TINT{i + 1}@", HUE_TILES[h][0])
+        src = src.replace(f"@TINT{i + 1}@", HUE_TILES[h][0]).replace(f"@TSHORT{i + 1}@", HUE_SHORT[h])
     _, pre = assemble_asm(src, ATLAS_CODE_AT, asm_syms, audit=False)
     data_start = pre.get("data_start", ATLAS_CODE_AT + len(pre))
     blob, out = assemble_asm(
--- a/port/patches/feature_art_ux/art_ux.s
+++ b/port/patches/feature_art_ux/art_ux.s
@@ -46,6 +46,8 @@
     .global ux_art_sb_row5_upd
     .global ux_sb_update_row
     .global ux_art_sb_touch_vrow
+    .global ux_sb_draw_first
+    .global ux_sb_draw_next
 .endif
     .global data_start
 
@@ -782,8 +784,8 @@
 /* ============================================================================
  * 7a. ART Quick Menu Sidebar (0x13c3) — rows 5..SB_NROWS-1 (docs/art_sidebar_rows.md)
  *     Glow, Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount, Sharpness (--sharp-off builds), Border.
- *     Data driven: E140_SB_XROWS = 16 B per row {u16 sid, u16 nvals, u32 labels, u32 icons, u16 v_unsel, u16 0},
- *     icons = 8 B per stored value {u16 v_sel, u16 h_sel, u16 h_unsel, u16 0}, labels = 12 B {val, str, empty}.
+ *     Data driven: E140_SB_XROWS = 16 B per row {u16 sid, u16 nvals, u32 labels, u32 icons, u32 0},
+ *     icons = 8 B per stored value {u16 v_sel, u16 h_sel, u16 h_unsel, u16 v_unsel}, labels = 12 B {val, str, empty}.
  *     Stateless virtual viewport: scroll_top = max(0, row - 4), the selected extra row always sits in slot 4.
  *     Keeps all 5 physical slots, disp_info (201, 176B), 65515 & TruePic VIII stock.
  * ============================================================================ */
@@ -845,7 +847,7 @@
     movbu   d0, (49, a0)             /* clamp disp_info+49 to 5 visible physical rows */
     mov     (28, sp), d0             /* row_id */
     mov     (20, sp), a0             /* &ucSettingIconID[0]; rows 0..4 are already populated (unsel if row_id >= 5) */
-    call    ux_sb_vfill, [d2, d3, a2, a3], 28
+    call    ux_sb_vfill, [d2, d3, a2, a3], 32
     mov     0, a2
     mov     0, a3
     mov     5, d0
@@ -881,7 +883,11 @@
     mov     (a0), d0                 /* stock-populated row 1..4 */
     bra     3f
 2:
-    movhu   (12, a0), d0             /* extra row: name tile, unselected */
+    mov     a0, (12, sp)             /* extra row: name + stored value, unselected */
+    call    ux_sb_val, [], 8
+    mov     (12, sp), a0
+    call    ux_sb_ico, [], 4
+    movhu   (6, a0), d0              /* v_unsel */
 3:
     mov     d0, (a3)
     add     4, a3
@@ -890,6 +896,16 @@
     blt     1b
     /* slot 4: selected icon for the stored value (sid -> {key, idx} from the stock sid table) */
     mov     (8, sp), a0
+    call    ux_sb_val, [], 8
+    mov     (8, sp), a0
+    call    ux_sb_ico, [], 4
+    movhu   (0, a0), d0              /* v_sel */
+    mov     d0, (a3)
+9:
+    ret     [d2, d3, a2, a3], 32
+
+/* ux_sb_val(a0 = row record) -> d0 = stored value (sid -> {key, idx} from the stock sid table). call [], 8 */
+ux_sb_val:
     movhu   (0, a0), d0
     asl2    d0
     mov     E140_SID_TBL, a0
@@ -899,12 +915,35 @@
     mov     0, a0
     call    E140_PROP_GETTER, [d2, d3], 12
     extbu   d0
+    ret     [], 8
+
+/* Hooks 7/8: SB_DRAW_FIRST 0x60c50425 (slot 0) and SB_DRAW_NEXT 0x60c50476 (slots 1..4), both 5 B
+ * `call c3d_draw_sprite(d0 = set 5, d1 = icon id, a0 = x float, a1 = y float),[d2,d3,a2],32`.
+ * id 0x8000 | strip << 9 | name id: draw the 56x48 name card, then the 56x24 value strip at the same lower left corner. */
+ux_sb_draw_first:
+    call    ux_sb_draw_pair, [], 20
+    jmp     E140_SB_DRAW_FIRST_RESUME
+ux_sb_draw_next:
+    call    ux_sb_draw_pair, [], 20
+    jmp     E140_SB_DRAW_NEXT_RESUME
+ux_sb_draw_pair:
+    btst    0x8000, d1
+    beq     1f
+    mov     d1, (4, sp)
+    mov     a0, (8, sp)
+    mov     a1, (12, sp)
+    and     0x1FF, d1
+    call    E140_C3D_DRAW_SPRITE, [d2, d3, a2], 32
+    mov     (4, sp), d1
+    lsr     9, d1
+    and     63, d1
+    add     SB_STRIP_ID_BASE, d1
     mov     (8, sp), a0
-    call    ux_sb_ico, [], 4
-    movhu   (0, a0), d0              /* v_sel */
-    mov     d0, (a3)
-9:
-    ret     [d2, d3, a2, a3], 28
+    mov     (12, sp), a1
+    mov     5, d0
+1:
+    call    E140_C3D_DRAW_SPRITE, [d2, d3, a2], 32
+    ret     [], 20
 
 /* Hook 4: SB_ROW2_CNT_SITE @ 0x60d5a30c (6B) -> clamp Row 2's overwrite of disp_info+49 to <= 5 */
 ux_art_sb_row2_cnt:
--- a/port/patches/feature_art_ux/patch.py
+++ b/port/patches/feature_art_ux/patch.py
@@ -65,6 +65,12 @@
 SB_TOUCH_VROW_SITE = 0x60D5E740  # 5 B: exthu d0; exthu d1; cmp d1,d0; bge 0x60d5e750
 SB_TOUCH_VROW_EXPECT = "1c1da4c20d"
 SB_HORIZ_FLAG = 0x61FB3AD6
+SB_DRAW_FIRST_SITE = 0x60C50425  # 5 B: call 0x60c50eba,[d2,d3,a2],32 (icon of slot 0)
+SB_DRAW_FIRST_EXPECT = "cd950ae020"
+SB_DRAW_NEXT_SITE = 0x60C50476   # 5 B: call 0x60c50eba,[d2,d3,a2],32 (icons of slots 1..4)
+SB_DRAW_NEXT_EXPECT = "cd440ae020"
+C3D_DRAW_SPRITE = 0x60C50EBA
+SB_STRIP_ID_BASE = 0xC0          # = STRIP_ID_BASE in feature_art_atlas/patch.py
 DISP_PUBLISH = 0x60CFA607
 LABEL_BY_VALUE = 0x60DEAECA
 
@@ -205,22 +211,34 @@
 AMT_NAMES = ("Look", "Off", "Low", "Med", "High")
 
 
+STRIP_SEL, STRIP_BORDER = 12, 23     # strip = value, value + 12 (selected), 23 + stored Border value
+V_LOOK, V_OFF, V_LOW, V_MED, V_HIGH, V_BLOOM, V_BLOOMP, V_CLAR, V_T1, V_T2, V_T3, V_CAMERA = range(12)
+
+
+def sb_icon(name_id: int, strip: int) -> int:
+    """Composite sidebar icon id, split again by ux_sb_draw_pair."""
+    assert 0 < name_id < 442 and 0 <= strip < 34
+    return 0x8000 | strip << 9 | name_id
+
+
 def extra_sidebar_rows(presets: list[int], sharp_row: bool) -> list[tuple]:
-    """(sid, name, value names or None for Border, (h_sel, h_unsel) per stored value, v_sel, v_unsel) per extra row."""
+    """(sid, name, value names or None for Border, (h_sel, h_unsel) per stored value, v_sel name id, v_unsel name id, value strips) per extra row."""
     tints = ("Look", "Off") + tuple(HUE_NAMES[h] for h in presets)
+    AMT_V = (V_LOOK, V_OFF, V_LOW, V_MED, V_HIGH)
+    TINT_V = (V_LOOK, V_OFF, V_T1, V_T2, V_T3)
     rows = [
         (SID_GLOW, "Glow", ("Look", "Off", "Bloom", "Bloom+", "Clarity"),
-         (ICO_LOOK, ICO_OFF, ICO_BLOOM, ICO_BLOOMP, ICO_CLAR), 0x59, 0x24),
-        (SID_SH_TINT, "Shadow Tint", tints, ICO_TINT, 0x5A, 0x25),
-        (SID_SH_AMT, "Shadow Amount", AMT_NAMES, ICO_AMT, 0x1A1, 0x26),
-        (SID_HL_TINT, "Highlight Tint", tints, ICO_TINT, 0x1A2, 0x27),
-        (SID_HL_AMT, "Highlight Amount", AMT_NAMES, ICO_AMT, 0x1A3, 0x28),
+         (ICO_LOOK, ICO_OFF, ICO_BLOOM, ICO_BLOOMP, ICO_CLAR), 0x59, 0x24, (V_LOOK, V_OFF, V_BLOOM, V_BLOOMP, V_CLAR)),
+        (SID_SH_TINT, "Shadow Tint", tints, ICO_TINT, 0x5A, 0x25, TINT_V),
+        (SID_SH_AMT, "Shadow Amount", AMT_NAMES, ICO_AMT, 0x1A1, 0x26, AMT_V),
+        (SID_HL_TINT, "Highlight Tint", tints, ICO_TINT, 0x1A2, 0x27, TINT_V),
+        (SID_HL_AMT, "Highlight Amount", AMT_NAMES, ICO_AMT, 0x1A3, 0x28, AMT_V),
     ]
     if sharp_row:
         rows.append((SID_SHARP, "Sharpness", ("Look", "Off", "Low", "Med", "Camera"),
-                     (ICO_LOOK, ICO_OFF, ICO_LOW, ICO_MED, ICO_CAMERA), 0x1A4, 0x1A0))
+                     (ICO_LOOK, ICO_OFF, ICO_LOW, ICO_MED, ICO_CAMERA), 0x1A4, 0x1A0, (V_LOOK, V_OFF, V_LOW, V_MED, V_CAMERA)))
     rows.append((SID_BORDER, "Border", None, (ICO_OFF,) + (ICO_BLACK,) * 5 + (ICO_WHITE,) * 5,
-                 (0x56,) + (0x58,) * 5 + (0x57,) * 5, 0x56))
+                 0x56, None, (V_OFF,) + tuple(range(1, 11))))
     return rows
 
 
@@ -275,7 +293,7 @@
     if border_row:
         recs = b""
         next_id = SB_XSTR_FIRST
-        for sid, name, values, icons, v_sel, v_unsel in extra_sidebar_rows(presets, sharp_row):
+        for sid, name, values, icons, v_sel, v_unsel, strips in extra_sidebar_rows(presets, sharp_row):
             if values is None:
                 labels = SB_BORDER_VAL_ENTRIES
             else:
@@ -292,8 +310,11 @@
                 menu_blob += struct.pack("<3I", val_stored, strw, SB_LBL_EMPTY_STR)
             ico_ptr = UX_MENU_DATA_AT + len(menu_blob)
             for val, (h_sel, h_unsel) in enumerate(icons):
-                menu_blob += struct.pack("<4H", v_sel[val] if isinstance(v_sel, tuple) else v_sel, h_sel, h_unsel, 0)
-            recs += struct.pack("<2H2I2H", sid, len(icons), lbl_ptr, ico_ptr, v_unsel, 0)
+                st = strips[val]
+                sel = sb_icon(v_sel, STRIP_BORDER + st if sid == SID_BORDER and val else STRIP_SEL + st)
+                # Border is the last row: always selected while visible, v_unsel is never read
+                menu_blob += struct.pack("<4H", sel, h_sel, h_unsel, sb_icon(v_unsel, st) if v_unsel else sel)
+            recs += struct.pack("<2H3I", sid, len(icons), lbl_ptr, ico_ptr, 0)
         sb_xrows_ptr = UX_MENU_DATA_AT + len(menu_blob)
         sb_nrows = 5 + len(recs) // 16
         menu_blob += recs
@@ -330,6 +351,10 @@
         "E140_SB_XROWS": sb_xrows_ptr,
         "SB_NROWS": sb_nrows,
         "E140_SID_TBL": SID_TBL,
+        "E140_C3D_DRAW_SPRITE": C3D_DRAW_SPRITE,
+        "E140_SB_DRAW_FIRST_RESUME": SB_DRAW_FIRST_SITE + 5,
+        "E140_SB_DRAW_NEXT_RESUME": SB_DRAW_NEXT_SITE + 5,
+        "SB_STRIP_ID_BASE": SB_STRIP_ID_BASE,
         "E140_SB_VIEWER_INIT": SB_VIEWER_INIT,
         "E140_SB_LBLS_RESUME": 0x60D59D9E,
         "E140_SB_VSCROLL_THREE": 0x60D5A5F4,
@@ -417,6 +442,8 @@
             (SB_VSCROLL_SITE, 5, SB_VSCROLL_EXPECT, out["ux_art_sb_vscroll"], "ART sidebar virtual scroll viewport [row-4..row] (ux_art_sb_vscroll)"),
             (SB_ROW2_CNT_SITE, 6, SB_ROW2_CNT_EXPECT, out["ux_art_sb_row2_cnt"], "ART sidebar row 2 disp_info+49 clamp <= 5 (ux_art_sb_row2_cnt)"),
             (SB_ROW5_UPD_SITE, 10, SB_ROW5_UPD_EXPECT, out["ux_art_sb_row5_upd"], "ART sidebar rows 5.. option strip & banner (ux_art_sb_row5_upd)"),
+            (SB_DRAW_FIRST_SITE, 5, SB_DRAW_FIRST_EXPECT, out["ux_sb_draw_first"], "ART sidebar icon draw, slot 0: name card + value strip (ux_sb_draw_first)"),
+            (SB_DRAW_NEXT_SITE, 5, SB_DRAW_NEXT_EXPECT, out["ux_sb_draw_next"], "ART sidebar icon draw, slots 1..4: name card + value strip (ux_sb_draw_next)"),
             (SB_TOUCH_VROW_SITE, 5, SB_TOUCH_VROW_EXPECT, out["ux_art_sb_touch_vrow"], "ART sidebar touch slot remap when row>=5 (ux_art_sb_touch_vrow)"),
         ])
     for h_site, h_len, h_exp, h_tgt, h_why in hook_list:
--- a/port/scripts/emu_harness/verify_art_atlas_emu.mjs
+++ b/port/scripts/emu_harness/verify_art_atlas_emu.mjs
@@ -215,7 +215,7 @@
 // A2[5..9,57..61] + new A2[76..80], A3[2..6,22..26], new A0[23..30].
 const BORDER = spec.edits.some((e) => /ux_art_sb_row5\b/.test(e.why || ''));
 if (process.env.EXPECT_BORDER) assert.ok(BORDER, 'EXPECT_BORDER set, but this is not a --border build');
-const BORDER_A2 = BORDER ? [5, 6, 7, 8, 9, 57, 58, 59, 60, 61] : [];
+const BORDER_A2 = BORDER ? [5, 6, 7, 8, 9, 57, 60, 61] : [];   // name cards (values are strips)
 const BORDER_A3 = BORDER ? [2, 3, 4, 5, 6, 22, 23, 24, 25, 26] : [];
 const SHEET = path.join(ROOT, 'tmp/qa_sidebar');
 function assertDistinct(px, label) {
@@ -282,7 +282,7 @@
     ]);
     for (const i of a2Painted) {
       const c = countPixelColors(extractSpritePixels(res2.outBuf, rects.a2[i], 14));
-      assert.ok(c.bg > 1000 && (c.white + c.lime) >= 50, `A2[${i}] missing card/text: ${JSON.stringify(c)}`);
+      assert.ok(c.bg > 1000 && (BORDER_A2.includes(i) || (c.white + c.lime) >= 50), `A2[${i}] missing card/text: ${JSON.stringify(c)}`);
     }
     for (let i = 0; i < 76; i++) {
       if (a2Painted.has(i)) continue;
@@ -291,7 +291,7 @@
       assert.equal(Buffer.compare(extractSpritePixels(res2.outBuf, rects.a2[i], 14), extractSpritePixels(stock2, rects.a2[i], 14)), 0, `A2[${i}] must remain stock!`);
     }
     if (BORDER) {
-      assertDistinct([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66].map((i) => [`A2[${i}]`, extractSpritePixels(res2.outBuf, rects.a2[i], 14)]), 'A2 row tiles');
+      assertDistinct([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 52, 53, 54, 55, 56, 57, 60, 61, 62, 63, 64, 65, 66].map((i) => [`A2[${i}]`, extractSpritePixels(res2.outBuf, rects.a2[i], 14)]), 'A2 row tiles');
       console.log('  [PASS] Atlas #2 tiles A2[5..9,57..61] painted, all row tiles different');
     }
     console.log('  [PASS] 6-look Atlas #2: A2[21..26] + Grain/Halation/HaloColor icons/tiles painted; A2[20,27..51,...] 100% stock');
@@ -324,25 +324,31 @@
         return { atlas: b.readUInt32LE(0) >>> 16, idx: b.readUInt32LE(0) & 0xffff, rect: [4, 6, 8, 10].map((o) => b.readUInt16LE(o)) };
       };
       const bufs = { 0: [res0.outBuf, 14, 512, 512], 1: [res1.outBuf, 14, 512, 256], 2: [res2.outBuf, 14, 512, 512], 3: [res3.outBuf, 15, 1024, 512] };
-      const V = [0x24, 0x25, 0x26, 0x27, 0x28, 0x1a0, 0x59, 0x5a, 0x1a1, 0x1a2, 0x1a3, 0x1a4, 0x56, 0x57, 0x58];
+      const V = [0x24, 0x25, 0x26, 0x27, 0x28, 0x1a0, 0x59, 0x5a, 0x1a1, 0x1a2, 0x1a3, 0x1a4, 0x56];
       const H = [0x6f, 0x70, 0x71, 0x72, 0x73, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x1a5, 0x1a6, 0x1a7, 0x1a8];
       const H_SEL = [0x83, 0x84, 0x85, 0x86, 0x87, 0x7e, 0x7f, 0x80, 0x81, 0x82, 0x1a9, 0x1aa, 0x1ab, 0x1ac];
       const px = new Map();
-      for (const [keys, w, h] of [[V, 56, 48], [H, 80, 64], [H_SEL, 80, 64]]) {
-        for (const key of keys) {
-          const sp = sprite(key);
-          assert.deepEqual(sp.rect.slice(2), [w, h], `icon 0x${key.toString(16)} size`);
-          const [buf, sh, aw, ah] = bufs[sp.atlas];
-          assert.ok(sp.rect[0] + w <= aw && sp.rect[1] + h <= ah);
-          const p = extractSpritePixels(buf, sp.rect, sh);
-          const c = countPixelColors(p);
-          assert.ok(c.bg > 900 && (c.white + c.lime) >= 50, `icon 0x${key.toString(16)} not painted: ${JSON.stringify(c)}`);
-          const sel = keys === H_SEL || V.indexOf(key) >= 6;
-          assert.ok(sel ? c.lime > 100 : c.lime === 0, `icon 0x${key.toString(16)} ${sel ? 'selected' : 'normal'} colours`);
-          px.set(key, p);
-        }
+      for (const [keys, w, h] of [[V, 56, 48], [H, 80, 64], [H_SEL, 80, 64]]) for (const key of keys) {
+        const sp = sprite(key); assert.deepEqual(sp.rect.slice(2), [w, h]);
+        const [buf, sh] = bufs[sp.atlas]; const p = extractSpritePixels(buf, sp.rect, sh); const c = countPixelColors(p);
+        assert.ok(c.bg > 900, `icon 0x${key.toString(16)} not painted: ${JSON.stringify(c)}`);
+        const sel = keys === H_SEL || V.indexOf(key) >= 6;
+        assert.ok(sel ? c.lime > 100 : c.lime === 0, `icon 0x${key.toString(16)} colours`);
+        px.set(key, p);
       }
-      assertDistinct([...px].map(([k, p]) => [`icon 0x${k.toString(16)}`, p]), 'sidebar icons');
+      const STR = Array.from({ length: 34 }, (_, k) => 0xc0 + k);
+      const st = new Map();
+      for (const key of STR) {
+        const sp = sprite(key); assert.deepEqual(sp.rect.slice(2), [56, 24]);
+        const [buf, sh] = bufs[sp.atlas]; const p = extractSpritePixels(buf, sp.rect, sh); const c = countPixelColors(p);
+        assert.equal(c.bg, 0, 'strips have no card');
+        const sel = key - 0xc0 >= 12;
+        assert.ok(sel ? c.lime >= 60 && c.white === 0 : c.white >= 60 && c.lime === 0, `strip 0x${key.toString(16)}: ${JSON.stringify(c)}`);
+        let opaque = 0; for (let o = 0; o < p.length; o += 4) if (p.readUInt32LE(o) !== 0) opaque++;
+        assert.ok(opaque < 56 * 24 * 0.6, 'rest of the strip is transparent');
+        st.set(key, p);
+      }
+      assertDistinct([...px, ...st].map(([k, p]) => [`icon 0x${k.toString(16)}`, p]), 'sidebar icons');
       // Atlas #0: nothing outside the 8 new rects changes
       const inNew = new Uint8Array(512 * 512);
       for (const key of [0x1a5, 0x1a6, 0x1a7, 0x1a8, 0x1a9, 0x1aa, 0x1ab, 0x1ac]) {
@@ -357,9 +363,9 @@
       // the stock part of the map is unchanged
       assert.deepEqual([sprite(0x01), sprite(0x51), sprite(0x13b)].map((x) => [x.atlas, x.idx]), [[1, 1], [2, 52], [3, 79]]);
       fs.mkdirSync(SHEET, { recursive: true });
-      const dump = [...px].map(([k, p]) => ({ key: k, w: p.length === 56 * 48 * 4 ? 56 : 80, h: p.length === 56 * 48 * 4 ? 48 : 64, hex: p.toString('hex') }));
+      const dump = [...px, ...st].map(([k, p]) => ({ key: k, w: p.length === 80 * 64 * 4 ? 80 : 56, h: p.length === 80 * 64 * 4 ? 64 : p.length / 224, hex: p.toString('hex') }));
       fs.writeFileSync(path.join(SHEET, 'icons.json'), JSON.stringify(dump));
-      console.log(`  [PASS] Extra rows: ${px.size} icon ids resolve in the stock lookup, all painted, all different; Atlas #0 otherwise untouched`);
+      console.log(`  [PASS] Extra rows: ${px.size} icon + ${st.size} strip ids resolve in the stock lookup, all painted, all different; Atlas #0 otherwise untouched`);
     }
 
     // Guard check (id=5 and id=3 wrong size) -> 0 bytes changed
--- a/port/scripts/emu_harness/verify_border_sidebar_emu.mjs
+++ b/port/scripts/emu_harness/verify_border_sidebar_emu.mjs
@@ -50,13 +50,18 @@
 const AMT = ['Look', 'Off', 'Low', 'Med', 'High'];
 const TINT = ['Look', 'Off', 'Orange', 'Green', 'Blue'];
 /* prop = RAM address of the stored byte (0xDD61 -> 0x6250c8dc.., 0xDD71 -> 0x6250c8e0.., 0xF5F1 -> 0x6250cc13..) */
+const SHARP_V = [0, 1, 2, 3, 11], AMT_V = [0, 1, 2, 3, 4], TINT_V = [0, 1, 8, 9, 10], GLOW_V = [0, 1, 5, 6, 7];
+const comp = (name, strip) => (0x8000 | (strip << 9) | name) >>> 0;
+const vs = (x, v) => comp(x.vSel, 12 + x.strips[v]);          // selected row icon for stored value v
+const vu = (x, v) => comp(x.vUnsel, x.strips[v]);             // unselected
+const bs = (raw) => comp(0x56, raw === 0 ? 13 : 23 + raw);    // Border (always selected)
 const XROWS = [
-  { sid: 890, name: 'Glow', prop: 0x6250c8e3, vals: ['Look', 'Off', 'Bloom', 'Bloom+', 'Clarity'], icons: [LOOK, OFF, BLOOM, BLOOMP, CLAR], vSel: 0x59, vUnsel: 0x24 },
-  { sid: 887, name: 'Shadow Tint', prop: 0x6250c8de, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x5a, vUnsel: 0x25 },
-  { sid: 462, name: 'Shadow Amount', prop: 0x6250c8dd, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a1, vUnsel: 0x26 },
-  { sid: 888, name: 'Highlight Tint', prop: 0x6250c8df, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x1a2, vUnsel: 0x27 },
-  { sid: 464, name: 'Highlight Amount', prop: 0x6250c8e1, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a3, vUnsel: 0x28 },
-  ...(HAS_SHARP ? [{ sid: 877, name: 'Sharpness', prop: 0x6250cc13 + 10, vals: ['Look', 'Off', 'Low', 'Med', 'Camera'], icons: [LOOK, OFF, LOW, MED, CAMERA], vSel: 0x1a4, vUnsel: 0x1a0 }] : []),
+  { sid: 890, name: 'Glow', prop: 0x6250c8e3, vals: ['Look', 'Off', 'Bloom', 'Bloom+', 'Clarity'], icons: [LOOK, OFF, BLOOM, BLOOMP, CLAR], vSel: 0x59, vUnsel: 0x24, strips: GLOW_V },
+  { sid: 887, name: 'Shadow Tint', prop: 0x6250c8de, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x5a, vUnsel: 0x25, strips: TINT_V },
+  { sid: 462, name: 'Shadow Amount', prop: 0x6250c8dd, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a1, vUnsel: 0x26, strips: AMT_V },
+  { sid: 888, name: 'Highlight Tint', prop: 0x6250c8df, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x1a2, vUnsel: 0x27, strips: TINT_V },
+  { sid: 464, name: 'Highlight Amount', prop: 0x6250c8e1, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a3, vUnsel: 0x28, strips: AMT_V },
+  ...(HAS_SHARP ? [{ sid: 877, name: 'Sharpness', prop: 0x6250cc13 + 10, vals: ['Look', 'Off', 'Low', 'Med', 'Camera'], icons: [LOOK, OFF, LOW, MED, CAMERA], vSel: 0x1a4, vUnsel: 0x1a0, strips: SHARP_V }] : []),
 ];
 const BORDER_ROW = 5 + XROWS.length;
 const NROWS = BORDER_ROW + 1;
@@ -218,7 +223,7 @@
       assert.deepEqual(d.vertIcons, initIcons);
 
       // Border row with Off (0), Black -3 (3), White +3 (8)
-      for (const [rawBorder, wantIcon4] of [[0, 0x56], [3, 0x58], [8, 0x57]]) {
+      for (const [rawBorder, wantIcon4] of [[0, bs(0)], [3, bs(3)], [8, bs(8)]]) {
         writeBuf(s, F5F1 + 11, Buffer.from([rawBorder]));
         seedDisp.writeUInt8(NROWS, 49);
         writeBuf(s, scratchBase, seedDisp);
@@ -232,7 +237,7 @@
         assert.equal(parseInt(r.debug.regs.d0, 16) >>> 0, 5);
         d = readDispInfo(s, scratchBase);
         assert.equal(d.vertCount, 5);
-        assert.deepEqual(d.vertIcons, [...XROWS.slice(-4).map((x) => x.vUnsel), wantIcon4], `border raw=${rawBorder}`);
+        assert.deepEqual(d.vertIcons, [...XROWS.slice(-4).map((x) => vu(x, readBuf(s, x.prop, 1)[0])), wantIcon4], `border raw=${rawBorder}`);
       }
       // Rows 5..7 mix stock-populated rows with extra rows
       for (const row of [5, 6, 7, 8]) {
@@ -242,8 +247,8 @@
           regs: { d0: NROWS, a2: 0x1234, a3: 0x5678 }, stack: [0, 0, 0, 0, scratchBase + 52, 0, row, 0, 0, scratchBase],
         });
         assert.equal(r.debug?.end, 'stop');
-        const all = [...initIcons, ...XROWS.map((x) => x.vUnsel)];
-        assert.deepEqual(readDispInfo(s, scratchBase).vertIcons, [...all.slice(row - 4, row), XROWS[row - 5].vSel], `viewport row=${row}`);
+        const all = [...initIcons, ...XROWS.map((x) => vu(x, readBuf(s, x.prop, 1)[0]))];
+        assert.deepEqual(readDispInfo(s, scratchBase).vertIcons, [...all.slice(row - 4, row), vs(XROWS[row - 5], readBuf(s, XROWS[row - 5].prop, 1)[0])], `viewport row=${row}`);
       }
       writeBuf(s, F5F1 + 11, Buffer.from([0]));
     }
@@ -390,10 +395,10 @@
         assert.equal(strOf(d.bannerStrId), `${x.name}: ${x.vals[v]}`, `${label}: banner`);
         assert.deepEqual(d.horizIcons, [0, 0, ...x.icons.map(([sel, unsel], k) => (k === v ? sel : unsel)), 0, 0], `${label}: strip`);
         assert.equal(d.horizSelSlot, 2 + v, `${label}: selected slot`);
-        assert.equal(d.vertIcons[4], x.vSel, `${label}: row icon`);
+        assert.equal(d.vertIcons[4], vs(x, v), `${label}: row icon`);
         for (let k = 0; k < 4; k++) {
           const l = row - 4 + k;
-          if (l >= 5) assert.equal(d.vertIcons[k], XROWS[l - 5].vUnsel, `${label}: slot ${k}`);
+          if (l >= 5) assert.equal(d.vertIcons[k], vu(XROWS[l - 5], readBuf(s, XROWS[l - 5].prop, 1)[0]), `${label}: slot ${k}`);
           else if (l < 4) assert.equal(d.vertIcons[k], unselStock[l], `${label}: slot ${k} = row ${l}`);
           else assert.ok(d.vertIcons[k] >= 0x2e && d.vertIcons[k] <= 0x32, `${label}: slot ${k} = Halo Color unselected`);
         }
@@ -411,8 +416,8 @@
     assert.equal(d5.horizAlign, 1, 'Row 5 disp_info+8 == 1');
     assert.equal(d5.showBanner, 1, 'Row 5 disp_info+2 == 1');
     assert.equal(d5.horizVisCount, 7, 'Row 5 disp_info+160 == 7');
-    assert.equal(d5.vertIcons[4], 0x56, 'Row 5 Off vertical icon == 0x56');
-    assert.deepEqual(d5.vertIcons.slice(0, 4), XROWS.slice(-4).map((x) => x.vUnsel), 'Border row slots 0..3');
+    assert.equal(d5.vertIcons[4], bs(0), 'Border Off row icon');
+    assert.deepEqual(d5.vertIcons.slice(0, 4), XROWS.slice(-4).map((x) => vu(x, readBuf(s, x.prop, 1)[0])), 'Border row slots 0..3');
     {
       const exp = expectedStripIcons(0);
       assert.deepEqual(d5.horizIcons, exp.out, 'Row 5 Off horizontal strip');
@@ -430,7 +435,7 @@
       assert.equal(readBuf(s, F5F1 + 11, 1)[0], wantRaw, `LEFT -> 0xF5F1[11]==${wantRaw}`);
       assert.equal(dl.modeSlot, 4);
       assert.equal(dl.vertCount, 5);
-      assert.equal(dl.vertIcons[4], 0x57, `White vertical icon == 0x57 (raw=${wantRaw})`);
+      assert.equal(dl.vertIcons[4], bs(wantRaw), `White row icon (raw=${wantRaw})`);
       const exp = expectedStripIcons(curIdx);
       assert.deepEqual(dl.horizIcons, exp.out, `White horizontal strip (idx=${curIdx})`);
       assert.equal(dl.horizSelSlot, exp.selSlot, `White disp_info+156 (idx=${curIdx})`);
@@ -442,11 +447,11 @@
 
     // Step RIGHT x5: White +3(8) -> +2(9) -> +1(10) -> Off(0) -> Black -1(1) -> Black -2(2)
     for (const [wantRaw, wantIcon, wantStr, curIdx] of [
-      [9,  0x57, 0x7f2d, 9],
-      [10, 0x57, 0x7f2c, 10],
-      [0,  0x56, 0x7f36, 0],
-      [1,  0x58, 0x7f31, 1],
-      [2,  0x58, 0x7f32, 2],
+      [9,  bs(9), 0x7f2d, 9],
+      [10, bs(10), 0x7f2c, 10],
+      [0,  bs(0), 0x7f36, 0],
+      [1,  bs(1), 0x7f31, 1],
+      [2,  bs(2), 0x7f32, 2],
     ]) {
       const dr = actRight();
       assert.equal(readBuf(s, F5F1 + 11, 1)[0], wantRaw, `RIGHT -> 0xF5F1[11]==${wantRaw}`);
@@ -472,7 +477,7 @@
     // Wrap test: Row 0 + UP -> Border; Border + DOWN -> Row 0
     const dWrapUp = actUp();
     assert.equal(dWrapUp.modeSlot, 4);
-    assert.equal(dWrapUp.vertIcons[4], 0x58, 'Wrap Row 0 -> Row 5 shows Black icon 0x58');
+    assert.equal(dWrapUp.vertIcons[4], bs(2), 'Wrap Row 0 -> Border shows B-2');
     const dWrapDn = actDown();
     assert.equal(dWrapDn.modeSlot, 5);
     assert.equal(dWrapDn.vertIcons[0], 0x149, 'Wrap Row 5 -> Row 0 restores EV selected icon 0x149');
--- a/port/scripts/emu_harness/verify_sidebar_draw_emu.mjs
+++ b/port/scripts/emu_harness/verify_sidebar_draw_emu.mjs
@@ -0,0 +1,93 @@
+#!/usr/bin/env node
+/**
+ * ART sidebar slot painter 0x60c501fd in om-emu (docs/art_sidebar_values.md, emulator-only): which sprites it draws per slot.
+ * c3d_draw_sprite (0x60c50eba) is replaced by a logger in a temporary copy of E140_EDITS; no GL output is involved.
+ *   - stock ids: one base + one icon per slot, same positions as stock
+ *   - composite ids (all 71 row x value x state combinations, every slot): base, name card, value strip
+ */
+import { tp } from './tmpdir.mjs';
+import assert from 'node:assert/strict';
+import path from 'node:path';
+import { spawnSync } from 'node:child_process';
+
+const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
+const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
+const EDITS = path.resolve(process.env.E140_EDITS);
+const OUT = tp('e140_sidebar_draw.json');
+const LOG = 0x63204000, CMD = 0x63205000;
+
+const py = spawnSync('python3', ['-c', `
+import sys, json
+sys.path.insert(0, 'port/scripts')
+import build_em10iv as b
+cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg); dec = bk[0x100]['dec']
+SRC = '''.am33_2
+.text
+.global _start
+_start:
+    mov ${LOG}, a2
+    mov (a2), d2
+    mov d2, d3
+    asl 4, d3
+    add a2, d3
+    add 16, d3
+    mov d3, a2
+    mov d0, (a2)
+    mov d1, (4, a2)
+    mov a0, d0
+    mov d0, (8, a2)
+    mov a1, d0
+    mov d0, (12, a2)
+    inc d2
+    mov d2, (${LOG})
+    ret [d2, d3, a2], 32
+'''
+AT, FN = 0x61224f00, 0x60c50eba
+blob, _ = b.assemble_asm(SRC, AT, {})
+jmp, _ = b.assemble_asm('.am33_2\\n.text\\n.global _start\\n_start:\\n jmp tgt\\n', FN, {'tgt': AT}, audit=False)
+s = json.load(open(${JSON.stringify(EDITS)}))
+for a, n, e in ((AT, blob, b'\\xff' * len(blob)), (FN, jmp, dec[FN - 0x60020020:FN - 0x60020020 + len(jmp)])):
+    s['edits'].append({'kind': '0x100', 'addr': hex(a), 'expect': e.hex(), 'new': n.hex(), 'why': 'draw logger (test only)'})
+    s['allowlisted_sites'].append([a, a + len(n)])
+json.dump(s, open(${JSON.stringify(OUT)}, 'w'))
+`], { cwd: ROOT, encoding: 'utf8' });
+assert.equal(py.status, 0, py.stderr);
+
+const GLOW = [0, 1, 5, 6, 7], TINT = [0, 1, 8, 9, 10], AMT = [0, 1, 2, 3, 4], SHARP = [0, 1, 2, 3, 11];
+const ids = [];
+for (const [unsel, sel, v] of [[0x24, 0x59, GLOW], [0x25, 0x5a, TINT], [0x26, 0x1a1, AMT], [0x27, 0x1a2, TINT], [0x28, 0x1a3, AMT], [0x1a0, 0x1a4, SHARP]]) {
+  for (const x of v) ids.push(0x8000 | (x << 9) | unsel, 0x8000 | ((x + 12) << 9) | sel);
+}
+ids.push(0x8000 | (13 << 9) | 0x56);
+for (let v = 1; v <= 10; v++) ids.push(0x8000 | ((23 + v) << 9) | 0x56);
+assert.equal(new Set(ids).size, 71);
+
+const BASE = [0x14a, 0x14c, 0x14d, 0x14d, 0x14e], BASE_Y = [352, 282, 214, 146, 78], ICON_Y = [363, 293, 225, 157, 89];
+const want = (v) => v.flatMap((id, i) => [[9, BASE[i], 0, BASE_Y[i]],
+  ...(id & 0x8000 ? [[5, id & 0x1ff, 17, ICON_Y[i]], [5, 0xc0 + ((id >> 9) & 63), 17, ICON_Y[i]]] : [[5, id, 17, ICON_Y[i]]])]);
+
+const s = await openSession({ model: 'E140', patch: [OUT], say: () => {} });
+try {
+  assert.equal(s.step('wait:1500').ok, true);
+  const write = (a, b) => assert.equal(s.input({ type: 'debug', op: 'write', addr: a, hex: b.toString('hex') }).debug?.ok, true);
+  const draw = (v) => {
+    const c = Buffer.alloc(48);
+    c[4] = 3; c[5] = 5; c[46] = 1;   // option strip mode, 5 rows, no EV ring
+    v.forEach((id, i) => c.writeUInt16LE(id, 6 + 2 * i));
+    BASE.forEach((id, i) => c.writeUInt16LE(id, 16 + 2 * i));
+    write(CMD, c); write(LOG, Buffer.alloc(1024));
+    const r = s.input({ type: 'debug', op: 'call', fn: 0x60c501fd, frame: [0xf0, 140], stops: [0x60c50488], limit: 2000000, regs: { a0: CMD } });
+    assert.equal(r.debug?.end, 'stop', JSON.stringify(r).slice(0, 300));
+    const b = Buffer.from(s.input({ type: 'debug', op: 'read', addr: LOG, size: 1024 }).debug.hex, 'hex');
+    return Array.from({ length: b.readUInt32LE(0) }, (_, i) => 16 + 16 * i)
+      .map((o) => [b.readUInt32LE(o), b.readUInt32LE(o + 4), b.readFloatLE(o + 8), b.readFloatLE(o + 12)]);
+  };
+  const stock = [0x148, 0x01, 0x1f, 0x29, 0x2e];
+  assert.deepEqual(draw(stock), want(stock), 'stock ids');
+  for (let i = 0; i < ids.length; i++) {
+    const v = [0, 1, 2, 3, 4].map((k) => ids[(i + k) % ids.length]);
+    assert.deepEqual(draw(v), want(v), `composite ids from ${i}`);
+  }
+} finally { s.close(); }
+console.log('verify_sidebar_draw_emu: PASS, 71 row icons x 5 slots (emulator-only)');
+process.exit(0);
```
<!-- diff end -->
