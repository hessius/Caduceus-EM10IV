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
 * Placement: Sec 6 extension 0x6122ad80..<0x6122ae00.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global ir_e
    .global ir_swap_matrix

_start:
ir_e:
    call  E140_CCM_STAGE,[d2,d3,a2,a3],84
    mov   d3,a0
    mov   (12,a0),a0
    add   80,a0
    call  ir_swap_matrix,[],0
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
