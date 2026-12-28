/* Route CUSTOM7 through the stock configurable-button dispatcher. */
.am33_2
.text
.global _start, data_start, shortcut_rows, shortcut_label
_start:
    mov (a1),d0
    cmp 0x0100008a,d0
    bne shortcut_stock
    movm [a2,a3],(sp)
    add -4,sp
    mov a0,a2
    mov a1,a3
    mov 571,d0
    call SID_GET,[],4
    cmp 3200,d0
    beq shortcut_default
    cmp 0x4345,d0
    beq shortcut_default
    mov a2,a0
    mov a3,a1
    mov GENERIC_KEY,a2
    calls (a2)
    ret [a2,a3],12
shortcut_default:
    mov a2,a0
    mov a3,a1
    add 4,sp
    movm (sp),[a2,a3]
shortcut_stock:
    movm [d2,d3,a2,a3],(sp)
    add -388,sp
    mov a0,(4,sp)
    jmp NATIVE_RESUME

    .balign 4
data_start:
shortcut_rows:
    .hword 47,49,48,571
shortcut_label:
    .asciz "Shortcut"
