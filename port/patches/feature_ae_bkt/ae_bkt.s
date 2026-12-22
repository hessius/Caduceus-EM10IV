# #43 feature_ae_bkt: AE bracketing in P/A/S/M (docs/v0.5.2_ap_drive.md section D). Read-only code in the Sec 1 extension.
# Every stub is entered by the site's own `call ..,[regs],N` (only the rel32 changes) and returns with the same regs/N.
	.am33_2
	.text
	.global _start
_start:
# d0 = AE BKT frames (3 / 5) when sid 24 = P/A/S/M, sid 605 = 1 and property 0xddf1 = 3 or 5
# (the property holds the frame count, setting:476 shows a code 4..9 derived from it and the step), else 0
bk_on:
	mov 0xc011,d0
	mov 0,a0
	clr d1
	call E140_PROP_GET,[d2,d3],12
	extbu d0
	add -3,d0
	cmp 3,d0
	bhi bk_off
	mov 0x93f1,d0
	mov 0,a0
	clr d1
	call E140_PROP_GET,[d2,d3],12
	extbu d0
	cmp 1,d0
	bne bk_off
	mov 0xddf1,d0
	mov 0,a0
	clr d1
	call E140_PROP_GET,[d2,d3],12
	extbu d0
	cmp 3,d0
	beq bk_frames
	cmp 5,d0
	bne bk_off
bk_frames:
	ret [d2,d3],12
bk_off:
	clr d0
	ret [d2,d3],12

# replaces `call prop_get` at the type / frames / step reads: d0 = key, d1 / a0 as the site set them
bk_get:
	mov d0,d2
	call E140_PROP_GET,[d2,d3],12
	mov d0,d3
	call bk_on,[d2,d3],12
	cmp 0,d0
	beq bk_get_stock
	cmp 0x8281,d2
	beq bk_get_done
	mov 1,d0
	cmp 0x85f1,d2
	beq bk_get_done
	cmp 0x80ea,d2
	bne bk_get_stock
	mov 0xde0a,d0
	mov 0,a0
	clr d1
	call E140_PROP_GET,[d2,d3],12
	exthu d0
bk_get_done:
	ret [d2,d3],12
bk_get_stock:
	mov d3,d0
	ret [d2,d3],12

# replaces `call prop_get` at the EV-step reads
bk_evs:
	call E140_PROP_GET,[d2,d3],12
	mov d0,d3
	call bk_on,[d2,d3],12
	cmp 0,d0
	beq bk_evs_stock
	mov 0xde0a,d0
	mov 0,a0
	clr d1
	call E140_PROP_GET,[d2,d3],12
	exthu d0
	cmp 128,d0
	beq bk_evs_done
	cmp 85,d0
	beq bk_evs_third
	cmp 170,d0
	bne bk_evs_stock
bk_evs_third:
	mov 85,d0
bk_evs_done:
	ret [d2,d3],12
bk_evs_stock:
	mov d3,d0
	ret [d2,d3],12
	.balign 2
bk_list:
	.hword 1043, 3447, 82, 605, 0
