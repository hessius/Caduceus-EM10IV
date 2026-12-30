/* fill_rect: a0 = gc, a1 = {s16 x0, y0, x1, y1} (inclusive), d0 = palette index. Clipped, as stock GD_DrawRect does it.
 * call fill_rect, [d2, d3, a2, a3], 48. Shared by feature_grid_cross and feature_level_line (same steps as feature_border's). */
fill_rect:
    mov   a0, a3
    mov   d0, d3
    mov   (0, a1), d0
    mov   d0, (16, sp)
    mov   (4, a1), d1
    mov   d1, (20, sp)
    mov   a3, a0
    mov   sp, a1
    add   16, a1
    call  E140_GD_OFFSET_RECT, [], 4
    mov   sp, a0
    add   16, a0
    mov   a3, a1
    add   24, a1
    mov   sp, a2
    mov   a2, d0
    add   24, d0
    call  E140_GD_INTERSECT_RECT, [d2, d3, a2, a3], 32
    exth  d0
    cmp   0, d0
    beq   .Lfr_done
    movhu (24, sp), d0
    exth  d0
    movhu (26, sp), d1
    exth  d1
    movhu (28, sp), d2
    exth  d2
    mov   d2, a1
    movhu (30, sp), d2
    exth  d2
    mov   d2, (4, sp)
    mov   d3, (8, sp)
    movhu (66, a3), d2
    exth  d2
    mov   d2, (12, sp)
    mov   a3, a0
    call  E140_GD_FILL_RECT, [d2, d3, a2, a3], 60
.Lfr_done:
    ret   [d2, d3, a2, a3], 48
