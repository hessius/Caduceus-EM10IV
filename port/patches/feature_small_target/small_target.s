/* feature_small_target (E140 v1.1): own icon and smaller boxes for the AF area "Small" (setting 163 = 2, setting 1557 = 1).
 * All sites are in Sec 6; the code is in the Section 1 extension, which is copied first (no gate needed).
 *
 *   st_bitmap   0x60d0c4ff  osd_bitmap_get(d0 = picture id): ids ST_RID0 .. ST_RID0+ST_NRID-1 are the records of this module.
 *   st_box_a    0x60dbe7f0  the box of the AF target screen (yellow) and of the touch / focus state
 *   st_box_b    0x60dbfa15  the box in live view
 *   st_box_c    0x60dbfd22  the box of the third viewer
 *               d0 = picture id of the box (1 = none), rect {x0, y0, x1, y1} (u16) in the frame of the site.
 *               Only the pictures of ONE target are replaced; every other id goes on unchanged.
 *   st_grid     0x60d4400e  the widget's call of the drawing routine (a0 = surface, d0 = picture id, d1 = x, a1 = y, w, h). While
 *               Small is chosen the line grid becomes one strip (a row of squares), drawn once for every row of AF points. */

    .text
    .global _start
    .global st_bitmap
    .global st_box_a
    .global st_box_b
    .global st_box_c
    .global st_grid
_start:
st_bitmap:                          /* mov d0,d1; exthu d1; cmp 0,d1; bne BITMAP_NEXT */
    mov   d0,d1
    exthu d1
    cmp   0,d1
    beq   2f
    add   -ST_RID0,d1
    cmp   ST_NRID,d1
    bcc   1f
    asl2  d1
    mov   ST_PTRS,a0
    add   d1,a0
    jmp   BITMAP_END                /* retf */
1:  mov   d0,d1                     /* feature_aspect_pano's hook at BITMAP_NEXT reads d0 and d1 = the picture id */
    exthu d1
    jmp   BITMAP_NEXT
2:  jmp   BITMAP_NONE

st_box_a:                           /* mov d0,d2; exthu d2; cmp 1,d2; beq A_NONE */
    mov   d0,d2
    exthu d2
    cmp   1,d2
    beq   1f
    mov   (8,sp),a3                 /* a2, a3, d3 are dead at this site */
    call  st_shrink,[],12
    mov   (12,sp),a0                /* the box widget */
    call  st_refresh,[],4
    jmp   A_NEXT
1:  jmp   A_NONE

st_box_b:                           /* cmp 1,d2; beq B_NONE; mov (24,sp),a0 */
    cmp   1,d2
    beq   1f
    mov   (20,sp),a3
    call  st_shrink,[],12
    mov   (24,sp),a0
    jmp   B_NEXT
1:  jmp   B_NONE

st_box_c:                           /* mov d0,d2; exthu d2; cmp 1,d2; beq C_NONE */
    mov   d0,d2
    exthu d2
    cmp   1,d2
    beq   1f
    mov   (8,sp),a3
    call  st_shrink,[],12
    jmp   C_NEXT
1:  jmp   C_NONE

/* `call X,[d2,d3,a2,a3],32`: w at (36,sp), h at (40,sp); the frame has room for 4..15,sp. */
st_grid:
    mov   d0,d2                     /* d2, d3, a2, a3 are saved by the call at the site */
    mov   d1,d3
    mov   a0,a2
    mov   a1,(12,sp)
    exthu d0
    add   -ST_GRID_ID0,d0
    cmp   ST_NGRID,d0
    bcc   9f
    asl   4,d0
    mov   ST_GRIDS,a3               /* {u32 strip, u32 first y, u32 distance, u32 rows} */
    add   d0,a3
    call  st_small,[],12
    cmp   1,d0
    bne   9f
    mov   d3,d2                     /* x */
    mov   (12,sp),d3
    mov   (4,a3),d0
    add   d0,d3                     /* y of the first row */
    mov   (12,a3),d0
2:  mov   d0,(12,sp)
    movhu (36,sp),d0
    mov   d0,(4,sp)
    mov   ST_SQUARE,d0
    mov   d0,(8,sp)
    mov   d3,a1
    mov   d2,d1
    mov   a2,a0
    mov   (a3),d0
    call  DRAW_ID,[d2,d3,a2,a3],32
    mov   (8,a3),d0
    add   d0,d3
    mov   (12,sp),d0
    add   -1,d0
    bne   2b
    ret   [d2,d3,a2,a3],32
9:  mov   d2,d0                     /* any other picture, or another area: as before */
    mov   d3,d1
    mov   a2,a0
    mov   (12,sp),a1
    jmp   DRAW_ID

/* The camera does not draw the grid again when the area changes. a0 = box widget, d2 = its next picture: when the box changes
 * to or from the one of Small, mark the grid for drawing. Every link is checked. Keeps d2, clobbers the rest. */
st_refresh:
    cmp   0,a0
    beq   9f
    mov   (172,a0),d0               /* pointer slot of the picture it shows now */
    mov   0,d1
    cmp   ST_PTRS+4,d0
    bne   1f
    mov   1,d1
1:  mov   0,d3
    cmp   ST_RID0+1,d2
    bne   2f
    mov   1,d3
2:  cmp   d1,d3
    beq   9f
    mov   (20,a0),a0                /* its window */
    cmp   0,a0
    beq   9f
    mov   (36,a0),a0                /* the window below: AF target screen, or its INFO mode */
    cmp   0,a0
    beq   9f
    mov   (a0),d0
    cmp   AF_SCREEN,d0
    beq   3f
    cmp   AF_SCREEN_INFO,d0
    bne   9f
3:  mov   (804,a0),a0               /* the grid */
    cmp   0,a0
    beq   9f
    mov   (a0),a2
    mov   a2,d0
    cmp   ICON_WIDGET,d0
    bne   9f
    mov   (168,a2),a2               /* invalidate(all, 1) */
    mov   0,a1
    mov   1,d0
    calls (a2)
9:  ret   [],4

/* -> d0 = setting 1557 */
st_small:
    call  SETTING_MANAGER,[],4
    mov   (a0),a1
    mov   (8,a1),d1
    mov   0,d0
    mov   d0,(4,sp)
    mov   sp,a1
    add   4,a1
    mov   a2,(8,sp)
    mov   d1,a2
    mov   1557,d0
    calls (a2)
    mov   (8,sp),a2
    mov   (4,sp),d0
    ret   [],12

/* d2 = picture id, a3 = rect -> d2 = picture id, rect made smaller around its centre. Clobbers d0, d1, a0, a1, a2. */
st_shrink:
    mov   ST_BOXES,a2               /* {u16 first, u16 last, u16 new id, u16 0}, ends with first = 0 */
1:  movhu (a2),d0
    cmp   0,d0
    beq   9f
    cmp   d0,d2
    bcs   2f
    movhu (2,a2),d0
    cmp   d0,d2
    bls   3f
2:  add   8,a2
    bra   1b
3:  movhu (4,a2),d0
    mov   d0,(8,sp)
    call  SETTING_MANAGER,[],4
    mov   (a0),a2
    mov   sp,a1
    add   4,a1
    mov   0,d0
    mov   d0,(4,sp)
    mov   (8,a2),a2
    mov   1557,d0
    calls (a2)
    mov   (4,sp),d0
    cmp   1,d0
    bne   9f
    mov   (8,sp),d2
    movhu (a3),d0                   /* x */
    movhu (4,a3),d1
    add   d1,d0
    add   -(ST_BOX_W-1),d0
    asr   1,d0
    movhu d0,(a3)
    add   ST_BOX_W-1,d0
    movhu d0,(4,a3)
    movhu (2,a3),d0                 /* y */
    movhu (6,a3),d1
    add   d1,d0
    add   -(ST_BOX_H-1),d0
    asr   1,d0
    movhu d0,(2,a3)
    add   ST_BOX_H-1,d0
    movhu d0,(6,a3)
9:  ret   [],12
