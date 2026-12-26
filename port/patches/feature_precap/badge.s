/* feature_precap: live-view circular two-arrow badge in lower-left corner.
 * Placed by badge.py for feature_border, whose widget code calls it and lends FILL_RECT. */
    .equ PC_BADGE_X, 22              /* lower-left, above [P] (y=424..468) and below [touch hand] (y=310..356) */
    .equ PC_BADGE_Y, 376
    .equ PAL_OUTLINE, 0x2B           /* 80% translucent black (border.s LV_PAL_BAND_BLACK) */
    .equ PAL_READY,   0x56           /* opaque bright green (AF confirmation green) */
    .equ PAL_HOLD,    0x4F           /* opaque amber/gold (waiting for Silent H / gate) */
    .equ PAL_ERR,     0x7C           /* opaque pure red (failsafe error) */
    .text
    .global _start
_start:
/* pc_sign_paint(a0 = gc): draw 24x24 two-arrow circle badge from pc_badge_tbl (bg silhouette then fg).
 * Frame [d2,d3,a2,a3],36 -> (4,sp)=fg_col, (8..15,sp)=r{x0,y0,x1,y1} */
pc_sign_paint:
    movbu (PC_BADGE_AT), d0
    cmp   0, d0
    beq   .Ldone
    mov   PAL_ERR, d1
    cmp   3, d0
    beq   1f
    mov   PAL_HOLD, d1
    cmp   2, d0
    beq   1f
    mov   PAL_READY, d1
1:
    mov   d1, (4, sp)
    mov   a0, a3
    mov   pc_badge_tbl, a2
    mov   PC_BG_N, d3
    mov   PAL_OUTLINE, d2
.Lloop:
    movbu (0, a2), d0
    add   PC_BADGE_X, d0
    movhu d0, (8, sp)
    movbu (1, a2), d0
    add   PC_BADGE_Y, d0
    movhu d0, (10, sp)
    movbu (2, a2), d0
    add   PC_BADGE_X, d0
    movhu d0, (12, sp)
    movbu (3, a2), d0
    add   PC_BADGE_Y, d0
    movhu d0, (14, sp)
    mov   a3, a0
    mov   sp, a1
    add   8, a1
    mov   d2, d0
    call  FILL_RECT, [d2, d3, a2, a3], 48
    add   4, a2
    add   -1, d3
    bne   .Lloop
    cmp   PAL_OUTLINE, d2
    bne   .Ldone
    mov   (4, sp), d2
    mov   PC_FG_N, d3
    cmp   0, d3
    bne   .Lloop
.Ldone:
    ret   [d2, d3, a2, a3], 36
