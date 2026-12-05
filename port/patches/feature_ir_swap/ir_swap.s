/* ============================================================================
 * Caduceus E140 — IR R<->B swap (Tier 1, opt-in)
 *
 * Hook: 0x603be3fb `call dev_stage1_ccm,[d2,d3,a2,a3],84` -> 5-B jmp to ir_e.
 * ir_e calls the stock CCM stage, then swaps columns 0/2 of the 9 x s16
 * output matrix at a0 (output+80). Rows stay normalized (row sums unchanged).
 *
 * Placement: proven Section 2 tail 0x6055b750..<0x6055b7f0.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global ir_e
    .global ir_swap_matrix

_start:
ir_e:
    mov   a0,(ir_save)
    mov   a3,(ir_save+4)
    mov   d2,(ir_save+8)
    mov   a2,(ir_save+12)
    call  E140_CCM_STAGE,[d2,d3,a2,a3],84
    mov   (ir_save),a0
    call  ir_swap_matrix,[],0
    mov   (ir_save+8),d2
    mov   (ir_save+12),a2
    mov   (ir_save+4),a3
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

    .balign 4
ir_save:
    .long 0
    .long 0
    .long 0
    .long 0
