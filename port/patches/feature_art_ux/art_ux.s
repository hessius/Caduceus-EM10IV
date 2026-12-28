/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — Global OSD GetString (#100)
 * + Independent ART Mode Film-Sim / Grain / Halation Sliders (Track 2 Option B)
 *
 * Placement: Extended Section 6 (0x6121d000 .. <0x6121f000, 0x100-only).
 * Hooks:
 *   - osd_str_hook @ 0x60d0c550 (6 B -> jmp osd_str_hook; nop)
 *   - osd_icon_hook @ 0x60d05896 (7 B -> jmp osd_icon_hook; nop; nop)
 *   - scp_pm_tag_hook @ 0x60df955e, scp_pm_show_hook @ 0x60da50c7, scp_pm_rect_hook @ 0x60da4fe3
 *     (7 B each -> jmp; nop; nop): LV SCP Picture Mode tile badge
 * Exports (for feature_grain, feature_halation, feature_halation_cpu):
 *   - ux_grain_level(a1 = look_rec) -> d0 = effective grain level (0..3), preserves a1
 *   - ux_hl_should_run(a1 = look_rec) -> d0 = 0 (skip), 1 (enable 0x80), 2 (grain handoff), preserves a1
 *   - ux_hl_weight(a1 = look_rec, d2 = caller_pc) -> d0 = combiner weight, preserves a1
 *   - ux_hl_stage(a1 = look_rec) -> d0 = 0 (bail) or (tint<<4)|stage, preserves a1
 *   - ux_glow_lv(a1 = look_rec) -> d0 = 1 when Glow resolves to Bloom (live-view SF pass), preserves a1
 *
 * Rules: zero clr aN; zero 0xf9/0xfb forms; 100% stock fallback when LOOKS.BIN absent.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global osd_str_hook
    .global osd_icon_hook
    .global scp_pm_tag_hook
    .global scp_pm_show_hook
    .global scp_pm_rect_hook
    .global scp_sids_hook
    .global scp_hdr_hook
    .global scp_picker_hook
    .global ux_art_sb_rows
    .global ux_art_sb_row2
    .global ux_art_sb_row3
    .global ux_art_sb_row4
    .global ux_art_sb_icon2
    .global ux_art_sb_icon3
    .global ux_art_sb_icon4
    .global ux_art_sb_lbls
    .global ux_grain_level
    .global ux_hl_should_run
    .global ux_hl_weight
    .global ux_hl_stage
    .global ux_glow_lv
.if ENABLE_BORDER
    .global ux_border_level
.endif
.if ENABLE_EXT_SB
    .global ux_art_sb_row5
    .global ux_art_sb_vscroll
    .global ux_art_sb_row2_cnt
    .global ux_art_sb_row5_upd
    .global ux_sb_update_row
    .global ux_art_sb_touch_vrow
    .global ux_sb_draw_first
    .global ux_sb_draw_next
.endif
    .global data_start

    .equ P_SD_STATE,   6
    .equ P_LOOKS_PTR,  8
    .equ P_LOOKS_META, 12
    .equ P_RING_IDX,   40
    .equ P_RING_BUF,   48        /* 4 x 48B UTF-16LE slots in 256B P block */

    /* Macro: PROP_GET key, idx
     * Calls E140_PROP_GETTER with key in d0, idx in d1, default 0 in a0.
     * Returns value in d0. Clobbers d2, d3. Preserves a1, a2, a3. */
    .macro  PROP_GET key idx
        mov     \key, d0
        mov     \idx, d1
        mov     0, a0
        call    E140_PROP_GETTER, [d2, d3], 12
    .endm

_start:

/* ============================================================================
 * 1. Global OSD GetString hook @ 0x60d0c550
 *    Stock fn ABI: call 0x60d0c550,[d2],8 (d0 = str_id -> a0 = wchar*, ret [d2],8).
 *    Displaced 6B: mov d0,d2; call E140_LANG_BANK_GET,[],0 -> resume 0x60d0c556.
 * ============================================================================ */
osd_str_hook:
    mov     d0, d2
    call    osd_str_resolve, [d2, d3, a2, a3], 24
    cmp     0, a0
    beq     .Losd_stock
    ret     [d2], 8

.Losd_stock:
    mov     d2, d0                   /* restore d0 = str_id before bank helper */
    call    E140_LANG_BANK_GET, [], 0
    jmp     E140_OSD_STR_RESUME      /* 0x60d0c556 (d2 == str_id intact!) */

/* osd_str_resolve(d0 = str_id) -> a0 = wchar* or 0 for stock fallback */
osd_str_resolve:
    mov     d0, d2                   /* d2 = str_id */
.if ENABLE_PLAY_NAME
    /* feature_play_name: 0x7ff2 -> the shown look name in its block (P+44 -> block+40), else stock */
    cmp     PN_STRID, d2
    bne     .Lpn_done
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lres_null
    mov     (44, a0), a0
    cmp     0, a0
    beq     .Lres_null
    add     40, a0
    movhu   (a0), d0
    cmp     0, d0
    beq     .Lres_null
    ret     [d2, d3, a2, a3], 24
.Lpn_done:
.endif
    /* 1a-pre. Custom Halo Color IDs (0x7f00..0x7f05) active even without LOOKS.BIN */
    mov     ux_custom_str_tbl, a0
.Lcust_loop:
    movhu   (0, a0), d0
    cmp     0, d0
    beq     .Lcust_xstr
    cmp     d2, d0
    beq     .Lux_str_hit
    add     4, a0
    bra     .Lcust_loop
.Lcust_xstr:
.if ENABLE_BF_XSTR
    mov     d2, d0                  /* Button Function action labels; works without LOOKS.BIN */
    mov     BF_XSTR_FIRST, d1
    sub     d1, d0
    cmp     BF_XSTR_CNT, d0
    bcc     .Lbf_xstr_done          /* unsigned: id outside the range */
    asl2    d0
    mov     E140_BF_XSTR_PTRS, a0
    add     d0, a0
    mov     (a0), a0                /* never 0: the array is dense */
    ret     [d2, d3, a2, a3], 24
.Lbf_xstr_done:
.endif
.if ENABLE_EXT_SB
    mov     d2, d0
    mov     SB_XSTR_FIRST, d1
    sub     d1, d0
    cmp     SB_XSTR_CNT, d0
    bcc     .Lchk_looks
    asl2    d0
    mov     E140_SB_XSTR_PTRS, a0
    add     d0, a0
    mov     (a0), a0
    ret     [d2, d3, a2, a3], 24
.endif

.Lchk_looks:
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lres_null
    movbu   (P_SD_STATE, a0), d0
    cmp     1, d0
    bne     .Lres_null
    mov     (P_LOOKS_PTR, a0), d1
    cmp     0, d1
    beq     .Lres_null
    movhu   (P_LOOKS_META, a0), d0   /* n_looks */
    cmp     1, d0
    blt     .Lres_null
    cmp     32, d0
    bgt     .Lres_null

    mov     a0, a2                   /* a2 = P */
    mov     d1, a3                   /* a3 = looks_ptr */

.if ENABLE_CC_NAME
    /* 1-cc (#117 Phase 3a). Color Creator name strings ("Color Creator" 0x04f6,
       "@A042@Color Creator" 0x0913) -> the look the CC Hue selects (Hue < n),
       else stock. d3 = 0x04f6 / 0x0913 (> 31, disjoint from ART max_var) tells
       .Lslot_ok which prefix/buffer to emit ("C:" in P_RING_BUF vs "@A042@Color: "
       in E140_CC_MENU_BUF). */
    clr     d3
    cmp     E140_STR_CC, d2
    beq     .Lcc_name
    cmp     E140_STR_CC_ICON, d2
    bne     .Lcc_done
.Lcc_name:
    mov     d2, d3
    PROP_GET  E140_PROP_HUE_KEY, 0   /* preserves d2/d3/a2/a3 */
    mov     d0, d2                   /* d2 = slot (unsigned check vs n at .Lslot_ok) */
    bra     .Lslot_ok
.Lcc_done:
.endif

    /* 1a. Check static Grain/Halation label overrides */
    mov     ux_str_tbl, a0
.Lux_str_loop:
    movhu   (0, a0), d0
    cmp     0, d0
    beq     .Lchk_art_osd
    cmp     d2, d0
    beq     .Lux_str_hit
    add     4, a0
    bra     .Lux_str_loop

.Lux_str_hit:
    movhu   (2, a0), d0
    mov     ux_str_pool, a0
    add     d0, a0
    ret     [d2, d3, a2, a3], 24

.Lchk_art_osd:
    /* 1b. Check 16 base ART filter OSD string IDs (plain, @A032@, @A051@) */
    mov     art_osd_tbl, a0
.Lart_loop:
    movhu   (0, a0), d0
    cmp     0, d0
    beq     .Lchk_var31
    cmp     d2, d0
    beq     .Lart_hit
    add     4, a0
    bra     .Lart_loop

.Lchk_var31:
    /* 1c. 31-slot variant name IDs (picker/SCP header 0x0a75.., Picture Mode 0x0a98..):
       the ID itself names the slot, no variation prop needed. */
    mov     art_var62_ids, a0
    clr     d1
.Lvar_loop:
    movhu   (a0), d0
    cmp     d2, d0
    beq     .Lvar_hit
    add     2, a0
    inc     d1
    cmp     62, d1
    bne     .Lvar_loop
    bra     .Lres_null
.Lvar_hit:
    cmp     31, d1
    blt     1f
    add     -31, d1
1:
    mov     d1, d2                   /* d2 = slot 0..30 */
    bra     .Lslot_ok

.Lart_hit:
    movbu   (2, a0), d0              /* art_idx 0..15 */
    mov     d0, d1
    add     d0, d0
    add     d1, d0                   /* d0 = art_idx * 3 */
    mov     art_slot_tbl, a0
    add     d0, a0
    movbu   (0, a0), d2              /* d2 = base_slot */
    movbu   (1, a0), d3              /* d3 = max_var */
    movbu   (2, a0), d1              /* d1 = prop_idx (0 or 1..12) */
    cmp     0, d1
    beq     .Lslot_ok

    mov     E140_PROP_ART_VAR_KEY, d0
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12  /* prop_idx (d1) not needed after this call */
    cmp     1, d0
    blt     .Lslot_ok
    cmp     d3, d0
    bgt     .Lslot_ok
    add     -1, d0
    add     d0, d2                   /* d2 = slot = base_slot + var - 1 */

.Lslot_ok:
    movhu   (P_LOOKS_META, a2), d0
    cmp     d0, d2
    bcc     .Lres_null               /* slot >= n_looks -> stock fallback */

    /* name_ptr = looks_ptr + 112 + (slot << 6) */
    mov     d2, d0
    asl     6, d0
    mov     a3, a0
    add     d0, a0
    add     112, a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lres_null               /* empty name -> stock fallback */

.if ENABLE_CC_NAME
    cmp     E140_STR_CC_ICON, d3
    bne     .Lring_alloc
    jmp     .Lcc_menu_emit
.Lring_alloc:
.endif
    /* Allocate rotating slot in P+48..P+239 (4 x 48 B) */
    mov     (P_RING_IDX, a2), d0
    mov     d0, d1
    inc     d1
    mov     d1, (P_RING_IDX, a2)
    and     3, d0
    mov     d0, d1
    asl     5, d0                    /* idx * 32 */
    asl     4, d1                    /* idx * 16 */
    add     d1, d0                   /* idx * 48 */
    mov     a2, a1
    add     P_RING_BUF, a1
    add     d0, a1                   /* a1 = dest UTF-16LE buffer */
    mov     a1, a3                   /* save start ptr in a3 */
.if ENABLE_CC_NAME
    cmp     E140_STR_CC, d3
    bne     .Lcp_name
    mov     0x43, d0                 /* "C:" prefix (4 B; + <=14 chars + NUL <= 34 B <= 48 B) */
    movhu   d0, (0, a1)
    mov     0x3a, d0
    movhu   d0, (2, a1)
    add     4, a1
    mov     1, d1                    /* cap 0x04f6 name copy at 14 chars (fits 244 px SCP tile) */
    bra     .Lutf16_cp
    nop                              /* preserve frozen v0.4.1 ux_grain_level addr 0x6121d186 */
    nop
    nop
.endif

.Lcp_name:
    clr     d1
.Lutf16_cp:
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lutf16_end
    movhu   d0, (a1)
    inc     a0
    add     2, a1
    inc     d1
    cmp     15, d1
    bne     .Lutf16_cp

.Lutf16_end:
    clr     d0
    movhu   d0, (a1)
    mov     a3, a0
    ret     [d2, d3, a2, a3], 24

.Lres_null:
    mov     0, a0
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 2. Slider Helper: ux_grain_level(a1 = look_rec) -> d0 = 0..3 (preserves a1)
 *    sid 461 (prop 0xdd61, 0): 0=Look, 1=Off(0), 2=Low(1), 3=Med(2), 4=High(3)
 * ============================================================================ */
ux_grain_level:
    mov     a1, (4, sp)              /* preserve look_rec across prop_getter */
    PROP_GET  E140_PROP_GRAIN_KEY, 0
    mov     (4, sp), a1

    cmp     1, d0
    blt     .Lgl_look
    cmp     4, d0
    bgt     .Lgl_look
    add     -1, d0                   /* 1->0, 2->1, 3->2, 4->3 */
    ret     [d2, d3, a2, a3], 24

.Lgl_look:
    movbu   (24, a1), d0
    cmp     3, d0
    bls     1f
    clr     d0
1:
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 3. Bloom/Clarity ("Glow", sid 890) and Halation (sid 463) are independent
 *    channels (#113). One LOOKS.BIN record carries a single effect_id, so a look
 *    feeds one channel; the on-camera rows override each channel separately and
 *    the two stack: Glow sets the Soft Focus combiner weight, Halation the CPU
 *    halo stage (feature_halation_cpu).
 *
 *    3a. ux_tint_read(a1 = look_rec) -> d0 = tint 0..4
 *        Halo Color (sid 889, 0xdd71 idx2) 1..4 overrides, else look bloom_tint
 *        (+47, >4 -> 0). Preserves a1.
 * ============================================================================ */
ux_tint_read:
    mov     a1, a2
    PROP_GET  E140_PROP_HAL_KEY, 2   /* sid 889: 0=Look, 1=Red, 2=Amber, 3=Warm, 4=Blue */
    mov     a2, a1
    cmp     1, d0
    blt     1f
    cmp     4, d0
    bgt     1f
    ret     [d2, d3, a2, a3], 24
1:
    movbu   (47, a1), d0
    cmp     4, d0
    bls     2f
    clr     d0
2:
    ret     [d2, d3, a2, a3], 24

/* 3b. ux_glow_read(a1 = look_rec) -> d0 = 0 / 1 (bloom) / 3 (clarity),
 *     d1 = strength 1..5, a0 = Combiner-11 tint 0..4 (look bloom only).
 *     sid 890 (0xdd71 idx3): 0=Look, 1=Off, 2=Bloom (s2), 3=Bloom+ (s4), 4=Clarity (s3).
 *     Preserves a1. */
ux_glow_read:
    mov     a1, a2
    PROP_GET  E140_PROP_HAL_KEY, 3   /* sid 890 Glow */
    mov     a2, a1
    cmp     2, d0
    beq     .Lg_bloom
    cmp     3, d0
    beq     .Lg_bloomp
    cmp     4, d0
    beq     .Lg_clar
    cmp     1, d0
    beq     .Lg_off
    /* Look (0 or unknown): the look's own Bloom (1) / Clarity (3), strength 1..5 */
    movbu   (29, a1), d1
    cmp     1, d1
    blt     .Lg_off
    cmp     5, d1
    bhi     .Lg_off
    movbu   (28, a1), d0
    cmp     3, d0
    beq     .Lg_look_clar
    cmp     1, d0
    bne     .Lg_off
    mov     d1, a3                   /* a3 = strength (callee-saved) */
    call    ux_tint_read, [d2, d3, a2, a3], 24
    mov     d0, a0                   /* a0 = tint */
    mov     a3, d1
    mov     1, d0
    ret     [d2, d3, a2, a3], 24
.Lg_look_clar:
    mov     0, a0
    ret     [d2, d3, a2, a3], 24     /* d0 = 3, d1 = strength */
.Lg_bloom:
    mov     1, d0
    mov     2, d1
    mov     0, a0
    ret     [d2, d3, a2, a3], 24
.Lg_bloomp:
    mov     1, d0
    mov     4, d1
    mov     0, a0
    ret     [d2, d3, a2, a3], 24
.Lg_clar:
    mov     3, d0
    mov     3, d1
    mov     0, a0
    ret     [d2, d3, a2, a3], 24
.Lg_off:
    clr     d0
    clr     d1
    mov     0, a0
    ret     [d2, d3, a2, a3], 24

/* 3c. ux_halo_read(a1 = look_rec) -> d0 = 1 (halo on) / 0, d1 = strength 1..5,
 *     a0 = halo tint 1..4.  sid 463 (0xdd71 idx0): 0=Look, 1=Off, 2..4 = Low/Med/High.
 *     Look: effect_id 2 (tint 0 -> Red), or a tinted look Bloom (effect_id 1, final
 *     tint 1..4: its CPU halo). Preserves a1. */
ux_halo_read:
    mov     a1, a2
    PROP_GET  E140_PROP_HAL_KEY, 0   /* sid 463 Halation */
    mov     a2, a1
    cmp     1, d0
    beq     .Lh_off
    cmp     2, d0
    beq     .Lh_low
    cmp     3, d0
    beq     .Lh_med
    cmp     4, d0
    beq     .Lh_high
    /* Look (0 or unknown) */
    movbu   (29, a1), d1
    cmp     1, d1
    blt     .Lh_off
    cmp     5, d1
    bhi     .Lh_off
    movbu   (28, a1), d0
    cmp     2, d0
    beq     .Lh_go
    cmp     1, d0
    bne     .Lh_off
    mov     d1, a3                   /* tinted look Bloom -> CPU halo */
    call    ux_tint_read, [d2, d3, a2, a3], 24
    cmp     1, d0
    blt     .Lh_off
    cmp     4, d0
    bhi     .Lh_off
    mov     d0, a0
    mov     a3, d1
    mov     1, d0
    ret     [d2, d3, a2, a3], 24
.Lh_low:
    mov     1, d1
    bra     .Lh_go
.Lh_med:
    mov     3, d1
    bra     .Lh_go
.Lh_high:
    mov     5, d1
.Lh_go:
    mov     d1, a3                   /* halation: tint 1..4, else Red (1) */
    call    ux_tint_read, [d2, d3, a2, a3], 24
    cmp     1, d0
    blt     1f
    cmp     4, d0
    bls     2f
1:
    mov     1, d0
2:
    mov     d0, a0
    mov     a3, d1
    mov     1, d0
    ret     [d2, d3, a2, a3], 24
.Lh_off:
    clr     d0
    clr     d1
    mov     0, a0
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 4. ux_hl_should_run(a1 = look_rec) -> d0 = 0 (skip), 1 (go_art), 2 (grain handoff)
 *    Runs the Soft Focus passes when either channel is on. Preserves a1.
 * ============================================================================ */
ux_hl_should_run:
    mov     a1, a2
    call    ux_glow_read, [d2, d3, a2, a3], 24
    cmp     0, d0
    bne     .Lsr_on
    mov     a2, a1
    call    ux_halo_read, [d2, d3, a2, a3], 24
    cmp     0, d0
.if ENABLE_BORDER
    bne     .Lsr_on
    mov     a2, a1
    call    ux_border_level, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lsr_skip
.else
    beq     .Lsr_skip
.endif
.Lsr_on:
.if ENABLE_GRAIN
    mov     a2, a1
    call    ux_grain_level, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lsr_go
    mov     2, d0                    /* grain + glow/halation -> let gr_wl build GF Block-2 */
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24
.endif

.Lsr_go:
    mov     1, d0
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

.Lsr_skip:
    clr     d0
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 5. ux_hl_weight(a1 = look_rec, d2 = caller_pc) -> d0 = SF weight (or 1024), preserves a1
 *    Glow on: Bloom W[s] (+ tint on Combiner 11) / Clarity on Combiner 11 (C12 1024).
 *    Glow off: Halation alone keeps the camera-tested weight (1024 with the CPU halo).
 * ============================================================================ */
ux_hl_weight:
    mov     a1, a2
    mov     d2, a3                   /* save caller PC across calls */
    call    ux_glow_read, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lw_halo
    add     -1, d1
    add     d1, d1                   /* offset = (strength - 1) * 2 */
    cmp     3, d0
    bne     .Lw_gbloom
    /* Clarity: Combiner 11 uses clarity LUT, C12 neutral 1024 */
    cmp     E140_C11_RET, a3
    bne     .Lw_neutral
    mov     ux_clarity_w, a0
    add     d1, a0
    movhu   (a0), d0
    bra     .Lw_done

.Lw_gbloom:
    mov     a0, d3                   /* d3 = tint 0..4 */
    mov     ux_bloom_w, a0
    add     d1, a0
    movhu   (a0), d0
    cmp     E140_C11_RET, a3
    bne     .Lw_done                 /* C12 gets base bloom weight */
    cmp     4, d3
    bls     1f
    clr     d3
1:
    add     d3, d0                   /* Combiner 11 encodes tint as w + tint */
    bra     .Lw_done

.Lw_halo:
    mov     a2, a1
    call    ux_halo_read, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lw_neutral
.if ENABLE_HALATION_CPU
    bra     .Lw_neutral              /* halation alone: crisp CPU halo, no SF pre-blur */
.else
    mov     a0, d3                   /* d3 = tint 1..4 */
    add     -1, d1
    add     d1, d1
    mov     ux_bloom_w, a0
    add     d1, a0
    movhu   (a0), d0
    cmp     E140_C11_RET, a3
    bne     .Lw_done
    add     d3, d0
    bra     .Lw_done
.endif

.Lw_neutral:
    mov     1024, d0
.Lw_done:
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 6. ux_hl_stage(a1 = look_rec) -> d0 = (tint << 4) | stage (or 0 to bail)
 *    CPU halo stage from the Halation channel only. Preserves a1.
 * ============================================================================ */
ux_hl_stage:
    mov     a1, a2
    call    ux_halo_read, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lst_zero
    add     -1, d1
    lsr     1, d1
    inc     d1                       /* stage 1..3: 1-2 Low, 3-4 Med, 5 High */
    mov     a0, d0
    asl     4, d0
    or      d1, d0
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

.Lst_zero:
    clr     d0
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

/* ============================================================================
 * 6b. ux_glow_lv(a1 = look_rec) -> d0 = 1 when the Glow channel is Bloom (live view
 *     gets the stock LV Soft Focus pass; Clarity/Halation stay stills-only). Preserves a1.
 * ============================================================================ */
ux_glow_lv:
    mov     a1, a2
    call    ux_glow_read, [d2, d3, a2, a3], 24
    cmp     1, d0
    beq     1f
    clr     d0
1:
    mov     a2, a1
    ret     [d2, d3, a2, a3], 24

.if ENABLE_BORDER
/* ============================================================================
 * 6c. ux_border_level(a1 = look_rec) -> d0 = signed -5..+5 (0 if Off/invalid)
 *     Reads sid 878 (0xF5F1 idx 11): 0=Off, 1..5=Black -1..-5, 6..10=White +5..+1.
 *     Preserves a1.
 * ============================================================================ */
ux_border_level:
    mov     a1, a2
    PROP_GET  0xF5F1, 11
    mov     a2, a1
    cmp     10, d0
    bhi     .Lbd_off
    cmp     0, d0
    beq     .Lbd_done                /* 0 -> 0 (Off) */
    cmp     5, d0
    bhi     .Lbd_white               /* 6..10 -> +(11 - raw) = +5..+1 */
    not     d0                       /* 1..5  -> -raw        = -1..-5 */
    inc     d0
    ret     [d2, d3, a2, a3], 24
.Lbd_white:
    mov     11, d1
    sub     d0, d1
    mov     d1, d0
    ret     [d2, d3, a2, a3], 24
.Lbd_off:
    clr     d0
.Lbd_done:
    ret     [d2, d3, a2, a3], 24
.endif

/* ============================================================================
 * 7. ART Left-Hand Sidebar Hooks (0x13c3: row2..4 + icon2..4)
 *    Enable Grain (461), Halation (463), Halo Color (889) on all ART slots when
 *    LOOKS.BIN is loaded, while keeping tbl1/tbl2 100% stock untouched.
 * ============================================================================ */
ux_has_looks:
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lhl_no
    movbu   (P_SD_STATE, a0), d0
    cmp     1, d0
    bne     .Lhl_no
    mov     (P_LOOKS_PTR, a0), d0
    cmp     0, d0
    beq     .Lhl_no
    movhu   (P_LOOKS_META, a0), d0
    cmp     1, d0
    blt     .Lhl_no
    cmp     32, d0
    bgt     .Lhl_no
    mov     1, d0
    ret     [d2, d3, a2, a3], 24
.Lhl_no:
    clr     d0
    ret     [d2, d3, a2, a3], 24

ux_art_sb_rows:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    mov     d0, d1
    mov     (12, sp), d0             /* restore sid 280 for 0x60de29c8 Art Bracketing check */
    cmp     0, d1
.if ENABLE_EXT_SB
    bne     .Lsb_ext                 /* LOOKS.BIN + extended sidebar -> SB_NROWS logical rows (5-slot virtual scroll) */
.else
    bne     .Lsb_five                /* LOOKS.BIN active -> 5 rows (viewer is bounded to 5) */
.endif
    cmp     74, d0                   /* stock Grainy Film -> 5 rows */
    beq     .Lsb_five
    jmp     E140_SB_ROWS_CHK_DT      /* 0x60de29b4 (stock Dramatic Tone II / 3 rows) */
.if ENABLE_EXT_SB
.Lsb_ext:
    mov     (8, sp), a2
    mov     SB_NROWS, d1
    add     88, a2
    jmp     E140_SB_ROWS_STORE       /* 0x60de29c6 (stores the count; sid280==3 still clamps to 2 at 0x60de29c8!) */
.endif
.Lsb_five:
    jmp     E140_SB_ROWS_FIVE        /* 0x60de29b8 (5 rows; d0==3 clamps to 2 at 0x60de29c8) */

ux_art_sb_row2:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     461, d0
    mov     d0, (12, sp)
    jmp     E140_SB_ROW_DONE         /* 0x60d5ea26 */
1:
    /* Stock call, always.  Do not gate this on sd_state: SETTINGS_MGR returns the
       settings object in a0 and the resume block dereferences it (0x60d5e8a2/
       0x60d5e92a/0x60d5e99d), so skipping the call leaves a0 = P and faults at
       (P+8).  See port/docs/known_issues.md #4. */
    call    E140_SETTINGS_MGR, [], 4 /* 0x607f2719 */
    jmp     E140_SB_ROW2_RESUME      /* 0x60d5e8a2 */

ux_art_sb_row3:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     463, d0
    mov     d0, (12, sp)
    jmp     E140_SB_ROW_DONE         /* 0x60d5ea26 */
1:
    /* Stock call, always.  Do not gate this on sd_state: SETTINGS_MGR returns the
       settings object in a0 and the resume block dereferences it (0x60d5e8a2/
       0x60d5e92a/0x60d5e99d), so skipping the call leaves a0 = P and faults at
       (P+8).  See port/docs/known_issues.md #4. */
    call    E140_SETTINGS_MGR, [], 4 /* 0x607f2719 */
    jmp     E140_SB_ROW3_RESUME      /* 0x60d5e92a */

ux_art_sb_row4:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     889, d0
    mov     d0, (12, sp)
    jmp     E140_SB_ROW_DONE         /* 0x60d5ea26 */
1:
    /* Stock call, always.  Do not gate this on sd_state: SETTINGS_MGR returns the
       settings object in a0 and the resume block dereferences it (0x60d5e8a2/
       0x60d5e92a/0x60d5e99d), so skipping the call leaves a0 = P and faults at
       (P+8).  See port/docs/known_issues.md #4. */
    call    E140_SETTINGS_MGR, [], 4 /* 0x607f2719 */
    jmp     E140_SB_ROW4_RESUME      /* 0x60d5e99d */

ux_art_sb_icon2:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     461, d0
    jmp     E140_SB_ICON2_RESUME     /* 0x60d5a4af */
1:
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     (4, a2), d0
    jmp     E140_SB_ICON2_RESUME

ux_art_sb_icon3:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     463, d0
    jmp     E140_SB_ICON3_RESUME     /* 0x60d5a522 */
1:
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     (8, a2), d0
    jmp     E140_SB_ICON3_RESUME

ux_art_sb_icon4:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     889, d0
    jmp     E140_SB_ICON4_RESUME     /* 0x60d5a59d */
1:
    /* Stock call, always: a0 is dereferenced by the resume block below. */
    call    E140_SETTINGS_MGR, [], 4
    mov     (12, a2), d0
    jmp     E140_SB_ICON4_RESUME

ux_art_sb_lbls:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     d2, a0
    mov     E140_SB_LBL_ROW2, d0     /* {sb_grain_vals, 5} */
    mov     d0, (1828, a0)
    mov     E140_SB_LBL_ROW3, d0     /* {sb_hal_vals, 5} */
    mov     d0, (1832, a0)
    mov     E140_SB_LBL_ROW4, d0     /* {sb_hcol_vals, 5} */
    mov     d0, (1836, a0)
1:
    /* Stock call, always.  Gating this on sd_state skipped the viewer initializer
       during every early-boot render and forever on a card-less body. */
    mov     d2, a0
    call    E140_SB_VIEWER_INIT, [d2, d3, a2, a3], 116
    jmp     E140_SB_LBLS_RESUME

.if ENABLE_EXT_SB
/* ============================================================================
 * 7a. ART Quick Menu Sidebar (0x13c3) — rows 5..SB_NROWS-1 (docs/art_sidebar_rows.md)
 *     Glow, Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount, Sharpness (--sharp-off builds), Border.
 *     Data driven: E140_SB_XROWS = 16 B per row {u16 sid, u16 nvals, u32 labels, u32 icons, u32 0},
 *     icons = 8 B per stored value {u16 v_sel, u16 h_sel, u16 h_unsel, u16 v_unsel}, labels = 12 B {val, str, empty}.
 *     Stateless virtual viewport: scroll_top = max(0, row - 4), the selected extra row always sits in slot 4.
 *     Keeps all 5 physical slots, disp_info (201, 176B), 65515 & TruePic VIII stock.
 * ============================================================================ */
    .equ SB_FIRST_X, 5

/* ux_sb_rec(d0 = row) -> a0 = row record or 0 when row is not an extra row. Clobbers d0 only. */
ux_sb_rec:
    mov     0, a0
    cmp     SB_FIRST_X, d0
    blt     1f
    cmp     SB_NROWS, d0
    bge     1f
    add     -SB_FIRST_X, d0
    asl     4, d0
    mov     E140_SB_XROWS, a0
    add     d0, a0
1:
    ret     [], 4

/* ux_sb_ico(a0 = row record, d0 = stored value) -> a0 = icon entry (an invalid value shows entry 0). Clobbers d0, d1. */
ux_sb_ico:
    movhu   (2, a0), d1              /* nvals */
    cmp     d1, d0
    bcs     1f
    clr     d0
1:
    asl     3, d0
    mov     (8, a0), a0
    add     d0, a0
    ret     [], 4

/* Hook 2: SB_ROW5_SITE @ 0x60d5e891 (10B) -> sid of an extra row when LOOKS.BIN active */
ux_art_sb_row5:
    cmp     0, d2
    beq     .Lsr5_done               /* Row 0 (EV) -> keep (12,sp)=2 */
    mov     d2, d0
    call    ux_sb_rec, [], 4
    cmp     0, a0
    beq     .Lsr5_art                /* Row 1 (ART) -> stock 0x60d5ea1e */
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lsr5_art
    mov     d2, d0
    call    ux_sb_rec, [], 4
    movhu   (0, a0), d0              /* sid */
    mov     d0, (12, sp)
.Lsr5_done:
    jmp     E140_SB_ROW_DONE         /* 0x60d5ea26 */
.Lsr5_art:
    jmp     E140_SB_ROW_FALLBACK     /* 0x60d5ea1e */

/* Hook 3: SB_VSCROLL_SITE @ 0x60d5a5ef (5B) -> clamp disp_info+49=5; fill the viewport for rows >= 5 */
ux_art_sb_vscroll:
    exthu   d0
    cmp     SB_NROWS, d0
    bne     .Lvs_stock
    mov     (40, sp), a0
    mov     5, d0
    movbu   d0, (49, a0)             /* clamp disp_info+49 to 5 visible physical rows */
    mov     (28, sp), d0             /* row_id */
    mov     (20, sp), a0             /* &ucSettingIconID[0]; rows 0..4 are already populated (unsel if row_id >= 5) */
    call    ux_sb_vfill, [d2, d3, a2, a3], 32
    mov     0, a2
    mov     0, a3
    mov     5, d0
    jmp     E140_SB_VSCROLL_FIVE     /* 0x60d5a613 (copies 5-row usSettingIconBaseID + touch highlight) */
.Lvs_stock:
    cmp     3, d0
    bne     .Lvs_chk5
    jmp     E140_SB_VSCROLL_THREE    /* 0x60d5a5f4 */
.Lvs_chk5:
    jmp     E140_SB_VSCROLL_FIVE     /* 0x60d5a613 */

/* ux_sb_vfill(d0 = row, a0 = u32 icons[5]): row >= 5: slots 0..3 = rows row-4..row-1 (unsel), slot 4 = row (sel).
 * Reads icons[l] only for l > slot, so the copy up is safe in ascending order. */
ux_sb_vfill:
    mov     d0, d3                   /* row */
    mov     a0, a3                   /* dst slot cursor */
    mov     a0, (4, sp)
    call    ux_sb_rec, [], 4
    cmp     0, a0
    beq     9f                       /* rows 0..4: viewport [0..4] already populated */
    mov     a0, (8, sp)              /* selected row record */
    mov     d3, d2
    add     -4, d2                   /* l = first visible row (>= 1) */
1:
    mov     d2, d0
    call    ux_sb_rec, [], 4
    cmp     0, a0
    bne     2f
    mov     d2, d0
    asl2    d0
    mov     (4, sp), a0
    add     d0, a0
    mov     (a0), d0                 /* stock-populated row 1..4 */
    bra     3f
2:
    mov     a0, (12, sp)             /* extra row: name + stored value, unselected */
    call    ux_sb_val, [], 8
    mov     (12, sp), a0
    call    ux_sb_ico, [], 4
    movhu   (6, a0), d0              /* v_unsel */
3:
    mov     d0, (a3)
    add     4, a3
    inc     d2
    cmp     d3, d2
    blt     1b
    /* slot 4: selected icon for the stored value (sid -> {key, idx} from the stock sid table) */
    mov     (8, sp), a0
    call    ux_sb_val, [], 8
    mov     (8, sp), a0
    call    ux_sb_ico, [], 4
    movhu   (0, a0), d0              /* v_sel */
    mov     d0, (a3)
9:
    ret     [d2, d3, a2, a3], 32

/* ux_sb_val(a0 = row record) -> d0 = stored value (sid -> {key, idx} from the stock sid table). call [], 8 */
ux_sb_val:
    movhu   (0, a0), d0
    asl2    d0
    mov     E140_SID_TBL, a0
    add     d0, a0
    movhu   (2, a0), d1              /* prop idx */
    movhu   (0, a0), d0              /* prop key */
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12
    extbu   d0
    ret     [], 8

/* Hooks 7/8: SB_DRAW_FIRST 0x60c50425 (slot 0) and SB_DRAW_NEXT 0x60c50476 (slots 1..4), both 5 B
 * `call c3d_draw_sprite(d0 = set 5, d1 = icon id, a0 = x float, a1 = y float),[d2,d3,a2],32`.
 * id 0x8000 | strip << 9 | name id: draw the 56x48 name card, then the 56x24 value strip at the same lower left corner. */
ux_sb_draw_first:
    call    ux_sb_draw_pair, [], 20
    jmp     E140_SB_DRAW_FIRST_RESUME
ux_sb_draw_next:
    call    ux_sb_draw_pair, [], 20
    jmp     E140_SB_DRAW_NEXT_RESUME
ux_sb_draw_pair:
    btst    0x8000, d1
    beq     1f
    mov     d1, (4, sp)
    mov     a0, (8, sp)
    mov     a1, (12, sp)
    and     0x1FF, d1
    call    E140_C3D_DRAW_SPRITE, [d2, d3, a2], 32
    mov     (4, sp), d1
    lsr     9, d1
    and     63, d1
    add     SB_STRIP_ID_BASE, d1
    mov     (8, sp), a0
    mov     (12, sp), a1
    mov     5, d0
1:
    call    E140_C3D_DRAW_SPRITE, [d2, d3, a2], 32
    ret     [], 20

/* Hook 4: SB_ROW2_CNT_SITE @ 0x60d5a30c (6B) -> clamp Row 2's overwrite of disp_info+49 to <= 5 */
ux_art_sb_row2_cnt:
    mov     (52, sp), d0
    cmp     5, d0
    ble     1f
    mov     5, d0
1:
    mov     (20, sp), a0
    movbu   d0, (a0)
    jmp     E140_SB_ROW2_CNT_RESUME  /* 0x60d5a312 */

/* Hook 5: SB_ROW5_UPD_SITE @ 0x60d5a0bf (10B) -> dispatch the extra rows to ux_sb_update_row */
ux_art_sb_row5_upd:
    cmp     4, d0
    beq     .Lr5u_row4
    call    ux_sb_rec, [], 4
    cmp     0, a0
    beq     .Lr5u_def
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lr5u_def
    mov     (24, sp), a0             /* a0 = this (Art_Select_Menu_Viewer*) */
    call    ux_sb_update_row, [d2, d3, a2, a3], 52
    mov     4, d0                    /* disp_info+48 = 4 (option strip, physical slot 4) */
    mov     (16, sp), a0
    movbu   d0, (48, a0)
    jmp     E140_SB_UPD_DONE         /* 0x60d5a332 */
.Lr5u_row4:
    jmp     E140_SB_UPD_ROW4         /* 0x60d5a320 */
.Lr5u_def:
    jmp     E140_SB_UPD_DEF          /* 0x60d5a32c */

/* ux_sb_update_row(a0 = this): horizontal option strip (sliding 7-slot window above 7 values) + label of the
 * selected extra row. The row comes from the vertical model (actuator->vtable[7](0)), as in stock Update.
 * Frame: [d2, d3, a2, a3], 52 -> locals at (4..32, sp):
 *   (4,sp)  = call arg slot
 *   (8,sp)  = this
 *   (12,sp) = horiz_model
 *   (16,sp) = cur_idx
 *   (20,sp) = cur_val
 *   (24,sp) = win_end
 *   (28,sp) = disp_info (this + 1560)
 *   (32,sp) = row record
 */
ux_sb_update_row:
    mov     a0, (8, sp)
    mov     a0, a3
    add     1560, a3
    mov     a3, (28, sp)             /* a3 = disp_info */

    /* row record: vert_model->get_val(vert_model->cur_idx()) */
    mov     (1792, a0), a0           /* actuator */
    clr     d0
    mov     (a0), a1
    mov     (28, a1), a1
    calls   (a1)
    mov     a0, a2                   /* vert_model */
    mov     (a0), a1
    mov     (4, a1), a1
    calls   (a1)
    exthu   d0
    mov     a2, a0
    mov     (a0), a1
    mov     (16, a1), a1
    calls   (a1)                     /* d0 = row id */
    exthu   d0
    call    ux_sb_rec, [], 4
    cmp     0, a0
    beq     .Lsb_b_ret               /* the caller saw an extra row, so this cannot happen */
    mov     a0, (32, sp)

    /* Fetch horiz_model = actuator->vtable[7](1), cur_idx, cur_val, count */
    mov     (8, sp), a0
    mov     (1792, a0), a0           /* actuator */
    mov     1, d0
    mov     (a0), a1
    mov     (28, a1), a1
    calls   (a1)
    mov     a0, (12, sp)             /* horiz_model */
    mov     (a0), a1
    mov     (4, a1), a1
    calls   (a1)                     /* d0 = cur_idx */
    exthu   d0
    mov     d0, (16, sp)
    mov     (12, sp), a0
    mov     (a0), a1
    mov     (16, a1), a1
    calls   (a1)                     /* d0 = cur_idx -> returns cur_val */
    mov     d0, (20, sp)
    mov     (12, sp), a0
    mov     (a0), a1
    mov     (8, a1), a1
    calls   (a1)                     /* d0 = count */
    exthu   d0
    mov     d0, d3                   /* d3 = count */

    /* Set stock redraw flag 0x61fb3ad6 = 1 (matches 0x60d5cfe8) */
    mov     1, d0
    movhu   d0, (E140_SB_HORIZ_FLAG) /* 0x61fb3ad6 */

    /* Zero disp_info+12[0..8] (9 x u32) */
    mov     a3, a0
    add     12, a0
    clr     d0
    clr     d1
1:
    mov     d0, (a0)
    add     4, a0
    inc     d1
    cmp     9, d1
    blt     1b

    /* Compute sliding 7-slot window [d2 .. (24,sp)] and starting physical slot in a2 (1..4) */
    cmp     0, d3
    ble     .Lsb_b_lbl
    cmp     7, d3
    bgt     .Lsb_b_slide
    clr     d2                       /* win_start = 0 */
    mov     d3, d0
    add     -1, d0
    mov     d0, (24, sp)             /* win_end = count - 1 */
    mov     9, d0
    sub     d3, d0
    lsr     1, d0
    mov     d0, a2                   /* slot = (9 - count) >> 1 */
    bra     .Lsb_b_loop
.Lsb_b_slide:
    mov     (16, sp), d2             /* cur_idx */
    add     -3, d2                   /* cur_idx - 3 */
    cmp     0, d2
    bge     2f
    clr     d2                       /* clamp >= 0 */
2:
    mov     d3, d0
    add     -7, d0                   /* max_start = count - 7 */
    cmp     d0, d2
    ble     3f
    mov     d0, d2                   /* clamp <= count - 7 */
3:
    mov     d2, d0
    add     6, d0
    mov     d0, (24, sp)             /* win_end = win_start + 6 */
    mov     1, a2                    /* centered slots 1..7 */

.Lsb_b_loop:
    mov     (24, sp), d0
    cmp     d0, d2
    bgt     .Lsb_b_lbl
    mov     (12, sp), a0             /* horiz_model */
    mov     d2, d0
    mov     (a0), a1
    mov     (16, a1), a1
    calls   (a1)                     /* d0 = stored value */
    mov     (16, sp), d1             /* cur_idx */
    cmp     d1, d2
    bne     .Lsb_b_unsel
    /* Selected item: store disp_info+156 = slot, publish 201, choose h_sel */
    mov     a2, d1
    mov     d1, (156, a3)
    mov     a3, a0
    mov     201, d0
    mov     176, d1
    mov     1, a1
    call    E140_DISP_PUBLISH, [d2, a2], 16   /* 0x60cfa607 (saves [d2,a2] only; clobbers d3/a3!) */
    mov     (28, sp), a3             /* reload disp_info */
    mov     (20, sp), d0             /* cur_val (idx == cur_idx => val == cur_val) */
    mov     (32, sp), a0
    call    ux_sb_ico, [], 4
    movhu   (2, a0), d0              /* h_sel */
    bra     .Lsb_b_put
.Lsb_b_unsel:
    mov     (32, sp), a0
    call    ux_sb_ico, [], 4
    movhu   (4, a0), d0              /* h_unsel */
.Lsb_b_put:
    mov     a2, d1
    asl2    d1
    mov     a3, a0
    add     12, a0
    add     d1, a0
    mov     d0, (a0)                 /* disp_info+12[slot] = icon_id */
    inc     a2
    inc     d2
    bra     .Lsb_b_loop

.Lsb_b_lbl:
    mov     1, d0
    movbu   d0, (8, a3)              /* disp_info+8 = 1 (odd centered layout: 5 or 7 slots) */
    mov     a3, a2
    add     72, a2                   /* a2 = disp_info + 72 (label output struct) */
    mov     a2, (4, sp)
    mov     (32, sp), a0
    mov     (4, a0), a1              /* label table of the row */
    movhu   (2, a0), d1              /* its entry count */
    mov     (8, sp), a0              /* this */
    mov     (20, sp), d0             /* cur_val */
    call    E140_LABEL_BY_VALUE, [d2, d3, a2, a3], 24  /* 0x60deaeca */
    mov     2, d0
    movhu   d0, (6, a2)
    mov     1, d0
    movbu   d0, (2, a3)
.Lsb_b_ret:
    ret     [d2, d3, a2, a3], 52

/* Hook 6: SB_TOUCH_VROW_SITE @ 0x60d5e740 (5B) -> touched slot k -> logical row k + scroll_top (row - 4) for rows >= 5 */
ux_art_sb_touch_vrow:
    exthu   d0
    exthu   d1
    cmp     5, d0
    blt     1f
    add     d0, d1
    add     -4, d1
1:
    cmp     d1, d0
    bge     2f
    jmp     E140_SB_TOUCH_DOWN       /* 0x60d5e745 */
2:
    jmp     E140_SB_TOUCH_UP_OR_EQ   /* 0x60d5e750 */
.endif

/* ============================================================================
 * 7b. LV Super Control Panel Picture Mode tile (P/A/S/M with Control Settings = LV-SCP)
 *     The tile shows a text tag ("ART3 II", 0x0b10.., one per slot) for ART modes.
 *     For an assigned slot it shows the slot's 50x38 badge instead (drawn by
 *     osd_icon_hook: the same dark pill as Live View / Live Control).
 *
 *   a) scp_pm_tag_hook @ 0x60df955e: tail of the ART tag record builder 0x60df9494
 *      (frame [d2,d3,a2,a3],48; ART modes only). Displaced 7 B:
 *      mov (16,sp),a0; movbu d0,(a0); ret [d2,d3,a2,a3],48. (16,sp) = rec+3 of the
 *      24 B record {u16 id, u8 type, u8 style} at panel+2040 (type 1 = string id).
 *      Assigned slot -> {badge RID, type 2}. Stock builders never write type 2 here.
 *   b) scp_pm_show_hook @ 0x60da50c7: ART branch of the tile renderer, after the stock
 *      hide calls. Displaced 7 B: mov 552,a3; add d3,a3; movhu (a3),d0 -> 0x60da50ce.
 *      d3 = obj+1656, record copy at d3+432, a2 = text widget 180, (16,sp) = obj,
 *      (36,sp) = icon widget 202 (the tile's icon line). Type 2 -> hide 180, move 202
 *      onto 180's rect (stock rect saved in P+240..247, flag P+248), bind the RID,
 *      show 202 with the tile's style.
 *   c) scp_pm_rect_hook @ 0x60da4fe3: where the renderer fetches widget 202 (every
 *      render). Displaced 7 B: mov a0,(36,sp); mov (16,sp),a0; mov 200,d0 -> 0x60da4fea.
 *      Puts 202's stock rect back unless the badge is being shown, so the stock
 *      icon-line uses of 202 are untouched.
 *   Unassigned slot / no LOOKS.BIN -> the record stays type 1 -> 100% stock.
 * ============================================================================ */
    .equ P_SCP_RECT,     240         /* 202's stock rect {x0,y0,x1,y1} (8 B) */
    .equ P_SCP_MOVED,    248         /* 1 = 202 moved onto 180's rect */
    .equ P_SCP_MOVED179, 249         /* 1 = 179 moved onto Tile 18 (522,186,105,30) */
    .equ WG_X, 8                     /* widget rect: x, y, w, h (u16) */
    .equ WG_Y, 10
    .equ WG_W, 12
    .equ WG_H, 14
    .equ WG_SET_RECT, 44             /* vtable slot 11: set_rect(a0 = w, a1 = {x0,y0,x1,y1}) */

scp_pm_tag_hook:
    mov     (16, sp), a0
    movbu   d0, (a0)                 /* displaced: style byte */
    mov     d0, d2                   /* keep d0 (the call below saves/restores d2) */
    add     -3, a0                   /* a0 = record */
    call    scp_tag_to_badge, [d2, d3, a2, a3], 24
    mov     d2, d0
    ret     [d2, d3, a2, a3], 48     /* displaced: the builder's own return */

/* scp_tag_to_badge(a0 = record): rewrites {tag str, type 1} -> {badge RID, type 2} */
scp_tag_to_badge:
    mov     a0, (4, sp)              /* record ((0,sp) takes nested calls' return PC) */
    movbu   (2, a0), d0
    cmp     1, d0
    bne     .Lst_out                 /* not a string record */
    movhu   (a0), d1                 /* d1 = tag str_id */
    mov     scp_tag_ids, a0
    clr     d2
.Lst_loop:
    movhu   (a0), d0
    cmp     d1, d0
    beq     .Lst_hit
    add     2, a0
    inc     d2
    cmp     31, d2
    bne     .Lst_loop
    bra     .Lst_out
.Lst_hit:                            /* d2 = slot 0..30 (p_get preserves d2) */
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lst_out
    movbu   (P_SD_STATE, a0), d0
    cmp     1, d0
    bne     .Lst_out
    mov     (P_LOOKS_PTR, a0), a1
    cmp     0, a1
    beq     .Lst_out
    movhu   (P_LOOKS_META, a0), d0   /* n_looks */
    cmp     1, d0
    blt     .Lst_out
    cmp     32, d0
    bgt     .Lst_out
    cmp     d0, d2
    bcc     .Lst_out                 /* slot >= n_looks -> stock tag */
    mov     d2, d0
    asl     6, d0
    add     d0, a1
    movbu   (112, a1), d0            /* name[0] = looks_ptr + 112 + (slot << 6) */
    cmp     0, d0
    beq     .Lst_out                 /* empty name -> stock tag */
    mov     d2, d0
    add     d0, d0
    mov     oi_var31_ids, a1         /* first group: 31 x 50x38 badges */
    add     d0, a1
    movhu   (a1), d0                 /* 50x38 slot badge RID */
    mov     (4, sp), a0
    movhu   d0, (a0)
    mov     2, d0
    movbu   d0, (2, a0)              /* type 2 = icon */
    /* Stamp current values of Film Sim tiles 17..20 into rec+4..7 so SCP's model diff
       detects sub-dial changes on all 31 ART slots and triggers a redraw immediately. */
    mov     E140_SCP_TILE_DESC, a2
    clr     d2
.Lst_val_loop:
    movhu   (2, a2), d0              /* prop_key */
    movbu   (4, a2), d1              /* prop_idx */
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12
    mov     (4, sp), a0
    add     4, a0
    add     d2, a0
    movbu   d0, (a0)
    add     12, a2
    inc     d2
    cmp     4, d2
    blt     .Lst_val_loop
.Lst_out:
    ret     [d2, d3, a2, a3], 24

scp_pm_show_hook:
    mov     d3, a3
    add     432, a3                  /* a3 = ART tag record copy */
    movbu   (2, a3), d0
    cmp     2, d0
    bne     .Lsh_resume              /* stock text tag */
    mov     a2, a0                   /* hide text widget 180 */
    clr     d0
    call    E140_GUI_SET_VISIBLE, [d2, d3, a2], 16
    mov     (36, sp), a0             /* move 202 onto 180's rect */
    mov     a2, a1
    call    scp_badge_place, [d2, d3, a2, a3], 36
    mov     d3, a3
    add     432, a3
    movhu   (a3), d1                 /* badge RID */
    mov     (36, sp), a0
    clr     d0
    call    E140_GUI_SET_ICON, [d2, a2], 12      /* 202 image 0 = RID */
    mov     (36, sp), a0
    clr     d0
    call    E140_GUI_SEL_ICON, [d2, a2], 12      /* show image 0 */
    mov     (36, sp), a0
    mov     1, d0
    call    E140_GUI_SET_VISIBLE, [d2, d3, a2], 16
    mov     d3, a3
    add     432, a3
    movbu   (3, a3), d0              /* tile style (normal / cursor) */
    mov     (16, sp), a0
    mov     (36, sp), a1
    call    E140_SCP_ICON_STYLE, [d2, a2, a3], 16
    /* Render Film Sim tiles 17..20 (Glow, Border|HaloColor, Grain, Halation) in full-tile text */
    mov     sp, a0                   /* caller_sp of scp_pm_cluster_render */
    mov     (16, sp), a1             /* view */
    mov     d3, d0                   /* d3_base = view + 1656 (stock tile records) */
    call    scp_draw_art_tiles, [d2, d3, a2, a3], 44
    jmp     E140_SCP_RENDER_RET      /* 0x60da5918: ret [d2,d3,a2,a3],140 */
.Lsh_resume:
    mov     552, a3                  /* displaced */
    add     d3, a3
    movhu   (a3), d0
    jmp     E140_SCP_SHOW_RESUME

scp_pm_rect_hook:
    mov     a0, (36, sp)             /* displaced: a0 = widget 202 */
    mov     (20, sp), d0             /* widget 179 (already fetched at 0x60da4f64) */
    mov     (16, sp), a1             /* obj */
    call    scp_badge_restore, [d2, d3, a2, a3], 36
    mov     (16, sp), a0             /* displaced */
    mov     200, d0                  /* displaced */
    jmp     E140_SCP_RECT_RESUME

/* scp_badge_place(a0 = widget 202, a1 = widget 180) */
scp_badge_place:
    mov     a0, (4, sp)
    mov     a1, (16, sp)
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lbp_out
    mov     a0, a2                   /* P */
    mov     (4, sp), a1              /* 202 */
    mov     (16, sp), a3             /* 180 */
    movhu   (WG_X, a1), d0
    movhu   (WG_X, a3), d1
    cmp     d0, d1
    bne     .Lbp_save
    movhu   (WG_Y, a1), d0
    movhu   (WG_Y, a3), d1
    cmp     d0, d1
    beq     .Lbp_move                /* already on 180's rect */
.Lbp_save:
    movhu   (WG_X, a1), d0
    movhu   d0, (P_SCP_RECT, a2)
    movhu   (WG_Y, a1), d1
    movhu   d1, (P_SCP_RECT + 2, a2)
    movhu   (WG_W, a1), d2
    add     d2, d0
    add     -1, d0
    movhu   d0, (P_SCP_RECT + 4, a2)
    movhu   (WG_H, a1), d2
    add     d2, d1
    add     -1, d1
    movhu   d1, (P_SCP_RECT + 6, a2)
    mov     1, d0
    movbu   d0, (P_SCP_MOVED, a2)
.Lbp_move:
    movhu   (WG_X, a3), d0
    movhu   d0, (8, sp)
    movhu   (WG_Y, a3), d1
    movhu   d1, (10, sp)
    movhu   (WG_W, a3), d2
    add     d2, d0
    add     -1, d0
    movhu   d0, (12, sp)
    movhu   (WG_H, a3), d2
    add     d2, d1
    add     -1, d1
    movhu   d1, (14, sp)
    mov     (4, sp), a0
    mov     sp, a1
    add     8, a1
    mov     (a0), a2
    mov     (WG_SET_RECT, a2), a2
    calls   (a2)
.Lbp_out:
    ret     [d2, d3, a2, a3], 36

/* scp_badge_restore(a0 = widget 202, d0 = widget 179, a1 = renderer obj): stock rects back
   unless the ART tag record copy (obj+2088) is a badge (type 2). Frame [d2,d3,a2,a3],36. */
scp_badge_restore:
    mov     a0, (4, sp)
    mov     d0, d3                   /* preserve widget 179 across calls */
    mov     a1, a3
    add     2088, a3
    movbu   (2, a3), d0
    cmp     2, d0
    beq     .Lbr_out
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lbr_out
    mov     a0, a3                   /* a3 = P */
    movbu   (P_SCP_MOVED, a3), d0
    cmp     0, d0
    beq     .Lbr_chk179
    clr     d0
    movbu   d0, (P_SCP_MOVED, a3)
    mov     (P_SCP_RECT, a3), d0
    mov     d0, (8, sp)
    mov     (P_SCP_RECT + 4, a3), d0
    mov     d0, (12, sp)
    mov     (4, sp), a0
    mov     sp, a1
    add     8, a1
    mov     (a0), a2
    mov     (WG_SET_RECT, a2), a2
    calls   (a2)
.Lbr_chk179:
    movbu   (P_SCP_MOVED179, a3), d0
    cmp     0, d0
    beq     .Lbr_out
    clr     d0
    movbu   d0, (P_SCP_MOVED179, a3)
    mov     0x006001ae, d0           /* wid 179 stock screen rect {x0=430, y0=96} */
    mov     d0, (8, sp)
    mov     0x008702a1, d0           /* {x1=673, y1=135} (w=244, h=40) */
    mov     d0, (12, sp)
    mov     d3, a0                   /* wid 179 */
    mov     sp, a1
    add     8, a1
    mov     (a0), a2
    mov     (WG_SET_RECT, a2), a2
    calls   (a2)
.Lbr_out:
    ret     [d2, d3, a2, a3], 36

/* scp_draw_art_tiles(a0 = caller_sp, a1 = view, d0 = d3_base). Frame [d2,d3,a2,a3],44. */
scp_draw_art_tiles:
    mov     a0, a2                   /* caller_sp */
    mov     a0, (4, sp)
    mov     a1, (16, sp)             /* view */
    mov     d0, (20, sp)             /* d3_base = view + 1656 */
    /* 1. Hide all 7 stock Tile 17..20 widgets: 147, 178, 173, 145, 187, 146, 176 */
    clr     d2
.Lshd_loop:
    mov     scp_hide_offs, a0
    add     d2, a0
    movbu   (a0), d0
    cmp     0, d0
    beq     .Lshd_done
    inc     d2
    mov     a2, a0
    add     d0, a0
    mov     (a0), a0
    clr     d0
    call    E140_GUI_SET_VISIBLE, [d2, d3, a2], 16
    bra     .Lshd_loop
.Lshd_done:
    /* 2. Borrow wid 179 -> Tile 18 screen rect (562, 186, 105, 30) = {562, 186, 666, 215} */
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lm179_done
    mov     1, d0
    movbu   d0, (P_SCP_MOVED179, a0)
    mov     (4, sp), a0
    mov     (20, a0), a0             /* wid 179 */
    mov     0x00ba0232, d0           /* x0=562, y0=186 */
    mov     d0, (8, sp)
    mov     0x00d7029a, d0           /* x1=666, y1=215 */
    mov     d0, (12, sp)
    mov     sp, a1
    add     8, a1
    mov     (a0), a3
    mov     (WG_SET_RECT, a3), a3
    calls   (a3)
.Lm179_done:
    /* 3. Render the 4 tiles from E140_SCP_TILE_DESC (4 x 12 B in UX_MENU_DATA_AT) */
    mov     E140_SCP_TILE_DESC, a3
    clr     d2                       /* i = 0..3 (saved across all 3 calls below) */
.Ltl_loop:
    mov     a3, (8, sp)
    movhu   (2, a3), d0              /* prop_key */
    movbu   (4, a3), d1              /* prop_idx */
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12
    mov     (8, sp), a3
    movbu   (5, a3), d1              /* max_val */
    cmp     d1, d0
    bls     1f
    clr     d0
1:
    asl2    d0
    mov     (8, a3), a1              /* str_ptr_tbl */
    add     d0, a1
    mov     (a1), a1                 /* UTF-16LE string ptr */
    movbu   (0, a3), d0              /* sp_off */
    mov     (4, sp), a0              /* caller_sp */
    add     d0, a0
    mov     (a0), a0                 /* widget ptr */
    mov     a0, (24, sp)
    call    E140_FW_TEXT_SETTER, [d2, d3, a2, a3], 24
    mov     (8, sp), a3
    movhu   (6, a3), d0              /* style_off into d3_base (555/603/675/699) */
    mov     (20, sp), a0             /* d3_base */
    add     d0, a0
    movbu   (a0), d0                 /* exact stock tile style (2 = focused black-on-yellow, 1 = white) */
    cmp     2, d0
    beq     2f
    mov     1, d0
2:
    mov     (16, sp), a0             /* view */
    mov     (24, sp), a1             /* widget */
    call    E140_GUI_SET_TEXT_STYLE, [d2, a2, a3], 16
    mov     (8, sp), a3
    add     12, a3
    inc     d2
    cmp     4, d2
    blt     .Ltl_loop
    ret     [d2, d3, a2, a3], 44

/* ux_art_slot_active() -> d0 = 1 if current PM is an assigned Film Sim ART slot, else 0. */
ux_art_slot_active:
    call    E140_P_GET, [d2], 8
    cmp     0, a0
    beq     .Lasa_no
    movbu   (P_SD_STATE, a0), d0
    cmp     1, d0
    bne     .Lasa_no
    mov     (P_LOOKS_PTR, a0), a3
    cmp     0, a3
    beq     .Lasa_no
    movhu   (P_LOOKS_META, a0), d3   /* d3 = n_looks */
    cmp     1, d3
    blt     .Lasa_no
    cmp     32, d3
    bgt     .Lasa_no
    PROP_GET  E140_PROP_PICMODE_KEY, 0
    cmp     100, d0
    blt     .Lasa_no
    cmp     109, d0
    bgt     1f
    add     -100, d0
    bra     2f
1:
    cmp     119, d0
    blt     .Lasa_no
    cmp     124, d0
    bgt     .Lasa_no
    add     -109, d0
2:
    mov     d0, d1
    add     d0, d0
    add     d1, d0                   /* d0 = art_idx * 3 */
    mov     art_slot_tbl, a0
    add     d0, a0
    movbu   (0, a0), d2              /* base_slot */
    movbu   (1, a0), d0              /* max_var */
    mov     d0, a2
    movbu   (2, a0), d1              /* prop_idx */
    cmp     0, d1
    beq     3f
    mov     E140_PROP_ART_VAR_KEY, d0
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12
    cmp     1, d0
    blt     3f
    mov     a2, d1
    cmp     d1, d0
    bgt     3f
    add     -1, d0
    add     d0, d2                   /* slot = base_slot + var - 1 */
3:
    cmp     d3, d2                   /* unsigned: slot < n_looks? */
    bcc     .Lasa_no
    asl     6, d2
    add     d2, a3
    movbu   (112, a3), d0            /* name[0] != 0? */
    cmp     0, d0
    beq     .Lasa_no
    mov     1, d0
    ret     [d2, d3, a2, a3], 24
.Lasa_no:
    clr     d0
    ret     [d2, d3, a2, a3], 24

/* scp_sids_hook @ 0x60dea24f (7 B): populate obj+92[17..20] with Film Sim SIDs when assigned. */
scp_sids_hook:
    call    ux_art_slot_active, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     (8, sp), a0
    mov     890, d0                  /* Cursor 17 = Glow */
    movhu   d0, (34, a0)
.if ENABLE_BORDER
    mov     878, d0                  /* Cursor 18 = Border */
.else
    mov     889, d0                  /* Cursor 18 = Halo Color */
.endif
    movhu   d0, (36, a0)
    mov     461, d0                  /* Cursor 19 = Grain */
    movhu   d0, (38, a0)
    mov     463, d0                  /* Cursor 20 = Halation */
    movhu   d0, (40, a0)
1:
    call    E140_SETTINGS_MGR, [], 4 /* displaced 7 B */
    jmp     E140_SCP_SIDS_RESUME     /* 0x60dea256 */

/* scp_hdr_hook @ 0x60df896e (7 B): set top-banner string ID for Film Sim cursors 17..20. */
scp_hdr_hook:
    mov     (24, sp), a0
    add     1584, a0
    movhu   (a0), d0
    add     -17, d0
    cmp     4, d0
    bcc     1f                       /* cursor not in 17..20 -> stock */
    call    ux_art_slot_active, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     1f
    mov     (24, sp), a0
    add     1584, a0
    movhu   (a0), d0
    add     -17, d0
    add     d0, d0
    mov     scp_hdr_ids, a0
    add     d0, a0
    movhu   (a0), d0
    mov     (28, sp), a0
    movhu   d0, (a0)
1:
    mov     (28, sp), a3             /* displaced 7 B */
    clr     d0
    add     3, a3
    movbu   d0, (a3)
    jmp     E140_SCP_HDR_RESUME      /* 0x60df8975 */

/* scp_picker_hook @ 0x60e4d303 (7 B): open viewer=0x19 popup for Film Sim tiles 17..20. */
scp_picker_hook:
    call    scp_picker_open, [d2, d3, a2, a3], 52
    jmp     E140_SCP_PICKER_RESUME   /* 0x60e4d30a */

scp_picker_open:
    mov     d1, d2
    exthu   d2
    cmp     890, d2
    beq     .Lpk_glow
.if ENABLE_BORDER
    cmp     878, d2
    beq     .Lpk_bdr
.else
    cmp     889, d2
    beq     .Lpk_hcol
.endif
    cmp     461, d2
    beq     .Lpk_grn
    cmp     463, d2
    beq     .Lpk_hal
    bra     .Lpk_stock
.Lpk_glow:
    mov     0x70, d3
    bra     .Lpk_chk
.if ENABLE_BORDER
.Lpk_bdr:
    mov     0x77, d3
    bra     .Lpk_chk
.else
.Lpk_hcol:
    mov     0x6e, d3
    bra     .Lpk_chk
.endif
.Lpk_grn:
    mov     0x69, d3
    bra     .Lpk_chk
.Lpk_hal:
    mov     0x6d, d3
.Lpk_chk:
    call    ux_art_slot_active, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lpk_stock
    mov     d2, (28, sp)             /* preserve sid & label across UI_MALLOC */
    mov     d3, (32, sp)
    mov     228, d0
    call    E140_UI_MALLOC, [], 4
    cmp     0, a0
    beq     .Lpk_ret
    mov     (28, sp), d2
    mov     (32, sp), d3
    mov     d2, (4, sp)              /* {sid, 0x05, sid, 0x19, label, 0} (type 5 = vertical list: up/down + main_dial) */
    mov     0x05, d0
    mov     d0, (8, sp)
    mov     d2, (12, sp)
    mov     0x19, d0
    mov     d0, (16, sp)
    mov     d3, (20, sp)
    clr     d0
    mov     d0, (24, sp)
    mov     d2, d0                   /* d0 = state (= sid), a0 = 228 B obj */
    call    E140_SCREEN_BUILD, [d3, a2, a3], 52
    ret     [d2, d3, a2, a3], 52
.Lpk_stock:
    mov     18, d0
    mov     d2, d1
    call    E140_GROUP_STATE_LOOKUP, [d2, d3, a2, a3], 52
.Lpk_ret:
    ret     [d2, d3, a2, a3], 52

/* ============================================================================
 * 8. Global OSD Icon Draw Hook (0x60d05896 -> osd_icon_hook)
 *    Replaces ART icons across LV bottom-left (54x54 white badge),
 *    Quick Menu / Live Control / SCP (44x32, 50x38, 64x48 dark pills), and
 *    resolves 1.1/1.2/1.3 active variations on base ART RIDs via prop 0x44c1.
 *    100% stock fallback when LOOKS.BIN is missing or slot >= n_looks.
 * ============================================================================ */
    .equ OI_PR_CANVAS, 0
    .equ OI_PR_X,      4
    .equ OI_PR_Y,      8
    .equ OI_PR_CW,     12
    .equ OI_PR_CH,     16
    .equ OI_PR_W,      20
    .equ OI_PR_H,      22
    .equ OI_PR_SLOT,   24
    .equ OI_PR_STYLE,  25
    .equ OI_PR_INI0,   26
    .equ OI_PR_INI1,   27

    .equ OI_HDR_OFF,   20            /* 24 B fmt=10 osd_icon header at (20, sp) */
    .equ OI_LOC_OFF,   44            /* 20 B layout & glyph scratch at (44..63, sp) */
    .equ OI_ROW_OFF,   64            /* 64 B uncompressed row_buf at (64..127, sp) */
    .equ OI_ROW_REL,   20            /* OI_ROW_OFF - OI_LOC_OFF */
    .equ OI_RLE_OFF,   128           /* 928 B PackBits RLE buffer at (128..1055, sp) */
    .equ OI_RLE_CAP,   928

osd_icon_hook:
    mov     a0, a3                   /* displaced: canvas */
    mov     d1, d2                   /* displaced: y */
    mov     d0, d3                   /* displaced: x */
    cmp     0, a1
    bne     1f
    ret     [d2, d3, a2, a3], 40
1:
    mov     (E140_ICON_TBL_PTR), a0
    cmp     0, a0
    beq     .Loi_stock
    cmp     a0, a1
    bcs     .Loi_stock               /* a1 < iconTblPtr */
    mov     a1, d0
    sub     a0, d0                   /* byte offset */
    mov     d0, d1
    and     3, d1
    cmp     0, d1
    bne     .Loi_stock               /* not 4-byte aligned */
    lsr     2, d0                    /* d0 = rid */
    cmp     0x1e00, d0
    bcc     .Loi_stock               /* rid >= 0x1e00 */

    mov     (a1), a0                 /* a0 = icon_entry_ptr */
    cmp     0, a0
    bne     2f
    ret     [d2, d3, a2, a3], 40
2:
    mov     a1, a2                   /* preserve icon_entry_ptr_ptr */
    movhu   (44, sp), d1
    mov     d1, (8, sp)              /* clip_w */
    movhu   (48, sp), d1
    mov     d1, (12, sp)             /* clip_h */
    mov     d2, (4, sp)              /* y */
    mov     d3, d1                   /* x */
    mov     a3, a1                   /* canvas */
    call    osd_icon_try_draw, [d2, d3, a2, a3], 52
    cmp     0, d0
    beq     .Loi_restore_stock
    ret     [d2, d3, a2, a3], 40

.Loi_restore_stock:
    mov     a2, a1
.Loi_stock:
    jmp     E140_OSD_ICON_RESUME

/* osd_icon_try_draw(d0=rid, a0=icon_entry, a1=canvas, d1=x; caller y/cw/ch at +56/+60/+64) */
osd_icon_try_draw:
    mov     a0, (4, sp)              /* icon_entry */
    mov     a1, (8, sp)              /* canvas */
    mov     d1, (12, sp)             /* x */
    mov     d0, d2                   /* d2 = rid */

    /* 1. Check 4 x 31-slot variation RID tables (style = 0 dark pill) */
    mov     oi_var31_ids, a0
    mov     oi_var31_end, a1
.Loi_v31_loop:
    movhu   (a0), d0
    cmp     d2, d0
    beq     .Loi_v31_hit
    add     2, a0
    cmp     a1, a0
    bne     .Loi_v31_loop

    /* 2. Check 4 x 16-slot base ART RID tables (first 16 = lv54 style 1, rest = dark pill) */
    mov     oi_base16_ids, a0
    mov     oi_base16_end, a1
.Loi_b16_loop:
    movhu   (a0), d0
    cmp     d2, d0
    beq     .Loi_b16_hit
    add     2, a0
    cmp     a1, a0
    bne     .Loi_b16_loop
    bra     .Loi_fail

.Loi_v31_hit:
    mov     a0, d1
    mov     oi_var31_ids, d0
    sub     d0, d1
    lsr     1, d1                    /* 0..123 */
.Loi_mod31:
    cmp     31, d1
    blt     1f
    add     -31, d1
    bra     .Loi_mod31
1:
    mov     d1, d2                   /* d2 = slot 0..30 */
    clr     d3                       /* style = 0 */
    bra     .Loi_chk_looks

.Loi_b16_hit:
    mov     a0, d1
    mov     oi_base16_ids, d0
    sub     d0, d1
    lsr     1, d1                    /* 0..63 */
    clr     d3                       /* style = 0 */
    cmp     16, d1
    bge     1f
    mov     1, d3                    /* lv54 -> style = 1 (white LV badge) */
1:
    and     15, d1                   /* base_idx 0..15 */
    mov     d1, d0
    add     d0, d0
    add     d1, d0                   /* d0 = base_idx * 3 */
    mov     art_slot_tbl, a0
    add     d0, a0
    movbu   (0, a0), d2              /* base_slot */
    movbu   (1, a0), d0              /* max_var */
    movbu   (2, a0), d1              /* prop_idx */
    mov     d0, (16, sp)             /* save max_var across prop_getter */
    cmp     0, d1
    beq     .Loi_chk_looks
    mov     E140_PROP_ART_VAR_KEY, d0
    mov     0, a0
    call    E140_PROP_GETTER, [d2, d3], 12
    mov     (16, sp), d1             /* d1 = max_var (prop_idx not needed after this call) */
    cmp     1, d0
    blt     .Loi_chk_looks
    cmp     d1, d0
    bgt     .Loi_chk_looks
    add     -1, d0
    add     d0, d2                   /* slot = base_slot + var - 1 */

.Loi_chk_looks:
    /* Validate w, h from icon_entry before heap lookup */
    mov     (4, sp), a0
    movhu   (2, a0), d0              /* w */
    movhu   (4, a0), d1              /* h */
    cmp     32, d0
    blt     .Loi_fail
    cmp     64, d0
    bgt     .Loi_fail
    cmp     28, d1
    blt     .Loi_fail
    cmp     60, d1
    bgt     .Loi_fail

    mov     d3, (16, sp)             /* save style across p_get([d2],8) */
    call    E140_P_GET, [d2], 8
    mov     (16, sp), d3
    cmp     0, a0
    beq     .Loi_fail
    movbu   (P_SD_STATE, a0), d0
    cmp     1, d0
    bne     .Loi_fail
    mov     (P_LOOKS_PTR, a0), a3
    cmp     0, a3
    beq     .Loi_fail
    movhu   (P_LOOKS_META, a0), d0
    cmp     1, d0
    blt     .Loi_fail
    cmp     32, d0
    bgt     .Loi_fail
    cmp     d0, d2
    bcc     .Loi_fail                /* slot >= n_looks -> stock */

    /* ascii name = looks_ptr + 112 + (slot << 6) */
    mov     d2, d0
    asl     6, d0
    mov     a3, a2
    add     d0, a2
    add     112, a2
    movbu   (a2), d0
    cmp     0, d0
    beq     .Loi_fail

    /* Pack params struct at (4..31, sp): copy (4,8,12,sp) strictly before overwriting! */
    mov     (4, sp), a0              /* icon_entry */
    movhu   (2, a0), d0              /* w */
    movhu   (4, a0), d1              /* h */
    mov     sp, a3
    add     4, a3                    /* a3 = params */
    movhu   d0, (OI_PR_W, a3)
    movhu   d1, (OI_PR_H, a3)
    movbu   d2, (OI_PR_SLOT, a3)
    movbu   d3, (OI_PR_STYLE, a3)
    mov     (8, sp), d0              /* canvas (saved before PR_CANVAS=(4,sp) and PR_X=(8,sp)) */
    mov     d0, (OI_PR_CANVAS, a3)
    mov     (12, sp), d0             /* x */
    exth    d0
    mov     d0, (OI_PR_X, a3)
    mov     (56, sp), d0             /* caller y */
    exth    d0
    mov     d0, (OI_PR_Y, a3)
    mov     (60, sp), d0             /* caller clip_w */
    exth    d0
    mov     d0, (OI_PR_CW, a3)
    mov     (64, sp), d0             /* caller clip_h */
    exth    d0
    mov     d0, (OI_PR_CH, a3)

    /* Extract 1..2 uppercase/digit glyph indices from ASCII name @(a2) */
    movbu   (a2), d0
    call    oi_ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Loi_fail
    movbu   d0, (OI_PR_INI0, a3)
    mov     255, d0
    movbu   d0, (OI_PR_INI1, a3)

    inc     a2
    movbu   (a2), d0
    cmp     0, d0
    beq     .Loi_ini_done
    cmp     32, d0
    beq     .Loi_ini_scan
    call    oi_ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Loi_ini_scan
    movbu   d0, (OI_PR_INI1, a3)     /* tentative 2nd char */

.Loi_ini_scan:
    mov     14, d2
.Loi_is_lp:
    movbu   (a2), d0
    cmp     0, d0
    beq     .Loi_ini_done
    cmp     32, d0
    bne     .Loi_is_adv
.Loi_is_sk:
    inc     a2
    add     -1, d2
    beq     .Loi_ini_done
    movbu   (a2), d0
    cmp     0, d0
    beq     .Loi_ini_done
    cmp     32, d0
    beq     .Loi_is_sk
    call    oi_ascii_to_glyph, [], 4
    cmp     0, d0
    blt     .Loi_ini_done
    movbu   d0, (OI_PR_INI1, a3)
    bra     .Loi_ini_done
.Loi_is_adv:
    inc     a2
    add     -1, d2
    bne     .Loi_is_lp

.Loi_ini_done:
    mov     a3, a0
    call    osd_icon_render_blit, [d2, d3, a2, a3], 24
    ret     [d2, d3, a2, a3], 52

.Loi_fail:
    clr     d0
    ret     [d2, d3, a2, a3], 52

/* Leaf helper: d0 = ASCII -> d0 = oi_font5x7 glyph index (0..36) or -1 */
oi_ascii_to_glyph:
    cmp     48, d0
    blt     1f
    cmp     57, d0
    bgt     1f
    add     -48, d0
    ret     [], 4
1:
    cmp     97, d0
    blt     2f
    cmp     122, d0
    bgt     .Loi_bad_ch
    add     -32, d0
2:
    cmp     65, d0
    blt     .Loi_bad_ch
    cmp     90, d0
    bgt     .Loi_bad_ch
    add     -54, d0
    ret     [], 4
.Loi_bad_ch:
    mov     -1, d0
    ret     [], 4

/* ============================================================================
 * osd_icon_render_blit(a0 = params*) -> d0 = 1 if blitted, 0 on bail
 * Uses 1056 B stack buffer (128 B locals + 928 B PackBits RLE icon data).
 * ============================================================================ */
osd_icon_render_blit:
    add     -1056, sp
    mov     a0, (16, sp)             /* params* */
    mov     a0, a2                   /* a2 = params* */

    movbu   (OI_PR_STYLE, a2), d0
    cmp     0, d0
    bne     .Lorb_white
    mov     0x10, d0                 /* bg = black */
    mov     0x05, d1                 /* bdr = light gray */
    mov     0x04, d2                 /* ini_col = white */
    bra     .Lorb_setcol
.Lorb_white:
    mov     0x04, d0                 /* bg = white */
    mov     0x10, d1                 /* bdr = black */
    mov     0x10, d2                 /* ini_col = black */
.Lorb_setcol:
    mov     sp, a3
    add     OI_LOC_OFF, a3           /* a3 = loc_base */
    movbu   d0, (0, a3)              /* bg */
    movbu   d1, (1, a3)              /* bdr */
    mov     0x0d, d0
    movbu   d0, (2, a3)              /* tag_col = Olympus orange */
    movbu   d2, (3, a3)              /* ini_col */

    movhu   (OI_PR_W, a2), d0
    movbu   d0, (16, a3)             /* cached u8 w */
    movhu   (OI_PR_H, a2), d0        /* h */
    mov     2, d1
    cmp     34, d0
    bgt     1f
    mov     1, d1                    /* margin = 1 for 44x32 */
1:
    movbu   d1, (4, a3)              /* margin */
    mov     2, d1
    cmp     46, d0
    blt     2f
    mov     3, d1                    /* ini_scale = 3 for 64x48 & 54x54 */
2:
    movbu   d1, (5, a3)

    mov     4, d1
    mov     13, d2
    cmp     34, d0
    ble     3f
    mov     6, d1
    mov     17, d2
    cmp     40, d0
    ble     3f
    mov     7, d1
    mov     19, d2
    cmp     50, d0
    ble     3f
    mov     8, d1
    mov     21, d2
3:
    movbu   d1, (6, a3)              /* tag_y */
    movbu   d2, (7, a3)              /* ini_y */

    /* Decode slot -> tag_glyphs[0..3] & tag_n */
    movbu   (OI_PR_SLOT, a2), d0
    mov     oi_slot_labels, a0
    movbu   (d0, a0), d2
    mov     d2, d3
    lsr     4, d3
    and     15, d2
    inc     d3                       /* major 1..16 */
    mov     a3, a1
    add     10, a1                   /* a1 = tag_glyphs[0..3] */
    clr     d1
    cmp     10, d3
    blt     4f
    mov     1, d0
    movbu   d0, (a1)
    inc     a1
    add     -10, d3
    movbu   d3, (a1)
    inc     a1
    mov     2, d1
    bra     5f
4:
    movbu   d3, (a1)
    inc     a1
    mov     1, d1
5:
    cmp     0, d2
    beq     6f
    mov     10, d0                   /* '.' */
    movbu   d0, (a1)
    inc     a1
    movbu   d2, (a1)
    add     2, d1
6:
    movbu   d1, (8, a3)              /* tag_n */

    /* Store ini_glyphs[0..1] & ini_n */
    movbu   (OI_PR_INI0, a2), d0
    movbu   d0, (14, a3)
    mov     1, d1
    movbu   (OI_PR_INI1, a2), d0
    cmp     255, d0
    beq     7f
    movbu   d0, (15, a3)
    mov     2, d1
7:
    movbu   d1, (9, a3)              /* ini_n */

    /* Initialize RLE cursor: a2 = rle_base (u16 row_offs[h]), d3 = write_off = h*2 */
    movhu   (OI_PR_H, a2), d0
    mov     d0, d3
    add     d3, d3
    mov     sp, a2
    add     OI_RLE_OFF, a2           /* a2 = rle_base */

    /* Structural 0: off_empty */
    movbu   (16, a3), d0             /* w */
    mov     0, d1
    call    oi_fill_row, [d2, d3, a2], 16
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    mov     d3, d2                   /* d2 = off_empty */
    add     d0, d3

    /* Pre-fill ALL row_offs[0..h-1] with off_empty */
    mov     (16, sp), a0
    movhu   (OI_PR_H, a0), d1        /* h */
    clr     d0
.Lorb_init_off:
    mov     d0, a1
    add     a1, a1
    add     a2, a1
    movhu   d2, (a1)
    inc     d0
    cmp     d1, d0
    blt     .Lorb_init_off

    /* Structural 1: off_cap */
    movbu   (16, a3), d0
    mov     1, d1
    call    oi_fill_row, [d2, d3, a2], 16
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    movbu   (4, a3), d1              /* margin */
    mov     d1, a0
    add     a0, a0
    add     a2, a0
    movhu   d3, (a0)
    mov     (16, sp), a1
    movhu   (OI_PR_H, a1), d2
    add     -1, d2
    sub     d1, d2
    add     d2, d2
    mov     a2, a0
    add     d2, a0
    movhu   d3, (a0)
    add     d0, d3

    /* Structural 2: off_corner */
    movbu   (16, a3), d0
    mov     2, d1
    call    oi_fill_row, [d2, d3, a2], 16
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    movbu   (4, a3), d1
    inc     d1
    mov     d1, a0
    add     a0, a0
    add     a2, a0
    movhu   d3, (a0)
    mov     (16, sp), a1
    movhu   (OI_PR_H, a1), d2
    add     -1, d2
    sub     d1, d2
    add     d2, d2
    mov     a2, a0
    add     d2, a0
    movhu   d3, (a0)
    add     d0, d3

    /* Structural 3: off_plain */
    movbu   (16, a3), d0
    mov     3, d1
    call    oi_fill_row, [d2, d3, a2], 16
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    movbu   (4, a3), d1
    add     2, d1                    /* y_start = margin + 2 */
    mov     (16, sp), a1
    movhu   (OI_PR_H, a1), d2
    sub     d1, d2                   /* y_end = h - (margin + 2) */
.Lorb_fill_plain:
    cmp     d2, d1
    bge     .Lorb_plain_done
    mov     d1, a0
    add     a0, a0
    add     a2, a0
    movhu   d3, (a0)
    inc     d1
    bra     .Lorb_fill_plain
.Lorb_plain_done:
    add     d0, d3

    /* Render 7 rows for TAG at scale=1 */
    clr     d2                       /* gy = 0..6 */
.Lorb_tag_y:
    movbu   (16, a3), d0
    mov     3, d1
    call    oi_fill_row, [d2, d3, a2], 16
    mov     d2, d0                   /* gy */
    clr     d1                       /* is_ini = 0 */
    call    oi_draw_text_row, [d2, d3, a2, a3], 36
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    movbu   (6, a3), d1
    add     d2, d1
    add     d1, d1
    mov     a2, a0
    add     d1, a0
    movhu   d3, (a0)
    add     d0, d3
    inc     d2
    cmp     7, d2
    blt     .Lorb_tag_y

    /* Render 7 unique rows for INITIALS at ini_scale (duplicate u16 offset per scale row!) */
    clr     d2                       /* gy = 0..6 */
.Lorb_ini_y:
    movbu   (16, a3), d0
    mov     3, d1
    call    oi_fill_row, [d2, d3, a2], 16
    mov     d2, d0                   /* gy */
    mov     1, d1                    /* is_ini = 1 */
    call    oi_draw_text_row, [d2, d3, a2, a3], 36
    movbu   (16, a3), d0
    mov     sp, a0
    add     OI_ROW_OFF, a0
    mov     a2, a1
    add     d3, a1
    mov     OI_RLE_CAP, d1
    sub     d3, d1
    call    oi_rle_encode_row, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lorb_bail
    mov     d3, (4, sp)              /* row_off for this ini row */
    add     d0, d3                   /* advance write_off immediately */
    movbu   (5, a3), d0              /* scale (2 or 3) */
    mov     d0, a1                   /* rem = scale */
    mov     d2, a0
    add     a0, a0                   /* gy*2 */
    cmp     2, d0
    beq     8f
    add     d2, a0                   /* gy*3 */
8:
    movbu   (7, a3), d1
    add     a0, d1                   /* y0 = ini_y + gy*scale */
    mov     (4, sp), d0              /* d0 = row_off */
.Lorb_dup_s:
    mov     d1, a0
    add     a0, a0
    add     a2, a0
    movhu   d0, (a0)
    inc     d1
    add     -1, a1
    cmp     0, a1
    bne     .Lorb_dup_s
    inc     d2
    cmp     7, d2
    blt     .Lorb_ini_y

    /* Populate 24 B osd_icon header at (OI_HDR_OFF, sp) */
    mov     sp, a1
    add     OI_HDR_OFF, a1
    mov     10, d0                   /* fmt = 10 */
    movhu   d0, (0, a1)
    mov     (16, sp), a0             /* params* */
    movhu   (OI_PR_W, a0), d0
    movhu   d0, (2, a1)
    movhu   (OI_PR_H, a0), d0
    movhu   d0, (4, a1)
    mov     8, d0
    movhu   d0, (6, a1)              /* bpp = 8 */
    mov     1, d0
    movhu   d0, (8, a1)              /* flags = 1 (16-bit row offsets) */
    clr     d0
    movhu   d0, (10, a1)
    mov     d3, (12, a1)             /* data_size */
    mov     a2, (16, a1)             /* data_ptr = rle_base */
    mov     d0, (20, a1)             /* tr = 0 */

    /* Call E140_OSD_ICON_BLIT_INNER(a0=canvas, a1=&custom_hdr, d0=x, d1=y; (4)=data_ptr, (8)=cw, (12)=ch) */
    mov     a2, (4, sp)
    mov     (OI_PR_CW, a0), d0
    mov     d0, (8, sp)
    mov     (OI_PR_CH, a0), d0
    mov     d0, (12, sp)
    mov     (OI_PR_X, a0), d0
    mov     (OI_PR_Y, a0), d1
    mov     (OI_PR_CANVAS, a0), a0
    call    E140_OSD_ICON_BLIT_INNER, [d2, d3, a2, a3], 92

    mov     1, d0
    add     1056, sp
    ret     [d2, d3, a2, a3], 24

.Lorb_bail:
    clr     d0
    add     1056, sp
    ret     [d2, d3, a2, a3], 24

/* Leaf helper: oi_fill_row(d0 = w, d1 = mode 0..3), a3 = loc_base */
oi_fill_row:
    mov     a3, a0
    add     OI_ROW_REL, a0  /* a0 = row_buf */
    mov     d0, d3                   /* d3 = w */
    mov     d1, a2                   /* a2 = mode */
    clr     d1
    clr     d2
1:
    movbu   d2, (d1, a0)
    inc     d1
    cmp     d3, d1
    blt     1b

    cmp     0, a2
    beq     .Lofr_done
    movbu   (4, a3), d2              /* margin */
    cmp     1, a2
    bne     .Lofr_box

    /* mode == 1: top/bottom cap */
    inc     d2                       /* x0 = margin + 1 */
    mov     d3, d1
    sub     d2, d1                   /* x1 = w - (margin + 1) */
    movbu   (1, a3), d0              /* bdr */
2:
    cmp     d1, d2
    bge     .Lofr_done
    movbu   d0, (d2, a0)
    inc     d2
    bra     2b

.Lofr_box:
    /* mode == 2 (corner) or 3 (plain): fill [margin .. w-margin-1] with bg */
    mov     d3, a1
    sub     d2, a1                   /* x1 = w - margin */
    movbu   (0, a3), d0              /* bg */
    mov     d2, d1
3:
    cmp     a1, d1
    bge     4f
    movbu   d0, (d1, a0)
    inc     d1
    bra     3b
4:
    /* Borders at margin and w-margin-1 (plus margin+1 and w-margin-2 if corner) */
    movbu   (1, a3), d0              /* bdr */
    movbu   d0, (d2, a0)
    mov     a1, d1
    add     -1, d1
    movbu   d0, (d1, a0)
    cmp     2, a2
    bne     .Lofr_done
    inc     d2
    movbu   d0, (d2, a0)
    add     -1, d1
    movbu   d0, (d1, a0)
.Lofr_done:
    ret     [d2, d3, a2], 16

/* oi_draw_text_row(d0 = gy, d1 = is_ini), a3 = loc_base */
oi_draw_text_row:
    mov     d0, (4, sp)              /* gy */
    cmp     0, d1
    bne     1f
    mov     1, d0
    mov     d0, (8, sp)              /* scale = 1 */
    movbu   (2, a3), d0
    mov     d0, (12, sp)             /* fgcol = tag_col */
    movbu   (8, a3), d2              /* nchars = tag_n */
    mov     a3, a2
    add     10, a2                   /* glyphs = tag_glyphs */
    bra     2f
1:
    movbu   (5, a3), d0
    mov     d0, (8, sp)              /* scale = ini_scale */
    movbu   (3, a3), d0
    mov     d0, (12, sp)             /* fgcol = ini_col */
    movbu   (9, a3), d2              /* nchars = ini_n */
    mov     a3, a2
    add     14, a2                   /* glyphs = ini_glyphs */
2:
    mov     a2, (16, sp)             /* glyph ptr */
    movbu   d2, (17, a3)             /* nchars */
    cmp     0, d2
    beq     .Lodtr_done

    /* Compute 1x pixel width -> multiply by scale (1, 2, or 3) */
    clr     d0
    clr     d3
.Lodtr_w_lp:
    movbu   (d3, a2), d1
    cmp     10, d1
    beq     3f
    add     5, d0
    bra     4f
3:
    add     2, d0
4:
    inc     d3
    cmp     d2, d3
    blt     .Lodtr_w_lp
    add     d2, d0
    add     -1, d0                   /* 1x width */
    mov     (8, sp), d1              /* scale */
    cmp     1, d1
    beq     5f
    cmp     2, d1
    bne     6f
    add     d0, d0
    bra     5f
6:
    mov     d0, d1
    add     d0, d0
    add     d1, d0                   /* width * 3 */
5:
    movbu   (16, a3), d1             /* w */
    sub     d0, d1
    lsr     1, d1                    /* cx = (w - width) / 2 */
    movbu   d1, (18, a3)

    mov     a3, a2
    add     OI_ROW_REL, a2 /* a2 = row_buf */
    clr     d3                       /* cidx = 0..nchars-1 */
.Lodtr_char:
    mov     (16, sp), a0
    movbu   (d3, a0), d0             /* glyph index */
    mov     16, a1                   /* bit mask = 0x10 for gw=5 */
    cmp     10, d0
    bne     7f
    mov     2, a1                    /* bit mask = 0x02 for '.' */
7:
    mov     d0, d1
    asl     3, d1
    sub     d0, d1                   /* glyph * 7 */
    mov     oi_font5x7, a0
    add     d1, a0
    mov     (4, sp), d0              /* gy */
    movbu   (d0, a0), d2             /* d2 = glyph row bitmask */
    movbu   (18, a3), d1             /* d1 = cx */

.Lodtr_mask_lp:
    cmp     0, a1
    beq     .Lodtr_next_ch
    mov     a1, d0
    and     d2, d0
    cmp     0, d0
    beq     .Lodtr_skip_px

    mov     (8, sp), a0              /* scale */
    mov     (12, sp), d0             /* fgcol */
.Lodtr_px:
    movbu   d0, (d1, a2)
    inc     d1
    add     -1, a0
    cmp     0, a0
    bne     .Lodtr_px
    bra     .Lodtr_adv_mask

.Lodtr_skip_px:
    mov     (8, sp), d0
    add     d0, d1

.Lodtr_adv_mask:
    mov     a1, d0
    lsr     1, d0
    mov     d0, a1
    bra     .Lodtr_mask_lp

.Lodtr_next_ch:
    mov     (8, sp), d0
    add     d0, d1                   /* inter-char gap = scale */
    movbu   d1, (18, a3)
    inc     d3
    movbu   (17, a3), d0             /* nchars */
    cmp     d0, d3
    blt     .Lodtr_char

.Lodtr_done:
    ret     [d2, d3, a2, a3], 36

/* oi_rle_encode_row(a0=row_buf, a1=dst_ptr, d0=w, d1=rem_bytes) -> d0=written (0 on overflow) */
oi_rle_encode_row:
    mov     a1, (4, sp)              /* dst_start */
    mov     d0, a2                   /* w */
    mov     d1, a3                   /* rem_bytes */
    clr     d2                       /* x = 0 */
.Loer_x:
    cmp     a2, d2
    bge     .Loer_end
    movbu   (d2, a0), d0             /* val */
    mov     1, d3                    /* cnt = 1 */
    inc     d2
.Loer_run:
    cmp     a2, d2
    bge     .Loer_emit
    movbu   (d2, a0), d1
    cmp     d0, d1
    bne     .Loer_emit
    inc     d3
    inc     d2
    bra     .Loer_run
.Loer_emit:
    cmp     3, a3
    blt     .Loer_ovf                /* need 2 B run + 1 B terminator */
    mov     0x80, d1
    or      d3, d1
    movbu   d1, (0, a1)
    movbu   d0, (1, a1)
    add     2, a1
    add     -2, a3
    bra     .Loer_x
.Loer_end:
    cmp     1, a3
    blt     .Loer_ovf
    clr     d0
    movbu   d0, (0, a1)
    inc     a1
    mov     (4, sp), d1
    mov     a1, d0
    sub     d1, d0
    ret     [d2, d3, a2, a3], 24
.Loer_ovf:
    clr     d0
    ret     [d2, d3, a2, a3], 24

.if ENABLE_CC_NAME
/* 0x0913 (Main Menu Picture Mode list): "@A042@Color: " (26 B) + up to 15 chars
   (30 B) + NUL (2 B) = 58 B -> dedicated 64 B Sec 6 ext buffer (avoids P_RING_BUF
   overflow into P+240..249 and keeps ux_grain_level at its frozen v0.4.1 address). */
.Lcc_menu_emit:
    mov     E140_CC_MENU_BUF, a1
    mov     a1, a3                   /* save start ptr in a3 */
    mov     .Ls_cc_menu_pfx, a2
1:
    movhu   (a2), d0
    cmp     0, d0
    beq     2f
    movhu   d0, (a1)
    add     2, a2
    add     2, a1
    bra     1b
2:
    jmp     .Lcp_name
.endif

/* ============================================================================
 * Read-only Data Tables (never executed)
 * ============================================================================ */
    .balign 2
data_start:

ux_bloom_w:
    .hword 942, 881, 819, 748, 666
ux_clarity_w:
    .hword 1100, 1180, 1260, 1340, 1420

art_slot_tbl:
    /* {base_slot, max_var, prop_idx} for art_idx 0..15 */
    .byte 0,  2, 1     /*  0: hw_pm 100 Pop Art I/II */
    .byte 2,  1, 0     /*  1: hw_pm 101 Soft Focus */
    .byte 3,  2, 4     /*  2: hw_pm 102 Pale&Light I/II */
    .byte 5,  1, 0     /*  3: hw_pm 103 Light Tone */
    .byte 6,  2, 2     /*  4: hw_pm 104 Grainy Film I/II */
    .byte 8,  3, 3     /*  5: hw_pm 105 Pin Hole I/II/III */
    .byte 11, 2, 9     /*  6: hw_pm 106 Diorama I/II */
    .byte 13, 2, 5     /*  7: hw_pm 107 Cross Process I/II */
    .byte 15, 1, 0     /*  8: hw_pm 108 Gentle Sepia */
    .byte 16, 2, 6     /*  9: hw_pm 109 Dramatic Tone I/II */
    .byte 18, 2, 7     /* 10: hw_pm 119 Key Line I/II */
    .byte 20, 2, 8     /* 11: hw_pm 120 Watercolor I/II */
    .byte 22, 3, 10    /* 12: hw_pm 121 Vintage I/II/III */
    .byte 25, 3, 11    /* 13: hw_pm 122 Partial Color I/II/III */
    .byte 28, 2, 12    /* 14: hw_pm 123 Bleach Bypass I/II */
    .byte 30, 1, 0     /* 15: hw_pm 124 Instant Film */

    .balign 2
art_osd_tbl:
    /* {u16 str_id, u8 art_idx, u8 0} — plain, @A032@, and @A051@ base ART filter IDs */
    /* Plain base IDs (quick menu / active OSD indicator) */
    .hword 0x0043
    .byte 0, 0
    .hword 0x0044
    .byte 1, 0
    .hword 0x0042
    .byte 2, 0
    .hword 0x0041
    .byte 3, 0
    .hword 0x0040
    .byte 4, 0
    .hword 0x0045
    .byte 5, 0
    .hword 0x003d
    .byte 6, 0
    .hword 0x003c
    .byte 7, 0
    .hword 0x003f
    .byte 8, 0
    .hword 0x003e
    .byte 9, 0
    .hword 0x05ff
    .byte 10, 0
    .hword 0x0708
    .byte 11, 0
    .hword 0x0489
    .byte 12, 0
    .hword 0x048a
    .byte 13, 0
    .hword 0x0d24
    .byte 14, 0
    .hword 0x0d66
    .byte 15, 0
    /* @A032@.. prefixed IDs */
    .hword 0x0255
    .byte 0, 0
    .hword 0x0256
    .byte 1, 0
    .hword 0x0257
    .byte 2, 0
    .hword 0x0258
    .byte 3, 0
    .hword 0x0259
    .byte 4, 0
    .hword 0x025a
    .byte 5, 0
    .hword 0x025b
    .byte 6, 0
    .hword 0x0246
    .byte 7, 0
    .hword 0x028a
    .byte 8, 0
    .hword 0x0247
    .byte 9, 0
    .hword 0x0600
    .byte 10, 0
    .hword 0x0709
    .byte 11, 0
    .hword 0x048b
    .byte 12, 0
    .hword 0x048c
    .byte 13, 0
    .hword 0x0d27
    .byte 14, 0
    /* @A051@.. Picture Mode / SCP base IDs */
    .hword 0x0a8e
    .byte 0, 0
    .hword 0x0a8f
    .byte 1, 0
    .hword 0x04a3
    .byte 2, 0
    .hword 0x04c9
    .byte 3, 0
    .hword 0x04d6
    .byte 4, 0
    .hword 0x04f7
    .byte 5, 0
    .hword 0x0a90
    .byte 6, 0
    .hword 0x0a91
    .byte 7, 0
    .hword 0x0a92
    .byte 8, 0
    .hword 0x0a93
    .byte 9, 0
    .hword 0x0a94
    .byte 10, 0
    .hword 0x0a95
    .byte 11, 0
    .hword 0x0a96
    .byte 12, 0
    .hword 0x0a97
    .byte 13, 0
    .hword 0x0d67
    .byte 15, 0
    .hword 0, 0

ux_custom_str_tbl:
    .hword 0x7f00, (.Ls_hcol - ux_str_pool)
    .hword 0x7f01, (.Ls_hc_look - ux_str_pool)
    .hword 0x7f02, (.Ls_hc_red - ux_str_pool)
    .hword 0x7f03, (.Ls_hc_amber - ux_str_pool)
    .hword 0x7f04, (.Ls_hc_warm - ux_str_pool)
    .hword 0x7f05, (.Ls_hc_blue - ux_str_pool)
    .hword 0x7f10, (.Ls_look_plain - ux_str_pool)
    .hword 0x7f11, (.Ls_off_plain - ux_str_pool)
    .hword 0x7f12, (.Ls_low_plain - ux_str_pool)
    .hword 0x7f13, (.Ls_med_plain - ux_str_pool)
    .hword 0x7f14, (.Ls_high_plain - ux_str_pool)
    .hword 0x7f15, (.Ls_yellow - ux_str_pool)
    .hword 0x7f16, (.Ls_orange - ux_str_pool)
    .hword 0x7f17, (.Ls_orange_red - ux_str_pool)
    .hword 0x7f18, (.Ls_red - ux_str_pool)
    .hword 0x7f19, (.Ls_magenta - ux_str_pool)
    .hword 0x7f1a, (.Ls_violet - ux_str_pool)
    .hword 0x7f1b, (.Ls_blue - ux_str_pool)
    .hword 0x7f1c, (.Ls_blue_cyan - ux_str_pool)
    .hword 0x7f1d, (.Ls_cyan - ux_str_pool)
    .hword 0x7f1e, (.Ls_green_cyan - ux_str_pool)
    .hword 0x7f1f, (.Ls_green - ux_str_pool)
    .hword 0x7f20, (.Ls_yellow_green - ux_str_pool)
    .hword 0x7f21, (.Ls_shadow_tint - ux_str_pool)
    .hword 0x7f22, (.Ls_shadow_amt - ux_str_pool)
    .hword 0x7f23, (.Ls_highlight_tint - ux_str_pool)
    .hword 0x7f24, (.Ls_highlight_amt - ux_str_pool)
    .hword 0x7f25, (.Ls_glow - ux_str_pool)
    .hword 0x7f26, (.Ls_bloom - ux_str_pool)
    .hword 0x7f27, (.Ls_bloom_plus - ux_str_pool)
    .hword 0x7f28, (.Ls_clarity - ux_str_pool)
    .hword 0x7f29, (.Ls_sharpness - ux_str_pool)
    .hword 0x7f2a, (.Ls_camera - ux_str_pool)
.if ENABLE_BORDER
    .hword 0x7f2b, (.Ls_border - ux_str_pool)
    .hword 0x7f2c, (.Ls_white_1 - ux_str_pool)
    .hword 0x7f2d, (.Ls_white_2 - ux_str_pool)
    .hword 0x7f2e, (.Ls_white_3 - ux_str_pool)
    .hword 0x7f2f, (.Ls_white_4 - ux_str_pool)
    .hword 0x7f30, (.Ls_white_5 - ux_str_pool)
    .hword 0x7f31, (.Ls_black_1 - ux_str_pool)
    .hword 0x7f32, (.Ls_black_2 - ux_str_pool)
    .hword 0x7f33, (.Ls_black_3 - ux_str_pool)
    .hword 0x7f34, (.Ls_black_4 - ux_str_pool)
    .hword 0x7f35, (.Ls_black_5 - ux_str_pool)
    .hword 0x7f36, (.Ls_border_off - ux_str_pool)
.endif
.if ENABLE_NF_LOOK
    .hword 0x7ff0, (.Ls_nf - ux_str_pool)
    .hword 0x7ff1, (.Ls_nf_std - ux_str_pool)
.endif
    .hword 0, 0

ux_str_tbl:
    .hword 0x0249, (.Ls_grain - ux_str_pool)
    .hword 0x024a, (.Ls_hal - ux_str_pool)
    .hword 0x0afc, (.Ls_gr_look - ux_str_pool)
    .hword 0x0afd, (.Ls_gr_off - ux_str_pool)
    .hword 0x0afe, (.Ls_gr_low - ux_str_pool)
    .hword 0x0aff, (.Ls_gr_med - ux_str_pool)
    .hword 0x0b00, (.Ls_gr_high - ux_str_pool)
    .hword 0x0b01, (.Ls_hl_look - ux_str_pool)
    .hword 0x0b02, (.Ls_hl_off - ux_str_pool)
    .hword 0x0b03, (.Ls_hl_low - ux_str_pool)
    .hword 0x0b04, (.Ls_hl_med - ux_str_pool)
    .hword 0x0b05, (.Ls_hl_high - ux_str_pool)
    .hword 0x0b0e, (.Ls_look - ux_str_pool)
    .hword 0x0b0f, (.Ls_look - ux_str_pool)
    .hword 0, 0

    .balign 2
ux_str_pool:
.Ls_grain:
    .hword 'G','r','a','i','n',0
.Ls_hal:
    .hword 'H','a','l','a','t','i','o','n',0
.Ls_look:
    .hword 'N',':','L','o','o','k',0
.Ls_gr_look:
    .hword 'G','r','a','i','n',':',' ','L','o','o','k',0
.Ls_gr_off:
    .hword 'G','r','a','i','n',':',' ','O','f','f',0
.Ls_gr_low:
    .hword 'G','r','a','i','n',':',' ','L','o','w',0
.Ls_gr_med:
    .hword 'G','r','a','i','n',':',' ','M','e','d',0
.Ls_gr_high:
    .hword 'G','r','a','i','n',':',' ','H','i','g','h',0
.Ls_hl_look:
    .hword 'H','a','l','a','t','i','o','n',':',' ','L','o','o','k',0
.Ls_hl_off:
    .hword 'H','a','l','a','t','i','o','n',':',' ','O','f','f',0
.Ls_hl_low:
    .hword 'H','a','l','a','t','i','o','n',':',' ','L','o','w',0
.Ls_hl_med:
    .hword 'H','a','l','a','t','i','o','n',':',' ','M','e','d',0
.Ls_hl_high:
    .hword 'H','a','l','a','t','i','o','n',':',' ','H','i','g','h',0
.Ls_hcol:
    .hword 'H','a','l','o',' ','C','o','l','o','r',0
.Ls_hc_look:
    .hword 'C','o','l','o','r',':',' ','L','o','o','k',0
.Ls_hc_red:
    .hword 'C','o','l','o','r',':',' ','R','e','d',0
.Ls_hc_amber:
    .hword 'C','o','l','o','r',':',' ','A','m','b','e','r',0
.Ls_hc_warm:
    .hword 'C','o','l','o','r',':',' ','W','a','r','m',0
.Ls_hc_blue:
    .hword 'C','o','l','o','r',':',' ','B','l','u','e',0
.Ls_glow:
    .hword 'G','l','o','w',0
.Ls_bloom:
    .hword 'B','l','o','o','m',0
.Ls_bloom_plus:
    .hword 'B','l','o','o','m','+',0
.Ls_clarity:
    .hword 'C','l','a','r','i','t','y',0
.Ls_sharpness:
    .hword 'S','h','a','r','p','n','e','s','s',0
.Ls_camera:
    .hword 'C','a','m','e','r','a',0
.Ls_look_plain:
    .hword 'L','o','o','k',0
.Ls_off_plain:
    .hword 'O','f','f',0
.Ls_low_plain:
    .hword 'L','o','w',0
.Ls_med_plain:
    .hword 'M','e','d',0
.Ls_high_plain:
    .hword 'H','i','g','h',0
.Ls_yellow:
    .hword 'Y','e','l','l','o','w',0
.Ls_orange:
    .hword 'O','r','a','n','g','e',0
.Ls_orange_red:
    .hword 'O','r','a','n','g','e','-','r','e','d',0
.Ls_red:
    .hword 'R','e','d',0
.Ls_magenta:
    .hword 'M','a','g','e','n','t','a',0
.Ls_violet:
    .hword 'V','i','o','l','e','t',0
.Ls_blue:
    .hword 'B','l','u','e',0
.Ls_blue_cyan:
    .hword 'B','l','u','e','-','c','y','a','n',0
.Ls_cyan:
    .hword 'C','y','a','n',0
.Ls_green_cyan:
    .hword 'G','r','e','e','n','-','c','y','a','n',0
.Ls_green:
    .hword 'G','r','e','e','n',0
.Ls_yellow_green:
    .hword 'Y','e','l','l','o','w','-','g','r','e','e','n',0
.Ls_shadow_tint:
    .hword 'S','h','a','d','o','w',' ','T','i','n','t',0
.Ls_shadow_amt:
    .hword 'S','h','a','d','o','w',' ','A','m','o','u','n','t',0
.Ls_highlight_tint:
    .hword 'H','i','g','h','l','i','g','h','t',' ','T','i','n','t',0
.Ls_highlight_amt:
    .hword 'H','i','g','h','l','i','g','h','t',' ','A','m','o','u','n','t',0
.if ENABLE_BORDER
.Ls_border:
    .hword 'B','o','r','d','e','r',0
.Ls_white_1:
    .hword 'W','h','i','t','e',' ','+','1',0
.Ls_white_2:
    .hword 'W','h','i','t','e',' ','+','2',0
.Ls_white_3:
    .hword 'W','h','i','t','e',' ','+','3',0
.Ls_white_4:
    .hword 'W','h','i','t','e',' ','+','4',0
.Ls_white_5:
    .hword 'W','h','i','t','e',' ','+','5',0
.Ls_black_1:
    .hword 'B','l','a','c','k',' ','-','1',0
.Ls_black_2:
    .hword 'B','l','a','c','k',' ','-','2',0
.Ls_black_3:
    .hword 'B','l','a','c','k',' ','-','3',0
.Ls_black_4:
    .hword 'B','l','a','c','k',' ','-','4',0
.Ls_black_5:
    .hword 'B','l','a','c','k',' ','-','5',0
.Ls_border_off:
    .hword 'B','o','r','d','e','r',':',' ','O','f','f',0
.endif
.if ENABLE_NF_LOOK
.Ls_nf:
    .hword 'N','o','i','s','e',' ','F','i','l','t','e','r',0
.Ls_nf_std:
    .hword 'S','t','d',0
.endif

.if ENABLE_CC_NAME
    .balign 2
.Ls_cc_menu_pfx:
    .hword '@','A','0','4','2','@','C','o','l','o','r',':',' ',0
.endif

    .balign 2
art_var62_ids:
    /* 31 slots, slot order: ART picker / SCP header names (0x6114d7cc) */
    .hword 0x0a75, 0x0a76, 0x0044, 0x0a77, 0x0a78, 0x0041, 0x0a79, 0x0a7a
    .hword 0x0a7b, 0x0a7c, 0x0a7d, 0x0a7e, 0x0a7f, 0x0a80, 0x0a81, 0x003f
    .hword 0x0a82, 0x0a83, 0x0a84, 0x0a85, 0x0a86, 0x0a87, 0x0a88, 0x0a89
    .hword 0x0a8a, 0x0a8b, 0x0a8c, 0x0a8d, 0x0d25, 0x0d26, 0x0d66
    /* 31 slots, slot order: Shooting Menu 1 Picture Mode names (0x611ac884) */
    .hword 0x0a98, 0x0a99, 0x0a8f, 0x0a9a, 0x0a9b, 0x04c9, 0x0a9c, 0x0a9d
    .hword 0x0a9e, 0x0a9f, 0x0aa0, 0x0aa1, 0x0aa2, 0x0aa3, 0x0aa4, 0x0a92
    .hword 0x0aa5, 0x0aa6, 0x0aa7, 0x0aa8, 0x0aa9, 0x0aaa, 0x0aab, 0x0aac
    .hword 0x0aad, 0x0aae, 0x0aaf, 0x0ab0, 0x0d28, 0x0d29, 0x0d67

scp_tag_ids:
    /* 31 slots, slot order: LV SCP Picture Mode tile tags "ART1 I".."ART16"
       (value table 0x61152ff8 via 0x60deae96) */
    .hword 0x0b10, 0x0b11, 0x06c5, 0x0b12, 0x0b13, 0x06c7, 0x0b14, 0x0b15
    .hword 0x0b16, 0x0b17, 0x0b18, 0x0b19, 0x0b1a, 0x0b1b, 0x0b1c, 0x06df
    .hword 0x0b1d, 0x0b1e, 0x0b1f, 0x0b20, 0x0b21, 0x0b22, 0x0b23, 0x0b24
    .hword 0x0b25, 0x0b26, 0x0b27, 0x0b28, 0x0d5a, 0x0d5b, 0x0da7

scp_hdr_ids:
    .hword 0x7f25                    /* Cursor 17: "Glow" */
.if ENABLE_BORDER
    .hword 0x7f2b                    /* Cursor 18: "Border" */
.else
    .hword 0x7f00                    /* Cursor 18: "Halo Color" */
.endif
    .hword 0x0249                    /* Cursor 19: "Grain" */
    .hword 0x024a                    /* Cursor 20: "Halation" */

scp_hide_offs:
    /* caller_sp offsets of stock Tile 17..20 widgets: 147, 178, 173, 145, 187, 146, 176 */
    .byte 40, 100, 48, 80, 76, 72, 68, 0
    .balign 2

oi_var31_ids:
    /* 31 slots 50x38 (0x6114cb18) */
    .hword 0x110f, 0x1110, 0x1111, 0x1112, 0x1113, 0x1114, 0x1115, 0x1116
    .hword 0x1117, 0x1118, 0x1119, 0x111a, 0x111b, 0x111c, 0x111d, 0x111e
    .hword 0x111f, 0x1120, 0x1121, 0x1122, 0x1123, 0x1124, 0x1125, 0x1126
    .hword 0x1127, 0x1128, 0x1129, 0x112a, 0x1c2a, 0x1c2c, 0x1cc2
    /* 31 slots 64x48 (0x6114d0f4) */
    .hword 0x1130, 0x1131, 0x1132, 0x1133, 0x1134, 0x1135, 0x1136, 0x1137
    .hword 0x1138, 0x1139, 0x113a, 0x113b, 0x113c, 0x113d, 0x113e, 0x113f
    .hword 0x1140, 0x1141, 0x1142, 0x1143, 0x1144, 0x1145, 0x1146, 0x1147
    .hword 0x1148, 0x1149, 0x114a, 0x114b, 0x1c27, 0x1c28, 0x1cca
    /* 31 slots 50x38b (0x6114e3c0; slot 13 is 0x117a) */
    .hword 0x1156, 0x1157, 0x1158, 0x1159, 0x115a, 0x115b, 0x115c, 0x115d
    .hword 0x115e, 0x115f, 0x1160, 0x1161, 0x1162, 0x117a, 0x1164, 0x1165
    .hword 0x1166, 0x1167, 0x1168, 0x1169, 0x116a, 0x116b, 0x116c, 0x116d
    .hword 0x116e, 0x116f, 0x1170, 0x1171, 0x1c2b, 0x1c2d, 0x1cc3
    /* 31 slots 44x32 (0x6115f1f4) */
    .hword 0x11bb, 0x11bc, 0x11d3, 0x11bd, 0x11be, 0x11d5, 0x11bf, 0x11c0
    .hword 0x11c1, 0x11c2, 0x11c3, 0x11c4, 0x11c5, 0x11c6, 0x11c7, 0x11da
    .hword 0x11c8, 0x11c9, 0x11ca, 0x11cb, 0x11cc, 0x11cd, 0x11ce, 0x11cf
    .hword 0x11d0, 0x11d1, 0x11e0, 0x11e1, 0x1c56, 0x1c57, 0x1cbf
oi_var31_end:

oi_base16_ids:
    /* 16 base Live View 54x54 ART icons (0x610d5fc0) -> style = 1 (white LV badge) */
    .hword 0x04a4, 0x04a5, 0x04a6, 0x04a7, 0x04a8, 0x04a9, 0x04aa, 0x04ab
    .hword 0x04a3, 0x0515, 0x093b, 0x06c4, 0x0259, 0x025a, 0x1c14, 0x1d40
    /* 16 base 50x38 ART icons (0x61148f08 / 0x61159c34) -> style = 0 */
    .hword 0x00a3, 0x00ba, 0x00bc, 0x00be, 0x00c0, 0x00c2, 0x00c4, 0x00c6
    .hword 0x00c8, 0x00ca, 0x096f, 0x0266, 0x0257, 0x0258, 0x1c2e, 0x1cc1
    /* 16 base 64x48 ART icons (0x61148fd4 / 0x61159d00) -> style = 0 */
    .hword 0x00a4, 0x00a5, 0x00bb, 0x00bd, 0x00bf, 0x00c1, 0x00c3, 0x00c5
    .hword 0x00c7, 0x00c9, 0x096c, 0x026f, 0x0078, 0x0079, 0x1c29, 0x1cc9
    /* 16 base 44x32 ART icons (0x6115f344) -> style = 0 */
    .hword 0x11d2, 0x11d3, 0x11d4, 0x11d5, 0x11d6, 0x11d7, 0x11d8, 0x11d9
    .hword 0x11da, 0x11db, 0x11dc, 0x11dd, 0x11de, 0x11df, 0x1c55, 0x1cbf
oi_base16_end:

oi_slot_labels:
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

oi_font5x7:
    /* 0..9 */
    .byte 0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E
    .byte 0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E
    .byte 0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F
    .byte 0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E
    .byte 0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02
    .byte 0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E
    .byte 0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08
    .byte 0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E
    .byte 0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C
    /* 10: '.' (width 2) */
    .byte 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x03
    /* 11..36: 'A'..'Z' */
    .byte 0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E
    .byte 0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E
    .byte 0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F
    .byte 0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10
    .byte 0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F
    .byte 0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11
    .byte 0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E
    .byte 0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C
    .byte 0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11
    .byte 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F
    .byte 0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11
    .byte 0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11
    .byte 0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10
    .byte 0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D
    .byte 0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11
    .byte 0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E
    .byte 0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E
    .byte 0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04
    .byte 0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11
    .byte 0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11
    .byte 0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04
    .byte 0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F
