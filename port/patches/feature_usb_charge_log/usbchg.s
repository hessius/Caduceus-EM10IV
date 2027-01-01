/* Phase 1 read-only USB charger logger -> C:\EM10MOD\USBCHG.TXT (--usb-charge-log).
 *
 * Lives in the Section 1 extension (read-only at run time; zero image stores).
 * Entered from the Section 0 in-place gate at 0x600613fa (inside BCHK_MAIN's 1-tick handler
 * 0x60061426, after the stock state machine 0x600607fd returns and only once READY bit 8
 * at 0xa272e471 is set). Runs strictly in BCHK_MAIN, serialised with all normal charger I2C.
 *
 * Strictly read-only on charger hardware:
 *   - Calls 0x60060b88 ONLY with d0=2 (read), a0=19 (0x13), and ONLY when 0xa2715d1e == 1.
 *   - Never writes any charger register, never touches 0xa2715d00, never calls start/stop charge.
 *   - Aborts remaining register reads for the sample on the first 0xffff (silent chip / timeout).
 *
 * Card-mount safety (addition (b)):
 *   - Checks MEDIA_STATUS (0x61fa9020 == 0xf000) AND the DevLink singleton (0x61fa90a8 ->
 *     sub-object +16: proto +26 == 0xffff, isConnected +32 == 0, unmounted +36 == 0,
 *     trans +44 == 0, fsm +52 == 0, Mount_USB_Strage +60 == 0, drv_active +84 == 0).
 *   - While any flag is busy (Storage/MTP/connecting/unmounted), samples are kept in a bounded
 *     60-slot RAM ring buffer inside the 4096 B heap block (pointer at 0xa2682ce8) and written
 *     only after the USB session ends and the camera remounts the card.
 *
 * With feature_usb_charge_on (the release form) nothing is sampled or written unless EM10MOD/USBCHG.TXT already exists:
 * an empty file turns the log on. It is looked for once per start, when the card is ready.
 *
 * Never emit `clr aN` (use `mov 0,aN`).
 */
.equ ST_SIZE,      4096
.equ ST_MAGIC,     0x55434847       /* 'UCHG' */
.equ FILE_CAP,     524288           /* 512 KiB hard cap on USBCHG.TXT; s_cap is written once when it is reached */
.equ SAMPLE_MS,    10000            /* >= 10 s between samples */
.equ SAMPLE_TICKS, 10               /* fallback if OS timer is static */
.equ RING_OFF,     64
.equ REC_SIZE,     56
.equ RING_CAP,     60               /* 60 * 56 = 3360 B (10 min at 10 s/sample) */
.equ LINE_OFF,     3584             /* 512 B line formatting buffer */
.equ FLUSH_MAX,    8                /* max buffered lines written per tick */
.equ N_REGS,       11

/* Header offsets inside heap block ST (a2) */
.equ H_MAGIC,      0
.equ H_TICKS,      4
.equ H_SEQ,        8
.equ H_LAST_MS,    12
.equ H_LAST_TK,    16
.equ H_FILE_B,     20
.equ H_HEAD,       24               /* u16 */
.equ H_COUNT,      26               /* u16 */
.equ H_DROPPED,    28               /* u16 */
.equ H_HDR_DONE,   30               /* u8 */
.equ H_CAPPED,     31               /* u8 */
.equ H_SKIP_WR,    32               /* u32 */
.equ H_WR_OK,      36               /* u32 */
.equ H_OPEN_FAIL,  40               /* u32 */
.equ H_LOGIN,      44               /* u8, ENABLE_CHARGE_ON: 0 not looked yet, 1 USBCHG.TXT present, 2 absent */

/* Sample record offsets (56 B) */
.equ R_MS,         0                /* u32 */
.equ R_TICKS,      4                /* u32 */
.equ R_CA,         8                /* u16 */
.equ R_BAT,        10               /* u16 */
.equ R_CHG,        12               /* u16 */
.equ R_SRC,        14               /* u16 */
.equ R_ST,         16               /* u16 */
.equ R_SUB,        18               /* u16 */
.equ R_DP,         20               /* u16 */
.equ R_TMP,        22               /* u8 */
.equ R_PERM,       23               /* u8 */
.equ R_EN,         24               /* u8 */
.equ R_USB,        25               /* u8 */
.equ R_DB,         26               /* u8 */
.equ R_IF,         27               /* u8 */
.equ R_REGS,       28               /* 11 x u16 (22 B) */
.equ R_VBAT,       50               /* u16 raw 10-bit pack voltage (0x6005f444(1), 0xffff if skipped) */
.if ENABLE_CHARGE_ON
.equ R_OWN,        52               /* u8 Part B owner flag (0 or 1) */
.equ R_RSN,        53               /* u8 Part B start/stop reason (0 = periodic) */
.equ R_HEAT,       54               /* u8 camera heat state (0xa2716006, clamped 0xff) */
.equ R_SCR,        55               /* u8 main screen index (mgr+80, 0xff if NULL) */
.equ CO_OWNER,     3456             /* shared heap block offsets owned by feature_usb_charge_on */
.equ CO_EVENT_RSN, 3460
.equ CO_FORCE_LOG, 3461
.equ CO_CLOSING,   3462
.endif

/* uc_body stack locals */
.equ L_T0,         12               /* get_tim low32 */
.equ L_T1,         16               /* get_tim high32 */
.equ L_FP,         20               /* FILE* */
.equ L_TMP,        24
.equ L_CNT,        28
.equ L_EN,         32
.equ L_DB,         36
.equ L_DP,         40
.if ENABLE_CHARGE_ON
.equ L_FORCED,     44               /* 1 = forced start/stop row, 0 = periodic */
.equ L_RSN,        48               /* reason byte for this row */
.equ UC_LOCAL,     52
.else
.equ UC_LOCAL,     44
.endif

.am33_2
.text
.global _start
.global usbchg_tick
.global uc_body
.global uc_dev_state
.global uc_data

_start:
usbchg_tick:
    call uc_body,[d2,d3,a2,a3],36
    ret  [],8

uc_body:
    add  -UC_LOCAL,sp
    /* Obtain or allocate the 4096 B state + ring block (pointer at E140_USBCHG_STP = 0xa2682ce8) */
    mov  (E140_USBCHG_STP),a2
    cmp  0,a2
    bne  uc_have_st
    mov  ST_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  uc_ret
    mov  a0,a2
    mov  ST_SIZE/4,d1
    clr  d0
1:  mov  d0,(a0)
    inc4 a0
    add  -1,d1
    bne  1b
    mov  ST_MAGIC,d0
    mov  d0,(H_MAGIC,a2)
    mov  a2,(E140_USBCHG_STP)

uc_have_st:
    mov  (H_MAGIC,a2),d0
    cmp  ST_MAGIC,d0
    bne  uc_ret                     /* corrupted pointer guard */

    /* Increment tick counter */
    mov  (H_TICKS,a2),d0
    inc  d0
    mov  d0,(H_TICKS,a2)

.if ENABLE_DEBUG_LOG
    call E140_DL_TICK,[d2,d3,a2,a3],96   /* feature_debug_log: its own opt-in, a2 kept */
.endif

.if ENABLE_CHARGE_ON
    /* The log is opt-in: only when EM10MOD/USBCHG.TXT is on the card. Same conditions as every other card access here. */
    movbu (H_LOGIN,a2),d0
    cmp  1,d0
    beq  uc_log_on
    cmp  0,d0
    bne  uc_ret
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  uc_ret
    call uc_dev_state,[d2],8        /* MEDIA_STATUS and DevLink */
    cmp  0,d0
    bne  uc_ret
    mov  s_path,a0
    mov  s_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  uc_log_off
    call E140_FCLOSE,[d2,a2,a3],16
    mov  1,d0
    movbu d0,(H_LOGIN,a2)
    bra  uc_log_on
uc_log_off:
    mov  2,d0
    movbu d0,(H_LOGIN,a2)
    bra  uc_ret
uc_log_on:
.endif

    /* Read OS time (get_tim -> 64-bit ms at L_T0..L_T1) */
    clr  d0
    mov  d0,(L_T0,sp)
    mov  d0,(L_T1,sp)
    mov  sp,a0
    add  L_T0,a0
    call E140_GET_TIM,[a2,a3],12

    /* Check rate limit: take sample if forced (Part B start/stop), seq == 0, or (now - last_ms) >= 10000,
     * or (now == last_ms && ticks - last_tick >= 10) */
.if ENABLE_CHARGE_ON
    clr  d0
    mov  d0,(L_FORCED,sp)
    mov  d0,(L_RSN,sp)
    movbu (CO_FORCE_LOG,a2),d0
    cmp  0,d0
    beq  uc_chk_rate
    mov  1,d0
    mov  d0,(L_FORCED,sp)
    movbu (CO_EVENT_RSN,a2),d0
    mov  d0,(L_RSN,sp)
    clr  d0
    movbu d0,(CO_FORCE_LOG,a2)
    movbu d0,(CO_EVENT_RSN,a2)
    bra  uc_take_sample
uc_chk_rate:
.endif
    mov  (H_SEQ,a2),d0
    cmp  0,d0
    beq  uc_take_sample
    mov  (L_T0,sp),d0
    mov  (H_LAST_MS,a2),d1
    cmp  d1,d0
    beq  uc_chk_ticks
    sub  d1,d0
    cmp  SAMPLE_MS,d0
    bcc  uc_take_sample
    bra  uc_maybe_flush
uc_chk_ticks:
    mov  (H_TICKS,a2),d0
    mov  (H_LAST_TK,a2),d1
    sub  d1,d0
    cmp  SAMPLE_TICKS,d0
    bcs  uc_maybe_flush

uc_take_sample:
    /* Update sequence & timestamps (forced Part B rows keep periodic cadence intact) */
    mov  (H_SEQ,a2),d0
    inc  d0
    mov  d0,(H_SEQ,a2)
.if ENABLE_CHARGE_ON
    mov  (L_FORCED,sp),d0
    cmp  0,d0
    bne  uc_skip_ts
.endif
    mov  (L_T0,sp),d0
    mov  d0,(H_LAST_MS,a2)
    mov  (H_TICKS,a2),d0
    mov  d0,(H_LAST_TK,a2)
.if ENABLE_CHARGE_ON
uc_skip_ts:
.endif

    /* Pick ring slot: tail = (head + count) % RING_CAP. If full, drop oldest (head++). */
    movhu (H_HEAD,a2),d0
    movhu (H_COUNT,a2),d1
    cmp  RING_CAP,d1
    bcs  1f
    inc  d0
    cmp  RING_CAP,d0
    bcs  2f
    clr  d0
2:  movhu d0,(H_HEAD,a2)
    movhu (H_DROPPED,a2),d2
    inc  d2
    movhu d2,(H_DROPPED,a2)
    add  -1,d1
1:  mov  d0,d2
    add  d1,d2
    cmp  RING_CAP,d2
    bcs  3f
    add  -RING_CAP,d2
3:  inc  d1
    movhu d1,(H_COUNT,a2)

    /* a3 = a2 + RING_OFF + d2 * 56  (56 = 64 - 8) */
    mov  d2,d0
    asl  6,d0
    asl  3,d2
    sub  d2,d0
    add  RING_OFF,d0
    mov  a2,a3
    add  d0,a3

    /* Populate RAM-only fields */
    mov  (L_T0,sp),d0
    mov  d0,(R_MS,a3)
    mov  (H_TICKS,a2),d0
    mov  d0,(R_TICKS,a3)
.if ENABLE_CHARGE_ON
    /* CA state, scr, heat, own, rsn. The USB SubApp object exists from start-up with an uninitialised state, so it counts
     * only with a real USB state (0x6000..0x600f); otherwise the active main SubApp (mgr+76 -> +172). */
.endif
    mov  (E140_PCAPP_MGR),a0
    cmp  0,a0
    beq  .Luc_ca_main
    mov  (88,a0),a1
    cmp  0,a1
    beq  .Luc_ca_main
    movhu (172,a1),d0
    mov  0x6000,d1
    cmp  d1,d0
    bcs  .Luc_ca_main
    mov  0x600f,d1
    cmp  d1,d0
    bls  .Luc_ca_store
.Luc_ca_main:
    mov  0xffff,d0
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  .Luc_ca_store
    mov  (76,a0),a1
    cmp  0,a1
    beq  .Luc_ca_store
    movhu (172,a1),d0
.Luc_ca_store:
    movhu d0,(R_CA,a3)
.if ENABLE_CHARGE_ON
    movbu (CO_OWNER,a2),d0
    movbu d0,(R_OWN,a3)
    mov  (L_RSN,sp),d0
    movbu d0,(R_RSN,a3)
    movhu (E140_HEAT_STATE),d0
    cmp  255,d0
    bcs  1f
    mov  255,d0
1:  movbu d0,(R_HEAT,a3)
    mov  255,d0
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  2f
    mov  (80,a0),d0
    cmp  255,d0
    bcs  2f
    mov  255,d0
2:  movbu d0,(R_SCR,a3)
.endif
    movhu (E140_BAT_LVL),d0
    movhu d0,(R_BAT,a3)
    movhu (E140_CHG_STATE),d0
    movhu d0,(R_CHG,a3)
    movhu (E140_SRC_TYPE),d0
    movhu d0,(R_SRC,a3)
    movhu (E140_SM_STATE),d0
    movhu d0,(R_ST,a3)
    movhu (E140_SM_SUB),d0
    movhu d0,(R_SUB,a3)
    movbu (E140_TEMP_VAL),d0
    movbu d0,(R_TMP,a3)
    movbu (E140_PERM_VAL),d0
    movbu d0,(R_PERM,a3)
    movbu (E140_EN_VAL),d0
    movbu d0,(R_EN,a3)
    mov  d0,(L_EN,sp)

    /* Read USB cable key state (0x400: 1 = no cable, 0 = cable connected) */
    mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    movbu d0,(R_USB,a3)

    /* Read DevLink + MEDIA_STATUS card-safety state */
    call uc_dev_state,[d2],8
    movbu d0,(R_DB,a3)
    movhu d1,(R_DP,a3)

    /* Prefill raw pack voltage and all 11 I2C register slots with 0xffff */
    mov  0xffff,d0
    movhu d0,(R_VBAT,a3)
    mov  a3,a0
    add  R_REGS,a0
    mov  N_REGS,d1
4:  movhu d0,(a0)
    add  2,a0
    add  -1,d1
    bne  4b

    /* Read vbat + 11 charger registers ONLY if en == 1 (same guard as stock 0x6005fc40 / 0x600607fd) */
    mov  (L_EN,sp),d0
    cmp  1,d0
    beq  uc_do_i2c
    clr  d0                         /* i2c_flags = 0 (skipped: en != 1) */
    movbu d0,(R_IF,a3)
    bra  uc_maybe_flush

uc_do_i2c:
    /* Raw 10-bit pack voltage (mean of 4 ADC ch 1 samples via 0x6005f444(1)), at most once per log row.
     * Guard against suspended PER_ADCONV (0xa2715fa3 != 0) or near-full 8-slot FIFO (0xa2715fa2 >= 6). */
    movbu (E140_ADC_SUSP),d0
    cmp  0,d0
    bne  uc_skip_vbat
    movbu (E140_ADC_QCNT),d0
    cmp  6,d0
    bcc  uc_skip_vbat
    mov  1,d0
    call E140_ADC_READ,[d2,d3,a2,a3],60
    movhu d0,(R_VBAT,a3)
uc_skip_vbat:
    mov  1,d0                       /* assume i2c_flags = 1 (all ok) */
    movbu d0,(R_IF,a3)
    mov  a3,(L_TMP,sp)              /* preserve a3 across E140_CHG_I2C ([d2,d3,a2],28) */
    clr  d2                         /* reg index 0..10 */
uc_i2c_loop:
    mov  uc_reg_list,a1
    movbu (d2,a1),d1                /* d1 = reg */
    mov  2,d0                       /* d0 = 2 (READ ONLY) */
    mov  19,a0                      /* a0 = 19 (0x13, stock read arg) */
    call E140_CHG_I2C,[d2,d3,a2],28
    mov  (L_TMP,sp),a3
    mov  d2,d1
    asl  1,d1
    mov  a3,a0
    add  R_REGS,a0
    add  d1,a0
    movhu d0,(a0)
    mov  0xffff,d1
    cmp  d1,d0
    bne  uc_i2c_next
    /* Silent chip / timeout: stop reading remaining registers for this sample */
    mov  2,d0                       /* i2c_flags = 2 (timeout/abort) */
    movbu d0,(R_IF,a3)
    bra  uc_maybe_flush
uc_i2c_next:
    inc  d2
    cmp  N_REGS,d2
    bcs  uc_i2c_loop

uc_maybe_flush:
    /* Anything buffered and under file size cap? */
    movhu (H_COUNT,a2),d0
    cmp  0,d0
    beq  uc_ret
    movbu (H_CAPPED,a2),d0
    cmp  0,d0
    bne  uc_ret

    /* Re-check live MEDIA_STATUS + DevLink card-mount safety BEFORE touching the SD card */
.if ENABLE_CHARGE_ON
    /* R5: while closing is set, never open the card file (keep rows buffered in RAM) */
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  uc_skip_write
.endif
    call uc_dev_state,[d2],8
    cmp  0,d0
    beq  uc_safe_write
uc_skip_write:
    mov  (H_SKIP_WR,a2),d0
    inc  d0
    mov  d0,(H_SKIP_WR,a2)
    bra  uc_ret

uc_safe_write:
    mov  s_path,a0
    mov  s_ab,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    bne  uc_opened
    mov  (H_OPEN_FAIL,a2),d0
    inc  d0
    mov  d0,(H_OPEN_FAIL,a2)
    bra  uc_ret

uc_opened:
    mov  a0,(L_FP,sp)
    /* Seek to end & check current file size via ftell (filewrap.c 0x60645ebc: 1 = SEEK_END) */
    clr  d0
    mov  1,d1                       /* SEEK_END (1 in E140 filewrap.c) */
    call E140_FSEEK,[d2,d3,a2,a3],20
    mov  (L_FP,sp),a0
    call E140_FTELL,[d2,a2,a3],16
    cmp  0,d0
    blt  1f
    mov  d0,(H_FILE_B,a2)
1:  mov  (H_FILE_B,a2),d0
    cmp  FILE_CAP,d0
    bcs  uc_chk_hdr
    mov  1,d0
    movbu d0,(H_CAPPED,a2)
    bra  uc_close

uc_chk_hdr:
    movbu (H_HDR_DONE,a2),d0
    cmp  0,d0
    bne  uc_flush_init
    mov  s_hdr,a0
    mov  1,d0
    mov  s_hdr_end-s_hdr,d1
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    cmp  s_hdr_end-s_hdr,d0
    bne  uc_close
    mov  1,d0
    movbu d0,(H_HDR_DONE,a2)
    mov  (H_FILE_B,a2),d0
    add  s_hdr_end-s_hdr,d0
    mov  d0,(H_FILE_B,a2)

uc_flush_init:
    mov  FLUSH_MAX,d0
    mov  d0,(L_CNT,sp)
uc_flush_loop:
    mov  (H_FILE_B,a2),d0           /* cap first: the row that crosses it is followed by the marker at once */
    cmp  FILE_CAP,d0
    bcc  uc_hit_cap
    movhu (H_COUNT,a2),d0
    cmp  0,d0
    beq  uc_close
    mov  (L_CNT,sp),d0
    cmp  0,d0
    beq  uc_close
    add  -1,d0
    mov  d0,(L_CNT,sp)

    /* Record ptr a0 = a2 + RING_OFF + head * 56 */
    movhu (H_HEAD,a2),d0
    mov  d0,d1
    asl  6,d0
    asl  3,d1
    sub  d1,d0
    add  RING_OFF,d0
    mov  a2,a0
    add  d0,a0
    mov  a2,a1
    add  LINE_OFF,a1
    call uc_fmt_rec,[d2,d3,a2,a3],24
    mov  d0,(L_TMP,sp)              /* line len */

    mov  a2,a0
    add  LINE_OFF,a0
    mov  1,d0
    mov  (L_TMP,sp),d1
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
    mov  (L_TMP,sp),d1
    cmp  d1,d0
    bne  uc_close                   /* short write: leave record in ring and close */

    /* Advance head, decrement count, update byte count */
    movhu (H_HEAD,a2),d0
    inc  d0
    cmp  RING_CAP,d0
    bcs  2f
    clr  d0
2:  movhu d0,(H_HEAD,a2)
    movhu (H_COUNT,a2),d0
    add  -1,d0
    movhu d0,(H_COUNT,a2)
    mov  (H_WR_OK,a2),d0
    inc  d0
    mov  d0,(H_WR_OK,a2)
    mov  (H_FILE_B,a2),d0
    mov  (L_TMP,sp),d1
    add  d1,d0
    mov  d0,(H_FILE_B,a2)
    bra  uc_flush_loop

uc_hit_cap:
    mov  1,d0
    movbu d0,(H_CAPPED,a2)
    mov  s_cap,a0
    mov  s_cap_end-s_cap,d1
    mov  (L_FP,sp),a1
    call E140_FWRITE,[d2,d3,a2,a3],24
uc_close:
    mov  (L_FP,sp),a0
    call E140_FCLOSE,[d2,a2,a3],16
uc_ret:
    add  UC_LOCAL,sp
    ret  [d2,d3,a2,a3],36

/* uc_dev_state() -> d0 = dev_busy bitmask (0 = safe to write SD), d1 = dev_proto (0xffff = none).
 * Read-only inspection of MEDIA_STATUS and DevLink singleton (0x61fa90a8 -> +16). Frame [d2],8.
 */
uc_dev_state:
    clr  d0
    mov  0xffff,d1
    mov  (E140_MEDIA_STATUS),d2
    cmp  0xf000,d2
    beq  1f
    add  1,d0                       /* bit 0: MEDIA_STATUS != 0xf000 */
1:  mov  (E140_DEVLINK_PTR),a0
    cmp  0,a0
    beq  9f
    add  16,a0                      /* DevLink sub-object (0x622ca8a0) */
    movhu (26,a0),d1                /* active protocol */
    mov  0xffff,d2
    cmp  d2,d1
    beq  2f
    add  2,d0                       /* bit 1: proto != 0xffff */
2:  movhu (44,a0),d2
    cmp  0,d2
    beq  3f
    add  4,d0                       /* bit 2: transition state != 0 */
3:  mov  (32,a0),d2
    cmp  0,d2
    beq  4f
    add  8,d0                       /* bit 3: isConnected != 0 */
4:  mov  (36,a0),d2
    cmp  0,d2
    beq  5f
    add  16,d0                      /* bit 4: SD unmounted for USB != 0 */
5:  movhu (52,a0),d2
    cmp  0,d2
    beq  6f
    add  32,d0                      /* bit 5: connect FSM step != 0 */
6:  mov  (60,a0),d2
    cmp  0,d2
    beq  7f
    add  64,d0                      /* bit 6: Mount_USB_Strage handle != 0 */
7:  mov  (84,a0),d2
    cmp  0,d2
    beq  9f
    add  128,d0                     /* bit 7: USB driver active flag != 0 */
9:  ret  [d2],8

/* uc_fmt_rec(a0 = rec, a1 = dst) -> d0 = byte length. Frame [d2,d3,a2,a3],24. */
uc_fmt_rec:
    mov  a0,a2                      /* a2 = rec */
    mov  a1,a3                      /* a3 = cursor */
    mov  a1,d2                      /* d2 = start */
    mov  (R_MS,a2),d0
    mov  8,d1
    call uc_hex_sp,[d2],8
    mov  (R_TICKS,a2),d0
    mov  8,d1
    call uc_hex_sp,[d2],8
    movhu (R_CA,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movbu (R_USB,a2),d0
    asl  28,d0
    mov  1,d1
    call uc_hex_sp,[d2],8
    movhu (R_BAT,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movhu (R_VBAT,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movbu (R_TMP,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
    movbu (R_PERM,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
    movbu (R_EN,a2),d0
    asl  28,d0
    mov  1,d1
    call uc_hex_sp,[d2],8
    movhu (R_CHG,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movhu (R_SRC,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movhu (R_ST,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movhu (R_SUB,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movhu (R_DP,a2),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    movbu (R_DB,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
    movbu (R_IF,a2),d0
    asl  28,d0
    mov  1,d1
    call uc_hex_sp,[d2],8
.if ENABLE_CHARGE_ON
    movbu (R_OWN,a2),d0
    asl  28,d0
    mov  1,d1
    call uc_hex_sp,[d2],8
    movbu (R_RSN,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
    movbu (R_HEAT,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
    movbu (R_SCR,a2),d0
    asl  24,d0
    mov  2,d1
    call uc_hex_sp,[d2],8
.endif

    /* 11 charger registers */
    clr  d3
uc_fmt_regs:
    mov  d3,d0
    asl  1,d0
    mov  a2,a0
    add  R_REGS,a0
    add  d0,a0
    movhu (a0),d0
    asl  16,d0
    mov  4,d1
    call uc_hex_sp,[d2],8
    inc  d3
    cmp  N_REGS,d3
    bcs  uc_fmt_regs

    /* Replace trailing space with \r\n */
    add  -1,a3
    mov  13,d0
    movbu d0,(a3)
    inc  a3
    mov  10,d0
    movbu d0,(a3)
    inc  a3
    mov  a3,d0
    sub  d2,d0
    ret  [d2,d3,a2,a3],24

/* uc_hex_sp(d0 = top-aligned val, d1 = nibbles 1..8, a3 = cursor) -> advances a3 + trailing ' '. */
uc_hex_sp:
    mov  s_hex,a0
1:  mov  d0,d2
    lsr  28,d2
    movbu (d2,a0),d2
    movbu d2,(a3)
    inc  a3
    asl  4,d0
    add  -1,d1
    bne  1b
    mov  32,d2
    movbu d2,(a3)
    inc  a3
    ret  [d2],8

/* Read-only data (audited separately from code) */
    .balign 4
uc_data:
uc_reg_list:
    .byte 0x14, 0x15, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x4d, 0x4e
s_hex:
    .ascii "0123456789abcdef"
s_path:
    .asciz "C:\\EM10MOD\\USBCHG.TXT"
s_ab:
    .asciz "ab"
.if ENABLE_CHARGE_ON
s_rb:
    .asciz "rb"
.endif
s_hdr:
.if ENABLE_CHARGE_ON
    .ascii "# usbchg v3 ms ticks ca usb bat vbat tmp perm en chg src st sub dp db if own rsn ht scr r14 r15 r39 r3a r3b r3c r3d r3e r3f r4d r4e\r\n"
.else
    .ascii "# usbchg v2 ms ticks ca usb bat vbat tmp perm en chg src st sub dp db if r14 r15 r39 r3a r3b r3c r3d r3e r3f r4d r4e\r\n"
.endif
s_hdr_end:
s_cap:
    .ascii "# FULL: 512 KiB reached, nothing more is logged. Delete this file to start again.\r\n"
s_cap_end:
    .balign 4
