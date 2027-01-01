/* feature_lens_corr: the sign in live view. Placed by sign_blob() in patch.py for feature_border, whose widget code calls it (only
 * from there, so it needs no section gate of its own) and lends its rectangle routine FILL_RECT. Read only. */
    .equ LC_SIGN_X, 100              /* free on the live view screens */
    .equ LC_SIGN_Y, 50
    .equ PAL_BOX,   0x2B             /* = LV_PAL_BAND_BLACK of border.s: 80% translucent black */
    .equ PAL_TEXT,  0x16             /* = LV_PAL_EDGE_WHITE: opaque white */
    .text
    .global _start
_start:
/* lc_sign_paint(a0 = gc): "LENS CORR OFF" (feature_lens_corr) from the rectangles in lc_sign_tbl; the first is the box.
 * Frame [d2,d3,a2,a3],36 -> (8..15,sp) r{x0,y0,x1,y1} */
lc_sign_paint:
    mov   a0, a3
    mov   lc_sign_tbl, a2
    mov   LC_SIGN_N, d3
    mov   PAL_BOX, d2
1:
    movbu (0, a2), d0
    add   LC_SIGN_X, d0
    movhu d0, (8, sp)
    movbu (1, a2), d0
    add   LC_SIGN_Y, d0
    movhu d0, (10, sp)
    movbu (2, a2), d0
    add   LC_SIGN_X, d0
    movhu d0, (12, sp)
    movbu (3, a2), d0
    add   LC_SIGN_Y, d0
    movhu d0, (14, sp)
    mov   a3, a0
    mov   sp, a1
    add   8, a1
    mov   d2, d0
    call  FILL_RECT, [d2, d3, a2, a3], 48
    mov   PAL_TEXT, d2
    add   4, a2
    add   -1, d3
    bne   1b
    ret   [d2, d3, a2, a3], 36
