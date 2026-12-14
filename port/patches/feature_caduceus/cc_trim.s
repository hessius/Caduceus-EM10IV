/* ============================================================================
 * Caduceus E140 — Color Creator per-shot trims (#117 Phase 2), extended Sec 6.
 *
 * Applies the Color Creator controls to a 64-byte copy of the selected look:
 *   Vividness (prop 0xe909, sid 618, -4..+3) -> +v on every saturation sector
 *   Highlight (prop 0x3719, sid 383, -7..+7) -> Whites trim (round(v*5/7))
 *   Shadow    (prop 0x3739, sid 384, -7..+7) -> Blacks trim (round(v*5/7))
 * The copy is always in the canonical tone_flag = 1 form (B/W/H/M/S + saturation
 * nibbles), so the trims work for raw-saturation (v3 style) records too.
 *
 * The copy lives at E140_CC_REC (64 B). With all three dials neutral (#115) no copy is
 * made: the LOOKS.BIN record itself is returned, exactly as in the camera-tested minimal
 * CC build. Consumers that must know "this is a Color Creator look" (gamma: ignore the ART
 * split sliders; sharp_off: ART-only) test picture mode 9, not this pointer. Every byte
 * is written once with its final value, so the live-view and capture tasks can
 * rebuild it concurrently from the same props without a reader ever seeing a
 * half-trimmed value. Out-of-range prop values count as 0 (no trim).
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global cc_trim
    .global data_start

    .macro CLAMP5 r
    cmp   5,\r
    ble   91f
    mov   5,\r
91:
    cmp   -5,\r
    bge   92f
    mov   -5,\r
92:
    .endm

_start:

/* -------------------------------------------------------------------------
 * cc_trim: continuation of entry_cc cc_lookup (itself resolve_look's continuation).
 * On entry: d0 = idx (< n), a2 = P, a3 = looks buffer, d2 = n, d3 = looks_meta.
 * Frame (resolve_look's 32 B): (0) ret, (4) idx, (8) vividness, (12) highlight.
 * On return: a0 = P (or 0), a1 = E140_CC_REC (any dial trims) or the LOOKS.BIN record
 * (all dials neutral), d0 = idx, d1 = looks_meta.
 * ------------------------------------------------------------------------- */
cc_trim:
    mov   d0,(4,sp)

    mov   E140_PROP_VIVID_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(8,sp)
    mov   E140_PROP_HIGHLIGHT_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,(12,sp)
    mov   E140_PROP_SHADOW_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d0,a0                  /* a0 = shadow */

    mov   (4,sp),d1
    asl   6,d1
    add   64,d1
    mov   a3,a1
    add   d1,a1                  /* a1 = buf + 64 + 64*idx */

    /* #115: neutral dials (each value 0 or outside its range, i.e. no trim) -> hand back the
       LOOKS.BIN record itself, so the capture runs the camera-tested minimal-CC data path
       with no cc_rec copy. Vividness -4..3 non-zero, or Highlight/Shadow -7..7 non-zero, trims. */
    mov   (8,sp),d0
    cmp   0,d0
    beq   1f
    add   4,d0
    cmp   8,d0
    bcs   ct_trim
1:
    mov   (12,sp),d0
    cmp   0,d0
    beq   2f
    add   7,d0
    cmp   15,d0
    bcs   ct_trim
2:
    mov   a0,d0
    cmp   0,d0
    beq   ct_plain
    add   7,d0
    cmp   15,d0
    bcs   ct_trim
ct_plain:
    mov   (4,sp),d0              /* d0 = idx, a1 = LOOKS.BIN record */
    mov   a2,a0
    mov   d3,d1                  /* d1 = looks_meta */
    ret   [d2,d3,a2,a3],32

ct_trim:
    mov   (8,sp),d0              /* d0 = vividness */
    mov   (12,sp),d1             /* d1 = highlight */
    call  cc_build,[d2,d3,a2,a3],24

    mov   E140_CC_REC,a1
    mov   (4,sp),d0              /* d0 = idx */
    mov   a2,a0
    mov   d3,d1                  /* d1 = looks_meta */
    ret   [d2,d3,a2,a3],32

/* -------------------------------------------------------------------------
 * cc_build(a1 = src rec, d0 = vividness, d1 = highlight, a0 = shadow)
 * Writes the trimmed canonical copy to E140_CC_REC. Frame: (4) sat mode.
 * Out-of-range prop values count as 0 (no trim).
 * ------------------------------------------------------------------------- */
cc_build:
    mov   d0,d2                  /* d2 = vividness -4..3 */
    cmp   -4,d2
    blt   1f
    cmp   3,d2
    ble   2f
1:
    clr   d2
2:
    mov   cc_tone_map,a2
    add   7,d1
    cmp   15,d1
    bcs   3f
    mov   7,d1                   /* invalid highlight -> map[7] = 0 */
3:
    movbu (d1,a2),d3
    extb  d3                     /* d3 = Whites trim */
    mov   a0,d0
    add   7,d0
    cmp   15,d0
    bcs   4f
    mov   7,d0
4:
    movbu (d0,a2),d1
    extb  d1                     /* d1 = Blacks trim */
    mov   E140_CC_REC,a2         /* a2 = dst */

    /* Tone: B/W (+trims), H/M/S */
    movbu (32,a1),d0
    cmp   1,d0
    bne   cb_tone_raw
    movbu (33,a1),d0
    extb  d0
    add   d1,d0
    CLAMP5 d0
    movbu d0,(33,a2)
    movbu (34,a1),d0
    extb  d0
    add   d3,d0
    CLAMP5 d0
    movbu d0,(34,a2)
    movbu (35,a1),d0
    movbu d0,(35,a2)
    movbu (36,a1),d0
    movbu d0,(36,a2)
    movbu (37,a1),d0
    movbu d0,(37,a2)
    movbu (44,a1),d0
    cmp   1,d0
    beq   5f
    mov   2,d0                   /* tone look without nibble saturation -> zero sat */
    bra   6f
5:
    mov   1,d0                   /* nibble saturation */
    bra   6f
cb_tone_raw:
    movbu d1,(33,a2)
    movbu d3,(34,a2)
    clr   d0
    movbu d0,(35,a2)
    movbu d0,(36,a2)
    movbu d0,(37,a2)             /* d0 = 0: raw s8 saturation at +33..44 */
6:
    mov   d0,(4,sp)              /* sat mode 0 raw / 1 nibble / 2 zero */

    /* Saturation: sat'[k] = clamp5(sat[k] + vividness), packed as nibbles */
    clr   d1                     /* k = 0..11 */
cb_sat:
    mov   (4,sp),d0
    cmp   1,d0
    beq   cb_nib
    cmp   0,d0
    bne   cb_zero
    mov   d1,d0
    add   33,d0
    movbu (d0,a1),d0
    extb  d0
    bra   cb_got
cb_nib:
    mov   d1,d0
    lsr   1,d0
    add   38,d0
    movbu (d0,a1),d0
    btst  1,d1
    beq   7f
    lsr   4,d0
7:
    asl   28,d0
    asr   28,d0
    bra   cb_got
cb_zero:
    clr   d0
cb_got:
    add   d2,d0
    CLAMP5 d0
    and   15,d0
    btst  1,d1
    bne   cb_odd
    mov   d0,d3                  /* low nibble (even k) */
    bra   cb_next
cb_odd:
    asl   4,d0
    or    d3,d0
    mov   d1,d3
    lsr   1,d3
    add   38,d3
    movbu d0,(d3,a2)             /* dst[38 + k/2] */
cb_next:
    inc   d1
    cmp   12,d1
    bne   cb_sat

    mov   1,d0
    movbu d0,(32,a2)             /* tone_flag */
    movbu d0,(44,a2)             /* sat_mark */

    /* Verbatim: +0..31 (hue/light/grain/wb/effect/flags) and +45..63 */
    clr   d1
cb_copy:
    movbu (d1,a1),d0
    movbu d0,(d1,a2)
    inc   d1
    cmp   32,d1
    bne   8f
    mov   45,d1
8:
    cmp   64,d1
    bne   cb_copy
    ret   [d2,d3,a2,a3],24

/* -------------------------------------------------------------------------
 * resolve_art_look: resolve_look for the ART-only image passes (grain, halation,
 * CPU halo, grain select). Same call frame and return contract as core
 * resolve_look (callers: call resolve_art_look,[d2,d3,a2,a3],32; a0 = P or 0,
 * a1 = rec). In Color Creator (0x9481 == 9) it returns "no look", whatever the
 * job key, so those passes see a CC capture exactly as one with no look active.
 *
 * Why (#115, camera bisection 2026-12-13, phase4 §17/§18): base + feature_grain
 * alone freezes a CC look RAW+JPEG capture although every grain gate requires job
 * key 2 (#117). analysis/guess: the RAW flow runs a sub-job with key 2 (stock
 * effect_key_map emits {0,0,2} at 0x6035711f), so the key gate is not a CC test,
 * and the CC look's grain forced the Grainy Film II work-list onto a job with no
 * grain texture. A CC capture with no look active is camera-tested OK in the same
 * builds, so "no look" puts these passes on a camera-tested path.
 * Built with the CC entry + Sec 6 extension only (ART-only builds keep plain
 * resolve_look: no bytes change). Callers must be section-gated (section_gate
 * "cc_entry"): this is Sec 6 extension code.
 * ------------------------------------------------------------------------- */
    .global resolve_art_look
resolve_art_look:
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   9,d0
    beq   ral_none
    jmp   E140_CORE_RESOLVE_LOOK    /* same frame: resolve_look returns to our caller */
ral_none:
    mov   0,a0
    ret   [d2,d3,a2,a3],32

    .balign 4
data_start:
/* Highlight / Shadow -7..+7 -> Whites / Blacks trim -5..+5 (round(v * 5 / 7)) */
cc_tone_map:
    .byte -5, -4, -4, -3, -2, -1, -1, 0, 1, 1, 2, 3, 4, 4, 5
    .balign 4
