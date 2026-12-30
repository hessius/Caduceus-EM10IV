/* feature_look_iso (--look-iso): ISO per look, port/docs/v0.5.4_look_iso.md. E140, emulator-only.
 *
 * Camera settings are never written. Three pipeline reads of the ISO key (0x810a) call iso_get instead of prop_getter,
 * and the setter's validator call goes through li_set, which notes a change made by hand.
 *
 * This file holds iso_get and li_data. patch.py inserts li_set, li_note, li_state and li_pget, taken from
 * feature_look_wb/look_wb.s (lw_ renamed to li_, four strings changed), so both options resolve the look the same way.
 *
 * Display side (id_*, li_mgr; docs/v0.5.4_look_iso_display.md): the GUI's setting-manager calls at chosen Section 6
 * sites get our own object, which shows the look's ISO; a turn or pick by hand stores it as the user's setting.
 * With --look-wb in the build, look WB's object calls li_mgr where it would call the stock manager.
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
    .global li_mgr
    .global li_isauto
    .global li_castep
    .global id_get
    .global id_set
    .global id_val
    .global li_nums
    .global li_arts
_start:

    .equ P_LOOKS_PTR,  8
    .equ P_LOOKS_META, 12
    .equ P_LW,         254

/* falls through or goes to \yes where the look's ISO is used, else \no; clobbers d0 d1 a0 a1 */
    .macro ISO_MODES yes,no
    mov   0x8a71,d0                  /* sid 108: exposure mode */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    extbu d0
    cmp   34,d0                      /* after a MySet recall sid 108 reads 34 until the dial moves; sid 24 keeps the mode */
    bne   8f
    mov   24,d0
    call  E140_SID_GET,[],4
    extbu d0
8:
    mov   li_arts,a0                 /* ART dial: the mode is the filter's code */
7:  movbu (a0),d1
    cmp   d0,d1
    beq   \yes
    inc   a0
    cmp   0,d1
    bne   7b
    cmp   3,d0                       /* 3 P, 4 A, 5 S, 6 M */
    bcs   \no
    cmp   6,d0
    bhi   \no
    bne   \yes
    mov   0x80da,d0                  /* sid 4: Bulb -32768, Time 32767, Comp -32767 */
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    exth  d0
    cmp   32767,d0
    beq   \no
    cmp   -32767,d0
    ble   \no
    .endm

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
    ISO_MODES ig_answer,ig_stock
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

/* replaces the target of `call 0x607f2719,[],4`: a0 = our object */
li_mgr:
    mov   id_obj,a0
    ret   [],4

/* li_castep: target of `call 0x60cf8bd9,[a2],12` (gives the manager object) in the two camera-application step functions,
 * which a dial set to ISO uses in live view. d2 = sid; entry: ret at (12,sp), (0,sp) free. Only for ISO: our object, whose set goes on to the stock one. */
li_castep:
    call  E140_CA_MANAGER,[a2],12    /* always: it also writes a log line and checks something */
    mov   d2,d1
    exthu d1
    cmp   6,d1
    bne   1f
    mov   id_obj,a0
1:  ret   [a2],12

/* id_val(d0 sid) -> a0 = 1, d0 = the look's ISO as a setting value, d1 = its place in li_nums; or a0 = 0.
 * call [d2,d3,a2,a3],28 */
id_val:
    exthu d0
    cmp   6,d0
    bne   iv_none
    call  li_state,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   iv_none
    mov   d0,d2                      /* 1..23 */
    ISO_MODES iv_yes,iv_none
iv_yes:
    add   d2,d2
    mov   li_nums-2,a0
    add   d2,a0
    mov   a0,d1
    movhu (a0),d0
    mov   1,a0
    ret   [d2,d3,a2,a3],28
iv_none:
    mov   0,a0
    ret   [d2,d3,a2,a3],28

/* li_isauto: target of `call 0x602bf870,[],4` (d0 = 6) at two Section 5 sites that ask only "is ISO Auto?", to show in M the
 * meter (fixed ISO) or the exposure compensation (Auto). Not 0 while the look's ISO is used. Entry: ret at (0,sp). */
li_isauto:
    add   -8,sp
    mov   d0,(4,sp)
    call  id_val,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   1f
    add   8,sp
    ret   [],4
1:  mov   (4,sp),d0
    add   8,sp
    jmp   E140_SID_GET_KEY

/* slot +8: d0 sid, d1, a0 object, a1 -> u32 result; d0 status. Called with `calls`: return address at (0,sp) */
id_get:
    movm  [d2,d3,a2,a3],(sp)
    add   -16,sp
    mov   d0,d2
    mov   a1,a3
    mov   d1,(4,sp)
    call  E140_SETTINGS_MGR,[],4
    mov   (a0),a2
    mov   (8,a2),a2
    mov   d2,d0
    mov   (4,sp),d1
    mov   a3,a1
    calls (a2)
    mov   d0,(8,sp)
    mov   d2,d0
    call  id_val,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   1f
    mov   d0,(a3)
1:  mov   (8,sp),d0
    ret   [d2,d3,a2,a3],32

/* slot +0: d0 sid, d1 0 = set a1, 1 / 2 = one step; called only where the user turned or picked */
id_set:
    movm  [d2,d3,a2,a3],(sp)
    add   -16,sp
    mov   d0,d2
    mov   d1,d3
    mov   a1,(8,sp)
    call  id_val,[d2,d3,a2,a3],28
    cmp   0,a0
    beq   is_stock
    mov   d1,a3
    cmp   0,d3
    bne   1f
    mov   (8,sp),d1                  /* the value already shown: nothing was changed, write nothing */
    cmp   d0,d1
    bne   1f
    clr   d0
    ret   [d2,d3,a2,a3],32
1:  call  li_pget,[d2],8            /* from here on the user's own ISO counts, also when it is set to the same value */
    movbu (P_LW,a0),d0
    or    0x80,d0
    movbu d0,(P_LW,a0)
    cmp   0,d3
    beq   is_stock
2:  mov   6,d0                       /* a step starts from the shown value; not in the step list: from the next lower one */
    movhu (a3),d1
    call  id_put,[d2,a2],16
    mov   6,d0
    call  E140_SID_GET,[],4
    exthu d0
    movhu (a3),d1
    cmp   d1,d0
    beq   is_stock
    mov   li_nums,a0
    cmp   a0,a3
    beq   is_stock
    add   -2,a3
    bra   2b
is_stock:
    call  E140_SETTINGS_MGR,[],4
    mov   (a0),a2
    mov   (a2),a2
    mov   d2,d0
    mov   d3,d1
    mov   (8,sp),a1
    calls (a2)
    ret   [d2,d3,a2,a3],32

/* id_put(d0 sid, d1 value): the GUI's own setter. call [d2,a2],16 */
id_put:
    mov   d0,d2
    mov   d1,(4,sp)
    call  E140_SETTINGS_MGR,[],4
    mov   (a0),a2
    mov   (a2),a2
    mov   d2,d0
    mov   (4,sp),a1
    clr   d1
    calls (a2)
    ret   [d2,a2],16

    .balign 4
li_data:
id_obj: .long id_vt
id_vt:  .long id_set, 0, id_get
li_nums:                             /* list index 1..23 as a setting value (2 = LOW) */
    .hword 2, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600
li_look_sids:                        /* look, then the ART variation sids */
    .hword 111, 363, 364, 365, 366, 367, 368, 369, 468, 595, 661, 663, 1454, 0
li_wb_sids:                          /* sid 6 = ISO */
    .hword 6, 0
li_arts:                             /* sid 108 / 24 on ART, one per filter; patch.py checks them */
    .byte 70, 69, 71, 72, 74, 73, 86, 85, 91, 96, 163, 181, 194, 196, 217, 219, 0, 0
art_slot_tbl:
