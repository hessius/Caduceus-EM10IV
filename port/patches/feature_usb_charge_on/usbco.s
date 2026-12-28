/* Part B: USB charging while camera is on (--usb-charge-on; port/docs/usb_charging_phase2.md).
 *
 * Lives in the Section 1 extension (reloc1; read-only at run time; zero image stores; zero `clr aN`).
 * Off by default; further gated at run time by C:\EM10MOD\USBCHG.ON (probed once from BCHK_MAIN).
 *
 * Hard limits strictly enforced:
 *   - NEVER writes any charger register directly (only stock 0x600607fd writes charger registers).
 *   - NEVER changes any stock current, voltage, time, or temperature limit.
 *   - Starts ONLY via L1 0x60060a0c(1). Never calls 0x60060a0c(0) or L2..L5.
 *   - Stops ONLY when CO_OWNER == 1: writes 0xa2715d15 = 1 (stock stop's Event 3 selector;
 *     left set until the next stock start clears it via 0x600608f3 — R1) and 0xa2715d00 = 0,
 *     clears CO_OWNER = 0, and runs stock 0x600607fd once inside usbco_do_stop (R3) ->
 *     0x600600f0 writes 0x3E = 0, 0x14 = 0, 0x15 = 0. Never acts on a charge it didn't start.
 *   - Refuses to start on any NULL pointer or unknown value.
 *
 * Shares the 4096 B heap block pointed to by E140_USBCHG_STP (0xa2682ce8, magic 'UCHG'),
 * using disjoint offsets 3456..3519 (usbchg.s uses 0..43 header, 64..3423 ring, 3584..4095 line).
 */

.equ ST_SIZE,          4096
.equ ST_MAGIC,         0x55434847       /* 'UCHG' */
.equ H_MAGIC,          0

/* Controller state inside shared 4096 B heap block (a2) */
.equ CO_OWNER,         3456             /* u8: 1 only while WE started the charge */
.equ CO_OPTIN,         3457             /* u8: 0 unprobed, 1 USBCHG.ON present, 2 absent */
.equ CO_LATCH,         3458             /* u8: 1 latched stopped until cable has been out */
.equ CO_SRC_PROBED,    3459             /* u8: 1 already called 0x60060aa5 once this insertion */
.equ CO_EVENT_RSN,     3460             /* u8: event reason for next forced log row */
.equ CO_FORCE_LOG,     3461             /* u8: 1 trigger one extra logger row immediately */
.equ CO_CLOSING,       3462             /* u8: R4 1 once 0x60cd5ffb ran; cleared ONLY on unplug */
.equ CO_LAST_RSN,      3463             /* u8: diagnostic last non-zero start/stop reason */
.equ CO_CABLE_TICKS,   3464             /* u16: consecutive ticks with cable physically in */
.equ CO_CHG_TICKS,     3466             /* u16: per-start ticks (for 40-tick state-1 NTC grace; reset each start) */
.equ CO_PAUSED_TICKS,  3468             /* u16: consecutive ticks with 0xa2715d1e == 0 while owner */
.equ CO_LAST_HEAT,     3470             /* u8: diagnostic last heat state */
.equ CO_LAST_SCR,      3471             /* u8: diagnostic last main screen index */
.equ CO_START_MS,      3472             /* u32: get_tim low32 ms at current start */
.equ CO_START_CNT,     3476             /* u32: diagnostic start count */
.equ CO_STOP_CNT,      3480             /* u32: diagnostic stop count */
.equ CO_TOTAL_TICKS,   3484             /* u16: R2 cumulative owned ticks per cable insertion (incl. paused) */
.equ CO_TOTAL_MS,      3488             /* u32: R2 cumulative owned ms per cable insertion */

/* Reason codes logged in rsn column */
.equ RSN_START,        0x01
.equ RSN_STOP_UNPLUG,  0x02
.equ RSN_STOP_SRC,     0x03
.equ RSN_STOP_BAT,     0x04
.equ RSN_STOP_HEAT,    0x05
.equ RSN_STOP_MOVIE,   0x06
.equ RSN_STOP_USBDATA, 0x07
.equ RSN_STOP_SCREEN,  0x08             /* ONLY stop that does NOT set CO_LATCH */
.equ RSN_STOP_FULL,    0x09
.equ RSN_STOP_TEMP,    0x0a
.equ RSN_STOP_ERR,     0x0b
.equ RSN_STOP_NTC,     0x0c
.equ RSN_STOP_TIME,    0x0d
.equ RSN_STOP_UNREAD,  0x0e
.equ RSN_STOP_PAUSED,  0x0f
.equ RSN_STOP_MSG7,    0x10
.equ RSN_STOP_PWROFF,  0x11
.equ RSN_STOP_NULL,    0x12

.equ CHG_LIMIT_MIN,    30               /* THE charging time limit, minutes per cable insertion (1..1000: CO_TOTAL_TICKS is u16) */
.equ MAX_CHG_TICKS,    CHG_LIMIT_MIN*60 /* 1 tick/s */
.equ MAX_CHG_MS,       CHG_LIMIT_MIN*60000
.equ NTC_GRACE_TICKS,  40               /* state 1 allowed only during first 40 ticks */
.equ PAUSE_MAX_TICKS,  30               /* stop after 30 consecutive ticks with en == 0 */
.equ CABLE_MIN_TICKS,  3                /* cable present >= 3 ticks before start */

/* usbco_pre_tick stack locals after add -28,sp */
.equ L_T0,             8                /* get_tim low32 */
.equ L_T1,             12               /* get_tim high32 */
.equ L_EN,             16               /* 0xa2715d1e */
.equ L_SCR,            20               /* screen classification (0..3) */

.am33_2
.text
.global _start
.global usbco_tick
.global usbco_msg7
.global usbco_pwroff_cable
.global usbco_ensure_st
.global usbco_pre_tick
.global usbco_do_stop
.global usbco_on_msg7
.global usbco_on_pwroff
.global co_data

_start:

/* =========================================================================
 * Entry 1: usbco_tick (from Section 0 READY-bit-8 gate @ 0x60061426, BCHK_MAIN).
 * Caller did `call 0x60061426,[],8` (R6 widened frame) -> returns via `ret [],8`.
 * Order per Decision 1:
 *   1. Controller pre-tick (BEFORE 0x600607fd, runs for BOTH en==1 and en==0)
 *   2. Stock tick body when 0xa2715d1e == 1: 0x60061324({1,0}) + 0x600607fd()
 *   3. Post-tick logger (uc_body -> logs periodic rows + extra start/stop rows)
 * ========================================================================= */
usbco_tick:
    call usbco_tick_body,[d2,d3,a2,a3],36
    ret  [],8

usbco_tick_body:
    add  -8,sp
    call usbco_ensure_st,[d2,a2],12
    mov  a0,a2
    cmp  0,a2
    beq  .Ltb_stock_only            /* OOM: run stock tick cleanly */

    /* 1. Part B controller BEFORE stock 0x600607fd (also when en == 0) */
    call usbco_pre_tick,[d2,d3,a2,a3],36

.Ltb_stock_only:
    /* 2. Stock BCHK_MAIN tick body when 0xa2715d1e == 1 */
    movbu (E140_EN_VAL),d0
    cmp  1,d0
    bne  .Ltb_log
    mov  sp,a0
    inc4 a0                         /* (4,sp): never (0,sp) because call writes retPC at (0,sp) */
    movhu d0,(a0)                   /* {u8 1, u8 0} = stock cmd {1,0} */
    call E140_BCHK_CMD,[d2,a2],12   /* 0x60061324 */
    call E140_CHG_SM,[d2,d3],12     /* 0x600607fd */

.Ltb_log:
    /* 3. Logger tick (periodic + forced extra row on start/stop) */
    call E140_UC_BODY,[d2,d3,a2,a3],36
    add  8,sp
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * Entry 2: usbco_msg7 (from Section 0 READY-bit-8 gate @ 0x60061434, BCHK_MAIN).
 * Entered from 0x600611a0 (`call 0x60061434,[],0`): return PC is in MDR!
 * d0 = 0 for msg 7 (standby, full power-off, firmware update), d0 = 1 for msg 6.
 * ========================================================================= */
usbco_msg7:
    cmp  0,d0
    bne  1f                         /* msg 6 (d0==1): straight to stock 0x60061369 */
    add  -8,sp
    mov  mdr,d0                     /* preserve return PC across nested call */
    mov  d0,(4,sp)
    call usbco_on_msg7,[d2,d3,a2,a3],36
    mov  (4,sp),d0
    mov  d0,mdr
    add  8,sp
    clr  d0
1:  jmp  E140_SET_EN                /* 0x60061369: movbu d0,(0xa2715d1e); retf [],0 */

usbco_on_msg7:
    mov  (E140_USBCHG_STP),a2
    cmp  0,a2
    beq  .Lm7_ret
    mov  (H_MAGIC,a2),d0
    cmp  ST_MAGIC,d0
    bne  .Lm7_ret
    /* R4: message 7 sets CO_LATCH = 1 even when not owner (atomic with owner check) */
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2
    mov  1,d0
    movbu d0,(CO_LATCH,a2)
    movbu (CO_OWNER,a2),d3
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
    cmp  1,d3
    bne  .Lm7_ret                   /* never act on a charge we didn't start */
    mov  RSN_STOP_MSG7,d0
    mov  1,d1                       /* set_latch = 1 (usbco_do_stop always runs 0x600607fd, R3) */
    call usbco_do_stop,[d2,d3,a2,a3],24
    /* R5: no uc_body / card / charger reads in msg 7 handler; forced row stays armed for a later tick */
.Lm7_ret:
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * Entry 3: usbco_pwroff_cable (from Section 6 @ 0x60cd5ffb, CA_MAIN).
 * Decision 5 & R4: power-off with cable in (sends no msg 7). ALWAYS sets
 * CO_CLOSING = 1 under bus_lock(0), even when not owner. If owner, clears
 * CO_OWNER = 0, sets CO_LATCH = 1, stores 1 to 0xa2715d15 then 0 to
 * 0xa2715d00 WITHOUT waiting, then runs stock 0x60cd5ffb.
 * ========================================================================= */
usbco_pwroff_cable:
    mov  (E140_USBCHG_STP),a0
    cmp  0,a0
    beq  .Lpo_stock
    mov  (H_MAGIC,a0),d0
    cmp  ST_MAGIC,d0
    bne  .Lpo_stock
    call usbco_on_pwroff,[d2,d3,a2,a3],24
.Lpo_stock:
    mov  E140_PWROFF_STR,a0         /* displaced 0x60cd5ffb: mov 0x60f32d0b,a0 */
    jmp  E140_PWROFF_RESUME         /* 0x60cd6001 */

usbco_on_pwroff:
    mov  a0,a2                      /* a2 = ST */
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2
    mov  1,d0
    movbu d0,(CO_CLOSING,a2)        /* R4: set CO_CLOSING ALWAYS, even when not owner */
    movbu (CO_OWNER,a2),d0
    cmp  1,d0
    bne  .Lpo_unlock
    clr  d0
    movbu d0,(CO_OWNER,a2)
    mov  1,d0
    movbu d0,(CO_LATCH,a2)
    movbu d0,(CO_FORCE_LOG,a2)
    movbu d0,(E140_STOP_D15)        /* R1: Event 3 selector; left set until next stock start clears it */
    mov  RSN_STOP_PWROFF,d0
    movbu d0,(CO_EVENT_RSN,a2)
    movbu d0,(CO_LAST_RSN,a2)
    mov  (CO_STOP_CNT,a2),d0
    inc  d0
    mov  d0,(CO_STOP_CNT,a2)
    clr  d0
    movbu d0,(E140_PERM_VAL)        /* clear 0xa2715d00 without waiting */
.Lpo_unlock:
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * usbco_ensure_st() -> a0 = ST (4096 B shared heap block at E140_USBCHG_STP),
 * or NULL on allocation failure / corrupt magic. Frame [d2,a2],12.
 * ========================================================================= */
usbco_ensure_st:
    mov  (E140_USBCHG_STP),a2
    cmp  0,a2
    bne  .Les_chk
    mov  ST_SIZE,d0
    call E140_MALLOC,[],4
    cmp  0,a0
    beq  .Les_null
    mov  a0,a2
    mov  ST_SIZE/4,d2
    clr  d0
1:  mov  d0,(a0)
    inc4 a0
    add  -1,d2
    bne  1b
    mov  ST_MAGIC,d0
    mov  d0,(H_MAGIC,a2)
    mov  a2,(E140_USBCHG_STP)
.Les_chk:
    mov  (H_MAGIC,a2),d0
    cmp  ST_MAGIC,d0
    bne  .Les_null
    mov  a2,a0
    ret  [d2,a2],12
.Les_null:
    mov  0,a0
    ret  [d2,a2],12

/* =========================================================================
 * usbco_do_stop(a2 = ST, d0 = reason, d1 = set_latch)
 *   set_latch != 0: set CO_LATCH = 1 (stay stopped until cable has been out)
 * Acts ONLY when CO_OWNER == 1.
 * R1: stores 1 to 0xa2715d15 then 0 to 0xa2715d00; never clears 0xa2715d15.
 * R3: unconditionally runs stock 0x600607fd once after releasing bus_lock,
 *     whatever 0xa2715d1e is. Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
usbco_do_stop:
    mov  d0,d3                      /* d3 = reason */
    mov  d1,a3                      /* a3 = set_latch */
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2                      /* d2 = bus_lock token */
    movbu (CO_OWNER,a2),d0
    cmp  1,d0
    bne  .Lds_not_owner
    clr  d0
    movbu d0,(CO_OWNER,a2)
    mov  a3,d0
    cmp  0,d0
    beq  1f
    mov  1,d0
    movbu d0,(CO_LATCH,a2)
1:  movbu d3,(CO_EVENT_RSN,a2)
    movbu d3,(CO_LAST_RSN,a2)
    mov  1,d0
    movbu d0,(CO_FORCE_LOG,a2)
    movbu d0,(E140_STOP_D15)        /* R1: 0xa2715d15 = 1 -> Event 3 -> 0x600600f0 (left set) */
    mov  (CO_STOP_CNT,a2),d0
    inc  d0
    mov  d0,(CO_STOP_CNT,a2)
    clr  d0
    movbu d0,(E140_PERM_VAL)        /* 0xa2715d00 = 0 */
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8

    call E140_CHG_SM,[d2,d3],12     /* R3: always run 0x600607fd once (outside lock) */
    bra  .Lds_ret

.Lds_not_owner:
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
.Lds_ret:
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * usbco_pre_tick(a2 = ST): main Part B controller, called every BCHK_MAIN
 * tick BEFORE stock 0x600607fd (also when 0xa2715d1e == 0).
 * Frame [d2,d3,a2,a3],36 + local add -28,sp.
 * ========================================================================= */
usbco_pre_tick:
    add  -28,sp

    /* Read OS time (ms) and SM enable byte (0xa2715d1e) */
    clr  d0
    mov  d0,(L_T0,sp)
    mov  d0,(L_T1,sp)
    mov  sp,a0
    add  L_T0,a0
    call E140_GET_TIM,[a2,a3],12
    movbu (E140_EN_VAL),d0
    mov  d0,(L_EN,sp)

    /* One-shot opt-in probe for C:\EM10MOD\USBCHG.ON (safe BCHK_MAIN file context; skipped while closing, R5) */
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  .Lpt_cable
    movbu (CO_OPTIN,a2),d0
    cmp  0,d0
    bne  .Lpt_cable
    mov  (E140_MEDIA_STATUS),d0
    cmp  0xf000,d0
    bne  .Lpt_cable                 /* SD not mounted yet */
    movhu (E140_USB_IP_STATE),d0
    cmp  0,d0
    bne  .Lpt_cable                 /* never touch SD during active USB data session */
    call E140_UC_DEV_STATE,[d2],8
    cmp  0,d0
    bne  .Lpt_cable                 /* DevLink/card busy */
    mov  s_co_path,a0
    mov  s_co_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Lpt_opt_absent
    call E140_FCLOSE,[d2,a2,a3],16
    mov  1,d0
    movbu d0,(CO_OPTIN,a2)
    bra  .Lpt_cable
.Lpt_opt_absent:
    mov  2,d0
    movbu d0,(CO_OPTIN,a2)

.Lpt_cable:
    /* Read physical cable presence: 0x60116927(0x400) == 0 -> cable in; != 0 -> cable out */
    mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    cmp  0,d0
    beq  .Lpt_cable_in

    /* Cable physically OUT: reset insertion counters (incl. R2 totals), clear closing/latch */
    clr  d0
    movhu d0,(CO_CABLE_TICKS,a2)
    movbu d0,(CO_SRC_PROBED,a2)
    movhu d0,(CO_PAUSED_TICKS,a2)
    movhu d0,(CO_TOTAL_TICKS,a2)
    mov  d0,(CO_TOTAL_MS,a2)
    /* R4: only an unplug clears CO_CLOSING; if closing was set, write NO stock RAM on this tick */
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2
    movbu (CO_CLOSING,a2),d3
    clr  d0
    movbu d0,(CO_CLOSING,a2)
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
    cmp  0,d3
    beq  .Lpt_unplug_normal
    clr  d0
    movbu d0,(CO_LATCH,a2)
    jmp  .Lpt_ret

.Lpt_unplug_normal:
    movbu (CO_OWNER,a2),d1
    cmp  1,d1
    bne  .Lpt_unplug_unowned
    /* We owned the charge -> stop cleanly (unplug itself clears latch & 0xa2715d04) */
    mov  RSN_STOP_UNPLUG,d0
    clr  d1                         /* set_latch = 0 */
    call usbco_do_stop,[d2,d3,a2,a3],24
    clr  d0
    movbu d0,(CO_LATCH,a2)
    movhu d0,(E140_SRC_TYPE)        /* Decision 7: store 0 to 0xa2715d04 on unplug */
    movbu d0,(E140_PHY_CACHE_FLG)
    jmp  .Lpt_ret

.Lpt_unplug_unowned:
    clr  d0
    movbu d0,(CO_LATCH,a2)          /* cable has been out -> clear prior stop latch */
    /* Never touch stock RAM if an unowned stock charge is active */
    movbu (E140_PERM_VAL),d1
    cmp  0,d1
    bne  .Lpt_ret_jmp
    movhu d0,(E140_SRC_TYPE)        /* Decision 7: store 0 to 0xa2715d04 so old 4 can't be reused */
.Lpt_ret_jmp:
    jmp  .Lpt_ret

.Lpt_cable_in:
    /* R4: while closing is set, write NO stock RAM and start nothing */
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  .Lpt_ret_jmp
    /* Increment cable-present ticks (saturating u16) */
    movhu (CO_CABLE_TICKS,a2),d0
    mov  0xffff,d1
    cmp  d1,d0
    beq  1f
    inc  d0
    movhu d0,(CO_CABLE_TICKS,a2)
1:
    /* Sample screen classification & heat diagnostic */
    movhu (E140_HEAT_STATE),d0
    cmp  255,d0
    bcs  2f
    mov  255,d0
2:  movbu d0,(CO_LAST_HEAT,a2)
    call usbco_check_screen,[d2,d3,a2,a3],24
    mov  d0,(L_SCR,sp)

    /* Branch on ownership */
    movbu (CO_OWNER,a2),d0
    cmp  1,d0
    beq  .Lpt_owned
    jmp  .Lpt_try_start

/* -------------------------------------------------------------------------
 * OWNED PATH (CO_OWNER == 1): check every Decision 6 & 8 stop condition.
 * ------------------------------------------------------------------------- */
.Lpt_owned:
    /* If stock externally cleared 0xa2715d00 (e.g. key-edge msg 10), release ownership safely */
    movbu (E140_PERM_VAL),d0
    cmp  0,d0
    bne  1f
    clr  d0
    movbu d0,(CO_OWNER,a2)
    mov  1,d0
    movbu d0,(CO_LATCH,a2)
    jmp  .Lpt_ret
1:
    /* Increment per-start ticks (NTC grace) AND per-insertion total ticks (R2, paused ticks included) */
    movhu (CO_CHG_TICKS,a2),d0
    mov  0xffff,d1
    cmp  d1,d0
    beq  3f
    inc  d0
    movhu d0,(CO_CHG_TICKS,a2)
3:  movhu (CO_TOTAL_TICKS,a2),d0
    mov  0xffff,d1
    cmp  d1,d0
    beq  4f
    inc  d0
    movhu d0,(CO_TOTAL_TICKS,a2)
4:
    /* Decision 6: paused SM (0xa2715d1e == 0) -> count consecutive ticks, stop at 30 */
    mov  (L_EN,sp),d0
    cmp  1,d0
    beq  .Low_en_ok
    movhu (CO_PAUSED_TICKS,a2),d0
    inc  d0
    movhu d0,(CO_PAUSED_TICKS,a2)
    cmp  PAUSE_MAX_TICKS,d0
    bcs  .Low_chk_opt
    mov  RSN_STOP_PAUSED,d0
    mov  1,d1                       /* set_latch = 1 */
    call usbco_do_stop,[d2,d3,a2,a3],24
    jmp  .Lpt_ret
.Low_en_ok:
    clr  d0
    movhu d0,(CO_PAUSED_TICKS,a2)

.Low_chk_opt:
    /* Opt-in must remain 1 */
    movbu (CO_OPTIN,a2),d0
    cmp  1,d0
    bne  .Low_stop_err

    /* Source type must remain 4 */
    movhu (E140_SRC_TYPE),d0
    cmp  4,d0
    bne  .Low_stop_src

    /* Battery level: stop if < 5 or > 100 (Decision 8) */
    movhu (E140_BAT_LVL),d0
    cmp  5,d0
    bcs  .Low_stop_bat
    cmp  101,d0
    bcc  .Low_stop_bat

    /* Camera heat state: stop if >= 2 */
    movhu (E140_HEAT_STATE),d0
    cmp  2,d0
    bcc  .Low_stop_heat

    /* Movie recording active or unknown state */
    call usbco_is_movie,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Low_stop_movie

    /* USB data session active or NULL DevLink */
    call usbco_is_usbdata,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Low_stop_usbdata

    /* Screen check: 0 = NULL/unknown (latch), 1 = left shooting/USB menu (NO latch!), 2/3 = ok */
    mov  (L_SCR,sp),d0
    cmp  0,d0
    beq  .Low_stop_null
    cmp  1,d0
    beq  .Low_stop_screen

    /* Charge state 0xa2715d02: stop on 4 (full), 5 (temp), 6 (error), 1 after 40 ticks, or unknown */
    movhu (E140_CHG_STATE),d0
    cmp  4,d0
    beq  .Low_stop_full
    cmp  5,d0
    beq  .Low_stop_temp
    cmp  6,d0
    beq  .Low_stop_err
    cmp  1,d0
    bne  .Low_chk_chg_known
    movhu (CO_CHG_TICKS,a2),d1
    cmp  NTC_GRACE_TICKS + 1,d1
    bcc  .Low_stop_ntc              /* > 40 ticks in state 1 -> stop */
    bra  .Low_chk_time
.Low_chk_chg_known:
    cmp  2,d0
    beq  .Low_chk_time
    cmp  3,d0
    bne  .Low_stop_err              /* unknown charge state -> stop */

.Low_chk_time:
    /* R2: > 30 minutes total per cable insertion (CO_TOTAL_TICKS > 1800 OR CO_TOTAL_MS + elapsed >= 1,800,000 ms) */
    movhu (CO_TOTAL_TICKS,a2),d0
    cmp  MAX_CHG_TICKS + 1,d0
    bcc  .Low_stop_time
    mov  (CO_TOTAL_MS,a2),d1
    mov  MAX_CHG_MS,d2
    cmp  d2,d1
    bcc  .Low_stop_time
    mov  (L_T0,sp),d0
    mov  (CO_START_MS,a2),d3
    sub  d3,d0
    cmp  d2,d0
    bcc  .Low_stop_time
    add  d1,d0
    cmp  d2,d0
    bcc  .Low_stop_time

.Low_chk_i2c:
    /* Unreadable charger check every tick when en == 1 (read Control0 0x39 via stock 0x60060b88) */
    mov  (L_EN,sp),d0
    cmp  1,d0
    bne  .Lpt_ret
    mov  2,d0                       /* read only */
    mov  0x39,d1                    /* Control0 */
    mov  19,a0
    call E140_CHG_I2C,[d2,d3,a2],28
    mov  0xffff,d1
    cmp  d1,d0
    beq  .Low_stop_unread
    jmp  .Lpt_ret

.Low_stop_src:
    mov  RSN_STOP_SRC,d0
    bra  .Low_stop_latched
.Low_stop_bat:
    mov  RSN_STOP_BAT,d0
    bra  .Low_stop_latched
.Low_stop_heat:
    mov  RSN_STOP_HEAT,d0
    bra  .Low_stop_latched
.Low_stop_movie:
    mov  RSN_STOP_MOVIE,d0
    bra  .Low_stop_latched
.Low_stop_usbdata:
    mov  RSN_STOP_USBDATA,d0
    bra  .Low_stop_latched
.Low_stop_null:
    mov  RSN_STOP_NULL,d0
    bra  .Low_stop_latched
.Low_stop_full:
    mov  RSN_STOP_FULL,d0
    bra  .Low_stop_latched
.Low_stop_temp:
    mov  RSN_STOP_TEMP,d0
    bra  .Low_stop_latched
.Low_stop_err:
    mov  RSN_STOP_ERR,d0
    bra  .Low_stop_latched
.Low_stop_ntc:
    mov  RSN_STOP_NTC,d0
    bra  .Low_stop_latched
.Low_stop_time:
    mov  RSN_STOP_TIME,d0
    bra  .Low_stop_latched
.Low_stop_unread:
    mov  RSN_STOP_UNREAD,d0
    bra  .Low_stop_latched
.Low_stop_screen:
    /* R2: bank elapsed session ms into CO_TOTAL_MS before non-latching screen-leave stop */
    mov  (L_T0,sp),d0
    mov  (CO_START_MS,a2),d1
    sub  d1,d0
    mov  MAX_CHG_MS,d1
    cmp  d1,d0
    bcc  1f
    mov  (CO_TOTAL_MS,a2),d2
    cmp  d1,d2
    bcc  1f
    add  d2,d0
    cmp  d1,d0
    bcs  2f
1:  mov  d1,d0
2:  mov  d0,(CO_TOTAL_MS,a2)
    /* Decision 8: leaving shooting screen does NOT latch */
    mov  RSN_STOP_SCREEN,d0
    clr  d1                         /* set_latch = 0 */
    call usbco_do_stop,[d2,d3,a2,a3],24
    jmp  .Lpt_ret

.Low_stop_latched:
    mov  1,d1                       /* set_latch = 1 */
    call usbco_do_stop,[d2,d3,a2,a3],24
    jmp  .Lpt_ret

/* -------------------------------------------------------------------------
 * UNOWNED PATH (CO_OWNER == 0): evaluate all Decision 7 start conditions.
 * Never act if stock charge is already active (0xa2715d00 != 0).
 * ------------------------------------------------------------------------- */
.Lpt_try_start:
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  .Lpt_ret                   /* R4: closing set -> never write stock RAM or start */
    movbu (E140_PERM_VAL),d0
    cmp  0,d0
    bne  .Lpt_ret                   /* stock charge active -> never touch */
    movbu (CO_LATCH,a2),d0
    cmp  0,d0
    bne  .Lpt_ret                   /* latched until cable unplugged */
    mov  (L_EN,sp),d0
    cmp  1,d0
    bne  .Lpt_ret                   /* SM paused -> don't start */
    movbu (CO_OPTIN,a2),d0
    cmp  1,d0
    bne  .Lpt_ret                   /* EM10MOD/USBCHG.ON required */
    movhu (CO_CABLE_TICKS,a2),d0
    cmp  CABLE_MIN_TICKS,d0
    bcs  .Lpt_ret                   /* cable present < 3 ticks */
    /* R2: refuse restart if 30-minute insertion budget already exhausted */
    movhu (CO_TOTAL_TICKS,a2),d0
    cmp  MAX_CHG_TICKS,d0
    bcc  .Lpt_ret
    mov  (CO_TOTAL_MS,a2),d0
    cmp  MAX_CHG_MS,d0
    bcc  .Lpt_ret

    /* If boot-with-cable left 0xa2715d04 == 0 and PHY unprobed, run fresh 0x60060aa5 once */
    movhu (E140_SRC_TYPE),d0
    cmp  0,d0
    bne  .Lts_chk_src
    movbu (CO_SRC_PROBED,a2),d0
    cmp  0,d0
    bne  .Lpt_ret
    movhu (E140_USB_IP_STATE),d0
    cmp  0,d0
    bne  .Lpt_ret
    movbu (E140_PHY_CACHE_FLG),d0
    cmp  0,d0
    bne  .Lpt_ret
    mov  1,d0
    movbu d0,(CO_SRC_PROBED,a2)
    call E140_USB_SRC_CHECK,[],4    /* 0x60060aa5: writes fresh src to 0xa2715d04 */
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  .Lpt_ret                   /* R4: power-off arrived during slow source check */

.Lts_chk_src:
    movhu (E140_SRC_TYPE),d0
    cmp  4,d0
    bne  .Lpt_ret                   /* source type must be 4 */

    /* Battery level: must be known stock value >= 30 (strictly {30, 60, 100}) */
    movhu (E140_BAT_LVL),d0
    cmp  30,d0
    beq  .Lts_bat_ok
    cmp  60,d0
    beq  .Lts_bat_ok
    cmp  100,d0
    bne  .Lpt_ret
.Lts_bat_ok:
    /* Heat state must be < 2 (0 or 1) */
    movhu (E140_HEAT_STATE),d0
    cmp  2,d0
    bcc  .Lpt_ret

    /* Screen must be Shooting (2) or USB select menu (3); refuse NULL/unknown (0) and other (1) */
    mov  (L_SCR,sp),d0
    cmp  2,d0
    beq  .Lts_scr_ok
    cmp  3,d0
    bne  .Lpt_ret
.Lts_scr_ok:
    /* No movie */
    call usbco_is_movie,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Lpt_ret

    /* No USB data session (and DevLink non-NULL) */
    call usbco_is_usbdata,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Lpt_ret

    /* Charger chip must be readable before starting (Control0 0x39 != 0xffff) */
    mov  2,d0
    mov  0x39,d1
    mov  19,a0
    call E140_CHG_I2C,[d2,d3,a2],28
    mov  0xffff,d1
    cmp  d1,d0
    beq  .Lpt_ret

    /* R4: all slow checks done; under bus_lock(0) re-read closing, latch, en, perm, cable, source;
     * only then set CO_OWNER = 1 and call 0x60060a0c(1) (proven byte-stores-only, lock-safe). */
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2                      /* d2 = bus_lock token */
    movbu (CO_CLOSING,a2),d0
    cmp  0,d0
    bne  .Lts_unlock_abort
    movbu (CO_LATCH,a2),d0
    cmp  0,d0
    bne  .Lts_unlock_abort
    movbu (E140_EN_VAL),d0
    cmp  1,d0
    bne  .Lts_unlock_abort
    movbu (E140_PERM_VAL),d0
    cmp  0,d0
    bne  .Lts_unlock_abort
    mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24   /* fast RAM/ROM table read, lock-safe */
    cmp  0,d0
    bne  .Lts_unlock_abort
    movhu (E140_SRC_TYPE),d0
    cmp  4,d0
    bne  .Lts_unlock_abort

    /* ALL Decision 7 + R4 locked re-reads passed -> start via L1 0x60060a0c(1) under lock! */
    mov  1,d0
    movbu d0,(CO_OWNER,a2)
    movbu d0,(CO_EVENT_RSN,a2)      /* RSN_START = 1 */
    movbu d0,(CO_LAST_RSN,a2)
    movbu d0,(CO_FORCE_LOG,a2)
    clr  d0
    movhu d0,(CO_CHG_TICKS,a2)
    movhu d0,(CO_PAUSED_TICKS,a2)
    mov  (L_T0,sp),d0
    mov  d0,(CO_START_MS,a2)
    mov  (CO_START_CNT,a2),d0
    inc  d0
    mov  d0,(CO_START_CNT,a2)
    mov  1,d0
    call E140_CHG_START,[d2],20     /* 0x60060a0c(1) — Layer L1 ONLY (byte stores only) */
.Lts_unlock_abort:
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8

.Lpt_ret:
    add  28,sp
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * usbco_check_screen(a2 = ST) -> d0:
 *   0 = NULL pointer or unknown screen index (>= 8) -> refuse / latch stop
 *   1 = valid non-shooting screen (Play/HDMI/WiFi/Misc/PC active) -> stop no latch
 *   2 = Shooting (idx == 2, obj != NULL)
 *   3 = USB select menu (pcobj != NULL, u16 *(pcobj+172) == 0x6002, idx != 5)
 * Also updates CO_LAST_SCR. Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
usbco_check_screen:
    mov  255,d0
    movbu d0,(CO_LAST_SCR,a2)
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  .Lcs_null                  /* NULL mgr -> refuse */
    mov  (80,a0),d2                 /* active main SubApp index */
    cmp  8,d2
    bcc  .Lcs_null                  /* unknown index >= 8 -> refuse */
    movbu d2,(CO_LAST_SCR,a2)

    /* USB SubApp state (table 0x60f3fee8): 0x6000 = entry step, 0x6002 = USB menu open (service 0x8d, seen on camera),
     * 0x6003..0x6008 = PC / print / camera control, 0x6009..0x600c = leaving or waiting. Its object exists from start-up with
     * an uninitialised state, so anything outside 0x6000..0x600f means "no USB screen" */
    mov  (E140_PCAPP_MGR),a1
    cmp  0,a1
    beq  .Lcs_main
    mov  (88,a1),a1
    cmp  0,a1
    beq  .Lcs_main
    movhu (172,a1),d0
    mov  0x6002,d1
    cmp  d1,d0
    bne  .Lcs_pc_other
    cmp  5,d2                       /* never allow during MISC (power-off/sleep/firmup/charge) */
    beq  .Lcs_other
    mov  3,d0                       /* USB select menu */
    ret  [d2,d3,a2,a3],24
.Lcs_pc_other:
    mov  0x6000,d1
    cmp  d1,d0
    bcs  .Lcs_main
    mov  0x600f,d1
    cmp  d1,d0
    bls  .Lcs_other                 /* any other USB screen state -> not allowed */

.Lcs_main:
    cmp  2,d2                       /* idx 2 = Shooting */
    bne  .Lcs_other
    mov  (76,a0),a1                 /* active SubApp object */
    cmp  0,a1
    beq  .Lcs_null                  /* NULL SubApp object -> refuse */
    mov  2,d0
    ret  [d2,d3,a2,a3],24

.Lcs_other:
    mov  1,d0
    ret  [d2,d3,a2,a3],24

.Lcs_null:
    clr  d0
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * usbco_is_movie() -> d0 = 1 if movie recording active OR unknown movie state,
 * 0 if clean idle. Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
usbco_is_movie:
    mov  (E140_MOVIE_STATE),d0
    cmp  34,d0
    bcc  .Lmv_yes                   /* unknown sequencer value >= 34 -> refuse */
    cmp  15,d0
    bcs  .Lmv_ca
    cmp  19,d0
    bcs  .Lmv_yes                   /* 15..18 = movie recording/stopping */
.Lmv_ca:
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  .Lmv_no
    mov  (76,a0),a1
    cmp  0,a1
    beq  .Lmv_no
    mov  (172,a1),d0
    mov  0x5306,d1
    cmp  d1,d0
    beq  .Lmv_yes                   /* CA movie recording state 0x5306 */
.Lmv_no:
    clr  d0
    ret  [d2,d3,a2,a3],24
.Lmv_yes:
    mov  1,d0
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * usbco_is_usbdata() -> d0 = 1 if any USB data session active, 0 if clean idle.
 * Note: E140_DEVLINK_PTR (0x61fa90a8) is a lazy singleton (0x60783377) that stays
 * NULL until first DevLink use; uc_dev_state checks it whenever non-NULL.
 * Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
usbco_is_usbdata:
    movhu (E140_USB_IP_STATE),d0
    cmp  0,d0
    bne  .Lud_yes                   /* USB device IP active */
    call E140_UC_DEV_STATE,[d2],8
    and  0xfe,d0                    /* bits 1..7 = DevLink USB session/mount flags (bit 0 is MEDIA_STATUS) */
    cmp  0,d0
    bne  .Lud_yes
    mov  (E140_PCAPP_MGR),a0
    cmp  0,a0
    beq  .Lud_no
    mov  (88,a0),a1
    cmp  0,a1
    beq  .Lud_no
    movhu (172,a1),d0
    mov  0x6003,d1
    cmp  d1,d0
    bcs  .Lud_no
    mov  0x6008,d1
    cmp  d1,d0
    bls  .Lud_yes                   /* 0x6003..0x6008: PC, print or camera control session */
.Lud_no:
    clr  d0
    ret  [d2,d3,a2,a3],24
.Lud_yes:
    mov  1,d0
    ret  [d2,d3,a2,a3],24

/* Read-only data (audited separately from code).
 * Trailing space on "USBCHG.ON " matches E140 fileif.c's 3-char extension rule on FAT32 and exFAT. */
    .balign 4
co_data:
s_co_path:
    .asciz "C:\\EM10MOD\\USBCHG.ON "
s_co_rb:
    .asciz "rb"
    .balign 4
