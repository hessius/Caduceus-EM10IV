/* feature_look_iso (--look-iso): ISO per look, port/docs/v0.5.4_look_iso.md. E140, emulator-only.
 *
 * Camera settings are never written. Three pipeline reads of the ISO key (0x810a) call iso_get instead of prop_getter,
 * and the setter's validator call goes through li_set, which notes a change made by hand.
 *
 * This file holds iso_get and li_data. patch.py inserts li_set, li_note, li_state and li_pget, taken from
 * feature_look_wb/look_wb.s (lw_ renamed to li_, four strings changed), so both options resolve the look the same way.
 *
 * State: byte P+254, shared with look WB: bits 0..5 = slot + 1 of the look last seen, bit 6 = WB by hand,
 * bit 7 = ISO by hand.
 */
    .am33_2
    .text
    .global _start
    .global iso_get
    .global li_set
    .global li_state
    .global li_data
_start:

    .equ P_LOOKS_PTR,  8
    .equ P_LOOKS_META, 12
    .equ P_LW,         254

/* iso_get: replaces `call 0x6005e96f,[d2,d3],12`. d0 key, d1 index, a0 handle -> d0 (Sv). Entry: ret at (12,sp). */
iso_get:
    add   -20,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    call  li_state,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   ig_stock
    mov   d0,(16,sp)                 /* list index 1..23 */
    mov   0x8a71,d0                  /* sid 108: exposure mode */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    extbu d0
    cmp   34,d0                      /* after a MySet recall sid 108 reads 34 until the dial moves; sid 24 keeps the mode */
    bne   ig_mode
    mov   24,d0
    call  E140_SID_GET,[],4
    extbu d0
ig_mode:
    cmp   70,d0                      /* ART dial */
    beq   ig_answer
    cmp   3,d0                       /* 3 P, 4 A, 5 S, 6 M */
    bcs   ig_stock
    cmp   6,d0
    bhi   ig_stock
    bne   ig_answer
    mov   0x80da,d0                  /* sid 4: Bulb -32768, Time 32767, Comp -32767 */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    exth  d0
    cmp   32767,d0
    beq   ig_stock
    cmp   -32767,d0
    ble   ig_stock
ig_answer:
    mov   (16,sp),d0
    add   d0,d0
    mov   E140_ISO_SV_LIST,a0
    add   d0,a0
    movhu (a0),d0
    add   20,sp
    ret   [d2,d3],12
ig_stock:
    mov   (4,sp),d0
    mov   (8,sp),d1
    mov   (12,sp),a0
    add   20,sp
    jmp   E140_PROP_GETTER

/* @SHARED@ */

    .balign 4
li_data:
li_look_sids:                        /* look, then the ART variation sids */
    .hword 111, 363, 364, 365, 366, 367, 368, 369, 468, 595, 661, 663, 1454, 0
li_wb_sids:                          /* sid 6 = ISO */
    .hword 6, 0
art_slot_tbl:
