/* ============================================================================
 * Caduceus E140 — per-look base curve + split tone (feature_gamma).
 *
 * Merged gamma hook @ 0x603bbdd0 (`call gamma_select,[d2,d3,a2,a3],28`):
 *   1. make the stock call;
 *   2. resolve_look -> P, slot, n (and v4 only: ext = buf + 64 + 64*n + 16*slot);
 *   3. base curve: if ext[0] is 1..7 and R=G=B, point all three slots at that
 *      stock curve;
 *   4. split tone: if ext[7] (shadows) / ext[8] (highlights) encode an active
 *      split, copy the (possibly base-curve-selected) 256 x u16 gamma curve into
 *      the extended-Sec-6 RAM headroom, bend it per the OM-3 st_run formula, and
 *      point the three slots at the bent R/G/B buffers; rebuilt only when the
 *      source pointer or split word changes.
 *
 * Formula (Caduceus for OM-3 v0.26, androidfanman, Apache-2.0):
 *   t' = t + ((Ks ws + Kh wh) >> 8), ws = ((t s >> 12) s) >> 12,
 *   wh = ((t t >> 12) s) >> 12, s = 4095 - t, K = st_k[colour][channel] x strength,
 *   clamp 0..4095, running max. Field byte: low nibble colour 0..11, high nibble
 *   strength s4 -5..5 (0 / out of range = off).
 *
 * Placement: extended Section 6 code tail (0x61228000 .. <0x61229000, 0x1000 B).
 * RAM:       extended Section 6 headroom (0x61227000 .. 0x61227610:
 *            16 B hdr + 3 x 512 B per-channel curve bufs).
 * ABI:       call-site frame unchanged; locals live below the resolve_look frame.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global gm_hook
    .global curve_tbl

    .equ P_LOOKS_PTR, 8

    .equ FRAME, 128
    .equ CALLER_R, 68 + FRAME      /* caller's R/G/B gamma slots */
    .equ CALLER_G, 72 + FRAME
    .equ CALLER_B, 76 + FRAME

    .equ L_SRC, 64                 /* source curve pointer */
    .equ L_SPLIT, 68               /* split word (shadows | highlights << 8) */
    .equ L_SHC, 72                 /* shadow colour 0..11 */
    .equ L_SHS, 76                 /* shadow strength -5..5 */
    .equ L_HLC, 80                 /* highlight colour */
    .equ L_HLS, 84                 /* highlight strength */
    .equ L_CH, 88                  /* channel 0..2 */
    .equ L_KS, 92
    .equ L_KH, 96
    .equ L_MAX, 100                /* running max */
    .equ L_SHADOW, 104             /* effective shadow field byte */
    .equ L_HIGHLIGHT, 108          /* effective highlight field byte */
    .equ L_SH_TINT, 112            /* shadow tint prop (0 Look,1 Off,2..13 colour+2) */
    .equ L_SH_AMT, 116             /* shadow amount prop (0 Look,1 Off,2 Low,3 Med,4 High) */
    .equ L_HL_TINT, 120
    .equ L_CC, 24                  /* #117: 1 = Color Creator look (free slot below the saved regs) */
    .equ L_HL_AMT, 124

    /* Prop getter defaults & constants */
    .equ PROP_DEFAULT, 0           /* default value passed to prop_getter */
    .equ SPLIT_PRESET_COUNT, 3     /* number of tint presets in split_tint_presets table */
    .equ SPLIT_PRESET_MAX_IDX, 2   /* max valid index (0..2) */

    .equ RAM_HDR, 0x61227000       /* +0 source (u32), +4 split word (u16) */
    .equ RAM_R,   0x61227010
    .equ RAM_G,   0x61227210
    .equ RAM_B,   0x61227410

_start:
gm_hook:
    /* Stack frame layout (128 bytes = FRAME):
     *  [0..63]    : callee-saved scratch (resolve_look frame)
     *  [64..67]   : L_SRC      - source curve pointer
     *  [68..71]   : L_SPLIT    - split word (shadows | highlights << 8)
     *  [72..75]   : L_SHC      - shadow colour 0..11
     *  [76..79]   : L_SHS      - shadow strength -5..5
     *  [80..83]   : L_HLC      - highlight colour 0..11
     *  [84..87]   : L_HLS      - highlight strength -5..5
     *  [88..91]   : L_CH       - channel 0..2
     *  [92..95]   : L_KS       - shadow K per channel
     *  [96..99]   : L_KH       - highlight K per channel
     *  [100..103] : L_MAX      - running max
     *  [104..107] : L_SHADOW   - effective shadow field byte
     *  [108..111] : L_HIGHLIGHT- effective highlight field byte
     *  [112..115] : L_SH_TINT  - shadow tint prop (0 Look,1 Off,2..13 colour+2)
     *  [116..119] : L_SH_AMT   - shadow amount prop (0 Look,1 Off,2 Low,3 Med,4 High)
     *  [120..123] : L_HL_TINT  - highlight tint prop
     *  [124..127] : L_HL_AMT   - highlight amount prop
     *  [FRAME..FRAME+3]  : CALLER_R (saved caller R slot)
     *  [FRAME+4..FRAME+7]: CALLER_G (saved caller G slot)
     *  [FRAME+8..FRAME+11]: CALLER_B (saved caller B slot)
     *  [FRAME+12..]: caller's d2,d3,a2,a3 (per call convention)
     */
    call  E140_GAMMA_SELECT,[d2,d3,a2,a3],28
    add   -FRAME,sp
    mov   d0,(32,sp)
    mov   d1,(36,sp)
    mov   a0,(40,sp)
    mov   a1,(44,sp)
    mov   d2,(48,sp)
    mov   d3,(52,sp)
    mov   a2,(56,sp)
    mov   a3,(60,sp)

    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   gm_none

    /* #117/#115: (L_CC,sp) = 1 for a Color Creator look: the trimmed copy (rec == E140_CC_REC),
       or, with neutral dials (cc_trim hands back the LOOKS.BIN record), picture mode 9.
       a0/a1/d0/d1 (resolve_look results) are parked in the free slots 4..16 across the getter. */
    clr   d2
.if ENABLE_CC_CHECK
    mov   a1,d3
    cmp   E140_CC_REC,d3
    beq   2f
    mov   a0,(4,sp)
    mov   a1,(8,sp)
    mov   d0,(12,sp)
    mov   d1,(16,sp)
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,d3
    mov   (4,sp),a0
    mov   (8,sp),a1
    mov   (12,sp),d0
    mov   (16,sp),d1
    clr   d2
    cmp   9,d3
    bne   1f
2:
    mov   1,d2
1:
.else
    /* ART-only builds: the v0.4.0 sequence, byte-identical (E140_CC_REC = 0 never matches) */
    mov   a1,d3
    cmp   E140_CC_REC,d3
    bne   1f
    mov   1,d2
1:
.endif
    mov   d2,(L_CC,sp)

    /* a0 = P, a1 = rec, d0 = slot, d1 = looks_meta (n | ver<<16) */
.if ENABLE_LOOK_CURVES
    /* --look-curves: lc_find gives the ext pointer (v3: zeros if this slot has a curve, else 0 = stock) */
    mov   a0,a2                   /* a2 = P */
    call  E140_LC_FIND,[d2,d3,a3],16     /* keeps a2 */
    mov   d0,(20,sp)                     /* curve record, or 0 */
    mov   a0,(28,sp)                     /* table block T */
    cmp   0,a1
    beq   gm_none
.else
    mov   d1,d3
    lsr   16,d3                   /* d3 = LOOKS.BIN version */
    cmp   4,d3
    bne   gm_none                 /* v3 has no extension -> stock */

    mov   a0,a2                   /* a2 = P */
    mov   (P_LOOKS_PTR,a2),a3     /* a3 = buf */
    mov   d1,d2
    exthu d2                      /* d2 = n */
    mov   d0,d3                   /* d3 = slot */
    asl   6,d2
    add   64,d2
    asl   4,d3
    add   d3,d2
    add   a3,d2
    mov   d2,a1                   /* a1 = v4 ext */
.endif

    /* R/G/B gamma slots (must collapse to one source curve) */
    mov   (CALLER_R,sp),d2
    mov   (CALLER_G,sp),d3
    mov   (CALLER_B,sp),a0
    cmp   d3,d2
    bne   gm_none
    cmp   a0,d2
    bne   gm_none

    /* base curve: ext[0] 1..7 */
    movbu (a1),d0
    cmp   1,d0
    blt   gm_nosel
    cmp   7,d0
    bgt   gm_nosel
    mov   curve_tbl,a3
    asl   2,d0
    add   d0,a3
    mov   (a3),d2                 /* d2 = base-curve-selected source */
gm_nosel:
    mov   d2,(L_SRC,sp)           /* source curve (after base-curve selection) */

    /* split: defaults from ext[7]/ext[8], overridden by the 4 sliders */
    movbu (7,a1),d0
    mov   d0,(L_SHADOW,sp)
    movbu (8,a1),d0
    mov   d0,(L_HIGHLIGHT,sp)

    /* #117: Color Creator looks ignore the ART split sliders (all four = Look) */
    mov   (L_CC,sp),d0
    cmp   0,d0
    beq   gm_props
    clr   d0
    mov   d0,(L_SH_TINT,sp)
    mov   d0,(L_SH_AMT,sp)
    mov   d0,(L_HL_TINT,sp)
    mov   d0,(L_HL_AMT,sp)
    bra   gm_props_done
gm_props:
    /* Read split tone settings via prop_getter (key/idx) - hooked to handle new split tone keys */
    mov   E140_PROP_SH_TINT,d0
    mov   E140_PROP_SH_TINT_IDX,d1
    mov   PROP_DEFAULT,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(L_SH_TINT,sp)
    mov   E140_PROP_SH_AMT,d0
    mov   E140_PROP_SH_AMT_IDX,d1
    mov   PROP_DEFAULT,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(L_SH_AMT,sp)
    mov   E140_PROP_HL_TINT,d0
    mov   E140_PROP_HL_TINT_IDX,d1
    mov   PROP_DEFAULT,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(L_HL_TINT,sp)
    mov   E140_PROP_HL_AMT,d0
    mov   E140_PROP_HL_AMT_IDX,d1
    mov   PROP_DEFAULT,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(L_HL_AMT,sp)
gm_props_done:

    mov   (L_SH_TINT,sp),d0
    mov   (L_SH_AMT,sp),d1
    mov   (L_SHADOW,sp),d2
    call  split_resolve_axis,[],4
    mov   d0,(L_SHADOW,sp)
    mov   (L_HL_TINT,sp),d0
    mov   (L_HL_AMT,sp),d1
    mov   (L_HIGHLIGHT,sp),d2
    call  split_resolve_axis,[],4
    mov   d0,(L_HIGHLIGHT,sp)

    /* d3 = split word = (highlight << 8) | shadow */
    mov   (L_HIGHLIGHT,sp),d1
    mov   (L_SHADOW,sp),d0
    mov   d1,d3
    asl   8,d3
    or    d0,d3
.if ENABLE_LOOK_CURVES
    mov   (20,sp),d0
    cmp   0,d0
    beq   9f
    mov   d0,a0
    mov   (L_SRC,sp),a1
    mov   d3,d0
    mov   (40+FRAME,sp),d1        /* obj of 0x603bbdb6 */
    mov   (28,sp),a2
.if ENABLE_DEBUG_LOG
    call  E140_DL_TABLES,[d2,d3,a2,a3],76
.else
    call  E140_LC_TABLES,[d2,d3,a2,a3],76
.endif
    mov   a0,(CALLER_R,sp)
    add   512,a0
    mov   a0,(CALLER_G,sp)
    add   512,a0
    mov   a0,(CALLER_B,sp)
    jmp   gm_done
9:
.endif
    cmp   0,d3
    beq   gm_plain                /* no split -> point at base curve */

    /* change detection: rebuild only when source or split changed */
    mov   RAM_HDR,a0
    mov   (a0),d1
    mov   (L_SRC,sp),d0
    cmp   d0,d1
    bne   gm_build
    movhu (4,a0),d1
    cmp   d3,d1
    bne   gm_build
    /* unchanged: re-point at the existing bent buffers */
    mov   RAM_R,a0
    mov   a0,(CALLER_R,sp)
    mov   RAM_G,a0
    mov   a0,(CALLER_G,sp)
    mov   RAM_B,a0
    mov   a0,(CALLER_B,sp)
    bra   gm_done

gm_build:
    mov   d3,(L_SPLIT,sp)

    /* shadow field (low byte) */
    mov   d3,d0
    call  split_decode,[],4
    mov   d0,(L_SHC,sp)
    mov   d1,(L_SHS,sp)
    /* highlight field (high byte) */
    mov   (L_SPLIT,sp),d0
    lsr   8,d0
    call  split_decode,[],4
    mov   d0,(L_HLC,sp)
    mov   d1,(L_HLS,sp)
    /* both off (should not happen when split word != 0, but keep it safe) */
    mov   (L_SHS,sp),d0
    mov   (L_HLS,sp),d1
    or    d1,d0
    cmp   0,d0
    beq   gm_plain

    clr   d0
    mov   d0,(L_CH,sp)
gm_ch:
    /* Ks = st_k(channel, shadow colour, shadow strength) */
    mov   (L_CH,sp),d0
    mov   (L_SHC,sp),d1
    mov   (L_SHS,sp),d2
    call  st_k,[],4
    mov   d1,(L_KS,sp)
    /* Kh = st_k(channel, highlight colour, highlight strength) */
    mov   (L_CH,sp),d0
    mov   (L_HLC,sp),d1
    mov   (L_HLS,sp),d2
    call  st_k,[],4
    mov   d1,(L_KH,sp)

    /* a1 = output = RAM_R + channel*512; a0 = source */
    mov   (L_CH,sp),d0
    asl   9,d0
    mov   RAM_R,a1
    add   d0,a1
    mov   (L_SRC,sp),a0
    clr   d0
    mov   d0,(L_MAX,sp)
    mov   256,a3
gm_loop:
    movhu (a0),d0                 /* t */
    cmp   4095,d0
    bls   1f
    mov   4095,d0
1:
    mov   4095,d1
    sub   d0,d1                   /* s */
    mov   d0,d2
    mul   d1,d2                   /* t*s */
    lsr   12,d2
    mul   d1,d2                   /* (t*s>>12)*s */
    lsr   12,d2                   /* ws */
    mov   (L_KS,sp),d3
    mul   d3,d2                   /* Ks*ws */
    mov   d0,d3
    mul   d0,d3                   /* t*t */
    lsr   12,d3
    mul   d1,d3                   /* (t*t>>12)*s */
    lsr   12,d3                   /* wh */
    mov   (L_KH,sp),d1
    mul   d1,d3                   /* Kh*wh */
    add   d3,d2
    asr   8,d2                    /* (Ks*ws + Kh*wh) >> 8 */
    add   d2,d0
    bge   2f
    clr   d0
2:
    cmp   4095,d0
    ble   3f
    mov   4095,d0
3:
    mov   (L_MAX,sp),d1
    cmp   d1,d0
    bge   4f
    mov   d1,d0
4:
    mov   d0,(L_MAX,sp)
    movhu d0,(a1)
    add   2,a0
    add   2,a1
    add   -1,a3
    bne   gm_loop

    mov   (L_CH,sp),d0
    inc   d0
    mov   d0,(L_CH,sp)
    cmp   3,d0
    bne   gm_ch

    /* publish header + re-point */
    mov   RAM_HDR,a0
    mov   (L_SRC,sp),d0
    mov   d0,(a0)
    mov   (L_SPLIT,sp),d0
    movhu d0,(4,a0)
    mov   RAM_R,a0
    mov   a0,(CALLER_R,sp)
    mov   RAM_G,a0
    mov   a0,(CALLER_G,sp)
    mov   RAM_B,a0
    mov   a0,(CALLER_B,sp)
    bra   gm_done

gm_plain:
    /* Clear split word in header FIRST so future change-detection works and tests pass */
    mov   RAM_HDR,a0
    mov   (L_SRC,sp),d0
    mov   d0,(a0)
    mov   0,d1
    movhu d1,(4,a0)             /* 16-bit store like gm_build */
    /* Point R/G/B at base curve */
    mov   (L_SRC,sp),d2
    mov   d2,(CALLER_R,sp)
    mov   d2,(CALLER_G,sp)
    mov   d2,(CALLER_B,sp)

gm_done:
    mov   1,d0
    mov   d0,(32,sp)              /* tell gamma_stage the curve changed */
gm_none:
    mov   (32,sp),d0
    mov   (36,sp),d1
    mov   (40,sp),a0
    mov   (44,sp),a1
    mov   (48,sp),d2
    mov   (52,sp),d3
    mov   (56,sp),a2
    mov   (60,sp),a3
    add   FRAME,sp
    jmp   E140_GAMMA_RETURN

/* split_decode(d0 = field byte) -> d0 = colour 0..11, d1 = strength -5..5, (0,0) if off */
split_decode:
    mov   d0,d1
    and   15,d1                   /* colour */
    mov   d0,d2
    asl   24,d2
    asr   28,d2                   /* strength (sign-extended) */
    cmp   12,d1
    bcc   1f
    cmp   0,d2
    beq   1f
    cmp   -5,d2
    blt   1f
    cmp   5,d2
    bgt   1f
    mov   d1,d0
    mov   d2,d1
    ret   [],4
1:
    clr   d0
    clr   d1
    ret   [],4

/* st_k(d0 = channel, d1 = colour 0..11, d2 = strength) -> d1 = st_k[colour][channel] x strength */
st_k:
    mov   d1,a0
    add   d1,a0
    add   d1,a0                   /* colour*3 */
    add   d0,a0                   /* + channel */
    add   st_k_tbl,a0
    movbu (a0),d1
    extb  d1
    mul   d2,d1
    ret   [],4

/* split_resolve_axis(d0 = tint prop, d1 = amount prop, d2 = default byte) -> d0 = field byte.
 * Look+Look -> default; Off/Off -> 0; else (strength<<4)|colour with
 * colour = tint-2 (0..11), strength = 2*amount-3 (Low 1 / Med 3 / High 5).
 * If tint=preset (2..13) but amount=Look (0), strength would be -3 -> treat as Off (0). */
split_resolve_axis:
    cmp   0,d0
    bne   1f
    cmp   0,d1
    bne   1f
    mov   d2,d0                   /* both Look -> default */
    ret   [],4
1:
    cmp   1,d0
    beq   2f
    cmp   1,d1
    bne   3f
2:
    clr   d0                      /* Off -> 0 */
    ret   [],4
3:
    /* d0 >= 2 (preset tint), check amount */
    cmp   0,d1
    beq   2b                      /* amount=Look (0) with preset tint -> Off (invalid combo) */
    /* amount is 2..4 (Low/Med/High), compute strength = 2*amount - 3 */
    mov   d1,d2
    asl   1,d2
    add   -3,d2                   /* strength = 2*amount - 3 (1, 3, 5) */
    add   -2,d0                   /* d0 = 0..11 (preset index) */
    cmp   SPLIT_PRESET_COUNT,d0
    bcc   1f                      /* index >= count -> invalid, treat as Off */
    mov   split_tint_presets,a3
    movbu (d0,a3),d0              /* d0 = preset hue (0..11) */
    asl   4,d2
    or    d0,d2                   /* (strength<<4) | colour */
    mov   d2,d0
    ret   [],4
1:
    clr   d0                      /* out of bounds -> Off */
    ret   [],4

    .balign 4
curve_tbl:
    .long 0
    .long 0x604ef3a8             /* 1 standard */
    .long 0x604ef5a8             /* 2 auto */
    .long 0x604f53a8             /* 3 pale */
    .long 0x604ef7a8             /* 4 light */
    .long 0x604ef9a8             /* 5 pop */
    .long 0x604f57a8             /* 6 flat */
    .long 0x604f59a8             /* 7 log */

st_k_tbl:
    /* Caduceus for OM-3 v0.26 st_k: K per strength step, R G B, 12 wheel colours */
    .byte   7,   7, -57
    .byte  26,  -4, -47
    .byte  37, -12, -33
    .byte  43, -18, -18
    .byte  39, -26,  29
    .byte  17, -19,  53
    .byte -11,  -5,  56
    .byte -33,   9,  39
    .byte -43,  18,  18
    .byte -45,  24,  -5
    .byte -36,  25, -36
    .byte -13,  17, -55

split_tint_presets:
    .space SPLIT_PRESET_COUNT       /* Filled by patch.py from config e140.json ui.split_tint_presets */
