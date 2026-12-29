/* feature_look_wb (--look-wb): white balance per look, port/docs/v0.5.4_look_wb.md section 4. E140, emulator-only.
 *
 * Camera settings are never written. 33 pipeline reads of the WB properties call wb_get instead of prop_getter, and
 * the setter's validator call goes through lw_set, which notes a change made by hand.
 *
 * All code and data live in one Section 1 extension blob and call only stock code: the Caduceus core (resolve_look)
 * sits in the Sec 6 window, which a Sec 2 site may not reach without a gate, so the look resolver is repeated here.
 * art_slot_tbl is copied from feature_caduceus/core.s by patch.py.
 *
 * State: byte P+254: bits 0..5 = slot + 1 of the look last seen, bit 6 = WB changed by hand.
 *
 * Stack: `call f,[regs],N` puts the return address at (0,sp), saves regs below it and lowers sp by N;
 * `ret [regs],N` adds N back. Never `clr aN`.
 */
    .am33_2
    .text
    .global _start
    .global wb_get
    .global lw_set
    .global lw_state
    .global lw_data
_start:

    .equ P_LOOKS_PTR,  8
    .equ P_LOOKS_META, 12
    .equ P_LW,         254

    .equ K_KIND,   0x8121
    .equ K_PRESET, 0x8131
    .equ K_KELVIN, 0x8f22
    .equ K_AB,     0x84f9
    .equ K_GM,     0x9679

/* -------------------------------------------------------------------------
 * wb_get: replaces `call 0x6005e96f,[d2,d3],12`. d0 key, d1 index, a0 handle -> d0.
 * Entry: ret at (12,sp), (0,sp) free.
 * ------------------------------------------------------------------------- */
wb_get:
    add   -16,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    call  lw_state,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   wg_stock
    mov   (4,sp),d1
    exthu d1
    cmp   K_AB,d1
    beq   wg_ab
    cmp   K_GM,d1
    beq   wg_gm
    cmp   2,d0                       /* mode 1 = shift only */
    bcs   wg_stock
    cmp   K_KIND,d1
    beq   wg_kind
    cmp   K_PRESET,d1
    beq   wg_preset
    cmp   K_KELVIN,d1
    bne   wg_stock
    cmp   9,d0
    bne   wg_stock
    movbu (12,a0),d0
    cmp   20,d0
    bcs   wg_stock
    cmp   141,d0
    bcc   wg_stock
    mov   100,d1
    mul   d1,d0
    bra   wg_answer
wg_kind:                             /* 2 Auto -> 0, 9 Custom -> 3, presets -> 1 */
    cmp   2,d0
    beq   wg_zero
    cmp   9,d0
    beq   1f
    mov   1,d0
    bra   wg_answer
1:  mov   3,d0
    bra   wg_answer
wg_preset:                           /* presets 3..8 only; Auto / Custom read stock */
    cmp   3,d0
    bcs   wg_stock
    cmp   9,d0
    bcc   wg_stock
    mov   lw_preset_tbl-3,a1
    add   d0,a1
    movbu (a1),d0
    bra   wg_answer
wg_ab:
    cmp   9,d0                       /* Custom takes no shift (stock stores 0) */
    beq   wg_zero
    movbu (13,a0),d0
    bra   wg_shift
wg_gm:
    cmp   9,d0
    beq   wg_zero
    movbu (14,a0),d0
wg_shift:
    extb  d0
    cmp   -7,d0
    bge   1f
    mov   -7,d0
1:  cmp   7,d0
    ble   wg_answer
    mov   7,d0
    bra   wg_answer
wg_zero:
    clr   d0
wg_answer:
    add   16,sp
    ret   [d2,d3],12
wg_stock:
    mov   (4,sp),d0
    mov   (8,sp),d1
    mov   (12,sp),a0
    add   16,sp
    jmp   E140_PROP_GETTER           /* its ret [d2,d3],12 returns to the site */

/* -------------------------------------------------------------------------
 * lw_set: replaces the target of `call 0x602c91fb,[],4` in the setter (d0 = a2 = sid, d3 = new value).
 * Entry: ret at (4,sp), (0,sp) free.
 * ------------------------------------------------------------------------- */
lw_set:
    add   -20,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    mov   a1,(16,sp)
    call  lw_note,[d2,d3,a2,a3],28
    mov   (8,sp),d1
    mov   (12,sp),a0
    mov   (16,sp),a1
    add   20,sp
    mov   a2,d0
    jmp   E140_SID_CHECK

/* lw_note(d0 = sid, d3 = new value): keep the state byte in step with a setting write. */
lw_note:
    exthu d0
    mov   d0,d2
    mov   lw_look_sids,a0
1:  movhu (a0),d1
    cmp   0,d1
    beq   ln_wb
    cmp   d2,d1
    beq   ln_look
    add   2,a0
    bra   1b
ln_look:                             /* before the write: note the look that is being left */
    call  lw_state,[d2,d3,a2,a3],28
    ret   [d2,d3,a2,a3],28
ln_wb:
    mov   lw_wb_sids,a0
1:  movhu (a0),d1
    cmp   0,d1
    beq   ln_out
    cmp   d2,d1
    beq   2f
    add   2,a0
    bra   1b
2:  mov   d2,d0
    call  E140_SID_GET,[],4
    exthu d0
    mov   d3,d1
    exthu d1
    cmp   d1,d0
    beq   ln_out                     /* an equal value never sets the bit */
    call  lw_state,[d2,d3,a2,a3],28
    call  lw_pget,[d2],8
    cmp   0,a0
    beq   ln_out
    movbu (P_LW,a0),d0
    mov   d0,d1
    and   0x3f,d1
    beq   ln_out
    or    0x40,d0
    movbu d0,(P_LW,a0)
ln_out:
    ret   [d2,d3,a2,a3],28

/* -------------------------------------------------------------------------
 * lw_state -> a0 = the active look's v4 extension record and d0 = its WB mode 1..9, or a0 = 0 (no answer).
 * Updates P+254. call lw_state,[d2,d3,a2,a3],28; (4,sp) (8,sp) locals.
 * ------------------------------------------------------------------------- */
lw_state:
    call  lw_pget,[d2],8
    cmp   0,a0
    beq   ls_none
    mov   a0,a2                      /* P */
    mov   (P_LOOKS_PTR,a2),a3        /* LOOKS.BIN */
    cmp   0,a3
    beq   ls_none
    mov   (P_LOOKS_META,a2),d3
    mov   d3,d2
    exthu d2                         /* n */
    cmp   1,d2
    bcs   ls_none
    cmp   33,d2
    bcc   ls_none
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
.if ENABLE_CC
    cmp   9,d0
    bne   1f
    mov   E140_PROP_HUE_KEY,d0       /* Color Creator: the hue is the slot (no cc_trim: it writes scratch) */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    bra   ls_slot
1:
.endif
.if ENABLE_ART
    cmp   100,d0
    blt   ls_nolook
    cmp   109,d0
    bgt   2f
    add   -100,d0
    bra   3f
2:  cmp   119,d0
    blt   ls_nolook
    cmp   124,d0
    bgt   ls_nolook
    add   -109,d0
3:  mov   d0,d1
    add   d0,d0
    add   d1,d0
    mov   art_slot_tbl,a0
    add   d0,a0
    movbu (0,a0),d0                  /* base slot */
    movbu (2,a0),d1                  /* variation prop index, 0 = none */
    cmp   0,d1
    beq   ls_slot
    mov   d0,(4,sp)
    movbu (1,a0),d0
    mov   d0,(8,sp)
    mov   E140_PROP_ART_VAR_KEY,d0
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   1,d0
    bge   4f
    mov   1,d0
4:  mov   (8,sp),d1
    cmp   d1,d0
    ble   5f
    mov   d1,d0
5:  add   -1,d0
    mov   (4,sp),d1
    add   d1,d0
.else
    bra   ls_nolook
.endif
ls_slot:                             /* d0 = slot, d2 = n */
    cmp   d2,d0
    bcc   ls_nolook
    mov   d0,d1
    add   1,d1
    movbu (P_LW,a2),d2
    mov   d2,a0
    and   0x3f,d2
    cmp   d1,d2
    beq   6f
    movbu d1,(P_LW,a2)               /* another look: forget the hand change */
    mov   d1,a0
6:  mov   d3,d1
    lsr   16,d1
    cmp   4,d1
    bne   ls_none
    mov   a0,d2                      /* state byte */
    btst  0x40,d2
    bne   ls_none
    mov   d3,d1
    exthu d1
    asl   6,d1                       /* 64 n */
    asl   4,d0                       /* 16 slot */
    add   d1,d0
    add   64,d0
    mov   a3,a0
    add   d0,a0
    movbu (11,a0),d0
    cmp   1,d0
    bcs   ls_none
    cmp   10,d0
    bcc   ls_none
    ret   [d2,d3,a2,a3],28
ls_nolook:
    clr   d0
    movbu d0,(P_LW,a2)
ls_none:
    mov   0,a0
    ret   [d2,d3,a2,a3],28

/* lw_pget: same test as the core's p_get -> a0 = P or 0. call [d2],8 */
lw_pget:
    movhu (E140_P_HANDLE),d0
    cmp   0,d0
    beq   9f
    asl   7,d0
    mov   E140_P_BASE,a0
    add   d0,a0
    mov   a0,d1
    mov   E140_P_POOL1_LO,d2
    cmp   d2,d1
    bcs   9f
    mov   E140_P_POOL1_HI,d2
    cmp   d2,d1
    bcc   9f
    mov   (0,a0),d0
    cmp   E140_P_MAGIC,d0
    bne   9f
    movhu (4,a0),d0
    movhu (E140_P_HANDLE),d1
    cmp   d1,d0
    bne   9f
    ret   [d2],8
9:  mov   0,a0
    ret   [d2],8

    .balign 4
lw_data:
lw_preset_tbl:                       /* Sunny, Shade, Cloudy, Incandescent, Fluorescent, Flash */
    .byte 8, 11, 9, 0, 4, 13
    .balign 2
lw_look_sids:                        /* look, then the ART variation sids */
    .hword 111, 363, 364, 365, 366, 367, 368, 369, 468, 595, 661, 663, 1454, 0
lw_wb_sids:                          /* WB, Kelvin, A-B per mode, G-M per mode */
    .hword 9, 107, 91, 92, 93, 94, 95, 96, 212, 213, 144, 574, 576
    .hword 133, 134, 135, 136, 137, 138, 214, 215, 145, 575, 577, 0
art_slot_tbl:
