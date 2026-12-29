/* E140 (OM-D E-M10 Mark IV v1.1) SD Card LOOKS.BIN Loader & Opt-In Logger
 * Proven Section 3 tail placement: 0x605b1900 (inside 0x605b18c0..0x605b2000).
 * Hook site: 0x602d70a6 (appevent_any, every event in appevent_get loop).
 * Resume:    0x602d70ae.
 *
 * State: Heap block P (256 B aligned inside 384 B Pool 1 malloc, [0xa1f8d800, 0xa1f98440)).
 *   E140_P_HANDLE = 0x622ca682 (u16 alignment padding at OlyHfwEventManager + 174,
 *                               between u16 HLS_TID +172 and u32 +176; 0 ROM xrefs, 0 writes).
 *   P = E140_P_BASE + (handle << 7), validated by P+0 == 'E14P' and P+4 == handle.
 *
 * P Layout:
 *   +0   u32 magic ('E14P')
 *   +4   u16 handle copy
 *   +6   u8  sd_state (0 = trying, 1 = loaded, 0xff = failed)
 *   +7   u8  sd_tries (0..8)
 *   +8   u32 looks_ptr (heap buffer, 0 when none/corrupt)
 *   +12  u32 looks_meta ((n_looks & 0xffff) | (ver << 16))
 *   +16  u32 apply_count
 *   +20  u32 hsl_count
 *   +24  u32 raw_ptr (original malloc pointer)
 *   +28  u8  lg_on (0 = unchecked, 1 = DEBUG.TXT found, 2 = DEBUG.TXT absent)
 *   +29  u8  lg_sig (last logged state signature)
 *   +32  u32 lg_count (CADLOG writes this boot)
 *   +36  u32 lg_last_apply (last apply_count written to CADLOG)
 *
 * AM33 rules: NEVER emit `clr aN`; `call` clobbers `mdr`.
 */

.equ LB_MAGIC, 0x42375045    /* 'EP7B' little-endian */
.equ LB_HDR,   64
.equ LB_MIN,   128           /* v3 header + 1 look (64 + 64) */
.if ENABLE_LOOK_CURVES
.equ LB_MAX,   2880          /* v4 + curve block: 64 + 32*(64+16+8) */
.equ LB_TABLES, 1616         /* feature_look_curves table block behind the file */
.else
.equ LB_MAX,   2624          /* v4 max: header + 32*(64+16) = 64 + 2560 */
.endif
.equ SD_TRIES, 8
.equ LG_SIZE,  96

.equ P_ALLOC,        384
.equ P_SIZE,         256
.equ P_MAGIC_OFF,    0
.equ P_HCOPY,        4
.equ P_SD_STATE,     6
.equ P_SD_TRIES,     7
.equ P_LOOKS_PTR,    8
.equ P_LOOKS_META,   12
.equ P_APPLY_COUNT,  16
.equ P_HSL_COUNT,    20
.equ P_RAW,          24
.equ P_LGON,         28
.equ P_LG_SIG,       29
.equ P_LGN,          32
.equ P_LG_LAST_AP,   36

.am33_2
.text
.global _start
.global sd_hook
.global p_get
.global p_ensure
.global looks_load
.global debug_log
.global gate_exit
.global strings_start

_start:
sd_hook:
    mov  (E140_COPIED),d0
    and  0x1ff,d0
    cmp  0x1ff,d0
    bne  sd_hook_out
    mov  (E140_MEDIA_STATUS),d0
    cmp  0xf000,d0
    bne  sd_hook_out
    call p_get,[d2],8
    cmp  0,a0
    beq  sd_need_gate
    movbu (P_SD_STATE,a0),d0
    cmp  0,d0
    beq  sd_need_gate
    movbu (P_LGON,a0),d0
    cmp  2,d0
    beq  sd_hook_out
    cmp  1,d0
    bne  sd_need_gate
    mov  (P_APPLY_COUNT,a0),d0
    mov  (P_LG_LAST_AP,a0),d1
    cmp  d1,d0
    bne  sd_need_gate
    mov  (P_LGN,a0),d0
    cmp  0,d0
    beq  sd_need_gate
    movbu (P_SD_TRIES,a0),d0
    asl  1,d0
    movbu (P_SD_STATE,a0),d1
    xor  d1,d0
    and  0xff,d0
    movbu (P_LG_SIG,a0),d1
    cmp  d1,d0
    beq  sd_hook_out
sd_need_gate:
    call sd_gate,[d2,d3,a2,a3],36
sd_hook_out:
    mov  (16,sp),d0
    btst 0x02000000,d0
.if ENABLE_TRACE
    jmp  E140_TR_RAW
.else
    jmp  E140_APPEVENT_RESUME
.endif

/* =========================================================================
 * p_get: resolve and validate heap state block P -> a0 = P or 0.
 * Entered as call p_get,[d2],8 -> ret [d2],8
 * ========================================================================= */
p_get:
    movhu (E140_P_HANDLE),d0
    cmp  0,d0
    beq  pg_null
    asl  7,d0
    mov  E140_P_BASE,a0
    add  d0,a0
    mov  a0,d1
    mov  E140_P_POOL1_LO,d2
    cmp  d2,d1
    bcs  pg_null
    mov  E140_P_POOL1_HI,d2
    cmp  d2,d1
    bcc  pg_null
    mov  (P_MAGIC_OFF,a0),d0
    cmp  E140_P_MAGIC,d0
    bne  pg_null
    movhu (P_HCOPY,a0),d0
    movhu (E140_P_HANDLE),d1
    cmp  d1,d0
    bne  pg_null
    ret  [d2],8
pg_null:
    mov  0,a0
    ret  [d2],8

/* =========================================================================
 * p_ensure: get or allocate/initialize heap state block P -> a0 = P or 0.
 * Entered as call p_ensure,[d2,a2],12 -> ret [d2,a2],12
 * ========================================================================= */
p_ensure:
    call p_get,[d2],8
    cmp  0,a0
    bne  pe_ret
    mov  P_ALLOC,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  pe_ret
    mov  a0,a2               /* a2 = raw malloc ptr */
    mov  a0,d0
    add  127,d0
    and  -128,d0
    mov  d0,a0               /* a0 = 128B-aligned P */
    mov  E140_P_POOL1_LO,d1
    cmp  d1,d0
    bcs  pe_free
    mov  E140_P_POOL1_HI,d1
    cmp  d1,d0
    bcc  pe_free

    /* Zero 256 B of P */
    mov  a0,a1
    mov  P_SIZE,d1
    clr  d0
pe_zero:
    mov  d0,(a1)
    add  4,a1
    add  -4,d1
    bne  pe_zero

    /* Publish handle = (P - P_BASE) >> 7 */
    mov  a0,d0
    mov  E140_P_BASE,d1
    sub  d1,d0
    lsr  7,d0
    mov  a2,(P_RAW,a0)
    movhu d0,(P_HCOPY,a0)
    mov  E140_P_MAGIC,d1
    mov  d1,(P_MAGIC_OFF,a0)
    movhu d0,(E140_P_HANDLE)
pe_ret:
    ret  [d2,a2],12
pe_free:
    mov  a2,a0
    call E140_FREE,[],4
    mov  0,a0
    ret  [d2,a2],12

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
    cmp  0,d1
    beq  gate_exit
    btst 0x8000,d1
    bne  gate_exit
    cmp  d1,d0
    bne  gate_exit

    /* Require SD slot mounted (0xf000) */
    mov  (E140_MEDIA_STATUS),d0
    cmp  0xf000,d0
    bne  gate_exit

    /* Ensure state block P */
    call p_ensure,[d2,a2],12
    cmp  0,a0
    beq  gate_exit
    mov  a0,a3               /* a3 = P */

    /* Load LOOKS.BIN if status == 0 and tries < SD_TRIES */
    movbu (P_SD_STATE,a3),d0
    cmp  0,d0
    bne  do_debug
    movbu (P_SD_TRIES,a3),d1
    cmp  SD_TRIES,d1
    bcc  do_debug
    inc  d1
    movbu d1,(P_SD_TRIES,a3)
    mov  a3,a0
    call looks_load,[d2,d3,a2,a3],36

do_debug:
    mov  a3,a0
/* feature_usb_live / feature_selftest / feature_trace: their stub (Sec 1 ext) takes this jmp / call, runs and jumps on
   to the next target with a0 = P, so this blob does not grow (entry_cc sits right behind it at 0x605b1e40). */
.if ENABLE_USB_LIVE
.if ENABLE_CRASH_LOG
    jmp  E140_UL_PROBE
.else
    call E140_UL_PROBE,[d2,d3,a2,a3],36
.endif
.else
.if ENABLE_CRASH_LOG
.if ENABLE_SELFTEST
    jmp  E140_ST_RUN
.else
.if ENABLE_TRACE
    jmp  E140_TR_FLUSH
.else
.if ENABLE_PLAY
    jmp  E140_PL_START
.else
    jmp  E140_CL_FIRST
.endif
.endif
.endif
.else
.if ENABLE_SELFTEST
    call E140_ST_RUN,[d2,d3,a2,a3],36
.else
.if ENABLE_TRACE
    call E140_TR_FLUSH,[d2,d3,a2,a3],36
.else
.if ENABLE_PLAY
    call E140_PL_START,[d2,d3,a2,a3],36
.else
    call debug_log,[d2,d3,a2,a3],36
.endif
.endif
.endif
.endif
.endif

gate_exit:
    add  16,sp
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * looks_load(a0 = P): open C:\EM10MOD\LOOKS.BIN, validate v3/v4 + CRC32.
 * Entered as call looks_load,[d2,d3,a2,a3],36 -> ret [d2,d3,a2,a3],36
 * Local frame: add -8,sp -> (4,sp) = P; a2 = buf, a3 = FILE*, d3 = size.
 * ========================================================================= */
looks_load:
    add  -8,sp
    mov  a0,(4,sp)
    mov  0,a2
    mov  0,a3

    /* Clear pointers cleanly before attempt */
    clr  d0
    mov  d0,(P_LOOKS_PTR,a0)
    mov  d0,(P_LOOKS_META,a0)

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
    /* AGENTS.md Rule 8: bound the allocation before malloc (v4 max = 2624 B) */
    cmp  LB_MAX,d3
    bhi  lk_corrupt_close

    /* Rewind: fseek(SET, 0) */
    mov  a3,a0
    clr  d0
    mov  2,d1                /* whence 2 = SEEK_SET */
    call E140_FSEEK,[d2,d3,a2,a3],20
    cmp  0,d0
    bne  lk_corrupt_close

    /* Allocate d3 bytes from firmware heap (Pool 1/2) */
    mov  d3,d0
.if ENABLE_LOOK_CURVES
    add  LB_TABLES,d0
.endif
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
.if ENABLE_LOOK_CURVES
    mov  d3,a0                /* T+0 = 0: no tables built (d3 = file size, multiple of 8) */
    add  a2,a0
    clr  d0
    mov  d0,(a0)
.endif

    /* Valid! Publish buffer pointer + (n | (ver << 16)) + status = 1.
       looks_check bounds n to 1..32. Do NOT clamp n to 31: fs_apply's
       v4 extension offset is buf + 64 + 64*n + 16*idx, so a clamped n would
       misalign every extension record (wrong CCM) for 32-look packs. The ART
       table tops out at slot 30 and Color Creator at Hue 29, so no caller can
       reach an out-of-range slot. */
    mov  (4,sp),a0
    mov  a2,(P_LOOKS_PTR,a0)
    movhu (24,a2),d0           /* d0 = n from file (1..32) */
    movhu (4,a2),d1            /* d1 = ver from file */
    asl  16,d1
    or   d1,d0
    mov  d0,(P_LOOKS_META,a0)
.if ENABLE_BOOT_REFRESH
    jmp  E140_BL_DONE          /* feature_boot_refresh: sets sd_state, posts the CA refresh, runs this epilogue */
.else
    mov  1,d0
    movbu d0,(P_SD_STATE,a0)
    add  8,sp
    ret  [d2,d3,a2,a3],36
.endif

lk_nofile:
    /* File missing: retry next S1 until SD_TRIES exhausted, then 0xff */
    mov  (4,sp),a0
    movbu (P_SD_TRIES,a0),d0
    cmp  SD_TRIES,d0
    bcs  lk_ret
lk_mark_fail:
    mov  (4,sp),a0
    mov  0xff,d0
    movbu d0,(P_SD_STATE,a0)
lk_ret:
    add  8,sp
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

    /* n must be 1..32, payload == 64*n (v3) or 80*n (v4) */
    movhu (24,a2),d2         /* d2 = n */
    cmp  1,d2
    bcs  chk_bad
    cmp  32,d2
    bhi  chk_bad
    /* n is stored as-is (1..32); the ART table tops out at slot 30. */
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
.if ENABLE_LOOK_CURVES
    movhu (38,a2),d1         /* cur_len: 0, or 8 = curve block of 8*n B */
    mov  d1,(4,sp)
    cmp  0,d1
    beq  chk_nocur
    cmp  8,d1
    bne  chk_bad
    mov  d2,d1
    asl  3,d1
    add  d1,d0
chk_nocur:
    mov  d2,d1
    asl  6,d1                /* d1 = 64*n again */
.endif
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
.if ENABLE_LOOK_CURVES
    mov  (4,sp),d0
    cmp  0,d0
    beq  chk_main_crc
    /* curve block: 8*n B at buf + 64 + 80*n, CRC at +40 */
    mov  d2,d0
    asl  4,d0
    mov  d2,d1
    asl  6,d1
    add  d1,d0
    add  LB_HDR,d0
    mov  d0,a0
    add  a2,a0
    mov  d2,d1
    asl  3,d1
    mov  -1,d0
    call crc32_upd,[d2,d3],12
    not  d0
    mov  (40,a2),d1
    cmp  d1,d0
    bne  chk_bad
.endif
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
 * debug_log(a0 = P): opt-in one-shot DEBUG.TXT check + state-change logger.
 *   P_LGON == 2: DEBUG.TXT absent (0 fopen calls on future S1 events).
 *   P_LGON == 0: check C:\EM10MOD\DEBUG.TXT once; if absent set P_LGON = 2.
 *   P_LGON == 1: write C:\EM10MOD\CADLOG.TXT only on first write or state change.
 * ========================================================================= */
debug_log:
    add  -8,sp
    cmp  0,a0
    beq  dbg_done
    mov  a0,(4,sp)
    movbu (P_LGON,a0),d0
    cmp  2,d0
    beq  dbg_done
    cmp  1,d0
    beq  dbg_check_sig

    /* One-shot DEBUG.TXT probe */
    mov  path_debug,a0
    mov  mode_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    bne  dbg_found
    mov  (4,sp),a0
    mov  2,d0
    movbu d0,(P_LGON,a0)
    bra  dbg_done

dbg_found:
    call E140_FCLOSE,[d2,a2,a3],16
    mov  (4,sp),a0
    mov  1,d0
    movbu d0,(P_LGON,a0)

dbg_check_sig:
    mov  (4,sp),a0
    movbu (P_SD_TRIES,a0),d0
    asl  1,d0
    movbu (P_SD_STATE,a0),d1
    xor  d1,d0
    and  0xff,d0
    mov  (P_LGN,a0),d1
    cmp  0,d1
    beq  dbg_write
    movbu (P_LG_SIG,a0),d1
    cmp  d1,d0
    bne  dbg_write
    mov  (P_APPLY_COUNT,a0),d1
    mov  (P_LG_LAST_AP,a0),d2
    cmp  d2,d1
    beq  dbg_done

dbg_write:
    movbu d0,(P_LG_SIG,a0)
    mov  (P_APPLY_COUNT,a0),d0
    mov  d0,(P_LG_LAST_AP,a0)
    mov  (P_LGN,a0),d0
    inc  d0
    mov  d0,(P_LGN,a0)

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
    mov  (4,sp),a0
    movbu (P_SD_TRIES,a0),d0
    asl  8,d0
    movbu (P_SD_STATE,a0),d1
    or   d1,d0
    call dbg_hex8,[d2],8
    mov  dbg_p,a0
    call dbg_puts,[],4
    mov  (4,sp),a0
    mov  (P_LOOKS_PTR,a0),d0
    call dbg_hex8,[d2],8
    mov  dbg_n,a0
    call dbg_puts,[],4
    mov  (4,sp),a0
    mov  (P_LOOKS_META,a0),d0
    call dbg_hex8,[d2],8
    mov  dbg_a,a0
    call dbg_puts,[],4
    mov  (4,sp),a0
    mov  (P_APPLY_COUNT,a0),d0
    call dbg_hex8,[d2],8
.if ENABLE_BOOT_DIAG
    mov  dbg_d,a0
    call dbg_puts,[],4
    mov  0x61227620,d0
    mov  d0,a1
    mov  (a1),d0
    call dbg_hex8,[d2],8
    mov  0x61227624,d0
    mov  d0,a1
    mov  (a1),d0
    call dbg_hex8,[d2],8
.endif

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
    add  8,sp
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
dbg_a:
    .asciz " A="
.if ENABLE_BOOT_DIAG
dbg_d:
    .asciz " D="
.endif
.balign 4
