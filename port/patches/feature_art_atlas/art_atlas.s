/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — Dynamic ART Live-View Strip Atlas #3
 * (#20 Track 1, placed in Section 6 +64 KiB extension 0x6121c040..0x6121d000)
 *
 * Hooks sole vgCreateImageDataDMP call at 0x60c50d86 inside c3d_load_atlas:
 *   Entry: d0=0x401, d1=w(1024), a0=buf_ptr, a1=h(512), a3=&desc{u16 id,w,h}
 *   Stack: (4,sp)=0x200000, (8,sp)=7
 *
 * Behaviour:
 *   - Reads E140's real 43-entry column-major rect table (0x60f0711c..0x60f0726c)
 *     mapped via sprite_to_slot[43] -> ART slot 0..30 ("1.1".."16").
 *   - When LOOKS.BIN is loaded in heap P:
 *       * Assigned slots (slot < n_looks, non-empty name): paint slate card with
 *         1x silver slot badge + 4x white LOOKS.BIN initials ("KC", "PW", ...).
 *       * Unassigned slots (slot >= n_looks): leave stock thumbnail untouched.
 *   - When LOOKS.BIN is not yet loaded (cold boot directly on ART dial):
 *       * Paint 3x white numbered slot tile ("1.1".."16") across all 43 sprites.
 *
 * Rules: zero clr aN; zero 0xf9/0xfb forms; zero writes outside buf_ptr+0x200000;
 *        bit-identical SP & registers into vgCreateImageDataDMP.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global art_atlas_hook
    .global art_atlas_draw
    .global data_start

    .equ COL_BG,     0x1C1F26FF
    .equ COL_BORDER, 0x5A6270FF
    .equ COL_ACCENT, 0xE8A838FF
    .equ COL_SILVER, 0xB8C2D4FF
    .equ COL_WHITE,  0xFFFFFFFF

    .equ SPRITE_W,   96
    .equ SPRITE_H,   72
    .equ NUM_SPRITES, 43

/* art_atlas_draw stack frame: [d2,d3,a2,a3],96 -> ret slot at 0, locals at +4..+71, saved regs at 80..95 */
    .equ FB,         4
    .equ ST_BUF,     (FB + 0)
    .equ ST_LPTR,    (FB + 4)
    .equ ST_NLOOKS,  (FB + 8)
    .equ ST_IDX,     (FB + 12)
    .equ ST_RX,      (FB + 16)
    .equ ST_RY,      (FB + 20)
    .equ ST_SLOT,    (FB + 24)
    .equ ST_GLYPHS,  (FB + 28)   /* 4 bytes: up to 4 glyph indices */
    .equ ST_NCHARS,  (FB + 32)
    .equ ST_CX,      (FB + 36)
    .equ ST_CY,      (FB + 40)
    .equ ST_SCALE,   (FB + 44)
    .equ ST_FGCOL,   (FB + 48)
    .equ ST_CIDX,    (FB + 52)
    .equ ST_GW,      (FB + 56)
    .equ ST_GY,      (FB + 60)
    .equ ST_GX,      (FB + 64)

_start:
art_atlas_hook:
    cmp     1024, d1                 /* width == 1024 (at 0x60c50d74: d1=desc.w) */
    bne     .Lpass
    cmp     512, a1                  /* height == 512 (at 0x60c50d71: a1=desc.h) */
    bne     .Lpass

    movm    [d2, d3, a2, a3], (sp)
    add     -20, sp
    mov     d0, (4, sp)
    mov     d1, (8, sp)
    mov     a0, (12, sp)
    mov     a1, (16, sp)

    movhu   (a3), d2
    cmp     3, d2                    /* Atlas #3 only */
    bne     .Lrestore
    cmp     0, a0                    /* buf_ptr != NULL */
    beq     .Lrestore

    call    art_atlas_draw, [d2, d3, a2, a3], 96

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
 * art_atlas_draw(a0 = buf_ptr)
 * ============================================================================ */
art_atlas_draw:
    mov     a0, (ST_BUF, sp)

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
    bra     .Lstart_loop

.Lno_looks:
    clr     d0
    mov     d0, (ST_LPTR, sp)
    mov     d0, (ST_NLOOKS, sp)

.Lstart_loop:
    clr     d0
    mov     d0, (ST_IDX, sp)

.Lsprite_loop:
    mov     (ST_IDX, sp), d0
    cmp     NUM_SPRITES, d0
    bge     .Ldone

    /* Lookup rect[37 + i] = {u16 rx, u16 ry, u16 w, u16 h} at 0x60f0711c */
    asl     3, d0
    mov     E140_ART_RECTS, a0
    add     d0, a0
    movhu   (0, a0), d1              /* rx */
    movhu   (2, a0), d2              /* ry */
    movhu   (4, a0), d0              /* w */
    cmp     SPRITE_W, d0
    bne     .Lnext_sprite
    movhu   (6, a0), d0              /* h */
    cmp     SPRITE_H, d0
    bne     .Lnext_sprite
    mov     d1, d0
    add     SPRITE_W, d0
    cmp     1024, d0
    bhi     .Lnext_sprite
    mov     d2, d0
    add     SPRITE_H, d0
    cmp     512, d0
    bhi     .Lnext_sprite
    mov     d1, (ST_RX, sp)
    mov     d2, (ST_RY, sp)

    /* Resolve ART slot 0..30 */
    mov     (ST_IDX, sp), d0
    mov     sprite_to_slot, a0
    movbu   (d0, a0), d2
    cmp     31, d2
    bge     .Lnext_sprite
    mov     d2, (ST_SLOT, sp)

    /* If LOOKS.BIN is loaded and slot >= n_looks -> leave stock sprite untouched */
    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Ldraw_card
    cmp     d0, d2
    bge     .Lnext_sprite

.Ldraw_card:
    /* ---- Pass 1: Paint 96x72 slate card (2px border + 3px amber bar) ---- */
    clr     d3                       /* sy = 0..71 */
.Lbg_y:
    cmp     2, d3
    blt     .Lcol_bdr
    cmp     70, d3
    bge     .Lcol_bdr
    cmp     5, d3
    blt     .Lcol_acc
    mov     COL_BG, d2
    bra     .Lcol_ok
.Lcol_acc:
    mov     COL_ACCENT, d2
    bra     .Lcol_ok
.Lcol_bdr:
    mov     COL_BORDER, d2
.Lcol_ok:
    /* a2 = row_base = ST_BUF + ((ay >> 3) << 15) + morton_y4[ay & 7] */
    mov     71, d0
    sub     d3, d0
    mov     (ST_RY, sp), d1
    add     d1, d0                   /* d0 = ay */
    mov     d0, d1
    lsr     3, d0
    asl     15, d0
    and     7, d1
    mov     morton_y4, a0
    movbu   (d1, a0), d1
    add     d1, d0
    mov     (ST_BUF, sp), a2
    add     d0, a2                   /* a2 = row_base (preserved across .Lbg_x!) */

    mov     (ST_RX, sp), a3          /* a3 = ax */
    clr     d1                       /* sx = 0..95 */
.Lbg_x:
    mov     a3, d0
    and     -8, d0
    asl     5, d0
    mov     a2, a1
    add     d0, a1                   /* a1 = tile row base */
    mov     a3, d0
    and     7, d0
    mov     morton_x4, a0
    movbu   (d0, a0), d0
    add     d0, a1                   /* a1 = final pixel address */

    cmp     2, d1
    blt     .Lpx_bdr
    cmp     94, d1
    bge     .Lpx_bdr
    mov     d2, (a1)
    bra     .Lpx_next
.Lpx_bdr:
    mov     COL_BORDER, d0
    mov     d0, (a1)
.Lpx_next:
    inc     a3
    inc     d1
    cmp     SPRITE_W, d1
    blt     .Lbg_x

    inc     d3
    cmp     SPRITE_H, d3
    blt     .Lbg_y

    /* ---- Pass 2: Choose active look initials vs numbered fallback ---- */
    mov     (ST_NLOOKS, sp), d0
    cmp     0, d0
    beq     .Lfallback_num

    /* Check non-empty look name at looks_ptr + 112 + (slot << 6) */
    mov     (ST_SLOT, sp), d0
    asl     6, d0
    mov     (ST_LPTR, sp), a0
    add     d0, a0
    add     112, a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lfallback_num

    /* 2a. Small 1x silver slot label at top (y = 10) */
    call    prep_slot_glyphs, [], 4
    mov     1, d1
    call    calc_text_width, [], 4   /* d0 = total pixel width @ scale 1 */
    mov     SPRITE_W, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, sp)
    mov     10, d0
    mov     d0, (ST_CY, sp)
    mov     1, d0
    mov     d0, (ST_SCALE, sp)
    mov     COL_SILVER, d0
    mov     d0, (ST_FGCOL, sp)
    call    draw_glyphs, [], 4

    /* 2b. Hero 4x white LOOKS.BIN initials ("KC", "PW", ...) at y = 26 */
    call    prep_init_glyphs, [], 4
    mov     (ST_NCHARS, sp), d0
    cmp     0, d0
    beq     .Lnext_sprite
    mov     4, d1
    call    calc_text_width, [], 4
    mov     SPRITE_W, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, sp)
    mov     26, d0
    mov     d0, (ST_CY, sp)
    mov     4, d0
    mov     d0, (ST_SCALE, sp)
    mov     COL_WHITE, d0
    mov     d0, (ST_FGCOL, sp)
    call    draw_glyphs, [], 4
    bra     .Lnext_sprite

.Lfallback_num:
    /* Cold-boot / empty-name fallback: 3x centered white slot number at y = 26 */
    call    prep_slot_glyphs, [], 4
    mov     3, d1
    call    calc_text_width, [], 4
    mov     SPRITE_W, d1
    sub     d0, d1
    lsr     1, d1
    mov     d1, (ST_CX, sp)
    mov     26, d0
    mov     d0, (ST_CY, sp)
    mov     3, d0
    mov     d0, (ST_SCALE, sp)
    mov     COL_WHITE, d0
    mov     d0, (ST_FGCOL, sp)
    call    draw_glyphs, [], 4

.Lnext_sprite:
    mov     (ST_IDX, sp), d0
    inc     d0
    mov     d0, (ST_IDX, sp)
    bra     .Lsprite_loop

.Ldone:
    ret     [d2, d3, a2, a3], 96

/* ============================================================================
 * Helpers (called from art_atlas_draw; frame [] = 4 B ret slot, caller sp at sp+4)
 * ============================================================================ */

/* ascii_to_glyph(d0 = ch) -> d0 = glyph index 0..36 or -1 */
ascii_to_glyph:
    cmp     46, d0                   /* '.' -> 10 */
    bne     1f
    mov     10, d0
    ret     [], 4
1:
    cmp     48, d0                   /* '0'..'9' -> 0..9 */
    blt     .Lbad_ch
    cmp     57, d0
    bgt     2f
    add     -48, d0
    ret     [], 4
2:
    cmp     97, d0                   /* 'a'..'z' -> 'A'..'Z' */
    blt     3f
    cmp     122, d0
    bgt     .Lbad_ch
    add     -32, d0
3:
    cmp     65, d0                   /* 'A'..'Z' -> 11..36 */
    blt     .Lbad_ch
    cmp     90, d0
    bgt     .Lbad_ch
    add     -54, d0                  /* 'A'(65) - 54 = 11 */
    ret     [], 4
.Lbad_ch:
    mov     -1, d0
    ret     [], 4

/* prep_slot_glyphs(): fills ST_GLYPHS[0..3] & ST_NCHARS from ST_SLOT (0..30) */
prep_slot_glyphs:
    mov     (ST_SLOT + 4, sp), d0
    mov     slot_labels, a0
    movbu   (d0, a0), d2
    mov     d2, d3
    lsr     4, d3
    and     15, d2
    inc     d3                       /* art 1..16 */

    mov     sp, a1
    add     ST_GLYPHS + 4, a1
    clr     d1                       /* nchars = 0 */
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
    mov     10, d0                   /* '.' */
    movbu   d0, (a1)
    inc     a1
    movbu   d2, (a1)
    add     2, d1
3:
    mov     d1, (ST_NCHARS + 4, sp)
    ret     [], 4

/* prep_init_glyphs(): extracts 1-2 uppercase/digit glyphs from LOOKS.BIN name */
prep_init_glyphs:
    mov     (ST_SLOT + 4, sp), d0
    asl     6, d0
    mov     (ST_LPTR + 4, sp), a0
    add     d0, a0
    add     112, a0                  /* a0 = ASCII name[0..14] */

    movbu   (a0), d0
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Linit_fail
    mov     sp, a1
    add     ST_GLYPHS + 4, a1
    movbu   d0, (a1)                 /* glyph[0] */
    mov     1, d1
    mov     d1, (ST_NCHARS + 4, sp)

    inc     a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .Linit_done              /* 1-char name */

    /* Tentative second glyph = name[1] (may be space -> 255 marker) */
    cmp     32, d0
    bne     .Linit_ch1
    mov     255, d0
    bra     .Linit_st1
.Linit_ch1:
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Linit_scan_sp
.Linit_st1:
    mov     sp, a1
    add     ST_GLYPHS + 4, a1
    movbu   d0, (1, a1)
    mov     2, d1
    mov     d1, (ST_NCHARS + 4, sp)

.Linit_scan_sp:
    /* Scan rest of name (max 14 bytes from name[1]) for word after space */
    mov     14, d2
.Lsp_loop:
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lsp_end
    cmp     32, d0
    bne     .Lsp_adv
.Lsp_skip:
    inc     a0
    add     -1, d2
    beq     .Lsp_end
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lsp_end
    cmp     32, d0
    beq     .Lsp_skip
    call    ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Lsp_end
    mov     sp, a1
    add     ST_GLYPHS + 4, a1
    movbu   d0, (1, a1)
    mov     2, d1
    mov     d1, (ST_NCHARS + 4, sp)
    bra     .Linit_done
.Lsp_adv:
    inc     a0
    add     -1, d2
    bne     .Lsp_loop

.Lsp_end:
    mov     (ST_NCHARS + 4, sp), d0
    cmp     2, d0
    blt     .Linit_done
    mov     sp, a1
    add     ST_GLYPHS + 4, a1
    movbu   (1, a1), d0
    cmp     255, d0
    bne     .Linit_done
    mov     1, d0
    mov     d0, (ST_NCHARS + 4, sp)
.Linit_done:
    ret     [], 4
.Linit_fail:
    clr     d0
    mov     d0, (ST_NCHARS + 4, sp)
    ret     [], 4

/* calc_text_width(d1 = scale) -> d0 = pixel width */
calc_text_width:
    mov     (ST_NCHARS + 4, sp), d2
    cmp     0, d2
    beq     .Ltw_zero
    mov     d1, a1                   /* preserve scale in a1 */
    clr     d0                       /* sum of glyph widths (unscaled) */
    clr     d3
    mov     sp, a0
    add     ST_GLYPHS + 4, a0
.Ltw_loop:
    movbu   (d3, a0), d1
    cmp     10, d1                   /* '.' has width 2, others width 5 */
    beq     1f
    add     5, d0
    bra     2f
1:
    add     2, d0
2:
    inc     d3
    cmp     d2, d3
    blt     .Ltw_loop
    add     d2, d0                   /* add 1*(nchars - 1) gap */
    add     -1, d0
    mov     a1, d1
    mul     d1, d0                   /* total_w = (sum + n - 1) * scale */
    ret     [], 4
.Ltw_zero:
    clr     d0
    ret     [], 4

/* draw_glyphs(): draws ST_NCHARS from ST_GLYPHS at (ST_CX, ST_CY), scale ST_SCALE, color ST_FGCOL */
draw_glyphs:
    clr     d0
    mov     d0, (ST_CIDX + 4, sp)

.Ldg_char:
    mov     (ST_CIDX + 4, sp), d0
    mov     (ST_NCHARS + 4, sp), d1
    cmp     d1, d0
    bge     .Ldg_done

    mov     sp, a0
    add     ST_GLYPHS + 4, a0
    movbu   (d0, a0), d0
    mov     5, d1
    cmp     10, d0
    bne     1f
    mov     2, d1
1:
    mov     d1, (ST_GW + 4, sp)

    /* a3 = &font_5x7[glyph * 7] */
    mov     d0, d1
    asl     3, d1
    sub     d0, d1
    mov     font_5x7, a3
    add     d1, a3

    clr     d0
    mov     d0, (ST_GY + 4, sp)
.Ldg_gy:
    mov     (ST_GY + 4, sp), d0
    movbu   (d0, a3), d3             /* glyph row bits */
    clr     d0
    mov     d0, (ST_GX + 4, sp)
.Ldg_gx:
    mov     (ST_GW + 4, sp), d1
    mov     (ST_GX + 4, sp), d0
    sub     d0, d1
    add     -1, d1
    mov     1, d0
    asl     d1, d0
    and     d3, d0
    cmp     0, d0
    beq     .Ldg_next_gx

    /* Paint scale x scale block at sprite (cx + gx*scale, cy + gy*scale) */
    mov     (ST_SCALE + 4, sp), d2   /* d2 = scale */
    mov     (ST_GY + 4, sp), d1
    mul     d2, d1
    mov     (ST_CY + 4, sp), d0
    add     d0, d1                   /* d1 = sy0 */

    mov     (ST_GX + 4, sp), d0
    mul     d2, d0
    mov     (ST_CX + 4, sp), a0
    add     a0, d0                   /* d0 = sx0 */

    /* Call write_scale_block(d0=sx0, d1=sy0, a0=&art_atlas_draw_sp) */
    mov     sp, a0
    add     4, a0                    /* a0 = art_atlas_draw sp */
    call    write_scale_block, [d2, d3, a2, a3], 36

.Ldg_next_gx:
    mov     (ST_GX + 4, sp), d0
    inc     d0
    mov     d0, (ST_GX + 4, sp)
    mov     (ST_GW + 4, sp), d1
    cmp     d1, d0
    blt     .Ldg_gx

    mov     (ST_GY + 4, sp), d0
    inc     d0
    mov     d0, (ST_GY + 4, sp)
    cmp     7, d0
    blt     .Ldg_gy

    /* cx += (gw + 1) * scale */
    mov     (ST_GW + 4, sp), d0
    inc     d0
    mov     (ST_SCALE + 4, sp), d1
    mul     d1, d0
    mov     (ST_CX + 4, sp), d1
    add     d0, d1
    mov     d1, (ST_CX + 4, sp)

    mov     (ST_CIDX + 4, sp), d0
    inc     d0
    mov     d0, (ST_CIDX + 4, sp)
    bra     .Ldg_char

.Ldg_done:
    ret     [], 4

/* write_scale_block(d0 = sx0, d1 = sy0, a0 = &art_atlas_draw_sp) */
/* Frame: [d2,d3,a2,a3],36 -> ret slot at 0, locals at +4..+15, saved regs at +20..+35 */
write_scale_block:
    mov     a0, a2                   /* a2 = art_atlas_draw's sp */
    mov     (ST_SCALE, a2), d2       /* d2 = scale */
    mov     d0, (4, sp)              /* local sx0 */
    mov     d1, (8, sp)              /* local sy0 */
    mov     (ST_FGCOL, a2), d3       /* d3 = color */
    mov     0, a3                    /* a3 = dy (0..scale-1) */
.Lwsb_y:
    mov     71, d0
    mov     (8, sp), d1
    add     a3, d1                   /* sy = sy0 + dy */
    sub     d1, d0                   /* 71 - sy */
    mov     (ST_RY, a2), d1
    add     d1, d0                   /* d0 = ay */
    mov     d0, d1
    lsr     3, d0
    asl     15, d0
    and     7, d1
    mov     morton_y4, a0
    movbu   (d1, a0), d1
    add     d1, d0
    mov     (ST_BUF, a2), a1
    add     d0, a1
    mov     a1, (12, sp)             /* row_base in (12,sp) */

    clr     d2                       /* dx = 0..scale-1 */
.Lwsb_x:
    mov     (ST_RX, a2), d1
    mov     (4, sp), d0
    add     d2, d0
    add     d0, d1                   /* d1 = ax */
    mov     d1, d0
    and     -8, d0
    asl     5, d0
    mov     (12, sp), a1
    add     d0, a1
    and     7, d1
    mov     morton_x4, a0
    movbu   (d1, a0), d0
    mov     d3, (d0, a1)             /* store white/fg pixel */

    inc     d2
    mov     (ST_SCALE, a2), d0
    cmp     d0, d2
    blt     .Lwsb_x

    inc     a3
    mov     (ST_SCALE, a2), d0
    cmp     d0, a3
    blt     .Lwsb_y

    ret     [d2, d3, a2, a3], 36

data_start:
morton_x4:
    .byte 0, 4, 16, 20, 64, 68, 80, 84

morton_y4:
    .byte 0, 8, 32, 40, 128, 136, 160, 168

font_5x7:
    /* 0..9 */
    .byte 0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E  /* 0: 0 */
    .byte 0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E  /* 1: 1 */
    .byte 0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F  /* 2: 2 */
    .byte 0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E  /* 3: 3 */
    .byte 0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02  /* 4: 4 */
    .byte 0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E  /* 5: 5 */
    .byte 0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E  /* 6: 6 */
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08  /* 7: 7 */
    .byte 0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E  /* 8: 8 */
    .byte 0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C  /* 9: 9 */
    /* 10: '.' (width 2, bits 1..0) */
    .byte 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x03
    /* 11..36: 'A'..'Z' */
    .byte 0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11  /* 11: A */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E  /* 12: B */
    .byte 0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E  /* 13: C */
    .byte 0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C  /* 14: D */
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F  /* 15: E */
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10  /* 16: F */
    .byte 0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F  /* 17: G */
    .byte 0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11  /* 18: H */
    .byte 0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E  /* 19: I */
    .byte 0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C  /* 20: J */
    .byte 0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11  /* 21: K */
    .byte 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F  /* 22: L */
    .byte 0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11  /* 23: M */
    .byte 0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11  /* 24: N */
    .byte 0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E  /* 25: O */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10  /* 26: P */
    .byte 0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D  /* 27: Q */
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11  /* 28: R */
    .byte 0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E  /* 29: S */
    .byte 0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04  /* 30: T */
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E  /* 31: U */
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04  /* 32: V */
    .byte 0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11  /* 33: W */
    .byte 0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11  /* 34: X */
    .byte 0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04  /* 35: Y */
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F  /* 36: Z */

sprite_to_slot:
    /* 43 Atlas #3 ART sprites (rect[37..79] @ 0x60f0711c) -> ART slot 0..30 */
    .byte 0, 1, 2, 3, 4, 5
    .byte 6, 6, 6, 6, 6
    .byte 7, 7, 7, 7, 7
    .byte 8, 9, 10, 11, 12, 13, 14, 15, 16
    .byte 17, 17, 17, 17, 17
    .byte 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30

slot_labels:
    /* ((art_1_16 - 1) << 4) | sub_0_15 for slots 0..30 */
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
