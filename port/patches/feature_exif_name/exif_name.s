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
 *   - UserComment      (0x9286, cap+1660..1784, 125 B): keep 8 NULs at +1660..1667, then at +1668
 *     "Caduceus <version>|<name>|<recipe>", space-filled (0x20) through +1784 (117 characters)
 *     Recipe format and legend: port/docs/v0.5.2_exif_recipe.md section 7. Every character goes through
 *     ex_pc, which refuses to write at or past cap+1785.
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

    /* ex_fill frame (40 B): (0) return address of nested calls, locals below, saved registers at 24..39 */
    .equ L_STAR, 4                        /* != 0: the user's row overrides the look */
    .equ L_V,    8
    .equ L_S,    12
    .equ L_T,    16
    .equ L_EXT,  20                       /* v4 extension record of the look, or 0 */

    /* ITEM c1 c2: separator + two characters */
    .macro ITEM c1 c2
    mov   \c1,d0
    mov   \c2,d1
    call  ex_it,[],8
    .endm
    /* ROW key idx: d0 = live row value */
    .macro ROW key idx
    mov   \key,d0
    mov   \idx,d1
    call  ex_row,[],4
    .endm

_start:
ex_get:
    mov   (8,sp),a0                       /* a0 = cap */
    call  ex_fill,[d2,d3,a2,a3],40        /* (0,sp) ret + saved regs */
    mov   E140_PROP_COPYRIGHT_KEY,d0      /* 0x5ef1 */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12     /* stock copyright-enable getter -> d0 */
    jmp   E140_EXIF_RESUME                /* 0x60310cbb */

/* ex_fill(a0 = cap): writes ImageDescription (cap+1448, 32 B) and UserComment (cap+1668, 117 B).
 * While the comment is built: d2 = cap, d3 = end of the field (cap+1785), a3 = write pointer, a2 = look record. */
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
    /* Resolve active ART or Color Creator look: a0 = P, a1 = record, d0 = slot, d1 = n | version << 16 */
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   ex_ret
    mov   a1,(L_T,sp)
    mov   (8,a0),a2                       /* a2 = looks_ptr */
    clr   d3
    mov   d3,(L_EXT,sp)
    mov   d1,d3
    lsr   16,d3
    cmp   4,d3
    bne   1f                              /* v3 has no extension (no split tone) */
    exthu d1
    asl   6,d1
    add   64,d1
    mov   d0,d3
    asl   4,d3
    add   d3,d1
    add   a2,d1
    mov   d1,(L_EXT,sp)                   /* buf + 64 + 64 n + 16 slot */
1:
    /* name = looks_ptr + 112 + (slot << 6) */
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
    /* 2. UserComment: keep cap+1660..1667 (8 zeros) */
    mov   d2,a3
    add   1668,a3
    mov   d2,d3
    add   1785,d3
    mov   ex_uc,a1                        /* "Caduceus <version>|" (length checked by patch.py) */
2:
    movbu (a1),d0
    cmp   0,d0
    beq   3f
    call  ex_pc,[],4
    inc   a1
    bra   2b
3:
    mov   a2,a1                           /* name: at most 15 printable characters, '|' -> '/' */
    add   15,a2
4:
    cmp   a2,a1
    bcc   6f
    movbu (a1),d0
    cmp   0x20,d0
    bcs   6f
    cmp   0x7f,d0
    bcc   6f
    cmp   '|',d0
    bne   5f
    mov   '/',d0
5:
    call  ex_pc,[],4
    inc   a1
    bra   4b
6:
    mov   '|',d0
    call  ex_pc,[],4
    mov   (L_T,sp),a2                     /* a2 = look record */

    mov   d2,a0
    movbu (24045,a0),d0                   /* latched picture mode */
    cmp   9,d0
    bne   ex_art
    /* Color Creator: only its own three dials apply */
    ITEM  'C','C'
    ITEM  'V',0
    ROW   E140_PROP_VIVID_KEY,0
    call  ex_num,[],8
    ITEM  'H',0
    ROW   E140_PROP_HIGHLIGHT_KEY,0
    call  ex_num,[],8
    ITEM  'S',0
    ROW   E140_PROP_SHADOW_KEY,0
    call  ex_num,[],8
    jmp   ex_pad

ex_art:
.if ENABLE_GRAIN
    /* Gr<0..3> */
    ROW   0xDD61,0
    mov   d0,(L_STAR,sp)
    mov   a2,a1
    call  E140_UX_GRAIN,[d2,d3,a2,a3],24
    mov   d0,(L_V,sp)
    cmp   0,d0
    bne   1f
    mov   (L_STAR,sp),d0
    cmp   0,d0
    beq   2f
    movbu (24,a2),d0                      /* off: only worth a note when the look has grain (1..3) */
    add   -1,d0
    cmp   3,d0
    bcc   2f
1:
    ITEM  'G','r'
    mov   (L_V,sp),d0
    call  ex_num,[],8
    mov   (L_STAR,sp),d0
    call  ex_st,[],4
2:
.endif
.if ENABLE_HALATION
    /* Gl<1 bloom / 3 clarity>.<strength> */
    ROW   0xDD71,3
    mov   d0,(L_STAR,sp)
    mov   a2,a1
    call  E140_UX_GLOW,[d2,d3,a2,a3],24
    mov   d0,(L_V,sp)
    mov   d1,(L_S,sp)
    cmp   0,d0
    bne   1f
    mov   (L_STAR,sp),d0
    cmp   0,d0
    beq   3f
    movbu (28,a2),d0
    btst  1,d0                            /* look effect 1 or 3 = bloom / clarity */
    beq   3f
    call  ex_ls,[],4
    bcc   3f
1:
    ITEM  'G','l'
    mov   (L_V,sp),d0
    call  ex_num,[],8
    mov   (L_V,sp),d0
    cmp   0,d0
    beq   2f
    mov   '.',d0
    call  ex_pc,[],4
    mov   (L_S,sp),d0
    call  ex_num,[],8
2:
    mov   (L_STAR,sp),d0
    call  ex_st,[],4
3:
    /* Ha<strength><r a w b> */
    ROW   0xDD71,0
    mov   d0,(L_STAR,sp)
    ROW   0xDD71,2
    mov   (L_STAR,sp),d1
    or    d1,d0
    mov   d0,(L_STAR,sp)
    mov   a2,a1
    call  E140_UX_HALO,[d2,d3,a2,a3],24
    mov   d0,(L_V,sp)
    mov   d1,(L_S,sp)
    mov   a0,(L_T,sp)
    cmp   0,d0
    bne   1f
    mov   (L_STAR,sp),d0
    cmp   0,d0
    beq   3f
    movbu (28,a2),d0                      /* look halo: effect 2, or a bloom (1) with tint 1..4 */
    cmp   2,d0
    beq   4f
    cmp   1,d0
    bne   3f
    movbu (47,a2),d0
    add   -1,d0
    cmp   4,d0
    bcc   3f
4:
    call  ex_ls,[],4
    bcc   3f
1:
    ITEM  'H','a'
    mov   (L_S,sp),d0                     /* 0 when off */
    call  ex_num,[],8
    mov   (L_V,sp),d0
    cmp   0,d0
    beq   2f
    mov   (L_T,sp),d0
    and   3,d0                            /* 1 r, 2 a, 3 w, 4 b (index 0) */
    mov   ex_tint,a0
    add   d0,a0
    movbu (a0),d0
    call  ex_pc,[],4
2:
    mov   (L_STAR,sp),d0
    call  ex_st,[],4
3:
.endif
.if ENABLE_BORDER
    /* Bd-5..Bd+5 (never part of a look, so no '*') */
    mov   a2,a1
    call  E140_UX_BORDER,[d2,d3,a2,a3],24
    cmp   0,d0
    beq   1f
    mov   d0,(L_V,sp)
    ITEM  'B','d'
    mov   (L_V,sp),d0
    call  ex_sgn,[],8
1:
.endif
.if ENABLE_SPLIT
    /* St / Ht <colour 0..11><+-strength> */
    mov   (L_EXT,sp),d0
    cmp   0,d0
    beq   1f
    ROW   0xDD61,2
    mov   d0,(L_V,sp)
    ROW   0xDD61,1
    mov   d0,(L_S,sp)
    mov   (L_EXT,sp),a0
    movbu (7,a0),d0
    mov   d0,(L_T,sp)
    mov   'S',d0
    mov   d0,(L_STAR,sp)
    mov   sp,a0
    call  ex_sp,[d2],24
    ROW   0xDD61,3
    mov   d0,(L_V,sp)
    ROW   0xDD71,1
    mov   d0,(L_S,sp)
    mov   (L_EXT,sp),a0
    movbu (8,a0),d0
    mov   d0,(L_T,sp)
    mov   'H',d0
    mov   d0,(L_STAR,sp)
    mov   sp,a0
    call  ex_sp,[d2],24
1:
.endif
    /* Sh<n>, Nf<n>: values latched in the capture snapshot (cap+24002 s16, cap+24028 s8) */
    ITEM  'S','h'
    mov   d2,a0
    movhu (24002,a0),d0
    exth  d0
    call  ex_num,[],8
.if ENABLE_SHARP
    ROW   0xF5F1,10
    call  ex_st,[],4
.endif
    ITEM  'N','f'
    mov   d2,a0
    movbu (24028,a0),d0
    extb  d0
    call  ex_num,[],8
.if ENABLE_NF
    ROW   0xF5F1,12
    call  ex_st,[],4
.endif

ex_pad:
    mov   a3,a0                           /* spaces up to cap+1784 */
    mov   d3,d1
    mov   32,d0
    call  ex_fl,[],4
ex_ret:
    ret   [d2,d3,a2,a3],40

/* ---- Comment helpers. All leave d2, d3, a1, a2 alone; a3 (write pointer) only moves forward. ---- */

/* ex_pc(d0 = character): append it, unless the field is full. */
ex_pc:
    cmp   d3,a3
    bcc   1f
    movbu d0,(a3)
    inc   a3
1:
    ret   [],4

/* ex_it(d0, d1 = characters, d1 = 0: none): append " " (not after '|') and the item name */
ex_it:
    mov   d0,(4,sp)
    movbu (-1,a3),d0
    cmp   '|',d0
    beq   1f
    mov   32,d0
    call  ex_pc,[],4
1:
    mov   (4,sp),d0
    call  ex_pc,[],4
    mov   d1,d0
    cmp   0,d0
    beq   2f
    call  ex_pc,[],4
2:
    ret   [],8

/* ex_sgn(d0): like ex_num with '+' for positive values */
ex_sgn:
    cmp   0,d0
    ble   ex_num
    mov   d0,(4,sp)
    mov   '+',d0
    call  ex_pc,[],4
    mov   (4,sp),d0
/* ex_num(d0): signed number, one digit (|d0| > 9 prints 9) */
ex_num:
    cmp   0,d0
    bge   1f
    mov   d0,(4,sp)
    mov   '-',d0
    call  ex_pc,[],4
    mov   (4,sp),d0
    not   d0
    inc   d0
1:
    cmp   9,d0
    bls   2f
    mov   9,d0
2:
    add   48,d0
    call  ex_pc,[],4
    ret   [],8

/* ex_st(d0): append '*' when d0 != 0 */
ex_st:
    cmp   0,d0
    beq   1f
    mov   '*',d0
    call  ex_pc,[],4
1:
    ret   [],4

/* ex_row(d0 = key, d1 = idx) -> d0 = value */
ex_row:
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    ret   [],4

.if ENABLE_HALATION
/* ex_ls(a2 = look record): carry set when the look's effect strength (+29) is 1..5 */
ex_ls:
    movbu (29,a2),d0
    add   -1,d0
    cmp   5,d0
    ret   [],4
.endif

.if ENABLE_SPLIT
/* ex_sp(a0 = frame of ex_fill: L_STAR letter, L_V tint row, L_S amount row, L_T look's split byte).
 * Frame 24: locals 4 colour, 8 strength, 12 star, 16 a0; d2 saved at 20. */
ex_sp:
    mov   a0,(16,sp)
    mov   (L_V,a0),d0
    mov   (L_S,a0),d1
    or    d0,d1
    mov   d1,(12,sp)
    mov   (L_S,a0),d1
    mov   (L_T,a0),d2
    call  ex_ax,[d2,d3,a2,a3],20
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    cmp   0,d1
    bne   1f
    mov   (12,sp),d0                      /* off: only worth a note when the user removed the look's split */
    cmp   0,d0
    beq   4f
    clr   d0
    clr   d1
    call  ex_ax,[d2,d3,a2,a3],20
    cmp   0,d1
    beq   4f
1:
    mov   (16,sp),a0
    mov   (L_STAR,a0),d0
    mov   't',d1
    call  ex_it,[],8
    mov   (8,sp),d0
    cmp   0,d0
    beq   3f                              /* St0* */
    mov   (4,sp),d0
    cmp   10,d0
    bcs   2f
    mov   '1',d0
    call  ex_pc,[],4
    mov   (4,sp),d0
    add   -10,d0
2:
    call  ex_num,[],8
    mov   (8,sp),d0
3:
    call  ex_sgn,[],8
    mov   (12,sp),d0
    call  ex_st,[],4
4:
    ret   [d2],24

/* ex_ax(d0 = tint row, d1 = amount row, d2 = look byte) -> d0 = colour 0..11, d1 = strength -5..5 (0 = off):
 * the rules of the develop path (gamma.s), which clobber d2 and a3 */
ex_ax:
    call  E140_SPLIT_RESOLVE,[],4
    call  E140_SPLIT_DECODE,[],4
    ret   [d2,d3,a2,a3],20
.endif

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
ex_tint:
    .ascii "braw"
ex_uc:
    .ascii "Caduceus "
    .ascii EX_VERSION_TEXT
    .asciz "|"
    .balign 4
