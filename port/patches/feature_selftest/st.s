/* On-camera self-test -> C:\EM10MOD\SELFTEST.TXT (port/docs/v0.5.2_selftest.md).
 * Lives in the Section 1 extension: READ-ONLY at run time. All stores go to the malloc'ed buffer, the stack
 * and the once-per-boot byte P+255. Runs only when SELFTEST.TXT already exists. Never `clr aN`.
 * st_run takes over sd_loader do_debug's `jmp cl_first` / `call debug_log` (a0 = a3 = P): it runs st_body and
 * then jumps to that target (E140_NEXT) with the same stack and a0 = P.
 * Registers: a2 = buffer, a3 = text cursor, d2 = pass count, d3 = fail count.
 */
.equ P_SD_STATE, 6
.equ P_SD_TRIES, 7
.equ P_LOOKS_PTR, 8
.equ P_LOOKS_META, 12
.equ P_ST_DONE, 255
.equ P_BTN_LATCH, 252
.equ BUF, 8192
.equ RB, 4096                   /* read-back half; also the text limit */
.equ RUN_OFF, 22                /* strlen("CADUCEUS SELFTEST RUN ") */
.equ TAB_MAX, 320
.equ MAX_FAIL, 16
/* st_run locals after add -48,sp ((4..15) are left to callees) */
.equ L_TMP, 12
.equ L_P, 16
.equ L_FP, 20
.equ L_PTR, 24
.equ L_COUNT, 28
.equ L_RUN, 32
.equ L_GOTB, 36
.equ L_GOTA, 40
.equ L_IDX, 44
.equ L_BAD, 48

.am33_2
.text
.global _start
.global st_run
.global st_body
.global st_data
.global st_tab

_start:
st_run:
    call st_body,[d2,d3,a2,a3],36
    mov  a3,a0
    jmp  E140_NEXT
st_body:
    add  -56,sp
    mov  a0,(L_P,sp)
    cmp  0,a0
    beq  st_ret
    movbu (P_SD_STATE,a0),d0      /* LOOKS.BIN step finished (1 / 0xff) or all tries used */
    cmp  0,d0
    bne  1f
    movbu (P_SD_TRIES,a0),d0
    cmp  8,d0
    bcs  st_ret
1:  movbu (P_ST_DONE,a0),d0
    cmp  0,d0
    bne  st_ret
    mov  1,d0
    movbu d0,(P_ST_DONE,a0)       /* once per power-on, set before any I/O */
    mov  BUF,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  st_ret
    mov  a0,a2
    clr  d0
    mov  d0,(20,a2)               /* clear bytes 22..29 (aligned stores only) */
    mov  d0,(24,a2)
    mov  d0,(28,a2)
    mov  st_path,a0               /* opt-in: the file must already exist */
    mov  st_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  st_free
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  a2,a0
    mov  1,d0
    mov  64,d1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  a2,a0
    add  RUN_OFF,a0
    call st_parse8,[d2,d3],12     /* d0 = previous run or 0 */
    inc  d0
    mov  d0,(L_RUN,sp)
    mov  a2,a3
    clr  d2
    clr  d3

    mov  st_hdr,a0
    call st_puts,[],4
    mov  (L_RUN,sp),d0
    call st_hex8,[d2],8
    mov  st_build,a0
    call st_puts,[],4

    /* all sections copied */
    mov  (E140_COPIED),d0
    and  0x1ff,d0
    xor  0x1ff,d0
    call st_verdict,[],4
    mov  s_copied,a0
    call st_puts,[],4
    mov  (E140_COPIED),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
    mov  s_p,a0
    call st_puts,[],4
    mov  (L_P,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4

    /* every byte range the build changed: A += w, B += A */
    mov  st_tab,a0
    mov  (a0),d0
    cmp  TAB_MAX,d0
    bls  1f
    clr  d0
1:  mov  d0,(L_COUNT,sp)
    add  4,a0
    mov  a0,(L_PTR,sp)
    clr  d0
    mov  d0,(L_IDX,sp)
    mov  d0,(L_BAD,sp)
st_range:
    mov  (L_IDX,sp),d0
    mov  (L_COUNT,sp),d1
    cmp  d1,d0
    bcc  st_ranges_done
    mov  (L_PTR,sp),a1
    mov  (a1),a0
    mov  (4,a1),d1
    call st_sum,[d2,d3],12
    mov  d0,(L_GOTA,sp)
    mov  d1,(L_GOTB,sp)
    mov  (L_PTR,sp),a1
    mov  (8,a1),d1
    xor  d1,d0                    /* A ^ want */
    mov  d0,(L_TMP,sp)
    mov  (12,a1),d1
    mov  (L_GOTB,sp),d0
    xor  d0,d1                    /* B ^ want */
    mov  (L_TMP,sp),d0
    or   d1,d0
    beq  st_next                  /* good ranges only show up in the summary line */
    mov  (L_BAD,sp),d0
    inc  d0
    mov  d0,(L_BAD,sp)
    cmp  MAX_FAIL,d0
    bhi  st_next
    mov  1,d0
    call st_verdict,[],4
    mov  s_r,a0
    call st_puts,[],4
    mov  (L_IDX,sp),d0
    call st_hex4,[d2],8
    mov  s_sp,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a1
    mov  (a1),d0
    call st_hex8,[d2],8
    mov  s_plus,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a1
    mov  (4,a1),d0
    asl  2,d0                     /* bytes */
    call st_hex8,[d2],8
    mov  s_a,a0
    call st_puts,[],4
    mov  (L_GOTA,sp),d0
    call st_hex8,[d2],8
    mov  s_slash,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a1
    mov  (8,a1),d0
    call st_hex8,[d2],8
    mov  s_b,a0
    call st_puts,[],4
    mov  (L_GOTB,sp),d0
    call st_hex8,[d2],8
    mov  s_slash,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a1
    mov  (12,a1),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
st_next:
    mov  (L_PTR,sp),a0
    add  16,a0
    mov  a0,(L_PTR,sp)
    mov  (L_IDX,sp),d0
    inc  d0
    mov  d0,(L_IDX,sp)
    jmp  st_range

st_ranges_done:
    mov  (L_BAD,sp),d0
    mov  (L_COUNT,sp),d1          /* an empty / out-of-bounds table is a failure too */
    cmp  0,d1
    bne  1f
    mov  1,d0
1:  call st_verdict,[],4
    mov  s_ranges,a0
    call st_puts,[],4
    mov  (L_COUNT,sp),d0
    call st_hex8,[d2],8
    mov  s_bad,a0
    call st_puts,[],4
    mov  (L_BAD,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4

    /* LOOKS.BIN buffer still valid */
st_looks:
    mov  (L_P,sp),a0
    movbu (P_SD_STATE,a0),d0
    cmp  1,d0
    bne  lk_info
    mov  (P_LOOKS_PTR,a0),d0
    cmp  0,d0
    beq  lk_bad
    btst 3,d0
    bne  lk_bad
    mov  d0,(L_PTR,sp)
    mov  d0,a1
    movhu (24,a1),d1              /* n */
    cmp  1,d1
    bcs  lk_bad
    cmp  32,d1
    bhi  lk_bad
    mov  d1,d0
    asl  6,d0                     /* 64*n */
    add  64,d0
    mov  d0,(L_TMP,sp)
    movhu (4,a1),d0               /* version */
    cmp  3,d0
    beq  lk_call
    cmp  4,d0
    bne  lk_bad
    asl  4,d1                     /* + 16*n */
    mov  (L_TMP,sp),d0
    add  d1,d0
    mov  d0,(L_TMP,sp)
lk_call:
    mov  (L_PTR,sp),a0
    mov  (L_TMP,sp),d0
    call E140_LOOKS_CHECK,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  lk_bad
    mov  (L_PTR,sp),a1
    movhu (24,a1),d0
    movhu (4,a1),d1
    asl  16,d1
    or   d1,d0
    mov  (L_P,sp),a0
    mov  (P_LOOKS_META,a0),d1
    xor  d1,d0
    bra  lk_report
lk_bad:
    mov  1,d0
lk_report:
    call st_verdict,[],4
    mov  s_looks,a0
    call st_puts,[],4
    mov  (L_P,sp),a0
    mov  (P_LOOKS_META,a0),d0
    call st_hex8,[d2],8
    bra  lk_eol
lk_info:
    mov  s_lkinfo,a0
    call st_puts,[],4
    mov  (L_P,sp),a0
    movbu (P_SD_STATE,a0),d0
    call st_hex8,[d2],8
lk_eol:
    mov  s_eol,a0
    call st_puts,[],4

    /* Caduceus settings: the stored value is one of the values in its validator record (read only) */
    mov  st_sids,a0
    mov  a0,(L_PTR,sp)
st_sid:
    mov  (L_PTR,sp),a1
    movhu (a1),d0
    cmp  0,d0
    beq  st_info
    movhu (2,a1),d1               /* property key: read the raw value (index 0), not the display code */
    cmp  0,d1
    beq  1f
    mov  d1,d0
    mov  0,d1
    mov  0,a0
    call E140_PROP_GETTER,[d2,d3],12
    and  0xffff,d0
    bra  2f
1:  call E140_CA_GET_SETTING,[d2,a2],24
2:  mov  d0,(L_GOTA,sp)
    mov  (L_PTR,sp),a1
    mov  (4,a1),a0                /* record {u16 sid, u16 attr, u32 list, u32 alt, u16 bytes} */
    movhu (a0),d0
    movhu (a1),d1
    cmp  d1,d0
    bne  sid_bad
    movhu (12,a0),d1              /* list bytes: 1..256 */
    cmp  1,d1
    bcs  sid_bad
    cmp  256,d1
    bhi  sid_bad
    movhu (14,a0),d0              /* element size */
    cmp  1,d0
    beq  sid_bytes
    cmp  2,d0
    bne  sid_bad
    btst 1,d1
    bne  sid_bad
    mov  (4,a0),a0
    mov  a0,d0
    btst 1,d0
    bne  sid_bad
    lsr  1,d1
sid_find:
    movhu (a0),d0
    mov  d1,(L_TMP,sp)
    mov  (L_GOTA,sp),d1
    cmp  d1,d0
    beq  sid_ok
    mov  (L_TMP,sp),d1
    add  2,a0
    add  -1,d1
    bne  sid_find
    bra  sid_notfound
sid_bytes:                        /* u8 list; the offered values are all non-negative */
    mov  (4,a0),a0
1:  movbu (a0),d0
    mov  d1,(L_TMP,sp)
    mov  (L_GOTA,sp),d1
    cmp  d1,d0
    beq  sid_ok
    mov  (L_TMP,sp),d1
    inc  a0
    add  -1,d1
    bne  1b
sid_notfound:                     /* 106 (Preview) stored in 572 / 573 by an older build: not offered any more, harmless */
    mov  (L_GOTA,sp),d0
    cmp  106,d0
    bne  sid_bad
    mov  (L_PTR,sp),a1
    movhu (a1),d0
    cmp  572,d0
    beq  sid_ok
    cmp  573,d0
    beq  sid_ok
sid_bad:
    mov  1,d0
    bra  sid_report
sid_ok:
    mov  0,d0
sid_report:
    call st_verdict,[],4
    mov  s_sid,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a1
    movhu (a1),d0
    call st_hex8,[d2],8
    mov  s_eq,a0
    call st_puts,[],4
    mov  (L_GOTA,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a0
    add  8,a0
    mov  a0,(L_PTR,sp)
    jmp  st_sid

st_info:                          /* read only; neither line counts in RESULT */
.if ENABLE_BKT_INFO
    mov  605,d0                   /* sid 605 = 1: AE bracketing armed */
    call E140_CA_GET_SETTING,[d2,a2],24
    mov  0,d1
    cmp  1,d0
    bne  1f
    mov  1,d1
1:  mov  d1,(L_TMP,sp)
    mov  s_armed,a0
    call st_puts,[],4
    mov  (L_TMP,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
.endif
.if ENABLE_MYSET_INFO
    clr  d0                       /* bit i = MySet flag sid 3000+i reads 1 */
    mov  d0,(L_BAD,sp)
    mov  d0,(L_IDX,sp)
    mov  1,d0
    mov  d0,(L_TMP,sp)            /* bit */
1:  mov  (L_IDX,sp),d0
    add  3000,d0
    call E140_CA_GET_SETTING,[d2,a2],24
    cmp  1,d0
    bne  2f
    mov  (L_BAD,sp),d0
    mov  (L_TMP,sp),d1
    or   d1,d0
    mov  d0,(L_BAD,sp)
2:  mov  (L_TMP,sp),d0
    add  d0,d0
    mov  d0,(L_TMP,sp)
    mov  (L_IDX,sp),d0
    inc  d0
    mov  d0,(L_IDX,sp)
    cmp  8,d0
    bne  1b
    mov  s_myset,a0
    call st_puts,[],4
    mov  (L_BAD,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
.endif
.if ENABLE_MIX_INFO
    /* largest matrixScale (ext +10) of the loaded v4 looks vs. what this build applies; read only */
    clr  d0
    mov  d0,(L_TMP,sp)
    mov  (L_P,sp),a0
    movbu (P_SD_STATE,a0),d0
    cmp  1,d0
    bne  4f
    mov  (P_LOOKS_PTR,a0),d0
    cmp  0,d0
    beq  4f
    mov  d0,a0
    movhu (4,a0),d0               /* only v4 has extension records */
    cmp  4,d0
    bne  4f
    movhu (24,a0),d1              /* n */
    cmp  1,d1
    bcs  4f
    cmp  32,d1
    bhi  4f
    mov  d1,(L_BAD,sp)
    mov  d1,d0
    asl  6,d0
    add  74,d0                    /* 64 + 64*n + 10 */
    add  d0,a0
1:  movbu (a0),d0
    mov  (L_TMP,sp),d1
    cmp  d1,d0
    bls  2f
    mov  d0,(L_TMP,sp)
2:  add  16,a0
    mov  (L_BAD,sp),d1
    add  -1,d1
    mov  d1,(L_BAD,sp)
    bne  1b
4:  mov  s_mix,a0
    call st_puts,[],4
    mov  (L_TMP,sp),d0
    call st_hex8,[d2],8
    mov  s_mixb,a0
    call st_puts,[],4
    mov  MIX_BUILD_MAX,d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
.endif

.if ENABLE_SHOT_INFO
    /* Screenshot: state pointer, presses, last refusal, files written, last result, live USB key, lent, block address; read only */
    mov  s_shot,a0
    call st_puts,[],4
    mov  (SHOT_STP),d0
    mov  d0,(L_TMP,sp)
    call st_hex8,[d2],8
    mov  st_shot_off,a0
    mov  a0,(L_PTR,sp)
    mov  7,d0
    mov  d0,(L_IDX,sp)
1:  mov  s_sp,a0
    call st_puts,[],4
    mov  (L_PTR,sp),a0
    movbu (a0),d1
    inc  a0
    mov  a0,(L_PTR,sp)
    cmp  0xff,d1                  /* the live USB key, not a field */
    beq  3f
    mov  (L_TMP,sp),a0
    mov  0,d0
    cmp  0,a0
    beq  2f
    add  d1,a0
    mov  (a0),d0
2:  call st_hex8,[d2],8
    mov  (L_IDX,sp),d0
    add  -1,d0
    mov  d0,(L_IDX,sp)
    bne  1b
    bra  4f
3:  mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    bra  2b
4:  mov  s_eol,a0
    call st_puts,[],4
.endif

.if ENABLE_CA_INFO
    /* CA state (screen open while the test runs) and btn_fn's press latch; read only */
    mov  s_ca,a0
    call st_puts,[],4
    movhu (E140_CA_STATE_ADDR),d0
    call st_hex8,[d2],8
    mov  s_latch,a0
    call st_puts,[],4
    mov  (L_P,sp),a0
    add  P_BTN_LATCH,a0
    movbu (a0),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
.endif

st_marks:
.if ENABLE_CRASH_MARKS
    mov  0,d1                     /* slots with a record */
    mov  0xa2ae8100,a0
    call st_mark,[],4
    mov  0xa2ae8d3c,a0
    call st_mark,[],4
    mov  0xa2ae9978,a0
    call st_mark,[],4
    mov  d1,(L_TMP,sp)
    mov  s_marks,a0
    call st_puts,[],4
    mov  (L_TMP,sp),d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
.endif

    /* write the report, read it back, then write it again with the verdict and RESULT */
    mov  a3,d0
    mov  a2,d1
    sub  d1,d0
    mov  d0,(L_COUNT,sp)          /* length */
    mov  a2,a0
    call st_write,[a2,a3],24
    cmp  0,d0
    bne  st_free                  /* cannot write: give up silently */
    mov  st_path,a0
    mov  st_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  rb_bad
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  a2,a0
    add  RB,a0
    mov  1,d0
    mov  (L_COUNT,sp),d1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  d0,(L_TMP,sp)
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (L_TMP,sp),d0
    mov  (L_COUNT,sp),d1
    cmp  d1,d0
    bne  rb_bad
    mov  a2,a0
    mov  a2,a1
    add  RB,a1
rb_cmp:
    mov  d1,(L_TMP,sp)
    movbu (a0),d0
    movbu (a1),d1
    cmp  d1,d0
    bne  rb_bad
    mov  (L_TMP,sp),d1
    inc  a0
    inc  a1
    add  -1,d1
    bne  rb_cmp
    mov  0,d0
    bra  rb_report
rb_bad:
    mov  1,d0
rb_report:
    call st_verdict,[],4
    mov  s_card,a0
    call st_puts,[],4
    mov  s_result,a0
    call st_puts,[],4
    mov  d2,d0
    call st_hex8,[d2],8
    mov  s_fail_n,a0
    call st_puts,[],4
    mov  d3,d0
    call st_hex8,[d2],8
    mov  s_eol,a0
    call st_puts,[],4
    mov  a3,d0
    mov  a2,d1
    sub  d1,d0
    mov  a2,a0
    call st_write,[a2,a3],24
st_free:
    mov  a2,a0
    call E140_FREE,[],4
st_ret:
    add  56,sp
    ret  [d2,d3,a2,a3],36

/* st_write(a0 = buf, d0 = len) -> d0 = 0 ok, 1 failed. Frame [a2,a3],24: locals (16,sp) = len. */
st_write:
    mov  a0,a2
    mov  d0,(12,sp)
    mov  st_path,a0
    mov  st_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  1f
    mov  a0,a3
    mov  a2,a0
    mov  1,d0
    mov  (12,sp),d1
    mov  a3,a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  d0,(8,sp)
    mov  a3,a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (8,sp),d0
    mov  (12,sp),d1
    cmp  d1,d0
    bne  1f
    mov  0,d0
    ret  [a2,a3],24
1:  mov  1,d0
    ret  [a2,a3],24

/* st_verdict(d0 == 0 -> PASS): prints the word, counts in d2 / d3 (not saved on purpose) */
st_verdict:
    cmp  0,d0
    bne  1f
    inc  d2
    mov  s_pass,a0
    bra  2f
1:  inc  d3
    mov  s_failw,a0
2:  call st_puts,[],4
    ret  [],4

.if ENABLE_CRASH_MARKS
st_mark:                        /* a0 -> slot magic (uncached read); d1 += 1 for 'CRSH' / 'BRSH' */
    mov  (a0),d0
    cmp  0x48535243,d0
    beq  1f
    cmp  0x48535242,d0
    bne  2f
1:  inc  d1
2:  ret  [],4
.endif

st_puts:                        /* a0 = asciz, a3 = cursor; clobbers d1, a0 */
1:  movbu (a0),d1
    cmp  0,d1
    beq  2f
    movbu d1,(a3)
    inc  a0
    inc  a3
    bra  1b
2:  ret  [],4

st_hex4:                        /* low half of d0 as 4 hex chars */
    asl  16,d0
    mov  d0,d1
    mov  4,d2
    bra  st_hexd
st_hex8:                        /* d0 as 8 hex chars; clobbers d0, d1 */
    mov  d0,d1
    mov  8,d2
st_hexd:
    mov  d1,d0
    lsr  28,d0
    cmp  10,d0
    bcs  2f
    add  39,d0                  /* 'a' - '0' - 10 */
2:  add  48,d0
    movbu d0,(a3)
    inc  a3
    asl  4,d1
    add  -1,d2
    bne  st_hexd
    ret  [d2],8

st_sum:                         /* a0 = start (4-aligned), d1 = words > 0 -> d0 = A, d1 = B */
    clr  d0
    clr  d2
1:  mov  (a0),d3
    add  4,a0
    add  d3,d0
    add  d0,d2
    add  -1,d1
    bne  1b
    mov  d2,d1
    ret  [d2,d3],12

st_parse8:                      /* a0 -> 8 hex digits (0-9, a-f) -> d0; anything else -> 0 */
    clr  d2
    mov  8,d3
1:  movbu (a0),d0
    inc  a0
    add  -48,d0
    cmp  10,d0
    bcs  2f
    add  -39,d0
    cmp  10,d0
    bcs  9f
    cmp  16,d0
    bcc  9f
2:  asl  4,d2
    or   d0,d2
    add  -1,d3
    bne  1b
    mov  d2,d0
    ret  [d2,d3],12
9:  clr  d0
    ret  [d2,d3],12

/* ---- read-only data ---- */
.balign 4
st_data:
st_path:  .asciz "C:\\EM10MOD\\SELFTEST.TXT"
st_rb:    .asciz "rb"
st_wb:    .asciz "wb"
st_hdr:   .asciz "CADUCEUS SELFTEST RUN "
st_build: .asciz " BUILD @BUILD@ E140 1.1\r\n"
s_pass:   .asciz "PASS "
s_failw:  .asciz "FAIL "
s_copied: .asciz "copied "
s_p:      .asciz "INFO P "
s_r:      .asciz "r"
s_sp:     .asciz " "
s_ranges: .asciz "ranges "
s_bad:    .asciz " bad "
s_plus:   .asciz "+"
s_a:      .asciz " a="
s_b:      .asciz " b="
s_slash:  .asciz "/"
s_eol:    .asciz "\r\n"
s_looks:  .asciz "looks "
s_lkinfo: .asciz "INFO looks not loaded, state "
s_sid:    .asciz "sid "
s_eq:     .asciz " = "
.if ENABLE_MIX_INFO
s_mix:    .asciz "INFO mix scale looks "
s_mixb:   .asciz " build "
.endif
.if ENABLE_CA_INFO
s_ca:     .asciz "INFO ca state "
s_latch:  .asciz " latch "
.endif
.if ENABLE_CRASH_MARKS
s_marks:  .asciz "INFO crash marks "
.endif
.if ENABLE_BKT_INFO
s_armed:  .asciz "INFO bkt armed "
.endif
.if ENABLE_MYSET_INFO
s_myset:  .asciz "INFO myset set "
.endif
.if ENABLE_SHOT_INFO
s_shot:   .asciz "INFO shot "
st_shot_off: .byte 80, 84, 24, 28, 0xff, 32, 88   /* presses, refused, written, result, USB key, lent, base (shot.c struct state) */
.endif
s_card:   .asciz "card readback\r\n"
s_result: .asciz "RESULT pass "
s_fail_n: .asciz " fail "
.balign 4
st_sids:
@SIDS@
    .long 0, 0
@RECS@
st_tab:
    .long 0
    .space 16*TAB_MAX
