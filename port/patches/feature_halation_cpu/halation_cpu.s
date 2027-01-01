/* E140 opt-in highlight-threshold CPU halation (v3 h6 speed port, Y > 224, #99).
 *
 * v3 speed upgrades (100% bit-exact with hlModel):
 *   - Pass A: 8-sample OR + T_THR+3 (227) skip + >=248 saturated cell skip
 *   - Pass B: in-place 2-pass box filter (single malloc grid only)
 *   - Pass C: band c0..c1 column bounds + row-level h6_map + h6_z zero-pair clipping
 *             + shared g*dY + 1-compare chroma clamp + budget=2800 flush batching
 *
 * Placement: 10 proven loaded section tails (0 inter-section gap bytes):
 *   .hlc_entry : Sec 9 tail (0x6143a68c..<0x6143a7fc, 368 B): hlc_sf_final + h6_arow
 *   .hlc_run   : Sec 6 tail Part A (0x6121bd8c..<0x6121befc, 368 B): hl_run + h6_map
 *   .hlc_passb : Sec 3 tail (0x605b1e88..<0x605b1ffc, 372 B): h6_pa + h6_pb + h6_band
 *   .hlc_hot   : Sec 7 tail (0x61378e54..<0x61378ffc, 424 B): h6_crow + h6_p1 + h6_close
 *   .hlc_pc    : Sec 2 tail (0x6055b750..<0x6055b7fc, 172 B): h6_pc
 *   .hlc_open  : Sec 6 tail Part B (0x6121bf18..<0x6121bfa8, 144 B): h6_li + gc_open + tabs
 *   .hlc_box   : Sec 4 tail (0x607477c0..<0x607477fc, 60 B): h6_box
 *   .hlc_x98   : Sec 2 tail head (0x6055b690..<0x6055b6ac, 28 B): hl_x98
 *   .hlc_ztab  : Sec 1 tail (0x602107d4..<0x602107fc, 40 B, data-only): h6_z (33 B)
 *   .hlc_data  : Sec 6 tail Part C (0x6121bfc8..<0x6121bffc, 52 B, data-only): hl_tint + hl_gm
 *
 * Rules: 0 clr aN; 0 0xf9/0xfb forms; 0 writes into .text; preserve caller ABI.
 */
    .am33_2
    .set T_THR, {thr}

    .global hlc_sf_final
    .global hl_run
    .global gc_open
    .global hl_tint
    .global hl_gm

/* =========================================================================
 * .hlc_entry (Sec 9 tail): entry wrapper + h6_arow
 * ========================================================================= */
    .section .hlc_entry,"ax"

/* hlc_sf_final: calls-ABI replacement for E140_SF_FINAL (0x6036ae23).
 * Entry: a0 = job, (0,sp) = return PC from calls (a2).
 */
hlc_sf_final:
    movm  [d2,d3,a2,a3],(sp)
    add   -16,sp
    mov   a0,(4,sp)

    movbu (12,a0),d0                 /* job+12 must be 0 (not ART filter override) */
    cmp   0,d0
    bne   hlc_bail

    mov   (11308,a0),d0              /* key must be 2 (ART/Natural) */
    cmp   2,d0                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    bne   hlc_bail
    movhu (20,a0),d0                 /* still jobType gate (reject LV/movie/etc.) */
.if ENABLE_STILL_ONLY_FX
    cmp   0,d0
    beq   2f
    cmp   0x1000,d0
    bne   hlc_bail
2:
.else
    mov   d0,d1
    and   0xf00,d1
    cmp   0x100,d1
    beq   hlc_bail
    mov   d0,d1
    and   0xf0,d1
    cmp   0x10,d1
    beq   hlc_bail
    cmp   0x20,d1
    beq   hlc_bail
    cmp   0x40,d1
    beq   hlc_bail
    cmp   0x30,d1
    bne   2f
    and   0x0f,d0
    cmp   1,d0
    bls   hlc_bail
2:
.endif
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   hlc_bail

.if ENABLE_ART_UX_SLIDERS
    call  E140_UX_HL_STAGE,[d2,d3,a2,a3],24
.if ENABLE_BORDER
    mov   d0,(8,sp)
    call  E140_UX_BORDER_LEVEL,[d2,d3,a2,a3],24
    mov   d0,(12,sp)
    mov   (8,sp),d1
    or    d1,d0
    cmp   0,d0
    beq   hlc_bail
    bra   hlc_run_pass
.else
    cmp   0,d0
    beq   hlc_bail
    mov   d0,(8,sp)
    bra   hlc_run_pass
.endif

hlc_bail:
    mov   (4,sp),a0
    add   16,sp
    movm  (sp),[d2,d3,a2,a3]
    jmp   E140_SF_FINAL
.else
    movbu (28,a1),d3                 /* effect_id */
    movbu (29,a1),d0                 /* effect_strength 1..5 */
    add   -1,d0
    cmp   5,d0
    bcc   hlc_bail
    lsr   1,d0
    inc   d0                         /* stage 1..3: 1-2 Low, 3-4 Med, 5 High */

    movbu (47,a1),d1                 /* bloom_tint 0..4 */
    cmp   2,d3
    beq   hlc_eff2
    cmp   1,d3
    bne   hlc_bail
    cmp   1,d1                       /* effect_id == 1: tint 1..4 only (tint 0 stays fast Bloom) */
    blt   hlc_bail
    cmp   4,d1
    bhi   hlc_bail
    bra   hlc_pack

hlc_bail:
    mov   (4,sp),a0
    add   16,sp
    movm  (sp),[d2,d3,a2,a3]
    jmp   E140_SF_FINAL

hlc_eff2:
    add   -1,d1
    cmp   4,d1
    bcs   3f
    clr   d1
3:
    inc   d1                         /* tint 1..4, else 1 (red) */

hlc_pack:
    asl   4,d1
    or    d0,d1
    mov   d1,(8,sp)
.endif

hlc_run_pass:

    mov   (4,sp),a0
    mov   E140_SF_INTERMEDIATE,a1
    calls (a1)
    exthu d0
    cmp   0,d0
    bne   hlc_err_ret

    mov   (4,sp),a0
    mov   4096,d0                    /* buffer 0x1000 */
    call  E140_BUFIDX,[d2],4
    exthu d0
    cmp   48,d0
    bcc   hlc_out
    asl   3,d0
    mov   d0,d1
    add   d0,d0
    add   d0,d1
    asl   2,d0
    add   d0,d1                      /* d1 = 88 * idx */
    mov   (4,sp),a0
    add   6592,a0
    add   d1,a0
.if ENABLE_BORDER
    mov   a0,a2                      /* preserve rec across hl_run */
    mov   (8,sp),d0
    cmp   0,d0
    beq   1f
.if ENABLE_DEBUG_LOG
    call  E140_DL_HALO,[d2,d3,a2,a3],96
.else
    call  hl_run,[d2,d3,a2,a3],96    /* preserves a2 */
.endif
1:
    mov   (12,sp),d0
    cmp   0,d0
    beq   hlc_out
    mov   (4,sp),a1                  /* job */
    movbu (23,a1),d1                 /* aspect_id 1..9 */
    mov   a2,a0                      /* rec */
    call  E140_BD_RUN,[d2,d3,a2,a3],96
.else
    mov   (8,sp),d0
.if ENABLE_DEBUG_LOG
    call  E140_DL_HALO,[d2,d3,a2,a3],96
.else
    call  hl_run,[d2,d3,a2,a3],96
.endif
.endif

hlc_out:
    mov   (4,sp),a0
    mov   0,a1
    call  E140_SF_OUT,[d2,d3,a2,a3],24
    exthu d0
hlc_err_ret:
    ret   [d2,d3,a2,a3],32

/* h6_arow: Pass A cell scanner with >=248 saturation skip & 8-sample OR skip (<=227 exact).
 * Entry: a0 = va, d0 = rem_pairs (>= 1), d1 = x_pair, a1 = grid_row */
h6_arow:
    mov   d0,d2                      /* rem_pairs */
    mov   d1,d0
    lsr   5,d0
    add   d0,a1                      /* &grid_row[x_pair >> 5] */
    and   31,d1
    mov   32,d0
    sub   d1,d0                      /* pairs to next cell boundary */
1:
    cmp   d2,d0
    bls   2f
    mov   d2,d0
2:
    sub   d0,d2
    mov   d0,a3
    movbu (a1),d3
    cmp   248,d3
    bcc   60f
3:
    cmp   8,a3
    bcs   5f
    movbu (a0),d0
    movbu (4,a0),d1
    or    d1,d0
    movbu (8,a0),d1
    or    d1,d0
    movbu (12,a0),d1
    or    d1,d0
    movbu (16,a0),d1
    or    d1,d0
    movbu (20,a0),d1
    or    d1,d0
    movbu (24,a0),d1
    or    d1,d0
    movbu (28,a0),d1
    or    d1,d0
    cmp   T_THR+3,d0                 /* Y <= 227 => (Y - 224) >> 2 == 0 */
    bhi   4f
    add   32,a0
    add   -8,a3
    bra   3b
5:
    cmp   0,a3
    beq   6f
    mov   a3,d1
    mov   0,a3
    bra   41f
4:
    mov   8,d1
    add   -8,a3
41:
    movbu (a0),d0
    add   -T_THR,d0
    ble   42f
    lsr   2,d0
    add   d0,d3
    cmp   248,d3
    bls   42f
    mov   248,d3
42:
    add   4,a0
    add   -1,d1
    bne   41b
    cmp   248,d3
    bcs   3b
60:
    mov   a3,d0
    asl2  d0
    add   d0,a0
6:
    movbu d3,(a1)
    inc   a1
    mov   32,d0
    cmp   0,d2
    bne   1b
    ret   [d2,d3,a2,a3],32

/* =========================================================================
 * .hlc_run (Sec 6 tail Part A): hl_run + h6_map
 * ========================================================================= */
    .section .hlc_run,"ax"

/* hl_run: `call hl_run,[d2,d3,a2,a3],96`, a0 = rec, d0 = tint << 4 | stage.
 * Frame (a1 passed to helpers = sp):
 *   (4,sp)  band c0 (Pass C)         (44,sp) cells
 *   (8,sp)  gmax / band c1 (Pass C)  (48,sp) w_pairs
 *   (12,sp) Pass C t (0..63)         (52,sp) open_slice (-1 closed)
 *   (16,sp) H                        (56,sp) va_base
 *   (20,sp) phys                     (60,sp) lock_tok
 *   (24,sp) pitch_bytes              (64,sp) old_mode
 *   (28,sp) gw                       (68,sp) batch budget
 *   (32,sp) gh                       (72,sp) r0
 *   (36,sp) tint_ptr                 (76,sp) r1
 *   (40,sp) grid (malloc'd)
 */
hl_run:
    mov   -1,d1
    mov   d1,(52,sp)                 /* open_slice = -1 */

    movhu (8,a0),d1
    cmp   0x0302,d1
    bne   97f
    movhu (20,a0),d1
    movhu (22,a0),d2
    or    d2,d1
    bne   97f
    movhu (12,a0),d1                 /* W: 64..8192, W % 8 == 0 */
    mov   d1,d2
    lsr   1,d2
    mov   d2,(48,sp)                 /* w_pairs */
    mov   d1,d2
    add   -64,d2
    cmp   8129,d2
    bcc   97f
    btst  7,d1
    bne   97f
    movhu (10,a0),d2                 /* pitch_px >= W */
    cmp   d1,d2
    bcs   97f
    add   63,d1
    lsr   6,d1
    mov   d1,(28,sp)                 /* gw */
    add   d2,d2
    mov   d2,(24,sp)                 /* pitch_bytes */
    movhu (14,a0),d3                 /* H: 4..8192 */
    mov   d3,(16,sp)
    mov   d3,d1
    add   -4,d1
    cmp   8189,d1
    bcc   97f
    mov   d3,d1
    add   63,d1
    lsr   6,d1
    mov   d1,(32,sp)                 /* gh */
    mul   d3,d2                      /* total bytes = pitch_bytes * H */
    mov   (72,a0),d1                 /* rec buffer size */
    cmp   d2,d1
    bcc   1f
97:
    ret   [d2,d3,a2,a3],96
1:
    mov   (a0),d1                    /* phys */
    mov   d1,(20,sp)
    add   d1,d2                      /* end = phys + pitch_bytes * H */
    cmp   0xa0000000,d1
    bcs   97b
    cmp   0xb0000000,d1
    bcc   2f
    cmp   0xb0000001,d2
    bcc   97b
    bra   3f
2:
    cmp   0xe0000001,d2
    bcc   97b
    cmp   0xc4000000,d1
    bcc   3f
    cmp   0xc0000001,d2
    bcc   97b
3:
    mov   d0,d1
    and   15,d0
    mov   hl_gm-1,a1
    movbu (d0,a1),d0
    mov   d0,(8,sp)                  /* gmax */
    lsr   4,d1
    add   -1,d1
    mov   12,d0
    mul   d0,d1
    mov   hl_tint,a1
    add   d1,a1
    mov   a1,(36,sp)                 /* tint_ptr */

    mov   (28,sp),d0
    mov   (32,sp),d3
    mul   d0,d3
    mov   d3,(44,sp)                 /* cells */
    mov   d3,d0
    call  E140_MALLOC,[],4
    mov   a0,(40,sp)
    cmp   0,a0
    beq   97b

    clr   d0
4:
    movbu d0,(a0)
    inc   a0
    add   -1,d3
    bne   4b

    mov   sp,a1
    call  h6_pa,[d2,d3,a2,a3],32
    cmp   0,d0
    bne   98f
    mov   sp,a1
    call  h6_pb,[d2,d3,a2,a3],32
    cmp   0,d0
    beq   98f
    mov   sp,a1
    call  h6_pc,[d2,d3,a2,a3],40
98:
    jmp   hl_x98

/* h6_map: map phys_addr (reusing active locked 128 MB slice when valid), clamp pair count to slice end.
 * Entry: d0 = phys_addr, d1 = wanted_pairs, a1 = frame -> a0 = va (0 if fail), d0 = n1 */
h6_map:
    mov   d1,(4,sp)
    mov   a1,a2
    mov   d0,d2
    lsr   27,d0
    mov   (52,a2),d1                 /* open_slice */
    cmp   d1,d0
    beq   3f
    mov   a2,a1
    call  h6_close,[a2],8
    mov   d2,d0
    call  gc_open,[d2,d3,a2,a3],32
    cmp   0,a0
    bne   2f
    call  E140_UNLOCK,[d2],8
    mov   0,a0
    ret   [d2,a2],16
2:
    mov   d0,(60,a2)                 /* lock_tok */
    mov   d1,(64,a2)                 /* old_mode */
    mov   d2,d0
    lsr   27,d0
    mov   d0,(52,a2)                 /* open_slice */
    add   -0x40000000,a0
    mov   a0,d0
    and   0xf8000000,d0
    mov   d0,(56,a2)                 /* va_base */
3:
    mov   d2,d0
    and   0x07ffffff,d0
    mov   (56,a2),d1
    or    d0,d1
    mov   d1,a0                      /* va = va_base | (phys & 0x07ffffff) */
    mov   0x08000000,d1
    sub   d0,d1
    lsr   2,d1                       /* rem_slice_pairs */
    mov   (4,sp),d0
    cmp   d1,d0
    bls   9f
    mov   d1,d0
9:
    ret   [d2,a2],16

/* =========================================================================
 * .hlc_passb (Sec 3 tail): h6_pa + h6_pb + h6_band
 * ========================================================================= */
    .section .hlc_passb,"ax"

/* h6_pa: Pass A highlight scan (4 rows per lock, 128 MB slice-safe).
 * Entry: a1 = frame -> d0 = 0 OK, 1 error */
h6_pa:
    mov   a1,a2
    mov   4,d0
    mov   d0,(68,a2)                 /* 4 sampled rows per bus lock */
    mov   2,d2                       /* y = 2 */
1:
    mov   (24,a2),d1                 /* pitch_bytes */
    mul   d2,d1
    mov   (20,a2),d0                 /* phys */
    add   d1,d0
    mov   d0,(4,sp)                  /* cur_phys */
    clr   d0
    mov   d0,(8,sp)                  /* x_pair = 0 */

    mov   d2,d0
    lsr   6,d0
    mov   (28,a2),d1
    mul   d1,d0
    mov   (40,a2),a3
    add   d0,a3                      /* a3 = grid_row */
    mov   (48,a2),d3                 /* rem_pairs = w_pairs */
2:
    mov   (4,sp),d0
    mov   d3,d1
    mov   a2,a1
    call  h6_map,[d2,a2],16
    cmp   0,a0
    beq   9f
    mov   d0,(12,sp)                 /* n1 */
    mov   (8,sp),d1                  /* x_pair */
    mov   a3,a1                      /* grid_row */
    call  h6_arow,[d2,d3,a2,a3],32
    mov   (12,sp),d1                 /* n1 */
    sub   d1,d3
    beq   4f
    mov   (8,sp),d0
    add   d1,d0
    mov   d0,(8,sp)
    asl2  d1
    mov   (4,sp),a0
    add   d1,a0
    mov   a0,(4,sp)
    bra   2b
4:
    mov   (68,a2),d0
    add   -1,d0
    mov   d0,(68,a2)
    bne   5f
    mov   a2,a1
    call  h6_close,[a2],8
    mov   4,d0
    mov   d0,(68,a2)
5:
    add   4,d2
    mov   (16,a2),d0                 /* H */
    cmp   d0,d2
    bcs   1b
    mov   a2,a1
    call  h6_close,[a2],8
    clr   d0
    ret   [d2,d3,a2,a3],32
9:
    mov   1,d0
    ret   [d2,d3,a2,a3],32

/* h6_pb: Pass B in-place 2D box filter + quadratic gain curve.
 * Entry: a1 = frame -> d0 = 1 if active (run Pass C), 0 to skip Pass C */
h6_pb:
    mov   a1,a2
    mov   (40,a2),a3                 /* row ptr = grid */
    mov   (32,a2),d2                 /* gh counter */
1:
    mov   a3,a0
    mov   (28,a2),d0
    mov   1,d1
    call  h6_box,[d2,d3,a2,a3],32
    mov   (28,a2),d0
    add   d0,a3
    add   -1,d2
    bne   1b

    clr   d2                         /* c = 0 .. gw-1 */
2:
    mov   (40,a2),a0
    add   d2,a0
    mov   (32,a2),d0
    mov   (28,a2),d1
    call  h6_box,[d2,d3,a2,a3],32
    inc   d2
    mov   (28,a2),d0
    cmp   d0,d2
    bcs   2b

    mov   (40,a2),a0
    mov   (44,a2),d3                 /* cells */
    mov   (8,a2),d2                  /* gmax */
    mov   0,a1                       /* cnt = 0 */
3:
    movbu (a0),d0
    mov   21,d1
    mul   d0,d1
    lsr   3,d1
    cmp   255,d1
    bls   4f
    mov   255,d1
4:
    mov   511,d0
    sub   d1,d0
    mul   d1,d0
    lsr   8,d0
    mul   d2,d0
    lsr   8,d0
    cmp   16,d0
    bcs   5f
    inc   a1
5:
    movbu d0,(a0)
    inc   a0
    add   -1,d3
    bne   3b

    mov   a1,d0
    cmp   0,d0
    beq   8f
    mov   d0,d1
    add   d0,d0
    add   d1,d0
    mov   (44,a2),d1
    cmp   d1,d0
    bhi   8f
    mov   1,d0
    ret   [d2,d3,a2,a3],32
8:
    clr   d0
    ret   [d2,d3,a2,a3],32

/* h6_band: compute g0/band_end, r0, r1 and non-zero column range [c0..c1] for row y.
 * Entry: d0 = y, a1 = frame -> sets (72,frame)=r0, (76,frame)=r1, (4,frame)=c0, (8,frame)=c1;
 *        returns d0 = c0 (-1 empty), d1 = band_end */
h6_band:
    mov   a1,a2
    cmp   32,d0
    bcc   10f
    clr   d0
    mov   32,d2                      /* d2 = band_end */
    bra   11f
10:
    mov   d0,d2
    add   64,d2                      /* d2 = y + 64 */
    add   -32,d0
    lsr   6,d0                       /* g0 */
11:
    mov   (28,a2),a3                 /* gw */
    mov   (32,a2),d1                 /* gh */
    add   -1,d1
    cmp   d1,d0
    bcs   1f
    mov   0,a1
    bra   2f
1:
    mov   a3,a1
2:
    mov   a3,d1                      /* d-reg mul (no 0xf9) */
    mul   d1,d0
    mov   (40,a2),a0
    add   d0,a0
    mov   a0,(72,a2)                 /* r0 */
    add   a0,a1
    mov   a1,(76,a2)                 /* r1 */

    mov   -1,d0
    mov   d0,(4,a2)                  /* c0 = -1 */
    clr   d0                         /* c = 0 */
3:
    movbu (a0),d1
    cmp   0,d1
    bne   4f
    movbu (a1),d1
    cmp   0,d1
    beq   5f
4:
    mov   d0,(8,a2)                  /* c1 = c */
    mov   (4,a2),d1
    cmp   -1,d1
    bne   5f
    mov   d0,(4,a2)                  /* first non-zero -> c0 = c */
5:
    inc   a0
    inc   a1
    inc   d0
    mov   a3,d1
    cmp   d1,d0
    bcs   3b

    mov   (4,a2),d0
    mov   d2,d1                      /* return band_end in d1 */
    ret   [d2,d3,a2,a3],32

/* =========================================================================
 * .hlc_hot (Sec 7 tail): h6_crow + h6_p1 + h6_close
 * ========================================================================= */
    .section .hlc_hot,"ax"

/* h6_crow: Pass C clamped direct strip walker (band c0..c1 + h6_z clipping).
 * Entry: a0 = va, d0 = p_start, d1 = p_end, a1 = frame -> d0 = work_pairs */
h6_crow:
    mov   a1,(16,sp)
    mov   (36,a1),a2                 /* tint_ptr */
    mov   (a2),d2
    mov   d2,(4,sp)                  /* dY */
    mov   (4,a2),d2
    mov   d2,(8,sp)                  /* dC0 */
    mov   (8,a2),d2
    mov   d2,(12,sp)                 /* dC1 */
    clr   d2
    mov   d2,(44,sp)                 /* work_pairs = 0 */

    add   16,d0                      /* q_start */
    add   16,d1                      /* q_end */
    mov   d0,d2
    asl2  d2
    sub   d2,a0
    mov   a0,(20,sp)                 /* base_q0 = va - 4*q_start */

    mov   (4,a1),d2                  /* c0 */
    asl   5,d2
    cmp   d2,d0
    bcc   1f
    mov   d2,d0
1:
    mov   (8,a1),d2                  /* c1 */
    add   2,d2
    asl   5,d2
    cmp   d2,d1
    bls   2f
    mov   d2,d1
2:
    cmp   d1,d0
    bcs   3f
    clr   d0
    ret   [d2,d3,a2,a3],64
3:
    mov   d0,(24,sp)                 /* q_start */
    mov   d1,(28,sp)                 /* q_end */
    add   -1,d1
    lsr   5,d1
    inc   d1
    mov   d1,(36,sp)                 /* k_end = ((q_end - 1) >> 5) + 1 */
    lsr   5,d0
    mov   d0,(32,sp)                 /* k */
    add   -1,d0
    bge   4f
    clr   d0
4:
    call  h6_li,[],4                 /* prev_bb = li(max(0, k - 1)), a1 == frame */
    mov   d0,(40,sp)

h6_seg:
    mov   (32,sp),d0                 /* k */
    mov   (16,sp),a1                 /* frame */
    mov   (28,a1),d1                 /* gw */
    cmp   d1,d0
    bcs   1f
    mov   (40,sp),d0                 /* k == gw: bb = aa */
    bra   2f
1:
    call  h6_li,[],4                 /* bb = li(k) */
2:
    mov   (40,sp),d3                 /* aa */
    mov   d0,(40,sp)                 /* save prev_bb = bb */
    cmp   0,d3
    bne   3f
    cmp   1,d0
    bls   h6_sn                      /* aa==0 && bb<=1 -> g=0 across strip */
3:
    mov   (32,sp),d1
    asl   5,d1                       /* q_strip = k << 5 */
    mov   (24,sp),d2
    sub   d1,d2                      /* j0 = max(0, q_start - q_strip) */
    bge   4f
    clr   d2
4:
    mov   (28,sp),a0
    sub   d1,a0
    mov   a0,d1                      /* j1 = min(32, q_end - q_strip) */
    cmp   32,d1
    bls   5f
    mov   32,d1
5:
    cmp   0,d3
    bne   6f
    /* aa == 0: skip initial zeros via h6_z[min(32, bb)] */
    cmp   32,d0
    bls   51f
    mov   32,d0
51:
    mov   h6_z,a0
    movbu (d0,a0),d0
    cmp   d0,d2
    bcc   8f
    mov   d0,d2
    bra   8f
6:
    cmp   0,d0
    bne   8f
    /* bb == 0: skip trailing zeros via 33 - h6_z[min(32, aa)] */
    mov   d3,d0
    cmp   32,d0
    bls   61f
    mov   32,d0
61:
    mov   h6_z,a0
    movbu (d0,a0),d0
    not   d0
    add   34,d0                      /* 33 - z */
    cmp   d0,d1
    bls   8f
    mov   d0,d1
8:
    cmp   d1,d2
    bcc   h6_sn                      /* j0 >= j1 */

    mov   (44,sp),d0
    add   d1,d0
    sub   d2,d0
    add   4,d0
    mov   d0,(44,sp)                 /* work_pairs += (j1 - j0) + 4 */

    mov   (40,sp),d0                 /* bb */
    sub   d3,d0
    add   d0,d0
    mov   d0,a2                      /* step */
    mul   d2,d0
    asl   6,d3
    add   d3,d0
    mov   d0,a1                      /* v = (aa << 6) + step * j0 */

    mov   (32,sp),d0
    asl   5,d0
    add   d0,d1
    add   d0,d2
    asl2  d1
    asl2  d2
    mov   (20,sp),a0                 /* base_q0 */
    mov   a0,a3
    add   d2,a0                      /* start_va */
    add   d1,a3                      /* end_va */
    bra   h6_p1

h6_sn:
    mov   (32,sp),d0
    inc   d0
    mov   d0,(32,sp)
    mov   (36,sp),d1                 /* k_end */
    cmp   d1,d0
    bcs   h6_seg
    mov   (44,sp),d0
    ret   [d2,d3,a2,a3],64

/* h6_p1: Pass C hot inner pixel loop (shares h6_crow frame: dY=(4,sp), dC0=(8,sp), dC1=(12,sp)).
 * Entry: a0 = start_va, a1 = v, a2 = step, a3 = end_va -> jumps back to h6_sn */
h6_p1:
    mov   a1,d3
    asr   6,d3                       /* g = v >> 6 (>= 1 guaranteed by h6_z) */
    add   a2,a1                      /* v += step */
    mov   (4,sp),d1                  /* dY */
    mul   d3,d1                      /* d1 = g * dY */
    movbu (a0),d0                    /* y0 */
    mov   255,d2
    sub   d0,d2
    mul   d2,d3                      /* d3 = t0 = (255 - y0) * g */
    mul   d1,d2                      /* t0 * dY */
    asr   16,d2
    add   d2,d0
    movbu d0,(a0)

    movbu (2,a0),d0                  /* y1 */
    mov   255,d2
    sub   d0,d2
    mul   d1,d2                      /* (255 - y1) * (g * dY) */
    asr   16,d2
    add   d2,d0
    movbu d0,(2,a0)

    mov   (8,sp),d0                  /* Cb (1-compare clamp) */
    mul   d3,d0
    asr   16,d0
    movbu (1,a0),d1
    add   d0,d1
    cmp   256,d1
    bcs   1f
    asr   31,d1
    not   d1
1:
    movbu d1,(1,a0)

    mov   (12,sp),d0                 /* Cr (1-compare clamp) */
    mul   d3,d0
    asr   16,d0
    movbu (3,a0),d1
    add   d0,d1
    cmp   256,d1
    bcs   2f
    asr   31,d1
    not   d1
2:
    movbu d1,(3,a0)

    add   4,a0
    cmp   a3,a0
    bcs   h6_p1
    bra   h6_sn

/* h6_close: flush/restore bus window & unlock if open_slice != -1.
 * Entry: a1 = frame */
h6_close:
    mov   a1,a2
    mov   (52,a2),d0
    cmp   -1,d0
    beq   9f
    mov   -1,d0
    mov   d0,(52,a2)
    mov   (64,a2),d0
    cmp   -1,d0
    bne   1f
    call  E140_FLUSH,[d2,d3],16
    bra   2f
1:
    call  E140_MODESET,[d2,d3,a2],20
2:
    mov   (60,a2),d0
    call  E140_UNLOCK,[d2],8
9:
    ret   [a2],8

/* =========================================================================
 * .hlc_pc (Sec 2 tail): Pass C outer loop + row-level slice map + budget=2800
 * ========================================================================= */
    .section .hlc_pc,"ax"

/* h6_pc: Pass C outer loop with band c0..c1 bounds, row-level map, and budget=2800.
 * Entry: a1 = frame */
h6_pc:
    mov   a1,a2
    mov   2800,d0
    mov   d0,(68,a2)                 /* pair budget per bus lock */
    clr   d2                         /* y = 0 */
    clr   d3                         /* band_end = 0 */
1:
    cmp   d3,d2
    bcs   4f
    mov   d2,d0
    mov   a2,a1
    call  h6_band,[d2,d3,a2,a3],32
    mov   d1,d3                      /* band_end */
    cmp   -1,d0
    bne   4f
    mov   d3,d2                      /* empty band -> y = band_end */
    bra   6f
4:
    mov   d2,d1
    add   -32,d1
    blt   40f
    and   63,d1
    bra   41f
40:
    clr   d1
41:
    mov   d1,(12,a2)                 /* store t in (12, frame) */
    mov   (24,a2),d1                 /* pitch_bytes */
    mul   d2,d1
    mov   (20,a2),d0                 /* phys */
    add   d1,d0
    mov   d0,(4,sp)                  /* cur_phys */
    clr   d0
    mov   d0,(8,sp)                  /* p_off = 0 */
    mov   d0,(16,sp)                 /* row_work = 0 */
    mov   (48,a2),d0
    mov   d0,(12,sp)                 /* rem = w_pairs */
42:
    mov   (4,sp),d0
    mov   (12,sp),d1
    mov   a2,a1
    call  h6_map,[d2,a2],16
    cmp   0,a0
    beq   9f
    mov   d0,a3                      /* a3 = n1 */
    mov   (8,sp),d0                  /* p_start */
    mov   a3,d1
    add   d0,d1                      /* p_end = p_start + n1 */
    mov   a2,a1
    call  h6_crow,[d2,d3,a2,a3],64
    mov   (16,sp),d1
    add   d0,d1
    mov   d1,(16,sp)                 /* row_work += d0 */
    mov   a3,d1                      /* n1 */
    mov   (12,sp),d0
    sub   d1,d0
    mov   d0,(12,sp)                 /* rem -= n1 */
    beq   43f
    mov   (8,sp),d0
    add   d1,d0
    mov   d0,(8,sp)                  /* p_off += n1 */
    asl2  d1
    mov   (4,sp),a0
    add   d1,a0
    mov   a0,(4,sp)
    bra   42b
43:
    mov   (16,sp),d0
    add   16,d0
    mov   (68,a2),d1
    sub   d0,d1
    mov   d1,(68,a2)
    cmp   0,d1
    bgt   5f
    mov   a2,a1
    call  h6_close,[a2],8
    mov   2800,d0
    mov   d0,(68,a2)
5:
    inc   d2
6:
    mov   (16,a2),d0
    cmp   d0,d2
    bcs   1b
9:
    ret   [d2,d3,a2,a3],40

/* =========================================================================
 * .hlc_open (Sec 6 tail Part B): h6_li + TruePic VIII gc_open
 * ========================================================================= */
    .section .hlc_open,"ax"

/* h6_li: vertical linear interpolation at grid column.
 * Entry: d0 = col (0 <= col < gw), a1 = frame (reads t=(12,a1)) -> d0 */
h6_li:
    mov   (72,a1),a0
    movbu (d0,a0),d1
    mov   (76,a1),a0
    movbu (d0,a0),d0
    sub   d1,d0
    mov   d1,a0
    mov   (12,a1),d1
    mul   d1,d0
    mov   a0,d1
    asl   6,d1
    add   d1,d0
    asr   6,d0
    ret   [],4

gc_open:
    mov   d0,a3
    clr   d0
    call  E140_LOCK,[d2],8
    mov   d0,a2
    mov   -1,d2
    mov   a3,d0
    cmp   0xb0000000,d0
    bcc   1f
    mov   a3,a0
    bra   8f
1:
    lsr   27,d0
    add   -0x16,d0
    mov   d0,d3
    call  E140_MODEGET,[],0
    mov   gc_mtab,a1
    movbu (d3,a1),d1
    cmp   d1,d0
    beq   2f
    mov   d0,d2
    mov   a3,a0
    call  E140_WINMAP,[d2,d3,a2,a3],28
    bra   8f
2:
    mov   gc_btab,a1
    movbu (d3,a1),d1
    asl   24,d1
    mov   a3,d0
    and   0x07ffffff,d0
    or    d1,d0
    mov   d0,a0
8:
    mov   a2,d0
    mov   d2,d1
    ret   [d2,d3,a2,a3],32

gc_btab:
    .byte 0xb0,0xb8,0xb0,0xb0,0xb0,0xb8
gc_mtab:
    .byte 0,0,2,3,4,4

/* =========================================================================
 * .hlc_box (Sec 4 tail): in-place 2-pass box filter
 * ========================================================================= */
    .section .hlc_box,"ax"

/* h6_box: in-place 2-pass [1 2 1 + 2]>>2 box filter (0 temp malloc).
 * Entry: a0 = start, d0 = n (>= 1), d1 = stride */
h6_box:
    mov   a0,(4,sp)
    mov   d0,(8,sp)
    mov   2,d2
    mov   d2,(12,sp)
1:
    mov   (4,sp),a2
    mov   (8,sp),a3
    clr   d2                         /* L = 0 */
    movbu (a2),d3                    /* M = ptr[0] */
2:
    clr   d0
    cmp   1,a3
    beq   3f
    movbu (d1,a2),d0                 /* R = ptr[stride] */
3:
    mov   d0,a1                      /* save R */
    add   d2,d0
    add   d3,d0
    add   d3,d0
    add   2,d0
    lsr   2,d0
    movbu d0,(a2)
    mov   d3,d2                      /* L = M */
    mov   a1,d3                      /* M = R */
    add   d1,a2
    add   -1,a3
    bne   2b
    mov   (12,sp),d0
    add   -1,d0
    mov   d0,(12,sp)
    bne   1b
    ret   [d2,d3,a2,a3],32

/* =========================================================================
 * .hlc_x98 (Sec 2 tail head): cleanup & free grid
 * ========================================================================= */
    .section .hlc_x98,"ax"

hl_x98:
    mov   sp,a1
    call  h6_close,[a2],8
    mov   (40,sp),a0
    call  E140_FREE,[],4
    ret   [d2,d3,a2,a3],96

/* =========================================================================
 * .hlc_ztab (Sec 1 tail): h6_z[x] = ceil(32 / x), x=0..32 (read-only)
 * ========================================================================= */
    .section .hlc_ztab,"a"
h6_z:
    .byte {ztab}

/* =========================================================================
 * .hlc_data (Sec 6 tail Part C): read-only tint & strength LUTs (never written)
 * ========================================================================= */
    .section .hlc_data,"a"
    .balign 4
hl_tint:
{tint}
hl_gm:
    .byte {gmax}
