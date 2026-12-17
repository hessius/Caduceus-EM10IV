/* ============================================================================
 * Caduceus E140 - movie Log profile, in-place form (--movie-log, #124; rc4 design)
 *
 * Replaces the first 19 B of the stock +929 writer 0x6031c64e (Sec 2) in place. No hook, no gate, no code in
 * another section: it is loaded together with its own section, so the load order cannot matter
 * (port/docs/movie_log_bootloop.md section 6). The stock function (a0 = settings message A, a1 = rec68+13)
 * only served hidden MovPicModeType properties that no E140 menu sets; its remaining bytes
 * 0x6031c661..0x6031c676 become unreachable (sole caller 0x6033471f, no branch into the span).
 *
 * Predicate: A+332 == 1 (movie, stock's own test) AND picture mode rec68+32 (prop 0x9481) == ML_TRIG_PM
 * (3 = Muted) -> d0 = ML_MODE (2 -> effect id 2001, OM-Log) else d0 = 0. Joins the stock exits:
 *   0x6031c677 `clr d0`   / 0x6031c678 `movbu d0,(a1); retf [a2],4`.
 * Clobbers d0 and flags (stock also a2, restored by retf). No MDR, no stack, no RAM.
 * Branch targets are _start-relative (.equ from patch.py, absolute minus site) so they assemble to the short
 * 8-bit forms.
 * Exactly 19 B, asserted against the bytes given in the analysis doc by patch.py.
 * ============================================================================ */
    .am33_2
    .text
    .global _start

_start:
    mov   (332,a0),d0          /* 1 = movie mode */
    cmp   1,d0
    bne   _start+ML_CLR_OFF
    movbu (19,a1),d0           /* rec68+32 = picture mode (0x9481) */
    cmp   ML_TRIG_PM,d0
    bne   _start+ML_CLR_OFF
    mov   ML_MODE,d0           /* 2 -> id 2001 (OM-Log) */
    bra   _start+ML_STORE_OFF
