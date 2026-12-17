/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — Dynamic ART Atlas #1 / #2 / #3
 * (#20 Track 1 + sidebar UX polish, Section 6 ext 0x6121c040..0x6121d000)
 *
 * Hooks sole vgCreateImageDataDMP call at 0x60c50d86 inside c3d_load_atlas:
 *   Entry: d0=0x401, d1=w, a0=buf_ptr, a1=h, a3=&desc{u16 id,w,h}
 *   Handles:
 *     - Atlas #1 (id=1,  512x256, rshift=14): Film Sim unfoc icons A1[1..31]
 *     - Atlas #2 (id=2,  512x512, rshift=14): Film Sim foc icons A2[21..51],
 *         Grain A2[0..4,52..56,73..75], Halation A2[10..14,62..66],
 *         Halo Color A2[15..19,67..71]
 *     - Atlas #3 (id=3, 1024x512, rshift=15): Film Sim tiles A3[37..79],
 *         Grain A3[0..1,17..21], Halation A3[7..11,27..31],
 *         Halo Color A3[12..16,32..36]
 *     - With --border (extra sidebar rows Glow / split tone / Sharpness / Border): the tiles of stock effects 5..9
 *       (A2[5..9], A2[57..61], A3[2..6], A3[22..26]; no row shows them while LOOKS.BIN is loaded) plus new sprites in
 *       free atlas area: A2[76..80] and, in Atlas #0 (id=0, 512x512, loaded with the same menu), A0[23..30].
 *       The row icons are name cards (A2) plus 34 value strips 56x24, A1[32..51] and A2[81..94], drawn on top of them by
 *       ux_sb_draw_pair (docs/art_sidebar_values.md).
 *       patch.py adds their rects and icon ids (docs/art_sidebar_rows.md). The option tiles of Halation have no header
 *       then: LOOK / OFF / LOW / MED / HIGH are shared by every row with those values.
 *
 * Cold boot (LOOKS.BIN absent):
 *   - Atlas #1 & #2: 0 writes (100% stock).
 *   - Atlas #3: A3[0..36] 0 writes; A3[37..79] painted with numbered slot tiles.
 *
 * Rules: zero clr aN; zero 0xf9/0xfb forms; zero writes outside atlas buffer;
 *        bit-identical SP & registers into vgCreateImageDataDMP.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global art_atlas_hook
    .global art_atlas_draw
    .global data_start

    .equ N_A2_FIXED, (33 + 12 * ENABLE_EXT_SB + ENABLE_BORDER)  /* a2_fixed_tbl entries */
    .equ N_A3_FIXED, (27 + 6 * ENABLE_EXT_SB + 4 * ENABLE_BORDER)  /* a3_fixed_tbl entries */
    .equ N_A1_STRIPS, 20                        /* strip_tbl entries in Atlas #1 (ENABLE_EXT_SB) */
    .equ N_A2_STRIPS, (4 + 10 * ENABLE_BORDER)  /* ... and in Atlas #2 */
    .equ N_A0_FIXED, 8                          /* a0_fixed_tbl entries (ENABLE_EXT_SB) */

    .equ COL_TRANS,  0x00000000
    .equ COL_BG,     0x1C1F26FF
    .equ COL_BDR_U,  0x5A6270FF
    .equ COL_LIME,   0xC8F028FF
    .equ COL_AMBER,  0xE8A838FF
    .equ COL_SILVER, 0xB8C2D4FF
    .equ COL_WHITE,  0xFFFFFFFF

    .equ SW_LOOK,    0x8A94A6FF
    .equ SW_RED,     0xE63939FF
    .equ SW_AMBER,   0xF09020FF
    .equ SW_WARM,    0xF0C848FF
    .equ SW_BLUE,    0x3888F0FF

/* art_atlas_draw stack frame: [d2,d3,a2,a3],144 -> ret at 0, locals +4..+127, saved 128..143 */
    .equ FB,            4
    .equ ST_BUF,        (FB + 0)
    .equ ST_AID,        (FB + 4)
    .equ ST_RSHIFT,     (FB + 8)
    .equ ST_AT_W,       (FB + 12)
    .equ ST_AT_H,       (FB + 16)
    .equ ST_LPTR,       (FB + 20)
    .equ ST_NLOOKS,     (FB + 24)
    .equ ST_IDX,        (FB + 28)
    .equ ST_RX,         (FB + 32)
    .equ ST_RY,         (FB + 36)
    .equ ST_SW,         (FB + 40)
    .equ ST_SH,         (FB + 44)
    .equ ST_PADX,       (FB + 48)
    .equ ST_PADY,       (FB + 52)
    .equ ST_BDRW,       (FB + 56)
    .equ ST_ACCH,       (FB + 60)
    .equ ST_SWATCHH,    (FB + 64)
    .equ ST_COL_BDR,    (FB + 68)
    .equ ST_COL_ACC,    (FB + 72)
    .equ ST_COL_SW,     (FB + 76)
    .equ ST_SLOT,       (FB + 80)
    .equ ST_GLYPHS,     (FB + 84)   /* 8 bytes (up to 6 glyphs + padding) */
    .equ ST_NCHARS,     (FB + 92)
    .equ ST_CX,         (FB + 96)
    .equ ST_CY,         (FB + 100)
    .equ ST_SCALE,      (FB + 104)
    .equ ST_FGCOL,      (FB + 108)
    .equ ST_CIDX,       (FB + 112)
    .equ ST_GW,         (FB + 116)
    .equ ST_GY,         (FB + 120)
    .equ ST_GX,         (FB + 124)

_start:
art_atlas_hook:
    cmp     0, a0                    /* buf_ptr != NULL */
    beq     .Lpass

    movm    [d2, d3, a2, a3], (sp)
    add     -20, sp
    mov     d0, (4, sp)
    mov     d1, (8, sp)
    mov     a0, (12, sp)
    mov     a1, (16, sp)

    movhu   (a3), d2
.if ENABLE_EXT_SB
    cmp     0, d2
    beq     .Lchk_a2                 /* Atlas #0 has the size of Atlas #2 */
.endif
    cmp     1, d2
    beq     .Lchk_a1
    cmp     2, d2
    beq     .Lchk_a2
    cmp     3, d2
    bne     .Lrestore
    cmp     1024, d1
    bne     .Lrestore
    cmp     512, a1
    bne     .Lrestore
    bra     .Lenter_draw

.Lchk_a1:
    cmp     512, d1
    bne     .Lrestore
    cmp     256, a1
    bne     .Lrestore
    bra     .Lenter_draw

.Lchk_a2:
    cmp     512, d1
    bne     .Lrestore
    cmp     512, a1
    bne     .Lrestore

.Lenter_draw:
    mov     d2, d0                   /* d0 = atlas_id (1..3); a0 = buf_ptr */
    call    art_atlas_draw, [d2, d3, a2, a3], 160

.Lrestore:
    mov     (4, sp), d0
    mov     (8, sp), d1
    mov     (12, sp), a0
    mov     (16, sp), a1
    add     20, sp
    movm    (sp), [d2, d3, a2, a3]

.Lpass:
    call    E140_VG_CREATE_IMG, [d2, d3, a2, a3], 32
    jmp     E140_ATLAS_RESUME

/* ============================================================================
 * ensure_looks_loaded(): synchronously (re)load LOOKS.BIN if the SD is mounted
 * but the heap P block hasn't reached sd_state==1 yet. Fixes the first-open
 * ART-menu race where c3d_load_atlas repaints before the HLS appevent autoload
 * has parsed LOOKS.BIN. Mirrors sd_gate's load logic without the HLS_TID gate.
 * NOTE: shares P_SD_TRIES with sd_gate — every menu open that still finds
 * sd_state==0 consumes the same 8-try budget (exhausted tries -> looks_load
 * marks sd_state=0xff, after which this becomes a no-op).
 * ============================================================================ */
ensure_looks_loaded:
    /* Require SD mounted (same 0xf000 gate as sd_hook) */
    mov     E140_MEDIA_STATUS, d0
    cmp     0xf000, d0
    bne     .Lell_done

    /* p_ensure -> a0 = P (idempotent; allocates on first use) */
    call    E140_P_ENSURE, [d2, a2], 12
    cmp     0, a0
    beq     .Lell_done

    /* Load only if still trying (sd_state==0) and retries remain */
    movbu   (6, a0), d0              /* P_SD_STATE */
    cmp     0, d0
    bne     .Lell_done
    movbu   (7, a0), d1              /* P_SD_TRIES (shared budget with sd_gate) */
    cmp     8, d1                    /* SD_TRIES */
    bcc     .Lell_done
    inc     d1
    movbu   d1, (7, a0)
    call    E140_LOOKS_LOAD, [d2, d3, a2, a3], 36
.Lell_done:
    ret     [d2, d3, a2, a3], 20

/* ============================================================================
 * art_atlas_draw(a0 = buf_ptr, d0 = atlas_id)
 * ============================================================================ */
art_atlas_draw:
    mov     a0, (ST_BUF, sp)
    mov     d0, (ST_AID, sp)

.if ENABLE_EXT_SB
    cmp     0, d0                    /* Atlas #0 also belongs to other screens: never start an SD load from there */
    beq     .Lad_probe
.endif
    /* Synchronously (re)load LOOKS.BIN on the first-open race */
    call    ensure_looks_loaded, [d2, d3, a2, a3], 20
.if ENABLE_EXT_SB
.Lad_probe:
.endif

    /* Probe heap P for LOOKS.BIN */
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lno_looks
    movbu   (6, a0), d0              /* P_SD_STATE == 1 */
    cmp     1, d0
    bne     .Lno_looks
    mov     (8, a0), d1              /* P_LOOKS_PTR */
    cmp     0, d1
    beq     .Lno_looks
    movhu   (12, a0), d0             /* n_looks */
    cmp     1, d0
    blt     .Lno_looks
    cmp     32, d0
    bgt     .Lno_looks
    mov     d1, (ST_LPTR, sp)
    mov     d0, (ST_NLOOKS, sp)
    bra     .Ldispatch

.Lno_looks:
    clr     d0
    mov     d0, (ST_LPTR, sp)
    mov     d0, (ST_NLOOKS, sp)

.Ldispatch:
    mov     (ST_AID, sp), d0
    cmp     1, d0
    beq     .Ldo_atlas1
    cmp     2, d0
    beq     .Ldo_atlas2
    cmp     3, d0
    beq     .Ldo_atlas3
.if ENABLE_EXT_SB
    cmp     0, d0
    beq     .Ldo_atlas0
.endif
    ret     [d2, d3, a2, a3], 160

.if ENABLE_EXT_SB
/* ---------------- Atlas #0: 512x512 (rshift=14), A0[23..30] new option tiles only ------- */
.Ldo_atlas0:
    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Ldone                   /* no looks -> 100% stock */

    mov     14, d0
    mov     d0, (ST_RSHIFT, sp)
    mov     512, d0
    mov     d0, (ST_AT_W, sp)
    mov     d0, (ST_AT_H, sp)

    mov     E140_A0_RECTS, a0
    mov     a0_fixed_tbl, a1
    mov     N_A0_FIXED, d0
    call    paint_fixed_table, [], 4
    bra     .Ldone
.endif

/* ---------------- Atlas #1: 512x256 (rshift=14), A1[1..31] Film Sim unfoc ---------------- */
.Ldo_atlas1:
    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Ldone                   /* cold boot -> 100% stock */

    mov     14, d0
    mov     d0, (ST_RSHIFT, sp)
    mov     512, d0
    mov     d0, (ST_AT_W, sp)
    mov     256, d0
    mov     d0, (ST_AT_H, sp)

    mov     E140_A1_RECTS + 8, a0    /* &A1[1] */
    clr     d0                       /* focused = 0 */
    call    paint_sb_filmsim, [], 4
.if ENABLE_EXT_SB
    mov     E140_A1_FIXED_RECTS + 8 * 32, a0   /* A1[32..51] value strips 0..19 */
    mov     strip_tbl, a1
    mov     N_A1_STRIPS, d0
    call    paint_strips, [], 4
.endif
    bra     .Ldone

/* ---------------- Atlas #2: 512x512 (rshift=14), A2[21..51] + Grain/Hal/Tint ------------ */
.Ldo_atlas2:
    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Ldone                   /* cold boot -> 100% stock */

    mov     14, d0
    mov     d0, (ST_RSHIFT, sp)
    mov     512, d0
    mov     d0, (ST_AT_W, sp)
    mov     512, d0
    mov     d0, (ST_AT_H, sp)

    mov     E140_A2_RECTS + 168, a0  /* &A2[21] (21*8 = 168) */
    mov     1, d0                    /* focused = 1 (COL_LIME) */
    call    paint_sb_filmsim, [], 4

    mov     E140_A2_FIXED_RECTS, a0  /* relocated copy with A2[76..] when ENABLE_EXT_SB */
    mov     a2_fixed_tbl, a1
    mov     N_A2_FIXED, d0
    call    paint_fixed_table, [], 4
.if ENABLE_EXT_SB
    mov     E140_A2_FIXED_RECTS + 8 * 81, a0   /* A2[81..] value strips 20.. */
    mov     strip_tbl + 2 * N_A1_STRIPS, a1
    mov     N_A2_STRIPS, d0
    call    paint_strips, [], 4
.endif
    bra     .Ldone

/* ---------------- Atlas #3: 1024x512 (rshift=15), A3[37..79] + horiz sub-tiles --------- */
.Ldo_atlas3:
    mov     15, d0
    mov     d0, (ST_RSHIFT, sp)
    mov     1024, d0
    mov     d0, (ST_AT_W, sp)
    mov     512, d0
    mov     d0, (ST_AT_H, sp)

    call    paint_a3_filmsim, [], 4

    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Ldone                   /* cold boot -> leave A3[0..36] stock */

    mov     E140_A3_RECTS, a0
    mov     a3_fixed_tbl, a1
    mov     N_A3_FIXED, d0
    call    paint_fixed_table, [], 4

.Ldone:
    ret     [d2, d3, a2, a3], 160

/* ============================================================================
 * paint_sb_filmsim(a0 = rects_slot0_ptr, d0 = focused)
 * Paints 31 sequential 56x48 sidebar tiles for slots 0..30 when slot < n_looks.
 * ============================================================================ */
paint_sb_filmsim:
    movm    [d2, d3, a2, a3], (sp)
    add     -16, sp
    mov     a0, a2                   /* a2 = rects ptr */
    mov     d0, d3                   /* d3 = focused */
    mov     sp, a3
    add     36, a3                   /* a3 = art_atlas_draw sp (ret 4 + regs 16 + locals 16) */
    clr     d2                       /* d2 = slot 0..30 */

.Lsbf_loop:
    mov     (ST_NLOOKS, a3), d0
    cmp     d0, d2
    bge     .Lsbf_done               /* slot >= n_looks -> leave unassigned stock */

    /* Check non-empty look name */
    mov     d2, d0
    asl     6, d0
    mov     (ST_LPTR, a3), a0
    add     d0, a0
    add     112, a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lsbf_next

    /* Validate rect[slot] matches 56x48 within atlas bounds */
    mov     d2, d0
    asl     3, d0
    mov     a2, a0
    add     d0, a0
    mov     a3, a1
    call    load_rect_bounds, [], 4
    cmp     0, d0
    beq     .Lsbf_next

    mov     (ST_SW, a3), d0
    cmp     56, d0
    bne     .Lsbf_next
    mov     (ST_SH, a3), d0
    cmp     48, d0
    bne     .Lsbf_next

    mov     d2, (ST_SLOT, a3)
    mov     2, d0
    mov     d0, (ST_PADX, a3)
    mov     d0, (ST_PADY, a3)
    mov     1, d0
    mov     d0, (ST_BDRW, a3)
    mov     2, d0
    mov     d0, (ST_ACCH, a3)
    clr     d0
    mov     d0, (ST_SWATCHH, a3)
    mov     d0, (ST_COL_SW, a3)
    mov     COL_AMBER, d0
    mov     d0, (ST_COL_ACC, a3)

    cmp     0, d3
    beq     1f
    mov     COL_LIME, d0
    bra     2f
1:
    mov     COL_BDR_U, d0
2:
    mov     d0, (ST_COL_BDR, a3)

    mov     a3, a0
    call    paint_card, [], 4

    /* 1x silver slot label at y = 7 */
    mov     a3, a0
    call    prep_slot_glyphs_p, [], 4
    mov     a3, a0
    mov     1, d1
    call    calc_text_width_p, [], 4
    mov     56, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     7, d0
    mov     d0, (ST_CY, a3)
    mov     1, d0
    mov     d0, (ST_SCALE, a3)
    mov     COL_SILVER, d0
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

    /* 2x initials ("KC", "PW", ...) at y = 21 */
    mov     a3, a0
    call    prep_init_glyphs_p, [], 4
    mov     (ST_NCHARS, a3), d0
    cmp     0, d0
    beq     .Lsbf_next
    mov     a3, a0
    mov     2, d1
    call    calc_text_width_p, [], 4
    mov     56, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     21, d0
    mov     d0, (ST_CY, a3)
    mov     2, d0
    mov     d0, (ST_SCALE, a3)
    cmp     0, d3
    beq     3f
    mov     COL_LIME, d0
    bra     4f
3:
    mov     COL_WHITE, d0
4:
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

.Lsbf_next:
    inc     d2
    cmp     31, d2
    blt     .Lsbf_loop

.Lsbf_done:
    add     16, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4

/* ============================================================================
 * paint_a3_filmsim(): paints A3[37..79] (96x72)
 * ============================================================================ */
paint_a3_filmsim:
    movm    [d2, d3, a2, a3], (sp)
    add     -16, sp
    mov     sp, a3
    add     36, a3                   /* a3 = art_atlas_draw sp */
    clr     d2                       /* d2 = i = 0..42 */

.La3f_loop:
    mov     d2, d0
    asl     3, d0
    mov     E140_A3_RECTS + 296, a0  /* 37*8 = 296 */
    add     d0, a0
    mov     a3, a1
    call    load_rect_bounds, [], 4
    cmp     0, d0
    beq     .La3f_next

    mov     (ST_SW, a3), d0
    cmp     96, d0
    bne     .La3f_next
    mov     (ST_SH, a3), d0
    cmp     72, d0
    bne     .La3f_next

    mov     sprite_to_slot, a0
    movbu   (d2, a0), d3             /* d3 = slot 0..30 */
    cmp     31, d3
    bge     .La3f_next
    mov     d3, (ST_SLOT, a3)

    mov     (ST_NLOOKS, a3), d0
    cmp     0, d0
    beq     .La3f_card
    cmp     d0, d3
    bge     .La3f_next               /* assigned only */

.La3f_card:
    clr     d0
    mov     d0, (ST_PADX, a3)
    mov     d0, (ST_PADY, a3)
    mov     d0, (ST_SWATCHH, a3)
    mov     d0, (ST_COL_SW, a3)
    mov     2, d0
    mov     d0, (ST_BDRW, a3)
    mov     3, d0
    mov     d0, (ST_ACCH, a3)
    mov     COL_BDR_U, d0
    mov     d0, (ST_COL_BDR, a3)
    mov     COL_AMBER, d0
    mov     d0, (ST_COL_ACC, a3)

    mov     a3, a0
    call    paint_card, [], 4

    mov     (ST_NLOOKS, a3), d0
    cmp     0, d0
    beq     .La3f_num

    mov     d3, d0
    asl     6, d0
    mov     (ST_LPTR, a3), a0
    add     d0, a0
    add     112, a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .La3f_num

    /* 1x silver slot label at y = 10 */
    mov     a3, a0
    call    prep_slot_glyphs_p, [], 4
    mov     a3, a0
    mov     1, d1
    call    calc_text_width_p, [], 4
    mov     96, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     10, d0
    mov     d0, (ST_CY, a3)
    mov     1, d0
    mov     d0, (ST_SCALE, a3)
    mov     COL_SILVER, d0
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

    /* 4x white LOOKS.BIN initials at y = 26 */
    mov     a3, a0
    call    prep_init_glyphs_p, [], 4
    mov     (ST_NCHARS, a3), d0
    cmp     0, d0
    beq     .La3f_next
    mov     a3, a0
    mov     4, d1
    call    calc_text_width_p, [], 4
    mov     96, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     26, d0
    mov     d0, (ST_CY, a3)
    mov     4, d0
    mov     d0, (ST_SCALE, a3)
    mov     COL_WHITE, d0
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4
    bra     .La3f_next

.La3f_num:
    mov     a3, a0
    call    prep_slot_glyphs_p, [], 4
    mov     a3, a0
    mov     3, d1
    call    calc_text_width_p, [], 4
    mov     96, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     26, d0
    mov     d0, (ST_CY, a3)
    mov     3, d0
    mov     d0, (ST_SCALE, a3)
    mov     COL_WHITE, d0
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

.La3f_next:
    inc     d2
    cmp     43, d2
    blt     .La3f_loop

    add     16, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4

/* ============================================================================
 * paint_fixed_table(a0 = rects_base, a1 = tbl_ptr, d0 = count)
 * Entry format (6 bytes): {u8 rect_idx, u8 flags, u8 swatch_idx, u8 hdr_off, u8 val_off, u8 pad}
 * ============================================================================ */
paint_fixed_table:
    movm    [d2, d3, a2, a3], (sp)
    add     -16, sp
    mov     a0, (4, sp)              /* rects_base */
    mov     a1, a2                   /* tbl cursor */
    mov     d0, d3                   /* remaining entries */
    mov     sp, a3
    add     36, a3                   /* a3 = art_atlas_draw sp */

.Lpft_loop:
    cmp     0, d3
    beq     .Lpft_done

    movbu   (0, a2), d0              /* rect_idx */
    asl     3, d0
    mov     (4, sp), a0
    add     d0, a0
    mov     a3, a1
    call    load_rect_bounds, [], 4
    cmp     0, d0
    beq     .Lpft_next

    movbu   (1, a2), d2              /* flags: bit 0 = foc/sel */
    mov     (ST_SW, a3), d0
    cmp     56, d0
    bne     .Lpft_80x64

    /* 56x48 sidebar card */
    mov     2, d0
    mov     d0, (ST_PADX, a3)
    mov     d0, (ST_PADY, a3)
    mov     1, d0
    mov     d0, (ST_BDRW, a3)
    clr     d0
    mov     d0, (ST_ACCH, a3)
    mov     d0, (ST_COL_ACC, a3)
    mov     8, d1                    /* swatch height = 8 px if active */
    bra     .Lpft_comm

.Lpft_80x64:
    mov     4, d0
    mov     d0, (ST_PADX, a3)
    mov     d0, (ST_PADY, a3)
    mov     2, d0
    mov     d0, (ST_BDRW, a3)
    clr     d0
    mov     d0, (ST_ACCH, a3)
    mov     d0, (ST_COL_ACC, a3)
    mov     18, d1                   /* swatch height = 18 px if active */
.if ENABLE_EXT_SB
    btst    2, d2                    /* flags bit 1: wider card (6 letter values) */
    beq     .Lpft_comm
    mov     1, d0
    mov     d0, (ST_PADX, a3)
.endif

.Lpft_comm:
    /* Swatch color (u8 swatch_idx: 0=none, 1..5 -> swatch_colors[0..4]) */
    movbu   (2, a2), d0
    cmp     0, d0
    beq     .Lpft_no_sw
    add     -1, d0
    asl     2, d0
    mov     swatch_colors, a0
    mov     (d0, a0), d0
    mov     d0, (ST_COL_SW, a3)
    mov     d1, (ST_SWATCHH, a3)
    bra     .Lpft_bdr
.Lpft_no_sw:
    clr     d0
    mov     d0, (ST_COL_SW, a3)
    mov     d0, (ST_SWATCHH, a3)

.Lpft_bdr:
    mov     d2, d0
    and     1, d0
    beq     1f
    mov     COL_LIME, d0
    bra     2f
1:
    mov     COL_BDR_U, d0
2:
    mov     d0, (ST_COL_BDR, a3)

    mov     a3, a0
    call    paint_card, [], 4

    /* Optional 1x top header */
    movbu   (3, a2), d0
    cmp     0xFF, d0
    beq     .Lpft_val_only

    mov     lbl_pool, a0
    add     d0, a0
    mov     a3, a1
    call    prep_cstr_glyphs_p, [], 4
    mov     a3, a0
    mov     1, d1
    call    calc_text_width_p, [], 4
    mov     (ST_SW, a3), d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     6, d0
    mov     (ST_SW, a3), d1
    cmp     56, d1
    beq     3f
    mov     12, d0
3:
.if ENABLE_EXT_SB
    movbu   (5, a2), d1              /* two header lines: 5 and 14 */
    cmp     0, d1
    beq     7f
    mov     5, d0
    bra     8f
7:
    movbu   (4, a2), d1              /* one header line, value drawn as a strip */
    cmp     0xFF, d1
    bne     8f
    mov     10, d0
8:
.endif
    mov     d0, (ST_CY, a3)
    mov     1, d0
    mov     d0, (ST_SCALE, a3)
    mov     COL_SILVER, d0
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

.if ENABLE_EXT_SB
    movbu   (5, a2), d0              /* second header line */
    cmp     0, d0
    beq     7f
    mov     1, d1
    call    prep_label_p, [], 8
    mov     14, d0
    mov     d0, (ST_CY, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4
7:
    movbu   (4, a2), d0              /* 0xFF: name card, the value is a separate strip */
    cmp     0xFF, d0
    beq     .Lpft_next
.endif

    /* Value text at y = 20 (56x48) or y = 29 (80x64); if swatch present on 56x48 use y = 17 */
    mov     17, d0
    mov     (ST_SWATCHH, a3), d1
    cmp     0, d1
    bne     4f
    mov     21, d0
4:
    mov     (ST_SW, a3), d1
    cmp     56, d1
    beq     .Lpft_draw_val
    mov     29, d0
    bra     .Lpft_draw_val

.Lpft_val_only:
    /* 80x64 Halo Color value text above large swatch: y = 13 */
    mov     13, d0
.if ENABLE_EXT_SB
    mov     (ST_SWATCHH, a3), d1
    cmp     0, d1
    bne     .Lpft_draw_val
    mov     (ST_SH, a3), d0          /* no header, no swatch: centre the 14 px text */
    add     -14, d0
    lsr     1, d0
.endif

.Lpft_draw_val:
    mov     d0, (ST_CY, a3)
    movbu   (4, a2), d0
    mov     lbl_pool, a0
    add     d0, a0
    mov     a3, a1
    call    prep_cstr_glyphs_p, [], 4
    mov     a3, a0
    mov     2, d1
    call    calc_text_width_p, [], 4
    mov     (ST_SW, a3), d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    mov     2, d0
    mov     d0, (ST_SCALE, a3)
    mov     d2, d0
    and     1, d0
    beq     5f
    mov     COL_LIME, d0
    bra     6f
5:
    mov     COL_WHITE, d0
6:
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4

.Lpft_next:
    add     6, a2
    add     -1, d3
    bra     .Lpft_loop

.Lpft_done:
    add     16, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4

.if ENABLE_EXT_SB
/* prep_label_p(d0 = lbl_pool offset, d1 = scale, a3 = frame_sp): glyphs, ST_SCALE and centred ST_CX. call [], 8 */
prep_label_p:
    mov     d1, (ST_SCALE, a3)
    mov     lbl_pool, a0
    add     d0, a0
    mov     a3, a1
    call    prep_cstr_glyphs_p, [], 4
    mov     a3, a0
    mov     (ST_SCALE, a3), d1
    call    calc_text_width_p, [], 4
    mov     (ST_SW, a3), d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, a3)
    ret     [], 8

/* ============================================================================
 * paint_strips(a0 = first rect, a1 = strip_tbl cursor, d0 = count)
 * 56x24 transparent value strips, drawn over the lower half of a 56x48 name card: 2x text at y = 0 (card y 24),
 * optional 50x5 swatch at y = 16 (card y 40). Entry: {u8 val_off, u8 sel << 7 | swatch_idx}; rects are consecutive.
 * ============================================================================ */
paint_strips:
    movm    [d2, d3, a2, a3], (sp)
    add     -16, sp
    mov     a0, (4, sp)
    mov     a1, a2
    mov     d0, d3
    mov     sp, a3
    add     36, a3                   /* a3 = art_atlas_draw sp */
.Lps_loop:
    mov     (4, sp), a0
    mov     a3, a1
    call    load_rect_bounds, [], 4
    cmp     0, d0
    beq     .Lps_next
    mov     (ST_SH, a3), d0
    mov     d0, (ST_PADY, a3)        /* every row transparent */
    mov     a3, a0
    call    paint_card, [], 4
    movbu   (0, a2), d0
    mov     2, d1
    call    prep_label_p, [], 8
    clr     d0
    mov     d0, (ST_CY, a3)
    mov     COL_WHITE, d0
    movbu   (1, a2), d1
    btst    0x80, d1
    beq     1f
    mov     COL_LIME, d0
1:
    mov     d0, (ST_FGCOL, a3)
    mov     a3, a0
    call    draw_glyphs_p, [], 4
    movbu   (1, a2), d0
    and     0x7F, d0
    beq     .Lps_next
    add     -1, d0
    asl     2, d0
    mov     swatch_colors, a0
    mov     (d0, a0), d0
    mov     d0, (ST_FGCOL, a3)
    mov     5, d0
    mov     d0, (ST_SCALE, a3)
    mov     3, d2
2:
    mov     d2, d0
    mov     16, d1
    mov     a3, a0
    call    write_scale_block, [d2, d3, a2, a3], 36
    add     5, d2
    cmp     53, d2
    blt     2b
.Lps_next:
    mov     (4, sp), d0
    add     8, d0
    mov     d0, (4, sp)
    add     2, a2
    add     -1, d3
    bne     .Lps_loop
    add     16, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4
.endif

/* ============================================================================
 * load_rect_bounds(a0 = &rect, a1 = frame_sp) -> d0 = 1 if valid, else 0
 * Loads ST_RX, ST_RY, ST_SW, ST_SH and validates against ST_AT_W, ST_AT_H.
 * ============================================================================ */
load_rect_bounds:
    movhu   (0, a0), d1              /* rx */
    movhu   (2, a0), d0              /* ry */
    mov     d1, (ST_RX, a1)
    mov     d0, (ST_RY, a1)
    movhu   (4, a0), d1              /* w */
    movhu   (6, a0), d0              /* h */
    cmp     0, d1
    beq     .Lrb_bad
    cmp     0, d0
    beq     .Lrb_bad
    mov     d1, (ST_SW, a1)
    mov     d0, (ST_SH, a1)
    mov     (ST_RX, a1), d0
    add     d1, d0
    mov     (ST_AT_W, a1), d1
    cmp     d1, d0
    bhi     .Lrb_bad
    mov     (ST_RY, a1), d0
    mov     (ST_SH, a1), d1
    add     d1, d0
    mov     (ST_AT_H, a1), d1
    cmp     d1, d0
    bhi     .Lrb_bad
    mov     1, d0
    ret     [], 4
.Lrb_bad:
    clr     d0
    ret     [], 4

/* ============================================================================
 * paint_card(a0 = frame_sp): paints padded/bordered slate card + accent/swatch
 * ============================================================================ */
paint_card:
    movm    [d2, d3, a2, a3], (sp)
    add     -24, sp
    mov     a0, (4, sp)              /* frame_sp */
    clr     d3                       /* sy = 0..ST_SH-1 */

.Lpc_y:
    mov     (4, sp), a0
    /* Determine row pixel mode or outer transparent band */
    mov     (ST_PADY, a0), d0
    cmp     d0, d3
    blt     .Lpc_row_trans
    mov     (ST_SH, a0), d1
    sub     d0, d1                   /* ST_SH - PADY */
    cmp     d1, d3
    bge     .Lpc_row_trans

    mov     d3, d2
    sub     d0, d2                   /* d2 = iy inside card (0..ih-1) */
    sub     d0, d1
    mov     d1, (12, sp)             /* ih = ST_SH - 2*PADY */
    mov     (ST_BDRW, a0), d0
    cmp     d0, d2
    blt     .Lpc_row_bdr
    mov     (12, sp), d1
    sub     d0, d1
    cmp     d1, d2
    bge     .Lpc_row_bdr

    /* Inside border vertically: check top accent bar, else bottom swatch, else BG */
    mov     (ST_ACCH, a0), d1
    cmp     0, d1
    beq     .Lpc_chk_sw
    add     d0, d1                   /* bdrw + acch */
    cmp     d1, d2
    bge     .Lpc_chk_sw
    mov     (ST_COL_ACC, a0), d0
    bra     .Lpc_set_col

.Lpc_chk_sw:
    mov     (ST_SWATCHH, a0), d1
    cmp     0, d1
    beq     .Lpc_row_bg
    mov     (12, sp), d2
    sub     d1, d2                   /* ih - swatchh */
    mov     (ST_BDRW, a0), d0
    sub     d0, d2                   /* ih - bdrw - swatchh */
    mov     (ST_PADY, a0), d0
    mov     d3, d1
    sub     d0, d1                   /* iy */
    cmp     d2, d1
    blt     .Lpc_row_bg
    mov     (ST_COL_SW, a0), d0
    bra     .Lpc_set_col

.Lpc_row_bg:
    mov     COL_BG, d0
    bra     .Lpc_set_col
.Lpc_row_bdr:
    mov     (ST_COL_BDR, a0), d0
    bra     .Lpc_set_col
.Lpc_row_trans:
    mov     COL_TRANS, d0

.Lpc_set_col:
    mov     d0, (8, sp)              /* row fill color */
    clr     d1
    cmp     COL_TRANS, d0
    beq     1f
    mov     1, d1                    /* visible row */
1:
    mov     d1, (16, sp)

    /* a2 = row_base = ST_BUF + ((ay >> 3) << ST_RSHIFT) + morton_y4[ay & 7] */
    mov     (4, sp), a0
    mov     (ST_SH, a0), d0
    add     -1, d0
    sub     d3, d0
    mov     (ST_RY, a0), d1
    add     d1, d0                   /* d0 = ay */
    mov     d0, d1
    lsr     3, d0
    mov     (ST_RSHIFT, a0), d2
    asl     d2, d0
    and     7, d1
    mov     morton_y4, a1
    movbu   (d1, a1), d1
    add     d1, d0
    mov     (ST_BUF, a0), a2
    add     d0, a2

    /* Cache horizontal bounds for x loop: (20, sp) = outer loop uses stack */
    mov     (ST_RX, a0), a3          /* a3 = ax */
    clr     d1                       /* sx = 0..ST_SW-1 */

.Lpc_x:
    mov     a3, d0
    and     -8, d0
    asl     5, d0
    mov     a2, a1
    add     d0, a1
    mov     a3, d0
    and     7, d0
    mov     morton_x4, a0
    movbu   (d0, a0), d0
    add     d0, a1                   /* a1 = dst pixel ptr */

    mov     (16, sp), d0
    cmp     0, d0
    beq     .Lpc_wr_trans

    mov     (4, sp), a0
    mov     (ST_PADX, a0), d0
    cmp     d0, d1
    blt     .Lpc_wr_trans
    mov     (ST_SW, a0), d2
    sub     d0, d2
    cmp     d2, d1
    bge     .Lpc_wr_trans

    /* Inside PADX..SW-PADX */
    mov     d1, d2
    sub     d0, d2                   /* ix = sx - PADX */
    mov     (ST_BDRW, a0), d0
    cmp     d0, d2
    blt     .Lpc_wr_bdr
    mov     (ST_SW, a0), d2
    mov     (ST_PADX, a0), d0
    sub     d0, d2
    mov     (ST_BDRW, a0), d0
    sub     d0, d2                   /* SW - PADX - BDRW */
    cmp     d2, d1
    bge     .Lpc_wr_bdr

    mov     (8, sp), d0
    mov     d0, (a1)
    bra     .Lpc_nx
.Lpc_wr_bdr:
    mov     (ST_COL_BDR, a0), d0
    mov     d0, (a1)
    bra     .Lpc_nx
.Lpc_wr_trans:
    mov     COL_TRANS, d0
    mov     d0, (a1)
.Lpc_nx:
    inc     a3
    inc     d1
    mov     (4, sp), a0
    mov     (ST_SW, a0), d0
    cmp     d0, d1
    blt     .Lpc_x

    inc     d3
    mov     (4, sp), a0
    mov     (ST_SH, a0), d0
    cmp     d0, d3
    blt     .Lpc_y

    add     24, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4

/* ============================================================================
 * Glyph / Text helpers (all take a0/a1 = frame_sp explicitly so nesting is safe)
 * ============================================================================ */

/* ascii_to_glyph(d0 = ch) -> d0 = glyph index 0..36 or -1 */
ascii_to_glyph:
    cmp     46, d0
    bne     1f
    mov     10, d0
    ret     [], 4
1:
.if ENABLE_EXT_SB
    cmp     43, d0
    bne     1f
    mov     37, d0                   /* '+' */
    ret     [], 4
1:
    cmp     45, d0
    bne     1f
    mov     38, d0                   /* '-' */
    ret     [], 4
1:
.endif
    cmp     48, d0
    blt     .Lbad_ch
    cmp     57, d0
    bgt     2f
    add     -48, d0
    ret     [], 4
2:
    cmp     97, d0
    blt     3f
    cmp     122, d0
    bgt     .Lbad_ch
    add     -32, d0
3:
    cmp     65, d0
    blt     .Lbad_ch
    cmp     90, d0
    bgt     .Lbad_ch
    add     -54, d0
    ret     [], 4
.Lbad_ch:
    mov     -1, d0
    ret     [], 4

/* prep_cstr_glyphs_p(a0 = cstr, a1 = frame_sp) */
prep_cstr_glyphs_p:
    movm    [d2, a2, a3], (sp)
    add     -4, sp                   /* reserve nested call (0,sp) ret slot */
    mov     a0, a2
    mov     a1, a3
    add     ST_GLYPHS, a1
    clr     d2
.Lpcg_loop:
    movbu   (a2), d0
    cmp     0, d0
    beq     .Lpcg_done
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Lpcg_next
    movbu   d0, (a1)
    inc     a1
    inc     d2
    cmp     6, d2
    beq     .Lpcg_done
.Lpcg_next:
    inc     a2
    bra     .Lpcg_loop
.Lpcg_done:
    mov     d2, (ST_NCHARS, a3)
    add     4, sp
    movm    (sp), [d2, a2, a3]
    ret     [], 4

/* prep_slot_glyphs_p(a0 = frame_sp) */
prep_slot_glyphs_p:
    movm    [d2, d3], (sp)
    mov     (ST_SLOT, a0), d0
    mov     slot_labels, a1
    movbu   (d0, a1), d2
    mov     d2, d3
    lsr     4, d3
    and     15, d2
    inc     d3                       /* art 1..16 */

    mov     a0, a1
    add     ST_GLYPHS, a1
    clr     d1
    cmp     10, d3
    blt     1f
    mov     1, d0
    movbu   d0, (a1)
    inc     a1
    add     -10, d3
    movbu   d3, (a1)
    inc     a1
    mov     2, d1
    bra     2f
1:
    movbu   d3, (a1)
    inc     a1
    mov     1, d1
2:
    cmp     0, d2
    beq     3f
    mov     10, d0
    movbu   d0, (a1)
    inc     a1
    movbu   d2, (a1)
    add     2, d1
3:
    mov     d1, (ST_NCHARS, a0)
    movm    (sp), [d2, d3]
    ret     [], 4

/* prep_init_glyphs_p(a0 = frame_sp) */
prep_init_glyphs_p:
    movm    [d2, a2, a3], (sp)
    add     -4, sp                   /* reserve nested call (0,sp) ret slot */
    mov     a0, a3
    mov     (ST_SLOT, a3), d0
    asl     6, d0
    mov     (ST_LPTR, a3), a2
    add     d0, a2
    add     112, a2

    movbu   (a2), d0
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Lpif_fail
    mov     a3, a1
    add     ST_GLYPHS, a1
    movbu   d0, (a1)
    mov     1, d1
    mov     d1, (ST_NCHARS, a3)

    inc     a2
    movbu   (a2), d0
    cmp     0, d0
    beq     .Lpif_done
    cmp     32, d0
    bne     1f
    mov     255, d0
    bra     2f
1:
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Lpif_scan
2:
    mov     a3, a1
    add     ST_GLYPHS, a1
    movbu   d0, (1, a1)
    mov     2, d1
    mov     d1, (ST_NCHARS, a3)

.Lpif_scan:
    mov     14, d2
.Lpif_loop:
    movbu   (a2), d0
    cmp     0, d0
    beq     .Lpif_end
    cmp     32, d0
    bne     .Lpif_adv
.Lpif_skip:
    inc     a2
    add     -1, d2
    beq     .Lpif_end
    movbu   (a2), d0
    cmp     0, d0
    beq     .Lpif_end
    cmp     32, d0
    beq     .Lpif_skip
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Lpif_end
    mov     a3, a1
    add     ST_GLYPHS, a1
    movbu   d0, (1, a1)
    mov     2, d1
    mov     d1, (ST_NCHARS, a3)
    bra     .Lpif_done
.Lpif_adv:
    inc     a2
    add     -1, d2
    bne     .Lpif_loop
.Lpif_end:
    mov     (ST_NCHARS, a3), d0
    cmp     2, d0
    blt     .Lpif_done
    mov     a3, a1
    add     ST_GLYPHS, a1
    movbu   (1, a1), d0
    cmp     255, d0
    bne     .Lpif_done
    mov     1, d0
    mov     d0, (ST_NCHARS, a3)
.Lpif_done:
    add     4, sp
    movm    (sp), [d2, a2, a3]
    ret     [], 4
.Lpif_fail:
    clr     d0
    mov     d0, (ST_NCHARS, a3)
    add     4, sp
    movm    (sp), [d2, a2, a3]
    ret     [], 4

/* calc_text_width_p(a0 = frame_sp, d1 = scale) -> d0 = pixel width */
calc_text_width_p:
    movm    [d2, d3], (sp)
    mov     (ST_NCHARS, a0), d2
    cmp     0, d2
    beq     .Ltw_z
    mov     d1, a1
    clr     d0
    clr     d3
    add     ST_GLYPHS, a0
.Ltw_l:
    movbu   (d3, a0), d1
    cmp     10, d1
    beq     1f
    add     5, d0
    bra     2f
1:
    add     2, d0
2:
    inc     d3
    cmp     d2, d3
    blt     .Ltw_l
    add     d2, d0
    add     -1, d0
    mov     a1, d1
    mul     d1, d0
.if ENABLE_EXT_SB
    cmp     2, d1                    /* 6 glyphs at 2x on an 80 px tile: 1 px spacing (see draw_glyphs_p) */
    bne     3f
    cmp     6, d2
    bne     3f
    mov     (ST_SW-ST_GLYPHS, a0), d1
    cmp     80, d1
    bne     3f
    add     -5, d0
3:
.endif
    movm    (sp), [d2, d3]
    ret     [], 4
.Ltw_z:
    clr     d0
    movm    (sp), [d2, d3]
    ret     [], 4

/* draw_glyphs_p(a0 = frame_sp) */
draw_glyphs_p:
    movm    [d2, d3, a2, a3], (sp)
    add     -4, sp                   /* reserve nested call (0,sp) ret slot */
    mov     a0, a2                   /* a2 = frame_sp */
    clr     d0
    mov     d0, (ST_CIDX, a2)

.Ldg_c:
    mov     (ST_CIDX, a2), d0
    mov     (ST_NCHARS, a2), d1
    cmp     d1, d0
    bge     .Ldg_d

    mov     a2, a0
    add     ST_GLYPHS, a0
    movbu   (d0, a0), d0
    mov     5, d1
    cmp     10, d0
    bne     1f
    mov     2, d1
1:
    mov     d1, (ST_GW, a2)

    mov     d0, d1
    asl     3, d1
    sub     d0, d1
    mov     font_5x7, a3
    add     d1, a3

    clr     d0
    mov     d0, (ST_GY, a2)
.Ldg_y:
    mov     (ST_GY, a2), d0
    movbu   (d0, a3), d3
    clr     d0
    mov     d0, (ST_GX, a2)
.Ldg_x:
    mov     (ST_GW, a2), d1
    mov     (ST_GX, a2), d0
    sub     d0, d1
    add     -1, d1
    mov     1, d0
    asl     d1, d0
    and     d3, d0
    cmp     0, d0
    beq     .Ldg_nx

    mov     (ST_SCALE, a2), d2
    mov     (ST_GY, a2), d1
    mul     d2, d1
    mov     (ST_CY, a2), d0
    add     d0, d1                   /* d1 = sy0 */
    mov     (ST_GX, a2), d0
    mul     d2, d0
    mov     (ST_CX, a2), a0
    add     a0, d0                   /* d0 = sx0 */
    mov     a2, a0
    call    write_scale_block, [d2, d3, a2, a3], 36

.Ldg_nx:
    mov     (ST_GX, a2), d0
    inc     d0
    mov     d0, (ST_GX, a2)
    mov     (ST_GW, a2), d1
    cmp     d1, d0
    blt     .Ldg_x

    mov     (ST_GY, a2), d0
    inc     d0
    mov     d0, (ST_GY, a2)
    cmp     7, d0
    blt     .Ldg_y

    mov     (ST_GW, a2), d0
    inc     d0
    mov     (ST_SCALE, a2), d1
    mul     d1, d0
    mov     (ST_CX, a2), d1
    add     d0, d1
.if ENABLE_EXT_SB
    mov     (ST_SCALE, a2), d0
    cmp     2, d0
    bne     2f
    mov     (ST_NCHARS, a2), d0
    cmp     6, d0
    bne     2f
    mov     (ST_SW, a2), d0
    cmp     80, d0
    bne     2f
    add     -1, d1                   /* tight spacing */
2:
.endif
    mov     d1, (ST_CX, a2)

    mov     (ST_CIDX, a2), d0
    inc     d0
    mov     d0, (ST_CIDX, a2)
    bra     .Ldg_c

.Ldg_d:
    add     4, sp
    movm    (sp), [d2, d3, a2, a3]
    ret     [], 4

/* write_scale_block(d0 = sx0, d1 = sy0, a0 = frame_sp) */
write_scale_block:
    mov     a0, a2
    mov     d0, (4, sp)              /* sx0 */
    mov     d1, (8, sp)              /* sy0 */
    mov     (ST_FGCOL, a2), d3
    mov     0, a3                    /* dy = 0..scale-1 */
.Lwsb_y:
    mov     (ST_SH, a2), d0
    add     -1, d0
    mov     (8, sp), d1
    add     a3, d1
    sub     d1, d0                   /* ST_SH - 1 - (sy0 + dy) */
    mov     (ST_RY, a2), d1
    add     d1, d0                   /* ay */
    mov     d0, d1
    lsr     3, d0
    mov     (ST_RSHIFT, a2), d2
    asl     d2, d0
    and     7, d1
    mov     morton_y4, a0
    movbu   (d1, a0), d1
    add     d1, d0
    mov     (ST_BUF, a2), a1
    add     d0, a1
    mov     a1, (12, sp)

    clr     d2                       /* dx = 0..scale-1 */
.Lwsb_x:
    mov     (ST_RX, a2), d1
    mov     (4, sp), d0
    add     d2, d0
    add     d0, d1                   /* ax */
    mov     d1, d0
    and     -8, d0
    asl     5, d0
    mov     (12, sp), a1
    add     d0, a1
    and     7, d1
    mov     morton_x4, a0
    movbu   (d1, a0), d0
    mov     d3, (d0, a1)

    inc     d2
    mov     (ST_SCALE, a2), d0
    cmp     d0, d2
    blt     .Lwsb_x

    inc     a3
    mov     (ST_SCALE, a2), d0
    cmp     d0, a3
    blt     .Lwsb_y

    ret     [d2, d3, a2, a3], 36

/* ============================================================================
 * Read-only Data Tables
 * ============================================================================ */
    .balign 4
data_start:
swatch_colors:
    .long SW_LOOK, SW_RED, SW_AMBER, SW_WARM, SW_BLUE
.if ENABLE_EXT_SB
    .long SW_TINT1, SW_TINT2, SW_TINT3  /* 6..8: split-tone presets (patch.py) */
.endif

morton_x4:
    .byte 0, 4, 16, 20, 64, 68, 80, 84

morton_y4:
    .byte 0, 8, 32, 40, 128, 136, 160, 168

font_5x7:
    /* 0..9 */
    .byte 0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E  /* 0 */
    .byte 0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E  /* 1 */
    .byte 0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F  /* 2 */
    .byte 0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E  /* 3 */
    .byte 0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02  /* 4 */
    .byte 0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E  /* 5 */
    .byte 0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E  /* 6 */
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08  /* 7 */
    .byte 0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E  /* 8 */
    .byte 0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C  /* 9 */
    /* 10: '.' (width 2) */
    .byte 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x03
    /* 11..36: 'A'..'Z' */
    .byte 0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11  /* A */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E  /* B */
    .byte 0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E  /* C */
    .byte 0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C  /* D */
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F  /* E */
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10  /* F */
    .byte 0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F  /* G */
    .byte 0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11  /* H */
    .byte 0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E  /* I */
    .byte 0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C  /* J */
    .byte 0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11  /* K */
    .byte 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F  /* L */
    .byte 0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11  /* M */
    .byte 0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11  /* N */
    .byte 0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E  /* O */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10  /* P */
    .byte 0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D  /* Q */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11  /* R */
    .byte 0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E  /* S */
    .byte 0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04  /* T */
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E  /* U */
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04  /* V */
    .byte 0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11  /* W */
    .byte 0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11  /* X */
    .byte 0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04  /* Y */
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F  /* Z */
.if ENABLE_EXT_SB
    .byte 0x00, 0x04, 0x04, 0x1F, 0x04, 0x04, 0x00  /* 37: '+' */
    .byte 0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00  /* 38: '-' */
.endif

sprite_to_slot:
    .byte 0, 1, 2, 3, 4, 5
    .byte 6, 6, 6, 6, 6
    .byte 7, 7, 7, 7, 7
    .byte 8, 9, 10, 11, 12, 13, 14, 15, 16
    .byte 17, 17, 17, 17, 17
    .byte 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30

slot_labels:
    .byte 0x01, 0x02, 0x10, 0x21, 0x22, 0x30
    .byte 0x41, 0x42
    .byte 0x51, 0x52, 0x53
    .byte 0x61, 0x62, 0x71, 0x72, 0x80
    .byte 0x91, 0x92
    .byte 0xA1, 0xA2, 0xB1, 0xB2
    .byte 0xC1, 0xC2, 0xC3
    .byte 0xD1, 0xD2, 0xD3
    .byte 0xE1, 0xE2
    .byte 0xF0

lbl_pool:
    .equ L_GRAIN, (.-lbl_pool)
    .asciz "GRAIN"
    .equ L_HALO,  (.-lbl_pool)
    .asciz "HALO"
    .equ L_TINT,  (.-lbl_pool)
    .asciz "TINT"
    .equ L_LOOK,  (.-lbl_pool)
    .asciz "LOOK"
    .equ L_OFF,   (.-lbl_pool)
    .asciz "OFF"
    .equ L_LOW,   (.-lbl_pool)
    .asciz "LOW"
    .equ L_MED,   (.-lbl_pool)
    .asciz "MED"
    .equ L_HI,    (.-lbl_pool)
    .asciz "HI"
    .equ L_HIGH,  (.-lbl_pool)
    .asciz "HIGH"
    .equ L_RED,   (.-lbl_pool)
    .asciz "RED"
    .equ L_AMB,   (.-lbl_pool)
    .asciz "AMB"
    .equ L_AMBER, (.-lbl_pool)
    .asciz "AMBER"
    .equ L_WRM,   (.-lbl_pool)
    .asciz "WRM"
    .equ L_WARM,  (.-lbl_pool)
    .asciz "WARM"
    .equ L_BLU,   (.-lbl_pool)
    .asciz "BLU"
    .equ L_BLUE,  (.-lbl_pool)
    .asciz "BLUE"
.if ENABLE_EXT_SB
.if ENABLE_BORDER
    .equ L_BORDER, (.-lbl_pool)
    .asciz "BORDER"
    .equ L_WHITE, (.-lbl_pool)
    .asciz "WHITE"
    .equ L_BLACK, (.-lbl_pool)
    .asciz "BLACK"
.endif
    .equ L_BLOOM, (.-lbl_pool)
    .asciz "BLOOM"
    .equ L_BLOOMP, (.-lbl_pool)
    .asciz "BLOOM+"
    .equ L_CLAR,  (.-lbl_pool)
    .asciz "CLAR."
    .equ L_CAMERA, (.-lbl_pool)
    .asciz "CAMERA"
    .equ L_GLOW,  (.-lbl_pool)
    .asciz "GLOW"
    .equ L_SHARP, (.-lbl_pool)
    .asciz "SHARP"
    .equ L_SHADOW, (.-lbl_pool)
    .asciz "SHADOW"
    .equ L_HILITE, (.-lbl_pool)
    .asciz "HILITE"
    .equ L_AMT,   (.-lbl_pool)
    .asciz "AMOUNT"
    .equ L_T1,    (.-lbl_pool)
    .asciz "@TINT1@"
    .equ L_T2,    (.-lbl_pool)
    .asciz "@TINT2@"
    .equ L_T3,    (.-lbl_pool)
    .asciz "@TINT3@"
    .equ L_S1,    (.-lbl_pool)
    .asciz "@TSHORT1@"
    .equ L_S2,    (.-lbl_pool)
    .asciz "@TSHORT2@"
    .equ L_S3,    (.-lbl_pool)
    .asciz "@TSHORT3@"
    .equ L_BLM,   (.-lbl_pool)
    .asciz "BLM"
    .equ L_BLMP,  (.-lbl_pool)
    .asciz "BLM+"
    .equ L_CLR,   (.-lbl_pool)
    .asciz "CLR"
    .equ L_CAM,   (.-lbl_pool)
    .asciz "CAM"
.if ENABLE_BORDER
    .equ L_BDR,   (.-lbl_pool)       /* 10 x 4 B, stored Border value 1..10 */
    .asciz "B-1"
    .asciz "B-2"
    .asciz "B-3"
    .asciz "B-4"
    .asciz "B-5"
    .asciz "W+5"
    .asciz "W+4"
    .asciz "W+3"
    .asciz "W+2"
    .asciz "W+1"
.endif
    .if (. - lbl_pool) > 254
    .error "lbl_pool offsets must fit a byte (0xFF = none)"
    .endif
.endif

/* Fixed-label entries: {u8 rect_idx, u8 flags, u8 swatch_idx, u8 hdr_off, u8 val_off, u8 0} */
a2_fixed_tbl:
    /* Row 2 Grain unfoc 56x48 (val order: 0,1,2,4,3) */
    .byte  0, 0, 0, L_GRAIN, L_LOOK, 0
    .byte  1, 0, 0, L_GRAIN, L_OFF,  0
    .byte  2, 0, 0, L_GRAIN, L_LOW,  0
    .byte  3, 0, 0, L_GRAIN, L_HI,   0
    .byte  4, 0, 0, L_GRAIN, L_MED,  0
    /* Row 2 Grain foc 56x48 */
    .byte 52, 1, 0, L_GRAIN, L_LOOK, 0
    .byte 53, 1, 0, L_GRAIN, L_OFF,  0
    .byte 54, 1, 0, L_GRAIN, L_LOW,  0
    .byte 55, 1, 0, L_GRAIN, L_HI,   0
    .byte 56, 1, 0, L_GRAIN, L_MED,  0
    /* Row 3 Halation unfoc 56x48 */
    .byte 10, 0, 0, L_HALO,  L_LOOK, 0
    .byte 11, 0, 0, L_HALO,  L_OFF,  0
    .byte 12, 0, 0, L_HALO,  L_LOW,  0
    .byte 13, 0, 0, L_HALO,  L_MED,  0
    .byte 14, 0, 0, L_HALO,  L_HI,   0
    /* Row 3 Halation foc 56x48 */
    .byte 62, 1, 0, L_HALO,  L_LOOK, 0
    .byte 63, 1, 0, L_HALO,  L_OFF,  0
    .byte 64, 1, 0, L_HALO,  L_LOW,  0
    .byte 65, 1, 0, L_HALO,  L_MED,  0
    .byte 66, 1, 0, L_HALO,  L_HI,   0
    /* Row 4 Halo Color unfoc 56x48 */
    .byte 15, 0, 1, L_TINT,  L_LOOK, 0
    .byte 16, 0, 2, L_TINT,  L_RED,  0
    .byte 17, 0, 3, L_TINT,  L_AMB,  0
    .byte 18, 0, 4, L_TINT,  L_WRM,  0
    .byte 19, 0, 5, L_TINT,  L_BLU,  0
    /* Row 4 Halo Color foc 56x48 */
    .byte 67, 1, 1, L_TINT,  L_LOOK, 0
    .byte 68, 1, 2, L_TINT,  L_RED,  0
    .byte 69, 1, 3, L_TINT,  L_AMB,  0
    .byte 70, 1, 4, L_TINT,  L_WRM,  0
    .byte 71, 1, 5, L_TINT,  L_BLU,  0
    /* Row 2 Grain unsel 80x64 (val 0,1,2) */
    .byte 73, 0, 0, L_GRAIN, L_LOOK, 0
    .byte 74, 0, 0, L_GRAIN, L_OFF,  0
    .byte 75, 0, 0, L_GRAIN, L_LOW,  0
.if ENABLE_EXT_SB
    /* Name cards 56x48 {.., hdr, 0xFF, hdr2}; the value is a strip (strip_tbl) drawn over the lower half */
    .byte  5, 0, 0, L_GLOW,   0xFF, 0
    .byte  6, 0, 0, L_SHADOW, 0xFF, L_TINT
    .byte  7, 0, 0, L_SHADOW, 0xFF, L_AMT
    .byte  8, 0, 0, L_HILITE, 0xFF, L_TINT
    .byte  9, 0, 0, L_HILITE, 0xFF, L_AMT
    .byte 76, 0, 0, L_SHARP,  0xFF, 0
    .byte 60, 1, 0, L_GLOW,   0xFF, 0
    .byte 61, 1, 0, L_SHADOW, 0xFF, L_TINT
    .byte 77, 1, 0, L_SHADOW, 0xFF, L_AMT
    .byte 78, 1, 0, L_HILITE, 0xFF, L_TINT
    .byte 79, 1, 0, L_HILITE, 0xFF, L_AMT
    .byte 80, 1, 0, L_SHARP,  0xFF, 0
.if ENABLE_BORDER
    .byte 57, 1, 0, L_BORDER, 0xFF, 0
.endif
    /* Value strips 0..33 = sprite ids 0xC0..0xE1 (order = STRIP_* in feature_art_ux/patch.py) */
strip_tbl:
    .byte L_LOOK, 0, L_OFF, 0, L_LOW, 0, L_MED, 0, L_HI, 0, L_BLM, 0, L_BLMP, 0, L_CLR, 0
    .byte L_S1, 6, L_S2, 7, L_S3, 8, L_CAM, 0
    .byte L_LOOK, 0x80, L_OFF, 0x80, L_LOW, 0x80, L_MED, 0x80, L_HI, 0x80, L_BLM, 0x80, L_BLMP, 0x80, L_CLR, 0x80
    .byte L_S1, 0x86, L_S2, 0x87, L_S3, 0x88, L_CAM, 0x80
.if ENABLE_BORDER
    .byte L_BDR, 0x80, L_BDR + 4, 0x80, L_BDR + 8, 0x80, L_BDR + 12, 0x80, L_BDR + 16, 0x80
    .byte L_BDR + 20, 0x80, L_BDR + 24, 0x80, L_BDR + 28, 0x80, L_BDR + 32, 0x80, L_BDR + 36, 0x80
.endif
.endif

.if ENABLE_EXT_SB
    .equ L_H_HDR, 0xFF               /* shared value tiles */
.else
    .equ L_H_HDR, L_HALO
.endif
a3_fixed_tbl:
    /* Row 2 Grain unsel 80x64 (A3[0]=HIGH val4, A3[1]=MED val3) */
    .byte  0, 0, 0, L_GRAIN, L_HIGH, 0
    .byte  1, 0, 0, L_GRAIN, L_MED,  0
    /* Row 2 Grain sel 80x64 (val 0,1,2,4,3) */
    .byte 17, 1, 0, L_GRAIN, L_LOOK, 0
    .byte 18, 1, 0, L_GRAIN, L_OFF,  0
    .byte 19, 1, 0, L_GRAIN, L_LOW,  0
    .byte 20, 1, 0, L_GRAIN, L_HIGH, 0
    .byte 21, 1, 0, L_GRAIN, L_MED,  0
    /* Row 3 Halation unsel 80x64 */
    .byte  7, 0, 0, L_H_HDR, L_LOOK, 0
    .byte  8, 0, 0, L_H_HDR, L_OFF,  0
    .byte  9, 0, 0, L_H_HDR, L_LOW,  0
    .byte 10, 0, 0, L_H_HDR, L_MED,  0
    .byte 11, 0, 0, L_H_HDR, L_HIGH, 0
    /* Row 3 Halation sel 80x64 */
    .byte 27, 1, 0, L_H_HDR, L_LOOK, 0
    .byte 28, 1, 0, L_H_HDR, L_OFF,  0
    .byte 29, 1, 0, L_H_HDR, L_LOW,  0
    .byte 30, 1, 0, L_H_HDR, L_MED,  0
    .byte 31, 1, 0, L_H_HDR, L_HIGH, 0
    /* Row 4 Halo Color unsel 80x64 */
    .byte 12, 0, 1, 0xFF,    L_LOOK, 0
    .byte 13, 0, 2, 0xFF,    L_RED,  0
    .byte 14, 0, 3, 0xFF,    L_AMBER, 0
    .byte 15, 0, 4, 0xFF,    L_WARM, 0
    .byte 16, 0, 5, 0xFF,    L_BLUE, 0
    /* Row 4 Halo Color sel 80x64 */
    .byte 32, 1, 1, 0xFF,    L_LOOK, 0
    .byte 33, 1, 2, 0xFF,    L_RED,  0
    .byte 34, 1, 3, 0xFF,    L_AMBER, 0
    .byte 35, 1, 4, 0xFF,    L_WARM, 0
    .byte 36, 1, 5, 0xFF,    L_BLUE, 0
.if ENABLE_EXT_SB
    /* Glow / Border option tiles unsel / sel 80x64 (OFF comes from the shared Halation tiles) */
    .byte  2, 0, 0, 0xFF,     L_BLOOM,  0
.if ENABLE_BORDER
    .byte  3, 0, 0, L_BORDER, L_WHITE,  0
    .byte  4, 0, 0, L_BORDER, L_BLACK,  0
.endif
    .byte  5, 2, 0, 0xFF,     L_BLOOMP, 0
    .byte  6, 0, 0, 0xFF,     L_CLAR,   0
    .byte 22, 1, 0, 0xFF,     L_BLOOM,  0
.if ENABLE_BORDER
    .byte 23, 1, 0, L_BORDER, L_WHITE,  0
    .byte 24, 1, 0, L_BORDER, L_BLACK,  0
.endif
    .byte 25, 3, 0, 0xFF,     L_BLOOMP, 0
    .byte 26, 1, 0, 0xFF,     L_CLAR,   0

a0_fixed_tbl:
    /* Split-tone presets and Sharpness "Camera" unsel / sel 80x64 in free Atlas #0 area */
    .byte 23, 2, 6, 0xFF,     L_T1,     0
    .byte 24, 2, 7, 0xFF,     L_T2,     0
    .byte 25, 2, 8, 0xFF,     L_T3,     0
    .byte 26, 2, 0, 0xFF,     L_CAMERA, 0
    .byte 27, 3, 6, 0xFF,     L_T1,     0
    .byte 28, 3, 7, 0xFF,     L_T2,     0
    .byte 29, 3, 8, 0xFF,     L_T3,     0
    .byte 30, 3, 0, 0xFF,     L_CAMERA, 0
.endif
