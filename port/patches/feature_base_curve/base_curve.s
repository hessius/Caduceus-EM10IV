/* ============================================================================
 * Caduceus E140 — per-look base curve (v4 ext[0])
 *
 * Hook: 0x603bbdd0 `call gamma_select,[d2,d3,a2,a3],28` -> 5-B jmp to gm_e.
 * gm_e makes the same call, then (only when a Caduceus look is active and its
 * v4 curve byte is 1..7) rewrites the caller's R/G/B gamma pointers.
 *
 * Placement: proven Section 2 tail (0x6055b6b0 .. <0x6055b7f0).
 * ABI: call-site frame is unchanged; local saves live below the 32-B
 * resolve_look outgoing frame.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global gm_e
    .global curve_tbl

    .equ P_LOOKS_PTR, 8

_start:
gm_e:
    call  E140_GAMMA_SELECT,[d2,d3,a2,a3],28
    add   -72,sp
    mov   d0,(32,sp)             /* stock selector result */
    mov   d1,(36,sp)
    mov   a0,(40,sp)
    mov   a1,(44,sp)
    mov   d2,(48,sp)
    mov   d3,(52,sp)
    mov   a2,(56,sp)
    mov   a3,(60,sp)

    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   gm_none

    /* ext = looks_buf + 64 + 64*n + 16*idx; curve byte at ext[0].
     * Compute this before the R/G/B check, which overwrites d1/d2. */
    mov   a0,a2
    mov   (P_LOOKS_PTR,a2),a3
    mov   d1,d2
    exthu d2
    asl   6,d2
    add   64,d2
    mov   d0,d3
    asl   4,d3
    add   d3,d2
    add   a3,d2
    mov   d2,a0
    movbu (a0),d0
    cmp   1,d0
    blt   gm_none
    cmp   7,d0
    bgt   gm_none

    /* Only rewrite when the stock selector returned one curve for R, G and B. */
    mov   (140,sp),d2
    mov   (144,sp),d1
    cmp   d1,d2
    bne   gm_none
    mov   (148,sp),d1
    cmp   d1,d2
    bne   gm_none

    mov   curve_tbl,a3
    asl   2,d0
    add   d0,a3
    mov   (a3),a0
    mov   a0,(140,sp)
    mov   a0,(144,sp)
    mov   a0,(148,sp)
    mov   1,d0
    mov   d0,(32,sp)             /* tell gamma_stage the curve changed */

gm_none:
    mov   (32,sp),d0
    mov   (36,sp),d1
    mov   (40,sp),a0
    mov   (44,sp),a1
    mov   (48,sp),d2
    mov   (52,sp),d3
    mov   (56,sp),a2
    mov   (60,sp),a3
    add   72,sp
    jmp   E140_GAMMA_RETURN

    .balign 4
curve_tbl:
    .long 0
    .long 0x604ef3a8             /* 1 standard */
    .long 0x604ef5a8             /* 2 auto */
    .long 0x604f53a8             /* 3 pale */
    .long 0x604ef7a8             /* 4 light */
    .long 0x604ef9a8             /* 5 pop */
    .long 0x604f57a8             /* 6 flat */
    .long 0x604f59a8             /* 7 log */
