/* ============================================================================
 * Caduceus E140 — Sharpness for Caduceus looks (#38 Tier 0, #119 on-camera row)
 *
 * Hook: stills capture snapshot 0x602b6f86 `call prop_getter,[d2,d3],12`
 * (d0 = 0x8119 Sharpness, d1 = 0, a0 = 0; result -> movhu d0,(24002,a0) at 0x602b6f8f).
 * The 7-B call becomes `jmp sh_get; nop; nop` (through a section gate: site is Sec 2).
 *
 * sh_get replays the stock getter. Only when a Caduceus ART look is active (resolve_look
 * returns P != 0: LOOKS.BIN loaded and the current ART slot assigned; never in Color Creator,
 * picture mode 9, #115) it replaces the
 * value according to the ART submenu "Sharpness" row (#119, sid 877 -> key 0xF5F1 idx 10):
 *     0 Look   -> -5; with --look-sharp the look's own Sharpness: record +31 bits 4..7 = value + 6
 *                 (1..8 = -5..+2); 0 = the look has none, or 9..15 -> -5
 *     1 Off    -> -5   gain index 0 (gain 0)
 *     2 Low    -> -3   gain index 2 (64/256)
 *     3 Med    -> -1   gain index 4 (184/256)
 *     4 Camera -> stock value (the camera's own Sharpness)
 * Chain (analysis/guess, same as E-P7 SHARPENING_OFF.md): capture+24002 -> params+5522
 * (0x603f0e96..) -> packer 0x60362bf8 -> request+1795 -> gain helper 0x603b968f:
 * index = base[class] + sharpness, clamped 0..10, gain = table[index] (0,16,64,112,184,256..).
 * ART job keys are not in the class hash -> class 1, base 5.
 *
 * Builds without the row (no feature_art_ux) read the stored default 0 = Look -> -5,
 * i.e. the original build-flag behaviour.
 *
 * Registers: the stock site needs d0 (value) and d3 (capture ptr, callee-saved by all
 * calls); resolve_look saves d2,d3,a2,a3. Locals sit above the 32-B outgoing area.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global sh_get

    .equ SHARP_KEY, 0xF5F1          /* sid 877 storage after the #119 remap: idx 10 */
    .equ SHARP_IDX, 10

_start:
sh_get:
    call  E140_PROP_GETTER,[d2,d3],12   /* stock: d0 = Sharpness (0x8119, idx 0) */
    add   -40,sp
    mov   d0,(36,sp)
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   sh_stock
.if ENABLE_LOOK_SHARP
    movbu (31,a1),d0
    mov   d0,(32,sp)                     /* kept over the getter calls (outgoing area is 0..31) */
.endif
.if ENABLE_CC_CHECK
    /* #115: Sharpness Off is ART-only. A Color Creator look (picture mode 9) keeps the stock
       Sharpness: -5 is outside Color Creator's -2..+2 and goes into the RAW-recording settings
       (capture+24002 -> +24806 picture-mode record), the prime suspect for the CC + RAW hang. */
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   9,d0
    beq   sh_stock
.endif
    mov   SHARP_KEY,d0
    mov   SHARP_IDX,d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12   /* d0 = row value 0..4 */
    extbu d0
    cmp   4,d0
    bcc   sh_stock                       /* 4 Camera (or anything >= 4): stock */
    cmp   3,d0
    beq   sh_med
    cmp   2,d0
    beq   sh_low
.if ENABLE_LOOK_SHARP
    cmp   0,d0
    bne   sh_off
    mov   (32,sp),d0                     /* 0 Look */
    lsr   4,d0
    beq   sh_off
    cmp   8,d0
    bhi   sh_off
    add   -6,d0
    bra   sh_out
sh_off:
.endif
    mov   -5,d0                          /* 1 Off, or a look without a value */
    bra   sh_out
sh_low:
    mov   -3,d0
    bra   sh_out
sh_med:
    mov   -1,d0
    bra   sh_out
sh_stock:
    mov   (36,sp),d0
sh_out:
    add   40,sp
    jmp   E140_SHARP_RESUME
