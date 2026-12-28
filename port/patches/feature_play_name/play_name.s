/* ============================================================================
 * feature_play_name (#164 part 2): the look name in the playback detail view (PLAY -> INFO).
 * Design and evidence: port/docs/v0.5.2_exif_recipe.md section 8 (`analysis/guess` / `emulator-only`).
 *
 * Block B = one uncached 128 B block from malloc_unc_128, pointer at P+44 (allocated by pn_b, GUI task only):
 *   +0 u16 armed tid, +2 u16 valid, +4..+35 pending name (15 UTF-16 + NUL), +40..+71 shown name.
 * Never stores into the loaded image (audit_no_image_stores).
 *
 * pn_b (site 0x60d290ed, Sec 6, no gate): replaces `call 0x60d2b18e,[d2,d3,a2],12` (d0 = picture mode code,
 *   d1 = 0, a0). Arms the block with its own task id, calls the stock function (which fetches the shown picture's
 *   still info synchronously, 0x60d2b3a3 -> ... -> the filler -> pn_a), disarms; if pn_a found a name, copies it
 *   to "shown" and returns string id PN_STRID (resolved by art_ux osd_str_resolve), else the stock id.
 *   Resumes at 0x60d290f2 with d0. Preserves d2, d3, a2, a3.
 * pn_a (site 0x602f3163, Sec 2, through a section gate): replays `call 0x602f1bbf,[d2,d3,a2,a3],44`, then only if
 *   the block is armed by the running task: reads UserComment (ExifIFD 0x9286) of the current play handle with
 *   0x60c6421a and, for "Caduceus <ver>|<name>|..." (or the old "Caduceus <name>"), writes <name> to pending and
 *   sets valid. A Color Creator picture ("CC V" item) shows "<name up to 12> CC". Resumes at 0x602f3168 (d0, d1, a0, a1 dead there). Preserves d2, d3, a2, a3.
 *
 * Rules: zero clr aN, zero 0xf9/0xfb forms, zero mul/div/setlb, zero stores into the image.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global pn_a
    .global pn_b
    .global pn_parse
    .global pn_code_end

    .equ PN_P_PTR,  44
    .equ PN_ARMED,  0
    .equ PN_VALID,  2
    .equ PN_PEND,   4
    .equ PN_SHOWN,  40
    .equ PN_MAXCH,  15
    .equ PN_CCCH,   12                   /* name characters kept in front of " CC" */

    /* query of 0x60c6421a: +0 u16 ifd, +2 u16 tag, +4 index, +8 value, +12 count, +16 data pointer, +20 u16 type */
    .equ Q_COUNT,   12
    .equ Q_DATA,    16
    .equ Q_TYPE,    20

_start:

/* ---------------------------------------------------------------- hook B */
pn_b:
    call  pn_b_main,[d2,d3,a2,a3],36
    jmp   E140_PN_B_RESUME

/* frame 36: (0) nested return, (4) d0, (8) d1, (12) a0, (16) u16 tid, saved regs 20..35 */
pn_b_main:
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    clr   d3                              /* d3 = armed block, 0 = none */
    call  E140_P_GET,[d2],8
    cmp   0,a0
    beq   .Lb_call
    mov   a0,a2                           /* a2 = P */
    mov   (PN_P_PTR,a2),a0
    cmp   0,a0
    bne   .Lb_have
    mov   128,d0
    call  E140_MALLOC_UNC,[],4            /* malloc_unc_128 -> a0 or 0 */
    cmp   0,a0
    beq   .Lb_call
    mov   a0,a1
    clr   d0
    mov   32,d1
.Lb_zero:
    mov   d0,(a1)
    add   4,a1
    add   -1,d1
    bne   .Lb_zero
    mov   a0,(PN_P_PTR,a2)
.Lb_have:
    mov   a0,a3                           /* a3 = block */
    mov   sp,a0
    add   16,a0
    call  E140_GET_TID,[a2],4             /* d0 = 0 ok, (16,sp) = tid */
    cmp   0,d0
    bne   .Lb_call
    movhu (16,sp),d0
    cmp   0,d0
    beq   .Lb_call
    clr   d1
    movhu d1,(PN_VALID,a3)
    movhu d0,(PN_ARMED,a3)
    mov   a3,d3
.Lb_call:
    mov   (4,sp),d0
    mov   (8,sp),d1
    mov   (12,sp),a0
    call  E140_PICMODE_STRID,[d2,d3,a2],12   /* stock: d0 = string id; keeps d2, d3, a2 */
    cmp   0,d3
    beq   .Lb_ret
    mov   d3,a3
    clr   d1
    movhu d1,(PN_ARMED,a3)
    movhu (PN_VALID,a3),d1
    cmp   0,d1
    beq   .Lb_ret
    movhu (PN_PEND,a3),d1
    cmp   0,d1
    beq   .Lb_ret
    mov   a3,a0
    add   PN_PEND,a0
    mov   a3,a1
    add   PN_SHOWN,a1
    mov   16,d1
.Lb_copy:
    movhu (a0),d2
    movhu d2,(a1)
    add   2,a0
    add   2,a1
    add   -1,d1
    bne   .Lb_copy
    mov   PN_STRID,d0
.Lb_ret:
    ret   [d2,d3,a2,a3],36

/* ---------------------------------------------------------------- hook A */
pn_a:
    call  E140_FILL_SUB,[d2,d3,a2,a3],44  /* displaced stock call (a0 = d2 = info) */
    call  pn_a_main,[d2,d3,a2,a3],56
    jmp   E140_PN_A_RESUME

/* frame 56: (0) nested return, (4) u16 tid, (8..39) query, saved regs 40..55 */
pn_a_main:
    call  E140_P_GET,[d2],8
    cmp   0,a0
    beq   .La_ret
    mov   (PN_P_PTR,a0),a0
    cmp   0,a0
    beq   .La_ret
    mov   a0,a3                           /* a3 = block */
    movhu (PN_ARMED,a3),d0
    cmp   0,d0
    beq   .La_ret                         /* not armed: nothing to do (every fill outside pn_b) */
    mov   sp,a0
    add   4,a0
    call  E140_GET_TID,[a2],4
    cmp   0,d0
    bne   .La_ret
    movhu (4,sp),d0
    movhu (PN_ARMED,a3),d1
    cmp   d1,d0
    bne   .La_ret                         /* armed by another task */
    mov   sp,a0
    add   8,a0
    clr   d0
    mov   8,d1
.La_qz:
    mov   d0,(a0)
    add   4,a0
    add   -1,d1
    bne   .La_qz
    mov   3,d0
    movhu d0,(8,sp)                       /* ifd 3 = ExifIFD */
    mov   0x9286,d0
    movhu d0,(10,sp)                      /* UserComment */
    mov   (E140_PLAY_HANDLE),d0
    mov   sp,a0
    add   8,a0
    call  E140_TAG_SEARCH,[d2,d3,a2],28   /* 0 = found */
    exthu d0
    cmp   0,d0
    bne   .La_ret
    movhu (8+Q_TYPE,sp),d0
    cmp   7,d0
    bne   .La_ret
    mov   (8+Q_COUNT,sp),d0
    mov   (8+Q_DATA,sp),a0
    mov   a3,a1
    call  pn_parse,[d2,d3,a2,a3],24
.La_ret:
    ret   [d2,d3,a2,a3],56

/* pn_parse(a0 = UserComment bytes, d0 = count, a1 = block): name -> block pending, valid = 1. Leaf apart from
 * nothing; also the emulator test's entry. Bytes 0..7 = character code, then "Caduceus ". */
pn_parse:
    mov   a1,a3                           /* a3 = block */
    cmp   0,a0
    beq   .Lp_ret
    cmp   17,d0
    bcs   .Lp_ret                         /* shorter than code + "Caduceus " */
    mov   d0,d3
    add   -17,d3                          /* d3 = bytes after the prefix */
    mov   a0,a2
    add   8,a2
    mov   pn_prefix,a1
    mov   9,d1
.Lp_pre:
    movbu (a2),d0
    movbu (a1),d2
    cmp   d2,d0
    bne   .Lp_ret
    inc   a2
    inc   a1
    add   -1,d1
    bne   .Lp_pre
    /* a2 = text after the prefix, d3 = its length. A '|' in it ends the version: name after it; none = old format */
    mov   a2,a1
    mov   d3,d1
.Lp_bar:
    cmp   0,d1
    beq   .Lp_name                        /* no '|': "Caduceus <name>" */
    movbu (a1),d0
    cmp   0,d0
    beq   .Lp_name
    inc   a1
    add   -1,d1
    cmp   0x7c,d0
    bne   .Lp_bar
    mov   a1,a2                           /* name after the first '|' */
    mov   d1,d3
.Lp_name:
    /* copy up to PN_MAXCH printable characters to pending; stop at '|', NUL, non-printable or end */
    mov   a3,a1
    add   PN_PEND,a1
    clr   d2                              /* d2 = characters written */
.Lp_copy:
    cmp   0,d3
    beq   .Lp_end
    cmp   PN_MAXCH,d2
    beq   .Lp_end
    movbu (a2),d0
    cmp   0x7c,d0
    beq   .Lp_end
    cmp   0x20,d0
    bcs   .Lp_end
    cmp   0x7f,d0
    bcc   .Lp_end
    movhu d0,(a1)
    add   2,a1
    inc   a2
    inc   d2
    add   -1,d3
    bra   .Lp_copy
.Lp_end:
    /* Color Creator: "CC V" in the items (after the next '|') -> d3 = 1, name cut to 12 so " CC" fits in 15 */
    mov   a2,a0
    mov   d3,d1
    clr   d3
.Lp_sk:
    cmp   0,d1
    beq   .Lp_trim
    movbu (a0),d0
    cmp   0,d0
    beq   .Lp_trim
    inc   a0
    add   -1,d1
    cmp   0x7c,d0
    bne   .Lp_sk
.Lp_cc:
    cmp   4,d1
    bcs   .Lp_trim
    movbu (a0),d0
    cmp   0x43,d0                         /* 'C' */
    bne   .Lp_ccn
    movbu (1,a0),d0
    cmp   0x43,d0
    bne   .Lp_ccn
    movbu (2,a0),d0
    cmp   0x20,d0
    bne   .Lp_ccn
    movbu (3,a0),d0
    cmp   0x56,d0                         /* 'V' */
    beq   .Lp_isc
.Lp_ccn:
    inc   a0
    add   -1,d1
    bra   .Lp_cc
.Lp_isc:
    mov   1,d3
.Lp_cut:
    cmp   PN_CCCH,d2
    bls   .Lp_trim
    add   -2,a1
    add   -1,d2
    bra   .Lp_cut
    /* trim trailing spaces */
.Lp_trim:
    cmp   0,d2
    beq   .Lp_term
    movhu (-2,a1),d0
    cmp   0x20,d0
    bne   .Lp_term
    add   -2,a1
    add   -1,d2
    bra   .Lp_trim
.Lp_term:
    clr   d0
    movhu d0,(a1)
    cmp   0,d2
    beq   .Lp_ret
    cmp   0,d3
    beq   .Lp_valid
    mov   0x20,d0                         /* append " CC" (U+00B7 is not confirmed in the camera font) */
    movhu d0,(a1)
    mov   0x43,d0
    movhu d0,(2,a1)
    movhu d0,(4,a1)
    clr   d0
    movhu d0,(6,a1)
.Lp_valid:
    mov   1,d0
    movhu d0,(PN_VALID,a3)
.Lp_ret:
    ret   [d2,d3,a2,a3],24

pn_prefix:
    .ascii "Caduceus "
    .balign 4
pn_code_end:
