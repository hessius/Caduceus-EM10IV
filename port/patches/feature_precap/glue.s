/*
 * feature_precap assembly adapters & vtable trampolines for E140 v1.1 (MN10300/AM33).
 * Rules: never use `clr aN` (use `mov 0,aN`); never use 0xf9/0xfb extended forms.
 * Note: mn10300-elf-gcc uses d0, d1, (12,sp) for args; return int/u32 in d0, ptr in a0.
 */
	.am33_2
	.text

	.equ FW_TAKE_HANDLES,    0x6223D038

	.global fw_malloc
fw_malloc:
	add	-4,sp
	call	FW_MALLOC,[],4
	ret	[],4

	.global fw_free
fw_free:
	mov	d0,a0
	add	-4,sp
	call	FW_FREE,[],4
	ret	[],4

	.global fovea_task_sleep
fovea_task_sleep:
	add	-4,sp
	call	FW_TASK_SLEEP,[d2],8
	ret	[],4

	.global fw_psw_get
fw_psw_get:
	jmp	FW_PSW_GET

	.global fw_irq_disable_all
fw_irq_disable_all:
	jmp	FW_IRQ_OFF

	.global fw_irq_mask_restore
fw_irq_mask_restore:
	jmp	FW_IRQ_RESTORE

	.global fovea_dcache_flush
fovea_dcache_flush:
	add	-4,sp
	mov	0,d0
	mov	0,d1
	call	FW_DCACHE_FLUSH,[d2,d3],16
	ret	[],4

/* int fw_precap_task(void *stack, uint32_t size, uint32_t prio)
 * GCC passes d0 = stack, d1 = size, (12,sp) = prio
 * E140 TASK_CREATE(d0=2, d1=0, a0=name, a1=entry, (4,sp)=prio, (8,sp)=size, (12,sp)=stack) */
	.global fw_precap_task
fw_precap_task:
	mov	d0,a0
	mov	(12,sp),d0
	add	-16,sp
	mov	a0,(12,sp)
	mov	d1,(8,sp)
	mov	d0,(4,sp)
	mov	.Ltask_name,a0
	mov	pc_entry,a1
	mov	2,d0
	mov	0,d1
	call	FW_TASK_CREATE,[d2,d3,a2,a3],56
	ret	[],16

pc_entry:
	add	-12,sp
	call	precap_main,[],0
1:	bra	1b

	.global fbody_prop_obj
fbody_prop_obj:
	add	-4,sp
	call	FW_PROP_LOOKUP,[d2],20
	mov	a0,d0
	ret	[],4

/* void fw_buf_free(void *mgr, void *buf): CapBuf takeFreeStillBuffer */
	.global fw_buf_free
fw_buf_free:
	mov	d0,a0
	mov	d1,a1
	add	-4,sp
	call	FW_BUF_FREE,[d2,d3,a2,a3],32
	ret	[],4

	.global fw_seq_send_record
fw_seq_send_record:
	mov	d0,a0
	add	-4,sp
	call	FW_SEQ_SEND_REC,[d2,d3,a2,a3],56
	ret	[],4

/* int fw_ui_key_inject_level(uint32_t key, uint32_t level) */
	.global fw_key_read
fw_key_read:
	add	-4,sp
	call	FW_KEY_READ,[d2,d3,a2,a3],24
	ret	[],4

	.global fw_ui_key_inject_level
fw_ui_key_inject_level:
	add	-24,sp
	cmp	0,d1
	bne	1f
	add	65536,d0
1:	call	FW_KEY_INJECT,[d2],24
	mov	0,d0
	ret	[],24

/* uint32_t fw_take_free(void): returns count of free take handles (1..25) */
	.global fw_take_free
fw_take_free:
	movm	[d2],(sp)
	mov	FW_TAKE_HANDLES,a0
	add	24,a0
	mov	1,d1
	mov	0,d0
1:	movhu	(a0),d2
	cmp	0,d2
	bne	2f
	add	1,d0
2:	add	24,a0
	add	1,d1
	cmp	26,d1
	blt	1b
	ret	[d2],4

/* --- vtable slot callbacks (called by firmware with a0=seq) & stock passthroughs --- */
/* Fast-path: when precap.armed (FW_PRECAP_STATE_AT+2 = 0xA2794802) is 0, branch directly to stock with a0 intact. */

	.equ FW_PRECAP_ARMED_AT, 0xA2794802

	.global seq_frame_done_cb
seq_frame_done_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	call	precap_frame_done,[],0
	ret	[],12
1:	jmp	FW_SEQ_FRAME_DONE

	.global fw_orig_seq_frame_done
fw_orig_seq_frame_done:
	mov	d0,a0
	jmp	FW_SEQ_FRAME_DONE

	.global seq_take_fail_cb
seq_take_fail_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	call	precap_take_fail,[],0
	ret	[],12
1:	jmp	FW_SEQ_TAKE_FAIL

	.global fw_orig_seq_take_fail
fw_orig_seq_take_fail:
	mov	d0,a0
	jmp	FW_SEQ_TAKE_FAIL

	.global seq_take_end_cb
seq_take_end_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	call	precap_take_end,[],0
	ret	[],12
1:	jmp	FW_SEQ_TAKE_END

	.global fw_orig_seq_take_end
fw_orig_seq_take_end:
	mov	d0,a0
	jmp	FW_SEQ_TAKE_END

	.global seq_cont_req_cb
seq_cont_req_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	mov	a1,d1
	call	precap_cont_req,[],0
	ret	[],12
1:	jmp	FW_SEQ_CONT_REQ

	.global fw_orig_seq_cont_req
fw_orig_seq_cont_req:
	mov	d0,a0
	mov	d1,a1
	jmp	FW_SEQ_CONT_REQ

	.global seq_tkpc_done_cb
seq_tkpc_done_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	call	precap_tkpc_done,[],0
	ret	[],12
1:	jmp	FW_SEQ_TKPC_DONE

	.global fw_orig_seq_tkpc_done
fw_orig_seq_tkpc_done:
	mov	d0,a0
	jmp	FW_SEQ_TKPC_DONE

	.global seq_tkp_done_cb
seq_tkp_done_cb:
	movbu	(FW_PRECAP_ARMED_AT),d0
	cmp	0,d0
	beq	1f
	add	-12,sp
	mov	a0,d0
	call	precap_tkp_done,[],0
	ret	[],12
1:	jmp	FW_SEQ_TKP_DONE

	.global fw_orig_seq_tkp_done
fw_orig_seq_tkp_done:
	mov	d0,a0
	jmp	FW_SEQ_TKP_DONE

/* Entry of the stock key-event sender 0x60116CAA (d0 = event, frame [d2],24 already made). */
	.global key_event_cb
key_event_cb:
	cmp	0x02010100,d0
	bne	1f
	movbu	(FW_PRECAP_ARMED_AT),d1
	cmp	0,d1
	beq	1f
	mov	d0,d2
	add	-12,sp
	call	precap_half_up,[],0
	add	12,sp
	mov	d2,d0
1:	movbu	(0xA272BAEC),d1
	jmp	FW_KEY_INJECT_REST

	.section .rodata
.Ltask_name:
	.asciz "PRECAP"
	.balign 4
