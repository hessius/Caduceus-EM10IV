/* E140 stills shortcuts for native setting editors.
 * P+252 holds Picture Mode plus 1, or 0x8000 | SID for a single setting.
 * P+254 holds the packed ART variation or the original single-setting value.
 * GUI request 217 carries the assignment into the stock direct editor.
 */

.am33_2
.text
.global _start, on_menu, on_exit, shortcut_press, mode_menu_action, aspect_action, border_action, action, data_start
_start:
    movm [d2,a2],(sp)
    add -400,sp
    mov d0,d2
    cmp 0xf816,d0
    bne entry_stock
    cmp 0x4344,a1
    beq entry_picture
    cmp 0x4346,a1
    beq entry_aspect
    cmp 0x4347,a1
    bne entry_stock
    mov 878,d0
    bra entry_setting
entry_aspect:
    mov 270,d0
entry_setting:
    mov a1,(8,sp)
    mov d0,(12,sp)
    call snapshot_setting,[d2,d3,a2,a3],24
    cmp 0,d0
    beq entry_restore
    mov (12,sp),d1
    movhu d1,(0x61fc395c)
    cmp 878,d1
    bne entry_open
    /* Border's existing Group 8 popup works without an active ART look. */
    mov 8,d0
    mov 0x18c,d1
    call VIEWER_LOOKUP,[d2,d3,a2,a3],52
    jmp ENTRY_VIEWER_READY
entry_picture:
    mov a1,(8,sp)
    call snapshot,[d2,d3,a2,a3],24
    cmp 0,d0
    beq entry_restore
    mov 111,d0
    movhu d0,(0x61fc395c)
entry_open:
    jmp ENTRY_OPEN

entry_restore:
    mov (8,sp),a1
entry_stock:
    mov d2,d0
    jmp ENTRY_RESUME

on_menu:
    add -4,sp
    call RESTORE,[d2,d3,a2,a3],24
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
    beq shortcut_option
    cmp 0x4346,d0
    bcs shortcut_keep
    cmp 0x4347,d0
    bhi shortcut_keep
shortcut_option:
    mov d0,(24,sp)
    call STATE_PTR,[],4
    cmp 0,a0
    beq shortcut_keep
    movhu (252,a0),d0
    cmp 0,d0
    beq shortcut_keep
    mov (24,sp),d1
    cmp 0x4344,d1
    beq shortcut_picture
    cmp 0x4346,d1
    beq shortcut_aspect
    cmp 0x836e,d0
    bne shortcut_keep
    bra shortcut_cancel
shortcut_aspect:
    cmp 0x810e,d0
    bne shortcut_keep
    bra shortcut_cancel
shortcut_picture:
    btst 0x8000,d0
    bne shortcut_keep
shortcut_cancel:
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

snapshot_setting:
    mov d0,d2
    call STATE_PTR,[],4
    cmp 0,a0
    beq snapshot_end
    mov a0,a2
    mov d2,d0
    call SID_GET,[],4
    movhu d0,(254,a2)
    or 0x8000,d2
    movhu d2,(252,a2)
    mov 1,d0
    bra snapshot_return

snapshot:
    call STATE_PTR,[],4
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


on_exit:
    movm [a2],(sp)
    add -4,sp
    call STATE_PTR,[],4
    cmp 0,a0
    beq exit_stock
    clr d0
    movhu d0,(252,a0)
exit_stock:
    jmp EXIT_RESUME

/* Run through the stock shooting dispatcher and post a native GUI request. */
aspect_action:
    mov 0x4346,d2
    bra action_open
border_action:
    mov (0x604d95cc),d0
    cmp 0x000bf5f1,d0
    bne action_done
    mov 0x4347,d2
    bra action_open
action:
    mov 0x4344,d2
action_open:
    mov 44,d0
    call SID_GET,[],4
    cmp 0,d0
    bne action_done
    /* Return the editor request through the shooting application's packet. */
    mov 0x5704,d0
    mov d0,(192,a3)
    mov 217,d0
    mov d0,(32,a3)
    mov d2,(36,a3)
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

    .balign 4
data_start:
variation_indices:
    .byte 1,0,4,0,2,3,9,5,0,6,7,8,10,11,12,0
