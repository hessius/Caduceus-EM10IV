/* ============================================================================
 * Section 1 extension probe, checker (Sec 6 extension, camera-proven range).
 * Replaces the first fw_text_setter call (0x60d795e1) of Setup -> Firmware, so
 * it runs on every open, then jumps to the stock setter with the arguments and
 * frame untouched (same entry contract as feature_space_probe/space_probe.s).
 *
 * Reads the extension through the uncached alias (what is really in DRAM):
 *   header + code words (sum), then every pattern word (word = address ^ PAT_K).
 * Body label (ASCII):  "X:<s> E:<s><n>"
 *   X  Y intact and executable | N changed or cut short | C stub ran wrong
 *      | X header never there (not loaded).  Sticky per boot, worst wins.
 *   E  Y ran from the extension before all sections were loaded | L ran, first
 *      time only after that | N sentinel missing when called | C wrong return
 *      | - never called.   <n> = sections loaded at the first call (0..9), or -
 * Version box: run count 001..999, or "Bnn" = first bad 4 KiB block when X is N.
 * d2/d3/a2/a3 are saved by the site's call.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .equ FR, 28
_start:
sx_fw:
    add   -FR,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    mov   a1,(16,sp)
    mov   mdr,d0
    mov   d0,(20,sp)
    mov   SX_STATE,a2                   /* +0 runs, +4 status, +8 bad block */

    mov   (a2),d0
    inc   d0
    cmp   1000,d0
    bcs   1f
    mov   1,d0
1:  mov   d0,(a2)

    /* header */
    mov   0,d2                          /* bad block */
    mov   EXT_HDR_U,a0
    mov   (a0),d0
    cmp   HDR_MAGIC,d0
    bne   st_x
    /* header + code sum */
    clr   d1
    mov   HEAD_END_U,d3
sum_lp:
    mov   (a0),d0
    add   d0,d1
    inc4  a0
    cmp   d3,a0
    bcs   sum_lp
    cmp   HEAD_SUM,d1
    bne   st_n
    /* pattern */
    mov   EXT_END_U,d3
pat_lp:
    mov   a0,d1
    xor   PAT_KU,d1
    mov   (a0),d0
    cmp   d0,d1
    bne   pat_bad
    inc4  a0
    cmp   d3,a0
    bcs   pat_lp
    /* run code from the last checked state: harmless second stub */
    mov   XS_STUB,a0
    calls (a0)
    cmp   XS_STUB_RET,d0
    bne   st_c
    mov   1,d1
    bra   merge
st_c:
    mov   2,d1
    bra   merge
pat_bad:
    mov   a0,d2
    sub   EXT_HDR_U,d2
    lsr   12,d2
st_n:
    mov   3,d1
    bra   merge
st_x:
    mov   4,d1
merge:
    mov   (4,a2),d0
    cmp   4,d1
    bne   mg_max
    cmp   0,d0
    beq   mg_max
    cmp   4,d0
    beq   mg_max
    mov   3,d1                          /* was there earlier: overwritten */
mg_max:
    cmp   d0,d1
    bls   mg_done
    mov   d1,(4,a2)
    mov   d2,(8,a2)
mg_done:

    /* early-use status -> d2 = char, d3 = digit char */
    mov   STATE_U,a0
    mov   0x2d,d2
    mov   0x2d,d3
    mov   (4,a0),d1
    cmp   0,d1
    beq   e_miss
    mov   0x30,d3
    mov   9,a1
pop_lp:
    btst  1,d1
    beq   1f
    inc   d3
1:  lsr   1,d1
    add   -1,a1
    cmp   0,a1
    bne   pop_lp
    mov   (4,a0),d1
    mov   0x59,d2                       /* Y */
    btst  0x100,d1
    beq   e_miss
    mov   0x4c,d2                       /* L */
e_miss:
    mov   (8,a0),d0
    cmp   0,d0
    beq   1f
    mov   0x4e,d2                       /* N */
1:  mov   (12,a0),d0
    cmp   0,d0
    beq   1f
    mov   0x43,d2                       /* C */
1:
    /* label */
    mov   SX_LABEL,a0
    mov   0x58,d0
    movbu d0,(a0)
    mov   0x3a,d0
    movbu d0,(1,a0)
    movbu d0,(5,a0)
    mov   SX_CHARS,a1
    mov   (4,a2),d0
    add   d0,a1
    movbu (a1),d0
    movbu d0,(2,a0)
    mov   0x20,d0
    movbu d0,(3,a0)
    mov   0x45,d0
    movbu d0,(4,a0)
    movbu d2,(6,a0)
    movbu d3,(7,a0)
    clr   d0
    movbu d0,(8,a0)

    /* version box (UTF-16): value in d2, first char in d3 */
    mov   SX_SFX,a0
    mov   (4,a2),d0
    cmp   3,d0
    bne   v_run
    mov   (8,a2),d2
    mov   0x42,d3                       /* B */
    bra   v_tens
v_run:
    mov   (a2),d2
    mov   0x30,d3
v_h:
    cmp   100,d2
    bcs   v_tens
    add   -100,d2
    inc   d3
    bra   v_h
v_tens:
    movhu d3,(a0)
    mov   0x30,d3
v_t:
    cmp   10,d2
    bcs   v_ones
    add   -10,d2
    inc   d3
    bra   v_t
v_ones:
    movhu d3,(2,a0)
    add   0x30,d2
    movhu d2,(4,a0)
    clr   d0
    movhu d0,(6,a0)

    mov   (20,sp),d0
    mov   d0,mdr
    mov   (16,sp),a1
    mov   (12,sp),a0
    mov   (8,sp),d1
    mov   (4,sp),d0
    add   FR,sp
    jmp   E140_FW_TEXT_SETTER

    .balign 4
SX_DATA:
SX_CHARS: .ascii "-YCNX"
    .balign 4
SX_STATE: .long 0, 0, 0
