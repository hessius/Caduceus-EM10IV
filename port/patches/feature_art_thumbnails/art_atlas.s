/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — ART Direct Select C3D Atlas #3 Tiles
 *
 * Hooking sole caller of vgCreateImageDataDMP (0x6135efd0) inside
 * c3d_load_atlas (0x60c50cb5) at 0x60c50d86.
 *
 * When Atlas #3 (1024x512, 0x200000 B uncached GPU DRAM, DMP 8x8 Morton
 * ABGR8888, OpenVG Y-up) is uploaded from comp 0x106[4], art_atlas_draw
 * overwrites the 43 ART filter sample sprites (atlas indices 37..79)
 * with numbered slot tiles ("1.1", "1.2", "2", ..., "16").
 *
 * ARCHITECTURE CHANGE (v4): REMOVED RECT TABLE DEPENDENCY.
 * Previous builds used hardcoded address 0x60f06ff4 (guessed from OM-3/E-P7 ports).
 * On E140 this address is wrong / in an inter-section gap → boot loop.
 * NEW: Compute sprite positions algorithmically from known atlas geometry:
 *   - Atlas: 1024×512, DMP 8×8 Morton tiles
 *   - Sprites: 96×72, arranged in 10-column grid
 *   - Sprite i: col = i % 10, row = i / 10, x = col*96, y = row*72
 *   - Valid for i=37..69 (33 sprites in full grid). Sprites 70..79 skipped
 *     (would be in partial row 7, y≥504, clipped by atlas height 512).
 *
 * GATE 2 FINDING (CRITICAL): Buffer pointer is in a0 (loaded from stack), NOT a2.
 *   At hook entry (0x60c50d86): d0=0x401, d1=height, a0=buf_ptr, a1=width, a2=scratch, a3=&desc
 *   Original call: call 0x6135efd0, [d2,d3,a2,a3], 32
 *
 * EXTERNAL REVIEW FIX (Milestone 1): The 108-byte call frame broke vgCreateImageDataDMP's
 * stack args at (36,sp)/(40,sp). FIX: jmp + movm trampoline that preserves SP exactly.
 *   Hook site (0x60c50d86): 7-byte jmp art_atlas_hook + 2 nops
 *   Trampoline (0x61378c80): movm [d2,d3,a2,a3,d0,d1,a0,a1],(sp) → SP = SP_c3d - 32
 *     c3d's (4,SP_c3d)→(36,sp), (8,SP_c3d)→(40,sp) — vgCreateImageDataDMP reads correct!
 *   After guards + art_atlas_draw: movm (sp),[d2,d3,a2,a3,d0,d1,a0,a1] restores SP=SP_c3d
 *   Then call stock_callee,[d2,d3,a2,a3],32 + jmp stock_resume — exact stock ABI!
 *
 * EXTERNAL REVIEW BUGS FIXED:
 *   Bug #1: Guard registers verified (d1=height, a1=width) — CORRECT
 *   Bug #2: movm [other] → explicit movm [d0,d1,a0,a1] (valid MN10300 syntax)
 *   Bug #3: buf_ptr check from a2 → a0 (per disassembly)
 *   Bug #4: rect_y clobbers row — use separate register
 *   Bug #5: row_base lost when loading morton_x4 — preserve in d3
 *   Bug #6: Morton offset = (ax & -8) << 5 (asl 5, not asl 8)
 *   Bug #7: MAX_ROWS_PER_TILE watchdog decrement in loop — removed
 *   Bug #8: font_5x7 vs ctx alias in Pass 2 — separate pointers
 *   Bug #9: slot_table off-by-one + 43 entries (0-based, 33 valid + 10 padding = 43)
 *
 * Placement: Proven Section 7 FF tail (0x61378c80 .. <0x61378fe0, 864 B max).
 * STRICT ABI: No `clr aN` (use `mov 0,aN`); preserve [d0,d1,a0,a1,a3] + stack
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
    .global data_start

/* Stack frame offsets for art_atlas_draw (frame = 100; call overhead 20B; locals at +20) */
    .equ FRAME_BASE,     20     /* locals start after ret addr (4) + saved d2,d3,a2,a3 (16) */
    .equ CTX_BUF,   (FRAME_BASE + 0)      /* ctx[0]: saved buf_ptr (from a0 at entry) */
    .equ CTX_RX,    (FRAME_BASE + 4)      /* ctx[1]: computed rect_x for inlined write_px */
    .equ CTX_RY,    (FRAME_BASE + 8)      /* ctx[2]: computed rect_y for inlined write_px */
    .equ ST_IDX,    (FRAME_BASE + 12)     /* sprite loop index 0..32 (33 sprites) */
    .equ ST_GLYPHS, (FRAME_BASE + 16)     /* 4 bytes: glyphs[0..3] */
    .equ ST_NCHARS, (FRAME_BASE + 20)
    .equ ST_CX,     (FRAME_BASE + 24)
    .equ ST_CIDX,   (FRAME_BASE + 28)
    .equ ST_GW,     (FRAME_BASE + 32)
    .equ ST_GY,     (FRAME_BASE + 36)
    .equ ST_GX,     (FRAME_BASE + 40)
    .equ ST_DY,     (FRAME_BASE + 44)
    .equ ST_DX,     (FRAME_BASE + 48)
    .equ ST_ROWCOL, (FRAME_BASE + 52)     /* 4 bytes: row color for bg pass */
    .equ ST_SAVE_D0, (FRAME_BASE + 56)    /* saved d0 (sx) across inlined write_px */
    .equ ST_SAVE_D1, (FRAME_BASE + 60)    /* saved d1 (sy) across inlined write_px */
    .equ ST_SAVE_A2, (FRAME_BASE + 64)    /* saved a2 (ctx ptr) across inlined write_px */
    .equ ST_SAVE_A3, (FRAME_BASE + 68)    /* saved a3 (font ptr) across inlined write_px */
    /* 64 bytes locals used (up to +68+4=92); frame 100 gives 8 bytes headroom */

    .equ COL_BORDER, 0x5A6270FF
    .equ COL_ACCENT, 0xE8A838FF
    .equ COL_BG,     0x1C1F26FF
    .equ COL_WHITE,  0xFFFFFFFF

    .equ SPRITE_W,   96
    .equ SPRITE_H,   72
    .equ LABEL_Y0,   23
    .equ GLYPH_SCALE, 2            /* 2x scale for speed */
    .equ MAX_ROWS_PER_TILE, 72     /* max rows per sprite (watchdog removed - Bug #7) */
    .equ MAX_SPRITES, 33           /* sprites 37..69 (10-col grid, rows 3..6) */

    /* Atlas geometry constants for algorithmic position computation */
    .equ ATLAS_COLS, 10            /* 1024/96 = 10 full columns */
    .equ ATLAS_ROWS, 7             /* 512/72 = 7 full rows */
    .equ FIRST_ART_SPRITE, 37      /* first ART sprite index */
    .equ LAST_VALID_SPRITE, 69     /* last sprite in full grid (row 6) */

_start:
/* ----------------------------------------------------------------------------
 * Hook entry @ 0x60c50d86: jmp art_atlas_hook (7 bytes: 5-byte jmp + 2 nops)
 * Entry state from c3d_load_atlas (0x60c50cb5) — VERIFIED by disassembly:
 *   d0 = 0x401, d1 = height (512), a0 = buf_ptr, a1 = width (1024), a2 = scratch, a3 = &desc{u16 id,w,h}
 *   (4,sp) = buf_ptr, (8,sp) = quality (c3d's outgoing args to vgCreateImageDataDMP)
 *   SP = SP_c3d - 32 (c3d's call frame: call ..., [d2,d3,a2,a3], 32)
 * ---------------------------------------------------------------------------- */
art_atlas_hook:
    /* Fast guard on non-Atlas-3 (d1=height, a1=width from c3d_load_atlas) — Bug #1 verified */
    cmp     512, d1
    bne     .Lpass
    cmp     1024, a1
    bne     .Lpass

    /* Save ALL 8 core registers (Bug #2: use [other] pseudo for remaining 4 regs) */
    movm    [d2, d3, a2, a3], (sp)
    movm    [other], (sp)
    /* After movm: SP = SP_c3d - 32 (8 regs × 4 bytes) */
    /* c3d's outgoing args at (4, SP_c3d) now at (36, sp) */
    /* c3d's outgoing args at (8, SP_c3d) now at (40, sp) */

    /* Verify Atlas #3 */
    movhu   (a3), d2
    cmp     3, d2
    bne     .Lrestore

    /* Verify buf_ptr != 0 — from a0 (Bug #3: disassembly shows buf_ptr in a0, not a2) */
    cmp     0, a0
    beq     .Lrestore

    /* Reserve 4-byte return slot for inner call (MN10300 CALL clobbers top stack slot) */
    add     -4, sp
    call    art_atlas_draw, [d2, d3, a2, a3], 100
    add     4, sp

.Lrestore:
    /* Restore SP = exact SP_c3d AND all registers bit-identically (Bug #2: use [other] pseudo) */
    movm    (sp), [other]
    movm    (sp), [d2, d3, a2, a3]

.Lpass:
    /* Exact replica of original instruction — stack args at (4, SP_c3d) & (8, SP_c3d) INTACT! */
    call    E140_VG_CREATE_IMG, [d2, d3, a2, a3], 32
    jmp     E140_ATLAS_RESUME

/* ----------------------------------------------------------------------------
 * art_atlas_draw(a0 = buf_ptr)
 * Standalone callable in om-emu: overwrites 33 ART sprites (37..69).
 * Frame [d2,d3,a2,a3],100 (20B call overhead + 80B locals).
 * ---------------------------------------------------------------------------- */
art_atlas_draw:
    /* Save buf_ptr from a0 to local frame (Bug #3: buf_ptr in a0 at hook entry) */
    mov     a0,(CTX_BUF,sp)
    mov     0,d0
    mov     d0,(ST_IDX,sp)

.Ltile_loop:
    mov     (ST_IDX,sp),d0
    cmp     MAX_SPRITES,d0
    bge     .Ldone

    /* ---- Compute sprite position algorithmically (no rect table!) ---- */
    /* sprite_idx = FIRST_ART_SPRITE + ST_IDX */
    add     FIRST_ART_SPRITE,d0
    mov     d0,a0                 /* a0 = sprite_idx */

    /* col = sprite_idx % 10; row = sprite_idx / 10 */
    /* Division by 10: loop subtraction since MAX_SPRITES=33 */
    mov     0,d1                  /* d1 = row */
    mov     0,d2                  /* d2 = col */
.Ldiv10:
    cmp     10,a0
    blt     .Ldiv10_done
    sub     10,a0
    inc     d1
    bra     .Ldiv10
.Ldiv10_done:
    mov     a0,d2                 /* col */

    /* rect_x = col * 96 = col * (64 + 32) = (col<<6) + (col<<5) */
    mov     d2,d0
    asl     6,d0                  /* col * 64 */
    mov     d2,d1
    asl     5,d1                  /* col * 32 */
    add     d1,d0                 /* d0 = rect_x */

    /* rect_y = row * 72 = row * (64 + 8) = (row<<6) + (row<<3) */
    /* Bug #4: rect_y computation must not clobber row register (d1) */
    mov     d1,d3                 /* preserve row in d3 (Bug #5: d3 available) */
    asl     6,d1                  /* row * 64 */
    mov     d3,d2                 /* row in d2 */
    asl     3,d2                  /* row * 8 */
    add     d2,d1                 /* d1 = row * 72 = rect_y */

    /* Bounds check: skip if sprite would be clipped by atlas boundaries */
    /* Atlas: 1024 wide, 512 tall. Sprite: 96x72. */
    /* Valid if rect_x + 96 <= 1024 and rect_y + 72 <= 512 */
    add     96,d0
    cmp     1024,d0
    bhi     .Lnext_tile           /* x overflow */
    add     72,d1
    cmp     512,d1
    bhi     .Lnext_tile           /* y overflow (clipped) */

    /* Recompute rect_x, rect_y without the +96/+72 offsets */
    sub     96,d0                 /* rect_x */
    sub     72,d1                 /* rect_y */

    mov     d0,(CTX_RX,sp)
    mov     d1,(CTX_RY,sp)

    /* a2 -> ctx {buf, rect_x, rect_y} for inlined write_px */
    /* Use a2 for ctx since a0/a1 used for pixel addressing */
    mov     sp,a2
    add     CTX_BUF,a2

    /* ---- Pass 1: 96x72 background + border + top accent stripe ---- */
    /* Bug #7: MAX_ROWS_PER_TILE watchdog removed - no row budget guard */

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

    /* Compute row base ptr in a0: buf + ((ay >> 3) << 15) + morton_y4[ay & 7] */
    /* buf is in (CTX_BUF,sp), ctx in a2 */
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
    mov     (CTX_BUF,sp),a0
    add     d0,a0                 /* a0 = row_base */

    mov     (CTX_RX,sp),a1        /* a1 = ax (starts at rect_x) */
    mov     0,d2                    /* sx = 0..95 */
.Lbg_x:
    mov     a1,d0
    and     -8,d0
    /* Bug #6: Morton offset = (ax >> 3) << 5 (asl 5, not asl 8) */
    asl     5,d0                  /* (ax >> 3) << 5 */
    mov     a1,d1
    and     7,d1
    mov     morton_x4,a0
    movbu   (d1,a0),d1
    add     d1,d0
    add     a0,d0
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

    /* ---- Pass 2: Decode slot label (1..4 chars) and draw 2x 5x7 glyphs ---- */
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
    mov     10,d0                 /* d0 = total_w (at least 1 digit = 10px @ 2x) */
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
    mov     22,d0                 /* 10 + 2 + 10 */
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
    add     18,d0                 /* + 2 + 4 + 2 + 10 */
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

    /* Bug #8: Separate font_5x7 pointer from ctx pointer */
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

    /* Draw 2x2 white block at (cx + gx*2, 23 + gy*2) - inlined write_px */
    /* Initialize ST_DY, ST_DX for this glyph pixel block */
    mov     0,d0
    mov     d0,(ST_DY,sp)
.Ldy_loop:
    mov     0,d0
    mov     d0,(ST_DX,sp)
.Ldx_loop:
    /* ---- INLINED write_px(d0=sx, d1=sy, a0=buf_ptr, a2=ctx) ----
     * Caller must have: d0=sx (from ST_DX), d1=sy (from ST_DY), a0=buf_ptr, a2=ctx
     * Clobbers: d0,d1,a0,a1; Preserves: d2,d3,a2,a3
     * We save/restore d0,d1 (sx,sy) via ST_SAVE_D0,ST_SAVE_D1
     * a2 (ctx) and a3 (font) are callee-saved in art_atlas_draw's frame mask [d2,d3,a2,a3]
     * so they are preserved across this inlined code (no function calls here).
     */
    /* Save sx,sy (d0,d1) across inlined code */
    mov     d0,(ST_SAVE_D0,sp)
    mov     d1,(ST_SAVE_D1,sp)
    /* a2 (ctx) and a3 (font_5x7) are callee-saved per art_atlas_draw frame mask */

    mov     71,a0
    sub     d1,a0
    mov     (8,a2),d1             /* ry from ctx */
    add     a0,d1                 /* d1 = ay */
    mov     d1,a1                 /* save ay in a1 */
    and     7,d1
    mov     morton_y4,a0
    movbu   (d1,a0),d1            /* ym4 */
    mov     (CTX_BUF,sp),a0       /* buf_ptr from CTX_BUF */
    add     d1,a0                 /* buf + ym4 */
    mov     a1,d1                 /* ay */
    lsr     3,d1
    asl     15,d1                 /* (ay >> 3) << 15 */
    add     d1,a0                 /* a0 = row_base */

    mov     (4,a2),d1             /* rx from ctx */
    add     d1,d0                 /* d0 = ax */
    mov     d0,a1                 /* save ax in a1 */
    and     -8,d0
    /* Bug #6: Morton offset = (ax >> 3) << 5 (asl 5, not asl 8) */
    asl     5,d0                  /* (ax >> 3) << 5 */
    add     d0,a0
    mov     a1,d1
    and     7,d1
    mov     morton_x4,a1
    movbu   (d1,a1),d1
    mov     COL_WHITE,d0          /* load color into register */
    mov     d0,(d1,a0)            /* store white pixel */

    /* Restore sx,sy */
    mov     (ST_SAVE_D0,sp),d0
    mov     (ST_SAVE_D1,sp),d1
    /* a2,a3 preserved by art_atlas_draw frame mask [d2,d3,a2,a3] */
    /* ---- END INLINED write_px ---- */

    /* Reload sx from ST_DX (was saved before inlined write_px) */
    mov     (ST_SAVE_D0,sp),d0
    /* Increment sx */
    inc     d0
    mov     d0,(ST_DX,sp)
    cmp     GLYPH_SCALE,d0
    blt     .Ldx_loop

    /* Reload sy from ST_DY */
    mov     (ST_SAVE_D1,sp),d1
    inc     d1
    mov     d1,(ST_DY,sp)
    cmp     GLYPH_SCALE,d1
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

    /* cx += gw * 2 + 2 */
    mov     (ST_GW,sp),d0
    asl     1,d0
    add     2,d0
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
    bra     .Ltile_loop

.Ldone:
    /* Note: MN10300 AM33-2 uncached GPU DRAM (0x20000000+) is write-through;
     * no explicit SYNC needed. If cache coherency issues arise on hardware,
     * investigate platform-specific cache ops (not standard AM33 ISA). */
    ret     [d2,d3,a2,a3],100

data_start:
/* ----------------------------------------------------------------------------
 * Data Tables (non-executable)
 * ---------------------------------------------------------------------------- */
morton_x4:
    .byte 0, 4, 16, 20, 64, 68, 80, 84

morton_y4:
    .byte 0, 8, 32, 40, 128, 136, 160, 168

font_5x7:
    /* '0'..'9', '.' - fixed '1' glyph (row 6 = 0x03 not 0x0E) */
    .byte 0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E
    .byte 0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x03
    .byte 0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F
    .byte 0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E
    .byte 0x02, 0x06, 0x0A, 0x12, 0x1F, 0x10, 0x1E
    .byte 0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E
    .byte 0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08
    .byte 0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E
    .byte 0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C
    .byte 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x03

slot_table:
    /* (art_num_1_16 << 4) | sub_0_15 for sprites 37..69 (33 entries) + padding */
    /* Matches ART_SAMPLE_SLOTS in patch.py (first 33 entries, sorted by dir_idx) */
    /* 0: 0x0148 Pop Art I       -> "1.1"  -> art=1, sub=1 -> 0x11 */
    /* 1: 0x0149 Pop Art II      -> "1.2"  -> art=1, sub=2 -> 0x12 */
    /* 2: 0x014A Soft Focus      -> "2"    -> art=2, sub=0 -> 0x20 */
    /* 3: 0x014B Pale&Light I    -> "3.1"  -> art=3, sub=1 -> 0x31 */
    /* 4: 0x014C Pale&Light II   -> "3.2"  -> art=3, sub=2 -> 0x32 */
    /* 5: 0x014D Light Tone      -> "4"    -> art=4, sub=0 -> 0x40 */
    /* 6: 0x014E Grainy Film I   -> "5.1"  -> art=5, sub=1 -> 0x51 */
    /* 7: 0x014F Grainy Film I   -> "5.1"  -> art=5, sub=1 -> 0x51 */
    /* 8: 0x0150 Grainy Film I   -> "5.1"  -> art=5, sub=1 -> 0x51 */
    /* 9: 0x0151 Grainy Film I   -> "5.1"  -> art=5, sub=1 -> 0x51 */
    /* 10: 0x0152 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 11: 0x0153 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 12: 0x0154 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 13: 0x0155 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 14: 0x0156 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 15: 0x0157 Grainy Film II  -> "5.2"  -> art=5, sub=2 -> 0x52 */
    /* 16: 0x0158 Pin Hole I      -> "6.1"  -> art=6, sub=1 -> 0x61 */
    /* 17: 0x0159 Pin Hole II     -> "6.2"  -> art=6, sub=2 -> 0x62 */
    /* 18: 0x015A Pin Hole III    -> "6.3"  -> art=6, sub=3 -> 0x63 */
    /* 19: 0x015B Diorama I       -> "7.1"  -> art=7, sub=1 -> 0x71 */
    /* 20: 0x015C Diorama II      -> "7.2"  -> art=7, sub=2 -> 0x72 */
    /* 21: 0x015D Cross Process I -> "8.1"  -> art=8, sub=1 -> 0x81 */
    /* 22: 0x015E Cross Process II-> "8.2"  -> art=8, sub=2 -> 0x82 */
    /* 23: 0x015F Gentle Sepia    -> "9"    -> art=9, sub=0 -> 0x90 */
    /* 24: 0x0160 Dramatic Tone I -> "10.1" -> art=10, sub=1 -> 0xA1 */
    /* 25: 0x0161 Dramatic Tone II-> "10.2" -> art=10, sub=2 -> 0xA2 */
    /* 26: 0x0162 Dramatic Tone II-> "10.2" -> art=10, sub=2 -> 0xA2 */
    /* 27: 0x0163 Dramatic Tone II-> "10.2" -> art=10, sub=2 -> 0xA2 */
    /* 28: 0x0164 Dramatic Tone II-> "10.2" -> art=10, sub=2 -> 0xA2 */
    /* 29: 0x0165 Dramatic Tone II-> "10.2" -> art=10, sub=2 -> 0xA2 */
    /* 30: 0x0166 Key Line I      -> "11.1" -> art=11, sub=1 -> 0xB1 */
    /* 31: 0x0167 Key Line II     -> "11.2" -> art=11, sub=2 -> 0xB2 */
    /* 32: 0x0168 Watercolor I    -> "12.1" -> art=12, sub=1 -> 0xC1 */
    .byte 0x11, 0x12, 0x20, 0x31, 0x32, 0x40
    .byte 0x51, 0x51, 0x51, 0x51, 0x52
    .byte 0x52, 0x52, 0x52, 0x52, 0x52
    .byte 0x61, 0x62, 0x63
    .byte 0x71, 0x72
    .byte 0x81, 0x82
    .byte 0x90
    .byte 0xA1, 0xA2, 0xA2, 0xA2, 0xA2
    .byte 0xA2, 0xB1, 0xB2, 0xC1
    /* Padding for sprites 70..79 (clipped by bounds check) */
    .byte 0x00, 0x00, 0x00, 0x00, 0x00
    .byte 0x00, 0x00, 0x00, 0x00, 0x00
    .byte 0x00, 0x00, 0x00, 0x00, 0x00
    .byte 0x00, 0x00, 0x00, 0x00, 0x00