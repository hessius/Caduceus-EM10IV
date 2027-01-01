/* feature_look_curves (--look-curves): R / G / B tone curves per look, port/docs/v0.5.4_look_curves.md. E140, emulator-only.
 * Curve maths based on cv_prm / cv_d / st_run of Caduceus for OM-3 (androidfanman, Apache-2.0).
 * lc_find: a1 = extension record, a2 = P, d1 = looks_meta. Out d0 = record or 0, a0 = T. Uses d0 d1 a0.
 * lc_tables: a0 = record, a1 = base table, d0 = split word, d1 = obj, a2 = T. Out a0 = R table. Uses d0 d1 a0 a1 MDR.
* lc_load reads CURVES.BIN; lc_check is the v4 extension test for sd_loader (its Section 3 window has no room).
 * patch.py appends split_decode, st_k and st_k_tbl from feature_gamma/gamma.s. */
    .am33_2
    .text
    .global _start
_start:
lc_find:                         /* a2 = P, d0 = slot, d1 = looks_meta -> d0 = record or 0, a0 = T, a1 = ext, or 0 = stock */
    mov   (8,a2),a1              /* LOOKS.BIN buffer; X (curve data, see lc_load) sits behind the file */
    mov   d1,d2
    exthu d2                     /* n */
    lsr   16,d1                  /* version */
    mov   d2,d3
    asl   6,d3
    add   64,d3                  /* 64 + 64 n */
    cmp   4,d1
    bne   lf_v3
    asl   4,d2
    add   d3,d2                  /* v4 file size 64 + 80 n */
    add   a1,d2
    mov   d2,a3                  /* X */
    mov   d0,d1
    asl   4,d1
    add   d3,d1
    add   a1,d1
    mov   d1,a1                  /* v4 ext record */
    bra   lf_rec
lf_v3:
    add   a1,d3
    mov   d3,a3                  /* X */
    add   8,d3
    mov   d3,a1                  /* 16 zero bytes: no base curve, no split */
lf_rec:
    mov   (a3),d1                /* slot count of CURVES.BIN, 0 = none */
    cmp   d1,d0
    bcc   lf_no
    asl   3,d0
    add   24,d0
    mov   a3,d1
    add   d1,d0
    mov   d0,a0                  /* record */
    mov   (a0),d1
    mov   (4,a0),d2
    mov   d2,d3
    lsr   28,d3
    cmp   0,d3
    bne   lf_no
    or    d1,d2
    cmp   0,d2
    beq   lf_no
    mov   a3,a0
    add   288,a0                 /* T */
    ret   [d2,d3,a3],16
lf_no:
    mov   (12,a2),d1
    lsr   16,d1
    cmp   4,d1
    beq   1f
    mov   0,a1                   /* v3 without a curve: stock */
1:
    clr   d0
    ret   [d2,d3,a3],16

lc_tables:
    mov   a0,(4,sp)
    mov   a1,(8,sp)
    mov   d0,(12,sp)
    mov   a2,(16,sp)
    mov   d1,a3
    add   1484,a3
    mov   (a3),d1
    cmp   0,d1
    beq   1f
    add   5736,d1
    mov   d1,a3
    clr   d1
    mov   d1,(a3)
1:
    mov   (a2),d1
    cmp   a1,d1
    bne   lt_build
    mov   (4,a2),d1
    cmp   d0,d1
    bne   lt_build
    mov   (a0),d0
    mov   (8,a2),d1
    cmp   d0,d1
    bne   lt_build
    mov   (4,a0),d0
    mov   (12,a2),d1
    cmp   d0,d1
    bne   lt_build
    jmp   lt_out
lt_build:
    clr   d0
    mov   d0,(a2)
    mov   d0,(36,sp)
    mov   (12,sp),d0
    call  split_decode,[],4
    mov   d0,(20,sp)
    mov   d1,(24,sp)
    mov   (12,sp),d0
    lsr   8,d0
    call  split_decode,[],4
    mov   d0,(28,sp)
    mov   d1,(32,sp)
lt_ch:
    mov   (36,sp),d0
    mov   (20,sp),d1
    mov   (24,sp),d2
    call  st_k,[],4
    mov   d1,(40,sp)
    mov   (36,sp),d0
    mov   (28,sp),d1
    mov   (32,sp),d2
    call  st_k,[],4
    mov   d1,(44,sp)
    mov   (36,sp),d0
    mov   (4,sp),a0
    mov   (16,sp),a1
    add   1552,a1
    call  lc_prm,[d2,d3,a2,a3],36
    mov   d0,(52,sp)
    mov   (36,sp),d0
    asl   9,d0
    mov   (16,sp),a1
    add   16,a1
    add   d0,a1
    mov   (8,sp),a0
    clr   d0
    mov   d0,(48,sp)
    mov   256,a3
lt_loop:
    movhu (a0),d0
    cmp   4095,d0
    bls   1f
    mov   4095,d0
1:
    mov   d0,(56,sp)
    mov   4095,d1
    sub   d0,d1
    mov   d0,d2
    mul   d1,d2
    lsr   12,d2
    mul   d1,d2
    lsr   12,d2
    mov   (40,sp),d3
    mul   d3,d2
    mov   d0,d3
    mul   d0,d3
    lsr   12,d3
    mul   d1,d3
    lsr   12,d3
    mov   (44,sp),d1
    mul   d1,d3
    add   d3,d2
    asr   8,d2
    mov   (52,sp),d1
    cmp   0,d1
    beq   5f
    mov   d1,a2
    call  lc_d,[d2,d3,a2,a3],36
    add   d0,d2
5:
    mov   (56,sp),d0
    add   d2,d0
    bge   2f
    clr   d0
2:
    cmp   4095,d0
    ble   3f
    mov   4095,d0
3:
    mov   (48,sp),d1
    cmp   d1,d0
    bge   4f
    mov   d1,d0
4:
    mov   d0,(48,sp)
    movhu d0,(a1)
    add   2,a0
    add   2,a1
    add   -1,a3
    cmp   0,a3
    bne   lt_loop
    mov   (36,sp),d0
    inc   d0
    mov   d0,(36,sp)
    cmp   3,d0
    beq   6f
    jmp   lt_ch
6:
    mov   (16,sp),a2
    mov   (4,sp),a0
    mov   (12,sp),d0
    mov   d0,(4,a2)
    mov   (a0),d0
    mov   d0,(8,a2)
    mov   (4,a0),d0
    mov   d0,(12,a2)
    mov   (8,sp),d0
    mov   d0,(a2)
lt_out:
    mov   (16,sp),a0
    add   16,a0
    ret   [d2,d3,a2,a3],76

/* Called from sd_loader's looks_load once LOOKS.BIN is accepted, before its pointer is published: a2 = buf,
 * d3 = file size. Reads C:\EM10MOD\CURVES.BIN (16 B header + 8 n) into X = buf + d3:
 *   X+0 u32 slot count (0 = no curves), X+8 16 B zero ext (the header is read there, then cleared),
 *   X+24 records (up to 32 x 8 B), X+288 T (table block, T+0 = 0 = not built).
 * Missing, short, long or bad file: slot count stays 0, the looks are not touched. */
lc_load:
    mov   a2,d0
    add   d3,d0
    mov   d0,a2                  /* X */
    clr   d0
    mov   d0,(a2)
    mov   d0,(288,a2)
    mov   lc_path,a0
    mov   lc_mode,a1
    call  E140_FOPEN,[],4
    cmp   0,a0
    beq   ll_zero
    mov   a0,a3
    mov   a2,a0
    add   8,a0
    mov   1,d0
    mov   273,d1                 /* one more than the largest valid file */
    mov   a3,a1
    call  E140_FREAD,[d2,d3,a2,a3],24
    mov   d0,d2                  /* bytes read */
    mov   a3,a0
    call  E140_FCLOSE,[d2,a2,a3],16
    cmp   24,d2
    bcs   ll_zero
    mov   (8,a2),d0
    cmp   0x43343145,d0          /* 'E14C' */
    bne   ll_zero
    movhu (12,a2),d0             /* version */
    cmp   1,d0
    bne   ll_zero
    movhu (14,a2),d1             /* n */
    cmp   32,d1
    bhi   ll_zero
    mov   d1,d0
    asl   3,d0
    add   16,d0
    cmp   d0,d2
    bne   ll_zero
    mov   (20,a2),d0             /* reserved */
    cmp   0,d0
    bne   ll_zero
    mov   d1,d2                  /* n */
    asl   3,d1
    mov   a2,a0
    add   24,a0
    call  lc_crc,[d3],8
    mov   (16,a2),d1
    cmp   d1,d0
    bne   ll_zero
    mov   d2,(a2)
ll_zero:
    clr   d0
    mov   d0,(8,a2)
    mov   d0,(12,a2)
    mov   d0,(16,a2)
    mov   d0,(20,a2)
    ret   [d2,d3,a2,a3],20

/* Called from sd_loader's looks_check (v4): a2 = buf, d2 = n, d3 = file size. Out d0 = the file size this header
 * asks for (0 = refuse); if it is d3, the extension CRC matched. Same test as the loader's own, moved here to make
 * room in its Section 3 window for the lc_load call. */
lc_check:
    mov   80,d0
    mul   d2,d0
    add   64,d0                  /* 64 + 80 n */
    cmp   d0,d3
    bne   lk_ret                 /* the caller refuses the size */
    mov   d2,d1
    asl   6,d1
    add   64,d1
    mov   a2,a0
    add   d1,a0
    mov   d2,d1
    asl   4,d1
    call  lc_crc,[d3],8
    mov   (32,a2),d1
    cmp   d1,d0
    bne   lk_bad
    mov   d3,d0
lk_ret:
    ret   [d2,d3],12
lk_bad:
    clr   d0
    ret   [d2,d3],12

/* a0 = data, d1 = length (> 0) -> d0 = CRC-32 (zlib), a0 = end */
lc_crc:
    mov   -1,d0
1:
    movbu (a0),d3
    xor   d3,d0
    mov   8,d3
2:
    btst  1,d0
    beq   3f
    lsr   1,d0
    xor   0xedb88320,d0
    bra   4f
3:
    lsr   1,d0
4:
    add   -1,d3
    bne   2b
    inc   a0
    add   -1,d1
    bne   1b
    not   d0
    ret   [d3],8

/* a0 = record, d0 = channel, a1 = block -> d0 = block or 0 (flat) */
lc_prm:
    mov   a0,a2
    mov   a1,a3
    mov   d0,d3
    asl   2,d3
    add   d0,d3
    clr   d0
    mov   d0,(4,sp)
    mov   5,d2
1:
    mov   d3,d1
    lsr   1,d1
    movbu (d1,a2),d0
    btst  1,d3
    beq   2f
    lsr   4,d0
2:
    and   15,d0
    asl   28,d0
    asr   28,d0
    cmp   -7,d0
    bge   3f
    mov   -7,d0
3:
    mov   (4,sp),d1
    or    d0,d1
    mov   d1,(4,sp)
    mov   48,d1
    mul   d1,d0
    mov   d0,(a1)
    inc4  a1
    inc   d3
    add   -1,d2
    bne   1b
    mov   (4,sp),d0
    cmp   0,d0
    beq   lp_out
    /* slopes d[0..3] = 4 (Y[i+1] - Y[i]) at (4..16,sp) */
    mov   a3,a0
    mov   sp,a1
    add   4,a1
    mov   4,d2
4:
    mov   (4,a0),d0
    mov   (a0),d1
    sub   d1,d0
    asl   2,d0
    mov   d0,(a1)
    inc4  a0
    inc4  a1
    add   -1,d2
    bne   4b
    /* A[0] = d0 >> 2, B[3] = d3 >> 2 */
    mov   (4,sp),d0
    asr   2,d0
    mov   d0,(20,a3)
    mov   (16,sp),d0
    asr   2,d0
    mov   d0,(48,a3)
    mov   sp,a1
    add   4,a1
    mov   a3,a0
    mov   3,d3
5:
    mov   (a1),d0
    mov   (4,a1),d1
    clr   d2
    cmp   0,d0
    beq   7f
    cmp   0,d1
    beq   7f
    mov   d0,d2
    xor   d1,d2
    blt   6f
    mov   d0,d2
    add   d1,d2
    mul   d1,d0
    add   d0,d0
    ext   d0
    div   d2,d0
    asr   2,d0
    mov   d0,d2
    bra   7f
6:
    clr   d2
7:
    mov   d2,(36,a0)
    mov   d2,(24,a0)
    inc4  a0
    inc4  a1
    add   -1,d3
    bne   5b
    mov   a3,d0
lp_out:
    ret   [d2,d3,a2,a3],36

/* d0 = t 0..4095, a2 = block -> d0 = D(t); keeps a0 a1 d2 d3 a2 a3 */
lc_d:
    mov   d0,d2
    lsr   10,d2
    asl   2,d2
    add   d2,a2
    and   1023,d0
    asl   2,d0
    mov   d0,(4,sp)
    mov   d0,d3
    mul   d0,d0
    lsr   12,d0
    mov   d0,(8,sp)
    mul   d3,d0
    lsr   12,d0
    mov   d0,(12,sp)
    /* h01 = 3 s2 - 2 s3 */
    mov   (8,sp),d1
    mov   d1,d2
    add   d1,d2
    add   d1,d2
    sub   d0,d2
    sub   d0,d2
    mov   4096,d3
    sub   d2,d3
    mov   (4,a2),d1
    mul   d1,d2
    mov   (a2),d1
    mul   d1,d3
    add   d3,d2
    /* h11 = s3 - s2, h10 = h11 - s2 + s */
    mov   (8,sp),d1
    sub   d1,d0
    mov   d0,d3
    sub   d1,d3
    mov   (4,sp),d1
    add   d1,d3
    mov   (20,a2),d1
    mul   d1,d3
    add   d3,d2
    mov   (36,a2),d1
    mul   d1,d0
    add   d2,d0
    asr   12,d0
    ret   [d2,d3,a2,a3],36
