/* feature_lens_corr (E140 v1.1): switch "lens corrections off" for every lens, flipped by a button function.
 * LC_OFF (uncached RAM byte, cleared with the main .bss at every start): 0 = stock, 1 = off.
 *
 * .text (Sec 1 tail, copied before every site):
 *   lc_live   0x601f8b21 (Sec 1)  the one routine live view and its coordinate maths get the distortion from. It has already
 *             filled the answer with "no change" (coefficients 0, scale 1.0) and knows that the lens's data is valid. Off =
 *             leave the answer like that and still report "valid": reporting "not valid" blanks live view (seen on the E-M10 II).
 *   lc_dist   0x603f802a (Sec 2)  photo / raw development: distortion.  Off = same path as a lens without data.
 *   lc_ca     0x603f809b (Sec 2)  photo / raw development: colour fringes. Off = same path as a lens without data.
 *   The shot record itself is not touched, so EXIF and raw files keep the lens's own data.
 * .text_btn (Sec 6 extension):
 *   lc_btn    entry of the button action switch (action 28), frame [d2,d3,a2,a3],60. */

    .text
    .global _start
    .global lc_live
    .global lc_dist
    .global lc_ca
_start:
lc_live:                            /* beq LIVE_ON; jmp LIVE_DONE   (flags: cmp 1,d0; d0 is dead on both ways) */
    bne   1f
    movbu (LC_OFF),d0
    cmp   0,d0
    bne   1f
    jmp   LIVE_ON
1:  jmp   LIVE_DONE

lc_dist:                            /* movbu (a2),d0; and 7,d0 */
    movbu (LC_OFF),d0
    cmp   0,d0
    bne   1f
    movbu (a2),d0
    and   7,d0
    jmp   DIST_ON
1:  jmp   DIST_NONE

lc_ca:                              /* movbu (a2),d0; and 32,d0 */
    movbu (LC_OFF),d0
    cmp   0,d0
    bne   1f
    movbu (a2),d0
    and   32,d0
    jmp   CA_ON
1:  jmp   CA_NONE

    .section .text_btn,"ax",@progbits
    .global lc_btn
lc_btn:
    call  ACT_BEGIN,[],4            /* as every stock case of the switch */
    movbu (LC_OFF),d0
    add   1,d0
    and   1,d0
    movbu d0,(LC_OFF)
    ret   [d2,d3,a2,a3],60
