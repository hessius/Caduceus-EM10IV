# ART quick menu sidebar: show each row's current value (spec, rc9)

Status: research in progress. Camera input (camera-tested, 2026-12-16, rc8): all rows work, but Glow / tints / amounts / Sharpness icons never change and Border shows only WHT/BLK.

## Findings so far (analysis/guess from disassembly unless noted)
- rc8 limit re-checked: separate name+value tiles need 6 rows x 5 values x 2 states + 11 Border = 71 tiles of 56x48; free + reusable area in A0..A3 holds about 41. True limit, for full tiles.
- The slot painter is `0x60c501fd` (a0 = 48 B command, C3D mode 6, Sec 6). It already draws two sprites per slot: base pill (set 9, u16 cmd+16[i], x=0, y=78+68k) then icon (set 5, u16 cmd+6[i], x=17, y=89+68k).
- Icon draw call sites: slot 0 `0x60c50425`, slots 1..4 `0x60c50476`, both 5 B `call 0x60c50eba,[d2,d3,a2],32` (d0=set, d1=id, a0=x float, a1=y float). Origin lower left.
- Blend mode set by the loader 0x60c50cb5: (0x1104, 0x2001) = VG_BLEND_SRC_OVER.

## Candidate design
Composite id 0x8000 | value_idx << 9 | name sprite id in disp_info+52[i]; a stub at both call sites draws the name card (56x48), then a 56x24 value strip at the same (x, y), which lands at the bottom of the card. 34 strips: 12 values x 2 colours + 10 Border. A1 free area x 392..504, y 0..240 (20) + A2 y 480 row (9) + A2 x 416, y 48..192 (6).
Values for unselected rows: 4th u16 of the icon entry (spare today) = v_unsel.

## Rejected
- 71 full tiles: no room. In-place repaint: buffer stays at 0x626548e4[aid], but image ownership/cache after vgCreateImageDataDMP is unknown.

## Done / Next steps / commands
- Next: prove ids pass unmodified disp_info -> 65515 -> 48 B command; size budgets; emulate 0x60c501fd.

## Progress log
- Packet path checked in disassembly: 0x60d59c3a (u32 -> u16), 0x60798174 (memcpy 10 B), 0x602ec30c (movhu copy) -> 48 B command cmd+6. Icon ids are copied as plain u16, no range check. (analysis/guess)
- om-emu prototype (scratch, rc8 recipe + stub): stock 0x60c501fd draws per slot (set 9 base at x 0) then (set 5 icon at x 17); y = 363, 293, 225, 157, 89 for slots 0..4. cmd+4 must not be 4.
- Budgets in rc8: atlas module 3596/4032 B, art_ux 7602/8192 B, icon data 0x61224000..0x61224a60 of 0x61225000.

## Appendix: prototype diff against ddf343b (scratch copy, builds; 24 B left in the atlas module)
```diff
diff -ru port/patches/feature_art_atlas/art_atlas.s port/patches/feature_art_atlas/art_atlas.s
--- port/patches/feature_art_atlas/art_atlas.s
+++ port/patches/feature_art_atlas/art_atlas.s
@@ -32,8 +32,10 @@
     .global art_atlas_draw
     .global data_start
 
-    .equ N_A2_FIXED, (33 + 15 * ENABLE_BORDER)  /* a2_fixed_tbl entries */
+    .equ N_A2_FIXED, (33 + 13 * ENABLE_BORDER)  /* a2_fixed_tbl entries */
     .equ N_A3_FIXED, (27 + 10 * ENABLE_BORDER)  /* a3_fixed_tbl entries */
+    .equ N_A1_STRIPS, 20                        /* strip_tbl entries in Atlas #1 (ENABLE_BORDER) */
+    .equ N_A2_STRIPS, 14                        /* ... and in Atlas #2 */
     .equ N_A0_FIXED, 8                          /* a0_fixed_tbl entries (ENABLE_BORDER) */
 
     .equ COL_TRANS,  0x00000000
@@ -266,6 +268,12 @@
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
@@ -289,6 +297,12 @@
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
@@ -695,6 +709,19 @@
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
@@ -703,6 +730,22 @@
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
@@ -766,7 +809,92 @@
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
@@ -982,6 +1110,11 @@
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
@@ -1432,6 +1565,7 @@
     .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F  /* Z */
 .if ENABLE_BORDER
     .byte 0x00, 0x04, 0x04, 0x1F, 0x04, 0x04, 0x00  /* 37: '+' */
+    .byte 0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00  /* 38: '-' */
 .endif
 
 sprite_to_slot:
@@ -1492,12 +1626,8 @@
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
@@ -1510,20 +1640,46 @@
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
@@ -1569,23 +1725,28 @@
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
diff -ru port/patches/feature_art_atlas/patch.py port/patches/feature_art_atlas/patch.py
--- port/patches/feature_art_atlas/patch.py
+++ port/patches/feature_art_atlas/patch.py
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
diff -ru port/patches/feature_art_ux/art_ux.s port/patches/feature_art_ux/art_ux.s
--- port/patches/feature_art_ux/art_ux.s
+++ port/patches/feature_art_ux/art_ux.s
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
diff -ru port/patches/feature_art_ux/patch.py port/patches/feature_art_ux/patch.py
--- port/patches/feature_art_ux/patch.py
+++ port/patches/feature_art_ux/patch.py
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
```
