/* High Res Shot, firmware side: switches the camera's own 8-frame sensor-shift burst on in the High Res drive and hands
 * the frames to merge.s. After the E-P7's patches/high_res/hr.s.in (caduceus-ep7, Apache-2.0; see NOTICE); every address
 * and structure offset was found again in the E140 image (port/docs/high_res.md). Differences from the E-P7:
 *   - no file on the card: this code and the merge are in the Section 1 extension, the working memory is one 16 KB heap block B,
 *     taken at the first High Res shot (pointer at HR_B, checked by hr_b before every use);
 *   - no hook in the property lookup (resident code here): hr_sid switches the PARAMDT override of property 0xF0C1 on for a High Res
 *     sequence, and hr_off takes it away once the camera is no longer set to High Res;
 *   - two settings of Shooting Menu 1 (patch.py): High Res Shot (775) and Live ND Shooting (875, only in S and M), of which one at a time is
 *     On (hr_sv); ND Number is setting 876. hr_sid puts it into the byte HR_MODE for the burst: 0 High Res, else the frames averaged;
 *     no 14-bit ND modes;
 *   - while one of them is on the camera's own setting rules (patch.py) turn every drive mode into 36 (Silent Single) or 37 (Silent
 *     Custom Timer: its seconds instead of the start delay) and the quality into RAW; hr_ls: the drive list shows these two instead of 30 / 35;
 *   - a start delay stored as 0 is 2 s, one stored as 1 is none, so that 2 s is what a camera has that never set it (the menu's tables fit).
 * With both settings Off every hook runs the stock instructions.
 */
    .am33_2
    .text
    .global _start
_start:

    .global hr_b
hr_b:                                   /* call hr_b,[],4: d0 = 1 and a0 = B when the block is there, else d0 = 0. Uses d0, a0 */
    mov   (HR_B), a0
    mov   a0, d0
    cmp   HR_HEAP_LO, d0
    bcs   1f
    cmp   HR_HEAP_HI, d0
    bcc   1f
    and   3, d0
    bne   1f
    mov   (B_MAGIC, a0), d0
    cmp   HR_MAGIC, d0
    bne   1f
    mov   1, d0
    movbu d0, (B_ONE, a0)               /* the property's value: a stock write of the property while the override is on lands here */
    ret   [], 4
1:
    clr   d0
    ret   [], 4

hr_arm:                                 /* call hr_arm,[d2],8: as hr_b, but takes and prepares the block when there is none */
    call  hr_b, [], 4
    cmp   0, d0
    bne   9f
    mov   16384, d0
    call  E140_malloc, [], 4
    mov   a0, d2
    cmp   0, d2
    beq   8f
    mov   4096, d1
    clr   d0
1:
    mov   d0, (a0)
    inc4  a0
    add   -1, d1
    bne   1b
    mov   d2, a0
    add   B_T_L4, a0
    mov   t_l4, a1
    mov   B_PATH_END - B_T_L4, d1       /* the texts that change: t_l4, then f_path */
2:
    movbu (a1), d0
    movbu d0, (a0)
    inc   a0
    inc   a1
    add   -1, d1
    bne   2b
    mov   d2, a0
    mov   1, d0
    movbu d0, (B_ONE, a0)
    mov   d0, (B_RMODE, a0)
    mov   HR_MAGIC, d0
    mov   d0, (B_MAGIC, a0)
    mov   a0, (HR_B)                    /* last */
    mov   1, d0
    ret   [d2], 8
8:
    clr   d0
9:
    ret   [d2], 8

hr_want:                                /* call hr_want,[],4: d0 = 1 with High Res Shot (775) On, or Live ND Shooting (875) On in S (5) or M (6),
                                           and Bracketing (605) Off, else 0: the conditions of the drive rules in patch.py */
    mov   605, d0
    call  E140_sid_get, [], 4
    cmp   1, d0
    beq   1f
    mov   775, d0
    call  E140_sid_get, [], 4
    cmp   1, d0
    beq   2f
    mov   875, d0
    call  E140_sid_get, [], 4
    cmp   1, d0
    bne   1f
    call  hr_nd, [], 4
    cmp   0, d0
    bne   1f
2:
    mov   1, d0
    ret   [], 4
1:
    clr   d0
    ret   [], 4

    .global hr_gr
hr_gr:                                  /* a condition that greys a menu row, `calls (a0)`: d0 = 1 outside S and M */
    add   -4, sp
    call  hr_nd, [], 4
    ret   [], 4

hr_nd:                                  /* call hr_nd,[],4: d0 = 0 in the exposure modes S and M, else 1 */
    mov   24, d0
    call  E140_sid_get, [], 4
    add   -5, d0
    cmp   2, d0
    mov   1, d0                         /* keeps the flags */
    bcc   1f
    clr   d0
1:
    ret   [], 4

hr_on:                                  /* call hr_on,[],4: d0 = 1 with hr_want and drive mode 36 or 37, else 0 */
    call  hr_want, [], 4
    cmp   0, d0
    beq   1f
    call  hr_dr, [], 4
1:
    ret   [], 4

    .global hr_gd
hr_gd:                                  /* a condition that greys a menu row, `calls (a0)`: d0 = 1 in drive mode 36 (stock) or 37 */
    add   -4, sp
    call  hr_dr, [], 4
    ret   [], 4

hr_dr:                                  /* call hr_dr,[],4: d0 = 1 in drive mode 36 or 37, our two rows (1487 = 1, 87 = 12 or 13), else 0 */
    mov   1487, d0
    call  E140_sid_get, [], 4
    cmp   1, d0
    bne   1f
    mov   87, d0
    call  E140_sid_get, [], 4
    add   -12, d0
    cmp   2, d0
    mov   1, d0                         /* keeps the flags */
    bcs   2f
1:
    clr   d0
2:
    ret   [], 4

    .global hr_grain
hr_grain:                               /* call hr_grain,[],4 (feature_grain, a save job): d0 = 0 in drive mode 36 or 37, else the look's grain level */
    call  hr_dr, [], 4
    cmp   0, d0
    bne   1f
    jmp   E140_gr_level                 /* feature_grain's first function, same frame: its ret goes to our caller */
1:
    clr   d0
    ret   [], 4

hr_hd:                                  /* call hr_hd,[],4: as hr_on, and the quality is RAW alone */
    call  hr_on, [], 4
    cmp   0, d0
    beq   1f
    call  hr_raw, [d2, d3, a2, a3], 28
1:
    ret   [], 4

hr_raw:                                 /* call hr_raw,[d2,d3,a2,a3],28: d0 = 1 when the quality (UI setting 10) is its first value, RAW */
    call  E140_fget, [], 4
    mov   a0, a2
    clr   d0
    mov   d0, (4, sp)
    mov   sp, a1
    add   4, a1
    mov   10, d0
    mov   (a2), a3
    mov   (8, a3), a3
    calls (a3)
    mov   (4, sp), d2
    mov   10, d0
    clr   d1
    mov   a2, a0
    mov   0, a1
    mov   (a2), a3
    mov   (28, a3), a3
    calls (a3)
    cmp   d2, d0
    mov   1, d0                         /* keeps the flags */
    beq   1f
    clr   d0
1:
    ret   [d2, d3, a2, a3], 28

hr_set:                                 /* call hr_set,[d2],8 (a0 = B): property 0xF0C1 reads 1 from now on: the override table as the
                                           stock loader fills it for a line `0xF0C1,1,1` */
    mov   a0, d2
    movhu (HR_OV_FLAG), d0
    cmp   0, d0
    bne   1f
    mov   HR_OV_TABLE, a0               /* no table yet: its 4096 pointers cleared first */
    mov   4096, d0
    call  E140_ovclr, [], 0
1:
    mov   HR_OV_ENTRY, a0
    mov   0xF0C1, d0
    movhu d0, (a0)
    mov   1, d0
    movhu d0, (2, a0)
    add   B_ONE, d2
    mov   d2, (4, a0)
    movhu d0, (HR_OV_FLAG)
    ret   [d2], 8

    .global hr_off
hr_off:                                 /* call hr_off,[],8: when the override is on and the camera is not set to High Res any more, the
                                           property reads its stock value again. Called about 5 times a second in live view */
    movhu (HR_OV_FLAG), d0
    cmp   0, d0
    beq   1f
    mov   (HR_OV_ENTRY + 4), d0
    cmp   0, d0
    beq   1f
    call  hr_on, [], 4
    cmp   0, d0
    bne   1f
    mov   d0, (HR_OV_ENTRY + 4)
1:
    ret   [], 8

    .global hr_st
hr_st:                                  /* the camera's shooting type is set (d0; stock refuses that during a shot). 2, 3 = One Touch WB: the property
                                           reads its stock value from here on, so that the reading is no burst, whenever its shot is prepared */
    mov   d0, (HR_SHTYPE)
    mov   d0, d1
    add   -2, d1
    cmp   2, d1
    bcc   1f
    movhu (HR_OV_FLAG), d1
    cmp   0, d1
    beq   1f
    clr   d1
    mov   d1, (HR_OV_ENTRY + 4)
1:
    jmp   E140_stback

    .global hr_sid
hr_sid:                                 /* JudgeSeqAtt's read of sid 758 (frame of `call sid_get,[],4`): 1 for a High Res sequence.
                                           A One Touch WB reading (shooting type 2 or 3, as stock's
                                           own test at 0x6092E3CC) is one normal shot, never a burst */
    mov   (HR_SHTYPE), d0
    add   -2, d0
    cmp   2, d0
    bcs   1f
    call  hr_hd, [], 4
    cmp   0, d0
    beq   1f
    call  hr_arm, [d2], 8
    cmp   0, d0
    beq   1f
    call  hr_mode, [], 4
    mov   (HR_B), a0
    call  hr_set, [d2], 8
    mov   1, d0
    ret   [], 4
1:                                      /* HR_MODE stays: a merge may still run */
    movhu (HR_OV_FLAG), d0
    cmp   0, d0
    beq   2f
    clr   d0
    mov   d0, (HR_OV_ENTRY + 4)
2:
    mov   758, d0
    jmp   E140_sid_get

hr_mode:                                /* call hr_mode,[],4: HR_MODE = 0 with High Res Shot On, else ND Number (876): 2, 4, or 8 for any other value */
    mov   775, d0
    call  E140_sid_get, [], 4
    cmp   1, d0
    beq   2f
    mov   876, d0
    call  E140_sid_get, [], 4
    cmp   2, d0
    beq   1f
    cmp   4, d0
    beq   1f
    mov   8, d0
    bra   1f
2:
    clr   d0
1:
    movbu d0, (HR_MODE)
    ret   [], 4

hr_hook:                                /* call hr_hook,[],4: d1 as given. merge.s's hook with d0 = B, a0 = the hooked function's sp */
    call  hr_b, [], 4
    cmp   0, d0
    beq   1f
    mov   a0, d0
    mov   sp, a0
    inc4  a0
    mov   hook, a1
    calls (a1)
1:
    ret   [], 4

    .global hr_h
hr_h:                                   /* record layer, the image processor's parameters in d3 */
    mov   d3, d1
    call  hr_hook, [], 4
    mov   d3, a0
    clr   d0
    movbu d0, (5535, a0)
    jmp   E140_hback

    .global hr_j
hr_j:                                   /* record layer, a save job's set-up: a2 = ctx, a3 = cap */
    call  hr_hd, [], 4
    cmp   0, d0
    beq   1f
    clr   d1
    call  hr_hook, [], 4
1:
    clr   d0
    mov   d0, (136, a2)
    jmp   E140_jback

    .global hr_r
hr_r:                                   /* record set-up: (8,sp) cap, (20,sp) ctx */
    call  hr_hd, [], 4
    cmp   0, d0
    beq   1f
    mov   1, d1
    call  hr_hook, [], 4
1:
    mov   (8, sp), a3
    add   24045, a3
    jmp   E140_kback

    .global hr_fo
hr_fo:                                  /* FILECLBK's dispatcher: (12,sp) the request's code; the flags of the `and` go on */
    mov   1313886022, d1
    call  hr_hook, [], 4
    mov   (12, sp), d0
    and   -65536, d0
    jmp   E140_foback

    .global hr_ga
hr_ga:                                  /* frame manager, allocation: d0 = property 0xF0C1, d2 = the frame ID */
    cmp   1, d0
    beq   1f
    jmp   E140_gaback
1:
    mov   d2, d0
    mov   20224, d1                     /* group 0x4F00, the 8 High Res frames */
    mov   256, a0
    jmp   E140_gacall

    .global hr_gb
hr_gb:                                  /* frame manager, group query: flags of `cmp 1,d0` (the same property) */
    beq   1f
    jmp   E140_gbelse
1:
    mov   20224, d0
    call  E140_grp, [d2, d3], 36
    jmp   E140_gbback

    .global hr_c
hr_c:                                   /* take sequencer, continue mode 4, a take request is about to be kept */
    mov   (TK_PREQ), a0
    cmp   0, a0
    beq   1f
    mov   8, d0
    movhu d0, (18, a0)                  /* its frame limit */
1:
    mov   (TK_HELDQ), a0
    jmp   E140_cback

    .global hr_e17
hr_e17:                                 /* take sequencer, events 7 / 17 (shutter button let go): d0 = the event, a2 = the message */
    movbu (TK_CMODE), d1
    cmp   4, d1
    bne   2f
    movbu (HR_MODE), d1                 /* the burst's frames: 2 or 4, else 8 */
    cmp   2, d1
    bne   4f
    mov   (TK_NREQ), d1
    cmp   2, d1
    bra   6f
4:
    cmp   4, d1
    bne   5f
    mov   (TK_NREQ), d1
    cmp   4, d1
    bra   6f
5:
    mov   (TK_NREQ), d1
    cmp   8, d1
6:
    bcs   2f
    cmp   17, d0
    bne   1f
    jmp   E140_e17skip
1:
    cmp   7, d0
    bne   2f
    mov   (TK_PEND7), a1
    jmp   E140_e7keep
2:
    cmp   17, d0
    beq   3f
    jmp   E140_e7
3:
    movhu (TK_ABORT), d0
    jmp   E140_e17back

    .global hr_fc
hr_fc:                                  /* take sequencer, continue mode 4, a frame is through: flags of its count against the burst's frames */
    movbu (HR_MODE), d1
    cmp   0, d1
    bne   1f
    mov   8, d1
1:
    movhu (TK_FCNT), d0
    cmp   d1, d0
    jmp   E140_fcback

    .global hr_is
hr_is:                                  /* take sequencer, a frame's take is through: with ND no wait for the stabiliser's move, as in the other continue modes */
    movbu (HR_MODE), d0
    cmp   0, d0
    beq   1f
    movbu (TK_CMODE), d0
    cmp   4, d0
    bne   1f
    jmp   E140_isnow
1:
    movbu (TK_CMODE), d0
    jmp   E140_isback

    .global hr_sr
hr_sr:                                  /* stabiliser, the sensor position of a frame of the burst: a1 = 6 x the frame. With ND every frame's is 0, 0, 0 */
    movbu (HR_MODE), d0
    cmp   0, d0
    beq   1f
    mov   pos_zero, a1
    jmp   E140_srback
1:
    add   SR_TAB, a1
    jmp   E140_srback

    .global hr_dl
hr_dl:                                  /* take parameters: d0 = the start delay's key; hr_tk waits the High Res one (0xF0D2) out */
    cmp   0xF0D2, d0
    bne   1f
    clr   d0
    jmp   E140_dlback
1:
    call  E140_getter, [d2, d3], 12
    jmp   E140_dlback

    .global hr_tk
hr_tk:                                  /* StlRdy2: every condition for the first take is met */
    movbu (TK_CMODE), d0
    cmp   4, d0
    bne   2f
    mov   1414684672, d1                /* point 6: a burst begins */
    call  hr_hook, [], 4
    mov   87, d0
    call  E140_sid_get, [], 4
    cmp   13, d0
    bne   6f
    mov   471, d0                       /* Silent Custom Timer: its seconds, 1 .. 30 */
    call  E140_sid_get, [], 4
    mov   1000, d1
    mulu  d1, d0
    bra   5f
6:
    mov   759, d0                       /* the start delay, ms; 0: the default, 2 s; 1: none */
    call  E140_sid_get, [], 4
    cmp   1, d0
    beq   1f
    cmp   0, d0
    bne   5f
    mov   2000, d0
5:
    add   -12, sp
    clr   d1                            /* (4,sp) this step's ms (the first up to 1000, then 1000), (8,sp) the seconds left */
3:
    inc   d1
    add   -1000, d0
    cmp   0, d0
    bgt   3b
    add   1000, d0
    mov   d0, (4, sp)
    mov   d1, (8, sp)
4:
    mov   (8, sp), d1
    or    1414676480, d1                /* point 4: the seconds left */
    call  hr_hook, [], 4
    mov   (4, sp), d0
    call  E140_dly, [d2, a2, a3], 16
    mov   1000, d0
    mov   d0, (4, sp)
    mov   (8, sp), d0
    add   -1, d0
    mov   d0, (8, sp)
    bne   4b
    mov   1414676480, d1
    call  hr_hook, [], 4
    add   12, sp
    call  E140_isrs, [d2, a2], 28       /* the stabiliser stopped and started: the sensor back in place */
    mov   50, d0
    call  E140_dly, [d2, a2, a3], 16
1:
    mov   4, d0
2:
    jmp   E140_tkback

    .global hr_hct
hr_hct:                                 /* state table word of HsContTake: a frame of a burst begins */
    movm  [d2, d3, a2, a3], (sp)
    add   -4, sp
    mov   d0, d2
    mov   d1, d3
    mov   a0, a2
    mov   a1, a3
    movbu (TK_CMODE), d0
    cmp   4, d0
    bne   1f
    mov   1414680576, d1                /* point 5 */
    call  hr_hook, [], 4
1:
    mov   d2, d0
    mov   d3, d1
    mov   a2, a0
    mov   a3, a1
    add   4, sp
    movm  (sp), [d2, d3, a2, a3]
    jmp   E140_hct

    .global hr_cl
hr_cl:                                  /* "recording done", a sequence with the High Res or a composite attribute: this body has no
                                           controller for a High Res one, and stock would release through 0 */
    mov   (716, a3), a0
    cmp   0, a0
    bne   1f
    call  att_off, [], 0                /* as at the 8th frame */
    jmp   E140_clskip
1:
    call  E140_cmbrel, [d2, d3, a2, a3], 36
    jmp   E140_clback

    .global hr_pb
hr_pb:                                  /* "end of paint black", its first read of the shooting state (frame of `call shstate,[d2],20`): d0 = 1, a3 = the sequence.
                                           The pictures are taken, but there is no combined-shot controller: with the High Res attribute still set stock would start
                                           the combine through 0. It is taken off here, so the sequence ends as a normal one (port/docs/v0.5.4_high_res_guard.md) */
    call  E140_shstate, [d2], 20
    btst  4, d0                         /* stock's own test: the sequence ends now */
    beq   1f
    mov   (716, a3), d1
    cmp   0, d1
    bne   1f
    call  att_off, [], 0
1:
    ret   [d2], 20

att_off:                                /* call att_off,[],0: the High Res attribute (ATT_PIXSHIFT 0x4000) off. Uses d1 alone */
    mov   (HR_SEQATT), d1
    and   -16385, d1
    mov   d1, (HR_SEQATT)
    retf  [], 0

    .global hr_rl
hr_rl:                                  /* a sequence is broken off (power off during the burst): its controller let go, a0; nothing to do when there is none */
    cmp   0, a0
    bne   1f
    ret   [d2, a2], 12
1:
    jmp   E140_ctlrel

/* ---- settings ---- */
    .global hr_sv
hr_sv:                                  /* UI settings model, +0 (value write): a0 the model, d0 the setting, d1 the kind of write, a1 the value. High Res Shot On switches
                                           Live ND Shooting Off and the other way round */
    cmp   775, d0
    beq   1f
    cmp   875, d0
    beq   1f
    jmp   E140_uisv
1:
    movm  [d2, d3, a2, a3], (sp)
    add   -8, sp
    mov   d0, d2
    mov   d1, d3
    mov   a0, a2
    mov   a1, a3
    call  E140_uisv, [], 0
    mov   d0, (4, sp)
    cmp   1, a3
    bne   2f
    mov   775 + 875, d0
    sub   d2, d0
    mov   d0, d2
    call  E140_sid_get, [], 4
    cmp   1, d0
    bne   2f
    mov   d2, d0
    mov   d3, d1
    mov   a2, a0
    mov   0, a1
    call  E140_uisv, [], 0
2:
    mov   (4, sp), d0
    add   8, sp
    movm  (sp), [d2, d3, a2, a3]
    rets

    .global hr_ls
hr_ls:                                  /* drive list, one drive mode: (8,sp) its value, (4,sp) = 1: stock leaves it out. 36 / 37 look like 30 / 35 and
                                           take their places while hr_want */
    mov   (8, sp), d0
    cmp   36, d0
    beq   1f
    cmp   37, d0
    beq   1f
    cmp   30, d0
    beq   2f
    cmp   35, d0
    beq   2f
3:
    mov   (4, sp), d0
    cmp   1, d0
    beq   4f
5:
    jmp   E140_lsshow
4:
    jmp   E140_lshide
1:
    call  hr_want, [], 4
    cmp   0, d0
    beq   4b
    bra   5b
2:
    call  hr_want, [], 4
    cmp   0, d0
    beq   3b
    bra   4b

    .global hr_ct
hr_ct:                                  /* drive list, text: d0 = (32,sp) = the drive mode; the custom timers (24, 25, 35) show their settings. 37 as 35 */
    cmp   37, d0
    bne   1f
    mov   35, d0
    mov   d0, (32, sp)
1:
    cmp   24, d0
    beq   2f
    cmp   25, d0
    beq   2f
    cmp   35, d0
    beq   2f
    jmp   E140_ctno
2:
    jmp   E140_ctyes
