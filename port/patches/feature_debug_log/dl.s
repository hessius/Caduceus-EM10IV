/* E140 opt-in debug log on the card (issue #197), spec: port/docs/v0.5.4_debug_log.md.
 * With an empty EM10MOD/DEBUG.TXT on the card: ring of 16-byte entries in a heap block (pointer at P+44),
 * written to EM10MOD/CADLOG.TXT from the battery task. Code in the Section 1 extension, read-only at runtime.
 * AM33: never `clr aN`; `call` writes (0,sp) and clobbers MDR.
 */
.equ DL_SIZE,     4608
.equ DL_MAGIC,    0x31474c44     /* 'DLG1' */
.equ P_DL,        44             /* u32 in sd_loader's P: 0 not looked yet, 1 no DEBUG.TXT, else block */

.equ EV_LOOKS,    1

.am33_2
.text
.global _start
.global dl_emit
.global dl_arm
.global dl_looks
.global dl_data

_start:
/* dl_emit: call dl_emit,[d2,d3,a2,a3],24: d0 = code | a << 16 (bit 7 = warning), d1 = us, a0 = b.
   Uses d0 d1 a0 a1, flags, MDR. Tasks and interrupts on CPU0; another CPU only counts a drop. */
dl_emit:
    movhu (E140_P_HANDLE),d2
    cmp  0,d2
    beq  9f
    asl  7,d2
    mov  E140_P_BASE,a1
    add  d2,a1
    mov  (P_DL,a1),d2
    cmp  2,d2
    bcs  9f
    mov  d2,a2
    mov  (0x8050),d2             /* CPU number */
    exthu d2
    cmp  0,d2
    bne  8f
    mov  psw,d2
    mov  d2,(4,sp)
    and  0xf7ff,psw              /* interrupts off */
    nop
    nop
    mov  (4,a2),d2
    mov  d2,d3
    inc  d3
    mov  d3,(4,a2)
    and  255,d2
    asl  4,d2
    mov  a2,a1
    add  256,a1
    add  d2,a1
    mov  (E140_TIMER_US),d2
    mov  0x3fffffff,d3
    sub  d2,d3
    mov  d3,(0,a1)
    mov  d1,(4,a1)
    mov  d0,(8,a1)
    mov  a0,(12,a1)
    mov  d0,d2                   /* count and longest, by code */
    and  15,d2
    asl  3,d2
    mov  a2,a3
    add  64,a3
    add  d2,a3
    mov  (0,a3),d2
    inc  d2
    mov  d2,(0,a3)
    mov  (4,a3),d2
    cmp  d2,d1
    bls  2f
    mov  d1,(4,a3)
2:  btst 0x80,d0
    beq  3f
    mov  (24,a2),d2
    mov  d2,d3
    inc  d3
    mov  d3,(24,a2)
    cmp  16,d2
    bcc  3f
    asl  4,d2
    mov  a2,a3
    add  4352,a3
    add  d2,a3
    mov  (0,a1),d3
    mov  d3,(0,a3)
    mov  d1,(4,a3)
    mov  d0,(8,a3)
    mov  a0,(12,a3)
3:  mov  (4,sp),d2
    mov  d2,psw
9:  ret  [d2,d3,a2,a3],24
8:  mov  (28,a2),d2
    inc  d2
    mov  d2,(28,a2)
    ret  [d2,d3,a2,a3],24

/* dl_arm: call dl_arm,[d2,d3,a2,a3],36, a0 = P, UI task. One DEBUG.TXT probe per start. */
dl_arm:
    mov  a0,a2
    mov  (P_DL,a2),d0
    cmp  0,d0
    bne  9f
    mov  dl_path_debug,a0
    mov  dl_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  8f
    call E140_FCLOSE,[d2,a2,a3],16
    mov  DL_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  8f
    mov  a0,a1
    mov  DL_SIZE/4,d1
    mov  0,d0
1:  mov  d0,(a1)
    inc4 a1
    add  -1,d1
    bne  1b
    mov  DL_MAGIC,d0
    mov  d0,(0,a0)
    mov  a0,(P_DL,a2)            /* pointer last */
    ret  [d2,d3,a2,a3],36
8:  mov  1,d0
    mov  d0,(P_DL,a2)
9:  ret  [d2,d3,a2,a3],36

/* dl_looks: replaces `call looks_load,[d2,d3,a2,a3],36` in sd_gate (a0 = P). */
dl_looks:
    mov  a0,a3
    call dl_arm,[d2,d3,a2,a3],36
    mov  (E140_TIMER_US),d2
    mov  a3,a0
    call E140_LOOKS_LOAD,[d2,d3,a2,a3],36
    mov  (E140_TIMER_US),d0
    sub  d0,d2                   /* down counter: start - end */
    and  0x3fffffff,d2
    movbu (7,a3),d0              /* tries */
    asl  8,d0
    movbu (6,a3),d1              /* state */
    or   d1,d0
    asl  16,d0
    or   EV_LOOKS,d0
    cmp  0xff,d1
    bne  1f
    or   0x80,d0
1:  mov  d2,d1
    mov  (12,a3),a0              /* looks meta */
    call dl_emit,[d2,d3,a2,a3],24
    ret  [d2,d3,a2,a3],36

.balign 4
dl_data:
dl_path_debug:
    .asciz "C:\\EM10MOD\\DEBUG.TXT"
dl_rb:
    .asciz "rb"
.balign 4
