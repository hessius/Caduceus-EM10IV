	.file	"shot.c"
	.section .text
	.section	.text.put,"ax",@progbits
	.type	_put, @function
_put:
	movm [d2],(sp)
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (44,a0),d1
	xor d0,d1
	mov (40,a0),a1
	mov 1,d2
	add a1,d2
	mov d2,(40,a0)
	movbu d0,(a1)
	mov d1,d0
	lsr 4,d0
	and 15,d1
	asl2 d1
	mov d1,a1
	mov (_crc4,a1),d1
	xor d1,d0
	mov d0,d1
	and 15,d1
	asl2 d1
	lsr 4,d0
	mov d1,a1
	mov (_crc4,a1),d1
	xor d1,d0
	mov d0,(44,a0)
	retf [d2],4
	.size	_put, .-_put
	.section	.text.put32,"ax",@progbits
	.type	_put32, @function
_put32:
	movm [d2,d3],(sp)
	add -12,sp
	mov d0,d2
	mov 4,d3
.L3:
	mov d2,d0
	lsr 24,d0
	call _put,[],0
	asl 8,d2
	add -1,d3
	bne .L3
	ret [d2,d3],20
	.size	_put32, .-_put32
	.section	.text.chunk,"ax",@progbits
	.type	_chunk, @function
_chunk:
	add -12,sp
	mov d1,(20,sp)
	call _put32,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov -1,d0
	mov d0,(44,a0)
	mov (20,sp),d0
	call _put32,[],0
	ret [],12
	.size	_chunk, .-_chunk
	.section	.text.chunk_end,"ax",@progbits
	.type	_chunk_end, @function
_chunk_end:
	add -12,sp
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (44,a0),d0
	not d0
	call _put32,[],0
	ret [],12
	.size	_chunk_end, .-_chunk_end
	.section	.text.out_start,"ax",@progbits
	.type	_out_start, @function
_out_start:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (12,a0),d0
	add 63,d0
	and -64,d0
	rets
	.size	_out_start, .-_out_start
	.section	.text.path_of,"ax",@progbits
	.type	_path_of, @function
_path_of:
	movm [d2,d3,a2],(sp)
	mov d0,a1
	clr d0
.L10:
	mov a1,a0
	add d0,a0
	mov d0,a2
	movbu (_form.4,a2),d2
	movbu d2,(a0)
	inc d0
	cmp 16,d0
	bne .L10
	mov 10,a0
	mov a0,d2
.L11:
	mov a1,a2
	add a0,a2
	clr d3
	mov d3,mdr
	divu d2,d1
	mov mdr,d0
	add 48,d0
	movbu d0,(a2)
	add -1,a0
	cmp 6,a0
	bne .L11
	ret [d2,d3,a2],12
	.size	_path_of, .-_path_of
	.section	.text.shown,"ax",@progbits
	.type	_shown, @function
_shown:
	asl2 d0
	mov d0,a0
	mov (-1677720520,a0),d1
	mov d1,d0
	or -2147483648,d0
	mov 1610612736,a0
	add d0,a0
	cmp 1073741823,a0
	bhi .L17
	btst 3,d1
	beq .L15
.L17:
	clr d0
.L15:
	rets
	.size	_shown, .-_shown
	.section	.text.layers,"ax",@progbits
	.type	_layers, @function
_layers:
	movm [d2,d3,a2,a3],(sp)
	add -32,sp
	mov (-1677721352),d3
	mov (-1677721348),d2
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	clr d0
	mov d0,(92,a0)
	mov (-1677721352),d1
	exthu d1
	mov d1,(56,a0)
	mov (-1677721344),d0
	exthu d0
	mov d0,(60,a0)
	cmp 720,d1
	bne .L23
	cmp 480,d0
	beq .L24
.L23:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (56,a0),d0
	cmp 1024,d0
	bne .L25
	mov (60,a0),d0
	cmp 768,d0
	bne .L25
.L24:
	lsr 16,d3
	mov d3,(20,sp)
	lsr 16,d2
	mov d2,(24,sp)
	clr d2
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov a0,(28,sp)
.L52:
	mov 52,d0
	mul d2,d0
	mov (28,sp),a0
	mov (76,a0),a2
	add d0,a2
	mov 12,d0
	mul d2,d0
	mov d0,a0
	mov (-1677721436,a0),d0
	lsr 16,d0
	mov (20,sp),d1
	sub d1,d0
	mov d0,(8,a2)
	mov (-1677721432,a0),d0
	lsr 16,d0
	mov (24,sp),d3
	sub d3,d0
	mov d0,(12,a2)
	mov (-1677721436,a0),d0
	exthu d0
	mov d0,(16,sp)
	mov d0,(16,a2)
	mov (-1677721428,a0),d0
	exthu d0
	mov d0,(12,sp)
	mov d0,(20,a2)
	mov d2,d0
	asl2 d0
	mov d0,a3
	mov (-1677720496,a3),d0
	asl 6,d0
	mov d0,(4,a2)
	mov d2,d0
	add d0,d0
	mov d0,a1
	movhu (_scale.6,a1),d0
	mov d0,a0
	mov (-1677721600,a0),d1
	btst 1,d1
	beq .L53
	mov (-1677721596,a0),d0
	jmp .L26
.L53:
	mov 4096,d0
.L26:
	mov d0,(24,a2)
	btst 16,d1
	beq .L54
	mov (-1677721588,a0),a0
	jmp .L27
.L54:
	mov 4096,a0
.L27:
	mov a0,(28,a2)
	clr d1
	mov d1,(a2)
	mov (-1677720528),d1
	mov 32,d3
	asr d2,d3
	and d3,d1
	beq .L28
	mov (16,sp),d3
	add -1,d3
	cmp 2047,d3
	bhi .L28
	mov (12,sp),a1
	add -1,a1
	cmp 2047,a1
	bhi .L28
	mul d3,d0
	add 2048,d0
	lsr 12,d0
	mov d0,(16,sp)
	mov a0,d3
	mov a1,d0
	mul d0,d3
	lsr 12,d3
	mov 1,a0
	add d3,a0
	mov a0,(44,a2)
	cmp 2,d2
	bhi .L29
	mov (-1677721196,a3),d1
	mov d1,d3
	lsr 20,d3
	and 15,d3
	mov 9,d0
	lsr d3,d0
	btst 1,d0
	beq .L74
	btst 511,d1
	beq .L74
	clr d0
	sub d3,d0
	lsr 31,d0
	mov d0,(32,a2)
	lsr 12,d1
	and 1,d1
	xor 1,d1
	mov d1,(36,a2)
	mov (16,sp),d0
	cmp 0,d3
	beq .L33
	inc d0
	asl2 d0
	jmp .L34
.L33:
	add 2,d0
	lsr 1,d0
	add d0,d0
	add d0,d0
.L34:
	mov d0,(40,a2)
	jmp .L35
.L29:
	mov (1626156764,a3),a0
#APP
# 135 "shot.c" 1
	mov _ST,a1
# 0 "" 2
#NO_APP
	mov (-1677720876,a3),d3
	btst 511,d3
	beq .L28
	mov (72,a1),a1
	mov 2,d3
	mov d3,(32,a2)
	mov (16,sp),d0
	add 4,d0
	lsr 2,d0
	asl2 d0
	mov d0,(40,a2)
	mov d2,d0
	asl 9,d0
	add d0,a1
	clr d1
	mov d1,mdr
.L40:
	cmp 5,d2
	beq .L36
	cmp 127,d1
	bhi .L55
.L36:
	mov a0,a3
	add d1,a3
	mov d1,d0
	and 3,d0
	cmp 3,d0
	bne .L38
	movbu (a3),d3
	movbu d3,(12,sp)
	mov 1,d0
	movbu (a3),d3
	cmp 15,d3
	bhi .L39
	mov mdr,d0
.L39:
	movbu (12,sp),d3
	add d3,d0
	jmp .L37
.L38:
	movbu (a3),d0
	jmp .L37
.L55:
	mov mdr,d0
.L37:
	mov a1,a3
	add d1,a3
	movbu d0,(-1536,a3)
	inc d1
	cmp 512,d1
	bne .L40
.L35:
	mov (40,a2),d3
	cmp 4096,d3
	bhi .L41
	mov (4,a2),d0
	cmp d0,d3
	bhi .L41
	mov d2,d0
	call _shown,[],0
	mov d0,(a2)
.L41:
	cmp 0,d2
	bne .L42
	mov (32,a2),d0
	cmp d2,d0
	bne .L75
	mov (16,a2),d0
	cmp 640,d0
	bne .L75
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (56,a0),d0
	cmp 720,d0
	bne .L75
	mov (24,a2),d0
	cmp 4096,d0
	bne .L75
	movbu (a2),d0
	cmp 64,d0
	bne .L75
	movbu (1643847153),d0
	cmp 6,d0
	bne .L49
.L75:
	mov d2,(48,a2)
.L44:
	mov 1,d2
	jmp .L52
.L49:
	mov 8,d0
	mov d0,(48,a2)
	jmp .L44
.L42:
	clr d0
	mov d0,(48,a2)
	cmp 2,d2
	bhi .L50
.L74:
	inc d2
	jmp .L52
.L50:
	mov (a2),d0
	add -1,d0
	cmp -1073741826,d0
	bhi .L28
	mov (4,a2),d0
	btst 3,d0
	bne .L28
	cmp 127,d3
	bls .L28
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (92,a0),d1
	cmp 3,d1
	beq .L28
	mov d2,(92,a0)
	mov d0,(96,a0)
.L28:
	inc d2
	cmp 6,d2
	bne .L52
	mov 1,d0
	jmp .L22
.L25:
	clr d0
.L22:
	ret [d2,d3,a2,a3],48
	.size	_layers, .-_layers
	.section	.text.sign_word,"ax",@progbits
	.type	_sign_word, @function
_sign_word:
	movm [d2,d3,a2,a3],(sp)
	add -8,sp
#APP
# 135 "shot.c" 1
	mov _ST,a1
# 0 "" 2
#NO_APP
	add -4,d1
	lsr 1,d1
	mov d1,a0
	mov (112,a1),d1
	mov d1,d2
	lsr 8,d2
	mov d2,a2
	extbu d1
	mov d1,(sp)
	mov (140,a1),a1
	cmp 0,a1
	bne .L78
	mov d2,(sp)
	mov d1,a2
.L78:
	mov -6,a3
	add d0,a3
	clr d0
	mov d0,d2
.L82:
	cmp 6,a0
	bhi .L88
	mov d2,d1
	add a3,d1
	mov d1,d3
	lsr 1,d3
	cmp 71,d1
	bhi .L88
	mov d3,d1
	clr d3
	mov d3,mdr
	mov 6,d3
	divu d3,d1
	mov mdr,d3
	mov d3,(4,sp)
	mov d1,a1
	cmp 5,d3
	beq .L88
	mov 6,d3
	mov a0,d1
	mul d1,d3
	add d3,a1
	movbu (_font.5,a1),d3
	mov d3,mdr
	mov 4,d3
	mov (4,sp),d1
	sub d1,d3
	mov mdr,d1
	asr d3,d1
	btst 1,d1
	bne .L83
.L88:
	mov a2,d3
	jmp .L81
.L83:
	mov (sp),d3
.L81:
	mov d2,d1
	asl2 d1
	add d1,d1
	asl d1,d3
	or d3,d0
	inc d2
	cmp 4,d2
	bne .L82
	ret [d2,d3,a2,a3],24
	.size	_sign_word, .-_sign_word
	.section	.text.sign_do,"ax",@progbits
	.type	_sign_do, @function
_sign_do:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov d1,a3
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (100,a0),d2
	add d0,d2
	mov (104,a0),d0
	mul d1,d0
	add d0,d2
	mov 0,a2
.L91:
	clr d3
.L96:
	mov d3,a1
	add d2,a1
	mov (48,sp),d0
	cmp 0,d0
	bne .L92
	mov (a1),d1
	mov (108,a0),d0
	cmp d0,d1
	beq .L94
	jmp .L102
.L92:
	mov a2,d1
	mov d3,d0
	mov a0,(12,sp)
	mov a1,(16,sp)
	call _sign_word,[],0
	mov (12,sp),a0
	mov (16,sp),a1
	mov (48,sp),d1
	cmp 1,d1
	beq .L100
	mov (a1),d1
	cmp d0,d1
	bne .L94
	mov (108,a0),d0
.L100:
	mov d0,(a1)
.L94:
	add 4,d3
	cmp 84,d3
	bne .L96
	inc a2
	add a3,d2
	cmp 22,a2
	bne .L91
	mov 1,d0
	jmp .L90
.L102:
	mov (48,sp),d0
.L90:
	ret [d2,d3,a2,a3],36
	.size	_sign_do, .-_sign_do
	.section	.text.sign_strip,"ax",@progbits
	.type	_sign_strip, @function
_sign_strip:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (104,a2),d1
	mov d0,d2
	sub d1,d2
	cmp 21,d2
	bhi .L103
	mov (100,a2),d0
	lsr 2,d0
	asl2 d0
	mov (64,a2),a1
	mov d0,d3
	add a1,d3
	mov 84,d0
	add d3,d0
	mov d0,(16,sp)
	mov d3,a3
.L105:
	mov a3,d0
	sub d3,d0
	mov d0,(12,sp)
	mov d2,d1
	call _sign_word,[],0
	mov (140,a2),d1
	xor 1,d1
	mov d1,(140,a2)
	mov (a3),d1
	cmp d1,d0
	beq .L109
.L107:
	mov d2,d1
	mov (12,sp),d0
	call _sign_word,[],0
	mov (140,a2),d1
	xor 1,d1
	mov d1,(140,a2)
	mov (a3),d1
	cmp d0,d1
	bne .L106
	mov (108,a2),d0
	mov d0,(a3)
.L106:
	inc4 a3
	mov (16,sp),d0
	cmp a3,d0
	bne .L105
	jmp .L103
.L109:
	mov (108,a2),d0
	mov d0,(a3)
	jmp .L107
.L103:
	ret [d2,d3,a2,a3],36
	.size	_sign_strip, .-_sign_strip
	.section	.text.head,"ax",@progbits
	.type	_head, @function
_head:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	clr d2
.L111:
	mov d2,a0
	movbu (_sig.2,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L111
	mov 1229472850,d1
	mov 13,d0
	call _chunk,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (56,a2),d0
	call _put32,[],0
	mov (60,a2),d0
	call _put32,[],0
	mov 134348800,d0
	call _put32,[],0
	clr d0
	call _put,[],0
	call _chunk_end,[],0
	mov 1950701684,d1
	mov 422,d0
	call _chunk,[],0
	clr d2
.L112:
	mov d2,a0
	movbu (_key.1,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L112
	mov _regs.0,a2
	mov 0,a3
.L113:
	clr d3
.L119:
	movhu (2,a2),d0
	cmp d3,d0
	bls .L126
	cmp 8,a3
	bls .L120
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov a0,d1
	jmp .L114
.L120:
	mov -1677721600,d1
.L114:
	movhu (a2),d0
	mov d0,a1
	mov d3,d0
	asl2 d0
	mov a1,a0
	add d0,a0
	add d1,a0
	mov (a0),a0
	mov d2,d1
.L116:
	mov a0,d0
	lsr 28,d0
	mov d0,a1
	cmp 9,d0
	bhi .L121
	mov 48,d0
	jmp .L115
.L121:
	mov 87,d0
.L115:
	add a1,d0
	mov d1,(16,sp)
	mov a0,(12,sp)
	call _put,[],0
	mov (12,sp),d0
	asl2 d0
	asl2 d0
	mov d0,a0
	mov (16,sp),d1
	add -1,d1
	bne .L116
	mov 32,d0
	call _put,[],0
	inc d3
	jmp .L119
.L126:
	inc a3
	inc4 a2
	cmp 11,a3
	bne .L113
	call _chunk_end,[],0
	ret [d2,d3,a2,a3],36
	.size	_head, .-_head
	.section	.text.put_row,"ax",@progbits
	.type	_put_row, @function
_put_row:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
#APP
# 135 "shot.c" 1
	mov _ST,a1
# 0 "" 2
#NO_APP
	mov (68,a1),a0
	mov (56,a1),d0
	mov 3,d1
	mul d1,d0
	add a0,d0
	mov d0,(12,sp)
	mov (144,a1),d0
	mov d0,(4,sp)
	mov (40,a1),a2
	mov (44,a1),d1
	mov (48,a1),d0
	mov (52,a1),a1
.L128:
	mov (12,sp),a3
	cmp a3,a0
	bcc .L133
	mov 1,d2
	add a0,d2
	mov d2,(8,sp)
	movbu (a0),d2
	mov d2,d3
	extbu d3
	add d3,d0
	add d0,a1
	xor d1,d3
	extbu d3
	asl2 d3
	mov (4,sp),a3
	add d3,a3
	mov (a3),d3
	lsr 8,d1
	xor d3,d1
	mov a2,(sp)
	mov a2,d3
	btst 3,d3
	bne .L129
	mov (12,sp),d3
	mov (8,sp),a3
	sub a3,d3
	cmp 2,d3
	ble .L129
	movbu (1,a0),d2
	add d2,d0
	add d0,a1
	mov d1,d3
	xor d2,d3
	extbu d3
	asl2 d3
	mov (4,sp),a3
	add d3,a3
	mov (a3),d3
	lsr 8,d1
	xor d1,d3
	mov d3,mdr
	movbu (2,a0),d3
	add d3,d0
	mov d0,(sp)
	add d0,a1
	mov mdr,d1
	xor d3,d1
	extbu d1
	asl2 d1
	mov (4,sp),a3
	add d1,a3
	mov (a3),a3
	mov mdr,d0
	lsr 8,d0
	mov a3,d1
	xor d0,d1
	mov d1,a3
	mov 4,d0
	add a0,d0
	mov d0,(8,sp)
	movbu (a0),d1
	asl 8,d2
	or d1,d2
	asl 16,d3
	or d3,d2
	movbu (3,a0),d1
	mov d1,d3
	asl 24,d3
	or d2,d3
	mov (sp),d0
	add d1,d0
	add d0,a1
	mov a3,d2
	xor d2,d1
	extbu d1
	asl2 d1
	mov (4,sp),a0
	add d1,a0
	mov (a0),d1
	lsr 8,d2
	xor d2,d1
	mov d3,(a2)
	inc4 a2
	jmp .L130
.L129:
	inc a2
	mov (sp),a0
	movbu d2,(a0)
.L130:
	mov (8,sp),a0
	jmp .L128
.L133:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov a2,(40,a0)
	mov d1,(44,a0)
	mov 65521,d1
	clr d3
	mov d3,mdr
	divu d1,d0
	mov mdr,d2
	mov d2,(48,a0)
	mov a1,d2
	mov d3,mdr
	divu d1,d2
	mov mdr,d0
	mov d0,(52,a0)
	ret [d2,d3,a2,a3],32
	.size	_put_row, .-_put_row
	.section	.text.exists,"ax",@progbits
	.type	_exists, @function
_exists:
	add -32,sp
	mov d0,d1
	mov sp,a0
	mov 16,d0
	add a0,d0
	call _path_of,[],0
	mov _rd,d1
	mov sp,a0
	mov 16,d0
	add a0,d0
	call _fw_open,[],0
	cmp 0,a0
	beq .L135
	mov a0,d0
	mov a0,(12,sp)
	call _fw_close,[],0
	mov (12,sp),a0
.L135:
	clr d0
	sub a0,d0
	mov a0,d1
	or d1,d0
	lsr 31,d0
	ret [],32
	.size	_exists, .-_exists
	.section	.text.number,"ax",@progbits
	.type	_number, @function
_number:
	movm [d2,d3,a2],(sp)
	add -12,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (20,a2),d0
	cmp 0,d0
	bne .L141
	mov d0,(16,a2)
	mov 14,d3
	mov 8192,d2
.L143:
	mov (16,a2),d0
	mov d2,d1
	add d0,d1
	cmp 10000,d1
	bhi .L142
	mov -1,d1
	add d2,d1
	add d1,d0
	call _exists,[],0
	cmp 0,d0
	beq .L142
	mov (16,a2),d0
	add d2,d0
	mov d0,(16,a2)
.L142:
	lsr 1,d2
	add -1,d3
	bne .L143
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 1,d0
	mov d0,(20,a0)
.L141:
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
.L144:
	mov (16,a2),d0
	cmp 9999,d0
	bhi .L147
	call _exists,[],0
	cmp 0,d0
	beq .L147
	mov (16,a2),d0
	inc d0
	mov d0,(16,a2)
	jmp .L144
.L147:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (16,a0),d0
	ret [d2,d3,a2],24
	.size	_number, .-_number
	.section	.text.sign_hide,"ax",@progbits
	.type	_sign_hide, @function
_sign_hide:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (116,a2),d0
	cmp 0,d0
	beq .L154
	mov (140,a2),d0
	cmp 0,d0
	beq .L156
	mov 400,d0
	call _fw_sleep,[],0
.L156:
	clr d3
	mov 2,a3
.L157:
	clr d2
.L161:
	mov (116,a2),d0
	cmp d2,d0
	bls .L169
	mov d2,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov a3,(12,sp)
	mov (96,a2),d1
	mov (120,a0),d0
	call _sign_do,[],0
	inc d2
	jmp .L161
.L169:
	mov (92,a2),d0
	call _shown,[],0
	mov -1,d1
	add d0,d1
	cmp -1073741826,d1
	bhi .L159
	mov 2,d1
	mov d1,(12,sp)
	mov (96,a2),d1
	call _sign_do,[],0
.L159:
	cmp 0,d3
	beq .L160
	clr d0
	mov d0,(116,a2)
	jmp .L154
.L160:
	mov 60,d0
	call _fw_sleep,[],0
	mov 1,d3
	jmp .L157
.L154:
	ret [d2,d3,a2,a3],32
	.size	_sign_hide, .-_sign_hide
	.section	.text.lines_in,"ax",@progbits
	.type	_lines_in, @function
_lines_in:
	movm [d2,d3,a2,a3],(sp)
	add -32,sp
	mov d0,(52,sp)
	mov d1,a2
	mov (4,a2),d0
	mov (60,sp),d1
	mul d0,d1
	mov (a2),d2
	add d1,d2
	mov (64,sp),d1
	mul d1,d0
	add d2,d0
	mov d0,(12,sp)
	cmp -1006632960,d0
	bls .L181
	call _fw_lock,[],0
	mov d0,(20,sp)
	call _fw_mode,[],0
	mov d0,a3
	jmp .L171
.L181:
	mov 0,a3
	mov a3,(20,sp)
.L171:
	call _fw_flush,[],0
	clr d1
	mov d1,d0
.L172:
	mov (64,sp),d3
	cmp 0,d3
	beq .L185
	mov d2,d3
	lsr 27,d3
	mov d3,(16,sp)
	cmp d1,d3
	beq .L173
	mov d2,d0
	cmp -1006632961,d2
	bls .L183
	call _fw_map,[],0
.L183:
	and -134217728,d0
	cmp -1073741825,d0
	bhi .L173
	add -1073741824,d0
.L173:
	mov d2,d1
	and 134217727,d1
	mov 134217728,a1
	sub d1,a1
	mov (40,a2),a0
	cmp a1,a0
	bls .L176
	mov a1,a0
.L176:
	or d0,d1
	mov d1,(24,sp)
	mov a0,d1
	lsr 2,d1
	asl2 d1
	mov d1,(28,sp)
	clr d1
.L177:
	mov (28,sp),d3
	cmp d1,d3
	beq .L186
	mov (52,sp),a1
	add d1,a1
	mov (24,sp),a0
	add d1,a0
	mov (a0),a0
	mov a0,(a1)
	add 4,d1
	jmp .L177
.L186:
	mov (64,sp),d1
	add -1,d1
	mov d1,(64,sp)
	mov (4,a2),d1
	add d1,d2
	mov (40,a2),d1
	mov (52,sp),d3
	add d1,d3
	mov d3,(52,sp)
	mov (16,sp),d1
	jmp .L172
.L185:
	mov (12,sp),a0
	cmp -1006632960,a0
	bls .L170
	mov a3,d0
	call _fw_mode_set,[],0
	mov (20,sp),d0
	call _fw_unlock,[],0
.L170:
	ret [d2,d3,a2,a3],48
	.size	_lines_in, .-_lines_in
	.section	.text.send,"ax",@progbits
	.type	_send, @function
_send:
	movm [d2,d3,a2],(sp)
	add -16,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (32,a2),d3
	cmp 0,d3
	bne .L190
	call _out_start,[],0
	mov (40,a2),d2
	sub d0,d2
	mov d0,(40,a2)
	mov (36,a2),d1
	mov d1,(12,sp)
	mov d2,d1
	call _fw_write,[],0
	mov 1,a0
	cmp d0,d2
	beq .L189
	mov d3,a0
.L189:
	mov a0,d0
	jmp .L187
.L190:
	mov 1,d0
.L187:
	ret [d2,d3,a2],28
	.size	_send, .-_send
	.section	.text.draw,"ax",@progbits
	.type	_draw, @function
_draw:
	movm [d2,d3,a2,a3],(sp)
	add -88,sp
	mov d0,a1
	mov d1,d2
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 52,d0
	mov a1,d1
	mul d1,d0
	mov (76,a0),a2
	add d0,a2
	mov (a2),d1
	cmp 0,d1
	beq .L192
	mov (12,a2),d0
	sub d0,d2
	bns .L192
	mov (20,a2),d0
	cmp d2,d0
	ble .L192
	mov (72,a0),d3
	mov d3,(72,sp)
	mov 8388605,d0
	add a1,d0
	asl 9,d0
	mov d0,(76,sp)
	mov (24,a2),d3
	mov d3,(52,sp)
	mov (32,a2),d3
	mov d3,(68,sp)
	mov (8,a2),a3
	mov (16,a2),d0
	add a3,d0
	mov d0,(84,sp)
	mov (56,a0),d3
	mov d3,(80,sp)
	mov (68,a0),d3
	mov d3,(32,sp)
	mov 3,d3
	mov a3,d0
	mul d0,d3
	mov (28,a2),d0
	mul d0,d2
	lsr 12,d2
	mov (32,a0),d0
	cmp 0,d0
	beq .L194
	mov (4,a2),d0
	mul d2,d0
	add -1073741824,d1
	add d1,d0
	mov d0,(40,sp)
	jmp .L195
.L194:
	mov (64,a0),d0
	mov d0,(40,sp)
	mov 1,d0
	mov d0,(16,sp)
	mov d2,(12,sp)
	mov a2,d1
	mov (64,a0),d0
	mov a1,(28,sp)
	call _lines_in,[],0
	mov (28,sp),a1
.L195:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (92,a0),d0
	cmp a1,d0
	bne .L196
	mov (112,a0),d0
	cmp 0,d0
	beq .L196
	mov (32,a0),d0
	cmp 0,d0
	bne .L196
	mov d2,d0
	call _sign_strip,[],0
.L196:
	mov (48,a2),d0
	mov d0,d1
	add a3,d1
	mov d1,(36,sp)
	mov 3,d1
	mul d0,d1
	mov d3,a0
	add d1,a0
	mov (32,sp),d2
	add d2,a0
	mov (52,sp),d2
	mul d2,d0
	add 2048,d0
	mov d0,(32,sp)
	clr d3
	mov d3,(44,sp)
	mov d3,(64,sp)
	mov d3,(60,sp)
	mov -1,a1
	mov a1,(56,sp)
	mov 256,d0
.L197:
	mov (36,sp),a1
	mov (84,sp),d2
	cmp d2,a1
	bge .L192
	mov (80,sp),d2
	mov (36,sp),d3
	cmp d3,d2
	bls .L198
	mov (32,sp),d1
	lsr 12,d1
	mov d1,(24,sp)
	mov (68,sp),d2
	cmp 2,d2
	bne .L199
	mov (40,sp),d3
	mov d1,a3
	add d3,a3
	movbu (a3),d1
	mov d1,d0
	and 127,d0
	asl2 d0
	mov (76,sp),a1
	add d0,a1
	mov (72,sp),d2
	add d2,a1
	movbu (3,a1),d0
	cmp 0,d0
	bne .L200
	mov (52,sp),d3
	cmp 4096,d3
	bne .L198
	mov (24,sp),d2
	btst 3,d2
	bne .L198
	extbu d1
	mov 16843009,d2
	mul d2,d1
	mov (a3),a1
	cmp d1,a1
	bne .L198
	mov (36,sp),d1
	add 3,d1
	mov d1,(36,sp)
	add 9,a0
	mov (32,sp),d2
	add 12288,d2
	mov d2,(32,sp)
	jmp .L198
.L200:
	asl2 d0
	add d0,d0
	movbu (a1),d3
	mov d3,(24,sp)
	movbu (1,a1),d1
	mov d1,(20,sp)
	movbu (2,a1),d1
	jmp .L201
.L199:
	mov (68,sp),d2
	cmp 1,d2
	bne .L202
	mov (24,sp),d2
	asl2 d2
	mov (40,sp),a1
	add d2,a1
	mov (36,a2),d0
	cmp 0,d0
	bne .L214
	movbu (a1),d1
	jmp .L203
.L214:
	mov 255,d1
.L203:
	mov d1,d0
	lsr 7,d0
	add d1,d0
	movbu (1,a1),d1
	movbu (2,a1),d3
	mov d3,(20,sp)
	movbu (3,a1),d2
	mov d2,(24,sp)
	jmp .L201
.L202:
	mov (32,sp),d3
	lsr 13,d3
	mov d3,(48,sp)
	mov d3,d1
	asl2 d1
	mov (40,sp),a1
	add d1,a1
	mov (a1),d1
	mov (56,sp),a1
	cmp a1,d3
	beq .L204
	mov d1,d3
	lsr 8,d3
	extbu d3
	mov -128,a1
	add d3,a1
	mov d1,d3
	lsr 24,d3
	add -128,d3
	mov d3,(44,sp)
	mov 91881,d2
	mul d3,d2
	mov 32768,d3
	add d2,d3
	mov d3,(60,sp)
	mov -22554,a3
	mov a1,d2
	mov a3,d3
	mul d3,d2
	mov d2,a3
	add 32768,a3
	mov (44,sp),d3
	mov -46802,d2
	mul d2,d3
	add a3,d3
	mov d3,(64,sp)
	mov a1,d3
	mov 116130,d2
	mul d2,d3
	add 32768,d3
	mov d3,(44,sp)
.L204:
	mov (24,sp),d3
	btst 1,d3
	bne .L227
	asl 16,d1
.L227:
	and 16711680,d1
	mov (60,sp),d3
	add d1,d3
	bns .L215
	cmp 16777215,d3
	bgt .L216
	lsr 16,d3
	jmp .L207
.L215:
	clr d3
	jmp .L207
.L216:
	mov 255,d3
.L207:
	mov d3,(24,sp)
	mov (64,sp),d2
	add d1,d2
	bns .L217
	cmp 16777215,d2
	bgt .L218
	lsr 16,d2
	jmp .L208
.L217:
	clr d2
	jmp .L208
.L218:
	mov 255,d2
.L208:
	mov d2,(20,sp)
	mov (44,sp),a1
	add a1,d1
	bns .L219
	cmp 16777215,d1
	bgt .L220
	lsr 16,d1
	jmp .L209
.L219:
	clr d1
	jmp .L209
.L220:
	mov 255,d1
.L209:
	mov (48,sp),d2
	mov d2,(56,sp)
.L201:
	cmp 256,d0
	bne .L210
	mov (24,sp),d3
	movbu d3,(a0)
	mov (20,sp),d2
	movbu d2,(1,a0)
	movbu d1,(2,a0)
	jmp .L198
.L210:
	mov 256,a3
	sub d0,a3
	movbu (a0),d3
	mov a3,d2
	mul d2,d3
	mov d3,a1
	mov (24,sp),d3
	mul d0,d3
	add a1,d3
	add 128,d3
	lsr 8,d3
	movbu d3,(a0)
	movbu (1,a0),d3
	mul d2,d3
	mov (20,sp),d2
	mul d0,d2
	add d2,d3
	add 128,d3
	lsr 8,d3
	movbu d3,(1,a0)
	movbu (2,a0),d2
	mov a3,d3
	mul d3,d2
	mul d0,d1
	add d1,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(2,a0)
.L198:
	mov (36,sp),d1
	inc d1
	mov d1,(36,sp)
	add 3,a0
	mov (32,sp),d2
	mov (52,sp),d3
	add d3,d2
	mov d2,(32,sp)
	jmp .L197
.L192:
	ret [d2,d3,a2,a3],104
	.size	_draw, .-_draw
	.section	.text.block_ok,"ax",@progbits
	.type	_block_ok, @function
_block_ok:
	movm [d2,d3,a2],(sp)
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L230
.L232:
	clr d0
	jmp .L229
.L230:
	movbu (1643847153),d0
	cmp 6,d0
	beq .L232
	mov 1616083872,a1
.L234:
	mov (a1),a0
	cmp 0,a0
	beq .L233
	mov (8,a0),d1
	movhu (24,a0),d0
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (88,a2),d3
	mov 32481280,d2
	add d3,d2
	cmp d2,d1
	bcc .L233
	mov (12,a0),d2
	exthu d0
	mul d0,d2
	add d2,d1
	cmp d3,d1
	bls .L233
	movhu (20,a0),d1
	cmp d1,d0
	bne .L232
.L233:
	add 8,a1
	cmp 1616084584,a1
	bne .L234
	mov 1,d0
.L229:
	ret [d2,d3,a2],12
	.size	_block_ok, .-_block_ok
	.section	.text.stop,"ax",@progbits
	.type	_stop, @function
_stop:
	movm [a2],(sp)
	add -12,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (8,a2),d0
	cmp 0,d0
	beq .L244
.L246:
	mov 2,d0
	jmp .L243
.L244:
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L246
	mov (32,a2),d0
	cmp 0,d0
	beq .L243
	call _block_ok,[],0
	add d0,d0
	xor 2,d0
.L243:
	ret [a2],16
	.size	_stop, .-_stop
	.section	.text.copy_all,"ax",@progbits
	.type	_copy_all, @function
_copy_all:
	movm [d2,d3,a2,a3],(sp)
	add -52,sp
	mov d0,(72,sp)
	call _out_start,[],0
	mov d0,(44,sp)
	clr d2
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov a0,(48,sp)
.L272:
	mov 52,d0
	mul d2,d0
	mov (48,sp),a0
	mov (76,a0),a2
	add d0,a2
	mov (a2),d0
	cmp 0,d0
	beq .L254
	mov 8192,d1
	mov (40,a2),d0
	clr d3
	mov d3,mdr
	divu d0,d1
	mov d1,(40,sp)
	mov 4,a0
	mov a0,(32,sp)
.L270:
	mov d2,d0
	call _shown,[],0
	mov d0,d3
	cmp 2,d2
	bls .L273
.L258:
	mov d2,d0
	call _shown,[],0
	mov d0,(24,sp)
	mov d0,(a2)
	cmp 0,d0
	beq .L254
	clr d3
	mov d3,(28,sp)
	mov d3,a3
	jmp .L257
.L273:
	mov 60,a3
.L255:
	mov d2,d0
	call _shown,[],0
	cmp d3,d0
	bne .L258
	mov 1,d0
	call _fw_sleep,[],0
	add -1,a3
	bne .L255
	jmp .L258
.L267:
	mov (40,a2),d1
	mov d1,(20,sp)
	call _stop,[],0
	mov (20,sp),d1
	cmp 0,d0
	bne .L274
	mov a3,d0
	mul d1,d0
	mov (72,sp),d1
	add d0,d1
	mov d1,(36,sp)
	sub a3,d3
	mov (40,sp),d0
	cmp d0,d3
	bls .L261
	mov d0,d3
.L261:
	mov (24,sp),a0
	mov d3,(16,sp)
	mov a3,(12,sp)
	mov a2,d1
	cmp -1073741825,a0
	bhi .L262
	mov (36,sp),d0
	call _lines_in,[],0
.L263:
	mov d2,d0
	call _shown,[],0
	mov (24,sp),a0
	cmp a0,d0
	beq .L266
	mov d2,d0
	call _shown,[],0
	mov d0,(24,sp)
	mov (28,sp),a0
	inc a0
	mov a0,(28,sp)
.L266:
	add d3,a3
.L257:
	mov (44,a2),d3
	cmp a3,d3
	bhi .L267
	jmp .L291
.L262:
	mov (44,sp),d0
	call _lines_in,[],0
	mov (40,a2),d1
	mul d3,d1
	lsr 2,d1
	asl2 d1
	clr d0
.L264:
	cmp d0,d1
	beq .L263
	mov (44,sp),a1
	add d0,a1
	mov (36,sp),a0
	add d0,a0
	mov (a1),a1
	mov a1,(a0)
	add 4,d0
	jmp .L264
.L291:
	cmp 2,d2
	bhi .L275
	mov 2,d0
	jmp .L268
.L275:
	mov 1,d0
.L268:
	mov (28,sp),d3
	cmp d0,d3
	bcs .L269
	mov (32,sp),a0
	add -1,a0
	mov a0,(32,sp)
	bne .L270
.L269:
	mov (a2),d0
	cmp 0,d0
	beq .L254
	mov (72,sp),d3
	mov d3,(a2)
	mov (40,a2),d1
	mov d1,(4,a2)
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (116,a0),d0
	cmp 0,d0
	beq .L271
	mov (92,a0),d0
	cmp d2,d0
	bne .L271
	mov 2,d0
	mov d0,(12,sp)
	mov d3,d0
	call _sign_do,[],0
.L271:
	mov (44,a2),d0
	mov (40,a2),d1
	mul d1,d0
	mov (72,sp),d3
	add d0,d3
	mov d3,(72,sp)
.L254:
	inc d2
	cmp 6,d2
	bne .L272
	call _fw_flush,[],0
	clr d0
	jmp .L252
.L274:
	mov 2,d0
.L252:
	ret [d2,d3,a2,a3],68
	.size	_copy_all, .-_copy_all
	.section	.text.sign_show,"ax",@progbits
	.type	_sign_show, @function
_sign_show:
	movm [d2,d3,a2,a3],(sp)
	add -28,sp
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (92,a2),d0
	cmp 0,d0
	beq .L292
	mov (32,a2),d0
	cmp 0,d0
	bne .L294
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bls .L292
	movbu (1643847153),d0
	cmp 6,d0
	bne .L292
.L294:
	mov (132,a2),d1
	mov (136,a2),d0
	cmp d0,d1
	bne .L295
.L297:
	mov (92,a2),d1
	mov d1,(20,sp)
	mov d1,d0
	call _shown,[],0
	mov d0,d3
	mov -1,d0
	add d3,d0
	cmp -1073741826,d0
	bls .L337
	jmp .L292
.L295:
	mov (140,a2),d2
	cmp 0,d2
	bne .L297
	mov (116,a2),d0
	cmp d2,d0
	beq .L297
	mov d2,d3
	mov 2,a3
.L298:
	mov (116,a2),d0
	cmp d3,d0
	bls .L340
	mov d3,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov a3,(12,sp)
	mov (96,a2),d1
	mov (120,a0),d0
	call _sign_do,[],0
	inc d3
	jmp .L298
.L340:
	mov 1,d0
	mov d0,(140,a2)
	mov 120,a3
	add a2,a3
	mov d2,d3
.L300:
	mov (116,a2),d0
	cmp d3,d0
	bls .L341
	clr d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov (a3),d0
	call _sign_do,[],0
	cmp 0,d0
	beq .L301
	mov 1,d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov (a3),d0
	call _sign_do,[],0
	mov (a3),d1
	mov 30,d0
	add d2,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov d1,(a0)
	inc d2
.L301:
	inc d3
	inc4 a3
	jmp .L300
.L341:
	mov d2,(116,a2)
	cmp 0,d2
	bne .L297
	jmp .L292
.L337:
	mov (116,a2),d1
	cmp 2,d1
	bhi .L292
	mov 120,a0
	add a2,a0
	mov d1,d0
	asl2 d0
	add a0,d0
.L303:
	cmp d0,a0
	beq .L342
	inc4 a0
	mov (-4,a0),a1
	cmp d3,a1
	bne .L303
	jmp .L292
.L342:
	cmp 0,d1
	bne .L305
	mov (76,a2),a0
	mov (20,sp),d0
	add -3,d0
	asl 9,d0
	mov (72,a2),a1
	add d0,a1
	mov d1,(112,a2)
	inc4 a1
	mov 1,d0
.L310:
	movbu (3,a1),d2
	mov d2,a3
	cmp 32,d2
	bne .L308
	movbu (a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L307
	movbu (1,a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L308
	movbu (2,a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L308
	mov d0,d1
	asl 8,d1
	jmp .L308
.L307:
	cmp 39,d2
	bhi .L308
	movbu (1,a1),d2
	mov d2,a3
	cmp 39,d2
	bhi .L308
	movbu (2,a1),d2
	mov d2,a3
	cmp 39,d2
	bhi .L308
	mov d0,(112,a2)
.L308:
	inc d0
	inc4 a1
	cmp 32,d0
	bne .L310
	cmp 0,d1
	beq .L338
	mov (112,a2),a3
	cmp 0,a3
	beq .L338
	mov (20,sp),d2
	mov 52,d0
	mul d0,d2
	add d2,a0
	mov a3,d0
	or d1,d0
	mov d0,(112,a2)
	mov 4,a3
.L313:
	mov (44,a0),d0
	clr d1
	mov d1,mdr
	mov 5,d1
	divu d1,d0
	mov 22,d1
	add a3,d1
	cmp d1,d0
	bcs .L338
	mov (40,a0),d2
	add -92,d2
	lsr 2,d2
	asl2 d2
.L314:
	mov (40,a0),d0
	cmp d2,d0
	bls .L343
	mov d2,(100,a2)
	mov a3,(104,a2)
	mov (96,a2),d1
	mov d1,(16,sp)
	mov a3,d0
	mul d1,d0
	mov d3,a1
	add d0,a1
	add d2,a1
	mov (a1),a1
	mov a1,(108,a2)
	mov a1,d0
	extbu d0
	mov 16843009,d1
	mul d1,d0
	cmp d0,a1
	beq .L315
.L316:
	add -32,d2
	jmp .L314
.L315:
	clr d0
	mov d0,(12,sp)
	mov (16,sp),d1
	mov d3,d0
	mov a0,(24,sp)
	call _sign_do,[],0
	mov (24,sp),a0
	cmp 0,d0
	beq .L316
.L319:
	mov (116,a2),d0
	mov 1,d1
	add d0,d1
	mov d1,(116,a2)
	add 30,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov d3,(a0)
	mov 1,d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov d3,d0
	call _sign_do,[],0
	jmp .L292
.L343:
	add 12,a3
	jmp .L313
.L338:
	clr d0
	mov d0,(92,a2)
	jmp .L292
.L305:
	clr d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov d3,d0
	call _sign_do,[],0
	cmp 0,d0
	bne .L319
.L292:
	ret [d2,d3,a2,a3],44
	.size	_sign_show, .-_sign_show
	.section	.text.save,"ax",@progbits
	.type	_save, @function
_save:
	movm [d2,d3,a2],(sp)
	add -20,sp
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (88,a0),d2
	add 16777216,d2
	mov (40,a0),a2
	call _out_start,[],0
	mov d0,(16,sp)
.L345:
	cmp a2,d2
	bcc .L354
	call _stop,[],0
	cmp 0,d0
	bne .L350
	mov a2,d3
	sub d2,d3
	cmp 16320,d3
	bls .L347
	mov 16320,d3
.L347:
	clr d0
.L348:
	mov d0,a1
	add d2,a1
	mov (16,sp),a0
	add d0,a0
	mov (a1),d1
	mov d1,(a0)
	add 4,d0
	cmp d0,d3
	bhi .L348
	call _sign_show,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (36,a0),d0
	mov d0,(12,sp)
	mov d3,d1
	mov (16,sp),d0
	call _fw_write,[],0
	cmp d3,d0
	bne .L351
	add d3,d2
	jmp .L345
.L354:
	clr d0
	jmp .L344
.L350:
	mov 2,d0
	jmp .L344
.L351:
	mov 3,d0
.L344:
	ret [d2,d3,a2],32
	.size	_save, .-_save
	.section	.text.make_file,"ax",@progbits
	.type	_make_file, @function
_make_file:
	movm [d2,d3,a2,a3],(sp)
	add -28,sp
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (56,a0),d2
	mov (32,a0),d0
	cmp 0,d0
	beq .L356
	mov (88,a0),d0
	add 16777216,d0
	jmp .L357
.L356:
	call _out_start,[],0
.L357:
#APP
# 135 "shot.c" 1
	mov _ST,a3
# 0 "" 2
#NO_APP
	mov d0,(40,a3)
	call _head,[],0
	call _send,[],0
	cmp 0,d0
	beq .L373
	mov 3,d0
	mul d0,d2
	inc d2
	mov d2,(20,sp)
	mov 16288,d0
	clr d1
	mov d1,mdr
	divu d2,d0
	mov d0,(24,sp)
	mov 1,d0
	mov d0,(48,a3)
	mov d1,a2
	mov d1,(52,a3)
	mov d1,d2
.L359:
	mov (60,a3),d1
	cmp d2,d1
	bls .L381
	sub d2,d1
	mov (24,sp),d3
	cmp d3,d1
	bcs .L360
	mov d3,d1
.L360:
	mov d1,(12,sp)
	call _stop,[],0
	mov (12,sp),d1
	cmp 0,d0
	bne .L375
	mov (20,sp),d3
	mul d1,d3
	cmp d0,d2
	beq .L376
	mov 5,d0
	jmp .L361
.L376:
	mov 7,d0
.L361:
	add d2,d1
	mov d1,(16,sp)
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 1,d1
	mov (60,a0),a0
	mov (16,sp),a1
	cmp a1,a0
	beq .L362
	clr d1
.L362:
	asl2 d1
	add d3,d0
	add d1,d0
	mov 1229209940,d1
	call _chunk,[],0
	cmp 0,d2
	bne .L363
	mov 120,d0
	call _put,[],0
	mov 1,d0
	call _put,[],0
.L363:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 1,d0
	mov (60,a0),d1
	mov (16,sp),a0
	cmp a0,d1
	beq .L364
	clr d0
.L364:
	call _put,[],0
	mov d3,d0
	extbu d0
	call _put,[],0
	mov d3,d0
	lsr 8,d0
	call _put,[],0
	not d3
	mov d3,d0
	extbu d0
	call _put,[],0
	mov d3,d0
	lsr 8,d0
	extbu d0
	call _put,[],0
.L365:
	mov (16,sp),a1
	cmp d2,a1
	beq .L382
	clr d0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
.L368:
	mov (56,a0),d1
	mov 3,d3
	mul d3,d1
	cmp d0,d1
	bls .L383
	mov (68,a0),a1
	add d0,a1
	clr d1
	movbu d1,(a1)
	inc d0
	jmp .L368
.L383:
	clr d3
.L367:
	mov d2,d1
	mov d3,a0
	movbu (_order.3,a0),d0
	call _draw,[],0
	inc d3
	cmp 6,d3
	bne .L367
	clr d0
	call _put,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (52,a0),d0
	mov (48,a0),d1
	add d1,d0
	mov d0,(52,a0)
	call _put_row,[],0
	inc d2
	jmp .L365
.L382:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (60,a0),d0
	cmp d2,d0
	bne .L369
	mov (52,a0),d0
	asl 16,d0
	mov (48,a0),d1
	or d1,d0
	call _put32,[],0
.L369:
	call _chunk_end,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (60,a0),d0
	cmp d2,d0
	bne .L370
	mov 1229278788,d1
	clr d0
	call _chunk,[],0
	call _chunk_end,[],0
.L370:
	call _send,[],0
	cmp 0,d0
	beq .L378
	call _sign_show,[],0
	inc a2
	mov a2,d0
	btst 7,d0
	bne .L359
	mov 1,d0
	call _fw_sleep,[],0
	jmp .L359
.L381:
	clr d0
	jmp .L355
.L373:
	mov 1,d0
	jmp .L355
.L375:
	mov 2,d0
	jmp .L355
.L378:
	mov 3,d0
.L355:
	ret [d2,d3,a2,a3],44
	.size	_make_file, .-_make_file
	.section	.text.shoot,"ax",@progbits
	.type	_shoot, @function
_shoot:
	movm [d2,d3,a3],(sp)
	add -32,sp
	clr d0
	movhu d0,(14,sp)
#APP
# 135 "shot.c" 1
	mov _ST,a3
# 0 "" 2
#NO_APP
	clr d2
	mov d2,(112,a3)
	mov d2,(140,a3)
	mov d2,(116,a3)
	mov (132,a3),d0
	mov d0,(136,a3)
	call _fw_flush,[],0
	call _fw_mounted,[],0
	cmp d2,d0
	beq .L402
	call _layers,[],0
	cmp d2,d0
	beq .L403
	mov d2,(32,a3)
	mov d2,(88,a3)
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L386
.L389:
	call _sign_show,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (32,a0),a3
	cmp 0,a3
	beq .L388
	mov (88,a0),d0
	call _copy_all,[],0
	mov d0,a3
	jmp .L388
.L386:
	movbu (1643847153),d0
	cmp 6,d0
	beq .L389
	mov sp,a0
	add 14,a0
	mov a0,d0
	call _fw_block_get,[],0
	cmp 0,d0
	bne .L390
	movhu (14,sp),d0
	call _fw_block_at,[],0
	mov d0,(88,a3)
	mov (1616083864),a0
	cmp 0,a0
	beq .L391
	mov (12,a0),d1
	cmp 32481279,d1
	bls .L391
	mov (8,a0),d1
	cmp d0,d1
	bhi .L391
	mov (12,a0),a1
	add 32481280,d0
	movhu (24,a0),d2
	mov a1,d3
	mul d3,d2
	add d2,d1
	cmp d1,d0
	bhi .L391
	call _block_ok,[],0
	cmp 0,d0
	beq .L391
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 1,d0
	mov d0,(32,a0)
	jmp .L390
.L391:
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L390:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (32,a0),d0
	cmp 0,d0
	bne .L389
	mov 15,a3
	jmp .L384
.L388:
	call _number,[],0
	mov d0,d2
	cmp 9999,d0
	bls .L392
	mov 11,a3
.L392:
	mov d2,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _path_of,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (32,a0),d0
	cmp 0,d0
	beq .L393
	cmp 0,a3
	bne .L394
	call _make_file,[],0
	mov d0,a3
.L393:
	cmp 0,a3
	bne .L394
	mov _wr,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_open,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a1
# 0 "" 2
#NO_APP
	mov a0,(36,a1)
	cmp a3,a0
	beq .L406
	mov (32,a1),d0
	cmp a3,d0
	beq .L395
	call _save,[],0
	jmp .L429
.L395:
	call _make_file,[],0
.L429:
	mov d0,a3
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (36,a0),d0
	call _fw_close,[],0
	cmp 0,d0
	beq .L397
	cmp 0,a3
	bne .L398
	mov 14,a3
	jmp .L398
.L397:
	cmp d0,a3
	beq .L394
.L398:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (8,a0),d0
	cmp 0,d0
	bne .L394
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L394
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_remove,[],0
	jmp .L394
.L406:
	mov 13,a3
.L394:
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (32,a0),d0
	cmp 0,d0
	beq .L400
	call _fw_flush,[],0
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L400:
	call _sign_hide,[],0
	cmp 0,a3
	bne .L384
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	inc d2
	mov d2,(16,a0)
	mov (24,a0),d0
	inc d0
	mov d0,(24,a0)
	jmp .L384
.L402:
	mov 10,a3
	jmp .L384
.L403:
	mov 12,a3
.L384:
	mov a3,d0
	ret [d2,d3,a3],44
	.size	_shoot, .-_shoot
	.section	.text.shot_key,"ax",@progbits
	.global _shot_key
	.type	_shot_key, @function
_shot_key:
	movm [d2,d3,a2,a3],(sp)
	add -12,sp
	mov d0,d2
	movbu (1643847153),d3
	lsr 24,d0
	cmp 2,d0
	bne .L432
	mov 1024,d0
	call _fw_key,[],0
	mov d0,a3
	cmp 1,d0
	beq .L433
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (4,a0),d0
	cmp 0,d0
	beq .L433
	mov 1,d0
	mov d0,(8,a0)
.L433:
	mov d2,d0
	exthu d0
	mov d0,a1
	mov 6,d0
	mov _keys,a2
	jmp .L434
.L437:
	add -1,d0
	beq .L432
	add 8,a2
.L434:
	movhu (a2),d1
	cmp a1,d1
	bne .L437
	movhu (4,a2),d1
	movhu (2,a2),d0
	call _fw_prop,[],0
	exthu d0
	cmp 3265,d0
	beq .L469
.L432:
	clr d0
	jmp .L431
.L469:
	movhu (6,a2),d0
	cmp 0,d0
	beq .L438
	mov d3,d1
	extbu d1
	cmp 17,d1
	bhi .L432
	mov 131094,d0
	lsr d1,d0
	btst 1,d0
	beq .L432
.L438:
	lsr 16,d2
	cmp 512,d2
	bne .L439
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (80,a0),d0
	inc d0
	mov d0,(80,a0)
.L439:
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L440
	extbu d3
	cmp 6,d3
	beq .L440
	cmp 17,d3
	beq .L440
	cmp 512,d2
	bne .L432
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov 1,d0
	mov d0,(84,a0)
	jmp .L432
.L440:
	cmp 512,d2
	bne .L441
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (4,a2),d0
	cmp 0,d0
	beq .L442
	mov 2,d0
	mov d0,(84,a2)
	mov (132,a2),d0
	inc d0
	mov d0,(132,a2)
	jmp .L441
.L442:
	cmp 1,a3
	beq .L443
	mov 3,d0
	jmp .L467
.L443:
	mov d0,(8,a2)
	mov (12,a2),d0
	cmp 0,d0
	bne .L444
	mov 16384,d0
	call _fw_malloc,[],0
	mov a0,(12,a2)
.L444:
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (12,a2),d0
	cmp 0,d0
	bne .L445
	mov 4,d0
.L467:
	mov d0,(84,a2)
.L441:
	mov 1,d0
	jmp .L431
.L445:
	clr d0
	mov d0,(84,a2)
	mov (a2),d0
	cmp 0,d0
	ble .L446
	mov 1,d0
	mov d0,(4,a2)
	mov (a2),d0
	call _fw_wake,[],0
	jmp .L441
.L446:
	mov (68,a2),d0
	cmp 0,d0
	bne .L447
	mov 16384,d0
	call _fw_malloc,[],0
	cmp 0,a0
	bne .L448
	mov 5,d0
	jmp .L467
.L448:
	mov a0,(16,a2)
	mov 6207,d0
	add a0,d0
	and -64,d0
	mov -1073741824,d1
	add d0,d1
	mov d1,(64,a2)
	mov -1073737728,a0
	add d0,a0
	mov a0,(68,a2)
	mov 3072,d0
	add a0,d0
	mov d0,(72,a2)
	add 4608,a0
	mov a0,(76,a2)
.L447:
#APP
# 135 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov 1,d0
	mov d0,(4,a2)
	mov 6144,d1
	mov (16,a2),d0
	call _fw_task,[],0
	mov d0,(a2)
	cmp 0,d0
	bgt .L441
	clr d0
	mov d0,(4,a2)
	mov 6,d0
	jmp .L467
.L431:
	ret [d2,d3,a2,a3],28
	.size	_shot_key, .-_shot_key
	.section	.text.shot_task,"ax",@progbits
	.global _shot_task
	.type	_shot_task, @function
_shot_task:
	movm [d2,d3,a2],(sp)
	add -12,sp
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (76,a0),a1
	mov 312,d2
	add a1,d2
	clr d0
.L471:
	mov d0,d1
	and 15,d1
	asl2 d1
	mov d1,a0
	mov d0,d1
	lsr 4,d1
	mov (_crc4,a0),a0
	mov a0,d3
	xor d3,d1
	mov d0,d3
	asl2 d3
	mov a1,a2
	add d3,a2
	mov d1,d3
	and 15,d3
	asl2 d3
	mov d3,a0
	lsr 4,d1
	mov (_crc4,a0),a0
	mov a0,d3
	xor d3,d1
	mov d1,(312,a2)
	inc d0
	cmp 256,d0
	bne .L471
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov d2,(144,a0)
	clr d2
.L472:
	call _shoot,[],0
#APP
# 135 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov d0,(28,a0)
	mov d2,(4,a0)
	mov -1,d0
	call _fw_wait,[],0
	jmp .L472
	.size	_shot_task, .-_shot_task
	.section	.rodata
	.align 1
	.type	_regs.0, @object
	.size	_regs.0, 44
_regs.0:
	.hword	1072
	.hword	1
	.hword	1080
	.hword	12
	.hword	164
	.hword	18
	.hword	248
	.hword	3
	.hword	404
	.hword	3
	.hword	736
	.hword	3
	.hword	260
	.hword	1
	.hword	280
	.hword	1
	.hword	304
	.hword	1
	.hword	28
	.hword	2
	.hword	88
	.hword	1
	.type	_key.1, @object
	.size	_key.1, 8
_key.1:
	.string	"Comment"
	.type	_sig.2, @object
	.size	_sig.2, 8
_sig.2:
	.base64	"iVBORw0KGgo="
	.type	_order.3, @object
	.size	_order.3, 6
_order.3:
	.base64	"AAECBAUD"
	.type	_form.4, @object
	.size	_form.4, 16
_form.4:
	.string	"C:\\SHOT0000.PNG"
	.type	_font.5, @object
	.size	_font.5, 42
_font.5:
	.base64	"Dg4RDhEO"
	.base64	"ERERBBkR"
	.base64	"EBERBBkQ"
	.base64	"Dh8RBBUX"
	.base64	"ARERBBMR"
	.base64	"EREKBBMR"
	.base64	"DhEEDhEP"
	.align 1
	.type	_scale.6, @object
	.size	_scale.6, 12
_scale.6:
	.hword	260
	.hword	280
	.hword	304
	.hword	328
	.hword	352
	.hword	376
	.type	_wr, @object
	.size	_wr, 2
_wr:
	.string	"w"
	.type	_rd, @object
	.size	_rd, 2
_rd:
	.string	"r"
	.align 2
	.type	_crc4, @object
	.size	_crc4, 64
_crc4:
	.long	0
	.long	498536548
	.long	997073096
	.long	651767980
	.long	1994146192
	.long	1802195444
	.long	1303535960
	.long	1342533948
	.long	-306674912
	.long	-267414716
	.long	-690576408
	.long	-882789492
	.long	-1687895376
	.long	-2032938284
	.long	-1609899400
	.long	-1111625188
	.align 1
	.type	_keys, @object
	.size	_keys, 48
_keys:
	.hword	4616
	.hword	-4926
	.hword	0
	.hword	0
	.hword	4618
	.hword	-4926
	.hword	1
	.hword	0
	.hword	4617
	.hword	-4926
	.hword	2
	.hword	0
	.hword	132
	.hword	-4926
	.hword	5
	.hword	1
	.hword	4644
	.hword	-4926
	.hword	3
	.hword	1
	.hword	8706
	.hword	-4894
	.hword	0
	.hword	0
	.ident	"GCC: (GNU) 16.2.0"
