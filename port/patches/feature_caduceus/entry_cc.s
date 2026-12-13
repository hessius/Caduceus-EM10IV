/* ============================================================================
 * Caduceus E140 — Color Wheel (Color Creator) entry point
 *
 * Lives in the free Section 3 tail after the SD loader (0x605b1e40..).
 * The shared look pipeline stays in Section 1 (`core.s`); this file only:
 *   1. resolves the Color Creator Hue (prop 0xe8f1, sid 617) to a LOOKS.BIN record,
 *   2. (ENABLE_CC_TRIM, builds with feature_sec6_ext) hands the record to the
 *      Color Creator trim stage `cc_trim` in extended Sec 6 (cc_trim.s, #117), which
 *      returns a trimmed copy (Vividness / Highlight / Shadow),
 *   3. bypasses Color Creator's stock WB-wheel tint when a look is active.
 *
 * `cc_lookup` is a continuation jumped to from core `resolve_look`; it uses
 * the same 32-byte frame and returns directly to resolve_look's caller.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global cc_lookup
    .global cc_wb
    .global data_start

_start:

/* -------------------------------------------------------------------------
 * cc_lookup: continuation for Color Creator mode (0x9481 == 9).
 * On entry: a2 = P, a3 = looks buffer, d2 = n, d3 = looks_meta.
 * On return: a0 = P (or 0), a1 = rec, d0 = idx, d1 = looks_meta.
 * resolve_look only reaches here with a valid P (LOOKS.BIN loaded, i.e. after
 * the boot section loader finished), so the jump into Sec 6 needs no gate.
 * ------------------------------------------------------------------------- */
cc_lookup:
    mov   E140_PROP_HUE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    cmp   d2,d0
    bcc   cc_none                /* unsigned idx >= n -> stock fallback */
.if ENABLE_CC_TRIM
    jmp   E140_CC_TRIM           /* d0 = idx; same frame/regs */
.else
    mov   d0,d1
    asl   6,d1
    add   64,d1
    mov   a3,a1
    add   d1,a1                  /* a1 = buf + 64 + 64*idx */
    mov   a2,a0
    mov   d3,d1                  /* d1 = looks_meta, d0 = idx */
    ret   [d2,d3,a2,a3],32
.endif

cc_none:
    mov   0,a0
    ret   [d2,d3,a2,a3],32

/* -------------------------------------------------------------------------
 * Hook: cc_wb @ 0x603c2862 in wb_gain_calc.
 * Replaces 9 B: mov (4,sp),d0; cmp 9,d0; beq 0x603c286b; jmp 0x603c2c09.
 * If a Caduceus look is active, skip the stock Color Creator wheel tint.
 * ------------------------------------------------------------------------- */
cc_wb:
    mov   (4,sp),d0
    cmp   9,d0
    bne   wb_skip
    call  E140_CORE_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    bne   wb_skip
    jmp   E140_WB_CC_RUN
wb_skip:
    jmp   E140_WB_CC_SKIP

    .balign 4
data_start:
    .balign 4
