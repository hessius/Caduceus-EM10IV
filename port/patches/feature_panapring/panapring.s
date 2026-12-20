/* ============================================================================
 * Caduceus-EM10IV (E140 v1.1) - Panasonic Aperture Ring Support
 *
 * Clean port of E1409999_panapring.BIN placed strictly inside the proven
 * loaded Section 1 tail (0x60210480..0x602107d4, zero inter-section gaps,
 * zero section-gate overhead since Sec 1 loads first).
 *
 * Section 1 hooks (8 sites @ 0x601f....):
 *   - 0x601f3e68 (8 B): Clear panapring state magic/valid on lens table init.
 *   - 0x601f5b93 (6 B): Decode 2-byte Panasonic aperture-ring SSC field when
 *     bit 0 is present in the status payload; update ring_av/ring_mode/valid.
 *   - 0x601fc320 (7 B): Set TX bit 0 request on SSC commands E/T/K/X/Z when a
 *     Panasonic aperture-ring lens is attached (unless disabled by short RX).
 *   - 0x601fc6c0/72a/766/7b0/7fc (7 B each): Validate extended RX length (+2 B)
 *     across commands E, K (extra=0) and T, X, Z (extra=2); fall back cleanly by
 *     stripping bit 0 and locking ring_mode=2 if lens returns stock length, or
 *     clear valid and exit via stock 25863 error path on truncated RX.
 *
 * Section 2 hook (1 site @ 0x60435af0):
 *   - 0x60435af0 (7 B): Wraps prop_getter(0x80ca) inside AE Av getter
 *     0x60435ae3. In Mode A (2), M (4), or Custom C1..C4 (53..56) with A/M
 *     submode (4/6), overrides returned Av with PANA_STATE.ring_av when valid
 *     and not at the 'A' stop (0x8000).
 *
 * Symbols resolved by linker (--defsym): PANA_STATE, E140 stock helpers, and
 * hook resume/exit targets. Never uses `clr aN` or 0xf9/0xfb extended forms.
 * ============================================================================ */

    .equ LENS_CTX_PTR,      0xA271CAC4
    .equ LENS_INFO_HI,      0x621D00BE
    .equ LENS_INFO_LO,      0x621D00C0
    .equ LENS_MAKER_ADDR,   0xA2726BB6
    .equ PANA_MAGIC,        0x52494E47

    /* Offsets in 16-byte uncached PANA_STATE struct (0xA2682CC8) */
    .equ OFF_MAGIC,         0
    .equ OFF_LENS_ID,       4
    .equ OFF_RING_AV,       8
    .equ OFF_RING_MODE,     10
    .equ OFF_VALID,         12

    .text
    .global _start
    .global pana_init_clr_hook
    .global pana_pkt_parse_hook
    .global pana_cmd_tx_hook
    .global pana_rx_E_hook
    .global pana_rx_T_hook
    .global pana_rx_K_hook
    .global pana_rx_X_hook
    .global pana_rx_Z_hook
    .global pana_av_hook
    .global pana_check_lens_raw
    .global pana_check_lens
    .global pana_get_av
    .global pana_sec1_end
    .global pana_av_end

_start:

/* ----------------------------------------------------------------------------
 * Hook 1: 0x601f3e68 (8 B) — clear magic & valid on lens info init
 * ---------------------------------------------------------------------------- */
pana_init_clr_hook:
    add   -8,sp
    mov   a0,(0,sp)
    mov   PANA_STATE,a0
    clr   d0
    mov   d0,(OFF_MAGIC,a0)
    mov   d0,(OFF_VALID,a0)
    mov   (0,sp),a0
    add   8,sp
    mov   73,d0
    movhu d0,(0x621D00BC)
    jmp   RESUME_INIT_CLR

/* ----------------------------------------------------------------------------
 * Hook 2: 0x601f5b93 (6 B) — decode 2-byte SSC aperture-ring field when bit 0
 * is set in d2, then restore regs and resume stock bit-1 parse.
 * ---------------------------------------------------------------------------- */
pana_pkt_parse_hook:
    add   -40,sp
    mov   d0,(8,sp)
    mov   d1,(12,sp)
    mov   d2,(16,sp)
    mov   d3,(20,sp)
    mov   a0,(24,sp)
    mov   a1,(28,sp)
    mov   a2,(32,sp)
    mov   a3,(36,sp)

    btst  1,d2
    beq   .Lpp_done

    mov   a3,a0
    call  SSC_DECODE_U16,[],0
    mov   d0,(4,sp)                 /* raw ring Av word */
    call  pana_check_lens,[],4
    cmp   0,d0
    beq   .Lpp_advance

    mov   PANA_STATE,a0
    mov   (4,sp),d0
    exthu d0
    cmp   0x8000,d0
    bne   .Lpp_numeric
    mov   1,d1
    movhu d1,(OFF_RING_MODE,a0)
    clr   d1
    mov   d1,(OFF_VALID,a0)
    movhu d0,(OFF_RING_AV,a0)
    bra   .Lpp_advance

.Lpp_numeric:
    cmp   0,d0
    blt   .Lpp_invalid
    cmp   4096,d0
    bgt   .Lpp_invalid
    movhu (OFF_RING_MODE,a0),d1
    cmp   1,d1
    bne   .Lpp_invalid
    movhu d0,(OFF_RING_AV,a0)
    mov   1,d1
    mov   d1,(OFF_VALID,a0)
    bra   .Lpp_advance

.Lpp_invalid:
    clr   d1
    mov   d1,(OFF_VALID,a0)

.Lpp_advance:
    mov   (36,sp),d0                /* bump saved a3 by +2 past ring field */
    add   2,d0
    mov   d0,(36,sp)

.Lpp_done:
    mov   (8,sp),d0
    mov   (12,sp),d1
    mov   (16,sp),d2
    mov   (20,sp),d3
    mov   (24,sp),a0
    mov   (28,sp),a1
    mov   (32,sp),a2
    mov   (36,sp),a3
    add   40,sp
    extbu d2
    mov   d2,(16,sp)
    btst  2,d2
    jmp   RESUME_PKT_PARSE

/* ----------------------------------------------------------------------------
 * Hook 3: 0x601fc320 (7 B) — set TX flag bit 0 on SSC cmds E/T/K/X/Z
 * ---------------------------------------------------------------------------- */
pana_cmd_tx_hook:
    asr   8,d0                      /* displaced stock insns */
    mov   d1,a0
    movbu d0,(a0)

    add   -40,sp
    mov   d0,(8,sp)
    mov   d1,(12,sp)
    mov   d2,(16,sp)
    mov   d3,(20,sp)
    mov   a0,(24,sp)
    mov   a1,(28,sp)
    mov   a2,(32,sp)
    mov   a3,(36,sp)

    mov   (56,sp),a0                /* *(16, sp_outer) = cmd descriptor */
    movhu (a0),d0
    cmp   69,d0                     /* 'E' */
    beq   .Ltx_match
    cmp   84,d0                     /* 'T' */
    beq   .Ltx_match
    cmp   75,d0                     /* 'K' */
    beq   .Ltx_match
    cmp   88,d0                     /* 'X' */
    beq   .Ltx_match
    cmp   90,d0                     /* 'Z' */
    bne   .Ltx_done

.Ltx_match:
    call  pana_check_lens,[],4
    cmp   0,d0
    beq   .Ltx_done
    mov   PANA_STATE,a0
    movhu (OFF_RING_MODE,a0),d0
    cmp   2,d0
    beq   .Ltx_done
    mov   (24,sp),a0                /* saved a0 = TX flags byte ptr */
    movbu (a0),d0
    or    1,d0
    movbu d0,(a0)

.Ltx_done:
    mov   (8,sp),d0
    mov   (12,sp),d1
    mov   (16,sp),d2
    mov   (20,sp),d3
    mov   (24,sp),a0
    mov   (28,sp),a1
    mov   (32,sp),a2
    mov   (36,sp),a3
    add   40,sp
    jmp   RESUME_CMD_TX

/* ----------------------------------------------------------------------------
 * Hooks 4..8: Compact RX length stubs + shared pana_rx_common handler
 *   E (0x601fc6c0, extra=0), K (0x601fc766, extra=0, a3),
 *   T (0x601fc72a, extra=2), X (0x601fc7b0, extra=2), Z (0x601fc7fc, extra=2)
 * ---------------------------------------------------------------------------- */
pana_rx_E_hook:
    call  pana_rx_check_0,[],4
    mov   (24,sp),a2
    exthu d2
    add   20,a2
    movbu (a2),d0
    jmp   RESUME_RX_E

pana_rx_K_hook:
    call  pana_rx_check_0,[],4
    mov   (24,sp),a3
    exthu d2
    add   20,a3
    movbu (a3),d0
    jmp   RESUME_RX_K

pana_rx_T_hook:
    call  pana_rx_check_2,[],4
    mov   (24,sp),a2
    exthu d2
    add   20,a2
    movbu (a2),d0
    jmp   RESUME_RX_T

pana_rx_X_hook:
    call  pana_rx_check_2,[],4
    mov   (24,sp),a2
    exthu d2
    add   20,a2
    movbu (a2),d0
    jmp   RESUME_RX_X

pana_rx_Z_hook:
    call  pana_rx_check_2,[],4
    mov   (24,sp),a2
    exthu d2
    add   20,a2
    movbu (a2),d0
    jmp   RESUME_RX_Z

/* Shared RX length checker; enters with call ..., [], 4 (sp_outer = sp + 4).
 * Frame size = 40 B (total sp_outer = sp + 44, so (24, sp_outer) = (68, sp)). */
pana_rx_check_0:
    add   -40,sp
    mov   d3,(20,sp)
    clr   d3
    bra   .Lrx_save
pana_rx_check_2:
    add   -40,sp
    mov   d3,(20,sp)
    mov   2,d3
.Lrx_save:
    mov   d0,(8,sp)
    mov   d1,(12,sp)
    mov   d2,(16,sp)
    mov   a0,(24,sp)
    mov   a1,(28,sp)
    mov   a2,(32,sp)
    mov   a3,(36,sp)

    mov   (68,sp),a0                /* *(24, sp_outer) = cmd ctx */
    movbu (21,a0),d0
    btst  1,d0
    beq   .Lrx_ok_lens

    movbu (20,a0),d1
    cmp   0,d1
    bne   .Lrx_naf_ok
    mov   1,d1
.Lrx_naf_ok:
    add   d1,d1
    add   14,d1
    add   d3,d1                     /* d1 = n_af*2 + 14 + extra */
    btst  2,d0
    beq   .Lrx_nb2
    add   16,d1
.Lrx_nb2:
    btst  8,d0
    beq   .Lrx_nb8
    add   4,d1
.Lrx_nb8:
    btst  128,d0
    beq   .Lrx_nb128
    add   1,d1
.Lrx_nb128:
    btst  16,d0
    beq   .Lrx_nb16
    add   1,d1
.Lrx_nb16:
    btst  32,d0
    beq   .Lrx_nb32
    add   5,d1
.Lrx_nb32:
    movhu (24,a0),d0                /* received length */
    cmp   d1,d0
    bge   .Lrx_ok_lens
    add   -2,d1
    cmp   d1,d0
    bne   .Lrx_short_fail

    /* Stock length returned (rx == d1 - 2): strip bit 0 and disable polling */
    movbu (21,a0),d0
    and   254,d0
    movbu d0,(21,a0)
    call  pana_check_lens,[],4
    cmp   0,d0
    beq   .Lrx_ret
    mov   PANA_STATE,a0
    clr   d0
    mov   d0,(OFF_VALID,a0)
    mov   2,d0
    movhu d0,(OFF_RING_MODE,a0)
    bra   .Lrx_ret

.Lrx_ok_lens:
    call  pana_check_lens,[],4
.Lrx_ret:
    mov   (8,sp),d0
    mov   (12,sp),d1
    mov   (16,sp),d2
    mov   (20,sp),d3
    mov   (24,sp),a0
    mov   (28,sp),a1
    mov   (32,sp),a2
    mov   (36,sp),a3
    add   40,sp
    ret   [],4

.Lrx_short_fail:
    call  pana_check_lens,[],4
    cmp   0,d0
    beq   .Lrx_bail
    mov   PANA_STATE,a0
    clr   d0
    mov   d0,(OFF_VALID,a0)
.Lrx_bail:
    mov   (8,sp),d0
    mov   (12,sp),d1
    mov   (16,sp),d2
    mov   (20,sp),d3
    mov   (24,sp),a0
    mov   (28,sp),a1
    mov   (32,sp),a2
    mov   (36,sp),a3
    add   44,sp                     /* discard stub return address -> back at sp_outer */
    mov   25863,d0
    mov   d0,d2
    mov   (24,sp),a0
    jmp   RX_ERR_EXIT

/* ----------------------------------------------------------------------------
 * Shared helper: validate live Panasonic aperture-ring lens pointer & ID.
 * Returns d0 = 1 if valid (non-zero lens info + maker==1 + flag bit 7 set);
 * also sets d1 = packed (maker_lo | model_hi<<16). Clobbers d0, d1, a0.
 * ---------------------------------------------------------------------------- */
pana_check_lens_raw:
    mov   (LENS_CTX_PTR),a0
    cmp   0,a0
    beq   .Lclr_no
    mov   a0,d0
    and   3,d0
    bne   .Lclr_no
    cmp   0xA2000000,a0
    bcs   .Lclr_no
    cmp   0xA3FFFBB6,a0
    bhi   .Lclr_no
    movbu (1088,a0),d0
    btst  0x80,d0
    beq   .Lclr_no
    movhu (1092,a0),d0
    movhu (LENS_INFO_HI),d1
    cmp   d1,d0
    bne   .Lclr_no
    movhu (1094,a0),d0
    movhu (LENS_INFO_LO),d1
    cmp   d1,d0
    bne   .Lclr_no
    movbu (LENS_MAKER_ADDR),d0
    cmp   1,d0
    bne   .Lclr_no
    movhu (LENS_INFO_HI),d1
    movhu (LENS_INFO_LO),d0
    asl   16,d0
    or    d0,d1
    mov   d1,d0
    exthu d0
    cmp   0,d0
    beq   .Lclr_no
    mov   1,d0
    ret   [],4
.Lclr_no:
    clr   d0
    ret   [],4

/* Ensure PANA_STATE is initialized for the active Panasonic lens ID (d0 = 1/0) */
pana_check_lens:
    call  pana_check_lens_raw,[],4
    cmp   0,d0
    beq   .Lcl_done
    mov   PANA_STATE,a0
    mov   (OFF_MAGIC,a0),d0
    cmp   PANA_MAGIC,d0
    bne   .Lcl_reset
    mov   (OFF_LENS_ID,a0),d0
    cmp   d1,d0
    beq   .Lcl_ok
.Lcl_reset:
    clr   d0
    mov   d0,(OFF_VALID,a0)
    mov   d1,(OFF_LENS_ID,a0)
    mov   PANA_MAGIC,d0
    mov   d0,(OFF_MAGIC,a0)
    mov   1,d0
    movhu d0,(OFF_RING_MODE,a0)
.Lcl_ok:
    mov   1,d0
.Lcl_done:
    ret   [],4

pana_sec1_end:

/* ----------------------------------------------------------------------------
 * Hook 9 (.text_av): 0x60435af0 (7 B) — AE prop_getter(0x80ca) Av override
 * Placed in Sec 6 ext reloc (gated via section_gate.py) or Sec 1 tail.
 * ---------------------------------------------------------------------------- */
    .section .text_av,"ax",@progbits
pana_av_hook:
    call  PROP_GET,[d2,d3],12
    add   -40,sp
    mov   d0,(8,sp)
    mov   d1,(12,sp)
    mov   d2,(16,sp)
    mov   d3,(20,sp)
    mov   a0,(24,sp)
    mov   a1,(28,sp)
    mov   a2,(32,sp)
    mov   a3,(36,sp)

    call  pana_get_av,[],4
    cmp   0x8000,d0
    beq   .Lav_ret
    mov   d0,(8,sp)

.Lav_ret:
    mov   (8,sp),d0
    mov   (12,sp),d1
    mov   (16,sp),d2
    mov   (20,sp),d3
    mov   (24,sp),a0
    mov   (28,sp),a1
    mov   (32,sp),a2
    mov   (36,sp),a3
    add   40,sp
    jmp   RESUME_AV

/* Returns ring Av in d0 if active in A/M/C(A/M) mode and != 'A' stop, else 0x8000 */
pana_get_av:
    call  pana_check_lens_raw,[],4
    cmp   0,d0
    beq   .Lga_none_direct
    add   -8,sp
    mov   d1,(4,sp)
    /* Check shooting mode: A (2), M (4), or Custom C1..C4 (53..56) submode A(4)/M(6) */
    call  MODE_GET,[d2],8
    cmp   2,d0
    beq   .Lga_mode_ok
    cmp   4,d0
    beq   .Lga_mode_ok
    cmp   53,d0
    bcs   .Lga_none
    cmp   56,d0
    bhi   .Lga_none
    call  SUBMODE_GET,[],4
    cmp   4,d0
    beq   .Lga_mode_ok
    cmp   6,d0
    bne   .Lga_none
.Lga_mode_ok:
    mov   PANA_STATE,a0
    mov   (OFF_MAGIC,a0),d0
    cmp   PANA_MAGIC,d0
    bne   .Lga_none
    mov   (4,sp),d1
    mov   (OFF_LENS_ID,a0),d0
    cmp   d1,d0
    bne   .Lga_none
    mov   (OFF_VALID,a0),d0
    cmp   1,d0
    bne   .Lga_none
    clr   d0
    call  LENS_GET_SLOT0,[d2],8
    cmp   0,a0
    beq   .Lga_none
    mov   PANA_STATE,a0
    movhu (OFF_RING_AV,a0),d0
    add   8,sp
    ret   [],4
.Lga_none:
    add   8,sp
.Lga_none_direct:
    mov   0x8000,d0
    ret   [],4

pana_av_end:
