/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — ART Direct Select C3D Atlas #3 Tiles
 *
 * Hooking sole caller of vgCreateImageDataDMP (0x6135efd0) inside
 * c3d_load_atlas (0x60c50cb5) at 0x60c50d86.
 *
 * When Atlas #3 (1024x512, 0x200000 B uncached GPU DRAM, DMP 8x8 Morton
 * ABGR8888, OpenVG Y-up) is uploaded from comp 0x106[4], art_atlas_draw
 * overwrites ONLY the 43 96x72 ART filter sample sprites (sprites 37..79
 * in 0x60f06ff4) with numbered slot tiles ("1.1", "1.2", "2", ..., "16").
 * Sprites 0..36 (non-ART icons) and all other atlases remain 100% stock.
 *
 * Placement: Proven Section 7 FF tail (0x61378c80 .. <0x61378fe0, 864 B max).
 * STRICT ABI: No `clr aN` (use `mov 0,aN`); preserve [d0,d1,a0,a1] + stack
 *             args (36,sp)/(40,sp) across hook call before jmp to callee.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global art_atlas_hook
    .global art_atlas_draw
    .global morton_x4
    .global morton_y4
    .global font_5x7
    .global slot_table

/* Stack frame offsets for art_atlas_draw (frame = 80; saved regs at 64..79) */
    .equ CTX_BUF,   0       /* 12-byte ctx struct {buf, rect_x, rect_y} */
    .equ CTX_RX,    4
    .equ CTX_RY,    8
    .equ ST_IDX,    12      /* sprite loop index 0..42 */
    .equ ST_GLYPHS, 16      /* 4 bytes: glyphs[0..3] */
    .equ ST_NCHARS, 20
    .equ ST_CX,     24
    .equ ST_CIDX,   28
    .equ ST_GW,     32
    .equ ST_GY,     36
    .equ ST_GX,     40
    .equ ST_DY,     44
    .equ ST_DX,     48
    .equ ST_ROWCOL, 52
    .equ ST_SAVE_D2, 56     /* saved d2 across write_px calls */
    .equ ST_SAVE_D3, 60     /* saved d3 across write_px calls */

    .equ COL_BORDER, 0x5A6270FF
    .equ COL_ACCENT, 0xE8A838FF
    .equ COL_BG,     0x1C1F26FF
    .equ COL_WHITE,  0xFFFFFFFF

    .equ SPRITE_W,   96
    .equ SPRITE_H,   72
    .equ LABEL_Y0,   23

_start:
/* ----------------------------------------------------------------------------
 * Hook entry @ 0x60c50d86: call art_atlas_hook,[d2,d3,a2,a3],32
 * Entry state from c3d_load_atlas (0x60c50cb5):
 *   d0 = 0x401, d1 = width, a0 = buf_ptr, a1 = height, a3 = &desc{u16 id,w,h}
 *   (36,sp) = size, (40,sp) = quality (do NOT touch caller frame >= 0!)
 * ---------------------------------------------------------------------------- */
art_atlas_hook:
    movhu   (a3),d2
    cmp     3,d2                  /* atlas_id == 3? */
    bne     .Lpass
    cmp     1024,d1               /* w == 1024? */
    bne     .Lpass
    cmp     512,a1                /* h == 512? */
    bne     .Lpass
    cmp     0,a0                  /* buf != NULL? */
    beq     .Lpass
    mov     (36,sp),d2
    cmp     0x200000,d2           /* size == 2 MiB? */
    bne     .Lpass

    /* Preserve vgCreateImageDataDMP args */
    mov     d0,d2
    mov     d1,d3
    mov     a0,a2
    mov     a1,a3
    call    art_atlas_draw,[d2,d3,a2,a3],80
    mov     d2,d0
    mov     d3,d1
    mov     a2,a0
    mov     a3,a1
.Lpass:
    jmp     E140_VG_CREATE_IMG

/* ----------------------------------------------------------------------------
 * art_atlas_draw(a0 = buf_ptr)
 * Standalone callable in om-emu: overwrites all 43 ART sprites (37..79).
 * Frame [d2,d3,a2,a3],80.
 * ---------------------------------------------------------------------------- */
art_atlas_draw:
    mov     a0,(CTX_BUF,sp)
    mov     0,d0
    mov     d0,(ST_IDX,sp)

.Ltile_loop:
    mov     (ST_IDX,sp),d0
    add     37,d0                 /* sprite_idx = 37 + i */
    asl     3,d0                  /* * 8 bytes per {x,y,w,h} */
    mov     E140_ATLAS3_RECTS,a0
    add     d0,a0
    movhu   (4,a0),d1             /* w */
    cmp     SPRITE_W,d1
    bne     .Lnext_tile
    movhu   (6,a0),d1             /* h */
    cmp     SPRITE_H,d1
    bne     .Lnext_tile
    movhu   (0,a0),d1             /* rect_x */
    cmp     928,d1
    bhi     .Lnext_tile
    movhu   (2,a0),d2             /* rect_y */
    cmp     440,d2
    bhi     .Lnext_tile

    mov     d1,(CTX_RX,sp)
    mov     d2,(CTX_RY,sp)

    /* a2 -> ctx {buf, rect_x, rect_y} for write_px */
    mov     sp,a2
    add     CTX_BUF,a2

    /* ---- Pass 1: 96x72 background + border + top accent stripe ---- */
    mov     0,d3                    /* sy = 0..71 */
.Lbg_y:
    cmp     2,d3
    blt     .Lrc_bdr
    cmp     70,d3
    bge     .Lrc_bdr
    cmp     5,d3
    blt     .Lrc_acc
    mov     COL_BG,d0
    bra     .Lrc_set
.Lrc_acc:
    mov     COL_ACCENT,d0
    bra     .Lrc_set
.Lrc_bdr:
    mov     COL_BORDER,d0
.Lrc_set:
    mov     d0,(ST_ROWCOL,sp)

    /* Compute row base ptr in a3: buf + ((ay >> 3) << 15) + morton_y4[ay & 7] */
    mov     71,d0
    sub     d3,d0
    mov     (CTX_RY,sp),d1
    add     d1,d0                 /* d0 = ay */
    mov     d0,a1                 /* a1 = ay */
    lsr     3,d0
    asl     15,d0                 /* (ay >> 3) << 15 */
    mov     a1,d1
    and     7,d1
    mov     morton_y4,a0
    movbu   (d1,a0),d1
    add     d1,d0
    mov     (CTX_BUF,sp),a3
    add     d0,a3                 /* a3 = row_base */

    mov     (CTX_RX,sp),a1        /* a1 = ax (starts at rect_x) */
    mov     0,d2                    /* sx = 0..95 */
.Lbg_x:
    mov     a1,d0
    and     -8,d0
    asl     8,d0                  /* (ax >> 3) << 8 */
    mov     a1,d1
    and     7,d1
    mov     morton_x4,a0
    movbu   (d1,a0),d1
    add     d1,d0
    add     a3,d0
    mov     d0,a0                 /* a0 = target pixel address */

    cmp     2,d2
    blt     .Lpx_bdr
    cmp     94,d2
    bge     .Lpx_bdr
    mov     (ST_ROWCOL,sp),d0
    bra     .Lpx_w
.Lpx_bdr:
    mov     COL_BORDER,d0
.Lpx_w:
    mov     d0,(a0)
    inc     a1
    inc     d2
    cmp     SPRITE_W,d2
    blt     .Lbg_x

    inc     d3
    cmp     SPRITE_H,d3
    blt     .Lbg_y

    /* ---- Pass 2: Decode slot label (1..4 chars) and draw 4x 5x7 glyphs ---- */
    mov     slot_table,a0
    mov     (ST_IDX,sp),d0
    movbu   (d0,a0),d2            /* packed: (art-1)<<4 | sub */
    mov     d2,d3
    lsr     4,d3                  /* d3 = art-1 (0..15) */
    and     15,d2                 /* d2 = sub (0..15) */
    inc     d3                    /* d3 = art (1..16) */

    mov     sp,a0
    add     ST_GLYPHS,a0
    mov     0,d1                    /* d1 = nchars */
    mov     20,d0                 /* d0 = total_w (at least 1 digit = 20px) */
    cmp     10,d3
    blt     .L1dig
    mov     1,d0
    movbu   d0,(a0)
    inc     a0
    mov     10,d1
    sub     d1,d3
    movbu   d3,(a0)
    inc     a0
    mov     2,d1
    mov     44,d0                 /* 20 + 4 + 20 */
    bra     .Lchk_sub
.L1dig:
    movbu   d3,(a0)
    inc     a0
    mov     1,d1
.Lchk_sub:
    cmp     0,d2
    beq     .Lchars_ok
    mov     10,d0                 /* dot '.' */
    movbu   d0,(a0)
    inc     a0
    movbu   d2,(a0)
    add     2,d1
    add     36,d0                 /* + 4 + 8 + 4 + 20 */
.Lchars_ok:
    mov     d1,(ST_NCHARS,sp)
    mov     SPRITE_W,d1
    sub     d0,d1
    lsr     1,d1                  /* x0 = (96 - total_w) >> 1 */
    mov     d1,(ST_CX,sp)
    mov     0,d0
    mov     d0,(ST_CIDX,sp)

.Lchar_loop:
    mov     (ST_CIDX,sp),d0
    mov     (ST_NCHARS,sp),d1
    cmp     d1,d0
    bge     .Lnext_tile

    mov     sp,a0
    add     ST_GLYPHS,a0
    movbu   (d0,a0),d0            /* g = glyphs[cidx] */
    mov     5,d1
    cmp     10,d0
    bne     .Lgw_ok
    mov     2,d1
.Lgw_ok:
    mov     d1,(ST_GW,sp)

    /* a3 = &font_5x7[g * 7] */
    mov     d0,d1
    asl     3,d1
    sub     d0,d1
    mov     font_5x7,a3
    add     d1,a3

    mov     0,d0
    mov     d0,(ST_GY,sp)
.Lgy_loop:
    mov     (ST_GY,sp),d0
    movbu   (d0,a3),d3            /* row byte bits */
    mov     0,d0
    mov     d0,(ST_GX,sp)
.Lgx_loop:
    mov     (ST_GW,sp),d1
    mov     (ST_GX,sp),d0
    sub     d0,d1
    add     -1,d1                 /* bit = gw - 1 - gx */
    mov     1,d0
    asl     d1,d0
    and     d3,d0
    cmp     0,d0
    beq     .Lnext_gx

    /* Draw 4x4 white block at (cx + gx*4, 23 + gy*4) */
    mov     0,d0
    mov     d0,(ST_DY,sp)
.Ldy_loop:
    mov     0,d0
    mov     d0,(ST_DX,sp)
.Ldx_loop:
    mov     (ST_GX,sp),d0
    asl     2,d0
    mov     (ST_DX,sp),d1
    add     d1,d0
    mov     (ST_CX,sp),d1
    add     d1,d0                 /* d0 = sx */

    mov     (ST_GY,sp),d1
    asl     2,d1
    add     LABEL_Y0,d1
    mov     (ST_DY,sp),a0
    add     a0,d1                 /* d1 = sy */
    mov     COL_WHITE,d2
    /* Save d2,d3 across call */
    mov     d2,(ST_SAVE_D2,sp)
    mov     d3,(ST_SAVE_D3,sp)
    call    write_px,[d2,d3],8
    mov     (ST_SAVE_D2,sp),d2
    mov     (ST_SAVE_D3,sp),d3

    mov     (ST_DX,sp),d0
    inc     d0
    mov     d0,(ST_DX,sp)
    cmp     4,d0
    blt     .Ldx_loop

    mov     (ST_DY,sp),d0
    inc     d0
    mov     d0,(ST_DY,sp)
    cmp     4,d0
    blt     .Ldy_loop

.Lnext_gx:
    mov     (ST_GX,sp),d0
    inc     d0
    mov     d0,(ST_GX,sp)
    mov     (ST_GW,sp),d1
    cmp     d1,d0
    blt     .Lgx_loop

    mov     (ST_GY,sp),d0
    inc     d0
    mov     d0,(ST_GY,sp)
    cmp     7,d0
    blt     .Lgy_loop

    /* cx += gw * 4 + 4 */
    mov     (ST_GW,sp),d0
    asl     2,d0
    add     4,d0
    mov     (ST_CX,sp),d1
    add     d0,d1
    mov     d1,(ST_CX,sp)

    mov     (ST_CIDX,sp),d0
    inc     d0
    mov     d0,(ST_CIDX,sp)
    bra     .Lchar_loop

.Lnext_tile:
    mov     (ST_IDX,sp),d0
    inc     d0
    mov     d0,(ST_IDX,sp)
    cmp     43,d0
    blt     .Ltile_loop

    ret     [d2,d3,a2,a3],80

/* ----------------------------------------------------------------------------
 * write_px(d0 = sx, d1 = sy, d2 = color, a2 = &{buf, rx, ry})
 * Clobbers ONLY d0, d1, a0, a1; preserves d2, d3, a2, a3.
 * Frame [d2,d3],8 (saves d2,d3 = 8 bytes).
 * ---------------------------------------------------------------------------- */
write_px:
    mov     71,a0
    sub     d1,a0
    mov     (8,a2),d1             /* ry */
    add     a0,d1                 /* d1 = ay */
    mov     d1,a1                 /* save ay in a1 */
    and     7,d1
    mov     morton_y4,a0
    movbu   (d1,a0),d1            /* ym4 */
    mov     (0,a2),a0             /* buf */
    add     d1,a0                 /* buf + ym4 */
    mov     a1,d1                 /* ay */
    lsr     3,d1
    asl     15,d1                 /* (ay >> 3) << 15 */
    add     d1,a0                 /* a0 = row_base */

    mov     (4,a2),d1             /* rx */
    add     d1,d0                 /* d0 = ax */
    mov     d0,a1                 /* save ax in a1 */
    and     -8,d0
    asl     8,d0                  /* (ax >> 3) << 8 */
    add     d0,a0
    mov     a1,d1
    and     7,d1
    mov     morton_x4,a1
    movbu   (d1,a1),d1
    mov     d2,(d1,a0)
    ret     [d2,d3],8

/* ----------------------------------------------------------------------------
 * Data Tables (non-executable)
 * ---------------------------------------------------------------------------- */
morton_x4:
    .byte 0, 4, 16, 20, 64, 68, 80, 84

morton_y4:
    .byte 0, 8, 32, 40, 128, 136, 160, 168

font_5x7:
    /* '0'..'9', '.' */
    .byte 0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E
    .byte 0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E
    .byte 0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F
    .byte 0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E
    .byte 0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02
    .byte 0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E
    .byte 0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08
    .byte 0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E
    .byte 0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C
    .byte 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x03

slot_table:
    /* (art_num_1_16 << 4) | sub_0_15 for sprites 37..79 (43 entries) */
    .byte 0x11, 0x12, 0x20, 0x31, 0x32, 0x40
    .byte 0x50, 0x51, 0x52, 0x53, 0x54
    .byte 0x50, 0x51, 0x52, 0x53, 0x54
    .byte 0x61, 0x62, 0x63
    .byte 0x71, 0x72
    .byte 0x81, 0x82
    .byte 0x90
    .byte 0xA1
    .byte 0xA2, 0xA2, 0xA2, 0xA2, 0xA2
    .byte 0xB1, 0xB2
    .byte 0xC1, 0xC2
    .byte 0xD1, 0xD2, 0xD3
    .byte 0xE1, 0xE2, 0xE3
    .byte 0xF1, 0xF2
    .byte 0x00
