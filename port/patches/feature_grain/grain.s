/* E140 experimental per-look colour-preserving hardware grain (#98).
 *
 * Reuses stock Grainy Film's 0x8001 grain texture + Combiner 1 blend, while
 * preserving the ART/Natural look key (2) and restoring full chroma gains in
 * Combiner 1 (Y-only grain).
 *
 * NOTE: Color Creator (key 11) jobs are never touched (#117). Forcing the Grainy
 * Film II work-list into a Color Creator still job crashed the camera after the
 * JPEG (#115): first at grain level 3 (texture tile never allocated, the CC job's
 * device entries are not the GF device), then for every look once the ART Grain
 * slider (feature_art_ux) pushed a grain level onto CC looks. gr_wl, gr_sel and
 * gr_c1 now accept the ART/Natural key (2) only; Color Creator keeps its stock
 * work-list and combiners. See port/docs/v0.3.0_cc_crash_issue.md.
 *
 * Placement: Section 5 free tail 0x60b8ee50 .. <0x60b8eff0 (max 416 B).
 * Rules: zero clr aN; zero writes into .text; preserve caller ABI at every hook.
 */
    .am33_2
    .text
    .global _start
    .global gr_wl
    .global gr_alloc
    .global gr_free
    .global gr_sel
    .global gr_c1
    .global gr_gains

    .equ GF_II_KEY, 0x01020068
    .equ GF_I_KEY,  0x01010068

_start:

/* =========================================================================
 * Helper: gr_level -> d0 = active look grain level 0..3 (preserves d2,d3,a2,a3)
 * ========================================================================= */
gr_level:
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   1f
.if ENABLE_ART_UX_SLIDERS
    call  E140_UX_GRAIN_LEVEL,[d2,d3,a2,a3],24
    ret   [],4
.else
    movbu (24,a1),d0
    cmp   3,d0
    bhi   1f
    ret   [],4
.endif
1:
    clr   d0
    ret   [],4

/* =========================================================================
 * Hook A: gr_wl @ 0x6036248a (8 B -> jmp gr_wl; nop*3)
 * Entry: a2 = job, a3 = job+4, d1 = (8,a3) = job+12. (0,sp) = call slot (4 B).
 * ========================================================================= */
gr_wl:
    cmp   0,d1
    bne   gr_wl_stock
    mov   (16,a2),d0
    and   -129,d0                    /* allow 0x00 or 0x80 (Soft Focus / Bloom) */
.if ! ENABLE_HIGH_RES                /* `and` sets Z itself; the 2 B make room for the longer call below */
    cmp   0,d0
.endif
    bne   gr_wl_stock
    movbu (21,a3),d0
    cmp   2,d0
    beq   gr_wl_stock
    mov   (11308,a2),d0
    cmp   2,d0                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    bne   gr_wl_stock
    movhu (16,a3),d0                 /* job+20: job type gate (0x60366506) */
.if ENABLE_STILL_ONLY_FX
    /* movie_4k_stutter.md fix 2: grain runs only for still jobs 0x1000 / 0x0000 (no video, no LV, no RAW-edit key mix) */
    cmp   0,d0
    beq   2f
    cmp   0x1000,d0
    bne   gr_wl_stock
2:
.else
    mov   d0,d1
    and   0xf00,d1
    cmp   0x100,d1
    beq   gr_wl_stock
    mov   d0,d1
    and   0xf0,d1
    cmp   0x10,d1
    beq   gr_wl_stock
    cmp   0x20,d1
    beq   gr_wl_stock
    cmp   0x40,d1
    beq   gr_wl_stock
    cmp   0x30,d1
    bne   2f
    and   0x0f,d0
    cmp   1,d0
    bls   gr_wl_stock                /* reject live view 0x0030 / 0x0130 */
2:
.endif

.if ENABLE_HIGH_RES
    /* High Res Shot / Live ND: no grain in the preview of the stock raw file. The grain's noise table and texture come from memory pool 5,
     * where that file's compressed raw data still waits to be written: they destroyed it (camera-tested 2026-12-29, docs/high_res.md) */
    call  E140_HR_GRAIN,[],4         /* feature_high_res: 0 in its two drive modes, else gr_level */
.else
    call  gr_level,[],4
.endif
    cmp   0,d0
    beq   gr_wl_stock

    mov   (11308,a2),d2              /* save original key 2 (d2 free here) */
    mov   GF_II_KEY,d0
    mov   d0,(11308,a2)
    mov   a2,a0
.if ENABLE_DEBUG_LOG
    call  E140_DL_GRAIN,[],4
.else
    call  E140_WL_GF,[],4
.endif
    mov   d2,(11308,a2)              /* restore original key 2 */
    bra   gr_wl_ret

gr_wl_stock:
    mov   a2,a0
    call  E140_WL_STOCK,[],4
gr_wl_ret:
    jmp   E140_WL_RESUME

/* =========================================================================
 * Hook B: gr_alloc @ 0x603624f0 (6 B -> jmp gr_alloc; nop)
 * Entry: a0 = job, a1 = arg2, a2 = job+4, d1 = job+12, d0 = 40642.
 * ========================================================================= */
gr_alloc:
    cmp   0,d1
    bne   gr_alloc_err
    movhu (11314,a0),d0
    cmp   3,d0
    blt   gr_alloc_zero
    mov   (11008,a0),d1              /* entry 2 handler ptr (10984 + 2*12) */
    cmp   E140_GF_DEV_ENTRY,d1
    beq   1f
    cmp   4,d0
    blt   gr_alloc_zero
    mov   (11020,a0),d1              /* entry 3 handler ptr (10984 + 3*12) */
    cmp   E140_GF_DEV_ENTRY,d1
    bne   gr_alloc_zero
1:
    call  gr_alloc_do,[d2,a2],12
    bra   gr_alloc_err

gr_alloc_do:
    mov   a0,a2
    mov   (11308,a2),d2
    mov   GF_II_KEY,d0
    mov   d0,(11308,a2)
.if ENABLE_DEBUG_LOG
    call  E140_DL_GALLOC,[],4
.else
    call  E140_ALLOC_GF,[],4
.endif
    mov   d2,(11308,a2)
    ret   [d2,a2],12

gr_alloc_zero:
    clr   d0
gr_alloc_err:
    jmp   E140_ALLOC_RESUME

/* =========================================================================
 * Hook C: gr_free @ 0x60362502 (7 B -> jmp gr_free; nop; nop)
 * Entry: a0 = job.
 * ========================================================================= */
gr_free:
    movbu (12,a0),d0
    cmp   1,d0
    beq   1f
    mov   (14224,a0),d0
    cmp   0,d0
    bne   1f
    ret   [],4
1:
.if ENABLE_DEBUG_LOG
    jmp   E140_DL_FREE
.else
    jmp   E140_FREE_CALL
.endif

/* =========================================================================
 * Hook D: gr_sel @ 0x603c21a2 (9 B -> jmp gr_sel; nop*4)
 * Leaf hook: a0 = ctx, a2 = ctx+4. Zero calls, zero stack, preserves a0/a2.
 * ========================================================================= */
gr_sel:
    mov   (52,a0),d0
    cmp   2,d0                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    bne   gr_sel_stock
    mov   (a2),a1
    movbu (16,a1),d1
    cmp   0,d1
    bne   gr_sel_stock               /* kind 0 only (never kind 3) */
    movhu (12,a1),d1
    cmp   256,d1
    bne   gr_sel_stock               /* stage 0x0100 only */
    mov   1,d0
    ret   [a2],8

gr_sel_stock:
    cmp   GF_I_KEY,d0
    jmp   E140_COMB_SEL_RESUME

/* =========================================================================
 * Hook E: gr_c1 @ 0x603ad9b2 (6 B -> jmp gr_c1; nop)
 * Entry in Combiner 1: (4,sp) = ctx, a2 = bank, d3 = 1024.
 * ========================================================================= */
gr_c1:
    mov   0x00200001,d0
    mov   d0,(4,a2)
    mov   (4,sp),a0
    mov   (52,a0),d0
    cmp   2,d0                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    beq   1f
    mov   3822,d0
    jmp   E140_C1_CONT
1:
    call  gr_level,[],4
    cmp   0,d0
    bne   2f
    mov   2,d0                       /* safe Med fallback if LOOKS absent */
2:
    add   d0,d0
    mov   gr_gains-2,a0
    add   d0,a0
    movhu (a0),d1                    /* B_Y = 160 / 352 / 640 (Low / Med / High) */

    mov   3822,d0
    mov   d0,(8,a2)
    mov   42,d0
    asl   16,d0
    mov   d0,(88,a2)                 /* 0x002a0000 */
    mov   d0,(132,a2)
    mov   d3,d0
    asl   16,d0
    or    d3,d0
    mov   d0,(92,a2)                 /* A_Y=1024, A_Cb=1024 (full colour) */
    mov   d3,(96,a2)                 /* A_Cr=1024 (full colour) */
    mov   d1,(136,a2)                /* B_Y=gain, B_Cb=0 (Y-only grain) */
    clr   d0
    jmp   E140_C1_EXIT               /* (140,a2)=0 + ret [d2,d3,a2,a3],24 */

    .balign 2
gr_gains:
    .hword 160, 352, 640
