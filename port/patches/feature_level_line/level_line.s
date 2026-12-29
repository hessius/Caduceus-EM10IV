/* Level line: a line that turns with the camera in place of the stock level gauge, held level (Displayed Grid page, row Level Gauge).
 * Doc: port/docs/v0.5.4_lines.md. Hook sites in Sec 6, this code in the Sec 1 extension. No RAM: while the line is on, bytes 5..8 of the
 * gauge's own model (sent to its panel by stock code when they change) carry a mark and the angle step, and the picture pointer
 * ll_ptrs[step] of the gauge's bar widget says what to draw. */
    .am33_2
    .text
    .global _start
    .equ  LL_MARK, 0x4C              /* stock writes 2 or 3 there */
    .equ  LL_MAX, 200                /* 20.0 degrees; step n = 0.2 degrees * (n - 100) */
    .equ  LL_W, 520
    .equ  LL_H, 180
    .equ  LL_GAP, 40                 /* open around the middle */
    .equ  LL_LEN, 240
_start:

/* Hook 0x60e2faea (6 B), gauge builder: a2 = gauge bytes, a3 = model, (18,sp) = roll in 0.1 degree, frame 40. */
ll_model:
    movbu (a2), d0
    cmp   2, d0                      /* landscape, also lens up or down */
    beq   1f
    cmp   6, d0                      /* the same, reading not settled */
    bne   .Lm_stock
1:
    mov   0xF5F1, d0
    mov   LL_IDX, d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    extbu d0
    cmp   1, d0
    bne   .Lm_stock
    movhu (18, sp), d1
    exth  d1
    cmp   LL_MAX, d1
    ble   2f
    mov   LL_MAX, d1
2:
    cmp   -LL_MAX, d1
    bge   3f
    mov   -LL_MAX, d1
3:
    movbu (6, a2), d0
    cmp   LL_MARK, d0
    bne   4f
    movbu (a2), d0
    cmp   6, d0
    beq   5f                         /* not settled: the last line stays */
    movbu (7, a2), d0
    add   d0, d0
    add   -LL_MAX, d0
    sub   d1, d0                     /* less than 0.2 degree from the line shown: no new one */
    cmp   1, d0
    bgt   4f
    cmp   -1, d0
    bge   5f
4:
    add   LL_MAX+1, d1
    lsr   1, d1
    movbu d1, (7, a2)
5:
    mov   2, d0
    movbu d0, (a2)
    mov   3, d0
    movbu d0, (5, a2)
    mov   LL_MARK, d0
    movbu d0, (6, a2)
    clr   d0
    movbu d0, (8, a2)
    ret   [d2, d3, a2, a3], 40
.Lm_stock:
    mov   5, a1
    add   a2, a1
    mov   3, d0
    jmp   E140_LL_MODEL_RESUME

/* Hook 0x60db125c (6 B), gauge panel: a2 = panel, bytes at +1020. Before the stock switch over its forms. */
ll_panel:
    movbu (1020, a2), d0
    cmp   2, d0
    bne   1f
    movbu (1026, a2), d0
    cmp   LL_MARK, d0
    bne   1f
    mov   a2, a0
    call  ll_show, [d2, d3, a2, a3], 32
    jmp   E140_LL_PANEL_DONE
1:
    mov   a2, a0
    call  ll_restore, [d2, d3, a2, a3], 24
    movbu (1020, a2), d0
    cmp   0, d0
    jmp   E140_LL_PANEL_RESUME       /* the flags stay as cmp left them */

/* a0 = panel: gives the bar widget back when the line was in it */
ll_restore:
    mov   (908, a0), a3
    mov   (172, a3), d0
    mov   ll_ptrs, d1
    sub   d1, d0
    cmp   4*(LL_MAX+1), d0
    bcc   9f
    mov   a3, a0
    clr   d0
    mov   0, a1
    call  E140_SET_IMAGE_PTR, [d2, d3, a2, a3], 24
    mov   a3, a0
    clr   d0
    mov   LL_PAL_STOCK, d1
    call  E140_SET_PALETTE, [d2, d3, a2], 16
    mov   a3, a0
    clr   d0
    call  E140_SET_VISIBLE, [d2, d3, a2], 16
9:
    ret   [d2, d3, a2, a3], 24

/* a0 = panel: shows ll_ptrs[step]. (4..11,sp) = the box {x0, y0, x1, y1} */
ll_show:
    mov   a0, a2
    mov   (908, a2), a3
    movbu (1027, a2), d0
    cmp   LL_MAX, d0
    ble   1f
    mov   LL_MAX, d0
1:
    asl2  d0
    add   ll_ptrs, d0
    mov   d0, d3                     /* d3 = the new picture */
    mov   (E140_BAR_RECT), a0        /* the stock box for this display: 262 wide, centred */
    movhu (a0), d2
    exth  d2
    add   131-LL_W/2, d2             /* d2 = left edge of ours */
    mov   (172, a3), d0
    cmp   d3, d0
    bne   2f
    movhu (8, a3), d1
    exth  d1
    cmp   d2, d1
    beq   5f                         /* nothing new */
2:
    mov   ll_ptrs, d1
    sub   d1, d0
    cmp   4*(LL_MAX+1), d0
    bcc   3f
    movhu (8, a3), d1
    exth  d1
    cmp   d2, d1
    beq   4f                         /* ours already: only the picture */
3:
    mov   a2, a0
    call  E140_GAUGE_HIDE, [d2, d3, a2, a3], 20
    movhu d2, (4, sp)
    add   LL_W-1, d2
    movhu d2, (8, sp)
    mov   240-LL_H/2, d0
    movhu d0, (6, sp)
    mov   240+LL_H/2-1, d0
    movhu d0, (10, sp)
    mov   a3, a0
    mov   sp, a1
    add   4, a1
    call  E140_SET_RECT, [d2, d3, a2, a3], 48
    mov   a3, a0
    clr   d0
    call  E140_SELECT_ICON, [d2, a2], 12
    mov   a3, a0
    clr   d0
    mov   LL_PAL, d1
    call  E140_SET_PALETTE, [d2, d3, a2], 16
4:
    mov   a3, a0
    clr   d0
    mov   d3, a1
    call  E140_SET_IMAGE_PTR, [d2, d3, a2, a3], 24
5:
    mov   a3, a0
    mov   1, d0
    call  E140_SET_VISIBLE, [d2, d3, a2], 16
    ret   [d2, d3, a2, a3], 32

/* Hook 0x60d058e2 (6 B) in osd_icon_draw: (20,sp) = picture header, a1 = pointer to it (for a header of ours), d3 = x, d2 = y, a3 = gc. */
ll_draw:
    mov   (20, sp), d0
    mov   ll_hdr, d1
    cmp   d1, d0
    bne   1f
    mov   a1, d0
    mov   ll_ptrs, d1
    sub   d1, d0
    lsr   2, d0
    call  ll_paint, [d2, d3, a2, a3], 64
    ret   [d2, d3, a2, a3], 40
1:
    mov   (20, sp), a1
    exth  d3
    mov   (16, a1), d1
    jmp   E140_LL_DRAW_RESUME

/* ll_paint: d0 = step 0..200, d3 = x, d2 = y, a3 = gc.
 * (4,sp) = cx, (8,sp) = first row of the level line, (12,sp) = colour, (16,sp) = slope sign, (20,sp) = tan Q16, (24,sp) = start of the run */
ll_paint:
    exth  d3
    exth  d2
    add   LL_W/2, d3
    mov   d3, (4, sp)
    add   LL_H/2-1, d2
    mov   d2, (8, sp)
    mov   1, d1
    add   -LL_MAX/2, d0
    cmp   0, d0
    bge   1f
    not   d0
    inc   d0
    mov   -1, d1
1:
    mov   d1, (16, sp)
    mov   LL_WHITE, d1
    cmp   1, d0
    bgt   2f
    mov   LL_GREEN, d1               /* within 0.3 degree */
2:
    mov   d1, (12, sp)
    add   d0, d0
    add   ll_tan, d0
    mov   d0, a0
    movhu (a0), d0
    mov   d0, (20, sp)
    mov   sp, a2                     /* a2 = these locals for the two routines below */
    /* the level marks at both ends */
    mov   d3, d0
    add   -LL_W/2+2, d0
    mov   d0, d1
    add   13, d1
    mov   d2, a0
    call  ll_bar, [d2, d3, a2, a3], 32
    mov   (4, sp), d0
    add   LL_W/2-16, d0
    mov   d0, d1
    add   13, d1
    mov   d2, a0
    call  ll_bar, [d2, d3, a2, a3], 32
    /* the line: one bar for each run of columns on the same row */
    mov   (20, sp), d1
    mov   LL_GAP, d0
    mov   d0, (24, sp)
    mul   d1, d0
    add   0x8000, d0
    mov   d0, d3                     /* d3 = height, Q16, rounded */
    mov   LL_GAP, d2                 /* d2 = column */
3:
    mov   d3, d1
    lsr   16, d1                     /* the row of this run */
4:
    inc   d2
    cmp   LL_LEN, d2
    bge   5f
    mov   (20, sp), d0
    add   d0, d3
    mov   d3, d0
    lsr   16, d0
    cmp   d1, d0
    beq   4b
5:
    mov   d2, d0
    call  ll_run, [d2, d3, a2, a3], 32
    mov   d2, (24, sp)
    cmp   LL_LEN, d2
    blt   3b
    ret   [d2, d3, a2, a3], 64

/* ll_run: columns (24,a2) .. d0 - 1 at height d1, right of the middle and mirrored on the left */
ll_run:
    mov   d0, d2
    mov   d1, d3
    mov   (16, a2), d0
    cmp   0, d0
    bge   1f
    not   d3
    inc   d3
1:
    mov   (4, a2), d0
    mov   d0, d1
    add   d2, d1
    add   -1, d1
    mov   (24, a2), a0
    add   a0, d0
    mov   (8, a2), a0
    add   d3, a0
    call  ll_bar, [d2, d3, a2, a3], 32
    mov   (4, a2), d0
    mov   d0, d1
    sub   d2, d0
    mov   (24, a2), d2
    sub   d2, d1
    add   -1, d1
    mov   (8, a2), a0
    sub   d3, a0
    call  ll_bar, [d2, d3, a2, a3], 32
    ret   [d2, d3, a2, a3], 32

/* ll_bar: x d0 .. d1, rows a0 and a0 + 1 in colour (12,a2), one dark row above and below */
ll_bar:
    movhu d0, (4, sp)
    movhu d1, (8, sp)
    mov   a0, d2
    add   -1, d2
    movhu d2, (6, sp)
    add   3, d2
    movhu d2, (10, sp)
    mov   a3, a0
    mov   sp, a1
    add   4, a1
    mov   LL_DARK, d0
    call  fill_rect, [d2, d3, a2, a3], 48
    add   -2, d2
    movhu d2, (6, sp)
    inc   d2
    movhu d2, (10, sp)
    mov   a3, a0
    mov   sp, a1
    add   4, a1
    mov   (12, a2), d0
    call  fill_rect, [d2, d3, a2, a3], 48
    ret   [d2, d3, a2, a3], 32
