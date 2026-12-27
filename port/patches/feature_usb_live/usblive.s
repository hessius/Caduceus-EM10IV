/* Part A: keep live view with a wall adapter plugged in (--usb-live, port/docs/usb_charging_phase2.md).
 *
 * Lives in the Section 1 extension (read-only at run time; zero image stores; zero `clr aN`).
 * Off by default; requires C:\EM10MOD\USBLIVE.ON on the card (read once at start-up through
 * feature_sd_loader's sd_gate HLS_TID safe file context, with a one-shot fallback in
 * startServiceBootSubAppStateBoot if MediaMountEnd completes before sd_gate fires).
 *
 * Strictly Part A only:
 *   - NEVER writes any charger register, NEVER touches 0xa2715d00, NEVER calls start/stop charge.
 *   - NEVER fakes "no cable" at 0x60116927.
 *   - Skips the USB menu ONLY when OPTIN == 1 AND a fresh source-type check (0x60060aa5 ->
 *     0x60023639 -> 0x60023710, NOT cached 0xa2715d04) returns 4, and USB device IP
 *     (0x6233921c) is 0. Every other result (0/2/3 or missing USBLIVE.ON) is 100% stock.
 *
 * Fixed .bss RAM (2 B, 0xa2682ce6..0xa2682ce7, cleared to 0 at every boot by stock hw_fill_zero):
 *   +0 (0xa2682ce6) u8 UL_FLAGS  bits [1:0]=OPTIN (0 unprobed, 1 present, 2 absent),
 *                                bit  [2]  =SUPP  (0 normal, 1 suppressed wall-adapter session),
 *                                bits [6:4]=LAST_SRC (0..4 diagnostic last 0x60060aa5 result).
 *                                All writes serialized under bus_lock(0) via ul_update_flags.
 *   +1 (0xa2682ce7) u8 UL_BUSY   0 = idle, 1 = fresh source-type check in progress.
 */

.am33_2
.text
.global _start
.global ul_probe_stub
.global ul_update_flags
.global ul_probe
.global ul_check_wall
.global ul_hfw_conn
.global ul_hfw_disc
.global ul_boot_hook
.global ul_is_usb
.global ul_data

_start:

/* =========================================================================
 * ul_probe_stub: chained from sd_loader's do_debug (HLS_TID safe file context,
 * COPIED == 0x1ff, MEDIA_STATUS == 0xf000), a0 = a3 = P.
 * ========================================================================= */
ul_probe_stub:
    call ul_probe,[d2,d3,a2,a3],36
    mov  a3,a0
    jmp  E140_UL_NEXT

/* =========================================================================
 * ul_update_flags(d0 = keep_mask, d1 = set_bits) -> d0 = old UL_FLAGS.
 * Atomically updates E140_UL_FLAGS under bus_lock(0): new = (old & d0) | d1.
 * Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
ul_update_flags:
    mov  d0,d2
    mov  d1,d3
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,a2
    movbu (E140_UL_FLAGS),d0
    mov  d0,a3
    and  d2,d0
    or   d3,d0
    movbu d0,(E140_UL_FLAGS)
    mov  a2,d0
    call E140_BUS_UNLOCK,[d2],8
    mov  a3,d0
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * ul_probe(): probe C:\EM10MOD\USBLIVE.ON once at start-up (read-only).
 * Frame [d2,d3,a2,a3],36.
 * ========================================================================= */
ul_probe:
    movbu (E140_UL_FLAGS),d0
    and  3,d0
    cmp  0,d0
    bne  .Lpr_ret                   /* already probed this boot */
    mov  (E140_MEDIA_STATUS),d0
    cmp  0xf000,d0
    bne  .Lpr_ret                   /* SD not mounted yet */
    movhu (E140_USB_IP_STATE),d0
    cmp  0,d0
    bne  .Lpr_ret                   /* never touch SD during active USB data session */

    mov  s_ul_path,a0
    mov  s_ul_rb,a1
    call E140_FOPEN,[],4
    cmp  0,a0
    beq  .Lpr_absent
    call E140_FCLOSE,[d2,a2,a3],16
    mov  0xfc,d0
    mov  1,d1
    call ul_update_flags,[d2,d3,a2,a3],24
    bra  .Lpr_ret
.Lpr_absent:
    mov  0xfc,d0
    mov  2,d1
    call ul_update_flags,[d2,d3,a2,a3],24
.Lpr_ret:
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * ul_check_wall() -> d0 = 1 ONLY if OPTIN == 1, cable physically present,
 * USB device IP idle (0x6233921c == 0), and fresh 0x60060aa5() returns 4.
 * Serialized across HLS_TID and CA_MAIN via UL_BUSY (never holds bus_lock
 * while sleeping). Frame [d2,d3,a2,a3],24 + local add -8,sp.
 * ========================================================================= */
ul_check_wall:
    add  -8,sp
    movbu (E140_UL_FLAGS),d0
    and  3,d0
    cmp  1,d0
    bne  .Lcw_no
    mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Lcw_no                    /* no cable (0x400 != 0) */
    call E140_USB_IP_FN,[],0
    exthu d0
    cmp  0,d0
    bne  .Lcw_no                    /* active USB data session: refuse to touch PHY */

    /* Acquire UL_BUSY with bounded wait (50 * 20 ms = 1 s max) */
    mov  50,d0
    mov  d0,(4,sp)
.Lcw_lock:
    clr  d0
    call E140_BUS_LOCK,[d2],8
    mov  d0,d2
    movbu (E140_UL_BUSY),d0
    cmp  0,d0
    bne  .Lcw_contend
    mov  1,d0
    movbu d0,(E140_UL_BUSY)
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
    bra  .Lcw_do
.Lcw_contend:
    mov  d2,d0
    call E140_BUS_UNLOCK,[d2],8
    mov  (4,sp),d0
    add  -1,d0
    mov  d0,(4,sp)
    cmp  0,d0
    beq  .Lcw_no                    /* timed out -> fail safe to stock */
    mov  20,d0
    call E140_DLY_TSK,[d2],8
    bra  .Lcw_lock

.Lcw_do:
    /* Re-check USB device IP before calling 0x60060aa5 */
    call E140_USB_IP_FN,[],0
    exthu d0
    cmp  0,d0
    bne  .Lcw_unlock_no
    call E140_USB_SRC_CHECK,[],4    /* 0x60060aa5: fresh PHY probe if 0x623392a8==0 */
    mov  d0,d2
    mov  d2,d1
    and  7,d1
    asl  4,d1
    mov  0x8f,d0
    call ul_update_flags,[d2,d3,a2,a3],24
    clr  d0
    movbu d0,(E140_UL_BUSY)
    cmp  4,d2
    bne  .Lcw_no
    mov  1,d0
    bra  .Lcw_ret
.Lcw_unlock_no:
    clr  d0
    movbu d0,(E140_UL_BUSY)
.Lcw_no:
    clr  d0
.Lcw_ret:
    add  8,sp
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * Hook 1a (Sec 5, 0x6076f100, OlyHfwDevPower connect & boot 0x02000400, HLS_TID):
 * Skip emitting HFW event 7 (OLY_USB_CONNECTED) only when ul_check_wall() == 1.
 * ========================================================================= */
ul_hfw_conn:
    call ul_check_wall,[d2,d3,a2,a3],24
    cmp  1,d0
    bne  .Lhc_stock
    mov  0xfb,d0
    mov  4,d1
    call ul_update_flags,[d2,d3,a2,a3],24
    jmp  E140_HFW_RET1              /* 0x6076f12b: mov 1,d0; ret [d2,a2,a3],24 */
.Lhc_stock:
    mov  0xfb,d0
    clr  d1
    call ul_update_flags,[d2,d3,a2,a3],24
    call E140_GET_SYSEVT,[],4       /* displaced 0x6076f100: call 0x6081e646,[],4 */
    mov  7,d0                       /* displaced 0x6076f107: mov 7,d0 */
    jmp  E140_HFW_POST              /* 0x6076f123: clr d1; call 0x6081f1a5 */

/* =========================================================================
 * ul_on_unplug() -> d0 = 1 if HFW event 8 (OLY_USB_DISCONNECTED) must be
 * suppressed (we suppressed connect and CA is not in Boot or Misc/Charge).
 * Frame [d2,d3,a2,a3],24.
 * ========================================================================= */
ul_on_unplug:
    /* Belt-and-suspenders: if cable is physically out, clear PHY cache byte 0x623392a8
     * (stock 0x60c59bd3 also clears it on rising edge of key 0x400). */
    mov  0x400,d0
    call E140_KEY_STATE,[d2,d3,a2,a3],24
    cmp  0,d0
    beq  1f
    clr  d0
    movbu d0,(E140_PHY_CACHE_FLG)
1:  mov  0xfb,d0
    clr  d1
    call ul_update_flags,[d2,d3,a2,a3],24
    and  4,d0
    cmp  4,d0
    bne  .Lou_emit                  /* connect was not suppressed -> stock event 8 */

    /* Never suppress unplug when in Boot (0) or Misc / PowerOff / SubAppStateCharge (5) */
    mov  (E140_SUBAPP_MGR),a0
    cmp  0,a0
    beq  .Lou_emit
    mov  (80,a0),d0                 /* active SubApp index */
    cmp  0,d0
    beq  .Lou_emit
    cmp  5,d0
    beq  .Lou_emit
    mov  1,d0                       /* Shooting/Play/PlayHdmi/WiFi: suppress event 8 (prevents 0x60cd89ae power-off) */
    ret  [d2,d3,a2,a3],24
.Lou_emit:
    clr  d0
    ret  [d2,d3,a2,a3],24

/* =========================================================================
 * Hook 1b (Sec 5, 0x6076f11a, OlyHfwDevPower disconnect, HLS_TID):
 * Suppress HFW event 8 (OLY_USB_DISCONNECTED) only when ul_on_unplug() == 1.
 * ========================================================================= */
ul_hfw_disc:
    call ul_on_unplug,[d2,d3,a2,a3],24
    cmp  0,d0
    bne  .Lhd_skip
    call E140_GET_SYSEVT,[],4       /* displaced 0x6076f11a: call 0x6081e646,[],4 */
    mov  8,d0                       /* displaced 0x6076f121: mov 8,d0 */
    jmp  E140_HFW_POST              /* 0x6076f123 */
.Lhd_skip:
    jmp  E140_HFW_RET1              /* 0x6076f12b */

/* =========================================================================
 * Hook 2 (Sec 6, 0x60cd55a4, startServiceBootSubAppStateBoot, CA_MAIN):
 * Power-on with wall adapter already plugged in: if boot_service_work == 4,
 * ensure USBLIVE.ON was probed once (MEDIA_STATUS == 0xf000), run fresh check,
 * and if src == 4 rewrite boot_service_work to 1 (normal Shooting boot).
 * ========================================================================= */
ul_boot_hook:
    call E140_GET_BOOT_WORK,[],0    /* displaced 0x60cd55a4: call 0x60cd5900,[],0 */
    cmp  4,d0
    bne  .Lbh_out
    call ul_boot_eval,[d2,d3,a2,a3],36
.Lbh_out:
    jmp  E140_BOOT_RESUME           /* 0x60cd55a9: cmp 1,d0; ... */

ul_boot_eval:
    movbu (E140_UL_FLAGS),d0
    and  3,d0
    cmp  0,d0
    bne  1f
    call ul_probe,[d2,d3,a2,a3],36  /* one-shot fallback if sd_gate has not run yet */
1:  call ul_check_wall,[d2,d3,a2,a3],24
    cmp  1,d0
    bne  .Lbe_stock
    mov  0xfb,d0
    mov  4,d1
    call ul_update_flags,[d2,d3,a2,a3],24
    mov  1,d0
    mov  d0,(E140_BOOT_WORK_RAM)    /* 0x6233a26c = 1 (Shooting, so 0x60cd583f sees 1 too) */
    ret  [d2,d3,a2,a3],36
.Lbe_stock:
    mov  4,d0
    ret  [d2,d3,a2,a3],36

/* =========================================================================
 * Hook 3 (Sec 6, 0x60cc9e20, isUsbConnected, CA_MAIN):
 * Keep d0 == 0 100% stock (power-off -> SubAppStateCharge, Boot, Pc).
 * For d0 == 1 (Play/Shoot/HDMI UI transitions that would otherwise kick to
 * req 35 USB menu), return 0 while SUPP == 1 && OPTIN == 1 && USB IP == 0.
 * ========================================================================= */
ul_is_usb:
    mov  d0,d2                      /* displaced 0x60cc9e20 */
    clr  d3                         /* displaced 0x60cc9e21 */
    cmp  1,d2                       /* displaced 0x60cc9e22 */
    bne  .Liu_d0_zero               /* displaced 0x60cc9e24 */
    movbu (E140_UL_FLAGS),d0
    and  7,d0
    cmp  5,d0                       /* OPTIN == 1 (0x01) && SUPP == 1 (0x04) */
    bne  .Liu_d0_one
    movhu (E140_USB_IP_STATE),d0
    cmp  0,d0
    bne  .Liu_d0_one
    jmp  E140_ISUSB_RET0            /* 0x60cc9e6f: mov d3,d0 (=0); ret [d2,d3],12 */
.Liu_d0_one:
    jmp  E140_ISUSB_CONT1           /* 0x60cc9e26 */
.Liu_d0_zero:
    jmp  E140_ISUSB_CONT0           /* 0x60cc9e39 */

/* Read-only data (audited separately from code).
 * NOTE: E140's stock fopen path parser (fileif.c) always splits the last 3 bytes as the 8.3 extension
 * ("USBLIVE.ON" -> "USBLIV.EON" -> NULL on both FAT32 and exFAT). A single trailing space ("USBLIVE.ON ")
 * gives extension "ON ", which matches the real file EM10MOD/USBLIVE.ON on BOTH FAT32 and exFAT (emulator-only). */
    .balign 4
ul_data:
s_ul_path:
    .asciz "C:\\EM10MOD\\USBLIVE.ON "
s_ul_rb:
    .asciz "rb"
    .balign 4
