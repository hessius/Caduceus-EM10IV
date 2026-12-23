/* feature_screenshot - the hook in the camera's key events and the calls of shot.c whose arguments go in other registers.
 * The other calls (E140_*) are made straight from shot.gen.s: see CALLS in patch.py. */

    .section .text.glue,"ax",@progbits
/* 0x602d70b4: d0 = key code of the event; (16,sp) = the event. The stock call answers 0 when the key is not for anybody. */
    .global sh_hook
sh_hook:
    call E140_KEY_FILTER,[d2],8
    exthu d0
    cmp  0,d0
    beq  2f
    movbu (SH_READY),d1             /* first event since the start: clear the state */
    cmp  0,d1
    bne  4f
    mov  _ST,a0
    mov  ST_WORDS,a1
3:  mov  d1,(a0)
    add  4,a0
    add  -1,a1
    cmp  0,a1
    bne  3b
    mov  1,d1
    movbu d1,(SH_READY)
4:  mov  d0,d1
    mov  (16,sp),d0
    add  -8,sp
    mov  d1,(4,sp)
    mov  _shot_key,a0
    calls (a0)
    mov  d0,d1
    mov  (4,sp),d0
    add  8,sp
    cmp  0,d1
    beq  2f
    clr  d0
2:  jmp  E140_KEY_RESUME

_fw_open:
    mov  d0,a0
    mov  d1,a1
    add  -4,sp
    call E140_FOPEN,[],4
    ret  [],4
_fw_close:
    mov  d0,a0
    add  -4,sp
    call E140_FCLOSE,[d2,a2,a3],16
    ret  [],4
_fw_write:                          /* buf, bytes, file */
    mov  d0,a0
    mov  (12,sp),a1
    mov  1,d0
    add  -4,sp
    call E140_FWRITE,[d2,d3,a2,a3],24
    ret  [],4
_fw_remove:
    mov  d0,a0
    add  -4,sp
    call E140_FREMOVE,[d2,a2,a3],24
    ret  [],4
_fw_mounted:                        /* 0x100 = file system there, 0x4000 = still being read */
    clr  d0
    add  -4,sp
    call E140_MEDIA_STATUS,[d2,a2],12
    and  0x4100,d0
    cmp  0x100,d0
    beq  1f
    clr  d0
1:  ret  [],4
_fw_prop:                           /* property, element */
    mov  0,a0
    add  -4,sp
    call E140_PROP_GETTER,[d2,d3],12
    ret  [],4
_fw_map:                            /* bus address -> where the CPU sees it now */
    mov  d0,a0
    add  -4,sp
    call E140_WINMAP,[d2,d3,a2,a3],28
    mov  a0,d0
    ret  [],4
_fw_block_get:                      /* picture pool 0 */
    mov  d0,a0
    clr  d0
    add  -4,sp
    call E140_BLOCK_GET,[d2,d3,a2,a3],48
    ret  [],4
_fw_task:                           /* stack, its size; name, entry, create and start, no argument, priority 55 */
    mov  d0,a0
    add  -16,sp
    mov  a0,(12,sp)
    mov  d1,(8,sp)
    mov  55,d0
    mov  d0,(4,sp)
    mov  sh_name,a0
    mov  sh_entry,a1
    mov  2,d0
    clr  d1
    call E140_TASK_CREATE,[d2,d3,a2,a3],56
    ret  [],16
sh_entry:
    add  -12,sp
    call _shot_task,[],0
1:  bra  1b

    .section .rodata
sh_name:
    .asciz "CADSHOT"
