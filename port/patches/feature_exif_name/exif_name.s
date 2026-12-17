/* ============================================================================
 * Caduceus E140 — Still-capture EXIF Look Name (feature_exif_name)
 *
 * Hook at 0x60310cb4 inside cap_exif_setup (0x6030fc2f..0x6031163f):
 *   Replaces 7 B `call 0x6005e96f,[d2,d3],12` (copyright-enable prop 0x5ef1)
 *   with `jmp ex_get; nop; nop` (routed through a Sec 1/2 section gate).
 *
 * On entry to ex_get:
 *   sp is 0x6030fc2f's frame, so (8,sp) == cap; d0 = 0x5ef1, d1 = 0, a0 = 0.
 *   Preserves d2, d3, a2, a3, sp.
 *
 * Writes for an active ART or Color Creator look (with cap+24045 == prop 0x9481):
 *   - ImageDescription (0x010E, cap+1448..1479, 32 B): <name>, NUL-filled
 *   - UserComment      (0x9286, cap+1660..1784, 125 B): keep 8 NULs at +1660..1667,
 *     write "Caduceus <name>" at +1668, space-filled (0x20) through +1784
 * When inactive / no LOOKS.BIN / empty name / cap+24045 mismatch: writes nothing.
 * Finally replays prop_getter(0x5ef1, 0, 0) -> d0 and jumps to 0x60310cbb.
 *
 * Rules: zero clr aN, zero 0xf9/0xfb forms, zero mul/div/setlb, zero abs stores.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global ex_get
    .global ex_fill
    .global ex_code_end

_start:
ex_get:
    mov   (8,sp),a0                       /* a0 = cap */
    call  ex_fill,[d2,d3,a2,a3],24        /* (0,sp) ret + saved regs */
    mov   E140_PROP_COPYRIGHT_KEY,d0      /* 0x5ef1 */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12     /* stock copyright-enable getter -> d0 */
    jmp   E140_EXIF_RESUME                /* 0x60310cbb */

/* ex_fill(a0 = cap): writes ImageDescription (cap+1448, 32 B) and UserComment (cap+1668, 117 B) */
ex_fill:
    cmp   0,a0
    beq   ex_ret
    mov   a0,d2                           /* d2 = cap */
    /* Cross-check cap+24045 == live prop 0x9481 (protects playback JPEG edit / ART BKT) */
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d2,a0
    movbu (24045,a0),d1
    cmp   d1,d0
    bne   ex_ret
    /* Resolve active ART or Color Creator look */
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   ex_ret
    /* name_ptr = (P_LOOKS_PTR, P) + 112 + (idx << 6) */
    mov   (8,a0),a2                       /* a2 = looks_ptr */
    asl   6,d0
    add   112,d0
    add   d0,a2                           /* a2 = look name (16 B NUL-term ASCII) */
    movbu (a2),d0
    cmp   0x20,d0
    bcs   ex_ret                          /* empty or non-printable -> stock */
    cmp   0x7f,d0
    bcc   ex_ret
    /* 1. ImageDescription: cap+1448..1479 (32 B, NUL-filled) */
    mov   d2,a0
    add   1448,a0
    mov   a2,a1
    mov   15,d3                           /* max 15 chars from LOOKS.BIN name */
    call  ex_cp,[],4
    mov   d2,d1
    add   1480,d1
    clr   d0
    call  ex_fl,[],4
    /* 2. UserComment: keep cap+1660..1667 (8 zeros); cap+1668..1784 = "Caduceus <name>" + spaces */
    mov   d2,a0
    add   1668,a0
    mov   ex_uc,a1
    mov   9,d3
    call  ex_cp,[],4
    mov   a2,a1
    mov   15,d3
    call  ex_cp,[],4
    mov   d2,d1
    add   1785,d1
    mov   32,d0
    call  ex_fl,[],4
ex_ret:
    ret   [d2,d3,a2,a3],24

/* ex_cp(a0 = dst, a1 = src, d3 = max_len): copy up to d3 printable ASCII bytes (0x20..0x7e) */
ex_cp:
    cmp   0,d3
    beq   ex_cp_done
    movbu (a1),d0
    cmp   0x20,d0
    bcs   ex_cp_done
    cmp   0x7f,d0
    bcc   ex_cp_done
    movbu d0,(a0)
    inc   a0
    inc   a1
    add   -1,d3
    bra   ex_cp
ex_cp_done:
    ret   [],4

/* ex_fl(a0 = ptr, d1 = end_ptr, d0 = fill_byte): fill [a0, d1) with d0 */
ex_fl:
    mov   d1,a1
ex_fl_lp:
    cmp   a1,a0
    bcc   ex_fl_done
    movbu d0,(a0)
    inc   a0
    bra   ex_fl_lp
ex_fl_done:
    ret   [],4

ex_code_end:
ex_uc:
    .asciz "Caduceus "
    .balign 4
