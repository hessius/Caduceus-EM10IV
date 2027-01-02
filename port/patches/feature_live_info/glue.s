/* feature_live_info - the calls of live_info.c whose arguments go in other registers (C: d0, d1, then (12,sp); callers leave
 * (4..11,sp) to callees). */

    .text
_li_prop:                           /* property, element */
    mov  0,a0
    add  -4,sp
    call E140_PROP_GETTER,[d2,d3],12
    ret  [],4
_li_lens:                           /* the lens record of the lens on the camera, 0 = none */
    clr  d0
    add  -4,sp
    call E140_LENS_RECORD,[d2],8
    mov  a0,d0
    ret  [],4
_li_focal:                          /* mm */
    add  -4,sp
    call E140_FOCAL,[],4
    exthu d0
    ret  [],4
_li_time:                           /* microseconds, 30 bits */
    add  -4,sp
    call E140_TIME,[],4
    ret  [],4
_li_rect:                           /* gc, {u16 x0, y0, x1, y1}, color */
    mov  d0,a0
    mov  d1,a1
    mov  (12,sp),d0
    add  -4,sp
    call FILL_RECT,[d2,d3,a2,a3],48
    ret  [],4

/* Hook @ 0x606884a6 (5 B), the autofocus's only call of its evaluation: the stock call, then li_scan reads the numbers. The code
 * behind it loads d0, d1, a0 and a1 before it uses them. */
_li_hook:
    call E140_AF_EVALUATE,[d2,d3,a2,a3],104
    add  -12,sp
    call _li_scan,[],0
    add  12,sp
    jmp  E140_AF_RESUME

/* Hook @ 0x606bba69 (6 B), the autofocus's task has a message: its number in (52,sp), its parameter in (56,sp). The stock code
 * behind it uses d1 only and loads everything else. */
_li_hook_before:
    mov  (52,sp),d0
    add  -12,sp
    call _li_before,[],0
    add  12,sp
    mov  (52,sp),d1
    jmp  E140_MSG_RESUME
/* Hook @ 0x606bbf3f (6 B), the message is done; the sender waits for the answer that follows. */
_li_hook_after:
    mov  (52,sp),d0
    mov  (56,sp),d1
    add  -12,sp
    call _li_after,[],0
    add  12,sp
    mov  (44,sp),d0
    cmp  0,d0
    beq  1f
    jmp  E140_MSG_ANSWER
1:  jmp  E140_MSG_NO_ANSWER

_li_af_start:
    mov  0,a0
    add  -4,sp
    call E140_AF_START,[d2,d3,a2,a3],136
    ret  [],4
_li_af_stop:
    add  -4,sp
    call E140_AF_STOP,[d2,d3,a2,a3],28
    ret  [],4
_li_af_magnified:
    add  -4,sp
    call E140_MAGNIFIED,[],4
    ret  [],4
_li_af_send:                        /* a message {answer to, -, number, parameter} to the autofocus's task, no answer, no waiting.
                                     * It stays in the state block: a queue on the other processor wants uncached memory. */
    add  -16,sp
    mov  _LI+48,a0
    mov  d0,(8,a0)
    mov  d1,(12,a0)
    clr  d0
    mov  d0,(a0)
    mov  d0,(4,a0)
    mov  a0,(8,sp)                  /* {address, bytes} */
    mov  16,d0
    mov  d0,(12,sp)
    mov  sp,a0
    add  8,a0
    movhu (E140_AF_QUEUE),d0
    exth d0
    clr  d1                         /* full: give up */
    call E140_QUEUE_SEND,[d2,d3,a2,a3],48
    ret  [],16
