/* ============================================================================
 * Caduceus E140 — per-look Noise Filter (#146), ART submenu row "Noise Filter"
 *
 * Hook: stills capture snapshot 0x602b7141 `call prop_getter,[d2,d3],12`
 * (d0 = 0x9719 Noise Filter, d1 = 0, a0 = 0; result -> movbu d0,(24028,a0) at 0x602b714a,
 * a0 = d3 = capture ptr). The 7-B call becomes `jmp nf_get; nop; nop` (through a section
 * gate: site is Sec 2, code in the Sec 6 extension), exactly like feature_sharp_off.
 *
 * nf_get replays the stock getter. Only when a Caduceus ART look is active (resolve_look
 * returns P != 0; never in Color Creator, picture mode 9, and never in stock modes) it
 * replaces the value according to the ART submenu row (sid 879 -> key 0xF5F1 idx 12):
 *     0 Look   -> from look record +24: 1 Low -> -1, 2..5 Off -> -2, 6 Std -> 0, else stock
 *     1 Off    -> -2
 *     2 Low    -> -1
 *     3 Std    ->  0
 *     4 Camera -> stock value
 * The EXIF NoiseFilter tag follows: cap_exif_setup copies capture+24028 into it (0x6030fe44,
 * emulator-only). Not hooked: the RAW develop path 0x60c64f8e, which keeps the camera-wide setting.
 *
 * Registers: the stock site needs d0 (value) and d3 (capture ptr, callee-saved by all
 * calls); resolve_look saves d2,d3,a2,a3. Locals (32: look byte, 36: stock value) sit above
 * the 32-B outgoing area, same frame as sh_get.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global nf_get

    .equ NF_KEY, 0xF5F1             /* sid 879 storage after the #146 remap: idx 12 */
    .equ NF_IDX, 12

_start:
nf_get:
    call  E140_PROP_GETTER,[d2,d3],12   /* stock: d0 = Noise Filter (0x9719, idx 0) */
    add   -40,sp
    mov   d0,(36,sp)
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   nf_stock
    movbu (24,a1),d0                    /* look record +24 (a1 = rec) */
    mov   d0,(32,sp)
    /* #115: Color Creator (picture mode 9) keeps the stock value; always checked for NF */
    mov   E140_PROP_PICMODE_KEY,d0
    mov   0,d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   9,d0
    beq   nf_stock
    mov   NF_KEY,d0
    mov   NF_IDX,d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12   /* d0 = row value 0..4 */
    extbu d0
    cmp   4,d0
    bcc   nf_stock                       /* 4 Camera (or anything >= 4): stock */
    cmp   0,d0
    beq   nf_look
    add   -3,d0                          /* 1 Off -> -2, 2 Low -> -1, 3 Std -> 0 */
    bra   nf_out
nf_look:
    mov   (32,sp),d0
    cmp   1,d0
    beq   nf_low
    cmp   6,d0
    beq   nf_std
    cmp   2,d0
    bcs   nf_stock                       /* 0: Camera */
    cmp   6,d0
    bcc   nf_stock                       /* > 6: Camera */
    mov   -2,d0                          /* 2..5: Off */
    bra   nf_out
nf_low:
    mov   -1,d0
    bra   nf_out
nf_std:
    mov   0,d0
    bra   nf_out
nf_stock:
    mov   (36,sp),d0
nf_out:
    add   40,sp
    jmp   E140_NF_RESUME
