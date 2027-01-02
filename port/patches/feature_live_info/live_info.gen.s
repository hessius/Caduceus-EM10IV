	.file	"live_info.c"
	.section .text
	.section	.text.muldiv,"ax",@progbits
	.type	_muldiv, @function
_muldiv:
	movm [d2,d3,a2,a3],(sp)
	add -12,sp
	mov d1,d3
	mov (40,sp),a1
	mov d0,d1
	exthu d1
	mov d0,d2
	lsr 16,d2
	mov d3,d0
	exthu d0
	mov d0,a0
	lsr 16,d3
	mul d1,d0
	mul d3,d1
	mov d1,(sp)
	mov a0,d1
	mul d2,d1
	mov d1,(4,sp)
	mov d0,d1
	lsr 16,d1
	mov d1,a0
	movhu (sp),d1
	add d1,a0
	movhu (4,sp),d1
	add d1,a0
	exthu d0
	mov a0,d1
	asl 16,d1
	or d0,d1
	mov d1,(8,sp)
	mov (sp),d1
	lsr 16,d1
	mov (4,sp),d0
	lsr 16,d0
	add d0,d1
	mul d3,d2
	add d2,d1
	mov a0,d2
	lsr 16,d2
	add d2,d1
	mov a1,d2
	lsr 1,d2
	mov (8,sp),a3
	add d2,a3
	cmp a3,d2
	bls .L2
	inc d1
.L2:
	cmp a1,d1
	bcc .L7
	mov 32,a0
	clr d0
.L6:
	mov d1,d3
	add d3,d3
	mov a3,d2
	lsr 31,d2
	or d3,d2
	mov d2,a2
	add a3,a3
	add d0,d0
	cmp 0,d1
	mov d2,d1
	blt .L4
	cmp d2,a1
	bhi .L5
.L4:
	sub a1,d1
	or 1,d0
.L5:
	add -1,a0
	bne .L6
	jmp .L1
.L7:
	mov -1,d0
.L1:
	ret [d2,d3,a2,a3],28
	.size	_muldiv, .-_muldiv
	.section	.text.depth_of_field,"ax",@progbits
	.type	_depth_of_field, @function
_depth_of_field:
	movm [d2,d3,a2,a3],(sp)
	add -28,sp
	mov d0,a2
	mov d1,d2
	mov (56,sp),a0
	mov -1,d0
	add d1,d0
	cmp 999,d0
	bls .L12
.L14:
	clr d2
	jmp .L11
.L12:
	cmp a2,d1
	bcc .L14
	mov -1,d0
	add a0,d0
	cmp 4095,d0
	bhi .L14
	mov a0,d3
	lsr 5,d3
	and 15,d3
	mov d3,d0
	asl2 d0
	mov d0,a1
	mov (_exp2_tab,a1),d1
	mov a0,d0
	lsr 9,d0
	mov d0,(20,sp)
	mov (_exp2_tab+4,a1),d3
	mov d3,d0
	sub d1,d0
	mov a0,d3
	and 31,d3
	mul d3,d0
	mov 16,d3
	add d0,d3
	lsr 5,d3
	add d3,d1
	mov 1000,d3
	mul d3,d1
	mov d1,(16,sp)
	mov 15,d1
	mov (20,sp),d0
	sub d0,d1
	mov 1,d0
	asl d1,d0
	mov (16,sp),d1
	add d0,d1
	mov 16,a1
	mov (20,sp),d0
	sub d0,a1
	mov a1,d0
	lsr d0,d1
	mov 15,d0
	mul d0,d1
	mov d1,(12,sp)
	mov 1000000,d1
	mov d2,d0
	mul d2,d0
	call _muldiv,[],0
	mov d0,a3
	mov a2,a0
	sub d2,a0
	cmp a0,d0
	bls .L15
	sub a2,d2
	add d0,d2
	mov d2,(12,sp)
	mov d0,d1
	mov a2,d0
	mov a0,(24,sp)
	call _muldiv,[],0
	mov d0,d2
	mov (24,sp),a0
	cmp -1,d0
	beq .L11
	add a3,a0
	mov a0,(12,sp)
	mov a3,d1
	mov a2,d0
	call _muldiv,[],0
	cmp d2,d0
	bcc .L16
	sub d0,d2
	jmp .L11
.L15:
	mov -1,d2
	jmp .L11
.L16:
	mov 1,d2
.L11:
	mov d2,d0
	ret [d2,d3,a2,a3],44
	.size	_depth_of_field, .-_depth_of_field
	.section	.text.level,"ax",@progbits
	.type	_level, @function
_level:
	movm [d2],(sp)
	mov d0,a0
	clr d1
.L22:
	cmp 1,a0
	beq .L28
	inc d1
	mov a0,d2
	lsr 1,d2
	mov d2,a0
	jmp .L22
.L28:
	mov d1,d2
	asl 8,d2
	mov d2,a1
	cmp 7,d1
	bls .L24
	add -8,d1
	lsr d1,d0
	jmp .L26
.L24:
	mov 8,a0
	sub d1,a0
	mov a0,d1
	asl d1,d0
.L26:
	extbu d0
	add a1,d0
	retf [d2],4
	.size	_level, .-_level
	.section	.text.idle_mf,"ax",@progbits
	.type	_idle_mf, @function
_idle_mf:
	mov d0,a0
	movbu (6,a0),d0
	cmp 1,d0
	beq .L30
.L32:
	clr d0
	rets
.L30:
	movbu (8,a0),d0
	cmp 0,d0
	bne .L32
	movbu (13,a0),d0
	cmp 1,d0
	bne .L32
	movbu (17,a0),d0
	cmp 1,d0
	bne .L32
	movbu (168,a0),d0
	xor 1,d0
	not d0
	inc d0
	lsr 31,d0
	rets
	.size	_idle_mf, .-_idle_mf
	.section	.text.measure_mf,"ax",@progbits
	.type	_measure_mf, @function
_measure_mf:
	movm [d2],(sp)
	add -16,sp
	mov (-1569165376),a1
	cmp 0,a1
	beq .L34
	mov d0,d1
	extbu d1
	cmp 0,d1
	beq .L36
	movbu (6,a1),d1
	xor 1,d1
	add -1,d1
	lsr 31,d1
	mov d1,d0
	extbu d1
.L36:
	movbu (_LI+46),d2
	add -1,d2
	lsr 31,d2
	extbu d0
	cmp d0,d2
	beq .L37
	cmp 0,d1
	beq .L38
	movbu (_LI+29),d0
	extbu d0
	movbu (_LI+45),d1
	cmp d1,d0
	beq .L34
.L38:
	clr d0
	jmp .L58
.L37:
	cmp 0,d1
	beq .L39
	movhu (24,a1),d0
	cmp 0,d0
	bne .L34
	mov a1,d0
	mov d1,(12,sp)
	call _idle_mf,[],0
	extbu d0
	mov (12,sp),d1
	cmp 0,d0
	beq .L34
.L39:
	movbu (_LI+47),d0
	btst 15,d0
	beq .L40
	movbu (_LI+47),d0
	add -1,d0
.L58:
	movbu d0,(_LI+47)
	jmp .L34
.L40:
	cmp 0,d1
	beq .L41
	movbu (_LI+47),d0
	cmp 63,d0
	bhi .L34
.L41:
	movbu (_LI+47),d0
	lsr 4,d0
	asl2 d0
	asl2 d0
	add 26,d0
	movbu d0,(_LI+47)
	mov 2307,d0
	call _li_af_send,[],0
.L34:
	ret [d2],20
	.size	_measure_mf, .-_measure_mf
	.section	.text.distance_text,"ax",@progbits
	.type	_distance_text, @function
_distance_text:
	movm [d2,d3,a2],(sp)
	add -8,sp
	mov d0,a0
	cmp -1,d1
	bne .L61
	mov 1,d0
	add a0,d0
	mov 126,d1
	jmp .L80
.L61:
	cmp 99,d1
	bhi .L75
	cmp 9,d1
	bls .L64
	mov 10,d2
	mov d1,d0
	clr d3
	mov d3,mdr
	divu d2,d0
	add 48,d0
	movbu d0,(a0)
	inc a0
.L64:
	mov 10,d0
	clr d2
	mov d2,mdr
	divu d0,d1
	mov mdr,d0
	add 48,d0
	movbu d0,(a0)
	mov 109,d1
	movbu d1,(1,a0)
	mov 3,d0
	add a0,d0
	movbu d1,(2,a0)
	jmp .L60
.L75:
	mov 0,a1
	mov 1,d2
.L63:
	mov d1,d0
	clr d3
	mov d3,mdr
	divu d2,d0
	mov mdr,d3
	mov d3,(sp)
	cmp 999,d0
	bls .L82
	mov 10,d0
	mul d0,d2
	inc a1
	jmp .L63
.L82:
	mov d3,d1
	add d1,d1
	cmp d1,d2
	bhi .L66
	inc d0
	cmp 1000,d0
	bne .L66
	inc a1
	mov 100,d0
.L66:
	movbu (_units,a1),d1
	movbu d1,(4,sp)
	mov 100,d1
	mov d0,d2
	clr d3
	mov d3,mdr
	divu d1,d2
	add 48,d2
	movbu d2,(a0)
	movbu (4,sp),d3
	and 15,d3
	cmp 2,d3
	beq .L67
	mov 1,a2
	add a0,a2
	jmp .L68
.L67:
	mov a0,a2
	add d3,a2
	mov 46,d2
	movbu d2,(1,a0)
.L68:
	mov d0,d1
	clr d2
	mov d2,mdr
	mov 10,d2
	divu d2,d1
	clr d2
	mov d2,mdr
	mov 10,d2
	divu d2,d1
	mov mdr,d2
	mov d2,a1
	mov 48,d2
	add a1,d2
	movbu d2,(a2)
	cmp 1,d3
	beq .L69
	mov 1,a1
	add a2,a1
	jmp .L70
.L69:
	mov 2,a1
	add a2,a1
	mov 46,d2
	movbu d2,(1,a2)
.L70:
	mov 10,d2
	clr d1
	mov d1,mdr
	divu d2,d0
	mov mdr,d2
	add 48,d2
	movbu d2,(a1)
	cmp 15,d3
	beq .L71
	mov 1,a0
	add a1,a0
	jmp .L72
.L71:
	mov 2,a0
	add a1,a0
	mov 48,d0
	movbu d0,(1,a1)
.L72:
	movbu (4,sp),d1
	lsr 4,d1
	cmp 1,d1
	beq .L73
	cmp 0,d1
	beq .L76
	mov 107,d0
	jmp .L74
.L76:
	mov 99,d0
.L74:
	movbu d0,(a0)
	inc a0
.L73:
	mov 1,d0
	add a0,d0
	mov 109,d1
.L80:
	movbu d1,(a0)
.L60:
	mov d0,a0
	ret [d2,d3,a2],20
	.size	_distance_text, .-_distance_text
	.section	.text.draw_line,"ax",@progbits
	.type	_draw_line, @function
_draw_line:
	movm [d2,d3,a2,a3],(sp)
	add -44,sp
	mov d0,(64,sp)
	mov d1,a2
	mov 100,d3
.L84:
	movbu (a2),d1
	cmp 0,d1
	beq .L95
	mov _LETTERS,a3
.L91:
	movbu (a3),d0
	cmp 0,d0
	bne .L85
.L88:
	mov 5,a1
	add a3,a1
	mov a1,(16,sp)
	clr d2
	jmp .L86
.L85:
	cmp d0,d1
	beq .L88
	movbu (2,a3),d2
	movbu (3,a3),d0
	add d2,d0
	movbu (4,a3),d2
	add d2,d0
	mov 3,d2
	mul d2,d0
	add 5,d0
	add d0,a3
	jmp .L91
.L86:
	mov a3,a0
	add d2,a0
	movbu (2,a0),d0
	mov d0,(32,sp)
	mov (16,sp),a0
	add 2,a0
	mov d0,(28,sp)
.L89:
	mov (28,sp),a1
	cmp 0,a1
	beq .L96
	movbu (-2,a0),d1
	movbu (-1,a0),d0
	asl 8,d0
	or d1,d0
	movbu (a0),d1
	asl 16,d1
	or d0,d1
	mov d1,mdr
	mov d2,a1
	movbu (_color.0,a1),d1
	and 31,d0
	add d3,d0
	movhu d0,(36,sp)
	mov mdr,d0
	lsr 5,d0
	and 31,d0
	mov (72,sp),a1
	add a1,d0
	movhu d0,(38,sp)
	mov mdr,d0
	lsr 10,d0
	and 31,d0
	add d3,d0
	movhu d0,(40,sp)
	mov mdr,d0
	lsr 15,d0
	add a1,d0
	movhu d0,(42,sp)
	mov d1,(12,sp)
	mov sp,a1
	mov 36,d1
	add a1,d1
	mov (64,sp),d0
	mov a0,(24,sp)
	call _li_rect,[],0
	mov (28,sp),a1
	add -1,a1
	mov a1,(28,sp)
	mov (24,sp),a0
	add 3,a0
	jmp .L89
.L96:
	mov (32,sp),d0
	mov 3,d1
	mul d1,d0
	mov (16,sp),a1
	add d0,a1
	mov a1,(16,sp)
	inc d2
	cmp d1,d2
	bne .L86
	movbu (1,a3),d0
	add d0,d3
	inc a2
	jmp .L84
.L95:
	ret [d2,d3,a2,a3],60
	.size	_draw_line, .-_draw_line
	.section	.text.li_scan,"ax",@progbits
	.global _li_scan
	.type	_li_scan, @function
_li_scan:
	movm [d2,d3,a2,a3],(sp)
	add -36,sp
	mov (1647066828),d3
	mov -1610612736,d0
	add d3,d0
	cmp 1610612735,d0
	bhi .L97
	btst 3,d3
	bne .L97
	mov d3,a0
	mov (a0),d0
	cmp -559038737,d0
	bne .L97
	mov (4,a0),a0
	mov -1610612736,d0
	add a0,d0
	cmp 1610612735,d0
	bls .L99
.L101:
	mov d3,d0
	and 3,d0
	mov d0,a3
	jmp .L100
.L99:
	mov a0,d1
	btst 3,d1
	bne .L101
	movhu (a0),d2
	mov d2,a3
.L100:
	mov 1,d1
	movbu d1,(23,sp)
	cmp 4352,a3
	beq .L102
	clr d2
	movbu d2,(23,sp)
.L102:
	mov 1132,a1
	add d3,a1
	movhu (-1569165960),d1
	movhu d1,(24,sp)
	movhu (24,sp),d1
	movhu (-1569165958),d2
	movhu d2,(26,sp)
	movhu (26,sp),d2
	movbu (_LI+44),d0
	mov d0,(16,sp)
	mov (1647050696),a2
	cmp 120,d0
	bhi .L103
	cmp d2,d1
	bne .L103
	mov -11,a0
	add d1,a0
	cmp 1,a0
	bhi .L103
	cmp 12,d1
	bne .L148
	mov 11,d0
	mov (16,sp),d2
	clr d1
	mov d1,mdr
	divu d0,d2
	mov (16,sp),d0
	add d2,d0
	mov d0,(16,sp)
	mov 4,d1
	mov d1,(28,sp)
	jmp .L106
.L148:
	mov 1,d2
	mov d2,(28,sp)
.L106:
	mov d3,d2
	and 3,d2
	mov d2,d1
.L111:
	mov d1,d0
	and 1,d0
	mov d0,a0
	mov (16,sp),d0
	add d0,a0
	btst 2,d1
	beq .L108
	add 12,a0
	cmp 135,a0
	bhi .L109
.L108:
	mov a0,d0
	asl2 d0
	mov a1,a0
	add d0,a0
	mov (a0),d0
	cmp d2,d0
	bls .L109
	mov (a0),d2
.L109:
	inc d1
	mov (28,sp),a0
	cmp a0,d1
	bne .L111
	jmp .L112
.L103:
	mul d2,d1
	cmp 136,d1
	bls .L113
	mov 136,d1
.L113:
	asl2 d1
	add a1,d1
	mov d3,d2
	and 3,d2
.L114:
	cmp a1,d1
	beq .L112
	mov (a1),d0
	cmp d2,d0
	bls .L115
	mov (a1),d2
.L115:
	inc4 a1
	jmp .L114
.L112:
	cmp 0,d2
	beq .L117
	mov d2,d0
	call _level,[],0
	mov d0,d2
	mov 24948,d0
	call _level,[],0
	mov d0,d1
	mov d0,a1
	add d2,a1
	mov -1610612736,d0
	add a2,d0
	cmp 1610612735,d0
	bhi .L119
	mov a2,d0
	btst 3,d0
	bne .L119
	movhu (24,sp),d2
	movhu (12,a2),d0
	cmp d0,d2
	bne .L119
	movhu (26,sp),d2
	movhu (14,a2),d0
	cmp d0,d2
	bne .L119
	movhu (18,a2),d0
	exthu d0
	mov d0,(28,sp)
	movhu (20,a2),d2
	mul d2,d0
	cmp 0,d0
	beq .L119
	mov a1,(12,sp)
	call _level,[],0
	mov d0,d1
	mov (12,sp),a1
.L119:
	cmp d1,a1
	bls .L125
	mov a1,d2
	sub d1,d2
	cmp 5888,a3
	beq .L117
	cmp 5120,a3
	beq .L117
	add 1152,d2
	jmp .L117
.L125:
	mov d3,d2
	and 3,d2
.L117:
	call _li_time,[],0
	cmp 4352,a3
	bne .L123
	movbu (_LI+30),d1
	cmp 0,d1
	beq .L123
	mov (_LI+40),a0
	mov d0,d1
	sub a0,d1
	asl2 d1
	lsr 2,d1
	cmp 400000,d1
	bhi .L123
	mov (_LI+36),d1
	cmp d2,d1
	bcc .L124
.L123:
	mov d2,(_LI+36)
.L124:
	mov d2,(_LI+32)
	movbu (23,sp),d1
	movbu d1,(_LI+30)
	movhu (-1569165960),d1
	movhu (-1569165958),d2
	asl2 d1
	asl2 d1
	and 15,d2
	or d2,d1
	movbu d1,(_LI+31)
	mov d0,(_LI+40)
	movbu (_LI+29),d0
	inc d0
	movbu d0,(_LI+29)
.L97:
	ret [d2,d3,a2,a3],52
	.size	_li_scan, .-_li_scan
	.section	.text.li_before,"ax",@progbits
	.global _li_before
	.type	_li_before, @function
_li_before:
	movm [a2],(sp)
	add -12,sp
	mov (-1569165376),a2
	movbu (_LI+46),d1
	cmp 0,d1
	beq .L150
	cmp 2050,d0
	beq .L150
	cmp 4354,d0
	beq .L150
	cmp 0,a2
	bne .L152
.L153:
	clr d0
	movbu d0,(_LI+46)
	jmp .L150
.L152:
	movhu (24,a2),d0
	cmp 5888,d0
	bne .L153
	mov 1,d0
	call _li_af_stop,[],0
	movhu (24,a2),d0
	cmp 5888,d0
	bne .L153
.L150:
	ret [a2],16
	.size	_li_before, .-_li_before
	.section	.text.li_after,"ax",@progbits
	.global _li_after
	.type	_li_after, @function
_li_after:
	movm [d2,a2],(sp)
	add -12,sp
	mov d1,d2
	mov (-1569165376),a2
	cmp 2307,d0
	bne .L164
	cmp 1,d1
	bne .L164
	movbu (_LI+46),d0
	cmp 0,d0
	bne .L164
	cmp d0,a2
	beq .L164
	movhu (24,a2),d0
	cmp 0,d0
	bne .L164
	mov a2,d0
	call _idle_mf,[],0
	extbu d0
	cmp 0,d0
	beq .L164
	call _li_af_magnified,[],0
	extbu d0
	cmp d2,d0
	beq .L164
	mov 5888,d0
	call _li_af_start,[],0
	movhu (24,a2),d0
	cmp 5888,d0
	bne .L164
	movbu d2,(_LI+46)
.L164:
	ret [d2,a2],20
	.size	_li_after, .-_li_after
	.section	.text.li_tick,"ax",@progbits
	.global _li_tick
	.type	_li_tick, @function
_li_tick:
	movm [d2,d3,a2,a3],(sp)
	add -32,sp
	mov d0,a2
	mov 18,d1
	mov 62961,d0
	call _li_prop,[],0
	extbu d0
	cmp 1,d0
	bne .L177
	clr d1
	mov 33569,d0
	call _li_prop,[],0
	extbu d0
	cmp 0,d0
	beq .L177
	call _li_lens,[],0
	mov d0,d2
	cmp 0,d0
	beq .L178
	mov d0,a0
	mov (12,a0),d2
.L178:
	mov (_LI),d0
	cmp 0,d0
	beq .L179
	cmp 0,d2
	beq .L180
	cmp d2,d0
	beq .L181
	mov (_LI+8),d1
	cmp d2,d1
	beq .L181
	mov d2,d3
	clr d1
	mov d1,mdr
	mov 5,d1
	divu d1,d3
	cmp d3,d0
	bls .L183
	mov d0,d3
	clr d1
	mov d1,mdr
	mov 5,d1
	divu d1,d3
	cmp d2,d3
	bcs .L181
.L183:
	mov d2,(_LI+8)
	mov d0,d2
	jmp .L185
.L181:
	clr d0
	mov d0,(_LI+8)
	jmp .L185
.L180:
	mov d2,(_LI+8)
.L188:
	mov d2,a0
	jmp .L187
.L179:
	mov d0,(_LI+8)
	cmp d0,d2
	beq .L188
.L185:
	call _li_focal,[],0
	mov d0,d3
	clr d1
	mov 41018,d0
	call _li_prop,[],0
	exthu d0
	mov d0,(12,sp)
	mov d3,d1
	mov d2,d0
	call _depth_of_field,[],0
	mov d2,a0
	mov d0,d2
.L187:
	mov 1,d0
	mov a0,(24,sp)
	call _measure_mf,[],0
	call _li_time,[],0
	mov d0,a3
	movbu (_LI+30),d3
	movbu d3,(22,sp)
	clr d1
	mov 34001,d0
	call _li_prop,[],0
	extbu d0
	mov (24,sp),a0
	cmp 2,d0
	beq .L210
	clr d1
	mov 34994,d0
	call _li_prop,[],0
	exthu d0
	mov (24,sp),a0
	cmp 120,d0
	bls .L189
	mov 60,d0
	jmp .L189
.L210:
	mov -1,d0
.L189:
	movbu d0,(_LI+44)
	mov (_LI+32),d1
	movbu (_LI+29),d3
	movbu (_LI+45),d0
	movbu d0,(28,sp)
	movbu (_LI+29),d0
	movbu d0,(_LI+45)
	extbu d3
	mov d3,(16,sp)
	movbu (28,sp),d3
	mov _LI,a1
	mov (16,sp),d0
	cmp d3,d0
	beq .L190
	mov a3,(_LI+20)
	cmp 0,d1
	jmp .L247
.L190:
	movbu (22,sp),d0
	cmp 0,d0
	beq .L191
	mov (_LI+36),d0
	cmp 0,d0
	beq .L191
	mov (_LI+40),d1
	mov a3,d0
	sub d1,d0
	asl2 d0
	lsr 2,d0
	cmp 149999,d0
	bls .L191
	mov (_LI+36),d1
	mov (_LI+16),d0
	cmp 0,d1
	beq .L191
	cmp d0,d1
.L247:
	bne .L192
.L191:
	movbu (13,a1),d0
	cmp 0,d0
	beq .L194
	mov (20,a1),d1
	mov a3,d0
	sub d1,d0
	asl2 d0
	lsr 2,d0
	movbu (22,sp),d3
	cmp 0,d3
	beq .L212
	mov 20000000,d1
	jmp .L195
.L212:
	mov 3000000,d1
.L195:
	cmp d1,d0
	bcs .L194
	clr d0
	movbu d0,(13,a1)
	jmp .L197
.L192:
	mov d1,(16,a1)
	cmp 2816,d1
	bls .L213
	add -2736,d1
	mov 10,d0
	mul d0,d1
	clr d3
	mov d3,mdr
	mov 1600,d3
	divu d3,d1
	mov d1,(28,sp)
	cmp d0,d1
	bls .L198
	jmp .L248
.L213:
	clr d0
.L248:
	mov d0,(28,sp)
.L198:
	movbu (13,a1),d0
	cmp 0,d0
	beq .L200
	movbu (28,a1),d0
	mov (28,sp),d1
	cmp d1,d0
	bls .L200
	mov (24,a1),d3
	mov a3,d0
	sub d3,d0
	asl2 d0
	lsr 2,d0
	cmp 1499999,d0
	bls .L201
.L200:
	mov (28,sp),d3
	movbu d3,(28,a1)
	mov a3,(24,a1)
.L201:
	movbu (28,a1),d0
	mov (28,sp),d1
	cmp d0,d1
	bcc .L214
	movbu (28,a1),d0
	jmp .L202
.L214:
	clr d0
.L202:
	movbu (13,a1),d3
	cmp 0,d3
	beq .L203
	movbu (14,a1),d3
	mov (28,sp),d1
	cmp d3,d1
	bne .L203
	movbu (15,a1),d3
	cmp d0,d3
	beq .L194
.L203:
	mov 1,d3
	movbu d3,(_LI+13)
	mov (28,sp),d3
	movbu d3,(_LI+14)
	movbu d0,(_LI+15)
	jmp .L197
.L177:
	clr d0
	call _measure_mf,[],0
	movbu (_LI+13),d2
	clr d0
	movbu d0,(_LI+13)
	extbu d2
	cmp 0,d2
	bne .L215
	mov d2,a0
.L194:
	mov (_LI),d0
	cmp a0,d0
	bne .L197
	mov (_LI+4),d0
	cmp d2,d0
	bne .L197
	jmp .L206
.L215:
	clr d2
	mov d2,a0
.L197:
	mov a0,(_LI)
	mov d2,(_LI+4)
	movbu (_LI+12),d0
	xor 1,d0
	movbu d0,(_LI+12)
.L206:
	cmp 0,a0
	bne .L207
	movbu (_LI+13),d0
	cmp a0,d0
	beq .L176
.L207:
	movhu (1820,a2),d0
	cmp 0,d0
	bne .L209
	mov -20473,d0
	movhu d0,(1820,a2)
.L209:
	movbu (_LI+12),d0
	cmp 0,d0
	beq .L176
	movhu (1820,a2),d0
	or 1024,d0
	movhu d0,(1820,a2)
.L176:
	ret [d2,d3,a2,a3],48
	.size	_li_tick, .-_li_tick
	.section	.text.li_paint,"ax",@progbits
	.global _li_paint
	.type	_li_paint, @function
_li_paint:
	movm [d2,d3,a2,a3],(sp)
	add -72,sp
	mov d0,a3
	mov (_LI),a2
	mov (_LI+4),d2
	mov d2,(24,sp)
	movbu (_LI+13),d0
	cmp 0,d0
	beq .L251
	movbu (_LI+14),d2
	mov d2,(16,sp)
	movbu (_LI+15),d2
	mov d2,(28,sp)
	mov 100,d0
	movhu d0,(32,sp)
	mov 281,d0
	movhu d0,(34,sp)
	mov 161,d0
	movhu d0,(36,sp)
	mov 289,d0
	movhu d0,(38,sp)
	mov 16,d0
	mov d0,(12,sp)
	mov sp,a0
	add 32,a0
	mov a0,d1
	mov a3,d0
	call _li_rect,[],0
	clr d3
	mov 6,a1
.L254:
	mov d3,d0
	inc d3
	mov (16,sp),d2
	cmp d0,d2
	bls .L252
	cmp 10,d2
	bne .L256
	mov 7,d0
	jmp .L253
.L252:
	mov (28,sp),d2
	cmp d3,d2
	bne .L257
	mov 1,d0
	jmp .L253
.L256:
	mov 4,d0
	jmp .L253
.L257:
	mov a1,d0
.L253:
	mov a1,d1
	mul d3,d1
	mov 96,a0
	add d1,a0
	mov a0,d2
	movhu d2,(32,sp)
	mov 283,d2
	movhu d2,(34,sp)
	add 99,d1
	movhu d1,(36,sp)
	mov 287,d1
	movhu d1,(38,sp)
	mov d0,(12,sp)
	mov sp,a0
	add 32,a0
	mov a0,d1
	mov a3,d0
	mov a1,(20,sp)
	call _li_rect,[],0
	mov (20,sp),a1
	cmp 10,d3
	bne .L254
.L251:
	cmp 0,a2
	beq .L250
	mov 70,d3
	movbu d3,(32,sp)
	mov 68,d0
	movbu d0,(33,sp)
	mov 32,d2
	movbu d2,(34,sp)
	mov a2,d1
	mov sp,a0
	add 35,a0
	mov a0,d0
	call _distance_text,[],0
	clr d0
	movbu d0,(a0)
	mov 233,d0
	mov d0,(12,sp)
	mov sp,a0
	mov 32,d1
	add a0,d1
	mov a3,d0
	call _draw_line,[],0
	mov (24,sp),d0
	cmp 0,d0
	beq .L250
	mov 68,d1
	movbu d1,(32,sp)
	mov 111,d0
	movbu d0,(33,sp)
	movbu d3,(34,sp)
	movbu d2,(35,sp)
	mov (24,sp),d1
	mov sp,a0
	mov 36,d0
	add a0,d0
	call _distance_text,[],0
	clr d0
	movbu d0,(a0)
	mov 256,d0
	mov d0,(12,sp)
	mov sp,a0
	mov 32,d1
	add a0,d1
	mov a3,d0
	call _draw_line,[],0
.L250:
	ret [d2,d3,a2,a3],88
	.size	_li_paint, .-_li_paint
	.section	.rodata
	.type	_color.0, @object
	.size	_color.0, 3
_color.0:
	.base64	"EAUE"
	.type	_units, @object
	.size	_units, 8
_units:
	.base64	"ARIRECIhIC8="
	.align 2
	.type	_exp2_tab, @object
	.size	_exp2_tab, 68
_exp2_tab:
	.long	65536
	.long	68438
	.long	71468
	.long	74632
	.long	77936
	.long	81386
	.long	84990
	.long	88752
	.long	92682
	.long	96785
	.long	101070
	.long	105545
	.long	110218
	.long	115098
	.long	120194
	.long	125515
	.long	131072
	.ident	"GCC: (GNU) 16.2.0"
