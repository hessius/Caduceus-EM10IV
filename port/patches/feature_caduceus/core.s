/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — shared film-simulation core
 *
 * This is the single copy of the look pipeline used by both entry points:
 *   - COLOR WHEEL / Color Creator: mode 0x9481 == 9, Hue 0xe8f1 -> look index
 *     (the CC resolver lives in entry_cc.s, Section 3 tail)
 *   - ART Filter: picmode 100..109 / 119..124 + variation 0x44c1 -> slot 0..30
 *     (the ART key/mono hooks + resolver live here when ENABLE_ART)
 *
 * Shared pipeline (both entry points):
 *   1. cc_sel   @ 0x603bd31a  (unpack sat + route via color_builder)
 *   2. cc_hl    @ 0x603bd337  (12-sector Hue/Lightness in output+688)
 *   3. fs_hook  @ 0x603be46b  (v4 CCM N=L*M + Blacks/Whites Tone LUT remap)
 *
 * Entry points are selected at assembly time with ENABLE_ART / ENABLE_CC.
 * Placement: proven Section 1 tail (0x60210090 .. <0x602107e0).
 * Rules: zero clr aN; preserve caller ABI at every hook; lock-free prop_getter.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global cc_sel
    .global cc_hl
    .global fs_hook
    .global fs_apply
    .global p_get
    .global resolve_look
    .global data_start
.if ENABLE_ART
    .global art_key_hook
    .global lv_mono_hook
    .global art_slot_tbl
.endif

/* Heap state block P offsets (must match sd_loader.s) */
    .equ P_HCOPY,        4
    .equ P_LOOKS_PTR,    8
    .equ P_LOOKS_META,   12
    .equ P_APPLY_COUNT,  16
    .equ P_HSL_COUNT,    20

/* Stack frame offsets for fs_apply (N = 128; (0,sp) reserved for outgoing call return PC) */
    .equ ST_CTX,     4
    .equ ST_N,       8
    .equ ST_VER,     12
    .equ ST_BUF,     16
    .equ ST_OUT,     20
    .equ ST_P,       24
    .equ ST_IDX,     28
    .equ ST_REC,     32
    .equ ST_EXT,     36
    /* CCM scratch: M (18B @ 40), N (18B @ 60), P (18B @ 80) */
    .equ ST_M,       40
    .equ ST_N_MTX,   60
    .equ ST_P_MTX,   80
    /* Tone scratch (reused after CCM): lo @ 40, cB @ 44, cW @ 48, K @ 52 */
    .equ ST_LO,      40
    .equ ST_CB,      44
    .equ ST_CW,      48
    .equ ST_K,       52
.if ENABLE_MIX_SCALE
    /* --mix-scale (port/docs/v0.5.2_mix_range.md): ext[10] matrixScale 0 = 1/128, 1 = 1/64, 2 = 1/32 */
    .equ ST_SHIFT,   100         /* 7 - scale */
    .equ ST_RND,     104         /* 64 >> scale */
    .equ ST_FIT,     108         /* mix strength in 1/8, 8 = as in the look */
    .equ MIX_HW_LIMIT,  511      /* +-4.0; analysis/guess from the camera probe (v0.5.2_mix_range.md section 7) */
.if ENABLE_MIX_SCALE2
    .equ MIX_SCALE_MAX, 2
.else
    .equ MIX_SCALE_MAX, 1
.endif
.endif

/* =========================================================================
 * Hook entries at _start (0x60210090)
 * ========================================================================= */
_start:
fs_hook:
    mov   d3,a0
    call  fs_apply,[d2,d3,a2,a3],128
    mov   d3,a0
    call  E140_GAMMA_STAGE,[d2,d3,a2,a3],52
    jmp   E140_HOOK_RESUME

/* =========================================================================
 * ART entry: key mapping + LV mono hooks (compiled only with ENABLE_ART)
 * ========================================================================= */
.if ENABLE_ART

/* =========================================================================
 * Macro: CHK_SLOT_ACTIVE p_reg, slot_reg, fail_lbl
 * Validates heap state P + LOOKS.BIN and checks unsigned slot_reg < n.
 * Clobbers ONLY d0 and p_reg (preserves slot_reg, sp, mdr, zero calls).
 * ========================================================================= */
    .macro CHK_SLOT_ACTIVE p_reg, slot_reg, fail_lbl
    movhu (E140_P_HANDLE),d0
    cmp   0,d0
    beq   \fail_lbl
    asl   7,d0
    mov   E140_P_BASE,\p_reg
    add   d0,\p_reg
    mov   E140_P_POOL1_LO,d0
    cmp   d0,\p_reg
    bcs   \fail_lbl
    mov   E140_P_POOL1_HI,d0
    cmp   d0,\p_reg
    bcc   \fail_lbl
    mov   (0,\p_reg),d0
    cmp   E140_P_MAGIC,d0
    bne   \fail_lbl
    movhu (P_HCOPY,\p_reg),d0
    asl   7,d0
    add   E140_P_BASE,d0
    cmp   d0,\p_reg
    bne   \fail_lbl
    /* Require SD loader completed successfully (state == 1) */
    movbu (P_SD_STATE,\p_reg),d0
    cmp   1,d0
    bne   \fail_lbl
    mov   (P_LOOKS_PTR,\p_reg),d0
    cmp   0,d0
    beq   \fail_lbl
    mov   (P_LOOKS_META,\p_reg),d0
    exthu d0
    cmp   1,d0
    bcs   \fail_lbl
    cmp   33,d0
    bcc   \fail_lbl
    cmp   d0,\slot_reg
    bcc   \fail_lbl
    .endm

/* =========================================================================
 * Hook 0: art_key_hook @ 0x6035712a in effect_key_map (retf [a2,a3],8)
 * Replaces 6 B: movhu (a1),d0; cmp 100,d0; blt 0x6035713a.
 * Maps (hw_pm, variant) via art_slot_tbl -> slot 0..30.
 * STRICT ABI: preserve d2,d3,a0,a1,a3,sp,mdr (ZERO calls, ZERO clr aN).
 * Only clobbers d0, d1, a2.
 * ========================================================================= */
art_key_hook:
    movhu (a1),d0
    cmp   100,d0
    blt   ak_non_art
    cmp   109,d0
    bgt   ak_hi
    add   -100,d0
    bra   ak_map
ak_hi:
    cmp   119,d0
    blt   ak_stock_art
    cmp   124,d0
    bgt   ak_stock_art
    add   -109,d0                /* d0 = art_idx 0..15 */
ak_map:
    mov   d0,d1
    add   d0,d0
    add   d1,d0                  /* d0 = art_idx * 3 */
    mov   art_slot_tbl,a2
    add   d0,a2                  /* a2 -> {base_slot, max_var, prop_idx} */
    movbu (1,a2),d1              /* d1 = max_var (1..3) */
    cmp   1,d1
    ble   1f
    movbu (4,a1),d0              /* d0 = ART variation (1..3) */
    cmp   1,d0
    bge   2f
    mov   1,d0
2:
    cmp   d1,d0
    ble   3f
    mov   d1,d0
3:
    add   -1,d0
    bra   4f
1:
    clr   d0
4:
    movbu (0,a2),d1              /* d1 = base_slot */
    add   d0,d1                  /* d1 = slot 0..30 */
    CHK_SLOT_ACTIVE a2, d1, ak_stock_art
    jmp   E140_ART_NATURAL       /* 0x6035711f: emits {0, 0, 2} */
ak_stock_art:
    jmp   E140_ART_STOCK         /* 0x60357130 */
ak_non_art:
    jmp   E140_ART_NON_ART       /* 0x6035713a */

/* =========================================================================
 * Hook 0b: lv_mono_hook @ 0x6031968f in is_lv_mono (retf [],0)
 * Replaces 5 B: extbu d0; cmp 104,d0; beq 0x603196a2.
 * Disables LV B&W flag (0x800000) when Grainy Film I/II (hw_pm=104 -> slots 6,7)
 * or Dramatic Tone I/II (hw_pm=109, d1=1/2 -> slots 16,17) mapped to active look.
 * STRICT ABI: preserve d2,d3,a2,a3,sp,mdr (ZERO calls, ZERO clr aN).
 * Only clobbers d0, d1, a0, a1.
 * ========================================================================= */
lv_mono_hook:
    extbu d0
    cmp   104,d0
    beq   lvm_104
    cmp   109,d0
    beq   lvm_109
    jmp   E140_LV_MONO_RESUME    /* 0x60319694 (d0 extbu'd, d1 intact) */
lvm_104:
    extbu d1
    cmp   2,d1
    bne   1f
    mov   7,d1
    bra   2f
1:
    mov   6,d1
2:
    CHK_SLOT_ACTIVE a0, d1, lvm_stock_one
    clr   d0
    retf  [],0
lvm_109:
    extbu d1
    cmp   2,d1
    bne   1f
    mov   17,d1
    bra   2f
1:
    mov   16,d1
2:
    CHK_SLOT_ACTIVE a0, d1, lvm_stock_one
    clr   d0
    retf  [],0
lvm_stock_one:
    jmp   E140_LV_MONO_ONE       /* 0x603196a2: emits 1 */

.endif /* ENABLE_ART */

/* =========================================================================
 * Hook 1: cc_sel @ 0x603bd31a (replaces cmp 11,d1; bne 0x603bd352; mov (12,a2),d1)
 * Entry: d1 = key, a2 = ctx, a3 = request, d3 = request+12 (live on non-11 path).
 * ========================================================================= */
cc_sel:
    cmp   11,d1
    beq   sel_color
    add   -20,sp                 /* (0) call slot, (4) mdr, (8) d3, (12) a2, (16) a3 */
    mov   mdr,d0
    mov   d0,(4,sp)
    mov   d3,(8,sp)
    mov   a2,(12,sp)
    mov   a3,(16,sp)

    call  resolve_look,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   sel_stock

    /* Unpack canonical sat[0..11] -> request+1816..1827 (clamped -5..5) */
    mov   (16,sp),a3
    add   1816,a3
    movbu (32,a1),d3             /* tone_flag */
    movbu (44,a1),d2             /* sat_mark */
    clr   d1                     /* k = 0..11 */
sel_sat_loop:
    cmp   1,d3
    bne   sel_sat_raw
    cmp   1,d2
    bne   sel_sat_zero
    mov   d1,d0
    lsr   1,d0
    add   38,d0
    movbu (d0,a1),d0
    btst  1,d1
    beq   1f
    lsr   4,d0
1:
    and   15,d0
    asl   28,d0
    asr   28,d0
    bra   sel_sat_clamp
sel_sat_zero:
    clr   d0
    bra   sel_sat_clamp
sel_sat_raw:
    mov   d1,d0
    add   33,d0
    movbu (d0,a1),d0
    extb  d0
sel_sat_clamp:
    cmp   5,d0
    ble   2f
    mov   5,d0
2:
    cmp   -5,d0
    bge   3f
    mov   -5,d0
3:
    movbu d0,(a3)
    inc   a3
    inc   d1
    cmp   12,d1
    bne   sel_sat_loop

    mov   (4,sp),d0
    mov   d0,mdr
    mov   (8,sp),d3
    mov   (12,sp),a2
    mov   (16,sp),a3
    add   20,sp
sel_color:
    mov   (12,a2),d1             /* displaced 0x603bd31e */
    jmp   E140_COLOR_TARGET      /* 0x603bd321 */
sel_stock:
    mov   (4,sp),d0
    mov   d0,mdr
    mov   (8,sp),d3
    mov   (12,sp),a2
    mov   (16,sp),a3
    add   20,sp
    jmp   E140_STOCK_OTHER       /* 0x603bd352 */

/* =========================================================================
 * Hook 2: cc_hl @ 0x603bd337 (replaces mov (60,a2),d0; btst 2,d0)
 * Entry: a2 = ctx, a3 = request+1816. Must leave PSW flags from displaced btst!
 * ========================================================================= */
cc_hl:
    add   -32,sp
    mov   d1,(4,sp)
    mov   d2,(8,sp)
    mov   d3,(12,sp)
    mov   a0,(16,sp)
    mov   a1,(20,sp)
    mov   a3,(24,sp)
    mov   mdr,d0
    mov   d0,(28,sp)

    /* Skip stock COLOR (request key == 11) */
    movbu (-1808,a3),d1
    movbu (-1807,a3),d0
    movhu (-1806,a3),d2
    asl   24,d1
    asl   16,d0
    or    d0,d1
    or    d2,d1
    cmp   11,d1
    beq   hl_out

    call  resolve_look,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   hl_out

    /* Increment P_HSL_COUNT */
    mov   (P_HSL_COUNT,a0),d0
    inc   d0
    mov   d0,(P_HSL_COUNT,a0)

    /* Check flags bit 1 (H/L enabled) */
    movbu (31,a1),d0
    btst  2,d0
    beq   hl_out

    /* Write 12-sector Hue (+18) and Lightness (+22) in output+688 */
    mov   (12,a2),a3
    add   706,a3                 /* output + 688 + 18 */
    clr   d2                     /* r = 0..11 */
hl_loop:
    mov   hl_perm,a0
    movbu (d2,a0),d1             /* w = hl_perm[r] */

    /* Hue: rec[w] clamped -15..15 -> 1000 * h -> (0,a3); + turns toward the previous sector (hue_direction.md) */
    movbu (d1,a1),d0
    extb  d0
    cmp   15,d0
    ble   1f
    mov   15,d0
1:
    cmp   -15,d0
    bge   2f
    mov   -15,d0
2:
    mov   1000,d3
    mul   d0,d3
    movhu d3,(a3)

    /* Lightness: rec[12+w] clamped -15..15 -> hl_light_lut[l+15] -> (4,a3) */
    add   12,d1
    movbu (d1,a1),d0
    extb  d0
    cmp   15,d0
    ble   3f
    mov   15,d0
3:
    cmp   -15,d0
    bge   4f
    mov   -15,d0
4:
    add   15,d0
    add   d0,d0
    mov   hl_light_lut,a0
    movhu (d0,a0),d3
    movhu d3,(4,a3)

    add   24,a3
    inc   d2
    cmp   12,d2
    bne   hl_loop

hl_out:
    mov   (28,sp),d0
    mov   d0,mdr
    mov   (4,sp),d1
    mov   (8,sp),d2
    mov   (12,sp),d3
    mov   (16,sp),a0
    mov   (20,sp),a1
    mov   (24,sp),a3
    add   32,sp
    mov   (60,a2),d0             /* displaced 0x603bd337 */
    btst  2,d0                   /* displaced 0x603bd33a (sets Z for 0x603bd33d) */
    jmp   E140_HL_RESUME         /* 0x603bd33d */

/* =========================================================================
 * p_get: validate 0x622ca682 handle -> a0 = P or 0.
 * Entered as call p_get,[d2],8 -> ret [d2],8
 * ========================================================================= */
p_get:
    movhu (E140_P_HANDLE),d0
    cmp   0,d0
    beq   pg_null
    asl   7,d0
    mov   E140_P_BASE,a0
    add   d0,a0
    mov   a0,d1
    mov   E140_P_POOL1_LO,d2
    cmp   d2,d1
    bcs   pg_null
    mov   E140_P_POOL1_HI,d2
    cmp   d2,d1
    bcc   pg_null
    mov   (0,a0),d0
    cmp   E140_P_MAGIC,d0
    bne   pg_null
    movhu (P_HCOPY,a0),d0
    movhu (E140_P_HANDLE),d1
    cmp   d1,d0
    bne   pg_null
    ret   [d2],8
pg_null:
    mov   0,a0
    ret   [d2],8

/* =========================================================================
 * resolve_look: check heap P, LOOKS.BIN loaded, lock-free prop 0x9481 +
 *   variant prop 0x44c1 -> slot 0..30, and check unsigned slot < n.
 * Entered as call resolve_look,[d2,d3,a2,a3],32 ->
 *   a0 = P (or 0), a1 = rec, d0 = idx, d1 = looks_meta
 * Frame layout: (0) call ret, (4) base_slot, (8) max_var, (16..28) saved regs.
 * ========================================================================= */
resolve_look:
    call  p_get,[d2],8
    cmp   0,a0
    beq   rl_none
    mov   a0,a2                  /* a2 = P */
    mov   (P_LOOKS_PTR,a2),a3    /* a3 = buf */
    cmp   0,a3
    beq   rl_none
    mov   (P_LOOKS_META,a2),d3
    mov   d3,d2
    exthu d2                     /* d2 = n */
    cmp   1,d2
    bcs   rl_none
    cmp   33,d2
    bcc   rl_none

    /* Lock-free prop_getter(0x9481, 0, 0) -> ART raw code */
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12

.if ENABLE_CC
    /* Color Creator / Color Wheel: hand off to the Section-3 entry continuation. */
    cmp   9,d0
    bne   1f
    jmp   E140_CC_LOOKUP
1:
.endif

.if ENABLE_ART
    /* ART Filter: picmode 100..109 / 119..124 + variation 0x44c1 -> slot. */
    cmp   100,d0
    blt   rl_none
    cmp   109,d0
    bgt   rl_hi
    add   -100,d0
    bra   rl_map
rl_hi:
    cmp   119,d0
    blt   rl_none
    cmp   124,d0
    bgt   rl_none
    add   -109,d0                /* d0 = art_idx 0..15 */
rl_map:
    mov   d0,d1
    add   d0,d0
    add   d1,d0
    mov   art_slot_tbl,a0
    add   d0,a0
    movbu (0,a0),d0              /* d0 = base_slot */
    movbu (2,a0),d1              /* d1 = prop_idx (0 or 1..12) */
    cmp   0,d1
    beq   rl_chk_slot
    mov   d0,(4,sp)
    movbu (1,a0),d0
    mov   d0,(8,sp)
    mov   E140_PROP_ART_VAR_KEY,d0
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   1,d0
    bge   1f
    mov   1,d0
1:
    mov   (8,sp),d1
    cmp   d1,d0
    ble   2f
    mov   d1,d0
2:
    add   -1,d0
    mov   (4,sp),d1
    add   d1,d0                  /* d0 = base_slot + (var - 1) */
rl_chk_slot:
    cmp   d2,d0
    bcc   rl_none                /* unsigned slot >= n -> stock fallback */
.else
    bra   rl_none
.endif

    /* rec = buf + 64 + 64 * slot */
    mov   d0,d1
    asl   6,d1
    add   64,d1
    mov   a3,a1
    add   d1,a1
    mov   a2,a0
    mov   d3,d1                  /* d1 = looks_meta, d0 = slot */
    ret   [d2,d3,a2,a3],32

rl_none:
    mov   0,a0
    ret   [d2,d3,a2,a3],32

/* =========================================================================
 * fs_apply(a0 = ctx) — Stage B (v4 CCM) + Stage C (Tone LUT)
 * Frame: [d2,d3,a2,a3],128
 * ========================================================================= */
    .balign 4
fs_apply:
    cmp   0,a0
    beq   fs_ret
    mov   (12,a0),a3             /* a3 = output */
    cmp   0,a3
    beq   fs_ret
    mov   a0,(ST_CTX,sp)
    mov   a3,(ST_OUT,sp)

    call  resolve_look,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   fs_ret

    mov   a0,(ST_P,sp)
    mov   a1,(ST_REC,sp)
    mov   d0,(ST_IDX,sp)
    mov   (P_LOOKS_PTR,a0),a2
    mov   a2,(ST_BUF,sp)
    mov   d1,d0
    exthu d1
    lsr   16,d0
    mov   d1,(ST_N,sp)
    mov   d0,(ST_VER,sp)

    /* =====================================================================
     * Stage B: v4 3x3 CCM N = L * M (when ver == 4) -> output+80 (18B packed)
     * ===================================================================== */
    cmp   4,d0
    bne   stage_tone

    /* ext = buf + 64 + 64*n + 16*idx */
    mov   (ST_N,sp),d0
    asl   6,d0
    add   64,d0
    mov   (ST_IDX,sp),d1
    asl   4,d1
    add   d1,d0
    mov   (ST_BUF,sp),a1
    add   d0,a1
    mov   a1,(ST_EXT,sp)

.if ENABLE_MIX_SCALE
    /* unknown / too large scale -> matrix off (stock M) */
    movbu (10,a1),d0
    cmp   MIX_SCALE_MAX+1,d0
    bcc   stage_tone
    mov   64,d1
    lsr   d0,d1
    mov   d1,(ST_RND,sp)
    mov   7,d1
    sub   d0,d1
    mov   d1,(ST_SHIFT,sp)
    mov   8,d1
    mov   d1,(ST_FIT,sp)         /* strength in 1/8, lowered until the matrix fits the hardware */
.endif

    /* Validate ext[1..6] in -64..64 and not all zero */
    add   1,a1
    mov   6,d2
    clr   d3
ccm_chk:
    movbu (a1),d0
    extb  d0
    or    d0,d3
    add   64,d0
    cmp   129,d0
    bcc   stage_tone
    inc   a1
    add   -1,d2
    bne   ccm_chk
    cmp   0,d3
    beq   stage_tone

    /* Read stock 9 x s16 from output+80 into ST_M */
    mov   (ST_OUT,sp),a1
    add   80,a1
    mov   (a1),d0
    movhu d0,(ST_M+0,sp)
    lsr   16,d0
    movhu d0,(ST_M+2,sp)
    mov   (4,a1),d0
    movhu d0,(ST_M+4,sp)
    lsr   16,d0
    movhu d0,(ST_M+6,sp)
    mov   (8,a1),d0
    movhu d0,(ST_M+8,sp)
    lsr   16,d0
    movhu d0,(ST_M+10,sp)
    mov   (12,a1),d0
    movhu d0,(ST_M+12,sp)
    lsr   16,d0
    movhu d0,(ST_M+14,sp)
    mov   (16,a1),d0
    movhu d0,(ST_M+16,sp)

    /* Verify each row of M sums to 0x80 (mod 65536) */
    mov   sp,a0
    add   ST_M,a0
    mov   3,d2
row_chk:
    movhu (a0),d0
    movhu (2,a0),d1
    add   d1,d0
    movhu (4,a0),d1
    add   d1,d0
    exthu d0
    cmp   128,d0
    bne   stage_tone
    add   6,a0
    add   -1,d2
    bne   row_chk

    /* Compute off-diagonals N_ij = M_ij + ((la*(M_aj-M_ij) + lb*(M_bj-M_ij) + 64)>>7) */
mix_try:
    mov   (ST_EXT,sp),a1
    mov   nij_tbl,a0
    mov   nij_tbl_end,a3
    mov   sp,a2
    add   ST_M,a2                /* a2 = &M[0]; (20,a2) = &N[0] */
nij_loop:
    movbu (0,a0),d0
    movhu (d0,a2),d0
    exth  d0                     /* d0 = M_ij */
    movbu (1,a0),d1
    movhu (d1,a2),d1
    exth  d1
    sub   d0,d1
    movbu (3,a0),d2
    movbu (d2,a1),d2
    extb  d2
    mul   d2,d1                  /* d1 = l_ia * (M_aj - M_ij) */
    movbu (2,a0),d3
    movhu (d3,a2),d3
    exth  d3
    sub   d0,d3
    movbu (4,a0),d2
    movbu (d2,a1),d2
    extb  d2
    mul   d2,d3                  /* d3 = l_ib * (M_bj - M_ij) */
    add   d3,d1
.if ENABLE_MIX_SCALE
    mov   (ST_RND,sp),d2
    add   d2,d1
    mov   (ST_SHIFT,sp),d2
    asr   d2,d1
    mov   (ST_FIT,sp),d2         /* 8/8 = unchanged */
    mul   d2,d1
    asr   3,d1
.else
    add   64,d1
    asr   7,d1
.endif
    add   d1,d0
    movbu (0,a0),d1
    add   20,d1                  /* offset ST_N_MTX - ST_M */
    movhu d0,(d1,a2)
    add   5,a0
    cmp   a3,a0
    bne   nij_loop

    mov   sp,a0
    add   ST_P_MTX,a0
    mov   sp,a1
    add   ST_N_MTX,a1
    call  E140_CCM_PACK,[d2,a2,a3],12

.if ENABLE_MIX_SCALE
    /* A packed coefficient beyond +-MIX_HW_LIMIT renders black (camera-tested, looks 5..7 of the probe pack):
     * retry with the look's mix 1/8 weaker. No clamp: rows must keep summing to 128. Strength 0 -> stock M.
     * a0 still points at ST_P_MTX (stock ccm_pack never writes a0). */
    mov   9,d2
mix_chk:
    movhu (a0),d0
    exth  d0
    add   MIX_HW_LIMIT,d0
    cmp   2*MIX_HW_LIMIT+1,d0
    bcc   mix_weaker
    add   2,a0
    add   -1,d2
    bne   mix_chk
.endif
    mov   (ST_OUT,sp),a1
    add   80,a1
    movhu (ST_P_MTX+0,sp),d0
    movhu (ST_P_MTX+2,sp),d1
    asl   16,d1
    or    d1,d0
    mov   d0,(a1)
    movhu (ST_P_MTX+4,sp),d0
    movhu (ST_P_MTX+6,sp),d1
    asl   16,d1
    or    d1,d0
    mov   d0,(4,a1)
    movhu (ST_P_MTX+8,sp),d0
    movhu (ST_P_MTX+10,sp),d1
    asl   16,d1
    or    d1,d0
    mov   d0,(8,a1)
    movhu (ST_P_MTX+12,sp),d0
    movhu (ST_P_MTX+14,sp),d1
    asl   16,d1
    or    d1,d0
    mov   d0,(12,a1)
    movhu (ST_P_MTX+16,sp),d0
    mov   d0,(16,a1)
.if ENABLE_MIX_SCALE
    bra   stage_tone
mix_weaker:
    mov   (ST_FIT,sp),d0
    add   -1,d0
    beq   stage_tone
    mov   d0,(ST_FIT,sp)
    bra   mix_try
.endif

    /* =====================================================================
     * Stage C: Blacks / Whites 256 x u16 10-bit Tone LUT Remap
     * ===================================================================== */
stage_tone:
    mov   (ST_REC,sp),a1
    movbu (32,a1),d0
    cmp   1,d0
    bne   stage_done
    mov   (ST_OUT,sp),a3
    mov   (2608,a3),d0
    cmp   0,d0
    beq   stage_done

    /* LV idempotency: if output+2608 == output+2612, only remap when stock rebuilt it */
    mov   a3,d1
    add   2612,d1
    cmp   d1,d0
    bne   tone_fresh
    mov   (ST_CTX,sp),a0
    mov   (4,a0),a2
    cmp   0,a2
    beq   1f
    mov   (1524,a2),d1
    cmp   0,d1
    bne   tone_fresh
1:
    mov   (60,a0),d1
    and   0x8268063e,d1
    beq   stage_done

tone_fresh:
.if ENABLE_LOOK_HMS
    /* look_hms.s: Highlights/Midtones/Shadows bend; returns the clamped B, W */
    call  E140_HMS_TONE,[d2,d3,a2,a3],64
.else
    /* Clamp B = rec[33], W = rec[34] to -5..5 */
    movbu (33,a1),d0
    extb  d0
    cmp   5,d0
    ble   1f
    mov   5,d0
1:
    cmp   -5,d0
    bge   2f
    mov   -5,d0
2:
    movbu (34,a1),d1
    extb  d1
    cmp   5,d1
    ble   3f
    mov   5,d1
3:
    cmp   -5,d1
    bge   4f
    mov   -5,d1
4:
.endif
    mov   d0,d2
    or    d1,d2
    beq   stage_done

    /* lo = (B > 0 ? 8*B : 0), cB = (B < 0 ? -12*B : 0) */
    clr   d2
    clr   d3
    cmp   0,d0
    blt   5f
    mov   d0,d2
    asl   3,d2
    bra   6f
5:
    mov   -12,d3
    mul   d0,d3
6:
    mov   d2,(ST_LO,sp)
    mov   d3,(ST_CB,sp)

    /* hi = (W < 0 ? 1023 + 10*W : 1023), cW = (W > 0 ? 12*W : 0) */
    mov   1023,d3
    clr   d2
    cmp   0,d1
    blt   7f
    mov   12,d2
    mul   d1,d2
    bra   8f
7:
    mov   10,d0
    mul   d1,d0
    add   d0,d3
8:
    mov   d2,(ST_CW,sp)
    mov   (ST_LO,sp),d0
    sub   d0,d3
    mov   1025,d0
    mul   d0,d3
    mov   d3,(ST_K,sp)

    /* Copy LUT from (2608,a3) -> output+2612 if not already pointing there */
    mov   a3,a0
    add   2612,a0
    mov   (2608,a3),a1
    cmp   a0,a1
    beq   tone_nocopy
    clr   d1
tone_copy:
    movhu (d1,a1),d0
    movhu d0,(d1,a0)
    add   2,d1
    cmp   512,d1
    bne   tone_copy
    mov   a0,(2608,a3)
tone_nocopy:
    mov   (4,a3),d0
    and   -257,d0
    mov   d0,(4,a3)

    mov   a0,a1
    add   512,a1
    clr   d3
tone_loop:
    movhu (a0),d0
    cmp   1023,d0
    bls   1f
    mov   1023,d0
1:
    mov   1023,d1
    sub   d0,d1
    mov   d1,d2
    mul   d1,d2
    lsr   10,d2
    mul   d1,d2
    lsr   10,d2
    mov   (ST_CB,sp),d1
    mul   d1,d2
    lsr   10,d2
    sub   d2,d0
    bge   2f
    clr   d0
2:
    mov   d0,d2
    mul   d0,d2
    lsr   10,d2
    mul   d0,d2
    lsr   10,d2
    mov   (ST_CW,sp),d1
    mul   d1,d2
    lsr   10,d2
    add   d2,d0
    cmp   1023,d0
    bls   3f
    mov   1023,d0
3:
    mov   (ST_K,sp),d1
    mul   d1,d0
    add   1048575,d0
    lsr   20,d0
    mov   (ST_LO,sp),d1
    add   d1,d0
    cmp   d3,d0
    bcc   4f
    mov   d3,d0
4:
    mov   d0,d3
    movhu d0,(a0)
    add   2,a0
    cmp   a1,a0
    bne   tone_loop

stage_done:
    mov   (ST_P,sp),a0
    mov   (P_APPLY_COUNT,a0),d0
    inc   d0
    mov   d0,(P_APPLY_COUNT,a0)

fs_ret:
    ret   [d2,d3,a2,a3],128

    .balign 4
data_start:
hl_light_lut:
    .hword -1000,-900,-800,-700,-600,-500,-400,-350,-300,-250,-200,-150,-100,-50,-25,0,25,50,100,150,200,250,300,350,400,500,600,700,800,900,1000
hl_perm:
    .byte 0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11
nij_tbl:
    /* {ij_off, aj_off, bj_off, la_ext, lb_ext} relative to ST_M (40) */
    .byte  2,  8, 14, 1, 2
    .byte  4, 10, 16, 1, 2
    .byte  6,  0, 12, 3, 4
    .byte 10,  4, 16, 3, 4
    .byte 12,  0,  6, 5, 6
    .byte 14,  2,  8, 5, 6
nij_tbl_end:
.if ENABLE_ART
art_slot_tbl:
    /* {base_slot, max_var, prop_idx(0x44c1)} for art_idx 0..15 (slots 0..30) */
    .byte 0,  2, 1    /*  0: hw_pm 100 Pop Art I/II (var sid 363 -> idx 1) */
    .byte 2,  1, 0    /*  1: hw_pm 101 Soft Focus */
    .byte 3,  2, 4    /*  2: hw_pm 102 Pale&Light I/II (var sid 366 -> idx 4) */
    .byte 5,  1, 0    /*  3: hw_pm 103 Light Tone */
    .byte 6,  2, 2    /*  4: hw_pm 104 Grainy Film I/II (var sid 364 -> idx 2) */
    .byte 8,  3, 3    /*  5: hw_pm 105 Pin Hole I/II/III (var sid 365 -> idx 3) */
    .byte 11, 2, 9    /*  6: hw_pm 106 Diorama I/II (var sid 595 -> idx 9) */
    .byte 13, 2, 5    /*  7: hw_pm 107 Cross Process I/II (var sid 367 -> idx 5) */
    .byte 15, 1, 0    /*  8: hw_pm 108 Gentle Sepia */
    .byte 16, 2, 6    /*  9: hw_pm 109 Dramatic Tone I/II (var sid 368 -> idx 6) */
    .byte 18, 2, 7    /* 10: hw_pm 119 Key Line I/II (var sid 369 -> idx 7) */
    .byte 20, 2, 8    /* 11: hw_pm 120 Watercolor I/II (var sid 468 -> idx 8) */
    .byte 22, 3, 10   /* 12: hw_pm 121 Vintage I/II/III (var sid 661 -> idx 10) */
    .byte 25, 3, 11   /* 13: hw_pm 122 Partial Color I/II/III (var sid 663 -> idx 11) */
    .byte 28, 2, 12   /* 14: hw_pm 123 Bleach Bypass I/II (var sid 1454 -> idx 12) */
    .byte 30, 1, 0    /* 15: hw_pm 124 Instant Film */
.endif
    .balign 4
