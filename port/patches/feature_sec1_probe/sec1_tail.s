/* ============================================================================
 * Section 1 extension probe, early-use half (Sec 1 tail, camera-proven range).
 * Sites: 0x6035712a (effect_key_map) and 0x6031968f (is_lv_mono), both Sec 2,
 * both already hooked by released builds.
 *
 * Fail-safe: the sentinel is read (uncached) first. Extension not in RAM ->
 * the miss counter goes up and the stock path runs; nothing jumps into it.
 * All state is accessed through the uncached alias, so it does not matter
 * which core runs the site. Flags are dead at both sites (section_gate.py).
 * d0/d1/a0/a1/MDR are preserved (is_lv_mono returns through MDR).
 * ============================================================================ */
    .am33_2
    .text
    .global _start
_start:
sx_key:                                 /* from 0x6035712a */
    add   -24,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    mov   a1,(16,sp)
    mov   mdr,d0
    mov   d0,(20,sp)
    calls sx_common
    mov   (20,sp),d0
    mov   d0,mdr
    mov   (16,sp),a1
    mov   (12,sp),a0
    mov   (8,sp),d1
    mov   (4,sp),d0
    add   24,sp
    movhu (a1),d0                       /* displaced stock */
    cmp   100,d0
    bge   1f
    jmp   KEY_NON_ART
1:  jmp   KEY_ART

sx_mono:                                /* from 0x6031968f */
    add   -24,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    mov   a1,(16,sp)
    mov   mdr,d0
    mov   d0,(20,sp)
    calls sx_common
    mov   (20,sp),d0
    mov   d0,mdr
    mov   (16,sp),a1
    mov   (12,sp),a0
    mov   (8,sp),d1
    mov   (4,sp),d0
    add   24,sp
    extbu d0                            /* displaced stock */
    cmp   104,d0
    bne   1f
    jmp   MONO_ONE
1:  jmp   MONO_RESUME

sx_common:                              /* return address at (0,sp) */
    add   -8,sp
    mov   EXT_HDR_U,a0
    mov   (a0),d0
    cmp   HDR_MAGIC,d0
    bne   miss
    mov   (8,a0),d0
    cmp   HDR_END,d0
    bne   miss
    calls XS_EARLY                      /* direct call into the extension, no gate */
    cmp   XS_RET,d0
    beq   done
    mov   STATE_U,a1
    mov   1,d0
    mov   d0,(12,a1)
    bra   done
miss:
    mov   STATE_U,a1
    mov   (8,a1),d0
    inc   d0
    mov   d0,(8,a1)
done:
    add   8,sp
    rets
