/* Cross and Ticks: two more values (10, 11) of the camera's Displayed Grid (settings 155 stills, 447 movie).
 * Doc: port/docs/v0.5.4_lines.md. All hook sites are in Sec 6, this code in the Sec 1 extension.
 * The stock grid widget (26) carries them. The picture pointer itself says what to draw (gc_ptrs[n]), so no RAM is used:
 *   n = kind (0 Cross, 1 Ticks) * 21 + display (0 LCD, 1 EVF, 2 HDMI) * 7 + aspect. */
    .am33_2
    .text
    .global _start
_start:

/* Hook 0x60e2753d (6 B), end of the grid builder: (36,sp) = grid value, (52,sp) = aspect, (32,sp) = &picture id, (8,sp) = model.
 * The value stays 0 on every screen where stock shows no grid. */
gc_build:
    mov   (36, sp), d3
    add   -10, d3                    /* 0 Cross, 1 Ticks */
    cmp   2, d3
    bcc   .Lb_stock
    mov   (52, sp), d0
    mov   gc_asp, a0
    clr   d2
1:
    movbu (a0), d1
    cmp   d0, d1
    beq   2f
    inc   a0
    inc   d2
    cmp   7, d2
    blt   1b
    bra   .Lb_stock                  /* an aspect we do not know: nothing, as stock */
2:
    mov   (8, sp), a0
    mov   (2692, a0), d1
    clr   d0
    cmp   1, d1
    beq   3f
    mov   (1020, a0), d0
    cmp   1, d0
    mov   14, d0
    beq   3f
    mov   7, d0
    cmp   5, d1
    bne   3f
    mov   (1448, a0), d1
    cmp   3, d1
    bcc   3f
    cmp   0, d1
    beq   3f
    clr   d0
3:
    add   d0, d2
    cmp   0, d3
    beq   4f
    add   21, d2
4:
    add   GC_RID, d2
    mov   (32, sp), a0
    movhu d2, (a0)
    mov   (8, sp), a0
    call  E140_GRID_COLOUR, [d2, a2, a3], 68
    ret   [d2, d3, a2, a3], 100
.Lb_stock:
    mov   (20, sp), d2
    cmp   0, d2
    beq   5f
    jmp   E140_GC_BUILD_RESUME
5:
    ret   [d2, d3, a2, a3], 100

/* Hook 0x60e77633 (8 B) in gui_set_icon, which every panel with a grid uses (movie mode has a panel of its own):
 * a2 = widget, d2 = its state, d1 = picture id -> a0 = pointer to the picture's pointer. */
gc_icon:
    mov   d1, d0
    add   -GC_RID, d0
    cmp   42, d0
    bcc   .Li_stock
    asl2  d0
    add   gc_ptrs, d0
    mov   d0, a0
    mov   d2, d1
    asl2  d1
    add   a2, d1
    mov   d1, a1
    mov   (172, a1), d1
    cmp   d1, d0
    beq   1f                         /* the same picture: no repaint */
    jmp   E140_GC_ICON_RESUME
1:
    jmp   E140_GC_ICON_DONE
.Li_stock:
    mov   d1, d0
    call  E140_OSD_BITMAP_GET, [], 0
    jmp   E140_GC_ICON_RESUME

/* Hook 0x60d058a8 (6 B) in osd_icon_draw, behind feature_art_ux's and feature_border's: d0 = picture header, a1 = pointer to it, a3 = gc. */
gc_draw:
    mov   gc_hdr, d1
    cmp   d1, d0
    bne   .Ldraw_stock
    mov   a1, d0
    mov   gc_ptrs, d1
    sub   d1, d0
    lsr   2, d0
    call  gc_paint, [d2, d3, a2, a3], 64
    ret   [d2, d3, a2, a3], 40
.Ldraw_stock:
    mov   d0, (20, sp)
    mov   (a1), a0
    movhu (a0), d0
    jmp   E140_GC_DRAW_RESUME

/* gc_paint: d0 = n, a3 = gc. (4..19,sp) = picture x0, y0, x1, y1; (20,sp) = cx; (24,sp) = cy; (40..47,sp) = rectangle */
.macro RECT x0, y0, x1, y1           /* d-registers or (n,sp), through d0 */
    mov   \x0, d0
    movhu d0, (40, sp)
    mov   \y0, d0
    movhu d0, (42, sp)
    mov   \x1, d0
    movhu d0, (44, sp)
    mov   \y1, d0
    movhu d0, (46, sp)
    mov   sp, a1
    add   40, a1
    mov   a3, a0
    mov   GC_COLOUR, d0
    call  fill_rect, [d2, d3, a2, a3], 48
.endm
gc_paint:
    clr   d3                         /* d3 = Ticks */
    cmp   21, d0
    blt   1f
    add   -21, d0
    mov   1, d3
1:
    asl   3, d0
    add   gc_rects, d0
    mov   d0, a0
    movhu (0, a0), d0
    mov   d0, (4, sp)
    movhu (4, a0), d1
    mov   d1, (12, sp)
    sub   d0, d1
    inc   d1
    lsr   1, d1                      /* half the width */
    mov   d1, d2
    add   d1, d0
    mov   d0, (20, sp)
    movhu (2, a0), d0
    mov   d0, (8, sp)
    movhu (6, a0), d1
    mov   d1, (16, sp)
    sub   d0, d1
    inc   d1
    lsr   1, d1
    add   d1, d0
    mov   d0, (24, sp)
    cmp   0, d3
    bne   .Lticks
    /* Cross: 2 px, half on each side of the middle */
    mov   (20, sp), d2
    mov   d2, d3
    add   -1, d3
    RECT  "d3", "(8,sp)", "d2", "(16,sp)"
    mov   (24, sp), d2
    mov   d2, d3
    add   -1, d3
    RECT  "(4,sp)", "d3", "(12,sp)", "d2"
    ret   [d2, d3, a2, a3], 64
.Lticks:
    cmp   d1, d2
    ble   2f
    mov   d1, d2                     /* d2 = s, the shorter half side */
2:
    mov   d2, d0
    lsr   4, d0
    lsr   5, d2
    add   d0, d2                     /* C = s/16 + s/32: arm of the small cross; the edge marks are 2 C long */
    mov   d2, (28, sp)
    /* the vertical ones: x = cx-1 .. cx */
    mov   (24, sp), d3
    sub   d2, d3
    add   d3, d2
    mov   (28, sp), d0
    add   d0, d2
    add   -1, d2                     /* cy-C .. cy+C-1 */
    mov   (20, sp), d0
    add   -1, d0
    mov   d0, (32, sp)
    RECT  "(32,sp)", "d3", "(20,sp)", "d2"
    mov   (28, sp), d2
    add   d2, d2
    add   -1, d2
    mov   d2, (36, sp)               /* 2 C - 1 */
    mov   (8, sp), d0
    add   d0, d2
    RECT  "(32,sp)", "(8,sp)", "(20,sp)", "d2"
    mov   (16, sp), d2
    mov   (36, sp), d0
    sub   d0, d2
    RECT  "(32,sp)", "d2", "(20,sp)", "(16,sp)"
    /* the horizontal ones: y = cy-1 .. cy */
    mov   (24, sp), d0
    add   -1, d0
    mov   d0, (32, sp)
    mov   (20, sp), d3
    mov   (28, sp), d0
    sub   d0, d3
    mov   (20, sp), d2
    add   d0, d2
    add   -1, d2
    RECT  "d3", "(32,sp)", "d2", "(24,sp)"
    mov   (4, sp), d2
    mov   (36, sp), d0
    add   d0, d2
    RECT  "(4,sp)", "(32,sp)", "d2", "(24,sp)"
    mov   (12, sp), d2
    mov   (36, sp), d0
    sub   d0, d2
    RECT  "d2", "(32,sp)", "(12,sp)", "(24,sp)"
    ret   [d2, d3, a2, a3], 64
