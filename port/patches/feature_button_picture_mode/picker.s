/* E140 stills shortcut for the native Picture Mode editor.
 * P+252 holds original picture mode plus 1 while the shortcut owns the editor.
 * P+254 holds the original ART variation index and current variation, if any.
 * GUI request 217 carries a private marker into the stock direct editor.
 */

.am33_2
.text
.global _start, on_menu, on_exit, shortcut_press, mode_menu_action, action, option_to_action, action_metadata, button_label, data_start
_start:
    movm [d2,a2],(sp)
    add -400,sp
    mov d0,d2
    cmp 0xf816,d0
    bne entry_stock
    cmp 0x4344,a1
    bne entry_stock
    /* Save the event payload in case the heap state is not available. */
    mov a1,(8,sp)
    call snapshot,[d2,d3,a2,a3],24
    cmp 0,d0
    beq entry_restore
    mov 111,d0
    movhu d0,(0x61fc395c)
    jmp ENTRY_OPEN
entry_restore:
    mov (8,sp),a1
entry_stock:
    mov d2,d0
    jmp ENTRY_RESUME

on_menu:
    add -4,sp
    call restore,[d2,d3,a2,a3],24
    cmp 0,d0
    beq menu_stock
    /* The shooting action needs the same completion reply as OK. */
    add 4,sp
    jmp NATIVE_OK
menu_stock:
    mov 18,d0
    jmp MENU_RESUME

/* At GUI posting, turn assigned shortcut presses into MENU presses only
 * while this shortcut owns the editor. Leave key releases alone. */
shortcut_press:
    cmp 0x9057,d0
    beq shortcut_fn
    cmp 0x9012,d0
    beq shortcut_rec
    cmp 0x9059,d0
    beq shortcut_fn2
    cmp 0x9734,d0
    bne shortcut_post
    cmp 2,d1
    bne shortcut_post
    mov 571,a0
    bra shortcut_check
shortcut_fn2:
    mov 49,a0
    bra shortcut_check
shortcut_fn:
    mov 47,a0
    bra shortcut_check
shortcut_rec:
    mov 48,a0
shortcut_check:
    mov a0,(24,sp)
    mov d0,(16,sp)
    mov d1,(20,sp)
    mov (24,sp),d0
    call SID_GET,[],4
    cmp 0x4345,d0
    beq shortcut_mode_menu
    cmp 0x4344,d0
    bne shortcut_keep
    call state_ptr,[],4
    cmp 0,a0
    beq shortcut_keep
    movhu (252,a0),d0
    cmp 0,d0
    beq shortcut_keep
    mov 0x900e,d0
    clr d1
    bra shortcut_post
shortcut_mode_menu:
    call MODE_MENU_CLOSE,[],4
    cmp 0,d0
    beq shortcut_keep
    bra shortcut_post
shortcut_keep:
    mov (16,sp),d0
    mov (20,sp),d1
shortcut_post:
    mov sp,a2
    add 32,a2
    mov a2,(4,sp)
    jmp SHORTCUT_RESUME

state_ptr:
    movhu (0x622ca682),d0
    cmp 0,d0
    beq no_state
    asl 7,d0
    add 0xa1b00000,d0
    mov d0,a0
    mov (a0),d0
    cmp 0x50343145,d0
    beq state_ret
no_state:
    mov 0,a0
state_ret:
    ret [],4

snapshot:
    call state_ptr,[],4
    cmp 0,a0
    beq snapshot_end
    mov a0,(4,sp)
    mov 0x9481,d0
    clr d1
    mov 0,a0
    call GET,[d2,d3],12
    mov d0,d2
    inc d0
    mov (4,sp),a2
    movhu d0,(252,a2)
    mov d2,d0
    call variant_index,[],4
    mov d0,d3
    cmp 0,d3
    beq no_variation
    mov 0x44c1,d0
    mov d3,d1
    mov 0,a0
    call GET,[d2,d3],12
    asl 8,d3
    or d3,d0
no_variation:
    mov (4,sp),a2
    movhu d0,(254,a2)
    mov 1,d0
    bra snapshot_return
snapshot_end:
    clr d0
snapshot_return:
    ret [d2,d3,a2,a3],24

restore:
    call state_ptr,[],4
    cmp 0,a0
    beq restore_none
    movhu (252,a0),d2
    cmp 0,d2
    beq restore_none
    movhu (254,a0),d3
    clr d0
    movhu d0,(252,a0)
    mov d2,d1
    add -1,d1
    mov 111,d0
    call SET,[d2,d3],12
    mov d3,d0
    lsr 8,d0
    cmp 0,d0
    beq restore_done
    add d0,d0
    mov variation_sids,a0
    movhu (d0,a0),d0
    mov d3,d1
    extbu d1
    call SET,[d2,d3],12
restore_done:
    mov 1,d0
    ret [d2,d3,a2,a3],24
restore_none:
    clr d0
    ret [d2,d3,a2,a3],24

variant_index:
    cmp 100,d0
    bcs variant_none
    cmp 109,d0
    bls variant_small
    cmp 119,d0
    bcs variant_none
    cmp 124,d0
    bhi variant_none
    add -9,d0
variant_small:
    add -100,d0
    mov variation_indices,a0
    movbu (d0,a0),d0
    ret [],4
variant_none:
    clr d0
    ret [],4


/* The native editor can also close on a shutter press or mode change. */
on_exit:
    movm [a2],(sp)
    add -4,sp
    call state_ptr,[],4
    cmp 0,a0
    beq exit_stock
    clr d0
    movhu d0,(252,a0)
exit_stock:
    jmp EXIT_RESUME

/* Run through the stock shooting dispatcher and post a native GUI request. */
action:
    mov 44,d0
    call SID_GET,[],4
    cmp 0,d0
    bne action_done
    /* Return the editor request through the shooting application's packet. */
    mov 0x5704,d0
    mov d0,(192,a3)
    mov 217,d0
    mov d0,(32,a3)
    mov 0x4344,d0
    mov d0,(36,a3)
action_done:
    ret [d2,d3,a2,a3],60

mode_menu_action:
    mov a3,a1
    mov NATIVE_MODE_MENU,a0
    mov a2,d0
    mov a0,a2
    mov d0,a0
    calls (a2)
    ret [d2,d3,a2,a3],60

option_to_action:
    cmp 0x4344,d0
    bne option_mode_menu
    mov 82,d0
    retf [d2,d3],8
option_mode_menu:
    cmp 0x4345,d0
    bne option_stock
    mov 83,d0
    retf [d2,d3],8
option_stock:
    mov d0,d3
    clr d0
    clr d2
    mov 0x60f25a24,a0
    jmp OPTION_RESUME

/* Reuse the stock stills action's execution checks. */
action_metadata:
    cmp 82,d0
    beq shortcut_metadata
    cmp 83,d0
    bne metadata_stock
shortcut_metadata:
    mov 11,d0
metadata_stock:
    mov 0,a1
    mov 0x60f2c380,d1
    jmp METADATA_RESUME

button_label:
    cmp 3200,d0
    bne button_label_option
    cmp 571,d2
    bne stock
    cmp 0x611a9e8c,a1
    bne stock
    mov 0x4345,d0
button_label_option:
    cmp 0x4344,d0
    beq button_label_table
    cmp 0x4345,d0
    bne stock
button_label_table:
    cmp 0x611b8798,a1
    beq help
    cmp 0x611b8594,a1
    beq name
    cmp 0x611b8864,a1
    beq name
    cmp 0x611a9e8c,a1
    bne stock
name:
    cmp 0x4345,d0
    beq mode_menu_name
    mov label_name,a1
    bra use
help:
    cmp 0x4345,d0
    beq stock
    mov label_help,a1
    bra use
mode_menu_name:
    cmp 0x611b8864,a1
    bne mode_menu_title
    mov MODE_MENU_HELP,a1
    bra use
mode_menu_title:
    mov MODE_MENU_LABEL,a1
use:
    mov 1,d1
stock:
    mov a0,(4,sp)
    clr d2
    clr d3
    cmp d2,d1
    jmp LABEL_RESUME

    .balign 4
data_start:
variation_indices:
    .byte 1,0,4,0,2,3,9,5,0,6,7,8,10,11,12,0
    .balign 2
variation_sids:
    .hword 0,363,364,365,366,367,368,369,468,595,661,663,1454

    .balign 4
label_name:
    .long 0x4344
    .hword 4,0xcb
    .long 0x611b84f0
label_help:
    .long 0x4344
    .hword 3,0xb0b
    .long 0x611b84f0
