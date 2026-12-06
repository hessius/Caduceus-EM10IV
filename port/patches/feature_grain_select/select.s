/* E140 experimental per-look grain combiner selector.
 * Hook 0x603c2290: the Grainy Film I effect-ID 2561 path (stock: mov 34,d0; ret [a2],8).
 * effect_id 2 -> combiner 35 (Film), else 34 (Fine).
 * Placement: sec-3 free tail 0x605b1e90.
 */
    .am33_2
    .text
    .global _start
    .global gs_e
    .global gs_a2

_start:
gs_e:
    mov   a2,(gs_a2)
    mov   d2,(gs_d2)
    mov   d3,(gs_d3)
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   gs_fine
    mov   a0,a2
    mov   (8,a2),a3
    mov   d1,d2
    exthu d2
    asl   6,d2
    add   64,d2
    mov   d0,d3
    asl   4,d3
    add   d3,d2
    add   a3,d2
    movbu (28,d2),d0
    cmp   2,d0
    beq   gs_film
gs_fine:
    mov   34,d0
    bra   gs_ret
gs_film:
    mov   35,d0
gs_ret:
    mov   (gs_a2),a2
    mov   (gs_d2),d2
    mov   (gs_d3),d3
    ret   [a2],8

    .balign 4
gs_a2:
    .long 0
gs_d2:
    .long 0
gs_d3:
    .long 0
