/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — Photo Borders (#144 Phase 1 & 2)
 *
 * Placement: layout v2 relocation window (helpers["reloc"], Sec 6 ext).
 * Exports:
 *   - bd_run(a0 = rec, d0 = level -5..+5, d1 = aspect_id 1..9)
 *   - cr_bdc(d0 = W, d1 = aspect_id 1..9, a0 = frame) -> d0 = W_eff, a0 = frame
 *   - lv_bdr_build @ 0x60e2755c (Topic 39 +260 LV border tag builder)
 *   - lv_bdr_bind  @ 0x60d9a1b6 (Widget 29 image ptr binder)
 *   - lv_bdr_draw  @ 0x60d058a0 (osd_icon_draw translucent band + 1px inner line painter)
 *
 * Rules: zero clr aN; zero 0xf9/0xfb forms; zero writes into .text (mr/mp
 * stored strictly on bd_run's stack frame); zero malloc.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global bd_run
    .global cr_bdc
    .global lv_bdr_build
    .global lv_bdr_bind
    .global lv_bdr_draw
    .global lv_bdr_paint
    .global lv_bdr_ptr_ptr
    .global lv_rect_tbl
    .global data_start

    .equ BD_WORD,    0x80ff80ff
    .equ BD_BLACK,   0x80008000
    .equ BD_BUDGET,  6000
    .equ CR_MR,      32
    .equ CR_MP,      16

    .equ P_LV_BDR_TAG,       250     /* u16 in P block (bytes 48..248 used by ring/scp) */
    .equ LV_BDR_TAG_PREFIX,  0xB000
    .equ LV_BDR_TAG_HI6,     0x2C    /* (0xB000 >> 10) */
.ifdef ENABLE_LENS_CORR
    .equ LV_SIGN_BIT,        0x80    /* the lens-correction sign is on (feature_lens_corr) */
    .equ LV_SIGN_ONLY,       0xB087
.endif
.ifdef ENABLE_PRO_CAPTURE
    .equ LV_PC_BIT,          0x200   /* the Pro Capture arrows are on (feature_pro_capture) */
    .equ LV_SIGN_BASE,       0xB080  /* base tag for LV signs without border (lvl 5..7) */
.endif
.ifdef ENABLE_LIVE_INFO
    .equ LV_INFO_FLIP,       0x400   /* changes with every new text (feature_live_info) */
.endif
    .equ LV_PAL_BAND_WHITE,  0x17    /* 51% translucent white */
    .equ LV_PAL_EDGE_WHITE,  0x16    /* ~98% opaque white */
    .equ LV_PAL_BAND_BLACK,  0x2B    /* 80% translucent black */
    .equ LV_PAL_EDGE_BLACK,  0x17    /* 51% translucent white hairline */

_start:

/* bd_run: `call bd_run,[d2,d3,a2,a3],96`, a0 = buffer record, d0 = level (-5..+5), d1 = aspect_id (1..9).
 * Frame (passed in a1/a0 to helpers = sp):
 *   (4,sp)  cur_phys                (44,sp) b_start (right span start pair)
 *   (8,sp)  P (W_eff / 2 pairs)     (48,sp) budget (pairs remaining in lock)
 *   (12,sp) H (H_eff rows)          (52,sp) open_slice (-1 closed)
 *   (16,sp) pitch_bytes             (56,sp) va_base
 *   (20,sp) bus (phys base)         (60,sp) lock_tok
 *   (24,sp) B (top/bottom rows)     (64,sp) old_mode
 *   (28,sp) Bp (left/right pairs)   (68,sp) band (0..2)
 *   (32,sp) y (also aspect_id temp) (72,sp) mr (outward margin rows)
 *   (36,sp) band_end                (76,sp) mp (outward margin pairs)
 *   (40,sp) a_pairs (left pairs)
 */
bd_run:
    mov   d1, (32, sp)               /* save aspect_id across checks */
    mov   BD_WORD, d2                /* 1..5: white */
    cmp   0, d0
    bge   1f
    not   d0                         /* -1..-5: black */
    inc   d0
    mov   BD_BLACK, d2
1:
    cmp   1, d0
    bcs   .Lbd_ret
    cmp   5, d0
    bhi   .Lbd_ret
    add   -1, d0
    asl2  d0
    mov   bd_tab, a1
    add   d0, a1
    mov   (a1), d3                   /* d3 = width factor (983..4915) */

    /* Record & DRAM bounds checks (matches hl_run + W % 4 == 0, H >= 64) */
    movhu (8, a0), d0                /* fmt == 0x0302 */
    cmp   0x0302, d0
    bne   .Lbd_ret
    movhu (20, a0), d0               /* off_x | off_y == 0 */
    movhu (22, a0), d1
    or    d1, d0
    bne   .Lbd_ret
    movhu (12, a0), d0               /* W: 64..8192, W % 4 == 0 */
    mov   d0, d1
    add   -64, d1
    cmp   8129, d1
    bcc   .Lbd_ret
    btst  3, d0
    bne   .Lbd_ret
    mov   d0, a2                     /* a2 = W */
    lsr   1, d0
    mov   d0, (8, sp)                /* P = W / 2 */
    movhu (10, a0), d1               /* pitch_px >= W */
    cmp   a2, d1
    bcs   .Lbd_ret
    btst  1, d1                      /* R2: pitch in pixels must be even (32-bit word writes) */
    bne   .Lbd_ret
    add   d1, d1
    mov   d1, (16, sp)               /* pitch_bytes */
    movhu (14, a0), d1               /* H: 64..8192 */
    mov   d1, a3
    add   -64, a3
    cmp   8129, a3
    bcc   .Lbd_ret
    mov   d1, (12, sp)               /* H */
    mov   (16, sp), d0
    mul   d1, d0                     /* total_bytes = pitch_bytes * H */
    mov   mdr, d1
    cmp   0, d1
    bne   .Lbd_ret                   /* 32-bit overflow */
    mov   (72, a0), d1               /* rec buffer size >= total_bytes */
    cmp   d0, d1
    bcs   .Lbd_ret

    mov   (0, a0), d1                /* phys */
    btst  3, d1                      /* R2: phys must be 4-byte aligned (32-bit word writes) */
    bne   .Lbd_ret
    mov   d1, (20, sp)
    add   d1, d0                     /* end = phys + total_bytes */
    cmp   d1, d0
    bcs   .Lbd_ret                   /* 32-bit wrap */
    cmp   0xa0000000, d1
    bcs   .Lbd_ret
    cmp   0xb0000000, d1
    bcc   2f
    cmp   0xb0000001, d0
    bcc   .Lbd_ret
    bra   3f
2:
    cmp   0xe0000001, d0
    bcc   .Lbd_ret
    cmp   0xc4000000, d1
    bcc   3f
    cmp   0xc0000001, d0
    bcc   .Lbd_ret
3:
    /* Crop-aware sub-rectangle + outward margin */
    mov   a2, d0                     /* d0 = W */
    mov   (32, sp), d1               /* d1 = aspect_id */
    mov   sp, a0                     /* a0 = frame */
    call  cr_bdc, [d2, d3, a2, a3], 28
    mov   d0, a2                     /* W_eff */
    mov   (12, sp), d1               /* H_eff */
    cmp   d1, d0
    bls   4f
    mov   d1, d0                     /* S = min(W_eff, H_eff) */
4:
    mul   d3, d0
    lsr   16, d0                     /* B = (S * bd_tab[|level|-1]) >> 16 */
    cmp   0, d0
    bne   5f
    mov   1, d0
5:
    mov   d0, (24, sp)               /* B */
    add   1, d0
    lsr   1, d0
    mov   d0, (28, sp)               /* Bp = (B + 1) >> 1 */

    /* Apply outward preview margin mr / mp from stack locals */
    mov   (72, sp), d0               /* mr */
    cmp   0, d0
    beq   6f
    mov   (24, sp), d1
    add   d0, d1
    mov   d1, (24, sp)               /* B += mr */
    mov   (12, sp), d1
    add   d0, d1
    add   d0, d1
    mov   d1, (12, sp)               /* H += 2 * mr */
    mov   (16, sp), d1
    mul   d0, d1
    mov   (20, sp), d0
    sub   d1, d0
    mov   d0, (20, sp)               /* bus -= mr * pitch_bytes */
6:
    mov   (76, sp), d0               /* mp */
    cmp   0, d0
    beq   7f
    mov   (28, sp), d1
    add   d0, d1
    mov   d1, (28, sp)               /* Bp += mp */
    mov   (8, sp), d1
    add   d0, d1
    add   d0, d1
    mov   d1, (8, sp)                /* P += 2 * mp */
    asl2  d0
    mov   (20, sp), d1
    sub   d0, d1
    mov   d1, (20, sp)               /* bus -= 4 * mp */
7:
    /* Defensive clamp: B <= H/2, Bp <= P/2 */
    mov   (12, sp), d0
    lsr   1, d0
    mov   (24, sp), d1
    cmp   d0, d1
    bls   8f
    mov   d0, (24, sp)
8:
    mov   (8, sp), d0
    lsr   1, d0
    mov   (28, sp), d1
    cmp   d0, d1
    bls   9f
    mov   d0, (28, sp)
9:
    mov   -1, d0
    mov   d0, (52, sp)               /* open_slice = -1 */
    mov   BD_BUDGET, d0
    mov   d0, (48, sp)               /* budget */
    clr   d0
    mov   d0, (68, sp)               /* band = 0 */
    mov   d0, (32, sp)               /* y = 0 */

.Lbd_band:
    mov   (68, sp), d0
    cmp   1, d0
    beq   .Lbd_b1
    mov   (8, sp), d1                /* band 0 & 2: full row a_pairs = P, b_start = P */
    mov   d1, (40, sp)
    mov   d1, (44, sp)
    mov   (24, sp), d1               /* band 0 ends at B */
    cmp   0, d0
    beq   .Lbd_bend
    mov   (12, sp), d1               /* band 2 ends at H */
    bra   .Lbd_bend
.Lbd_b1:
    mov   (28, sp), d1               /* band 1: a_pairs = Bp, b_start = P - Bp, ends at H - B */
    mov   d1, (40, sp)
    mov   (8, sp), d0
    sub   d1, d0
    mov   d0, (44, sp)
    mov   (12, sp), d1
    mov   (24, sp), d0
    sub   d0, d1
.Lbd_bend:
    mov   d1, (36, sp)               /* band_end */

.Lbd_row:
    mov   (32, sp), d0               /* y */
    mov   (36, sp), d1               /* band_end */
    cmp   d1, d0
    bcc   .Lbd_next_band

    mov   (16, sp), d1               /* pitch_bytes */
    mul   d1, d0
    mov   (20, sp), d1               /* bus */
    add   d1, d0
    mov   d0, (4, sp)                /* row_phys */

    mov   (40, sp), d1               /* a_pairs */
    cmp   0, d1
    beq   .Lbd_right
    mov   sp, a1
    call  bd_fill_span, [d2, d3, a2, a3], 28
    cmp   0, d0
    bne   .Lbd_close_ret

.Lbd_right:
    mov   (8, sp), d1                /* P */
    mov   (44, sp), d0               /* b_start */
    sub   d0, d1                     /* right_pairs = P - b_start */
    beq   .Lbd_row_done
    asl2  d0
    mov   (4, sp), d3                /* row_phys */
    add   d3, d0                     /* span_phys = row_phys + 4 * b_start */
    mov   sp, a1
    call  bd_fill_span, [d2, d3, a2, a3], 28
    cmp   0, d0
    bne   .Lbd_close_ret

.Lbd_row_done:
    mov   (40, sp), d0               /* a_pairs */
    mov   (8, sp), d1                /* P */
    add   d1, d0
    mov   (44, sp), d1               /* b_start */
    sub   d1, d0                     /* row_pairs = a_pairs + (P - b_start) */
    mov   (48, sp), d1               /* budget */
    sub   d0, d1
    mov   d1, (48, sp)
    cmp   0, d1
    bgt   .Lbd_next_row
    mov   sp, a1
    call  bd_close, [a2], 8
    mov   BD_BUDGET, d0
    mov   d0, (48, sp)

.Lbd_next_row:
    mov   (32, sp), d0
    inc   d0
    mov   d0, (32, sp)
    bra   .Lbd_row

.Lbd_next_band:
    mov   (68, sp), d0
    inc   d0
    mov   d0, (68, sp)
    cmp   3, d0
    blt   .Lbd_band

.Lbd_close_ret:
    mov   sp, a1
    call  bd_close, [a2], 8
.Lbd_ret:
    ret   [d2, d3, a2, a3], 96

/* bd_fill_span(d0 = cur_phys, d1 = rem_pairs > 0, d2 = fill_word, a1 = frame) -> d0 = 0 OK / 1 err */
bd_fill_span:
    mov   d0, (4, sp)                /* cur_phys */
    mov   d1, d3                     /* rem_pairs */
    mov   a1, a2                     /* frame */
.Lfs_lp:
    mov   (4, sp), d0
    mov   d3, d1
    mov   a2, a1
    call  bd_map, [d2, a2], 16
    cmp   0, a0
    beq   .Lfs_err
    cmp   0, d0
    beq   .Lfs_err
    mov   d0, a3                     /* n1 */
    mov   d0, d1
1:
    mov   d2, (a0)
    add   4, a0
    add   -1, d1
    bne   1b
    mov   a3, d0
    sub   d0, d3                     /* rem_pairs -= n1 */
    beq   .Lfs_ok
    asl2  d0
    mov   (4, sp), d1
    add   d0, d1
    mov   d1, (4, sp)                /* cur_phys += 4 * n1 */
    bra   .Lfs_lp
.Lfs_ok:
    clr   d0
    ret   [d2, d3, a2, a3], 28
.Lfs_err:
    mov   1, d0
    ret   [d2, d3, a2, a3], 28

/* cr_bdc(d0 = W, d1 = aspect_id, a0 = bd_run frame) -> d0 = W_eff, a0 = frame */
cr_bdc:
    mov   a0, a3                     /* frame */
    mov   d0, a2                     /* W */
    clr   d0
    mov   d0, (72, a3)               /* mr = 0 */
    mov   d0, (76, a3)               /* mp = 0 */

    mov   d1, d0
    add   -1, d0
    cmp   9, d0
    bcs   1f
    mov   0x3081, d0
    clr   d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    add   -1, d0
    cmp   9, d0
    bcc   9f
1:
    asl   3, d0
    mov   cr_bdt, a0
    add   d0, a0                     /* a0 -> record */
    movbu (0, a0), d1                /* side */
    cmp   0, d1
    beq   9f

    mov   a2, d0                     /* side == 1: X = W */
    cmp   1, d1
    beq   2f
    mov   (12, a3), d0               /* side == 2: X = H */
2:
    movbu (1, a0), d1                /* num */
    mul   d1, d0
    movhu (4, a0), d1                /* add */
    add   d1, d0
    movbu (3, a0), d2                /* q */
    movbu (2, a0), d1                /* den */
    asl   d2, d1                     /* den << q */
    clr   d3
    mov   d3, mdr
    divu  d1, d0
    asl   d2, d0                     /* Xc */

    movbu (0, a0), d1                /* side */
    cmp   1, d1
    bne   5f
    mov   (12, a3), d1               /* H */
    cmp   d1, d0
    bcc   9f
    mov   d0, (12, a3)               /* H = Hc */
    sub   d0, d1                     /* H - Hc */
    lsr   1, d1
    lsr   1, d1
    add   d1, d1                     /* y0 = ((H - Hc) >> 1) & ~1 */
    mov   d1, d3
    cmp   CR_MR, d3
    bls   3f
    mov   CR_MR, d3
3:
    mov   d3, (72, a3)               /* mr */
    mov   (16, a3), d0               /* pitch_bytes */
    mul   d0, d1
    mov   (20, a3), d0
    add   d1, d0
    mov   d0, (20, a3)               /* bus += y0 * pitch_bytes */
    bra   9f

5:
    mov   a2, d1                     /* W */
    cmp   d1, d0
    bcc   9f
    mov   d0, a2                     /* W = Wc */
    sub   d0, d1                     /* W - Wc */
    mov   d1, d3
    lsr   2, d3
    cmp   CR_MP, d3
    bls   6f
    mov   CR_MP, d3
6:
    mov   d3, (76, a3)               /* mp */
    mov   (20, a3), d2
    add   d1, d2
    mov   d2, (20, a3)               /* bus += (W - Wc) */
    lsr   1, d0
    mov   d0, (8, a3)                /* P = Wc / 2 */

9:
    mov   a2, d0
    mov   a3, a0
    ret   [d2, d3, a2, a3], 28

/* bd_map(d0 = phys_addr, d1 = wanted_pairs, a1 = frame) -> a0 = cached_va (0 on fail), d0 = n1 */
bd_map:
    mov   d1, (4, sp)
    mov   a1, a2
    mov   d0, d2
    lsr   27, d0
    mov   (52, a2), d1               /* open_slice */
    cmp   d1, d0
    beq   3f
    mov   a2, a1
    call  bd_close, [a2], 8
    mov   d2, d0
    call  bd_open, [d2, d3, a2, a3], 32
    cmp   0, a0
    bne   2f
    call  E140_UNLOCK, [d2], 8
    mov   0, a0
    ret   [d2, a2], 16
2:
    mov   d0, (60, a2)               /* lock_tok */
    mov   d1, (64, a2)               /* old_mode */
    mov   d2, d0
    lsr   27, d0
    mov   d0, (52, a2)               /* open_slice */
    add   -0x40000000, a0
    mov   a0, d0
    and   0xf8000000, d0
    mov   d0, (56, a2)               /* va_base */
3:
    mov   d2, d0
    and   0x07ffffff, d0
    mov   (56, a2), d1
    or    d0, d1
    mov   d1, a0                     /* cached va */
    mov   0x08000000, d1
    sub   d0, d1
    lsr   2, d1                      /* rem_slice_pairs */
    mov   (4, sp), d0
    cmp   d1, d0
    bls   9f
    mov   d1, d0
9:
    ret   [d2, a2], 16

/* bd_close(a1 = frame) */
bd_close:
    mov   a1, a2
    mov   (52, a2), d0
    cmp   -1, d0
    beq   9f
    mov   -1, d0
    mov   d0, (52, a2)
    mov   (64, a2), d0
    cmp   -1, d0
    bne   1f
    call  E140_FLUSH, [d2, d3], 16
    bra   2f
1:
    call  E140_MODESET, [d2, d3, a2], 20
2:
    mov   (60, a2), d0
    call  E140_UNLOCK, [d2], 8
9:
    ret   [a2], 8

/* bd_open(d0 = phys) -> a0 = uncached_va (0 on fail), d0 = lock_tok, d1 = old_mode (-1 if unchanged) */
bd_open:
    mov   d0, a3
    clr   d0
    call  E140_LOCK, [d2], 8
    mov   d0, a2
    mov   -1, d2
    mov   a3, d0
    cmp   0xb0000000, d0
    bcc   1f
    mov   a3, a0
    bra   8f
1:
    lsr   27, d0
    add   -0x16, d0
    mov   d0, d3
    call  E140_MODEGET, [], 0
    mov   bd_mtab, a1
    movbu (d3, a1), d1
    cmp   d1, d0
    beq   2f
    mov   d0, d2
    mov   a3, a0
    call  E140_WINMAP, [d2, d3, a2, a3], 28
    bra   8f
2:
    mov   bd_btab, a1
    movbu (d3, a1), d1
    asl   24, d1
    mov   a3, d0
    and   0x07ffffff, d0
    or    d1, d0
    mov   d0, a0
8:
    mov   a2, d0
    mov   d2, d1
    ret   [d2, d3, a2, a3], 32

/* ============================================================================
 * Phase 2: Live-View Border Band / Frame Guide Preview (#144)
 * ============================================================================ */

/* Hook 1 @ 0x60e2755c (8 B): Topic 39 +260 (obj+1820) builder, invoked via `calls (a1)` with a0 = model_obj.
 * Gates on stills-only, stock LV screen states, active ART look, and ux_border_level != 0. */
lv_bdr_build:
    movm  [d2, d3, a2, a3], (sp)
    add   -24, sp
    mov   a0, a3                     /* a3 = model_obj */
    clr   d0
    movhu d0, (1820, a3)             /* default Topic 39 +260 = 0 (Off) */
    mov   d0, (4, sp)
.ifdef ENABLE_LIVE_INFO
    mov   d0, (12, sp)               /* 1 = a live view screen for photos: Live Info may show */
.endif
.ifdef ENABLE_PRO_CAPTURE
    call  E140_PC_LV_TICK, [], 0     /* switches the arrows on and off */
    clr   d0
.endif
.ifdef ENABLE_LENS_CORR
    mov   d0, (8, sp)                /* 1 = a live view screen: LV signs may show without a border */
.else
.ifdef ENABLE_PRO_CAPTURE
    mov   d0, (8, sp)
.endif
.endif

    /* 1. Stills / Photo mode ONLY (reject Movie & S&Q) */
    mov   (1400, a3), d0             /* *(obj + 1392 + 8) == 0 */
    cmp   0, d0
    bne   .Llv_bail
    mov   0x8551, d0                 /* sid 44 movie flag */
    clr   d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    cmp   0, d0
    bne   .Llv_bail
    mov   (E140_LV_MOVIE_STAT), d0   /* *(u32*)(0x61fa74fc) NOT in 15..19 */
    add   -15, d0
    cmp   5, d0
    bcs   .Llv_bail

    /* 2. Stock Live View screen-state gates (matching 0x60e271df..0x60e27247) */
    mov   (1460, a3), d0             /* *(obj + 1392 + 68) != 1 */
    cmp   1, d0
    beq   .Llv_bail
    mov   (1404, a3), d0             /* *(obj + 1392 + 12) == 3 */
    cmp   3, d0
    bne   .Llv_chk_scr
    mov   (2620, a3), d0
    cmp   0, d0
    beq   .Llv_bail
    mov   (1396, a3), d0             /* *(obj + 1392 + 4) != 1 */
    cmp   1, d0
    beq   .Llv_bail
    call  E140_SETTINGS_MGR, [], 4
    mov   (a0), a2
    mov   (8, a2), a2
    mov   sp, a1
    add   4, a1
    mov   3281, d0
    calls (a2)
    mov   (4, sp), d0
    cmp   38, d0
    beq   .Llv_bail
    cmp   39, d0
    beq   .Llv_bail

.Llv_chk_scr:
    mov   (2624, a3), d1
    mov   E140_LV_SCR_TBL, a0        /* 13 valid LV screen state IDs */
    clr   d2
1:
    mov   (a0), d0
    cmp   d1, d0
    beq   .Llv_scr_ok
    add   4, a0
    inc   d2
    cmp   13, d2
    blt   1b
    bra   .Llv_bail

.Llv_scr_ok:
.ifdef ENABLE_LIVE_INFO
    mov   1, d0
    mov   d0, (12, sp)
.endif
.ifdef ENABLE_LENS_CORR
    mov   1, d0
    mov   d0, (8, sp)
.else
.ifdef ENABLE_PRO_CAPTURE
    mov   1, d0
    mov   d0, (8, sp)
.endif
.endif
    /* 3. LOOKS.BIN loaded + active ART look ONLY (excludes CC pm==9 & unassigned) */
    call  E140_RESOLVE_LOOK, [d2, d3, a2, a3], 32
    cmp   0, a0
    beq   .Llv_bail
    mov   a0, a2                     /* a2 = P */

    /* 4. Border level active (ux_border_level != 0) */
    call  E140_UX_BORDER_LEVEL, [d2, d3, a2, a3], 24
    cmp   0, d0
    beq   .Llv_bail_p
    clr   d2                         /* is_black = 0 */
    cmp   0, d0
    bge   2f
    not   d0
    inc   d0
    mov   1, d2                      /* is_black = 1 */
2:
    cmp   1, d0
    blt   .Llv_bail_p
    cmp   5, d0
    bgt   .Llv_bail_p
    add   -1, d0                     /* lvl_idx = |L| - 1 (0..4) */
    asl   6, d2
    or    d0, d2                     /* d2 = (is_black << 6) | lvl_idx */

    /* 5. Aspect ratio (prop 0x3081 idx 0 -> asp_idx 0..6, default 0) */
    mov   0x3081, d0
    clr   d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    clr   d1
    cmp   1, d0
    beq   .Llv_asp_ok
    mov   1, d1
    cmp   2, d0
    beq   .Llv_asp_ok
    mov   2, d1
    cmp   3, d0
    beq   .Llv_asp_ok
    mov   3, d1
    cmp   4, d0
    beq   .Llv_asp_ok
    mov   4, d1
    cmp   9, d0
    beq   .Llv_asp_ok
    mov   5, d1
    cmp   6, d0
    beq   .Llv_asp_ok
    mov   6, d1
    cmp   7, d0
    beq   .Llv_asp_ok
    clr   d1
.Llv_asp_ok:
    asl   3, d1
    or    d1, d2

    /* 6. Display mode disp (0=LCD, 1=EVF, 2=HDMI 16:9) */
    mov   (2692, a3), d1
    clr   d0                         /* disp = 0 (LCD) */
    cmp   1, d1
    beq   .Llv_disp_ok
    mov   (1020, a3), d0
    cmp   1, d0
    bne   3f
    mov   2, d0                      /* disp = 2 (HDMI 16:9) */
    bra   .Llv_disp_ok
3:
    cmp   5, d1
    bne   4f
    mov   (1448, a3), d0             /* *(obj + 1392 + 56) */
    cmp   1, d0
    beq   .Llv_disp_zero
    cmp   2, d0
    beq   .Llv_disp_zero
4:
    mov   1, d0                      /* disp = 1 (EVF) */
    bra   .Llv_disp_ok
.Llv_disp_zero:
    clr   d0
.Llv_disp_ok:
    asl   8, d0
    or    d0, d2
    mov   LV_BDR_TAG_HI6, d0
    asl   10, d0
    or    d0, d2
.ifdef ENABLE_LENS_CORR
    movbu (LC_OFF), d0
    cmp   0, d0
    beq   6f
    or    LV_SIGN_BIT, d2
6:
.endif
.ifdef ENABLE_PRO_CAPTURE
    movbu (PC_BADGE_AT), d0
    cmp   0, d0
    beq   6f
    or    LV_PC_BIT, d2             /* its own bit: every change makes a new tag and a redraw */
6:
.endif
    movhu d2, (1820, a3)
    movhu d2, (P_LV_BDR_TAG, a2)
.ifdef ENABLE_LIVE_INFO
    bra   .Llv_info
.else
    ret   [d2, d3, a2, a3], 40
.endif

.Llv_bail:
    call  E140_P_GET, [d2], 8
    cmp   0, a0
    beq   9f
    mov   a0, a2
.Llv_bail_p:
    clr   d0
    movhu d0, (P_LV_BDR_TAG, a2)
9:
.ifdef ENABLE_LENS_CORR
    mov   (8, sp), d0
    cmp   0, d0
    beq   7f
    clr   d2
    movbu (LC_OFF), d0
    cmp   0, d0
    beq   6f
    mov   LV_SIGN_ONLY, d2           /* level 7 = no border */
6:
.ifdef ENABLE_PRO_CAPTURE
    movbu (PC_BADGE_AT), d0
    cmp   0, d0
    beq   8f
    asl   3, d0                      /* no border: the aspect bits carry the badge state 1, bit 6 the lens sign, */
    cmp   0, d2                      /* so every change makes a new tag and a redraw */
    beq   5f
    or    0x40, d0
5:
    mov   LV_SIGN_BASE+5, d2         /* lvl_idx 5: skips the border */
    or    d0, d2
8:
.endif
    cmp   0, d2
    beq   7f
    movhu d2, (1820, a3)
7:
.else
.ifdef ENABLE_PRO_CAPTURE
    mov   (8, sp), d0
    cmp   0, d0
    beq   7f
    movbu (PC_BADGE_AT), d0
    cmp   0, d0
    beq   7f
    asl   3, d0
    mov   LV_SIGN_BASE+5, d2
    or    d0, d2
    movhu d2, (1820, a3)
7:
.endif
.endif
.ifdef ENABLE_LIVE_INFO
.Llv_info:
    mov   (12, sp), d0
    cmp   0, d0
    beq   1f
    mov   a3, d0                     /* C: the model in d0; (4..11,sp) are the callee's */
    add   -12, sp
    call  li_tick, [], 0             /* LV_INFO_ONLY without a tag, and LV_INFO_FLIP with every other text */
    add   12, sp
1:
.endif
    ret   [d2, d3, a2, a3], 40

/* Hook 2 @ 0x60d9a1b6 (7 B): Widget 29 updater. Caller saves [d2, a2, a3] ONLY (NOT d3!).
 * On (tag & 0xFC00) == 0xB000, caches tag -> P+250 and binds &lv_bdr_ptr_ptr. */
lv_bdr_bind:
    mov   d1, d0
.ifdef ENABLE_LIVE_INFO
    lsr   11, d0                     /* bit 10 is LV_INFO_FLIP */
    cmp   LV_BDR_TAG_HI6 >> 1, d0
.else
    lsr   10, d0
    cmp   LV_BDR_TAG_HI6, d0
.endif
    bne   .Lbind_stock
    call  lv_bdr_bind_do, [d2, d3, a2, a3], 24
    jmp   E140_LV_BDR_BIND_RESUME
.Lbind_stock:
    clr   d0
    call  E140_GUI_SET_ICON, [d2, a2], 12
    jmp   E140_LV_BDR_BIND_RESUME

lv_bdr_bind_do:
    mov   a0, a3                     /* widget_29 */
    mov   d1, d3                     /* tag */
.ifdef ENABLE_LIVE_INFO
    and   ~LV_INFO_FLIP & 0xFFFF, d3
.endif
.ifdef ENABLE_PRO_CAPTURE
    movhu (12, a3), d0               /* its width: 720 LCD, 640 EVF; places the badge */
    movhu d0, (PC_LV_W_AT)
.endif
    call  E140_P_GET, [d2], 8
    cmp   0, a0
    beq   1f
    movhu d3, (P_LV_BDR_TAG, a0)
1:
    mov   a3, a0
    clr   d0
    mov   lv_bdr_ptr_ptr, a1
    call  E140_WIDGET_SET_IMAGE_PTR, [d2, d3, a2, a3], 24
    ret   [d2, d3, a2, a3], 24

/* Hook 3 @ 0x60d058a0 (8 B): osd_icon_draw after art_ux osd_icon_hook (a1 preserved). */
lv_bdr_draw:
    mov   lv_bdr_ptr_ptr, d0
    cmp   d0, a1
    bne   .Ldraw_stock
    mov   a3, a0                     /* a0 = gc */
    call  lv_bdr_paint, [d2, d3, a2, a3], 48
.ifdef ENABLE_LENS_CORR
    movbu (LC_OFF), d0
    cmp   0, d0
    beq   1f
    mov   a3, a0
    call  lc_sign_paint, [d2, d3, a2, a3], 36
1:
.endif
.ifdef ENABLE_PRO_CAPTURE
    movbu (PC_BADGE_AT), d0
    cmp   0, d0
    beq   2f
    mov   a3, a0
    call  pc_sign_paint, [d2, d3, a2, a3], 36
2:
.endif
.ifdef ENABLE_LIVE_INFO
    mov   a3, d0
    add   -12, sp
    call  li_paint, [], 0
    add   12, sp
.endif
    ret   [d2, d3, a2, a3], 40
.Ldraw_stock:
    mov   (a1), d0
    cmp   0, d0
    beq   1f
    jmp   E140_LV_BDR_DRAW_RESUME
1:
    ret   [d2, d3, a2, a3], 40

/* lv_bdr_paint(a0 = gc): decode P+250 tag and draw 4 bands + 4 1px inner lines via GD_FillRect.
 * Frame [d2,d3,a2,a3],48 -> locals (4..31,sp):
 *   (4,sp)=band_col, (8,sp)=edge_col, (12..19,sp)=r{x0,y0,x1,y1},
 *   (20..27,sp)=pic{x0,y0,x1,y1} */
lv_bdr_paint:
    mov   a0, a3                     /* a3 = gc */
    call  E140_P_GET, [d2], 8
    cmp   0, a0
    beq   .Lpaint_done
    movhu (P_LV_BDR_TAG, a0), d2     /* d2 = tag */
    mov   d2, d0
    lsr   10, d0
    cmp   LV_BDR_TAG_HI6, d0
    bne   .Lpaint_done

    mov   d2, d0
    lsr   8, d0
.ifdef ENABLE_PRO_CAPTURE
    and   1, d0                      /* bit 9 is LV_PC_BIT; the builder only sets 0 / 1 */
.else
    and   3, d0
.endif
    cmp   3, d0
    bcc   .Lpaint_done               /* disp >= 3 */
    mov   d0, (4, sp)                /* temp disp */

    mov   d2, d1
    lsr   3, d1
    and   7, d1
    cmp   7, d1
    bcc   .Lpaint_done               /* asp_idx >= 7 */
    mov   d1, (8, sp)                /* temp asp_idx */

    mov   d2, d3
    and   7, d3
    cmp   5, d3
    bcc   .Lpaint_done               /* lvl_idx >= 5 */

    /* Lookup {x0, y0, x1, y1} at lv_rect_tbl + (disp * 7 + asp_idx) * 8 */
    mov   d0, a0
    asl   3, d0
    sub   a0, d0                     /* disp * 7 */
    add   d1, d0
    asl   3, d0
    mov   lv_rect_tbl, a1
    add   d0, a1
    mov   (0, a1), d0
    mov   d0, (20, sp)
    mov   (4, a1), d0
    mov   d0, (24, sp)

    /* Compute short side S = (disp==2) ? ((asp_idx==4)?360:h) : min(w, h) */
    movhu (26, sp), d1
    movhu (22, sp), d0
    sub   d0, d1
    inc   d1                         /* h */
    mov   d1, a0
    movhu (24, sp), d0
    movhu (20, sp), d1
    sub   d1, d0
    inc   d0                         /* w */
    mov   a0, d1                     /* h */
    mov   (4, sp), a1                /* disp */
    cmp   2, a1
    bne   1f
    mov   (8, sp), d0                /* asp_idx */
    cmp   4, d0
    bne   2f
    mov   360, d0
    bra   3f
2:
    mov   d1, d0
    bra   3f
1:
    cmp   d1, d0
    bls   3f
    mov   d1, d0
3:
    asl2  d3
    mov   bd_tab, a0
    add   d3, a0
    mov   (a0), d1
    mul   d1, d0
    lsr   16, d0
    cmp   0, d0
    bne   4f
    mov   1, d0
4:
    mov   d0, d3                     /* d3 = By */
    cmp   2, a1
    bne   5f
    mov   54, d1
    mul   d1, d0
    lsr   6, d0
    cmp   0, d0
    bne   5f
    mov   1, d0
5:
    btst  0x40, d2                   /* is_black */
    bne   6f
    mov   LV_PAL_BAND_WHITE, d1
    mov   LV_PAL_EDGE_WHITE, a0
    bra   7f
6:
    mov   LV_PAL_BAND_BLACK, d1
    mov   LV_PAL_EDGE_BLACK, a0
7:
    mov   d1, (4, sp)                /* band_col */
    mov   a0, (8, sp)                /* edge_col */
    mov   d0, d2                     /* d2 = Bx */
    mov   sp, a2
    add   12, a2                     /* a2 = &r */

    /* 1. Top band: {x0, y0, x1, y0 + By - 1} */
    movhu (20, sp), d0
    movhu d0, (0, a2)
    movhu (22, sp), d1
    movhu d1, (2, a2)
    movhu (24, sp), d0
    movhu d0, (4, a2)
    add   d3, d1
    add   -1, d1
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (4, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 2. Bottom band: {x0, y1 - By + 1, x1, y1} */
    movhu (20, sp), d0
    movhu d0, (0, a2)
    movhu (26, sp), d1
    movhu d1, (6, a2)
    sub   d3, d1
    inc   d1
    movhu d1, (2, a2)
    movhu (24, sp), d0
    movhu d0, (4, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (4, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 3. Left band: {x0, y0 + By, x0 + Bx - 1, y1 - By} */
    movhu (20, sp), d0
    movhu d0, (0, a2)
    add   d2, d0
    add   -1, d0
    movhu d0, (4, a2)
    movhu (22, sp), d1
    add   d3, d1
    movhu d1, (2, a2)
    movhu (26, sp), d1
    sub   d3, d1
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (4, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 4. Right band: {x1 - Bx + 1, y0 + By, x1, y1 - By} */
    movhu (24, sp), d0
    movhu d0, (4, a2)
    sub   d2, d0
    inc   d0
    movhu d0, (0, a2)
    movhu (22, sp), d1
    add   d3, d1
    movhu d1, (2, a2)
    movhu (26, sp), d1
    sub   d3, d1
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (4, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* Guard interior before 1 px inner-edge lines */
    movhu (20, sp), d0
    add   d2, d0
    movhu (24, sp), d1
    sub   d2, d1
    cmp   d1, d0
    bgt   .Lpaint_done
    movhu (22, sp), d0
    add   d3, d0
    movhu (26, sp), d1
    sub   d3, d1
    cmp   d1, d0
    bgt   .Lpaint_done

    /* 5. Top inner: {x0 + Bx, y0 + By, x1 - Bx, y0 + By} */
    movhu (20, sp), d0
    add   d2, d0
    movhu d0, (0, a2)
    movhu (24, sp), d0
    sub   d2, d0
    movhu d0, (4, a2)
    movhu (22, sp), d1
    add   d3, d1
    movhu d1, (2, a2)
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (8, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 6. Bottom inner: {x0 + Bx, y1 - By, x1 - Bx, y1 - By} */
    movhu (20, sp), d0
    add   d2, d0
    movhu d0, (0, a2)
    movhu (24, sp), d0
    sub   d2, d0
    movhu d0, (4, a2)
    movhu (26, sp), d1
    sub   d3, d1
    movhu d1, (2, a2)
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (8, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 7. Left inner: {x0 + Bx, y0 + By + 1, x0 + Bx, y1 - By - 1} */
    movhu (20, sp), d0
    add   d2, d0
    movhu d0, (0, a2)
    movhu d0, (4, a2)
    movhu (22, sp), d1
    add   d3, d1
    inc   d1
    movhu d1, (2, a2)
    movhu (26, sp), d1
    sub   d3, d1
    add   -1, d1
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (8, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

    /* 8. Right inner: {x1 - Bx, y0 + By + 1, x1 - Bx, y1 - By - 1} */
    movhu (24, sp), d0
    sub   d2, d0
    movhu d0, (0, a2)
    movhu d0, (4, a2)
    movhu (22, sp), d1
    add   d3, d1
    inc   d1
    movhu d1, (2, a2)
    movhu (26, sp), d1
    sub   d3, d1
    add   -1, d1
    movhu d1, (6, a2)
    mov   a3, a0
    mov   a2, a1
    mov   (8, sp), d0
    call  lv_bdr_fill_rect, [d2, d3, a2, a3], 48

.Lpaint_done:
    ret   [d2, d3, a2, a3], 48

/* lv_bdr_fill_rect(a0 = gc, a1 = &rect_src, d0 = color_idx)
 * Frame [d2,d3,a2,a3],48 -> (4..12,sp) GD_FillRect args, (16..23,sp) r, (24..31,sp) c. */
lv_bdr_fill_rect:
    mov   a0, a3                     /* a3 = gc */
    mov   d0, d3                     /* d3 = color_idx */
    mov   (0, a1), d0
    mov   d0, (16, sp)
    mov   (4, a1), d1
    mov   d1, (20, sp)
    movhu (16, sp), d0
    exth  d0
    movhu (20, sp), d1
    exth  d1
    cmp   d1, d0
    bgt   .Lfr_done
    movhu (18, sp), d0
    exth  d0
    movhu (22, sp), d1
    exth  d1
    cmp   d1, d0
    bgt   .Lfr_done

    mov   a3, a0
    mov   sp, a1
    add   16, a1
    call  E140_GD_OFFSET_RECT, [], 4

    mov   sp, a0
    add   16, a0
    mov   a3, a1
    add   24, a1
    mov   sp, a2
    mov   a2, d0
    add   24, d0
    call  E140_GD_INTERSECT_RECT, [d2, d3, a2, a3], 32
    exth  d0
    cmp   0, d0
    beq   .Lfr_done

    movhu (24, sp), d0
    exth  d0
    movhu (26, sp), d1
    exth  d1
    movhu (28, sp), d2
    exth  d2
    mov   d2, a1
    movhu (30, sp), d2
    exth  d2
    mov   d2, (4, sp)
    mov   d3, (8, sp)
    movhu (66, a3), d2
    exth  d2
    mov   d2, (12, sp)
    mov   a3, a0
    call  E140_GD_FILL_RECT, [d2, d3, a2, a3], 60
.Lfr_done:
    ret   [d2, d3, a2, a3], 48

/* ============================================================================
 * Read-only Data Tables (never executed)
 * ============================================================================ */
    .balign 4
data_start:
bd_tab:
    .long 983, 1966, 2949, 3932, 4915

cr_bdt:
    /* by Image Aspect id 1..9: {u8 side, u8 num, u8 den, u8 q, u16 add, u16 0} */
    .byte 0, 0, 0, 0
    .hword 0, 0                      /* 1: 4:3 */
    .byte 1, 2, 3, 3
    .hword 23, 0                     /* 2: 3:2 */
    .byte 1, 9, 16, 3
    .hword 127, 0                    /* 3: 16:9 */
    .byte 2, 1, 1, 4
    .hword 0, 0                      /* 4: 1:1 */
    .byte 2, 5, 4, 4
    .hword 32, 0                     /* 5: 5:4 */
    .byte 1, 24, 65, 4
    .hword 520, 0                    /* 6: XPan 65:24 */
    .byte 1, 9, 21, 4
    .hword 168, 0                    /* 7: 21:9 */
    .byte 0, 0, 0, 0
    .hword 0, 0                      /* 8: 7:5 */
    .byte 2, 3, 4, 4
    .hword 32, 0                     /* 9: 3:4 */

bd_btab:
    .byte 0xb0, 0xb8, 0xb0, 0xb0, 0xb0, 0xb8
bd_mtab:
    .byte 0, 0, 2, 3, 4, 4

    .balign 4
lv_bdr_ptr_ptr:
    .long lv_bdr_fake_hdr
lv_bdr_fake_hdr:
    .hword 10                        /* +0  fmt = 10 -> 0x60d4453c returns 1 (transparent) */
    .hword 640                       /* +2  w   = 640 */
    .hword 480                       /* +4  h   = 480 */
    .hword 8                         /* +6  bpp = 8 */
    .hword 1                         /* +8  flags = 1 */
    .hword 0                         /* +10 pad */
    .long  0                         /* +12 size = 0 */
    .long  0                         /* +16 data = 0 */
    .long  0                         /* +20 trans = 0 */

    .balign 4
lv_rect_tbl:
    /* 21 x {u16 x0, u16 y0, u16 x1, u16 y1} = 168 B (3 display modes x 7 aspects) */
    /* Mode 0: Rear LCD (720x480, square px) */
    .hword  40,   0, 679, 479        /* 0 -> id 1 (4:3,  640x480) */
    .hword   0,   0, 719, 479        /* 1 -> id 2 (3:2,  720x480) */
    .hword   0,  37, 719, 441        /* 2 -> id 3 (16:9, 720x405) */
    .hword 120,   0, 599, 479        /* 3 -> id 4 (1:1,  480x480) */
    .hword 180,   0, 539, 479        /* 4 -> id 9 (3:4,  360x480) */
    .hword   0, 105, 719, 374        /* 5 -> id 6 (XPan, 720x270) */
    .hword   0,  87, 719, 392        /* 6 -> id 7 (21:9, 720x306) */
    /* Mode 1: EVF (640x480, square px) */
    .hword   0,   0, 639, 479        /* 0 -> id 1 (4:3,  640x480) */
    .hword   0,  27, 639, 452        /* 1 -> id 2 (3:2,  640x426) */
    .hword   0,  60, 639, 419        /* 2 -> id 3 (16:9, 640x360) */
    .hword  80,   0, 559, 479        /* 3 -> id 4 (1:1,  480x480) */
    .hword 140,   0, 499, 479        /* 4 -> id 9 (3:4,  360x480) */
    .hword   0, 120, 639, 359        /* 5 -> id 6 (XPan, 640x240) */
    .hword   0, 104, 639, 375        /* 6 -> id 7 (21:9, 640x272) */
    /* Mode 2: HDMI 16:9 TV (720x480, anamorphic DAR ~54/64) */
    .hword  90,   0, 629, 479        /* 0 -> id 1 (4:3,  540x480) */
    .hword  56,   0, 663, 479        /* 1 -> id 2 (3:2,  608x480) */
    .hword   0,   0, 719, 479        /* 2 -> id 3 (16:9, 720x480) */
    .hword 157,   0, 562, 479        /* 3 -> id 4 (1:1,  406x480) */
    .hword 208,   0, 511, 479        /* 4 -> id 9 (3:4,  304x480) */
    .hword   0,  80, 719, 399        /* 5 -> id 6 (XPan, 720x320) */
    .hword   0,  59, 719, 420        /* 6 -> id 7 (21:9, 720x362) */
