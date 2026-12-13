/* ============================================================================
 * Caduceus E140 — vertical video: rotation matrix in the MOV video tkhd (#125, opt-in --video-rot)
 *
 * Port of refs/caduceus-ep7 patches/v026_rot (E-P7, emulator-checked, not camera-tested); every
 * address re-derived on E140 v1.1 (port/docs/video_rotation.md). Three stubs, all exact replays of
 * the stock bytes they replace, reached through section gates (sites in Sec 2 / Sec 7, code in the
 * Sec 6 extension 0x6122b400..0x6122b500):
 *   rot_start  REC_START dispatch 0x603e0f69: real orientation getter -> latch byte (3, 6, 8 kept;
 *              anything else 0), then the stock call; resume 0x603e0f6e.
 *   rot_free   REC_FREE dispatch 0x603e0f95: stock call, then latch = 0; resume 0x603e0f9a.
 *   rot_mat    video tkhd serialiser 0x61308ad0: replays `add 144,a0; mov a0,(4,sp)`, then writes
 *              all 9 matrix words of the struct from the latch (anything but 3/6/8 = identity, the
 *              stock constant 0x613714d8), so a reused struct never keeps an old rotation.
 * d0 at the two dispatch sites and every other register are preserved; rot_mat leaves d0 = (a2),
 * which the stock path at 0x61308adb reloads anyway.
 * Stores: stack, the latch byte (absolute, sensor-module .bss padding), and (48..80,a0) =
 * this+144+48.. only. No mul/div, no setlb/Lcc, no `clr aN`.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global rot_start
    .global rot_free
    .global rot_mat
    .global rot_end

_start:
rot_start:
    add   -12,sp
    mov   d0,(8,sp)
    call  E140_ORIENT,[],0          /* clobbers d0, a0 only (retf) */
    cmp   3,d0
    beq   1f
    cmp   6,d0
    beq   1f
    cmp   8,d0
    beq   1f
    clr   d0
1:
    movbu d0,(E140_ROT_LATCH)
    mov   (8,sp),d0
    add   12,sp
    mov   a2,a0                     /* stock `mov a2,a0` before the site; the getter clobbered a0 */
    call  E140_REC_START_FN,[d2,d3,a2,a3],32
    jmp   E140_REC_START_RET

rot_free:
    call  E140_REC_FREE_FN,[d2,d3,a2,a3],32
    add   -4,sp
    mov   d1,(0,sp)
    clr   d1
    movbu d1,(E140_ROT_LATCH)
    mov   (0,sp),d1
    add   4,sp
    jmp   E140_REC_FREE_RET

/* Word offsets from a0 (this+144): a 48, b 52, u 56, c 60, d 64, v 68, tx 72, ty 76, w 80;
 * W 84, H 88 (16.16).  x' = a x + c y + tx, y' = b x + d y + ty.
 * EXIF 6: rotate 90 cw. EXIF 8: rotate 90 ccw. EXIF 3: rotate 180. */
rot_mat:
    add   144,a0
    mov   a0,(4,sp)
    movbu (E140_ROT_LATCH),d0
    cmp   6,d0
    beq   m6
    cmp   8,d0
    beq   m8
    cmp   3,d0
    beq   m3
    mov   0x10000,d0
    mov   d0,(48,a0)
    mov   d0,(64,a0)
    clr   d0
    mov   d0,(52,a0)
    mov   d0,(60,a0)
    mov   d0,(72,a0)
    mov   d0,(76,a0)
    bra   mtail
m3:
    mov   -0x10000,d0
    mov   d0,(48,a0)
    mov   d0,(64,a0)
    clr   d0
    mov   d0,(52,a0)
    mov   d0,(60,a0)
    mov   (84,a0),d0
    mov   d0,(72,a0)
    mov   (88,a0),d0
    mov   d0,(76,a0)
    bra   mtail
m6:
    clr   d0
    mov   d0,(48,a0)
    mov   d0,(64,a0)
    mov   d0,(76,a0)
    mov   0x10000,d0
    mov   d0,(52,a0)
    mov   -0x10000,d0
    mov   d0,(60,a0)
    mov   (88,a0),d0
    mov   d0,(72,a0)
    bra   mtail
m8:
    clr   d0
    mov   d0,(48,a0)
    mov   d0,(64,a0)
    mov   d0,(72,a0)
    mov   -0x10000,d0
    mov   d0,(52,a0)
    mov   0x10000,d0
    mov   d0,(60,a0)
    mov   (84,a0),d0
    mov   d0,(76,a0)
mtail:
    clr   d0
    mov   d0,(56,a0)
    mov   d0,(68,a0)
    mov   0x40000000,d0
    mov   d0,(80,a0)
    mov   (a2),d0
    jmp   E140_MAT_RET
rot_end:
