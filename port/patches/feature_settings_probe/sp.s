/* E140 opt-in camera probe for looks in camera memory (issue #198, port/docs/camera_memory_and_card_loader.md).
 * Keeps one marked 4 KiB block in the unused end of the camera's settings image M, which the firmware saves itself.
 * Never calls a save, never writes flash. Runs from dl_tick (battery task, once a second), only with DEBUG.TXT.
 * AM33: never `clr aN`; `call` writes (0,sp) and clobbers MDR.
 */
.equ SP_BLK,    E140_M_IMG + 0x30000
.equ SP_LEN,    4096
.equ SP_SCAN,   E140_M_IMG + 0x24400     /* end of the camera's own items */
.equ SP_END,    E140_M_IMG + 0x40000
.equ SP_MAGIC,  0x42505343               /* 'CSPB' */
.equ SP_STEP,   0x9e3779b1
.equ SP_UNC,    0x40000000               /* cached -> uncached view */
/* in the debug log's block: +56 state (0 not checked, 1 checked, 2 written), +57 status, +60 M's save counter at the last tick */
.equ EV_SETMEM, 12                       /* a = status 0 none / 1 kept / 2 damaged, b = power-ons counted before this one */
.equ EV_SETROOM,13                       /* a = words not zero outside our block, b = M's save counter */
.equ S_CNT, 16
.equ S_DL,  20

.am33_2
.text
.global _start
.global sp_tick

_start:
sp_tick:                                 /* call sp_tick,[d2,d3,a2,a3],40: a2 = debug log block */
    mov  a2,(S_DL,sp)
    movbu (56,a2),d0
    cmp  1,d0
    beq  .Lwrite
    bcc  .Lout                           /* 2: done for this power-on */

    /* first tick: is last time's block still there? */
    mov  SP_BLK,a0
    mov  0,d3                            /* status */
    mov  (4,a0),d2                       /* counter */
    mov  (0,a0),d0
    cmp  SP_MAGIC,d0
    bne  3f
    mov  1,d3
    mov  d2,d0
    mov  SP_BLK + 8,a1
    mov  SP_BLK + SP_LEN,a3
1:  add  SP_STEP,d0
    mov  (a1),d1
    cmp  d0,d1
    bne  2f
    inc4 a1
    cmp  a3,a1
    bne  1b
    bra  4f
2:  mov  2,d3
    bra  4f
3:  mov  0,d2
4:  mov  d2,(S_CNT,sp)
    movbu d3,(57,a2)
    mov  d3,d0
    asl  16,d0
    or   EV_SETMEM,d0
    mov  0,d1
    mov  d2,a0
    call E140_DL_EMIT,[d2,d3,a2,a3],24

    /* does the camera itself use the rest of the area? */
    mov  0,d3
    mov  SP_SCAN,a1
    mov  SP_END,a3
5:  mov  SP_BLK,a0
    cmp  a0,a1
    bne  6f
    mov  SP_BLK + SP_LEN,a1
6:  mov  (a1),d0
    cmp  0,d0
    beq  7f
    inc  d3
7:  inc4 a1
    cmp  a3,a1
    bne  5b
    mov  d3,d0
    asl  16,d0
    or   EV_SETROOM,d0
    mov  0,d1
    mov  (E140_M_IMG + 4),a0
    call E140_DL_EMIT,[d2,d3,a2,a3],24
    mov  (S_DL,sp),a2
    mov  (E140_M_IMG + 4),d0
    mov  d0,(60,a2)
    mov  1,d0
    movbu d0,(56,a2)
    bra  .Lout

    /* Write once. A save counts M's counter up before it sums and stores the image, so a counter that stood still for a
       whole tick means no save is under way; with interrupts off none can start in the middle. */
.Lwrite:
    mov  (E140_M_IMG + 4),d0
    mov  (60,a2),d1
    cmp  d0,d1
    beq  1f
    mov  d0,(60,a2)
    bra  .Lout
1:  mov  0,d2                            /* none or damaged: start again at 1 */
    movbu (57,a2),d0
    cmp  1,d0
    bne  2f
    mov  (SP_BLK + 4),d2
2:  inc  d2
    mov  psw,d3
    and  0xf7ff,psw                      /* interrupts off */
    nop
    nop
    mov  (E140_M_IMG + 4),d0
    mov  (60,a2),d1
    cmp  d0,d1
    bne  5f
    mov  SP_BLK,a0
    mov  SP_BLK + SP_UNC,a1
    mov  SP_BLK + SP_LEN,a3
    mov  SP_MAGIC,d0
    mov  d0,(a0)
    mov  d0,(a1)
    mov  d2,(4,a0)
    mov  d2,(4,a1)
    add  8,a0
    add  8,a1
    mov  d2,d0
3:  add  SP_STEP,d0
    mov  d0,(a0)
    mov  d0,(a1)
    inc4 a0
    inc4 a1
    cmp  a3,a0
    bne  3b
    mov  2,d0
    movbu d0,(56,a2)
5:  mov  d3,psw
.Lout:
    ret  [d2,d3,a2,a3],40
sp_end:
