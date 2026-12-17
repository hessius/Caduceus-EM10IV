/* ============================================================================
 * Caduceus E140 - electronic-readout camera probe (#123, diagnostic build flag --rs-probe)
 *
 * Research: port/docs/hybrid_shutter_research.md (H2). The still-release prep
 * (0x602ac09c..) decides the per-capture electronic/rolling readout flag rs_flg
 * (0x6223d972) with one call:
 *     602ac1bb  mov (a1),d0              ; d0 = flags (72,*(0x6223d2d4))
 *     602ac1bc  mov 0x6223d2dc,a0        ; a0 = shooting state S
 *     602ac1c2  call 0x602b6200,[],8     ; dd 3e a0 00 00 00 08  <-- site (7 B)
 *     602ac1c9  movbu d0,(0x6223d972)    ; rs_flg
 * 0x602b6200 reads only d0/a0 and returns d0 (retf, changes nothing else).
 *
 * rs_e (reached by jmp through the section gate, so d0/a0 still hold the call's
 * arguments): run the stock decision; if it says mechanical (0) and EVERY probe
 * condition holds, return 1 instead:
 *   shutter_mode (0x6223daaa) != 2      not silent (silent decides by itself)
 *   continue_mode (0x6223d97d) == 0     single frame
 *   stb_onoff (0x6223d986) == 0         strobe off
 *   fpn_flg (0x6223d95e) == 0           no dark-frame NR (stock silent's own rule)
 *   capture Tv (6,(60,*(0x6223d2d4))) == RS_TV (3072 = 1/4000)
 *   sid 24 (key 0xc011) == RS_MODE (6 = M, emulator-only mapping)
 * Everything else returns the stock value. Resume 0x602ac1c9 with a0 = S.
 *
 * Clobbers d0 (result), d1, a0 (restored to S), a1 and MDR. After the site
 * a0 is reloaded at 0x602ac1cf, d1 at 0x602ac1db; a1 is not read before the
 * next call (0x602ac24d); MDR is dead (the site itself is a call). d2/d3/a2/a3
 * untouched (prop_getter saves d2/d3 by its own frame). No RAM.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global rs_e

_start:
rs_e:
    call  E140_RS_DECIDE,[],8      /* stock decision, same frame as the site */
    cmp   0,d0
    bne   rs_out                   /* stock already electronic: keep */
    movbu (E140_SHUTTER_MODE),d1
    cmp   2,d1
    beq   rs_out
    movbu (E140_CONT_MODE),d1
    cmp   0,d1
    bne   rs_out
    movbu (E140_STB_ONOFF),d1
    cmp   0,d1
    bne   rs_out
    movhu (E140_FPN_FLG),d1
    cmp   0,d1
    bne   rs_out
    mov   (E140_CTX_PTR),a0
    mov   (60,a0),a0
    movhu (6,a0),d1
    cmp   RS_TV,d1
    bne   rs_out
    mov   E140_MODE_KEY,d0         /* sid 24 shooting mode */
    mov   0,a0
    clr   d1
    call  E140_PROP_GETTER,[d2,d3],12
    extbu d0
    cmp   RS_MODE,d0
    bne   rs_zero
    mov   1,d0                     /* probe: electronic readout */
    bra   rs_out
rs_zero:
    clr   d0
rs_out:
    mov   E140_STATE,a0
    jmp   E140_RS_RESUME
