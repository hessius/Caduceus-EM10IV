/* ============================================================================
 * Caduceus E140 — per-look Highlights / Midtones / Shadows (--look-hms), Sec 1 extension.
 *
 * hms_tone: called by core.s stage_tone (tone_fresh) instead of its Blacks/Whites clamp.
 *   in : a1 = look record (tone_flag = 1), a3 = output (output+2608 = tone LUT pointer, non-zero)
 *   out: d0 = Blacks, d1 = Whites, both clamped to -5..5; d2/d3/a2/a3 kept
 *   H/M/S = rec +35/+36/+37 (s8, clamped to -7..7). All 0 -> the LUT is not touched.
 *   Otherwise the LUT is copied to output+2612 (as the stock tone control does) and bent by the
 *   camera's own Highlight/Shadow/Midtone code, so a value means the same as on the stock tone screen:
 *     E140_TONE_KNOTS(a0 = block, a1 = 8 x s16 knots)   block: s16 0, 0, H, M, S
 *     E140_TONE_BEND (a0 = LUT, a1 = knots, d0 = 0)     in place, monotone, 0..1023
 * Frame 64: (0) return address slot, (4) block, (16) knots (16 B used of 32), (48) saved registers.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global hms_tone

    .equ F_BLOCK, 4
    .equ F_KNOTS, 16

    .macro CLAMP r, lim
    cmp   \lim,\r
    ble   91f
    mov   \lim,\r
91:
    cmp   -\lim,\r
    bge   92f
    mov   -\lim,\r
92:
    .endm

_start:
hms_tone:
    mov   a1,a2                  /* a2 = record */
    movbu (35,a2),d0             /* Highlights */
    extb  d0
    CLAMP d0, 7
    movhu d0,(F_BLOCK+4,sp)
    mov   d0,d3
    movbu (36,a2),d0             /* Midtones */
    extb  d0
    CLAMP d0, 7
    movhu d0,(F_BLOCK+6,sp)
    or    d0,d3
    movbu (37,a2),d0             /* Shadows */
    extb  d0
    CLAMP d0, 7
    movhu d0,(F_BLOCK+8,sp)
    or    d0,d3
    cmp   0,d3
    beq   hms_ends
    clr   d0
    mov   d0,(F_BLOCK,sp)        /* block +0, +2 */

    mov   a3,a0
    add   2612,a0
    mov   (2608,a3),a1
    cmp   a0,a1
    beq   2f
    clr   d1
1:
    movhu (d1,a1),d0
    movhu d0,(d1,a0)
    add   2,d1
    cmp   512,d1
    bne   1b
    mov   a0,(2608,a3)
2:
    mov   (4,a3),d0
    and   -257,d0
    mov   d0,(4,a3)

    mov   sp,a0
    add   F_BLOCK,a0
    mov   sp,a1
    add   F_KNOTS,a1
    call  E140_TONE_KNOTS,[],16
    mov   a3,a0
    add   2612,a0
    mov   sp,a1
    add   F_KNOTS,a1
    clr   d0
    call  E140_TONE_BEND,[d2,d3,a2,a3],16

hms_ends:
    movbu (33,a2),d0
    extb  d0
    CLAMP d0, 5
    movbu (34,a2),d1
    extb  d1
    CLAMP d1, 5
    ret   [d2,d3,a2,a3],64
