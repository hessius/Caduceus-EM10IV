/* ============================================================================
 * Caduceus E140 — IR R<->B swap (Tier 1 #39, opt-in build flag --ir-swap)
 *
 * Hook: 0x603be3fb `call dev_stage1_ccm,[d2,d3,a2,a3],84` -> 5-B jmp, routed
 * through a section gate (site is Sec 2, this code is in the Sec 6 extension).
 * ir_e makes the identical stock call (same sp, so the stack arguments at
 * (4..20,sp) are unchanged), then swaps columns 0/2 of the 9 x s16 output
 * matrix. Rows keep their sums (white balance neutral stays neutral).
 *
 * Output pointer: the caller computes a0 = (12,d3) + 80 (0x603be3ce..f7) and
 * d3 is callee-saved, so it is recomputed after the call: no static save
 * area, re-entrant. d0/d1/a0/a1 are dead at the resume 0x603be400
 * (`mov d3,a0; call ...`).
 *
 * Toggle build (ENABLE_IR_TOGGLE, chosen by patch.py when feature_btn_fn and feature_art_ux are in the build):
 * the swap only runs while sid 880 (re-pointed to {0xF5F1, 13}) is exactly 1; read with the lock-free prop_getter,
 * which keeps d2/d3. No stores. Legacy builds (no btn_fn) swap always, byte for byte as before.
 *
 * Placement: Sec 6 extension 0x6122ad80..<0x6122ae00.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global ir_e
    .global ir_swap_matrix
    .equ IR_KEY, 0xF5F1
    .equ IR_IDX, 13

_start:
ir_e:
    call  E140_CCM_STAGE,[d2,d3,a2,a3],84
.if ENABLE_IR_TOGGLE
    mov   IR_KEY,d0                    /* sid 880 storage: 0 = Off */
    mov   IR_IDX,d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12  /* d3 = stage list survives */
    extbu d0
    cmp   1,d0                         /* exactly 1: a stale stock value (2..7) means Off */
    bne   ir_out
.endif
    mov   d3,a0
    mov   (12,a0),a0
    add   80,a0
    call  ir_swap_matrix,[],0
ir_out:
    jmp   E140_CCM_RETURN

/* a0 = 3x3 s16 matrix; swap column 0 with column 2 in each row. */
ir_swap_matrix:
    mov   a0,a1
    mov   3,a0
isw_loop:
    movhu (a1),d0
    movhu (4,a1),d1
    movhu d1,(a1)
    movhu d0,(4,a1)
    add   6,a1
    add   -1,a0
    bne   isw_loop
    ret   [],0
