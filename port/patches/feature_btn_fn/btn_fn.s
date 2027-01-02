/* feature_btn_fn (#159, #158): Delete and SCP buttons become assignable.  E140 v1.1.
 *
 * bf_dispatch replaces the pointer to ca_dispatch (0x60cf1535) in its vtable slot 0x60f57978.
 * Entry (calls): d0 = event, a0 = CA object, a1 = event record {event, original event, ..} on the caller's stack.
 * ca_dispatch saves d2,d3,a2,a3, so all four are preserved here; it is entered by a tail jump with the stock
 * d0/a0/a1 (or the rewritten event).
 *
 * In still live view (CA state 0x5100) or movie standby (0x5300) a Delete / SCP press whose setting (572 / 573)
 * holds a value of bf_values other than Off is sent on as the press of the virtual button FN9 / FN10, in the same form
 * stock gives REC and Fn. Anything else goes to ca_dispatch untouched. A latch pairs the release with the press.
 * The latch is the byte P+252 of the Caduceus heap state block P (sd_loader), never module memory: v0.5.2-test1 kept it
 * in the Section 1 extension and the camera crashed (EXT_NMI) on the press. Without a valid P every event goes to stock.
 * AEL/AFL, REC and tele-con take the same actions through their assignable press (.Lfnkey).
 * Toggle SCP alone also acts in every other state whose stock table has an SCP-key row (.Lscpstate, ART menu).
 * OK has its own event (0x0100001a) and is never tested here.
 *
 * Caduceus actions (test 2): Border on/off (0x7C01, sid 878) and movie Log on/off (0x7C02, sid 111 index 2, Video only)
 * run ca_set_setting from here. The previous look is kept as UI index + 1 in property 0xF5F1 idx 15 (0 = none; no sid and
 * no stock reader / writer of that byte, never in the image). Border acts on ART looks only (live pm >= 100, stills);
 * any other look passes the press to stock.
 * IR swap (0x7C05, "Channel", sid 880, still only): only with feature_ir_swap + feature_art_ux.
 * Next / previous look (0x7C03 / 0x7C04): steps through the populated Caduceus ART slots (bf_look_tbl, emitted by
 * patch.py; count from P, set by sd_loader from LOOKS.BIN, read only). No LOOKS.BIN: stock.
 * Self-test now (0x7C0C, feature_selftest): clears P+255 and P+28, so sd_loader's next app event runs the self-test
 * again (SELFTEST.TXT). Acts in every CA state (.Lother / .Lopen); refused in the movie states 0x5301..0x5306
 * (recording and its substates, analysis/guess). Playback keys do not reach ca_dispatch in om-emu (emulator-only);
 * should one in 0x30xx get here, the press also goes on to stock (Delete erases).
 * Next MySet (0x7C0D, feature_myset_recall): recalls the next saved MySet of 1..4 after the one a button recalled last
 * (stock current number, 0 = none: starts at the first saved one), wraps, skips unsaved ones. The press goes to stock with
 * a private original event EV_NEXTMY+n-1; bf_fixed makes btn_dispatch turn that into recall action 3..6.
 * To add Caduceus actions: append their values to bf_values (still-only ones also to bf_still_only) (and the picker label tables) and branch on the value at
 * .Lassigned, where d0 = value, d2 = button bit, a2 = CA, a3 = record.
 */
	.am33_2
	.text
	.global _start
	.global bf_dispatch
	.equ EV_DEL,     0x01000026          /* press; +1 release */
	.equ EV_SCP,     0x0100008a
	.equ EV_ASSIGN,  0x0100006d          /* assignable button press; +1 release */
	.equ EV_FN9,     0x01000048          /* +1 release; FN10 = +4 */
	.equ KEY_FN9,    0x17                /* key numbers of the stock event table 0x60f261ac; FN10 = +1 */
	.equ KEY_DEL,    0x0e
	.equ KEY_SCP,    0x15
	.equ CA_STATE,   172
	.equ SID_DEL,    572
	.equ SID_SCP,    573
	.equ VAL_OFF,    3200
	.equ P_BTN_LATCH, 252                /* u8 in P: bit 0 Delete, bit 1 SCP rewritten press pending */
	.equ P_LV_ASK,    31                 /* u8 in P (30 is crash_log's): 1 = look step on ART, live view must draw its icons again */
	.equ PREV_KEY,    0xF5F1             /* 25-byte per-ART settings array; idx 15 has no sid (FACTS.md) */
	.equ LOOK_PREV_IDX, 15              /* sid 111 UI index + 1 before the Log action, 0 = none */
	.equ PICMODE_KEY, 0x9481             /* live picture mode (pm): ART filters are >= 100 */
	.equ BDR_PREV_IDX, 14                /* border style before the Border action turned it off, 0 = none */
	.equ BDR_DEFAULT, 10                 /* White +1, the menu's first step (1..5 = Black, 10..6 = White) */
	.equ VAL_BORDER,  0x7C01             /* Caduceus action values (not in any stock function table) */
	.equ VAL_LOG,     0x7C02
	.equ VAL_LOOK_NEXT, 0x7C03
	.equ VAL_LOOK_PREV, 0x7C04
	.equ VAL_IR,        0x7C05
	.equ SID_IR,        880              /* feature_ir_swap toggle build: 0 = Off, 1 = R/B swap */
	.equ VAL_SCPT,    0x7C0A             /* feature_scp_toggle */
	.equ VAL_NONE,   0x7C0E              /* feature_scp_button, SCP button: Off; 3200 is Toggle SCP there */
	.equ P_FN_SCP,    0x40               /* latch bit: AEL / REC / tele-con press rewritten to the SCP key */
	.equ VAL_STNOW,   0x7C0C             /* feature_selftest: run the self-test again */
	.equ P_LGON,      28                 /* sd_loader debug_log one-shot; 0 = sd_hook calls sd_gate again */
	.equ P_ST_DONE,   255                /* st.s once-per-boot byte */
	.equ EV_LVREF,    0x03007C0B         /* private CA event, posted by bl_done (boot only) */
	.equ VAL_SAVE1,   0x7C06             /* 0x7C06..0x7C09 = save MySet 1..4 (feature_myset_save) */
	.equ VAL_NEXTMY,  0x7C0D             /* next saved MySet (feature_myset_recall) */
	.equ EV_NEXTMY,   0x03007C10         /* +0..3: private original event of "recall MySet 1..4" (no stock event) */
	.equ ACT_MYSET1,  3                  /* btn_dispatch action of MYSET_1 */
	.equ VAL_LIVEINFO, 0x7C0F            /* Live Info on / off (feature_live_info) */
	.equ LIVEINFO_IDX, 18                /* 1 = on */
	.equ SID_BORDER,  878
	.equ SID_LOOK,    111
	.equ SID_ART,     280                /* filter code of the ART position (quick menu) */
	.equ SID_MODE,    24                 /* exposure mode; on ART the filter code */
	.equ IDX_LOG,     2                  /* sid 111 UI index 2 = Muted = Log in Video mode (feature_movie_log) */
	.equ VAL_MYSET1,  3470               /* stock values 3470..3473 = MYSET_1..4 (feature_myset_recall) */
	.equ SID_MYFLAG1, 3000               /* 3000..3003: the flag stock's recall state checks; it then loads bank 5..8, */
	                                     /* whose flags are 3004..3007 (+4). Both must be 1 (emulator-only) */
_start:
bf_dispatch:
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp                       /* (0,sp) return address of calls, (4,sp) P, (8,sp) event */
	mov	d0,(8,sp)
	mov	a0,a2
	mov	a1,a3
	mov	1,d2
	mov	SID_DEL,d3
	cmp	EV_DEL,d0
	beq	.Lpress
	cmp	EV_DEL+1,d0
	beq	.Lrelease
	mov	2,d2
	mov	SID_SCP,d3
	cmp	EV_SCP,d0
	beq	.Lpress
	cmp	EV_SCP+1,d0
	beq	.Lrelease
	cmp	EV_ASSIGN,d0
	beq	.Lfnkey
.if SCPT
	cmp	EV_ASSIGN+1,d0
	beq	.Lfnrel
.endif
.if BOOT_REFRESH
	cmp	EV_LVREF,d0
	beq	.Lrefresh
.endif
	bra	.Lstock

.Lpress:
	call	bf_p,[],0
	cmp	0,a0
	beq	.Lstock
	mov	a0,(4,sp)
	/* a press always starts clean: a release lost to another state must not rewrite a later one */
	movbu	(P_BTN_LATCH,a0),d0
	mov	d2,d1
.if MYSET | SCPT | STNOW
	asl	2,d1                         /* bits 2, 3: swallowed press (MYSET) */
	or	d2,d1
.endif
.if SCPT
	asl	2,d1                         /* bits 4, 5: press rewritten to the SCP key */
	or	d2,d1
.endif
	not	d1
	and	d1,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	(CA_STATE,a2),d0
	exthu	d0
	cmp	0x5300,d0
	beq	.Lread
.if SCPT
	cmp	0x5100,d0
	bne	.Lscpstate                   /* elsewhere only Toggle SCP (and Self-test) acts */
.else
	cmp	0x5100,d0
	bne	.Lother
.endif
	cmp	1,d2
	bne	.Lread
	/* stock Delete cancels a multiple exposure in progress (0x60cec03a): keep that */
	call	E140_ME_BUSY,[d2],8
	cmp	0,d0
	bne	.Lread
	call	E140_ME_ACTIVE,[d2,d3,a2],28
	cmp	0,d0
	bne	.Lstock
.Lread:
	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	VAL_OFF,d0
	beq	.Lstock
.if SCPB
	cmp	VAL_NONE,d0
	beq	.Lmark                       /* swallowed as an assigned press without an action */
.endif
	/* unknown value (other firmware, damaged settings): stock */
	mov	bf_values,a0
.Lscan:
	movhu	(a0),d1
	cmp	0,d1
	beq	.Lstock
	add	2,a0
	cmp	d0,d1
	bne	.Lscan
.Lfound:
.if MYSET
	cmp	VAL_MYSET1,d0
	bcs	1f
	cmp	VAL_MYSET1+3,d0
	bls	.Lmyset
1:
.endif
	/* movie standby: stock turns still-only values of REC / Fn to Off there; same here */
	mov	(CA_STATE,a2),d1
	exthu	d1
	cmp	0x5300,d1
	bne	.Lassigned
	mov	bf_still_only,a0
.Lstill:
	movhu	(a0),d1
	cmp	0,d1
	beq	.Lassigned
	add	2,a0
	cmp	d0,d1
	bne	.Lstill
	bra	.Lstock
.Lassigned:
.if MYSAVE
	/* still live view only: the save values are in bf_still_only, so movie standby took the stock path above */
	cmp	VAL_SAVE1,d0
	bcs	1f
	cmp	VAL_SAVE1+3,d0
	bls	.Lmysave
1:
.endif
.if STNOW
	cmp	VAL_STNOW,d0
	beq	.Lstnow
.endif
.if MYSET
	cmp	VAL_NEXTMY,d0
	beq	.Lnextmy
.endif
	/* Caduceus actions: run the setter here (CA task, state 0x5100 / 0x5300), then swallow the press like an
	 * assigned stock value (FN9 / FN10 with a value btn_dispatch does not know -> action 0, nothing). */
.if SCPT
	cmp	VAL_SCPT,d0
	beq	.Lscp
.endif
.if LIVEINFO
	cmp	VAL_LIVEINFO,d0
	beq	.Lliveinfo
.endif
	cmp	VAL_BORDER,d0
	beq	.Lborder
	cmp	VAL_LOOK_NEXT,d0
	beq	.Llook
	cmp	VAL_LOOK_PREV,d0
	beq	.Llook
	cmp	VAL_IR,d0
	beq	.Lir
	cmp	VAL_LOG,d0
	bne	.Lmark
	mov	(CA_STATE,a2),d1
	exthu	d1
	cmp	0x5300,d1
	bne	.Lstock                      /* Log: Video mode only */
	mov	SID_LOOK,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	IDX_LOG,d0
	beq	1f
	mov	d0,d3
	add	1,d3
	call	bf_prev_set_look,[],0        /* slot 15 = d3 */
	mov	IDX_LOG,d1
	bra	.Lset_look
1:	mov	LOOK_PREV_IDX,d1
	call	bf_prev_get,[],0             /* d0 = slot */
	mov	d0,d3
	mov	0,a1
	mov	PREV_KEY,d0
	mov	LOOK_PREV_IDX,d1
	mov	0,a0
	call	E140_PROP_SETTER,[d2,d3,a2,a3],40   /* a stale previous look must never win later */
	mov	1,d1                         /* none saved (or Log itself): Natural */
	cmp	0,d3
	beq	.Lset_look
	cmp	IDX_LOG+1,d3
	beq	.Lset_look
	cmp	64,d3
	bhi	.Lset_look
	mov	d3,d1
	add	-1,d1                        /* any look, ART / film and Color Creator too */
.Lset_look:
	mov	SID_LOOK,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
	bra	.Lmark
.Lir:
	mov	SID_IR,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	mov	0,d1
	cmp	1,d0
	beq	1f
	cmp	VAL_OFF,d0                   /* failed get -> Off */
	beq	1f
	mov	1,d1                         /* 0 or a stale stock value (shown as Off) -> On */
1:	mov	SID_IR,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
	bra	.Lmark
.if LIVEINFO
.Lliveinfo:
	mov	LIVEINFO_IDX,d1
	call	bf_prev_get,[],0
	mov	1,a1
	cmp	1,d0
	bne	1f
	mov	0,a1
1:	mov	PREV_KEY,d0
	mov	LIVEINFO_IDX,d1
	mov	0,a0
	call	E140_PROP_SETTER,[d2,d3,a2,a3],40
	bra	.Lmark
.endif
.Lborder:
	/* ART looks only: elsewhere (picture modes, Color Creator) nothing is drawn, so the press stays stock */
	mov	PICMODE_KEY,d0
	clr	d1
	mov	0,a0
	call	E140_PROP_GETTER,[d2,d3],12
	extbu	d0
	cmp	100,d0
	bcs	.Lstock
	mov	SID_BORDER,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	0,d0
	beq	1f
	mov	d0,a1
	mov	PREV_KEY,d0
	mov	BDR_PREV_IDX,d1
	mov	0,a0
	call	E140_PROP_SETTER,[d2,d3,a2,a3],40
	mov	0,d1
	bra	.Lset_border
1:	mov	BDR_PREV_IDX,d1
	call	bf_prev_get,[],0
	mov	d0,d1
	cmp	0,d1
	beq	2f
	cmp	11,d1
	bcs	.Lset_border                 /* feature_border styles 1..10 */
2:	mov	BDR_DEFAULT,d1
.Lset_border:
	mov	SID_BORDER,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
.Lmark:
	cmp	0,d2
	beq	.Lstock                      /* d2 = 0: AEL / REC / tele-con, nothing to latch or rewrite */
	mov	(4,sp),a0
	movbu	(P_BTN_LATCH,a0),d0
	or	d2,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	EV_ASSIGN,d0
	mov	EV_FN9,d1
	bra	.Lrewrite

.Lrelease:
	call	bf_p,[],0
	cmp	0,a0
	beq	.Lstock
	movbu	(P_BTN_LATCH,a0),d0
.if SCPT
	mov	d2,d1
	asl	4,d1
	mov	d1,d3
	and	d0,d1
	beq	3f
	xor	d3,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	EV_SCP+1,d0
	mov	d0,d1
	bra	.Lput
3:
.endif
	mov	d0,d1
	and	d2,d1
.if MYSET | STNOW
	bne	2f
	mov	d2,d1                        /* swallowed press: swallow its release too */
	asl	2,d1
	mov	d1,d3
	and	d0,d1
	beq	.Lstock
	xor	d3,d0
	movbu	d0,(P_BTN_LATCH,a0)
	bra	.Lret
2:
.else
	beq	.Lstock
.endif
	xor	d2,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	EV_ASSIGN+1,d0
	mov	EV_FN9+1,d1
.Lrewrite:
	cmp	1,d2
	beq	.Lstore
	add	4,d1                         /* SCP -> FN10 */
.Lstore:
.Lput:
	mov	d0,(8,sp)
	mov	d0,(a3)
	mov	d1,(4,a3)
.if !STNOW
.Lother:
.endif
.Lstock:
	mov	(8,sp),d0
	mov	a2,a0
	mov	a3,a1
	add	12,sp
	movm	(sp),[d2,d3,a2,a3]
	jmp	E140_CA_DISPATCH

/* AEL/AFL, REC, tele-con (sids 47 / 48 / 49): assignable press 0x0100006d, original event in record+4.
 * Only a Caduceus action value of this build is handled (stock values and Off never enter); the 6d event then goes
 * to ca_dispatch unchanged (stock: unknown value -> action 0). No rewrite, no latch: release / long stay stock. */
.Lfnkey:
	mov	(4,a3),d1                    /* original event */
	mov	bf_fnkeys,a0
1:	mov	(a0),d0
	cmp	0,d0
	beq	.Lstock
	add	8,a0
	cmp	d1,d0
	bne	1b
	mov	(-4,a0),d3                   /* sid */
.if MYSET
	/* MySet values are guarded in every state and without P: stock would recall from any of them */
	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	VAL_MYSET1,d0
	bcs	4f
	cmp	VAL_MYSET1+3,d0
	bhi	4f
	mov	0,d2
	bra	.Lmyset
4:
.endif
	call	bf_p,[],0
	cmp	0,a0
	beq	.Lstock
	mov	a0,(4,sp)
.if SCPT
	movbu	(P_BTN_LATCH,a0),d0
	and	~P_FN_SCP,d0
	movbu	d0,(P_BTN_LATCH,a0)
.endif
	mov	(CA_STATE,a2),d0
	exthu	d0
	cmp	0x5300,d0
	beq	2f
	cmp	0x5100,d0
.if SCPT
	beq	2f
	mov	0,d2
	bra	.Lscpstate
.else
	beq	2f
	mov	0,d2                         /* .Lother: no button bit */
	bra	.Lother
.endif
2:	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	mov	bf_actions,a0
3:	movhu	(a0),d1
	cmp	0,d1
	beq	.Lstock                      /* stock value, Off, or an action this build lacks */
	add	2,a0
	cmp	d0,d1
	bne	3b
	mov	0,d2
	jmp	.Lfound

.if SCPT
/* Toggle SCP (0x7C0A): the press / release go on as the SCP key's 0x8a / 0x8b, so the stock handlers open the panel and a
 * second press closes it. .Lscpstate: a state other than 0x5100 / 0x5300 (d0 = state); Toggle SCP passes on in every
 * state whose stock table has an SCP-key row (bf_scp_states, scanned by patch.py; playback excluded): SCP open
 * 0x5704 / 0x5307, the ART menu, ... d3 = sid, d2 = button bit (0: AEL / REC / tele-con). */
.Lscpstate:
	mov	bf_scp_states,a0
1:	movhu	(a0),d1
	cmp	0,d1
	beq	.Lother
	add	2,a0
	cmp	d0,d1
	bne	1b
.Lopen:
	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
.if STNOW
	cmp	VAL_STNOW,d0
	beq	.Lstnow
.endif
	cmp	VAL_SCPT,d0
	bne	.Lstock
.Lscp:
	cmp	2,d2
	beq	.Lstock                      /* the SCP button itself: already stock */
	mov	P_FN_SCP,d1
	cmp	0,d2
	beq	1f
	mov	d2,d1
	asl	4,d1
1:	mov	(4,sp),a0
	movbu	(P_BTN_LATCH,a0),d0
	or	d1,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	EV_SCP,d0
	mov	d0,d1
	jmp	.Lput

/* release of an assignable press that was rewritten: 0x0100006e -> 0x0100008b */
.Lfnrel:
	call	bf_p,[],0
	cmp	0,a0
	beq	.Lstock
	movbu	(P_BTN_LATCH,a0),d0
	btst	P_FN_SCP,d0
	beq	.Lstock
	and	~P_FN_SCP,d0
	movbu	d0,(P_BTN_LATCH,a0)
	mov	EV_SCP+1,d0
	mov	d0,d1
	jmp	.Lput
.endif

.if MYSET
/* MySet recall (stock values 3470..3473). Nothing may run for a slot that was never registered (flag != 1), nor
 * in movie standby: the press is then dropped without ca_dispatch. Otherwise the stock path does the recall
 * (Delete / SCP: rewritten to FN9 / FN10 at .Lmark; AEL / REC / tele-con, d2 = 0: unchanged).
 * d0 = value, d2 = button bit, a2 = CA, a3 = record; P at (4,sp) when d2 != 0. */
.Lmyset:
	mov	d0,d3
	add	SID_MYFLAG1-VAL_MYSET1,d3
	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	1,d0
	bne	.Lswallow
	mov	d3,d0
	add	4,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	1,d0
	bne	.Lswallow
	mov	(CA_STATE,a2),d0
	exthu	d0
	cmp	0x5300,d0
	bne	.Lmark
	bra	.Lswallow

/* Next MySet: only 0x5100 / 0x5300 get here, P at (4,sp). Dropped in movie standby, when nothing is saved and when the
 * only saved one is already active (stock would release it on a second press of the same number). d3 = candidate,
 * (8,sp) = tries left. The release needs nothing: the setting's value is unknown to stock (action 0). */
.Lnextmy:
	mov	(CA_STATE,a2),d0
	exthu	d0
	cmp	0x5300,d0
	beq	.Lswallow
	mov	4,d0
	mov	d0,(8,sp)
	mov	(E140_MYSET_CUR),d3
.Lnm_next:
	add	1,d3
	cmp	4,d3
	bls	1f
	mov	1,d3
1:
	mov	d3,d0
	add	SID_MYFLAG1-1,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	1,d0
	bne	2f
	mov	d3,d0
	add	SID_MYFLAG1+3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	1,d0
	beq	3f
2:
	mov	(8,sp),d0
	add	-1,d0
	mov	d0,(8,sp)
	cmp	0,d0
	bne	.Lnm_next
	bra	.Lswallow
3:
	mov	(E140_MYSET_CUR),d0
	cmp	d0,d3
	beq	.Lswallow
	cmp	0,d2
	beq	4f
	mov	(4,sp),a0
	movbu	(P_BTN_LATCH,a0),d0
	or	d2,d0
	movbu	d0,(P_BTN_LATCH,a0)
4:
	mov	EV_ASSIGN,d0
	mov	d3,d1
	add	EV_NEXTMY-1,d1
	jmp	.Lput

/* First half of stock btn_fixed_action 0x60cc529a (event -> fixed action, 0 = none), called from there with
 * call [d2],8: d3 = event, returns d0. The private events give recall action 3..6, all others the stock result:
 * the arrow-key branch when E140_EV_MODE says 1, else the stock 12-row table {event, action}. */
	.global bf_fixed
bf_fixed:
	mov	d3,d0
	add	-EV_NEXTMY,d0
	cmp	3,d0
	bhi	1f
	add	ACT_MYSET1,d0
	ret	[d2],8
1:	call	E140_EV_MODE,[d2],8
	cmp	1,d0
	bne	2f
	mov	d3,d0
	call	E140_EV_ACT,[],0
	ret	[d2],8
2:	mov	E140_EV_TABLE,a0
	mov	12,d1
3:	mov	(a0),d0
	cmp	d3,d0
	beq	4f
	add	8,a0
	add	-1,d1
	cmp	0,d1
	bne	3b
	clr	d0
	ret	[d2],8
4:	mov	(4,a0),d0
	ret	[d2],8
.endif

.if MYSET | STNOW
.Lswallow:
	cmp	0,d2
	beq	.Lret
	mov	(4,sp),a0
	movbu	(P_BTN_LATCH,a0),d0
	asl	2,d2
	or	d2,d0
	movbu	d0,(P_BTN_LATCH,a0)
.Lret:
	clr	d0
	add	12,sp
	movm	(sp),[d2,d3,a2,a3]
	rets
.endif

.if STNOW
/* A state without an action of its own (ART menu, menus, playback, ...): only Self-test acts. d3 = sid,
 * d2 = button bit (0: AEL / REC / tele-con), P at (4,sp). */
.Lother:
	mov	d3,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	VAL_STNOW,d0
	beq	.Lstnow
	bra	.Lstock
/* No card I/O here: two bytes of P (+ TR_REQ when TRACE is built), sd_loader does the rest in its own context. */
.Lstnow:
	mov	(CA_STATE,a2),d0
	exthu	d0
	add	-0x5301,d0
	cmp	6,d0
	bcs	.Lstock                      /* movie recording: stock, no card write */
	mov	(4,sp),a0
	clr	d0
	movbu	d0,(P_ST_DONE,a0)
	movbu	d0,(P_LGON,a0)
.if TRACE
	mov	1,d0
	mov	E140_TR_REQ,a0
	movbu	d0,(a0)
.endif
	mov	(CA_STATE,a2),d0
	and	0xff00,d0
	cmp	0x3000,d0
	beq	.Lstock                      /* playback: Delete must still erase */
	bra	.Lswallow
.endif

.if MYSAVE
/* Save MySet n: stock myset_save writes bank slot n and its flag 2999+n. Recall loads bank slot n+4 and needs both
 * flags, so save slot n+4 (first) and slot n. d0 = value. myset_save: d0 slot, call [d3],8, keeps d2 / a2 / a3. */
.Lmysave:
	mov	d0,d3
	add	-(VAL_SAVE1-1),d3             /* slot 1..4 */
	mov	d3,d0
	add	4,d0
	call	E140_MYSET_SAVE,[d3],8
	mov	d3,d0
	call	E140_MYSET_SAVE,[d3],8
	bra	.Lmark
.endif

/* Next / previous look. d0 = value, d2 = button bit, a2 = CA, a3 = record, P at (4,sp); d3 is free here.
 * The current slot is derived from the settings (sid 111 + variation sid); no state is kept. */
.Llook:
	mov	(4,sp),a0
	movbu	(6,a0),d1                    /* P_SD_STATE: 1 = LOOKS.BIN loaded */
	cmp	1,d1
	bne	.Lstock
	mov	(8,a0),d1
	cmp	0,d1
	beq	.Lstock
	movhu	(12,a0),d1                   /* n = look count */
	cmp	1,d1
	bcs	.Lstock
	cmp	31,d1
	bls	1f
	mov	31,d1
1:	add	-16,sp                       /* (0) call ret, (4) n, (8) ui, (12) button bit; P now at (20,sp) */
	mov	d1,(4,sp)
	mov	d2,(12,sp)
	mov	1,d2
	cmp	VAL_LOOK_NEXT,d0
	beq	2f
	mov	-1,d2                        /* d2 = direction */
2:	mov	SID_LOOK,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	mov	d0,(8,sp)
	mov	0,d3                         /* d3 = slot */
.Lls_scan:
	mov	(4,sp),d0
	cmp	d0,d3
	bcc	.Lls_none
	mov	d3,d1
	asl	2,d1
	mov	bf_look_tbl,a0
	add	d1,a0
	movbu	(a0),d1
	mov	(8,sp),d0
	cmp	d0,d1
	bne	.Lls_next
	movhu	(2,a0),d0                    /* variation sid, 0 = none */
	cmp	0,d0
	beq	.Lls_found
	call	E140_CA_GET_SETTING,[d2,a2],24
	mov	d3,d1
	asl	2,d1
	mov	bf_look_tbl,a0
	add	d1,a0
	movbu	(1,a0),d1
	cmp	d0,d1
	beq	.Lls_found
.Lls_next:
	add	1,d3
	bra	.Lls_scan
.Lls_none:
	mov	0,d3                         /* not a populated look: Next -> 0, Previous -> n-1 */
	cmp	1,d2
	beq	.Lls_set
	bra	.Lls_last
.Lls_found:
	add	d2,d3
	cmp	0,d3
	blt	.Lls_last
	mov	(4,sp),d0
	cmp	d0,d3
	bcs	.Lls_set
	mov	0,d3
	bra	.Lls_set
.Lls_last:
	mov	(4,sp),d3
	add	-1,d3
.Lls_set:
	mov	d3,d1
	asl	2,d1
	mov	bf_look_tbl,a0
	add	d1,a0
	movbu	(a0),d1
	mov	d1,(8,sp)                    /* ui to set */
	movhu	(2,a0),d0
	cmp	0,d0
	beq	4f
	movbu	(1,a0),d1
	call	E140_CA_SET_SETTING,[d2,a2],20   /* variation first (no rebuild while its filter is inactive) */
4:	/* Mode dial on ART: the live view icon, the quick menu and the filter the camera comes back to all follow sid 280 / 24
	 * (filter code), not sid 111. Set them too, as the ART menu does. Elsewhere sid 24 is no filter code of the table. */
	mov	SID_MODE,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	extbu	d0
	mov	bf_art_codes,a0
	mov	31,d2
5:	movbu	(a0),d1
	cmp	d0,d1
	beq	6f
	inc	a0
	add	-1,d2
	bne	5b
	bra	7f
6:	mov	bf_art_codes,a0
	add	d3,a0
	movbu	(a0),d2
	mov	d2,d1
	mov	SID_ART,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
	mov	d2,d1
	mov	SID_MODE,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
	/* The types of one filter share the icon number, so live view would see no change and keep the old tile (1.1 -> 1.2).
	 * Ask its next pass, started by the setting below, to draw the icons again (bf_lv_cmp). P is valid here. */
	mov	(20,sp),a0
	mov	1,d0
	movbu	d0,(P_LV_ASK,a0)
7:	mov	(8,sp),d1
	mov	SID_LOOK,d0
	call	E140_CA_SET_SETTING,[d2,a2],20   /* then the look: rebuilds, also for the same index */
	mov	(12,sp),d2
	add	16,sp
	jmp	.Lmark

.if BOOT_REFRESH
/* Private event EV_LVREF (feature_boot_refresh): re-select the current look, away and back (#137), so live view is
 * rebuilt with LOOKS.BIN loaded. ART looks in still / movie standby only. Always swallowed: stock never sees it. */
.Lrefresh:
	call	bf_p,[],0
	cmp	0,a0
	beq	.Leat
	movbu	(6,a0),d0                    /* P_SD_STATE: 1 = LOOKS.BIN loaded */
	cmp	1,d0
	bne	.Leat
	mov	(CA_STATE,a2),d0
	exthu	d0
	cmp	0x5300,d0
	beq	1f
	cmp	0x5100,d0
	bne	.Leat
1:	mov	PICMODE_KEY,d0
	clr	d1
	mov	0,a0
	call	E140_PROP_GETTER,[d2,d3],12
	extbu	d0
	cmp	100,d0
	bcs	.Leat
	mov	SID_LOOK,d0
	call	E140_CA_GET_SETTING,[d2,a2],24
	cmp	IDX_LOG,d0
	beq	.Leat
	mov	d0,d3
	mov	SID_LOOK,d0
	mov	IDX_LOG,d1
	call	E140_CA_SET_SETTING,[d2,a2],20
	mov	d3,d1
	mov	SID_LOOK,d0
	call	E140_CA_SET_SETTING,[d2,a2],20
.Leat:
	clr	d0
	add	12,sp
	movm	(sp),[d2,d3,a2,a3]
	rets
.endif

.if SCPB
/* Button action 22 (stock LIVE_GUIDE, not reachable on this body), a case of the stock action switch 0x60cdbfee: Toggle SCP on
 * the arrow buttons, whose direct functions come here without an assignable press. a2 = CA, a3 = event record, frame
 * [d2,d3,a2,a3],60. Runs the handler of the SCP button's press in live view and movie standby (0x60cec66f, a0 = CA,
 * a1 = record; entered by calls, it saves d2,d3,a2,a3 itself). */
	.global bf_scp_act
bf_scp_act:
	mov	a2,a0
	mov	a3,a1
	mov	E140_SCP_PRESS,a2
	calls	(a2)
	ret	[d2,d3,a2,a3],60
.endif

/* First half of stock ca_get_key_state 0x60cc5ddc (d0 = event -> d0 = 1 while its key is held), entered by a jmp there: the
 * frame [d2,d3],12 is the caller's. FN9 / FN10 have no key on this body, so stock always answers "not held" and the
 * functions that work while the button is held (One Touch WB, action 2) end before they start. Ask for the real key. */
	.global bf_key
bf_key:
	clr	d3
	call	E140_EV_KEY,[d2,d3],8        /* event -> key number, 0 = none */
	cmp	KEY_FN9,d0
	bne	1f
	mov	KEY_DEL,d0
1:	cmp	KEY_FN9+1,d0                 /* FN10 */
	bne	2f
	mov	KEY_SCP,d0
2:	jmp	E140_KEY_STATE_2

/* bf_lv_cmp replaces the memcmp of live view's icon record (topic 42: mode icon and others) with the last published one:
 * call [a2],4 -> d0 = 0 when nothing has to be drawn. Also says "changed" once after a look step on ART. GUI task.
 * Keeps d2, d3, a2, a3 like memcmp. */
	.global bf_lv_cmp
bf_lv_cmp:
	add	-8,sp
	call	E140_MEMCMP,[a2],4
	mov	d0,(4,sp)
	call	bf_p,[],0
	cmp	0,a0
	beq	1f
	movbu	(P_LV_ASK,a0),d0
	cmp	0,d0
	beq	1f
	mov	d0,(4,sp)
	clr	d0                           /* before the drawing, so a press from now on counts for the next pass */
	movbu	d0,(P_LV_ASK,a0)
1:	mov	(4,sp),d0
	add	8,sp
	ret	[a2],4

/* bf_prev_get: d1 = 0xF5F1 idx -> d0 = byte. Clobbers d1, a0, a1.
 * bf_prev_set_look: 0xF5F1 idx 15 = d3. Clobbers d0, d1, a0, a1. Both call [],0 -> ret [],0 with their own frame. */
bf_prev_get:
	add	-4,sp
	mov	PREV_KEY,d0
	mov	0,a0
	call	E140_PROP_GETTER,[d2,d3],12
	extbu	d0
	add	4,sp
	ret	[],0
bf_prev_set_look:
	add	-4,sp
	mov	d3,a1
	mov	PREV_KEY,d0
	mov	LOOK_PREV_IDX,d1
	mov	0,a0
	call	E140_PROP_SETTER,[d2,d3,a2,a3],40
	add	4,sp
	ret	[],0

/* bf_p: a0 = state block P, or 0 if it is not (yet) there; same checks as p_get in sd_loader.s.
 * call bf_p,[],0 -> ret [],0. Clobbers d0, d1, a0. */
bf_p:
	movhu	(E140_P_HANDLE),d0
	cmp	0,d0
	beq	1f
	asl	7,d0
	add	E140_P_BASE,d0
	mov	E140_P_POOL1_LO,d1
	cmp	d1,d0
	bcs	1f
	mov	E140_P_POOL1_HI,d1
	cmp	d1,d0
	bcc	1f
	mov	d0,a0
	mov	(a0),d1
	cmp	E140_P_MAGIC,d1
	bne	1f
	movhu	(4,a0),d1
	movhu	(E140_P_HANDLE),d0
	cmp	d0,d1
	bne	1f
	ret	[],0
1:	mov	0,a0
	ret	[],0
