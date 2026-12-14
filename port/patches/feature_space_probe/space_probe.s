/* ============================================================================
 * Caduceus E140 - patch-space camera probe (diagnostic build flag --space-probe)
 *
 * Research: port/docs/space_sources.md. The build raises section_end(1) / (7)
 * (and, unless --space-probe-early, section_end(6)) and fills each probed range
 * with 4 KiB blocks: a 16-B marker {"E14X", blk, ~blk, region} at each block
 * start, 0xFF elsewhere, and in the region's first block an 8-B stub
 * `mov SP_RETn,d0 ; rets` right after the marker.
 *
 * sp_fw replaces the first fw_text_setter call (0x60d795e1) of the Setup ->
 * Firmware screen builder, so it runs each time that screen opens, then
 * jumps to the stock setter with the call's arguments and frame untouched.
 * For every region (table SP_TAB, 24 B/entry {lo, hi, stub w0, stub w1,
 * expected d0, name char}) it checks every block:
 *   first block's marker wrong            -> X  (range not loaded)
 *   any later marker / filler word wrong  -> N  (partial copy or overwritten)
 *   all intact, stub bytes match, stub run returns SP_RETn -> Y
 *   all intact but stub returns something else -> C
 * The stub is only called when its 8 bytes match exactly. Results are sticky
 * per boot (worst wins; a head that was OK and later breaks counts as N) and
 * shown on the Setup -> Firmware screen:
 *   Body label (ASCII, 0x6121bfb0, safety_step3_text's "Caduceus")  "1?7?6?"
 *   Body version (UTF-16, 0x6121bfc0, the "0.5" box)                runs 001..999
 * Status chars: '-' not probed, Y, C, N, X.
 *
 * Frame: entered by `call sp_fw,[d2,d3,a2,a3],24` (the site's own call), so
 * d2/d3/a2/a3 are saved by the call and restored by the setter's ret; d0/d1/
 * a0/a1 (setter arguments) and MDR are saved here and restored before the jmp.
 * (0,sp) stays free for the stub `calls`. No `clr aN`.
 * ============================================================================ */
    .am33_2
    .text
    .global _start
    .global sp_fw

    .equ FR, 28                     /* 4 free + d0 d1 a0 a1 mdr + hi */
_start:
sp_fw:
    add   -FR,sp
    mov   d0,(4,sp)
    mov   d1,(8,sp)
    mov   a0,(12,sp)
    mov   a1,(16,sp)
    mov   mdr,d0
    mov   d0,(20,sp)

    /* run counter: 3 decimal digits in SP_STATE+4..+6 (ones, tens, hundreds) */
    mov   SP_STATE,a2
    mov   a2,a0
    add   4,a0
    mov   3,d1
cnt_lp:
    movbu (a0),d0
    inc   d0
    cmp   10,d0
    bcs   cnt_set
    clr   d0
    movbu d0,(a0)
    inc   a0
    add   -1,d1
    bne   cnt_lp
    bra   cnt_done
cnt_set:
    movbu d0,(a0)
cnt_done:

    mov   SP_TAB,a3
    clr   d3                        /* region index */
reg_lp:
    mov   (a3),d0
    cmp   0,d0
    beq   show                      /* end of table */
    mov   d0,a1                     /* a1 = block */
    mov   (4,a3),d0
    mov   d0,(24,sp)                /* hi */
blk_lp:
    mov   (a1),d0
    cmp   SP_MAGIC,d0
    bne   blk_bad
    mov   (4,a1),d0
    cmp   a1,d0
    bne   blk_bad
    mov   (8,a1),d0
    not   d0
    cmp   a1,d0
    bne   blk_bad
    mov   a1,a0
    add   16,a0
    mov   (a3),d0
    cmp   a1,d0
    bne   blk_end
    add   8,a0                      /* first block: skip the stub */
blk_end:
    mov   a1,d2
    add   4096,d2
    mov   (24,sp),d0
    cmp   d0,d2
    bls   fl_lp
    mov   d0,d2                     /* d2 = min(blk + 4096, hi) */
fl_lp:
    cmp   d2,a0
    bcc   fl_done
    mov   (a0),d0
    inc4  a0
    cmp   -1,d0
    beq   fl_lp
    bra   blk_bad
fl_done:
    add   4096,a1
    mov   (24,sp),d0
    cmp   d0,a1
    bcs   blk_lp

    /* every block intact: check the stub bytes, then run it */
    mov   (a3),a0
    mov   (16,a0),d0
    mov   (8,a3),d1
    cmp   d1,d0
    bne   st_c
    mov   (20,a0),d0
    mov   (12,a3),d1
    cmp   d1,d0
    bne   st_c
    add   16,a0
    calls (a0)
    mov   (16,a3),d1
    cmp   d1,d0
    bne   st_c
    mov   1,d1                      /* Y */
    bra   merge
st_c:
    mov   2,d1                      /* C */
    bra   merge
blk_bad:
    mov   3,d1                      /* N */
    mov   (a3),d0
    cmp   a1,d0
    bne   merge
    mov   4,d1                      /* X: first marker missing */
merge:
    /* sticky worst; X after an earlier Y/C/N run means the head was overwritten: N */
    mov   a2,a0
    add   8,a0
    add   d3,a0
    movbu (a0),d0
    cmp   4,d1
    bne   mg_max
    cmp   0,d0
    beq   mg_max
    cmp   4,d0
    beq   mg_max
    mov   3,d1
mg_max:
    cmp   d0,d1
    bls   mg_keep
    movbu d1,(a0)
mg_keep:
    add   24,a3
    inc   d3
    bra   reg_lp

show:
    /* label: 3 x {name, status} + NUL */
    mov   SP_LABEL,a0
    mov   SP_NAMES,a1
    mov   a2,d3
    add   8,d3
    clr   d2
lb_lp:
    movbu (a1),d0
    movbu d0,(a0)
    inc   a0
    mov   d3,a3
    add   d2,a3
    movbu (a3),d0
    mov   SP_CHARS,a3
    add   d0,a3
    movbu (a3),d0
    movbu d0,(a0)
    inc   a0
    inc   a1
    inc   d2
    cmp   SP_NREG,d2
    bcs   lb_lp
    clr   d0
    movbu d0,(a0)

    /* version box: hundreds, tens, ones as UTF-16 + NUL */
    mov   SP_SFX,a0
    movbu (6,a2),d0
    add   0x30,d0
    movhu d0,(a0)
    movbu (5,a2),d0
    add   0x30,d0
    movhu d0,(2,a0)
    movbu (4,a2),d0
    add   0x30,d0
    movhu d0,(4,a0)
    clr   d0
    movhu d0,(6,a0)

    mov   (20,sp),d0
    mov   d0,mdr
    mov   (16,sp),a1
    mov   (12,sp),a0
    mov   (8,sp),d1
    mov   (4,sp),d0
    add   FR,sp
    jmp   E140_FW_TEXT_SETTER
