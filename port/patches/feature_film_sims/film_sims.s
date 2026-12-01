/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — Stage 5: MVP Film Simulations
 * Option A: Color Creator (sid 111 == 21) + Hue dial (sid 617) ->
 *           12-sector HSL (output+688) + v4 CCM (output+80) + Tone LUT (output+2608/2612)
 *
 * Placement: Proven Section 1 FF tail (0x60210090 .. <0x602107e0, 1,872 B max).
 * Hook:      0x603be46b in dev_stage_list (stock: call 0x603bb28a,[d2,d3,a2,a3],52)
 *            replaced with 5B jmp fs_hook.
 * Fallback:  If LOOKS.BIN is not loaded, sid 111 != 21, or sid 617 >= look_count,
 *            leaves output struct 100% untouched (stock Color Creator behavior).
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global fs_hook
    .global fs_apply
    .global data_start

/* Stack frame offsets for fs_apply (N = 128; local 0..107) */
    .equ ST_CTX,     0
    .equ ST_N,       4
    .equ ST_VER,     8
    .equ ST_BUF,     12
    .equ ST_OUT,     16
    .equ ST_MGR,     20
    .equ ST_TMP,     24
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

/* NIJ macro: N_ij = M_ij + ((l_ia*(M_aj-M_ij) + l_ib*(M_bj-M_ij) + 64) >> 7)
 * a1 holds ext pointer (+1..+6 = l01,l02,l10,l12,l20,l21). Clobbers d0,d1,d2,d3,mdr. */
    .macro NIJ ij, aj, bj, la, lb, out
    movhu (\ij,sp),d0
    exth  d0
    movhu (\aj,sp),d1
    exth  d1
    sub   d0,d1
    movbu (\la,a1),d2
    extb  d2
    mul   d2,d1
    movhu (\bj,sp),d3
    exth  d3
    sub   d0,d3
    movbu (\lb,a1),d2
    extb  d2
    mul   d2,d3
    add   d3,d1
    add   64,d1
    asr   7,d1
    add   d1,d0
    movhu d0,(\out,sp)
    .endm

/* =========================================================================
 * Hook entry point at _start (0x60210090)
 * Entry from 0x603be46b: d3 == ctx, sp unchanged from dev_stage_list.
 * ========================================================================= */
_start:
fs_hook:
    mov   d3,a0
    call  fs_apply,[d2,d3,a2,a3],128
    mov   d3,a0
    call  E140_GAMMA_STAGE,[d2,d3,a2,a3],52
    jmp   E140_HOOK_RESUME

/* =========================================================================
 * fs_apply(a0 = ctx) — callable both from fs_hook and om-emu call:ABI
 * Frame: [d2,d3,a2,a3],128
 * ========================================================================= */
    .balign 4
fs_apply:
    cmp   0,a0
    beq   fs_ret
    mov   (12,a0),a3             /* a3 = output */
    cmp   0,a3
    beq   fs_ret

    mov   (E140_LOOKS_PTR),a2
    cmp   0,a2
    beq   fs_ret
    mov   (E140_LOOKS_META),d0
    mov   d0,d1
    exthu d1                     /* d1 = n (low u16) */
    lsr   16,d0                  /* d0 = ver (high u16) */
    cmp   1,d1
    bcs   fs_ret
    cmp   33,d1
    bcc   fs_ret

    mov   a0,(ST_CTX,sp)
    mov   d1,(ST_N,sp)
    mov   d0,(ST_VER,sp)
    mov   a2,(ST_BUF,sp)
    mov   a3,(ST_OUT,sp)

    /* Check Option A trigger: SettingManager sid 111 == 21 (Color Creator) */
    call  E140_SETTING_MGR,[],4
    cmp   0,a0
    beq   fs_ret
    mov   a0,(ST_MGR,sp)

    /* GetSetting(a0=mgr, d0=111, a1=&ST_TMP) via virtual table +8 */
    mov   (a0),a2
    mov   (8,a2),a2
    mov   111,d0
    mov   sp,a1
    add   ST_TMP,a1
    calls (a2)
    mov   (ST_TMP,sp),d0
    cmp   21,d0
    bne   fs_ret

    /* Read active look index from Color Creator Hue (sid 617) */
    mov   (ST_MGR,sp),a0
    mov   (a0),a2
    mov   (8,a2),a2
    mov   617,d0
    mov   sp,a1
    add   ST_IDX,a1
    calls (a2)
    mov   (ST_IDX,sp),d0
    mov   (ST_N,sp),d1
    cmp   d1,d0
    bcc   fs_ret                 /* unsigned idx >= n -> fallback stock */

    /* rec = buf + 64 + 64*idx */
    asl   6,d0
    add   64,d0
    mov   (ST_BUF,sp),a2
    add   d0,a2
    mov   a2,(ST_REC,sp)

    /* =====================================================================
     * Stage A: 12-Sector HSL Injection -> output+688 (stride 24B, +18 hue, +20 sat)
     * ===================================================================== */
    mov   (ST_OUT,sp),a3
    add   688,a3
    mov   0,a2                   /* sector r = 0..11 (never use clr a2!) */
hsl_loop:
    mov   perm_tbl,a0
    mov   a2,d0
    movbu (d0,a0),d1             /* w = perm_tbl[r] */

    /* Hue: rec[w] s8 clamped -15..15 -> -1000 * h -> (18,a3) */
    mov   (ST_REC,sp),a1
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
    mov   -1000,d2
    mul   d2,d0
    movhu d0,(18,a3)

    /* Sat: rec[12+w] s8 clamped -64..64 -> 16 * s -> (20,a3) */
    add   12,d1
    movbu (d1,a1),d0
    extb  d0
    cmp   64,d0
    ble   3f
    mov   64,d0
3:
    cmp   -64,d0
    bge   4f
    mov   -64,d0
4:
    asl   4,d0
    movhu d0,(20,a3)

    add   24,a3
    inc   a2
    cmp   12,a2
    bne   hsl_loop

    /* =====================================================================
     * Stage B: v4 3x3 CCM N = L * M (when ver == 4) -> output+80 (18B packed)
     * ===================================================================== */
    mov   (ST_VER,sp),d0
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
    bcc   stage_tone             /* out of range -> skip CCM */
    inc   a1
    add   -1,d2
    bne   ccm_chk
    cmp   0,d3
    beq   stage_tone             /* all-zero matrix -> no-op */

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

    /* Compute off-diagonals N_ij into ST_N_MTX and pack with stock E140_CCM_PACK */
    mov   (ST_EXT,sp),a1
    NIJ   ST_M+2,  ST_M+8,  ST_M+14, 1, 2, ST_N_MTX+2
    NIJ   ST_M+4,  ST_M+10, ST_M+16, 1, 2, ST_N_MTX+4
    NIJ   ST_M+6,  ST_M+0,  ST_M+12, 3, 4, ST_N_MTX+6
    NIJ   ST_M+10, ST_M+4,  ST_M+16, 3, 4, ST_N_MTX+10
    NIJ   ST_M+12, ST_M+0,  ST_M+6,  5, 6, ST_N_MTX+12
    NIJ   ST_M+14, ST_M+2,  ST_M+8,  5, 6, ST_N_MTX+14

    mov   sp,a0
    add   ST_P_MTX,a0
    mov   sp,a1
    add   ST_N_MTX,a1
    call  E140_CCM_PACK,[d2,a2,a3],12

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
    beq   stage_done             /* no active LUT */

    /* LV idempotency: if output+2608 == output+2612, only remap when stock rebuilt it
     * this pass ((4,ctx)->1524 != 0 or ((60,ctx) & 0x8268063e) != 0). */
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
    mov   d0,d2
    or    d1,d2
    beq   stage_done             /* both B and W zero */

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
    sub   d0,d3                  /* span = hi - lo */
    mov   1025,d0
    mul   d0,d3
    mov   d3,(ST_K,sp)           /* K = span * 1025 */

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
    and   -257,d0                /* clear output+4 bit 8 */
    mov   d0,(4,a3)

    mov   a0,a1
    add   512,a1
    clr   d3                     /* running monotonic max */
tone_loop:
    movhu (a0),d0
    cmp   1023,d0
    bls   1f
    mov   1023,d0
1:
    mov   1023,d1                /* t = 1023 - y */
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
    mov   (E140_APPLY_COUNT),d0
    inc   d0
    mov   d0,(E140_APPLY_COUNT)

fs_ret:
    ret   [d2,d3,a2,a3],128

    .balign 4
data_start:
perm_tbl:
    .byte 0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11
    .balign 4
