/* On-camera event & CA-state tracer -> C:\EM10MOD\TRACE.TXT (Phase 2, --trace).
 *
 * Lives in the Section 1 extension: READ-ONLY at run time. All mutable state lives in:
 *   - .bss pointer/flags at 0xa2682ce0..0xa2682ce5 (cleared to 0 at every boot by stock hw_fill_zero):
 *       +0 (0xa2682ce0) u32 TR_PTR   = heap TR block pointer (0 = not armed)
 *       +4 (0xa2682ce4) u8  TR_STATE = 0 unprobed, 1 armed (TRACE.TXT exists), 2 absent
 *       +5 (0xa2682ce5) u8  TR_REQ   = 1 flush requested (cleared before I/O)
 *   - 8,192 B heap block TR (malloc Class 2), split into two lock-free single-producer rings:
 *       +0    u32 magic      ('ECRT' = 0x54524345)
 *       +4    u32 run        (incremented from existing TRACE.TXT RUN counter)
 *       +8    u32 flushes    (flush count this boot)
 *       +12   u32 reserved
 *       +16   u32 last_raw   (most recent raw key event seen by tr_raw)
 *       +20   u32 raw_count  (0..128, HLS task only)
 *       +24   u32 raw_drops  (dropped raw events when full, HLS task only)
 *       +28   u32 ca_count   (0..380, CA task only)
 *       +32   u32 ca_drops   (dropped ca_dispatch events when full, CA task only)
 *       +64   raw_entries[128] x 16 B: {u32 time (8 us), u32 raw_ev, u32 ca_ev=0, u32 (ca_before<<16)|ca_after}
 *       +2112 ca_entries[380]  x 16 B: {u32 time (8 us), u32 last_raw, u32 ca_ev, u32 (ca_before<<16)|ca_after}
 *
 * File I/O runs ONLY in tr_flush (called from sd_loader do_debug / HLS task, never from a hook).
 * Never `clr aN`; never write into the loaded firmware image.
 */

.equ P_SD_STATE,  6
.equ P_SD_TRIES,  7

.equ TR_SIZE,     8192
.equ TR_MAGIC,    0x54524345        /* 'ECRT' */
.equ TR_FBUF,     2048              /* temp chunked format buffer, freed before return */
.equ TR_FLIM,     1920              /* flush chunk when cursor - buf >= 1920 */
.equ TR_RUN_OFF,  19                /* strlen("CADUCEUS TRACE RUN ") */

.equ TR_OFF_MAGIC,   0
.equ TR_OFF_RUN,     4
.equ TR_OFF_FLUSH,   8
.equ TR_OFF_LAST,    16
.equ TR_OFF_RAW_CNT, 20
.equ TR_OFF_RAW_DRP, 24
.equ TR_OFF_CA_CNT,  28
.equ TR_OFF_CA_DRP,  32
.equ TR_RAW_OFF,     64
.equ TR_RAW_CAP,     128
.equ TR_CA_OFF,      2112
.equ TR_CA_CAP,      380

.equ CA_STATE,       172            /* u16 CA state inside CA object, the active main SubApp (0x61bfe220 in om-emu) */

/* tr_flush locals after add -64,sp (0..11 left for callees) */
.equ L_P,       16
.equ L_TR,      20
.equ L_FP,      24
.equ L_RAWN,    28
.equ L_CAN,     32
.equ L_RI,      36
.equ L_CI,      40
.equ L_ENT,     44
.equ L_KIND,    48
.equ L_RUN,     52

.am33_2
.text
.global _start
.global tr_raw
.global tr_ca
.global tr_flush_stub
.global tr_flush
.global tr_data

_start:
/* =========================================================================
 * tr_raw: tail-entered from sd_loader sd_hook_out (d0 = (16,sp), flags from
 *         `btst 0x02000000,d0`). Fast-paths non-key events; preserves d2,d3,
 *         a2,a3, restores d0 = (16,sp) and btst flags before jmp resume.
 * ========================================================================= */
tr_raw:
    beq  .Lraw_done                 /* non-key event: zero work */
    mov  (E140_TR_PTR),a0
    cmp  0,a0
    beq  .Lraw_restore              /* tracer not armed */
    movm [d2,d3,a2,a3],(sp)
    add  -8,sp                      /* (0,sp) for call, (4,sp) = MDR */
    mov  d0,d2                      /* d2 = raw key event */
    mov  mdr,d1
    mov  d1,(4,sp)
    mov  d2,(TR_OFF_LAST,a0)
    mov  (TR_OFF_RAW_CNT,a0),d3
    cmp  TR_RAW_CAP,d3
    bcc  .Lraw_drop
    call tr_time,[d2,d3,a2,a3],28
    mov  (E140_TR_PTR),a0
    mov  d3,d1
    asl  4,d1
    mov  a0,a1
    add  TR_RAW_OFF,a1
    add  d1,a1
    mov  d0,(0,a1)                  /* time, 8 us units */
    mov  d2,(4,a1)                  /* raw_ev */
    clr  d0
    mov  d0,(8,a1)                  /* ca_ev = 0 */
    /* Active main SubApp (mgr+76 -> +172). The fixed address used before is right in om-emu only: 0x0100 on the camera */
    mov  0xffff,d0
    mov  (E140_SUBAPP_MGR),a2
    cmp  0,a2
    beq  1f
    mov  (76,a2),a2
    cmp  0,a2
    beq  1f
    movhu (CA_STATE,a2),d0
1:  mov  d0,d1
    asl  16,d0
    or   d1,d0
    mov  d0,(12,a1)                 /* (ca_state << 16) | ca_state */
    inc  d3
    mov  d3,(TR_OFF_RAW_CNT,a0)
    bra  .Lraw_pop
.Lraw_drop:
    mov  (TR_OFF_RAW_DRP,a0),d0
    inc  d0
    mov  d0,(TR_OFF_RAW_DRP,a0)
.Lraw_pop:
    mov  (4,sp),d0
    mov  d0,mdr
    add  8,sp
    movm (sp),[d2,d3,a2,a3]
.Lraw_restore:
    mov  (16,sp),d0
    btst 0x02000000,d0
.Lraw_done:
    jmp  E140_APPEVENT_RESUME

/* =========================================================================
 * tr_ca: wraps stock ca_dispatch (0x60cf1535).
 *        Entered via `calls (a2)` (from 0x60cc4322 or tail-jumped from bf_dispatch):
 *        d0 = event, a0 = CA object, a1 = event record. Preserves [d2,d3,a2,a3]
 *        and exact return value in d0; returns via `rets`.
 * ========================================================================= */
tr_ca:
    movm [d2,d3,a2,a3],(sp)
    add  -16,sp                     /* (8,sp)=ca_cnt, (12,sp)=saved return d0 */
    mov  d0,d2                      /* d2 = ca_ev reaching ca_dispatch */
    mov  a0,a2                      /* a2 = CA object */
    mov  (CA_STATE,a0),d3
    exthu d3                        /* d3 = ca_before */
    mov  E140_CA_DISPATCH_STOCK,a3
    calls (a3)
    mov  d0,(12,sp)                 /* preserve stock ca_dispatch return code */
    mov  (E140_TR_PTR),a0
    cmp  0,a0
    beq  .Lca_ret
    mov  (TR_OFF_CA_CNT,a0),d1
    cmp  TR_CA_CAP,d1
    bcc  .Lca_drop
    call tr_time,[d2,d3,a2,a3],28
    mov  (E140_TR_PTR),a0
    mov  (TR_OFF_CA_CNT,a0),d1
    mov  d1,(8,sp)
    asl  4,d1
    mov  a0,a1
    add  TR_CA_OFF,a1
    add  d1,a1
    mov  d0,(0,a1)                  /* time, 8 us units */
    mov  (TR_OFF_LAST,a0),d0
    mov  d0,(4,a1)                  /* last_raw */
    mov  d2,(8,a1)                  /* ca_ev */
    mov  (CA_STATE,a2),d0
    exthu d0                        /* ca_after */
    asl  16,d3
    or   d0,d3
    mov  d3,(12,a1)                 /* (ca_before << 16) | ca_after */
    mov  (8,sp),d1
    inc  d1
    mov  d1,(TR_OFF_CA_CNT,a0)
    bra  .Lca_ret
.Lca_drop:
    mov  (TR_OFF_CA_DRP,a0),d0
    inc  d0
    mov  d0,(TR_OFF_CA_DRP,a0)
.Lca_ret:
    mov  (12,sp),d0
    add  16,sp
    movm (sp),[d2,d3,a2,a3]
    rets

/* =========================================================================
 * tr_time() -> d0 = time since start-up in units of 8 us (32 bit: 9.5 hours, so no wrap in practice).
 * The hardware counter has 30 bits of us and wraps every 1073.7 s, and quiet stretches can be longer than that, so the OS
 * time (ms, 0x600317f0) supplies the bits above: the two clocks only need to agree to within 2^29 us (537 s).
 * If the OS time cannot be read, the plain counter / 8. Frame [d2,d3,a2,a3],28; keeps nothing but those.
 * ========================================================================= */
tr_time:
    clr  d0
    mov  d0,(4,sp)
    mov  d0,(8,sp)
    mov  sp,a0
    inc4 a0
    call E140_GET_TIM,[a2,a3],12
    mov  (E140_TIMER_US),d1
    mov  0x3fffffff,d2
    sub  d1,d2
    lsr  3,d2                       /* d2 = counter in 8 us units, 27 bits */
    cmp  0,d0
    bne  1f
    mov  (4,sp),d0                  /* ms * 125 = ms * (128 - 2 - 1) */
    mov  d0,d1
    asl  7,d0
    sub  d1,d0
    add  d1,d1
    sub  d1,d0
    sub  d2,d0
    add  0x04000000,d0
    and  0xf8000000,d0              /* whole wraps << 27 */
    add  d0,d2
1:  mov  d2,d0
    ret  [d2,d3,a2,a3],28

/* =========================================================================
 * tr_flush_stub: chained from sd_loader do_debug (or st_run), a0 = a3 = P.
 * Runs tr_flush in the camera-tested HLS/sd_gate context, then jumps on.
 * ========================================================================= */
tr_flush_stub:
    call tr_flush,[d2,d3,a2,a3],36
    mov  a3,a0
    jmp  E140_TR_NEXT

/* =========================================================================
 * tr_flush(a0 = P): opt-in boot init + chunked TRACE.TXT writer.
 *   a2 = 2 KB format buffer, a3 = text cursor.
 * ========================================================================= */
tr_flush:
    add  -64,sp
    mov  a0,(L_P,sp)
    cmp  0,a0
    beq  .Lfl_ret
    mov  E140_TR_STATE,a0
    movbu (a0),d0
    cmp  2,d0
    beq  .Lfl_ret                   /* TRACE.TXT absent at boot -> stay quiet */
    cmp  1,d0
    beq  .Lfl_check_req

    /* First boot check (TR_STATE == 0): probe C:\EM10MOD\TRACE.TXT */
    mov  TR_FBUF,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Lfl_ret
    mov  a0,a2
    clr  d0
    mov  d0,(16,a2)                 /* zero bytes 16..31 (covers RUN_OFF=19..26) */
    mov  d0,(20,a2)
    mov  d0,(24,a2)
    mov  d0,(28,a2)
    mov  s_tr_path,a0
    mov  s_tr_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    bne  .Lfl_exists
    /* Not present on card: mark state=2, free temp buf, write nothing */
    mov  2,d0
    mov  E140_TR_STATE,a0
    movbu d0,(a0)
    mov  a2,a0
    call E140_FREE,[],4
    bra  .Lfl_ret

.Lfl_exists:
    mov  a0,(L_FP,sp)
    mov  a0,a1
    mov  a2,a0
    mov  1,d0
    mov  64,d1
    call E140_FREAD,[d2,d3,a2,a3],24
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
    mov  a2,a0
    add  TR_RUN_OFF,a0
    call tr_parse8,[d2,d3],12
    inc  d0
    mov  d0,(L_RUN,sp)
    /* Allocate 8 KB TR ring buffer in heap */
    mov  TR_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    bne  .Lfl_init_tr
    mov  2,d0
    mov  E140_TR_STATE,a0
    movbu d0,(a0)
    mov  a2,a0
    call E140_FREE,[],4
    bra  .Lfl_ret

.Lfl_init_tr:
    mov  a0,(L_TR,sp)
    mov  a0,a1
    mov  TR_SIZE,d1
    clr  d0
2:  mov  d0,(a1)
    add  4,a1
    add  -4,d1
    bne  2b
    mov  (L_TR,sp),a0
    mov  TR_MAGIC,d0
    mov  d0,(TR_OFF_MAGIC,a0)
    mov  (L_RUN,sp),d0
    mov  d0,(TR_OFF_RUN,a0)
    /* Publish TR_PTR before TR_STATE=1; fall through to write initial header */
    mov  a0,(E140_TR_PTR)
    mov  1,d0
    mov  E140_TR_STATE,a1
    movbu d0,(a1)
    bra  .Lfl_write_have_buf

.Lfl_check_req:
    mov  E140_TR_REQ,a0
    movbu (a0),d0
    cmp  0,d0
    beq  .Lfl_ret
    clr  d0
    movbu d0,(a0)                   /* clear request BEFORE I/O so errors cannot loop */
    mov  (E140_TR_PTR),a0
    cmp  0,a0
    beq  .Lfl_ret
    mov  a0,(L_TR,sp)
    mov  TR_FBUF,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Lfl_ret
    mov  a0,a2

.Lfl_write_have_buf:
    /* Clear TR_REQ just in case */
    clr  d0
    mov  E140_TR_REQ,a0
    movbu d0,(a0)

    mov  s_tr_path,a0
    mov  s_tr_wb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Lfl_free_buf
    mov  a0,(L_FP,sp)

    mov  (L_TR,sp),a1
    mov  (TR_OFF_FLUSH,a1),d0
    inc  d0
    mov  d0,(TR_OFF_FLUSH,a1)

    /* Snapshot counts (clamped to capacities) */
    mov  (TR_OFF_RAW_CNT,a1),d0
    cmp  TR_RAW_CAP,d0
    bls  1f
    mov  TR_RAW_CAP,d0
1:  mov  d0,(L_RAWN,sp)
    mov  (TR_OFF_CA_CNT,a1),d0
    cmp  TR_CA_CAP,d0
    bls  2f
    mov  TR_CA_CAP,d0
2:  mov  d0,(L_CAN,sp)

    mov  a2,a3                      /* a3 = format cursor */
    /* Line 1: CADUCEUS TRACE RUN <run> BUILD <tag> E140 1.1\r\n */
    mov  s_tr_hdr,a0
    call tr_puts,[],4
    mov  (L_TR,sp),a1
    mov  (TR_OFF_RUN,a1),d0
    call tr_hex8,[d2],8
    mov  s_tr_build,a0
    call tr_puts,[],4

    /* Line 2: INFO flush <f> raw <r> ca <c> raw_drop <rd> ca_drop <cd>\r\n */
    mov  s_tr_info,a0
    call tr_puts,[],4
    mov  (L_TR,sp),a1
    mov  (TR_OFF_FLUSH,a1),d0
    call tr_hex8,[d2],8
    mov  s_tr_raw,a0
    call tr_puts,[],4
    mov  (L_RAWN,sp),d0
    call tr_hex8,[d2],8
    mov  s_tr_ca,a0
    call tr_puts,[],4
    mov  (L_CAN,sp),d0
    call tr_hex8,[d2],8
    mov  s_tr_rdrop,a0
    call tr_puts,[],4
    mov  (L_TR,sp),a1
    mov  (TR_OFF_RAW_DRP,a1),d0
    call tr_hex8,[d2],8
    mov  s_tr_cdrop,a0
    call tr_puts,[],4
    mov  (L_TR,sp),a1
    mov  (TR_OFF_CA_DRP,a1),d0
    call tr_hex8,[d2],8
    mov  s_tr_tick,a0
    call tr_puts,[],4
    mov  s_tr_eol,a0
    call tr_puts,[],4

    /* Two-pointer chronological merge of raw[0..raw_n) and ca[0..ca_n) */
    clr  d0
    mov  d0,(L_RI,sp)
    mov  d0,(L_CI,sp)
.Lfl_merge:
    mov  (L_RI,sp),d2
    mov  (L_RAWN,sp),d0
    cmp  d0,d2
    bcc  .Lfl_try_ca                /* ri >= raw_n */
    mov  (L_CI,sp),d3
    mov  (L_CAN,sp),d0
    cmp  d0,d3
    bcc  .Lfl_pick_raw              /* ci >= ca_n */
    /* Both available: compare time_us of raw[ri] vs ca[ci] */
    mov  (L_TR,sp),a0
    mov  d2,d0
    asl  4,d0
    add  TR_RAW_OFF,d0
    mov  (d0,a0),d1                 /* d1 = raw[ri].time_us */
    mov  d3,d0
    asl  4,d0
    add  TR_CA_OFF,d0
    mov  (d0,a0),d0                 /* d0 = ca[ci].time_us */
    cmp  d0,d1
    bls  .Lfl_pick_raw              /* raw.time <= ca.time -> emit raw first */
    bra  .Lfl_pick_ca

.Lfl_try_ca:
    mov  (L_CI,sp),d3
    mov  (L_CAN,sp),d0
    cmp  d0,d3
    bcc  .Lfl_merge_done            /* both exhausted */

.Lfl_pick_ca:
    mov  (L_TR,sp),a0
    mov  (L_CI,sp),d0
    mov  d0,d1
    inc  d1
    mov  d1,(L_CI,sp)
    asl  4,d0
    add  TR_CA_OFF,d0
    add  d0,a0
    mov  a0,(L_ENT,sp)
    mov  67,d0                      /* 'C' */
    mov  d0,(L_KIND,sp)
    bra  .Lfl_emit_ent

.Lfl_pick_raw:
    mov  (L_TR,sp),a0
    mov  (L_RI,sp),d0
    mov  d0,d1
    inc  d1
    mov  d1,(L_RI,sp)
    asl  4,d0
    add  TR_RAW_OFF,d0
    add  d0,a0
    mov  a0,(L_ENT,sp)
    mov  82,d0                      /* 'R' */
    mov  d0,(L_KIND,sp)

.Lfl_emit_ent:
    /* Flush chunk if buffer has >= TR_FLIM bytes */
    mov  a3,d0
    mov  a2,d1
    sub  d1,d0
    cmp  TR_FLIM,d0
    bcs  1f
    mov  a2,a0
    mov  d0,d1
    mov  1,d0
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  a2,a3
1:  /* Format: "<kind> <time> <raw_ev> <ca_ev> <ca_before> <ca_after>\r\n" */
    mov  (L_KIND,sp),d0
    movbu d0,(a3)
    inc  a3
    mov  32,d0                      /* ' ' */
    movbu d0,(a3)
    inc  a3
    mov  (L_ENT,sp),a0
    mov  (0,a0),d0
    call tr_hex8,[d2],8
    mov  32,d0
    movbu d0,(a3)
    inc  a3
    mov  (L_ENT,sp),a0
    mov  (4,a0),d0
    call tr_hex8,[d2],8
    mov  32,d0
    movbu d0,(a3)
    inc  a3
    mov  (L_ENT,sp),a0
    mov  (8,a0),d0
    call tr_hex8,[d2],8
    mov  32,d0
    movbu d0,(a3)
    inc  a3
    mov  (L_ENT,sp),a0
    mov  (12,a0),d0
    lsr  16,d0
    call tr_hex4,[d2],8
    mov  32,d0
    movbu d0,(a3)
    inc  a3
    mov  (L_ENT,sp),a0
    mov  (12,a0),d0
    call tr_hex4,[d2],8
    mov  s_tr_eol,a0
    call tr_puts,[],4
    jmp  .Lfl_merge

.Lfl_merge_done:
    /* Emit END\r\n and final chunk */
    mov  a3,d0
    mov  a2,d1
    sub  d1,d0
    cmp  TR_FLIM,d0
    bcs  1f
    mov  a2,a0
    mov  d0,d1
    mov  1,d0
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  a2,a3
1:  mov  s_tr_end,a0
    call tr_puts,[],4
    mov  a3,d0
    mov  a2,d1
    sub  d1,d0
    cmp  0,d0
    beq  2f
    mov  a2,a0
    mov  d0,d1
    mov  1,d0
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
2:  mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16

.Lfl_free_buf:
    mov  a2,a0
    call E140_FREE,[],4
.Lfl_ret:
    add  64,sp
    ret  [d2,d3,a2,a3],36

/* ---- formatting helpers (same conventions as feature_selftest/st.s) ---- */
tr_puts:                            /* a0 = asciz, a3 = cursor; clobbers d1, a0 */
1:  movbu (a0),d1
    cmp  0,d1
    beq  2f
    movbu d1,(a3)
    inc  a0
    inc  a3
    bra  1b
2:  ret  [],4

tr_hex4:                            /* low 16 bits of d0 as 4 hex chars */
    asl  16,d0
    mov  d0,d1
    mov  4,d2
    bra  tr_hexd
tr_hex8:                            /* d0 as 8 hex chars; clobbers d0, d1 */
    mov  d0,d1
    mov  8,d2
tr_hexd:
    mov  d1,d0
    lsr  28,d0
    cmp  10,d0
    bcs  2f
    add  39,d0
2:  add  48,d0
    movbu d0,(a3)
    inc  a3
    asl  4,d1
    add  -1,d2
    bne  tr_hexd
    ret  [d2],8

tr_parse8:                          /* a0 -> 8 hex digits (0-9, a-f) -> d0; else 0 */
    clr  d2
    mov  8,d3
1:  movbu (a0),d0
    inc  a0
    add  -48,d0
    cmp  10,d0
    bcs  2f
    add  -39,d0
    cmp  10,d0
    bcs  9f
    cmp  16,d0
    bcc  9f
2:  asl  4,d2
    or   d0,d2
    add  -1,d3
    bne  1b
    mov  d2,d0
    ret  [d2,d3],12
9:  clr  d0
    ret  [d2,d3],12

/* ---- read-only data ---- */
.balign 4
tr_data:
s_tr_path:  .asciz "C:\\EM10MOD\\TRACE.TXT"
s_tr_rb:    .asciz "rb"
s_tr_wb:    .asciz "wb"
s_tr_hdr:   .asciz "CADUCEUS TRACE RUN "
s_tr_build: .asciz " BUILD @BUILD@ E140 1.1\r\n"
s_tr_info:  .asciz "INFO flush "
s_tr_raw:   .asciz " raw "
s_tr_ca:    .asciz " ca "
s_tr_rdrop: .asciz " raw_drop "
s_tr_cdrop: .asciz " ca_drop "
s_tr_tick:  .asciz " tick 00000008"      /* unit of the time column in us */
s_tr_end:   .asciz "END\r\n"
s_tr_eol:   .asciz "\r\n"
.balign 4
