/* feature_play: press the camera's keys from a card script (issue 199, port/docs/v0.5.4_key_press.md section 5).
 *
 * pl_start_stub  task context (sd_loader chain, a0 = a3 = P): reads C:\EM10MOD\PLAY.TXT once per boot.
 * pl_tick        INTERRUPT context (one-shot timer, a0 = Q). No malloc, file, wait or debug print.
 *
 * P+253 (sd_loader block, otherwise unused; zeroed with P): 0 unprobed, 1 nothing more this boot, 2 playing.
 * E140_PL_PTR (4 B .bss): Q, read only when P+253 == 2.
 * Q (1,024 B heap): +0 u8 result (0 = running), +1 u8 held (1 S1, 2 S2, 4 key), +2 u16 key, +4 u16 step, +6 u16 steps,
 *   +8 u16 ms left, +10 u16 last timer ms, +12 u8 phase (1 = key release due, 2 = stopping), +13 u8 stop reason,
 *   +16 steps[48] {u8 op, u8 0, u16 code, u16 t1, u16 t2}, +400 u32 P, +404 u16 seen[48] (CA state when the step ran;
 *   0 = not run, 0xffff = no state).
 * Steps: K code hold gap, D code +/-, S code, U code, W ms, A state ms (wait for a CA state), X state (check it now),
 *   L n (marker: only its state is recorded, the Mac maps n to a text). +12 phase 3 = waiting in an A step.
 * Results: 1 done, 2 interrupted, 3 screen not allowed, 4 no timer, 5 key call refused, 6 A timed out, 7 X failed.
 * RESULT.TXT: "CADUCEUS PLAY RESULT rr STEP ss", one "nn ssss" line per step that ran, "END".
 * Never `clr aN`; never write into the loaded firmware image.
 */
.equ P_LGON,    28
.equ P_STATE,   253

.equ Q_DONE,    0
.equ Q_HELD,    1
.equ Q_KEY,     2
.equ Q_POS,     4
.equ Q_N,       6
.equ Q_REMAIN,  8
.equ Q_LAST,    10
.equ Q_PHASE,   12
.equ Q_WHY,     13
.equ Q_STEPS,   16
.equ Q_P,       400
.equ Q_SEEN,    404
.equ OUT_MAX,   512
.equ Q_SIZE,    1024
.equ TMP_SIZE,  2048
.equ FILE_MAX,  1024
.equ MAX_STEPS, 48

.equ HOLD_MIN,  100
.equ GAP_MIN,   200
.equ GAP_PRESS, 200                 /* after S, U and a dial step */
.equ STOP_GAP,  100                 /* between the releases of a stop */

.equ L_P,       16
.equ L_FP,      20
.equ L_BUF,     24
.equ L_Q,       28
.equ L_LEN,     32

.am33_2
.text
.global _start
.global pl_start_stub
.global pl_tick
.global pl_data

_start:
pl_start_stub:
    call pl_start,[d2,d3,a2,a3],56
    mov  a3,a0
    jmp  E140_PL_NEXT

/* ------------------------------------------------------------------ start step (task context), a0 = P */
pl_start:
    add  -40,sp
    cmp  0,a0
    beq  .Ls_ret
    mov  a0,(L_P,sp)
    movbu (P_STATE,a0),d0
    cmp  2,d0
    beq  .Ls_result
    cmp  0,d0
    bne  .Ls_ret
    mov  1,d0
    movbu d0,(P_STATE,a0)           /* one look per boot, set before any I/O */
    mov  s_path,a0
    mov  s_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Ls_ret                    /* no PLAY.TXT: nothing more this boot */
    mov  a0,(L_FP,sp)
    mov  TMP_SIZE,d0
    call E140_MALLOC,[],4
    mov  a0,(L_BUF,sp)
    cmp  0,a0
    beq  .Ls_close
    mov  1,d0
    mov  FILE_MAX+1,d1
    mov  (L_FP,sp),a1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  d0,(L_LEN,sp)
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (L_LEN,sp),d0
    cmp  0,d0
    beq  .Ls_free_buf
    cmp  FILE_MAX,d0
    bhi  .Ls_free_buf
    mov  (L_BUF,sp),a0
    add  d0,a0
    clr  d1
    movbu d1,(a0)
    mov  Q_SIZE,d0
    call E140_MALLOC,[],4
    mov  a0,(L_Q,sp)
    cmp  0,a0
    beq  .Ls_free_buf
    mov  Q_SIZE,d1
    clr  d0
1:  mov  d0,(a0)
    add  4,a0
    add  -4,d1
    bne  1b

    /* ---- parse: a2 = text, a3 = step, d2 = step count, d3 = S1/S2 held ---- */
    mov  (L_BUF,sp),a2
    mov  (L_Q,sp),a3
    add  Q_STEPS,a3
    clr  d2
    clr  d3
    mov  s_magic,a0
    call pp_lit,[],4
    cmp  0,d0
    beq  .Ls_bad
    call pp_eol,[],4
    cmp  0,d0
    beq  .Ls_bad
.Ls_line:
    mov  s_end,a0
    call pp_lit,[],4
    cmp  0,d0
    bne  .Ls_end
    cmp  MAX_STEPS,d2
    bcc  .Ls_bad
    movbu (a2),d0
    inc  a2
    movbu d0,(0,a3)                 /* op letter */
    call pp_sp,[],4
    cmp  0,d0
    beq  .Ls_bad
    movbu (0,a3),d0
    cmp  87,d0                      /* 'W' */
    beq  .Ls_w
    cmp  75,d0                      /* 'K' */
    beq  .Ls_code
    cmp  68,d0                      /* 'D' */
    beq  .Ls_code
    cmp  83,d0                      /* 'S' */
    beq  .Ls_code
    cmp  65,d0                      /* 'A' */
    beq  .Ls_a
    cmp  88,d0                      /* 'X' */
    beq  .Ls_x
    cmp  76,d0                      /* 'L' */
    beq  .Ls_x
    cmp  85,d0                      /* 'U' */
    bne  .Ls_bad
.Ls_code:
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    movhu d0,(2,a3)
    movbu (0,a3),d1
    cmp  68,d1
    beq  .Ls_d
    cmp  75,d1
    beq  .Ls_k
    /* S / U: shutter only, and in order (S2 only while S1 is held) */
    cmp  0x100,d0
    beq  .Ls_su_s1
    cmp  0x101,d0
    bne  .Ls_bad
    btst 1,d3
    beq  .Ls_bad
    cmp  83,d1
    beq  .Ls_s2_press
    btst 2,d3
    beq  .Ls_bad
    and  1,d3
    bra  .Ls_next
.Ls_s2_press:
    btst 2,d3
    bne  .Ls_bad
    or   2,d3
    bra  .Ls_next
.Ls_su_s1:
    cmp  83,d1
    beq  .Ls_s1_press
    cmp  1,d3                       /* release S1: held, and S2 up */
    bne  .Ls_bad
    clr  d3
    bra  .Ls_next
.Ls_s1_press:
    btst 1,d3
    bne  .Ls_bad
    or   1,d3
    bra  .Ls_next
.Ls_k:
    call pp_allowed,[],4
    cmp  0,d0
    beq  .Ls_bad
    movhu (2,a3),d0
    cmp  0x100,d0
    bne  1f
    btst 1,d3
    bne  .Ls_bad
1:  cmp  0x101,d0
    bne  2f
    cmp  1,d3
    bne  .Ls_bad
2:  call pp_sp,[],4
    cmp  0,d0
    beq  .Ls_bad
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    cmp  HOLD_MIN,d0
    bcs  .Ls_bad
    movhu d0,(4,a3)
    call pp_sp,[],4
    cmp  0,d0
    beq  .Ls_bad
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    cmp  GAP_MIN,d0
    bcs  .Ls_bad
    movhu d0,(6,a3)
    bra  .Ls_next
.Ls_d:
    cmp  0x1902,d0
    beq  1f
    cmp  0x1903,d0
    bne  .Ls_bad
1:  call pp_sp,[],4
    cmp  0,d0
    beq  .Ls_bad
    movbu (a2),d0
    inc  a2
    mov  1,d1
    cmp  43,d0                      /* '+' */
    beq  2f
    cmp  45,d0                      /* '-' */
    bne  .Ls_bad
    mov  0xffff,d1
2:  movhu d1,(4,a3)
    bra  .Ls_next
.Ls_a:                              /* state (not 0, not 0xffff), time limit */
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    cmp  0,d0
    beq  .Ls_bad
    movhu d0,(2,a3)
    call pp_sp,[],4
    cmp  0,d0
    beq  .Ls_bad
    bra  .Ls_w
.Ls_x:
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    movhu d0,(2,a3)
    bra  .Ls_next
.Ls_w:
    call pp_hex4,[],4
    cmp  -1,d0
    beq  .Ls_bad
    movhu d0,(4,a3)
.Ls_next:
    call pp_eol,[],4
    cmp  0,d0
    beq  .Ls_bad
    inc  d2
    add  8,a3
    bra  .Ls_line

.Ls_end:
    call pp_eol,[],4                /* optional after END */
    mov  (L_BUF,sp),a0
    mov  (L_LEN,sp),d0
    add  d0,a0
    mov  a0,d0
    mov  a2,d1
    cmp  d0,d1
    bne  .Ls_bad                    /* anything after END (or a 0 byte before it) */
    mov  (L_Q,sp),a0
    movhu d2,(Q_N,a0)
    mov  (L_P,sp),d0
    mov  d0,(Q_P,a0)

    /* ---- before the first press: spoil the file, so that no crash or restart can play it again ---- */
    mov  (L_BUF,sp),a0
    mov  35,d0                      /* '#' */
    movbu d0,(a0)
    mov  s_path,a0
    mov  s_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Ls_bad
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  (L_BUF,sp),a0
    mov  1,d0
    mov  (L_LEN,sp),d1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  d0,d2
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (L_LEN,sp),d0
    cmp  d0,d2
    bne  .Ls_bad
    mov  s_path,a0                  /* read it back */
    mov  s_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Ls_bad
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  (L_BUF,sp),a0
    clr  d0
    movbu d0,(a0)
    mov  1,d0
    mov  1,d1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (L_BUF,sp),a0
    movbu (a0),d0
    cmp  35,d0
    bne  .Ls_bad

    mov  (L_Q,sp),d0
    mov  d0,(E140_PL_PTR)
    mov  (L_P,sp),a0
    mov  2,d0
    movbu d0,(P_STATE,a0)
    mov  2,d0
    mov  3000,d1
    mov  pl_tick,a0
    mov  (L_Q,sp),a1
    call E140_TIMER,[d2],8
    exthu d0
    cmp  0,d0
    bne  .Ls_free_buf
    mov  (L_P,sp),a0
    mov  1,d0
    movbu d0,(P_STATE,a0)
.Ls_bad:
    mov  (L_Q,sp),a0
    call E140_FREE,[],4
.Ls_free_buf:
    mov  (L_BUF,sp),a0
    call E140_FREE,[],4
.Ls_ret:
    add  40,sp
    ret  [d2,d3,a2,a3],56
.Ls_close:
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    bra  .Ls_ret

/* ---- later pass: the player has finished -> C:\EM10MOD\RESULT.TXT ---- */
.Ls_result:
    mov  (E140_PL_PTR),a0
    cmp  0,a0
    beq  .Ls_ret
    movbu (Q_DONE,a0),d0
    cmp  0,d0
    beq  .Ls_ret
    mov  a0,(L_Q,sp)
    mov  (L_P,sp),a0
    mov  1,d0
    movbu d0,(P_STATE,a0)
    mov  OUT_MAX,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Ls_ret
    mov  a0,(L_BUF,sp)
    mov  a0,a2
    mov  s_result,a0
    call pp_puts,[],4
    mov  (L_Q,sp),a0
    movbu (Q_DONE,a0),d0
    call pp_hex2,[],4
    mov  s_step,a0
    call pp_puts,[],4
    mov  (L_Q,sp),a0
    movhu (Q_POS,a0),d0
    call pp_hex2,[],4
    mov  s_eol,a0
    call pp_puts,[],4
    clr  d2                         /* one line per step that ran */
.Ls_seen:
    mov  (L_Q,sp),a3
    movhu (Q_N,a3),d0
    cmp  d0,d2
    bcc  .Ls_seen_end
    mov  d2,d0
    add  d0,d0
    add  Q_SEEN,d0
    add  d0,a3
    movhu (a3),d3
    cmp  0,d3
    beq  .Ls_seen_end
    mov  d2,d0
    call pp_hex2,[],4
    mov  32,d0
    movbu d0,(a2)
    inc  a2
    mov  d3,d0
    lsr  8,d0
    call pp_hex2,[],4
    mov  d3,d0
    call pp_hex2,[],4
    mov  s_eol,a0
    call pp_puts,[],4
    inc  d2
    bra  .Ls_seen
.Ls_seen_end:
    mov  s_done,a0
    call pp_puts,[],4
    mov  a2,d0
    mov  (L_BUF,sp),d1
    sub  d1,d0
    mov  d0,(L_LEN,sp)
    mov  s_resfile,a0
    mov  s_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Ls_free_buf
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  (L_BUF,sp),a0
    mov  1,d0
    mov  (L_LEN,sp),d1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    bra  .Ls_free_buf

/* ---- text helpers: a2 = cursor; clobber d0, d1, a0, a1 ---- */
pp_lit:                             /* a0 = asciz -> d0 = 1 and a2 past it, else 0 and a2 unchanged */
    mov  a2,a1
1:  movbu (a0),d0
    cmp  0,d0
    beq  2f
    movbu (a1),d1
    cmp  d0,d1
    bne  3f
    inc  a0
    inc  a1
    bra  1b
2:  mov  a1,a2
    mov  1,d0
    ret  [],4
3:  clr  d0
    ret  [],4

pp_eol:                             /* CR LF or LF */
    movbu (a2),d0
    cmp  13,d0
    bne  1f
    inc  a2
    movbu (a2),d0
1:  cmp  10,d0
    bne  2f
    inc  a2
    mov  1,d0
    ret  [],4
2:  clr  d0
    ret  [],4

pp_sp:
    movbu (a2),d0
    cmp  32,d0
    bne  1f
    inc  a2
    mov  1,d0
    ret  [],4
1:  clr  d0
    ret  [],4

pp_hex4:                            /* exactly 4 hex digits -> d0, else -1 */
    clr  d0
    mov  4,a1
1:  movbu (a2),d1
    cmp  97,d1
    bcs  2f
    add  -32,d1
2:  add  -48,d1
    cmp  10,d1
    bcs  3f
    add  -17,d1
    cmp  6,d1
    bcc  4f
    add  10,d1
3:  asl  4,d0
    or   d1,d0
    inc  a2
    add  -1,a1
    cmp  0,a1
    bne  1b
    ret  [],4
4:  mov  -1,d0
    ret  [],4

pp_allowed:                         /* d0 = key code -> d0 = 1 allowed, else 0 */
    mov  s_keys,a0
1:  movhu (a0),d1
    cmp  0,d1
    beq  2f
    add  2,a0
    cmp  d0,d1
    bne  1b
    mov  1,d0
    ret  [],4
2:  clr  d0
    ret  [],4

pp_puts:                            /* a0 = asciz -> a2 */
1:  movbu (a0),d0
    cmp  0,d0
    beq  2f
    movbu d0,(a2)
    inc  a0
    inc  a2
    bra  1b
2:  ret  [],4

pp_hex2:                            /* low byte of d0 -> a2 */
    mov  d0,d1
    lsr  4,d0
    and  15,d0
    cmp  10,d0
    bcs  1f
    add  39,d0
1:  add  48,d0
    movbu d0,(a2)
    inc  a2
    mov  d1,d0
    and  15,d0
    cmp  10,d0
    bcs  2f
    add  39,d0
2:  add  48,d0
    movbu d0,(a2)
    inc  a2
    ret  [],4

/* ------------------------------------------------------------------ player (INTERRUPT context), a0 = Q */
pl_tick:
    movm [d2,d3,a2,a3],(sp)
    add  -16,sp                     /* (0..15,sp) for the calls below */
    mov  a0,a2
    movbu (Q_DONE,a2),d0
    cmp  0,d0
    bne  .Lt_ret
    movbu (Q_PHASE,a2),d0
    cmp  2,d0
    beq  .Lt_stopping
    movhu (Q_REMAIN,a2),d0
    movhu (Q_LAST,a2),d1
    cmp  d1,d0
    bhi  1f
    mov  d1,d0
1:  sub  d1,d0
    movhu d0,(Q_REMAIN,a2)

    /* every tick: what is held must be exactly what we hold */
    mov  s_keys,a3
.Lt_poll:
    movhu (a3),d2
    cmp  0,d2
    beq  .Lt_polled
    clr  d3                         /* d3 = 1: this one is ours */
    movbu (Q_HELD,a2),d0
    cmp  0x100,d2
    bne  1f
    btst 1,d0
    beq  1f
    mov  1,d3
1:  cmp  0x101,d2
    bne  2f
    btst 2,d0
    beq  2f
    mov  1,d3
2:  btst 4,d0
    beq  3f
    movhu (Q_KEY,a2),d1
    cmp  d1,d2
    bne  3f
    mov  1,d3
3:  mov  d2,d0
    or   0x02000000,d0
    call E140_UIIN_STATE,[d2,d3,a2,a3],24
    cmp  0,d0                       /* 0 = held */
    beq  4f
    cmp  0,d3
    bne  .Lt_interrupted            /* ours reads released */
    bra  5f
4:  cmp  0,d3
    beq  .Lt_interrupted            /* held, and not by us */
5:  add  2,a3
    bra  .Lt_poll
.Lt_interrupted:
    mov  2,d0
    bra  .Lt_stop

.Lt_polled:
    movhu (Q_POS,a2),d0
    asl  3,d0
    add  Q_STEPS,d0
    mov  a2,a3
    add  d0,a3                      /* a3 = step */
    movbu (Q_PHASE,a2),d0
    cmp  3,d0
    beq  .Lt_await                  /* looks at the state on every tick */
    movhu (Q_REMAIN,a2),d0
    cmp  0,d0
    bne  .Lt_arm
    movbu (Q_PHASE,a2),d0
    cmp  1,d0
    bne  .Lt_next
    /* release the key of a K step */
    movbu (Q_HELD,a2),d0
    and  3,d0
    movbu d0,(Q_HELD,a2)
    clr  d0
    movbu d0,(Q_PHASE,a2)
    movhu (6,a3),d0
    movhu d0,(Q_REMAIN,a2)
    movhu (Q_KEY,a2),d0
    or   0x02000000,d0
    mov  1,d1
    call E140_UIIN_SET,[d2,d3,a2,a3],48
    bra  .Lt_advance

.Lt_next:
    movhu (Q_POS,a2),d0
    movhu (Q_N,a2),d1
    cmp  d1,d0
    bcs  1f
    mov  1,d0
    bra  .Lt_stop                   /* end of script */
1:  call pl_note,[],4              /* d0 = CA state, noted for RESULT.TXT */
    movbu (0,a3),d1
    cmp  65,d1                      /* 'A' */
    bne  5f
    mov  3,d0
    movbu d0,(Q_PHASE,a2)
    movhu (4,a3),d0
    movhu d0,(Q_REMAIN,a2)
    bra  .Lt_await
5:  cmp  88,d1                      /* 'X' */
    bne  6f
    movhu (2,a3),d1
    cmp  d1,d0
    beq  .Lt_advance
    mov  7,d0
    bra  .Lt_stop
6:  cmp  76,d1                      /* 'L' */
    beq  .Lt_advance
    cmp  87,d1                      /* 'W' */
    bne  2f
    movhu (4,a3),d0
    movhu d0,(Q_REMAIN,a2)
    bra  .Lt_advance
2:  movbu (0,a3),d0
    cmp  85,d0                      /* 'U' */
    beq  .Lt_up
    /* a press or a dial step: only on a known screen */
    call pl_state,[],4
    movhu (2,a3),d1
    cmp  0x5701,d0
    bne  3f
    cmp  4,d1                       /* OK in the menu: format and reset live there */
    beq  .Lt_screen
3:  mov  s_screens,a0
4:  movhu (a0),d1
    cmp  0,d1
    beq  .Lt_screen
    add  2,a0
    cmp  d0,d1
    bne  4b
    movbu (0,a3),d0
    cmp  68,d0                      /* 'D' */
    beq  .Lt_dial
    cmp  83,d0                      /* 'S' */
    beq  .Lt_down

    /* K: press, release after the hold */
    movhu (2,a3),d0
    movhu d0,(Q_KEY,a2)
    movbu (Q_HELD,a2),d1
    or   4,d1
    movbu d1,(Q_HELD,a2)
    mov  1,d1
    movbu d1,(Q_PHASE,a2)
    movhu (4,a3),d1
    movhu d1,(Q_REMAIN,a2)
    or   0x02000000,d0
    clr  d1
    call E140_UIIN_SET,[d2,d3,a2,a3],48
    cmp  0,d0
    bne  .Lt_refused
    bra  .Lt_arm

.Lt_await:                          /* A: until the state is there or the time is up */
    call pl_note,[],4
    movhu (2,a3),d1
    cmp  d1,d0
    beq  1f
    movhu (Q_REMAIN,a2),d1
    cmp  0,d1
    bne  .Lt_arm
    mov  6,d0
    bra  .Lt_stop
1:  clr  d0
    movbu d0,(Q_PHASE,a2)
    movhu d0,(Q_REMAIN,a2)
    bra  .Lt_advance

.Lt_down:                           /* S: d1 = held bit of the code */
    movhu (2,a3),d0
    mov  d0,d1
    and  1,d1
    inc  d1
    movbu (Q_HELD,a2),d3
    or   d3,d1
    movbu d1,(Q_HELD,a2)
    mov  GAP_PRESS,d1
    movhu d1,(Q_REMAIN,a2)
    or   0x02000000,d0
    clr  d1
    call E140_UIIN_SET,[d2,d3,a2,a3],48
    cmp  0,d0
    bne  .Lt_refused
    bra  .Lt_advance

.Lt_up:
    movhu (2,a3),d0
    mov  d0,d1
    and  1,d1
    inc  d1                         /* 1 = S1, 2 = S2 */
    mov  7,d3
    xor  d1,d3
    movbu (Q_HELD,a2),d1
    and  d3,d1
    movbu d1,(Q_HELD,a2)
    mov  GAP_PRESS,d1
    movhu d1,(Q_REMAIN,a2)
    or   0x02000000,d0
    mov  1,d1
    call E140_UIIN_SET,[d2,d3,a2,a3],48
    bra  .Lt_advance

.Lt_dial:
    mov  GAP_PRESS,d0
    movhu d0,(Q_REMAIN,a2)
    movhu (2,a3),d0
    or   0x02030000,d0
    movhu (4,a3),d1
    exth d1
    call E140_UIIN_DIAL,[d2,d3],16

.Lt_advance:
    movhu (Q_POS,a2),d0
    inc  d0
    movhu d0,(Q_POS,a2)

.Lt_arm:
    movhu (Q_REMAIN,a2),d1
    cmp  10,d1
    bcc  1f
    mov  10,d1
1:  cmp  50,d1
    bls  2f
    mov  50,d1
2:  movhu d1,(Q_LAST,a2)
.Lt_timer:
    mov  2,d0
    mov  pl_tick,a0
    mov  a2,a1
    call E140_TIMER,[d2],8
    exthu d0
    cmp  0,d0
    bne  .Lt_ret
1:  call pl_release,[],4            /* no timer: everything up now */
    cmp  0,d0
    bne  1b
    mov  4,d0
    movbu d0,(Q_WHY,a2)
    bra  .Lt_finish

.Lt_refused:
    mov  5,d0
    bra  .Lt_stop
.Lt_screen:
    mov  3,d0
.Lt_stop:                           /* d0 = reason: release S2, S1, then the key, one per tick */
    movbu d0,(Q_WHY,a2)
    mov  2,d0
    movbu d0,(Q_PHASE,a2)
.Lt_stopping:
    call pl_release,[],4
    cmp  0,d0
    beq  .Lt_finish
    mov  STOP_GAP,d1
    bra  .Lt_timer
.Lt_finish:
    movbu (Q_WHY,a2),d0
    movbu d0,(Q_DONE,a2)
    mov  (Q_P,a2),a0
    movbu (P_LGON,a0),d0
    cmp  2,d0                       /* sd_loader stops calling the gate: ask for one more pass (RESULT.TXT) */
    bne  .Lt_ret
    clr  d0
    movbu d0,(P_LGON,a0)
.Lt_ret:
    ret  [d2,d3,a2,a3],32           /* 16 saved + 16 for the calls: sp is not raised before it */

pl_release:                         /* a2 = Q: release one held key -> d0 = 1, nothing held -> 0 */
    add  -16,sp
    movbu (Q_HELD,a2),d1
    btst 2,d1
    beq  1f
    and  5,d1
    mov  0x02000101,d0
    bra  3f
1:  btst 1,d1
    beq  2f
    and  6,d1
    mov  0x02000100,d0
    bra  3f
2:  btst 4,d1
    beq  4f
    and  3,d1
    movhu (Q_KEY,a2),d0
    or   0x02000000,d0
3:  movbu d1,(Q_HELD,a2)
    mov  1,d1
    call E140_UIIN_SET,[d2,d3,a2,a3],48
    mov  1,d0
    add  16,sp
    ret  [],4
4:  clr  d0
    add  16,sp
    ret  [],4

pl_state:                           /* -> d0 = CA state, 0xffff if there is none; clobbers a0 */
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  1f
    mov  (76,a0),a0
    cmp  0,a0
    beq  1f
    movhu (172,a0),d0
    ret  [],4
1:  mov  0xffff,d0
    ret  [],4

pl_note:                            /* a2 = Q: seen[pos] = state -> d0 = state; clobbers d1, a0 */
    add  -16,sp
    call pl_state,[],4
    movhu (Q_POS,a2),d1
    add  d1,d1
    add  Q_SEEN,d1
    mov  a2,a0
    add  d1,a0
    movhu d0,(a0)
    add  16,sp
    ret  [],4

/* ---- read-only data ---- */
.balign 4
pl_data:
/* the only keys a script may press; all are also watched for a real press */
s_keys:    .short 0x1205, 0x89, 0x05, 0x06, 0x07, 0x08, 0x04, 0x87, 0x1208, 0x1209, 0x1224, 0x2302, 0x100, 0x101, 0
s_screens: .short 0x5100, 0x5600, 0x5701, 0x5704, 0x5800, 0x5911, 0x3000, 0
s_path:    .asciz "C:\\EM10MOD\\PLAY.TXT"
s_resfile: .asciz "C:\\EM10MOD\\RESULT.TXT"
s_rb:      .asciz "rb"
s_wb:      .asciz "wb"
s_magic:   .asciz "CADUCEUS PLAY 1"
s_end:     .asciz "END"
s_result:  .asciz "CADUCEUS PLAY RESULT "
s_step:    .asciz " STEP "
s_done:    .asciz "END\r\n"
s_eol:     .asciz "\r\n"
.balign 4
