/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — ART Filter Look Label Builders
 * Rewrite ART1..ART16 UI labels (kind == 4) to show LOOKS.BIN look names
 * whenever slot < n and non-empty ASCII name exists at looks_ptr+112+(slot<<6).
 *
 * Hooked sites (both copy kind + str_id into label before checking kind == 1):
 *   - hookA @ 0x60deaf1e in label_by_value (0x60deaeca, frame [d2,d3,a2,a3],24)
 *   - hookB @ 0x60deaf9b in label_from_src (0x60deaf74, frame [d2,a2,a3],20)
 *
 * Placement: Proven Section 7 FF tail (0x61378c80 .. <0x61378fe0, 864 B max).
 * STRICT ABI: Uses ONLY d0, d1, a0, a1 (Builder B does NOT save d3!).
 *             Zero stack usage, zero calls, zero setlb/Lcc, zero clr aN.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global hookA
    .global hookB
    .global art_str_ids
    .global art_str_ids_end

_start:

    .macro HOOK p, ret_x, t1_x, next_x
hook\p:
    movhu (a3),d0
    cmp   4,d0
    bne   rep\p                  /* non-kind-4: replay stock without touching d1/a0/a1 */

    mov   art_str_ids,a0
    mov   art_str_ids_end,a1
    movhu (4,a3),d1              /* d1 = label str_id */
scan\p:
    movhu (a0),d0
    cmp   d1,d0
    beq   hit\p
    add   2,a0
    cmp   a1,a0
    bne   scan\p
    bra   rpa\p                  /* not an ART1..16 str_id */

hit\p:
    mov   a0,d1
    mov   art_str_ids,d0
    sub   d0,d1
    lsr   1,d1                   /* d1 = ART slot 0..15 */

    /* Validate heap state P via handle @ E140_P_HANDLE */
    movhu (E140_P_HANDLE),d0
    cmp   0,d0
    beq   rpa\p
    asl   7,d0
    mov   d0,a0
    add   E140_P_BASE,a0         /* a0 = P */
    mov   E140_P_POOL1_LO,a1
    cmp   a1,a0
    bcs   rpa\p
    mov   E140_P_POOL1_HI,a1
    cmp   a1,a0
    bcc   rpa\p
    mov   (0,a0),d0
    cmp   E140_P_MAGIC,d0
    bne   rpa\p
    movhu (4,a0),d0
    asl   7,d0
    add   E140_P_BASE,d0
    mov   d0,a1
    cmp   a0,a1
    bne   rpa\p                  /* P_HCOPY mismatch */

    mov   (8,a0),a1              /* a1 = looks_ptr */
    cmp   0,a1
    beq   rpa\p
    movhu (12,a0),d0             /* n = looks_meta & 0xffff */
    cmp   1,d0
    blt   rpa\p
    cmp   32,d0
    bgt   rpa\p
    cmp   d0,d1
    bcc   rpa\p                  /* unsigned slot >= n -> stock label */

    /* ASCII name ptr a0 = looks_ptr + 112 + (slot << 6) */
    mov   d1,d0
    asl   6,d0
    mov   a1,a0
    add   d0,a0
    add   112,a0
    movbu (a0),d0
    cmp   0,d0
    beq   rpa\p                  /* empty name -> stock label */

    /* Rewrite inline UTF-16 label: kind = 5, clear text[0..32], copy <= 15 ASCII chars */
    mov   5,d0
    movhu d0,(a3)
    mov   a3,a1
    add   8,a1
    mov   33,d1
    clr   d0
clr\p:
    movhu d0,(a1)
    add   2,a1
    add   -1,d1
    bne   clr\p

    mov   a3,a1
    add   8,a1
    clr   d1
cp\p:
    movbu (a0),d0
    cmp   0,d0
    beq   end\p
    extb  d0
    movhu d0,(a1)
    inc   a0
    add   2,a1
    inc   d1
    cmp   15,d1
    bne   cp\p
end\p:
    mov   d1,d0                  /* return UTF-16 character count */
    jmp   \ret_x

rpa\p:
    mov   (4,sp),a0              /* restore a0 as stock */
rep\p:
    movhu (a3),d0                /* displaced 6 stock bytes */
    cmp   1,d0
    bne   nx\p
    jmp   \t1_x
nx\p:
    jmp   \next_x
    .endm

    HOOK A, E140_LBL_A_RET, E140_LBL_A_T1, E140_LBL_A_NEXT
    HOOK B, E140_LBL_B_RET, E140_LBL_B_T1, E140_LBL_B_NEXT

    .balign 2
art_str_ids:
    /* ART1..ART16 kind==4 str_id table matching 0x6114e048 / 0x6114e8c0 / 0x611a37ec */
    .hword 0x0043, 0x0044, 0x0042, 0x0041
    .hword 0x0040, 0x0045, 0x003d, 0x003c
    .hword 0x003f, 0x003e, 0x05ff, 0x0708
    .hword 0x0489, 0x048a, 0x0d24, 0x0d66
art_str_ids_end:
    .balign 4
