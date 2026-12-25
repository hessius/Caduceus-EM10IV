/* Code that runs from the Section 1 extension (0x60210810). State (uncached, Sec 1 tail):
 *   +0 calls   +4 first-call COPIED | 0x80000000   +8 sentinel misses   +12 wrong return
 * Clobbers d0/d1/a1 (saved by sx_key / sx_mono). */
    .am33_2
    .text
    .global _start
_start:
xs_early:
    mov   STATE_U,a1
    mov   (4,a1),d1
    cmp   0,d1
    bne   1f
    mov   (COPIED),d0
    or    0x80000000,d0
    mov   d0,(4,a1)
1:  mov   (a1),d0
    inc   d0
    mov   d0,(a1)
    mov   XS_RET,d0
    rets
