/* ============================================================================
 * Caduceus E140 - movie Log profile (#124, opt-in build flag --movie-log)
 *
 * Stock E140 carries the hidden movie picture modes of the OM-Log400 bodies:
 * record byte +929 (rec68+13) = 1/2 -> effect_key_map 0x603570f3 b6 -> effect
 * id 2000 (Flat) / 2001 (OM-Log); gamma_select 0x603bb8fd then picks curve
 * 0x604f57a8 / 0x604f59a8 and job setup 0x60361cfa zeroes the picture
 * parameters (contrast, sharpness, saturation, gradation). No E140 menu sets
 * the hidden properties 0x4501/0x91b1, so +929 is always 0 in stock.
 *
 * Hook: the single +929 writer 0x6031c64e (called once, 0x6033471f, as
 * `call 0x6031c64e,[a2],4`; a0 = settings message A, a1 = rec68+13).
 * 5 displaced bytes `mov 352,a2; add a0,a2`, routed through a section gate
 * (site Sec 2, code in the Sec 6 extension).
 *
 * ml_e: stock type off (A+352 == 0) AND movie (A+332 == 1, u32, the same test
 * stock uses for E_MovPicMode_MovieMode) AND picture mode rec68+32 (prop
 * 0x9481, written at 0x603346c2 before this call) == ML_TRIG_PM -> d0 =
 * ML_MODE and join stock `movbu d0,(a1); retf [a2],4` (0x6031c678).
 * Anything else replays the displaced pair and resumes at 0x6031c653.
 * Clobbers only d0, a2 (restored by retf) and flags, like the stock body.
 * No RAM.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global ml_e

_start:
ml_e:
    movbu (352,a0),d0          /* MovPicModeType: stock log/flat request wins */
    cmp   0,d0
    bne   ml_stock
    mov   (332,a0),d0          /* 1 = movie mode */
    cmp   1,d0
    bne   ml_stock
    movbu (19,a1),d0           /* rec68+32 = picture mode (0x9481) */
    cmp   ML_TRIG_PM,d0
    bne   ml_stock
    mov   ML_MODE,d0           /* 2 -> id 2001 (OM-Log), 1 -> id 2000 (Flat) */
    jmp   E140_ML_STORE
ml_stock:
    mov   352,a2
    add   a0,a2
    jmp   E140_ML_RESUME
