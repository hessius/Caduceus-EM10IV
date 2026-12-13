/* ============================================================================
 * Caduceus E140 — Sharpness Off for Caduceus looks (#38 Tier 0, build flag --sharp-off)
 *
 * Hook: stills capture snapshot 0x602b6f86 `call prop_getter,[d2,d3],12`
 * (d0 = 0x8119 Sharpness, d1 = 0, a0 = 0; result -> movhu d0,(24002,a0) at 0x602b6f8f).
 * The 7-B call becomes `jmp sh_get; nop; nop` (through a section gate: site is Sec 2).
 *
 * sh_get replays the stock getter, then, only when a Caduceus look is active
 * (resolve_look returns P != 0: LOOKS.BIN loaded and the current ART slot assigned),
 * replaces the value with -5. Chain (analysis/guess, same as E-P7 SHARPENING_OFF.md):
 * capture+24002 -> params+5522 (0x603f0e96..) -> packer 0x60362bf8 -> request+1795 ->
 * gain helper 0x603b968f: index = base[class] + sharpness, clamped 0..10, gain = table[index].
 * ART job keys are not in the class hash -> class 1, base 5 -> index 0 -> gain 0.
 *
 * Registers: the stock site needs d0 (value) and d3 (capture ptr, callee-saved by both
 * calls); resolve_look saves d2,d3,a2,a3. Locals sit above the 32-B outgoing area.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global sh_get

    .equ SHARP_OFF, -5

_start:
sh_get:
    call  E140_PROP_GETTER,[d2,d3],12   /* stock: d0 = Sharpness (0x8119, idx 0) */
    add   -40,sp
    mov   d0,(36,sp)
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   sh_stock
    mov   SHARP_OFF,d0
    bra   sh_out
sh_stock:
    mov   (36,sp),d0
sh_out:
    add   40,sp
    jmp   E140_SHARP_RESUME
