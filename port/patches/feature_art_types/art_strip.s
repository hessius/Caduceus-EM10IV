/* ART quick menu look strip (sid 280): one entry per art type.  In place over the replaced stock list
   builder 0x60ddf97b..0x60ddfd22; patch.py embeds the assembled bytes and puts the two icon tables first.
   Assemble: as; ld -Ttext=0x60ddfc64 --relax with the three --defsym below; objcopy -O binary
   art_dial_list=0x60de270a stock_action=0x60de2c32 setting_manager=0x607f2719 */
    .text
/* builder (kind 0 table, sid 280): a0 = list model */
art_build:
    movm    [d2,a2,a3],(sp)
    add     -4,sp
    mov     a0,a2
    mov     (52,a2),d2              /* keep the strip's own up/down handlers */
    mov     (56,a2),a3
    calls   art_dial_list              /* ART dial list: one row per type, value = type sid * 1000 + type */
    mov     d2,(52,a2)
    mov     a3,(56,a2)
    mov     art_action,d0
    mov     d0,(76,a2)
    ret     [d2,a2,a3],16

/* action handler: d0 = action, d1 = arg, a0 = model */
art_action:
    movm    [d2,d3,a2,a3],(sp)
    add     -8,sp
    mov     a0,a2
    mov     d0,d2
    mov     d1,d3
    cmp     0x900c,d0
    beq     1f
    cmp     0x972b,d0
    bne     9f
1:  movhu   (90,a2),d1
    asl2    d1
    mov     (100,a2),a0
    mov     (d1,a0),d1
    mov     0x61137edc,a3           /* 31 rows {ART code, -, type sid, value} */
    mov     31,d0
2:  mov     (12,a3),a1
    cmp     a1,d1
    beq     3f
    add     16,a3
    add     -1,d0
    bne     2b
    bra     9f
3:  calls   set_type
    mov     (a3),d1
    calls   set_slot                /* the stock handler stores the list value in sid 280 */
    mov     d2,d0
    mov     d3,d1
    mov     a2,a0
    calls   stock_action
    mov     d0,d2
    calls   set_type                /* again after the filter, as the ART dial handler does */
    mov     (12,a3),d1
    calls   set_slot
    mov     d2,d0
    bra     8f
9:  mov     d2,d0
    mov     d3,d1
    mov     a2,a0
    calls   stock_action
8:  ret     [d2,d3,a2,a3],24

set_slot:
    movhu   (90,a2),d0
    asl2    d0
    mov     (100,a2),a0
    mov     d1,(d0,a0)
    retf    [],0

set_type:                           /* a3 = row */
    movm    [d2,a2],(sp)
    add     -4,sp
    mov     (8,a3),d0
    cmp     3200,d0                 /* filter with one type */
    beq     7f
    udfu01  1000,d0
    mov     (12,a3),d2
    sub     d0,d2
    .byte   0xdd                    /* call setting_manager,[],4 (ld --relax would drop the frame) */
1:  .long   setting_manager - 1b + 1
    .byte   0x00, 0x04
    mov     (a0),a2
    mov     (a2),a2
    mov     (8,a3),d0
    mov     d2,a1
    clr     d1
    calls   (a2)
7:  ret     [d2,a2],12
