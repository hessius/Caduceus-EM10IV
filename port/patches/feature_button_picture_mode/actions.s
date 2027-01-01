.am33_2
.text
.global _start, option_to_action, action_metadata, data_start, state_ptr, restore
_start:
option_to_action:
    cmp 0x4344,d0
    bcs option_stock
    cmp 0x4347,d0
    bhi option_stock
    cmp 0x4345,d0
    beq option_stock
    add -0x42f2,d0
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
    bcs metadata_stock
    cmp 85,d0
    bhi metadata_stock
    mov 11,d0
metadata_stock:
    mov 0,a1
    mov 0x60f2c380,d1
    jmp METADATA_RESUME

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

restore:
    call state_ptr,[],4
    cmp 0,a0
    beq restore_none
    movhu (256,a0),d2
    cmp 0,d2
    beq restore_none
    movhu (258,a0),d3
    cmp 0x836e,d2
    bne restore_apply
    clr d0
    movhu d0,(256,a0)
    /* The popup writes its selected index during teardown. Restore the
     * pending index before asking the shooting application to close. */
    cmp 10,d3
    bhi restore_done
    mov (0x61fc3920),a0
    cmp 0,a0
    beq restore_done
    mov (12,a0),d0
    cmp 0x19,d0
    bne restore_done
    mov (4,a0),a0
    cmp 0,a0
    beq restore_done
    mov (1160,a0),a0
    cmp 0,a0
    beq restore_done
    mov (a0),d0
    cmp 0x6113c3c4,d0
    bne restore_done
    movhu (88,a0),d0
    cmp 11,d0
    bne restore_done
    mov (100,a0),a1
    mov d3,d0
    asl2 d0
    mov (d0,a1),d0
    cmp d3,d0
    bne restore_done
    movhu d3,(90,a0)
    bra restore_done
restore_apply:
    clr d0
    movhu d0,(256,a0)
    btst 0x8000,d2
    beq restore_picture
    mov d3,d1
    mov d2,d0
    and 0x3fff,d0
    call SET,[d2,d3],12
    bra restore_done
restore_picture:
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

data_start:
    .balign 4
variation_sids:
    .hword 0,363,364,365,366,367,368,369,468,595,661,663,1454
