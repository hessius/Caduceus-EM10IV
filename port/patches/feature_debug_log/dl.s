/* E140 opt-in debug log on the card (issue #197), spec: port/docs/v0.5.4_debug_log.md.
 * With an empty EM10MOD/DEBUG.TXT on the card: ring of 16-byte entries in a heap block (pointer at P+32),
 * written to EM10MOD/CADLOG.TXT from the battery task. Code in the Section 1 extension, read-only at runtime.
 * AM33: never `clr aN`; `call` writes (0,sp) and clobbers MDR.
 */
.equ DL_SIZE,     4608
.equ DL_MAGIC,    0x31474c44     /* 'DLG1' */
.equ P_DL,        32             /* u32 in sd_loader's P (old log's lg_count, dead under the flag; +44 is play_name's): 0 not looked yet, 1 no DEBUG.TXT, else block */

.equ EV_LOOKS,    1
.equ EV_CURVES,   2
.equ EV_TABLES,   3
.equ EV_GRAIN,    4
.equ EV_GRNJOB,   5
.equ EV_HALO,     6
.equ EV_GRNMEM,   7
.equ DL_JOB,      36             /* grain job pointer, then its start time at +40 */
.equ EV_LOOK,     8
.equ EV_WRITE,    11
.equ COPY_SIZE,   12288
.equ FB_SIZE,     2048
.equ FB_FLUSH,    1920
/* dl_tick locals; (0..12,sp) is left to callees */
.equ T_TIM,  16
.equ T_NOWUS,24
.equ T_NOWMS,28
.equ T_DL,   32
.equ T_FP,   36
.equ T_IDX,  40
.equ T_TOTAL,44
.equ T_BYTES,48
.equ T_END,  52

.am33_2
.text
.global _start
.global dl_emit
.global dl_arm
.global dl_looks
.global dl_tick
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

/* dl_tick: call dl_tick,[d2,d3,a2,a3],96 from the battery task, about once a second. */
dl_tick:
    movhu (E140_P_HANDLE),d0
    cmp  0,d0
    beq  .Lt_out
    asl  7,d0
    mov  E140_P_BASE,a0
    add  d0,a0
    mov  (P_DL,a0),d0
    cmp  2,d0
    bcs  .Lt_out
    mov  d0,a2                      /* a2 = DL */
    mov  d0,(T_DL,sp)
.if ENABLE_SETTINGS_PROBE
    call E140_SP_TICK,[d2,d3,a2,a3],40
.endif
    mov  (4,a2),d0                  /* total before the clocks: every entry below it is older than now */
    mov  d0,(T_TOTAL,sp)
    mov  sp,a0
    add  T_TIM,a0
    call E140_GET_TIM,[a2,a3],12
    cmp  0,d0
    bne  .Lt_out
    mov  (T_TIM,sp),d0
    mov  d0,(T_NOWMS,sp)
    mov  (E140_TIMER_US),d1
    mov  0x3fffffff,d0
    sub  d1,d0
    mov  d0,(T_NOWUS,sp)
    /* raw time -> OS ms, new entries */
    mov  (8,a2),d2
    mov  (T_TOTAL,sp),d3
    mov  d3,d0
    sub  d2,d0
    cmp  256,d0
    bls  1f
    mov  d3,d2
    add  -256,d2
1:  cmp  d3,d2
    beq  2f
    mov  d2,d0
    and  255,d0
    asl  4,d0
    add  256,d0
    mov  a2,a0
    add  d0,a0
    mov  (T_NOWUS,sp),d0
    mov  (T_NOWMS,sp),d1
    call dl_conv,[d2,d3],12
    inc  d2
    bra  1b
2:  mov  d3,(8,a2)
    /* and new warnings */
    movbu (52,a2),d2
    mov  (24,a2),d3
    cmp  16,d3
    bls  3f
    mov  16,d3
3:  cmp  d3,d2
    bcc  4f
    mov  d2,d0
    asl  4,d0
    add  4352,d0
    mov  a2,a0
    add  d0,a0
    mov  (T_NOWUS,sp),d0
    mov  (T_NOWMS,sp),d1
    call dl_conv,[d2,d3],12
    inc  d2
    bra  3b
4:  movbu d2,(52,a2)
    /* LOOK: look / WB by hand / ISO by hand changed (P+254) */
    movhu (E140_P_HANDLE),d0
    asl  7,d0
    mov  E140_P_BASE,a1
    add  d0,a1
    movbu (254,a1),d1
    movbu (44,a2),d0
    cmp  d0,d1
    beq  5f
    movbu d1,(44,a2)
    mov  (16,a1),a0
    mov  d1,d0
    asl  16,d0
    or   EV_LOOK,d0
    mov  0,d1
    call dl_emit,[d2,d3,a2,a3],24
5:  mov  (4,a2),d0                  /* quiet ticks and ticks since the last write */
    mov  (16,a2),d1
    mov  d0,(16,a2)
    mov  (20,a2),d2
    inc  d2
    cmp  d1,d0
    beq  6f
    mov  0,d2
6:  mov  d2,(20,a2)
    mov  (48,a2),d1
    inc  d1
    mov  d1,(48,a2)
    mov  (12,a2),a0                 /* 1: something new, quiet, not too often, not failing */
    mov  a0,d3
    cmp  d3,d0
    beq  .Lt_out
    cmp  3,d2
    bcs  .Lt_out
    cmp  10,d1
    bcs  .Lt_out
    movbu (33,a2),d0
    cmp  3,d0
    bcc  .Lt_out
    call E140_UC_DEV_STATE,[d2],8   /* 2: card mounted, no USB session */
    cmp  0,d0
    bne  .Lt_out
.if ENABLE_CHARGE_ON
    mov  (E140_USBCHG_STP),a0
    movbu (3462,a0),d0              /* not switching off */
    cmp  0,d0
    bne  .Lt_out
.endif
    movbu (E140_EN_VAL),d0          /* 3: not around an exposure */
    cmp  1,d0
    bne  .Lt_out
    mov  (E140_SUBAPP_MGR),a0       /* 4: a screen of the script player's list */
    cmp  0,a0
    beq  .Lt_out
    mov  (76,a0),a0
    cmp  0,a0
    beq  .Lt_out
    movhu (172,a0),d0
    cmp  0x5100,d0
    beq  7f
    cmp  0x5600,d0
    beq  7f
    cmp  0x5701,d0
    beq  7f
    cmp  0x5704,d0
    beq  7f
    cmp  0x5800,d0
    beq  7f
    cmp  0x5911,d0
    beq  7f
    cmp  0x3000,d0
    bne  .Lt_out
7:  mov  0x02000100,d0              /* 5: half and full press up */
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    cmp  0,d0
    beq  .Lt_out
    mov  0x02000101,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    cmp  0,d0
    beq  .Lt_out
    mov  dl_path_debug,a0           /* 6: DEBUG.TXT still there */
    mov  dl_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Lt_out
    call E140_FCLOSE,[d2,a2,a3],16

    movbu (32,a2),d0                /* first write of this start: keep the old log */
    cmp  0,d0
    bne  .Lt_write
    mov  1,d0
    movbu d0,(32,a2)
    mov  COPY_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Lt_write
    mov  a0,a3
    mov  dl_path_log,a0
    mov  dl_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  9f
    mov  a0,(T_FP,sp)
    mov  a0,a1
    mov  a3,a0
    mov  1,d0
    mov  COPY_SIZE,d1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  d0,(T_IDX,sp)
    mov  (T_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  dl_path_log1,a0
    mov  dl_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  9f
    mov  a0,(T_FP,sp)
    mov  a0,a1
    mov  a3,a0
    mov  1,d0
    mov  (T_IDX,sp),d1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  (T_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
9:  mov  a3,a0
    call E140_FREE,[],4

.Lt_write:
    mov  FB_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Lt_fail
    mov  a0,a2                      /* a2 = format buffer, a3 = cursor */
    mov  a0,a3
    mov  dl_path_log,a0
    mov  dl_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    bne  1f
    mov  a2,a0
    call E140_FREE,[],4
.Lt_fail:
    mov  (T_DL,sp),a2
    movbu (33,a2),d0
    inc  d0
    movbu d0,(33,a2)
    bra  .Lt_out
1:  mov  a0,(T_FP,sp)
    mov  0,d0
    mov  d0,(T_BYTES,sp)
    mov  dl_s_hdr,a0
    call dl_puts,[],4
    mov  (T_NOWMS,sp),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_warn,a0
    call dl_puts,[],4
    mov  (T_DL,sp),a1
    mov  (24,a1),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_eol,a0
    call dl_puts,[],4
    mov  0,d0                       /* warnings */
    mov  d0,(T_IDX,sp)
2:  mov  (T_DL,sp),a0
    mov  (24,a0),d1
    cmp  16,d1
    bls  3f
    mov  16,d1
3:  mov  (T_IDX,sp),d0
    cmp  d1,d0
    bcc  4f
    asl  4,d0
    add  4352,d0
    add  d0,a0
    call dl_line,[d2,d3,a2],20
    mov  (T_IDX,sp),d0
    inc  d0
    mov  d0,(T_IDX,sp)
    bra  2b
4:  mov  dl_s_sum,a0
    call dl_puts,[],4
    mov  0,d0                       /* count and longest by code */
    mov  d0,(T_IDX,sp)
5:  mov  (T_IDX,sp),d0
    mov  d0,d1
    asl  3,d1
    add  64,d1
    mov  (T_DL,sp),a0
    add  d1,a0
    mov  (0,a0),d1
    cmp  0,d1
    beq  6f
    mov  dl_s_ind,a0
    call dl_puts,[],4
    mov  (T_IDX,sp),d0
    call dl_name,[],4
    mov  dl_s_n,a0
    call dl_puts,[],4
    mov  (T_IDX,sp),d0
    asl  3,d0
    add  64,d0
    mov  (T_DL,sp),a0
    mov  (d0,a0),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_max,a0
    call dl_puts,[],4
    mov  (T_IDX,sp),d0
    asl  3,d0
    add  68,d0
    mov  (T_DL,sp),a0
    mov  (d0,a0),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_eol,a0
    call dl_puts,[],4
6:  mov  (T_IDX,sp),d0
    inc  d0
    mov  d0,(T_IDX,sp)
    cmp  16,d0
    bcs  5b
    mov  dl_s_ev,a0
    call dl_puts,[],4
    mov  (T_TOTAL,sp),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_cpu,a0
    call dl_puts,[],4
    mov  (T_DL,sp),a1
    mov  (28,a1),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_eol,a0
    call dl_puts,[],4
    mov  (T_TOTAL,sp),d0            /* events: the newest 256 */
    mov  d0,(T_END,sp)
    cmp  256,d0
    bls  7f
    add  -256,d0
    bra  8f
7:  mov  0,d0
8:  mov  d0,(T_IDX,sp)
9:  mov  (T_IDX,sp),d0
    mov  (T_END,sp),d1
    cmp  d1,d0
    beq  2f
    mov  a3,d1
    sub  a2,d1
    mov  d1,d0
    cmp  FB_FLUSH,d0
    bcs  1f
    mov  (T_BYTES,sp),d1
    add  d0,d1
    mov  d1,(T_BYTES,sp)
    mov  (T_FP,sp),a1
    call dl_flush,[d2],8
1:  mov  (T_IDX,sp),d0
    and  255,d0
    asl  4,d0
    add  256,d0
    mov  (T_DL,sp),a0
    add  d0,a0
    call dl_line,[d2,d3,a2],20
    mov  (T_IDX,sp),d0
    inc  d0
    mov  d0,(T_IDX,sp)
    bra  9b
2:  mov  dl_s_end,a0
    call dl_puts,[],4
    mov  a3,d0
    sub  a2,d0
    mov  (T_BYTES,sp),d1
    add  d0,d1
    mov  d1,(T_BYTES,sp)
    mov  (T_FP,sp),a1
    call dl_flush,[d2],8
    mov  (T_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  a2,a0
    call E140_FREE,[],4
    mov  (T_BYTES,sp),a0
    mov  EV_WRITE,d0
    mov  0,d1
    call dl_emit,[d2,d3,a2,a3],24
    mov  (T_DL,sp),a2
    mov  (4,a2),d0                  /* including the WRITE entry, or the log would write itself for ever */
    mov  d0,(12,a2)
    mov  0,d0
    mov  d0,(48,a2)
.Lt_out:
    ret  [d2,d3,a2,a3],96

/* dl_conv(a0 = entry, d0 = now us, d1 = now ms): raw counter -> OS ms, interrupts off */
dl_conv:
    mov  psw,d3
    and  0xf7ff,psw
    nop
    nop
    mov  (0,a0),d2
    sub  d2,d0
    and  0x3fffffff,d0
    mov  0,d2
    mov  d2,mdr
    mov  1000,d2
    divu d2,d0
    sub  d0,d1
    mov  d1,(0,a0)
    mov  d3,psw
    ret  [d2,d3],12

/* dl_flush(a1 = FILE, a2 = buf, a3 = cursor): write and rewind the cursor */
dl_flush:
    mov  a3,d1
    sub  a2,d1
    mov  a2,a0
    mov  1,d0
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  a2,a3
    ret  [d2],8

/* dl_line(a0 = entry, a3 = cursor) */
dl_line:
    mov  a0,a2
    mov  dl_s_ind,a0
    call dl_puts,[],4
    mov  (0,a2),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_sp,a0
    call dl_puts,[],4
    movbu (8,a2),d0
    and  15,d0
    call dl_name,[],4
    mov  dl_s_a,a0
    call dl_puts,[],4
    mov  (8,a2),d0                  /* a = bits 16..31 */
    mov  4,d1
    call dl_hex,[d2,d3],12
    mov  dl_s_b,a0
    call dl_puts,[],4
    mov  (12,a2),d0
    mov  8,d1
    call dl_hex8,[d2,d3],12
    mov  dl_s_us,a0
    call dl_puts,[],4
    mov  (4,a2),d0
    call dl_dec,[d2,d3],12
    mov  dl_s_eol,a0
    call dl_puts,[],4
    ret  [d2,d3,a2],20

/* dl_name(d0 = code 0..15) */
dl_name:
    asl  3,d0
    mov  dl_names,a0
    add  d0,a0
    bra  dl_puts

/* dl_puts(a0 = asciz, a3 = cursor) */
dl_puts:
    movbu (a0),d0
    cmp  0,d0
    beq  1f
    movbu d0,(a3)
    inc  a0
    inc  a3
    bra  dl_puts
1:  ret  [],4

/* dl_hex(d0): the upper 4 digits; dl_hex8(d0): all 8 */
dl_hex:
    mov  4,d2
    bra  1f
dl_hex8:
    mov  8,d2
1:  mov  d0,d1
    lsr  28,d1
    cmp  10,d1
    bcs  2f
    add  39,d1
2:  add  48,d1
    movbu d1,(a3)
    inc  a3
    asl  4,d0
    add  -1,d2
    bne  1b
    ret  [d2,d3],12

/* dl_dec(d0): 8 decimal digits, clamped to 99999999; no divide */
dl_dec:
    cmp  99999999,d0
    bls  1f
    mov  99999999,d0
1:  mov  dl_pow,a0
    mov  8,d3
2:  mov  (a0),d2
    mov  48,d1
3:  cmp  d2,d0
    bcs  4f
    sub  d2,d0
    inc  d1
    bra  3b
4:  movbu d1,(a3)
    inc  a3
    inc4 a0
    add  -1,d3
    bne  2b
    ret  [d2,d3],12

.balign 4
/* ---- wrappers: each replaces a call / jmp of our own with the same frame (spec section 5) ---- */
.if ENABLE_DL_CURVES
.global dl_curves
.global dl_tables
/* for `call lc_load,[d2,d3,a2,a3],20`: a2 = buf, d3 = size; returns d0 = 0 */
dl_curves:
    mov  (E140_TIMER_US),d2
    call E140_LC_LOAD,[d2,d3,a2,a3],20
    mov  (E140_TIMER_US),d0
    sub  d0,d2
    and  0x3fffffff,d2
    mov  a2,d0
    add  d3,d0
    mov  d0,a0
    mov  (a0),a0                 /* slot count, 0 = none or bad file */
    mov  d2,d1
    mov  EV_CURVES,d0
    call dl_emit,[d2,d3,a2,a3],24
    mov  0,d0
    ret  [d2,d3,a2,a3],20

/* for `call lc_tables,[d2,d3,a2,a3],76`: a0 a1 d0 d1 a2 are arguments, a0 returned. Logs only a rebuild. */
dl_tables:
    mov  d0,(8,sp)               /* split word */
    mov  (a2),d2
    mov  a1,d3
    cmp  d2,d3
    bne  1f
    mov  (4,a2),d2
    cmp  d2,d0
    bne  1f
    mov  (a0),d2
    mov  (8,a2),d3
    cmp  d2,d3
    bne  1f
    mov  (4,a0),d2
    mov  (12,a2),d3
    cmp  d2,d3
    bne  1f
    mov  0,d2
    bra  2f
1:  mov  1,d2
2:  mov  (E140_TIMER_US),d3
    call E140_LC_TABLES,[d2,d3,a2,a3],76
    cmp  0,d2
    beq  3f
    mov  a0,(12,sp)
    mov  (E140_TIMER_US),d0
    sub  d0,d3
    and  0x3fffffff,d3
    mov  d3,d1
    mov  (8,sp),a0
    mov  EV_TABLES,d0
    call dl_emit,[d2,d3,a2,a3],24
    mov  (12,sp),a0
3:  ret  [d2,d3,a2,a3],76
.endif

.if ENABLE_DL_GRAIN
.global dl_grain
.global dl_free
.global dl_galloc
/* a0 = block or 0; uses d0 */
dl_find:
    movhu (E140_P_HANDLE),d0
    cmp  0,d0
    beq  9f
    asl  7,d0
    mov  E140_P_BASE,a0
    add  d0,a0
    mov  (P_DL,a0),d0
    cmp  2,d0
    bcs  9f
    mov  d0,a0
    ret  [],4
9:  mov  0,a0
    ret  [],4

/* for `call E140_WL_GF,[],4`: tail jump, so registers and MDR are put back as on entry */
dl_grain:
    add  -20,sp
    mov  d0,(4,sp)
    mov  d1,(8,sp)
    mov  a0,(12,sp)
    mov  a1,(16,sp)
    call dl_find,[],4
    cmp  0,a0
    beq  1f
    mov  (12,sp),a1              /* job */
    mov  a1,(DL_JOB,a0)
    mov  (E140_TIMER_US),d0
    mov  d0,(DL_JOB+4,a0)
    mov  a1,a0
    mov  EV_GRAIN,d0
    mov  0,d1
    call dl_emit,[d2,d3,a2,a3],24
1:  mov  (20,sp),d0              /* return address = MDR at entry */
    mov  d0,mdr
    mov  (4,sp),d0
    mov  (8,sp),d1
    mov  (12,sp),a0
    mov  (16,sp),a1
    add  20,sp
    jmp  E140_WL_GF

/* for `jmp E140_FREE_CALL` in gr_free: a0 = job; MDR is free there */
dl_free:
    add  -20,sp
    mov  d0,(4,sp)
    mov  d1,(8,sp)
    mov  a0,(12,sp)
    mov  a1,(16,sp)
    call dl_find,[],4
    cmp  0,a0
    beq  1f
    mov  (DL_JOB,a0),d0
    mov  (12,sp),d1
    cmp  d1,d0
    bne  1f
    mov  0,d0
    mov  d0,(DL_JOB,a0)
    mov  (DL_JOB+4,a0),d1
    mov  (E140_TIMER_US),d0
    sub  d0,d1
    and  0x3fffffff,d1
    mov  (12,sp),a0
    mov  EV_GRNJOB,d0
    call dl_emit,[d2,d3,a2,a3],24
1:  mov  (4,sp),d0
    mov  (8,sp),d1
    mov  (12,sp),a0
    mov  (16,sp),a1
    add  20,sp
    jmp  E140_FREE_CALL

/* for `call E140_ALLOC_GF,[],4`: warning when the low 16 bits of d0 are not 0 */
dl_galloc:
    call E140_ALLOC_GF,[],4
    add  -16,sp
    mov  d0,(4,sp)
    mov  d1,(8,sp)
    mov  a0,(12,sp)
    mov  d0,d1
    exthu d1
    cmp  0,d1
    beq  1f
    asl  16,d1
    or   EV_GRNMEM|0x80,d1
    mov  d1,d0
    mov  0,d1
    mov  0,a0
    call dl_emit,[d2,d3,a2,a3],24
1:  mov  (4,sp),d0
    mov  (8,sp),d1
    mov  (12,sp),a0
    add  16,sp
    ret  [],4
.endif

.if ENABLE_DL_HALO
.global dl_halo
/* for `call hl_run,[d2,d3,a2,a3],96`: a0 = rec, d0 = tint << 4 | stage */
dl_halo:
    mov  d0,(8,sp)
    mov  (E140_TIMER_US),d2
    call E140_HL_RUN,[d2,d3,a2,a3],96
    mov  d0,(12,sp)
    mov  (E140_TIMER_US),d0
    sub  d0,d2
    and  0x3fffffff,d2
    mov  d2,d1
    mov  (8,sp),d0
    asl  16,d0
    or   EV_HALO,d0
    mov  0,a0
    call dl_emit,[d2,d3,a2,a3],24
    mov  (12,sp),d0
    ret  [d2,d3,a2,a3],96
.endif

dl_data:
dl_path_debug:
    .asciz "C:\\EM10MOD\\DEBUG.TXT"
dl_rb:
    .asciz "rb"
dl_wb:
    .asciz "wb"
dl_path_log:
    .asciz "C:\\EM10MOD\\CADLOG.TXT"
dl_path_log1:
    .asciz "C:\\EM10MOD\\CADLOG1.TXT"
dl_s_hdr:  .asciz "CADUCEUS LOG BUILD @BUILD@ E140 1.1 RUN MS "
dl_s_warn: .asciz "\r\nWARNINGS "
dl_s_sum:  .asciz "SUMMARY\r\n"
dl_s_ev:   .asciz "EVENTS "
dl_s_cpu:  .asciz " other cpu "
dl_s_end:  .asciz "END\r\n"
dl_s_ind:  .asciz "  "
dl_s_sp:   .asciz " "
dl_s_n:    .asciz " n "
dl_s_max:  .asciz " max us "
dl_s_a:    .asciz " a "
dl_s_b:    .asciz " b "
dl_s_us:   .asciz " us "
dl_s_eol:  .asciz "\r\n"
.balign 4
dl_pow:
    .long 10000000, 1000000, 100000, 10000, 1000, 100, 10, 1
dl_names:
    .ascii "?      \0"
    .ascii "LOOKS  \0"
    .ascii "CURVES \0"
    .ascii "TABLES \0"
    .ascii "GRAIN  \0"
    .ascii "GRNJOB \0"
    .ascii "HALO   \0"
    .ascii "GRNMEM \0"
    .ascii "LOOK   \0"
    .ascii "PLAY   \0"
    .ascii "PLYEND \0"
    .ascii "WRITE  \0"
.if ENABLE_SETTINGS_PROBE
    .ascii "SETMEM \0"
    .ascii "SETROOM\0"
.else
    .ascii "?      \0"
    .ascii "?      \0"
.endif
    .ascii "?      \0"
    .ascii "?      \0"
.balign 4
