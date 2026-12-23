/* E140 per-look Bloom / Halation Tint / Clarity via 0x80 flag + Combiner 11/12 (#99).
 *
 * Placement: Section 7 free tail 0x61378c80 .. <0x61378fe0 (max 864 B).
 * Rules: zero clr aN; zero writes into .text; preserve caller ABI at every hook.
 * Live view (#113, ENABLE_LV_BLOOM = build option --lv-bloom): stills-LV jobs (type 0x0030) whose look/Glow row
 * resolves to Bloom get job+16 |= 0x80, so the stock LV Soft Focus entry (job classes
 * 4..8, 0x6036ae94, Combiner 12) previews the glow. Clarity is invisible on C12 (w=1024)
 * and halation/grain are CPU/still passes, so neither runs in live view.
 */
    .am33_2
    .text

/* job+16 bits that the stock firmware sets from settings of the ART filter under the look (converter 0x603f799e):
 * Add Effect 1..9 (+24777): 0x80 0x400 0x8000 0x2000 0x40 0x100 0x200 0x800 0x1000, and 0x200000 when +24046/+24047
 * != 0. On Grainy Film and Dramatic Tone stock fills +24046/+24047 from 0xDD61[i]/0xDD71[i], which are our Grain /
 * Halation / Halo Color / Glow / split-tone rows. The look replaces the filter, so none of them may reach the job:
 * any of them used to send the photo down the stock path without glow, grain, halation and border.
 * ENABLE_FX_CLEAR = 0 only for the frozen-layout rebuild of old recipes (check_frozen_layout.py). */
    .equ ART_FX_FLAGS, 0x20bfc0

    .global _start
    .global hl_wl
    .global hl_w
    .global hl_c11
    .global hl_data

_start:

/* =========================================================================
 * Hook 1: hl_wl @ 0x60362471 (7 B -> jmp hl_wl; nop*2)
 * Replaces: movbu (8,a3),d1; cmp 1,d1; beq 0x60362482
 * Entry: a2 = job, a3 = job+4, d0 = 40642, (0,sp) = 4 B call slot.
 * Preserves d0 = 40642 on resume to E140_WL_RESUME (0x60362478).
 * ========================================================================= */
hl_wl:
    movbu (8,a3),d1                  /* job+12 */
    cmp   1,d1
    beq   hl_wl_go_art
    cmp   0,d1
    bne   hl_wl_stock_keep_d1

    mov   (16,a2),d1                 /* job+16: only stock per-filter effect bits may be set (see ART_FX_FLAGS) */
.if ENABLE_FX_CLEAR
    and   ~ART_FX_FLAGS,d1
.endif
    cmp   0,d1
    bne   hl_wl_stock_zero_d1
    movbu (21,a3),d1                 /* job+25: reject split mode == 2 */
    cmp   2,d1
    beq   hl_wl_stock_zero_d1
    mov   (11308,a2),d1              /* key must be 2 (ART/Natural) */
    cmp   2,d1                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    bne   hl_wl_stock_zero_d1
    movhu (16,a3),d0                 /* job+20: same still gate as gr_wl */
.if ENABLE_STILL_ONLY_FX
.if ENABLE_LV_BLOOM
    cmp   0x30,d0                    /* live-view glow preview keeps its type */
    beq   hl_wl_lv
.endif
    cmp   0,d0
    beq   2f
    cmp   0x1000,d0
    bne   hl_wl_stock_zero_d1
.else
    mov   d0,d1
    and   0xf00,d1
    cmp   0x100,d1
    beq   hl_wl_stock_zero_d1
    mov   d0,d1
    and   0xf0,d1
    cmp   0x10,d1
    beq   hl_wl_stock_zero_d1
    cmp   0x20,d1
    beq   hl_wl_stock_zero_d1
    cmp   0x40,d1
    beq   hl_wl_stock_zero_d1
    cmp   0x30,d1
    bne   2f
.if ENABLE_LV_BLOOM
    /* Job type fn 0x60321cc3: plain stills live view = 0x0030. Like the stock Grainy
     * Film gate (0x60366506), 0x0030/0x0031 are rejected for the still passes and
     * 0x32..0x3f fall through to them. */
    cmp   0x30,d0
    beq   hl_wl_lv
.endif
    and   0x0f,d0
    cmp   1,d0
    bls   hl_wl_stock_zero_d1        /* reject live view 0x0030 / 0x0130 */
.endif
.if ENABLE_LV_BLOOM
    bra   2f
hl_wl_lv:
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   hl_wl_stock_zero_d1
    call  E140_UX_GLOW_LV,[d2,d3,a2,a3],24   /* ART-UX builds only (patch.py) */
    cmp   0,d0
    beq   hl_wl_stock_zero_d1
.if ENABLE_FX_CLEAR
    mov   0x80,d0                    /* drops ART_FX_FLAGS left by the stock filter */
.else
    mov   (16,a2),d0
    or    0x80,d0
.endif
    mov   d0,(16,a2)                 /* LV job+16 = 0x80 -> stock LV Soft Focus entry (C12) */
    bra   hl_wl_go_art               /* no grain handoff in live view */
.endif
2:
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   hl_wl_stock_zero_d1
.if ENABLE_FX_CLEAR
    clr   d0
    mov   d0,(16,a2)                 /* active look: drop the stock filter's effect bits (gr_wl needs this too) */
.endif
.if ENABLE_ART_UX_SLIDERS
    call  E140_UX_HL_SHOULD_RUN,[d2,d3,a2,a3],24
    cmp   0,d0
    beq   hl_wl_stock_zero_d1
    mov   d0,d1
    mov   (16,a2),d0
    or    0x80,d0
    mov   d0,(16,a2)                 /* job+16 |= 0x80 (Soft Focus / Bloom passes) */
    cmp   2,d1
    beq   hl_wl_stock_zero_d1        /* grain + halation -> handoff to gr_wl */
.else
    movbu (28,a1),d0                 /* effect_id: 1=bloom, 2=halation, 3=clarity */
    cmp   1,d0
    blt   hl_wl_stock_zero_d1
    cmp   3,d0
    bhi   hl_wl_stock_zero_d1
    movbu (29,a1),d0                 /* effect_strength: 1..5 */
    cmp   1,d0
    blt   hl_wl_stock_zero_d1
    cmp   5,d0
    bhi   hl_wl_stock_zero_d1

    mov   (16,a2),d0
    or    0x80,d0
    mov   d0,(16,a2)                 /* job+16 |= 0x80 (Soft Focus / Bloom passes) */

.if ENABLE_GRAIN
    movbu (24,a1),d0                 /* if grain 1..3 is also active, let gr_wl build GF Block-2 + SF 0x80 */
    cmp   0,d0
    beq   hl_wl_go_art
    cmp   3,d0
    bls   hl_wl_stock_zero_d1
.endif
.endif

hl_wl_go_art:
    mov   40642,d0
    jmp   E140_WL_ART                /* 0x60362482 -> ART work-list builder with job+11308 */

hl_wl_stock_zero_d1:
    clr   d1
hl_wl_stock_keep_d1:
    mov   40642,d0
    jmp   E140_WL_RESUME             /* 0x60362478 */

/* =========================================================================
 * Hook 2: hl_w @ 0x603ad6db (6 B -> jmp hl_w; nop)
 * Replaces: mov (52,a0),a1; mov 600,d0
 * Entry: a0 = ctx, mdr == (0,sp) == caller return PC (C11 or C12).
 * ========================================================================= */
hl_w:
    mov   (52,a0),a1
    cmp   2,a1                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    beq   1f
    mov   600,d0
    jmp   E140_W_RESUME              /* 0x603ad6e1 -> 100% stock Soft Focus */
1:
    mov   mdr,d0                     /* pass caller return PC */
    call  hl_w_inner,[d2,d3,a2,a3],16
    mov   d1,(0,sp)                  /* restore caller return word and MDR */
    mov   d1,mdr
    exthu d0
    retf  [],0

hl_w_inner:
    mov   d0,d2                      /* d2 = caller return PC */
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   hl_w_neutral
.if ENABLE_ART_UX_SLIDERS
    call  E140_UX_HL_WEIGHT,[d2,d3,a2,a3],24
    bra   hl_w_done
.else
    movbu (28,a1),d3                 /* d3 = effect_id (1..3) */
    cmp   1,d3
    blt   hl_w_neutral
    cmp   3,d3
    bhi   hl_w_neutral
    movbu (29,a1),d0                 /* d0 = strength (1..5) */
    cmp   1,d0
    blt   hl_w_neutral
    cmp   5,d0
    bhi   hl_w_neutral

    add   -1,d0
    add   d0,d0                      /* byte offset = (strength - 1) * 2 */
    cmp   3,d3
    bne   hl_w_bloom

    /* Clarity (effect_id == 3): Combiner 11 uses clarity LUT, Combiner 12 neutral 1024 */
    cmp   E140_C11_RET,d2
    bne   hl_w_neutral
    mov   hl_clarity_w,a0
    add   d0,a0
    movhu (a0),d0
    bra   hl_w_done

hl_w_bloom:
.if ENABLE_HALATION_CPU
    cmp   2,d3
    beq   hl_w_neutral               /* effect_id=2 uses crisp CPU halation without SF pre-blur dimming highlights */
.endif
    mov   hl_bloom_w,a0
    add   d0,a0
    movhu (a0),d0                    /* base bloom weight w */
    cmp   E140_C11_RET,d2
    bne   hl_w_done                  /* Combiner 12 always receives base bloom weight w */
    movbu (47,a1),d1                 /* bloom_tint (0..4) */
    cmp   4,d1
    bls   2f
    clr   d1
2:
    cmp   2,d3                       /* halation (effect_id == 2) with tint 0 defaults to red (1) */
    bne   3f
    cmp   0,d1
    bne   3f
    mov   1,d1
3:
    add   d1,d0                      /* Combiner 11 encodes tint as w + tint (0..4) */
    bra   hl_w_done
.endif

hl_w_neutral:
    mov   1024,d0
hl_w_done:
    mov   d2,d1                      /* pass saved caller PC back in d1 */
    ret   [d2,d3,a2,a3],16

/* =========================================================================
 * Hook 3: hl_c11 @ 0x603adcfd (9 B -> jmp hl_c11; nop*4)
 * Replaces: mov d3,d1; asl 16,d1; or d1,d0; jmp 0x603ade6e
 * Entry: (4,sp) = ctx, a2 = bank, d2 = w, d3 = 1024 - w, d0 = d3 & 0xffff.
 * ========================================================================= */
hl_c11:
    mov   (4,sp),a0
    mov   (52,a0),d1
    cmp   2,d1                       /* #117: Color Creator (key 11) jobs never take this ART-only pass (CC capture crash #115) */
    bne   hl_c11_stock
    mov   hl_bloom_w,a0
    mov   0,a1                       /* index 0..4 (avoid movhu (a0),aN f9 form) */
hl_c11_scan:
    movhu (a0),d0                    /* base_w */
    cmp   d0,d2
    ble   hl_c11_next                /* exact base_w has tint=0 -> plain stock math */
    mov   d2,d1
    sub   d0,d1                      /* tint candidate = w - base_w */
    cmp   4,d1
    bls   hl_c11_tint
hl_c11_next:
    add   2,a0
    inc   a1
    cmp   5,a1
    blt   hl_c11_scan
    mov   d3,d0
    exthu d0                         /* restore d0 = exthu d3 for stock fallback */

hl_c11_stock:
    mov   d3,d1
    asl   16,d1
    or    d1,d0
    jmp   E140_C11_EXIT              /* 0x603ade6e */

hl_c11_tint:
    /* d0 = base_w, d1 = tint (1..4). Recompute A_Y=base_w, B_Y=1024-base_w, tinted B_Cb/B_Cr. */
    mov   d0,d2                      /* d2 = base_w */
    mov   1024,d3
    sub   d2,d3                      /* d3 = b = 1024 - base_w */
    add   -1,d1
    add   d1,d1
    mov   hl_tint_k,a0
    add   d1,a0                      /* a0 -> {k_cb, k_cr} */

    movbu (0,a0),d1                  /* k_cb */
    mulu  d3,d1                      /* d1 = b * k_cb */
    asr   3,d1                       /* d1 = B_Cb = (b * k_cb) >> 3 */
    mov   1024,d0
    cmp   d0,d1
    ble   2f
    mov   d0,d1
2:
    mov   d1,a1                      /* a1 = B_Cb */
    sub   d1,d0                      /* d0 = A_Cb = 1024 - B_Cb */
    asl   16,d0
    or    d2,d0
    mov   d0,(92,a2)                 /* (A_Cb << 16) | base_w */

    movbu (1,a0),d1                  /* k_cr */
    mulu  d3,d1                      /* d1 = b * k_cr */
    asr   3,d1                       /* d1 = B_Cr = (b * k_cr) >> 3 */
    mov   1024,d0
    cmp   d0,d1
    ble   3f
    mov   d0,d1
3:
    sub   d1,d0                      /* d0 = A_Cr = 1024 - B_Cr */
    mov   d0,(96,a2)                 /* A_Cr */

    mov   a1,d0                      /* B_Cb */
    asl   16,d0
    or    d3,d0                      /* d0 = (B_Cb << 16) | b */
    mov   d1,d3                      /* d3 = B_Cr */
    jmp   E140_C11_EXIT              /* writes (136,a2)=d0, (140,a2)=d3, ret [d2,d3,a2,a3],24 */

/* =========================================================================
 * Read-only lookup tables (section tail, never written)
 * ========================================================================= */
    .balign 2
hl_data:
hl_bloom_w:
    .hword 942, 881, 819, 748, 666   /* bloom blur share 8/14/20/27/35% */
hl_clarity_w:
    .hword 1100, 1180, 1260, 1340, 1420
hl_tint_k:
    .byte 4, 28, 16, 24, 10, 16, 24, 6  /* red, amber, warm, cool (eighths of b) */
