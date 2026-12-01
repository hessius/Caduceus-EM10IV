/* E140 (OM-D E-M10 Mark IV v1.1) SD Card LOOKS.BIN Loader & Opt-In Logger
 * Proven Section 3 tail placement: 0x605b1900 (inside 0x605b18c0..0x605b2000).
 * Hook site: 0x602d70a1 (appevent_s1_hook_site, inside 0x100/0x101 release gate).
 * Resume:    0x602d70a6.
 *
 * Verified E140 RAM slots (0 ROM xrefs, 0 runtime writes in om-emu):
 *   STATE_U16  = 0x622ca682  (OlyHfwEventManager + 174: lo=status 0/1/0xff, hi=retries)
 *   LOOKS_PTR  = 0x61fa7678  (u32 heap buffer ptr, 0 when none/corrupt)
 *   LOOKS_META = 0x61fa767c  (u32 (n_looks & 0xffff) | (ver << 16))
 *
 * AM33 rules: NEVER emit `clr aN`; `call` clobbers `mdr`.
 */

.equ LB_MAGIC, 0x42375045    /* 'EP7B' little-endian */
.equ LB_HDR,   64
.equ LB_MIN,   128           /* v3 header + 1 look (64 + 64) */
.equ LB_MAX,   2624          /* v4 max: header + 32*(64+16) = 64 + 2560 */
.equ SD_TRIES, 8
.equ LG_SIZE,  96

.am33_2
.text
.global _start
.global sd_hook
.global strings_start

_start:
sd_hook:
    call E140_REL_NOTICE,[d2,d3,a2,a3],36
    mov  (E140_COPIED),d0
    and  0x1ff,d0
    cmp  0x1ff,d0
    bne  sd_hook_out
    call sd_gate,[d2,d3,a2,a3],36
sd_hook_out:
    jmp  E140_APPEVENT_RESUME

/* =========================================================================
 * sd_gate: check HLS_TID + SD mount, load LOOKS.BIN once, run opt-in log.
 * Entered as call sd_gate,[d2,d3,a2,a3],36 -> ret [d2,d3,a2,a3],36
 * ========================================================================= */
sd_gate:
    add  -16,sp              /* local stack: (4,sp) = u16 tid */
    mov  sp,a0
    add  4,a0
    call E140_GET_TID,[a2],4
    cmp  0,d0
    bne  gate_exit
    movhu (4,sp),d0
    movhu (E140_HLS_TID),d1
    cmp  d1,d0
    bne  gate_exit

    /* Require SD slot mounted (0xf000) */
    mov  (E140_MEDIA_STATUS),d0
    cmp  0xf000,d0
    bne  gate_exit

    /* Load LOOKS.BIN if status == 0 and tries < SD_TRIES */
    movbu (E140_STATE_U16),d0
    cmp  0,d0
    bne  do_debug
    movbu (E140_STATE_U16+1),d1
    cmp  SD_TRIES,d1
    bcc  do_debug
    inc  d1
    movbu d1,(E140_STATE_U16+1)
    call looks_load,[d2,d3,a2,a3],36

do_debug:
    call debug_log,[d2,d3,a2,a3],36

gate_exit:
    add  16,sp
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * looks_load: open C:\EM10MOD\LOOKS.BIN, validate v3/v4 + CRC32, store ptr.
 * Entered as call looks_load,[d2,d3,a2,a3],36
 * Locals on stack (caller gave 36B; reuse (4..32,sp)):
 *   a2 = buffer ptr (0 if not allocated), a3 = FILE* handle, d3 = file size
 * ========================================================================= */
looks_load:
    mov  0,a2
    mov  0,a3

    /* Clear pointers cleanly before attempt */
    clr  d0
    mov  d0,(E140_LOOKS_PTR)
    mov  d0,(E140_LOOKS_META)

    /* Open C:\EM10MOD\LOOKS.BIN */
    mov  path_looks,a0
    mov  mode_rb,a1
    call E140_FOPEN,[],4
    mov  a0,a3
    cmp  0,a3
    beq  lk_nofile

    /* Size = fseek(END, 0) + ftell */
    mov  a3,a0
    clr  d0
    mov  1,d1                /* whence 1 = SEEK_END */
    call E140_FSEEK,[d2,d3,a2,a3],20
    cmp  0,d0
    bne  lk_corrupt_close

    mov  a3,a0
    call E140_FTELL,[d2,a2,a3],16
    mov  d0,d3               /* d3 = file size */
    cmp  LB_MIN,d3
    bcs  lk_corrupt_close
    cmp  LB_MAX+1,d3
    bcc  lk_corrupt_close

    /* Rewind: fseek(SET, 0) */
    mov  a3,a0
    clr  d0
    mov  2,d1                /* whence 2 = SEEK_SET */
    call E140_FSEEK,[d2,d3,a2,a3],20
    cmp  0,d0
    bne  lk_corrupt_close

    /* Allocate d3 bytes from firmware heap (Pool 1/2) */
    mov  d3,d0
    call E140_MALLOC,[],4
    mov  a0,a2
    cmp  0,a2
    beq  lk_close_fail_retry

    /* Read whole file: fread(buf, 1, size, fp) */
    mov  a2,a0
    mov  1,d0
    mov  d3,d1
    mov  a3,a1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  d0,d2               /* d2 = bytes read */

    mov  a3,a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  0,a3

    cmp  d3,d2
    bne  lk_corrupt_free

    /* Validate header + v3/v4 sizes + CRC32 */
    mov  a2,a0
    mov  d3,d0
    call looks_check,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  lk_corrupt_free

    /* Valid! Publish buffer pointer + (n | (ver << 16)) + status = 1 */
    mov  a2,(E140_LOOKS_PTR)
    movhu (24,a2),d0
    movhu (4,a2),d1
    asl  16,d1
    or   d1,d0
    mov  d0,(E140_LOOKS_META)
    mov  1,d0
    movbu d0,(E140_STATE_U16)
    ret  [d2,d3,a2,a3],36

lk_nofile:
    /* File missing: retry next S1 until SD_TRIES exhausted, then 0xff */
    movbu (E140_STATE_U16+1),d0
    cmp  SD_TRIES,d0
    bcs  lk_ret
lk_mark_fail:
    mov  0xff,d0
    movbu d0,(E140_STATE_U16)
lk_ret:
    ret  [d2,d3,a2,a3],36

lk_close_fail_retry:
    mov  a3,a0
    call E140_FCLOSE,[d2,a2,a3],16
    bra  lk_nofile

lk_corrupt_close:
    mov  a3,a0
    call E140_FCLOSE,[d2,a2,a3],16
lk_corrupt_free:
    cmp  0,a2
    beq  lk_mark_fail
    mov  a2,a0
    call E140_FREE,[],4
    bra  lk_mark_fail

/* =========================================================================
 * looks_check(a0 = buf, d0 = size) -> d0 = 0 valid, 1 invalid
 * Supports EP7B version 3 (64 + 64n) and version 4 (64 + 80n, ext_len 16).
 * ========================================================================= */
looks_check:
    mov  a0,a2
    mov  d0,d3               /* d3 = file size */

    mov  (0,a2),d0
    cmp  LB_MAGIC,d0
    bne  chk_bad
    movhu (6,a2),d0
    cmp  LB_HDR,d0
    bne  chk_bad
    movhu (26,a2),d0
    cmp  64,d0
    bne  chk_bad

    /* n must be 1..32, payload == 64*n */
    movhu (24,a2),d2         /* d2 = n */
    cmp  1,d2
    bcs  chk_bad
    cmp  33,d2
    bcc  chk_bad
    mov  d2,d1
    asl  6,d1                /* d1 = 64*n */
    mov  (12,a2),d0
    cmp  d1,d0
    bne  chk_bad

    /* Branch on version: 3 or 4 */
    movhu (4,a2),d0
    cmp  3,d0
    beq  chk_v3
    cmp  4,d0
    bne  chk_bad

    /* Version 4: ext_len == 16, file_size == 64 + 64*n + 16*n, ext CRC at +32 */
    movhu (36,a2),d0
    cmp  16,d0
    bne  chk_bad
    mov  d2,d0
    asl  4,d0                /* d0 = 16*n */
    add  d1,d0
    add  LB_HDR,d0           /* d0 = 64 + 80*n */
    cmp  d0,d3
    bne  chk_bad

    /* Verify v4 extension CRC32: data at a2 + 64 + 64*n, len = 16*n */
    mov  -1,d0
    mov  a2,a0
    add  LB_HDR,a0
    add  d1,a0
    mov  d2,d1
    asl  4,d1
    call crc32_upd,[d2,d3],12
    not  d0
    mov  (32,a2),d1
    cmp  d1,d0
    bne  chk_bad
    bra  chk_main_crc

chk_v3:
    mov  d1,d0
    add  LB_HDR,d0           /* d0 = 64 + 64*n */
    cmp  d0,d3
    bne  chk_bad

chk_main_crc:
    /* Main v3 CRC32 over bytes [0..15] then [20 .. 63 + 64*n] */
    mov  -1,d0
    mov  a2,a0
    mov  16,d1
    call crc32_upd,[d2,d3],12

    movhu (24,a2),d2
    asl  6,d2
    add  44,d2               /* (64 + 64*n) - 20 = 44 + 64*n */
    mov  d2,d1
    mov  a2,a0
    add  20,a0
    call crc32_upd,[d2,d3],12
    not  d0
    mov  (16,a2),d1
    cmp  d1,d0
    bne  chk_bad
    clr  d0
    ret  [d2,d3,a2,a3],24

chk_bad:
    mov  1,d0
    ret  [d2,d3,a2,a3],24

/* crc32_upd(d0 = running crc, a0 = ptr, d1 = len) -> d0 */
crc32_upd:
    movbu (a0),d2
    xor  d2,d0
    mov  8,d3
crc_bit:
    btst 1,d0
    beq  crc_b0
    lsr  1,d0
    xor  0xedb88320,d0
    bra  crc_b1
crc_b0:
    lsr  1,d0
crc_b1:
    add  -1,d3
    bne  crc_bit
    inc  a0
    add  -1,d1
    bne  crc32_upd
    ret  [d2,d3],12

/* =========================================================================
 * debug_log: opt-in logger. Opens C:\EM10MOD\DEBUG.TXT ("rb").
 * If absent: returns immediately (0 SD writes).
 * If present: closes trigger file and writes C:\EM10MOD\CADLOG.TXT.
 * ========================================================================= */
debug_log:
    mov  path_debug,a0
    mov  mode_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  dbg_done
    call E140_FCLOSE,[d2,a2,a3],16

    mov  LG_SIZE,d0
    call E140_MALLOC,[],4
    mov  a0,a2               /* a2 = text buffer */
    cmp  0,a2
    beq  dbg_done

    mov  a2,a3               /* a3 = write cursor */
    mov  dbg_hdr,a0
    call dbg_puts,[],4
    mov  (E140_COPIED),d0
    call dbg_hex8,[d2],8
    mov  dbg_m,a0
    call dbg_puts,[],4
    mov  (E140_MEDIA_STATUS),d0
    call dbg_hex8,[d2],8
    mov  dbg_s,a0
    call dbg_puts,[],4
    movhu (E140_STATE_U16),d0
    call dbg_hex8,[d2],8
    mov  dbg_p,a0
    call dbg_puts,[],4
    mov  (E140_LOOKS_PTR),d0
    call dbg_hex8,[d2],8
    mov  dbg_n,a0
    call dbg_puts,[],4
    mov  (E140_LOOKS_META),d0
    call dbg_hex8,[d2],8

    mov  a2,a0
    add  LG_SIZE-2,a0
dbg_pad:
    cmp  a0,a3
    bcc  dbg_eol
    mov  32,d0
    movbu d0,(a3)
    inc  a3
    bra  dbg_pad
dbg_eol:
    mov  13,d0
    movbu d0,(a3)
    inc  a3
    mov  10,d0
    movbu d0,(a3)

    mov  path_cadlog,a0
    mov  mode_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  dbg_free
    mov  a0,a3               /* a3 = FILE* */
    mov  a2,a0
    mov  1,d0
    mov  LG_SIZE,d1
    mov  a3,a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  a3,a0
    call E140_FCLOSE,[d2,a2,a3],16

dbg_free:
    mov  a2,a0
    call E140_FREE,[],4
dbg_done:
    ret  [d2,d3,a2,a3],36

/* dbg_puts(a0 = asciz src, a3 = dst cursor -> advances a3) */
dbg_puts:
    movbu (a0),d0
    cmp  0,d0
    beq  1f
    movbu d0,(a3)
    inc  a0
    inc  a3
    bra  dbg_puts
1:
    ret  [],4

/* dbg_hex8(d0 = u32 val, a3 = dst cursor -> advances a3 by 8) */
dbg_hex8:
    mov  8,d2
    mov  d0,d1
1:
    mov  d1,d0
    lsr  28,d0
    cmp  10,d0
    bcs  2f
    add  55,d0               /* 'A'-10 = 55 */
    bra  3f
2:
    add  48,d0               /* '0' = 48 */
3:
    movbu d0,(a3)
    inc  a3
    asl  4,d1
    add  -1,d2
    bne  1b
    ret  [d2],8

/* =========================================================================
 * Read-only ASCII paths & strings (placed strictly after code)
 * ========================================================================= */
.balign 4
strings_start:
path_looks:
    .asciz "C:\\EM10MOD\\LOOKS.BIN"
path_debug:
    .asciz "C:\\EM10MOD\\DEBUG.TXT"
path_cadlog:
    .asciz "C:\\EM10MOD\\CADLOG.TXT"
mode_rb:
    .asciz "rb"
mode_wb:
    .asciz "wb"
dbg_hdr:
    .asciz "E140 C="
dbg_m:
    .asciz " M="
dbg_s:
    .asciz " S="
dbg_p:
    .asciz " P="
dbg_n:
    .asciz " N="
.balign 4
