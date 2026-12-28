	.file	"shot.c"
	.section .text
	.section	.text.put,"ax",@progbits
	.type	_put, @function
_put:
	mov (_ST+44),d1
	xor d0,d1
	mov (_ST+40),a0
	mov 1,a1
	add a0,a1
	mov a1,(_ST+40)
	movbu d0,(a0)
	mov d1,d0
	lsr 4,d0
	and 15,d1
	asl2 d1
	mov d1,a0
	mov (_crc4,a0),d1
	xor d1,d0
	mov d0,d1
	and 15,d1
	asl2 d1
	lsr 4,d0
	mov d1,a0
	mov (_crc4,a0),d1
	xor d1,d0
	mov d0,(_ST+44)
	rets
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
	.section	.text.chunk_end,"ax",@progbits
	.type	_chunk_end, @function
_chunk_end:
	add -12,sp
	mov (_ST+44),d0
	not d0
	call _put32,[],0
	ret [],12
	.size	_chunk_end, .-_chunk_end
	.section	.text.path_of,"ax",@progbits
	.type	_path_of, @function
_path_of:
	movm [d2,d3,a2],(sp)
	mov d0,a1
	clr d0
.L8:
	mov a1,a0
	add d0,a0
	mov d0,a2
	movbu (_form.5,a2),d2
	movbu d2,(a0)
	inc d0
	cmp 16,d0
	bne .L8
	mov 10,a0
	mov a0,d2
.L9:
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
	bne .L9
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
	bhi .L15
	btst 3,d1
	beq .L13
.L15:
	clr d0
.L13:
	rets
	.size	_shown, .-_shown
	.section	.text.layers,"ax",@progbits
	.type	_layers, @function
_layers:
	movm [d2,d3,a2,a3],(sp)
	add -32,sp
	mov (-1677721352),d3
	mov (-1677721348),d2
	clr d0
	mov d0,(_ST+92)
	mov (-1677721352),d1
	exthu d1
	mov d1,(_ST+56)
	mov (-1677721344),d0
	exthu d0
	mov d0,(_ST+60)
	cmp 720,d1
	bne .L21
	cmp 480,d0
	jmp .L61
.L21:
	cmp 1024,d1
	bne .L22
	cmp 768,d0
.L61:
	bne .L22
	lsr 16,d3
	mov d3,(24,sp)
	lsr 16,d2
	mov d2,(28,sp)
	clr d2
.L42:
	mov 48,d0
	mul d2,d0
	mov (_ST+76),a2
	add d0,a2
	mov 12,d0
	mul d2,d0
	mov d0,a1
	mov (-1677721436,a1),d0
	lsr 16,d0
	mov (24,sp),d1
	sub d1,d0
	mov d0,(8,a2)
	mov (-1677721432,a1),d0
	lsr 16,d0
	mov (28,sp),d3
	sub d3,d0
	mov d0,(12,a2)
	mov (-1677721436,a1),d0
	exthu d0
	mov d0,(16,sp)
	mov d0,(16,a2)
	mov (-1677721428,a1),d0
	exthu d0
	mov d0,(20,sp)
	mov d0,(20,a2)
	mov d2,d0
	asl2 d0
	mov d0,a3
	mov (-1677720496,a3),d0
	asl 6,d0
	mov d0,(4,a2)
	mov d2,d0
	add d0,d0
	mov d0,a0
	movhu (_scale.6,a0),d0
	mov d0,a1
	mov (-1677721600,a1),d1
	btst 1,d1
	beq .L43
	mov (-1677721596,a1),d0
	mov d0,(12,sp)
	jmp .L24
.L43:
	mov 4096,d3
	mov d3,(12,sp)
.L24:
	mov (12,sp),d0
	mov d0,(24,a2)
	btst 16,d1
	beq .L44
	mov (-1677721588,a1),d1
	jmp .L25
.L44:
	mov 4096,d1
.L25:
	mov d1,(28,a2)
	clr d3
	mov d3,(a2)
	mov (-1677720528),a0
	mov 32,d0
	asr d2,d0
	mov a0,d3
	and d0,d3
	beq .L26
	mov (16,sp),d3
	add -1,d3
	cmp 2047,d3
	bhi .L26
	mov (20,sp),a0
	add -1,a0
	cmp 2047,a0
	bhi .L26
	mov (12,sp),d0
	mul d3,d0
	add 2048,d0
	lsr 12,d0
	mov d0,(16,sp)
	mov a0,d0
	mul d0,d1
	lsr 12,d1
	inc d1
	mov d1,(44,a2)
	cmp 2,d2
	bhi .L27
	mov (-1677721196,a3),d1
	mov d1,d3
	lsr 20,d3
	and 15,d3
	mov 9,d0
	lsr d3,d0
	btst 1,d0
	beq .L62
	btst 511,d1
	beq .L62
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
	beq .L31
	inc d0
	asl2 d0
	jmp .L32
.L31:
	add 2,d0
	lsr 1,d0
	add d0,d0
	add d0,d0
.L32:
	mov d0,(40,a2)
	jmp .L33
.L27:
	mov (1626156764,a3),a0
	mov (-1677720876,a3),d1
	btst 511,d1
	beq .L26
	mov (_ST+72),a1
	mov 2,d1
	mov d1,(32,a2)
	mov (16,sp),d0
	add 4,d0
	lsr 2,d0
	asl2 d0
	mov d0,(40,a2)
	mov d2,d0
	asl 9,d0
	add d0,a1
	clr d0
	mov d0,mdr
.L38:
	cmp 5,d2
	beq .L34
	cmp 127,d0
	bhi .L45
.L34:
	mov a0,a3
	add d0,a3
	mov d0,d1
	and 3,d1
	cmp 3,d1
	movbu (a3),d1
	bne .L35
	movbu d1,(20,sp)
	mov 1,d1
	movbu (a3),d3
	cmp 15,d3
	bhi .L37
	mov mdr,d1
.L37:
	movbu (20,sp),d3
	add d3,d1
	jmp .L35
.L45:
	mov mdr,d1
.L35:
	mov a1,a3
	add d0,a3
	movbu d1,(-1536,a3)
	inc d0
	cmp 512,d0
	bne .L38
.L33:
	mov (40,a2),d3
	cmp 4096,d3
	bhi .L39
	mov (4,a2),d0
	cmp d0,d3
	bhi .L39
	mov d2,d0
	call _shown,[],0
	mov d0,(a2)
.L39:
	cmp 2,d2
	bhi .L40
.L62:
	inc d2
	jmp .L42
.L40:
	mov (a2),d0
	add -1,d0
	cmp -1073741826,d0
	bhi .L26
	mov (4,a2),d0
	btst 3,d0
	bne .L26
	cmp 127,d3
	bls .L26
	mov (_ST+92),d1
	cmp 3,d1
	beq .L26
	mov d2,(_ST+92)
	mov d0,(_ST+96)
.L26:
	inc d2
	cmp 6,d2
	bne .L42
	mov 1,d0
	jmp .L20
.L22:
	clr d0
.L20:
	ret [d2,d3,a2,a3],48
	.size	_layers, .-_layers
	.section	.text.sign_word,"ax",@progbits
	.type	_sign_word, @function
_sign_word:
	movm [d2,d3,a2,a3],(sp)
	add -8,sp
#APP
# 461 "shot.c" 1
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
	bne .L65
	mov d2,(sp)
	mov d1,a2
.L65:
	mov -6,a3
	add d0,a3
	clr d0
	mov d0,d2
.L69:
	cmp 6,a0
	bhi .L75
	mov d2,d1
	add a3,d1
	mov d1,d3
	lsr 1,d3
	cmp 71,d1
	bhi .L75
	mov d3,d1
	clr d3
	mov d3,mdr
	mov 6,d3
	divu d3,d1
	mov mdr,d3
	mov d3,(4,sp)
	mov d1,a1
	cmp 5,d3
	beq .L75
	mov 6,d3
	mov a0,d1
	mul d1,d3
	add d3,a1
	movbu (_font.4,a1),d3
	mov d3,mdr
	mov 4,d3
	mov (4,sp),d1
	sub d1,d3
	mov mdr,d1
	asr d3,d1
	btst 1,d1
	bne .L70
.L75:
	mov a2,d3
	jmp .L68
.L70:
	mov (sp),d3
.L68:
	mov d2,d1
	asl2 d1
	add d1,d1
	asl d1,d3
	or d3,d0
	inc d2
	cmp 4,d2
	bne .L69
	ret [d2,d3,a2,a3],24
	.size	_sign_word, .-_sign_word
	.section	.text.sign_do,"ax",@progbits
	.type	_sign_do, @function
_sign_do:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov d1,a3
#APP
# 461 "shot.c" 1
	mov _ST,a0
# 0 "" 2
#NO_APP
	mov (100,a0),d2
	add d0,d2
	mov (104,a0),d0
	mul d1,d0
	add d0,d2
	mov 0,a2
.L78:
	clr d3
.L83:
	mov d3,a1
	add d2,a1
	mov (48,sp),d0
	cmp 0,d0
	bne .L79
	mov (a1),d1
	mov (108,a0),d0
	cmp d0,d1
	beq .L81
	jmp .L89
.L79:
	mov a2,d1
	mov d3,d0
	mov a0,(12,sp)
	mov a1,(16,sp)
	call _sign_word,[],0
	mov (12,sp),a0
	mov (16,sp),a1
	mov (48,sp),d1
	cmp 1,d1
	beq .L87
	mov (a1),d1
	cmp d0,d1
	bne .L81
	mov (108,a0),d0
.L87:
	mov d0,(a1)
.L81:
	add 4,d3
	cmp 84,d3
	bne .L83
	inc a2
	add a3,d2
	cmp 22,a2
	bne .L78
	mov 1,d0
	jmp .L77
.L89:
	mov (48,sp),d0
.L77:
	ret [d2,d3,a2,a3],36
	.size	_sign_do, .-_sign_do
	.section	.text.sign_strip,"ax",@progbits
	.type	_sign_strip, @function
_sign_strip:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
#APP
# 461 "shot.c" 1
	mov _ST,a3
# 0 "" 2
#NO_APP
	mov (104,a3),d1
	mov d0,d2
	sub d1,d2
	cmp 21,d2
	bhi .L90
	mov (100,a3),d0
	lsr 2,d0
	asl2 d0
	mov (_ST+64),a1
	mov d0,d3
	add a1,d3
	mov 84,d0
	add d3,d0
	mov d0,(16,sp)
	mov d3,a2
.L92:
	mov a2,d0
	sub d3,d0
	mov d0,(12,sp)
	mov d2,d1
	call _sign_word,[],0
	mov (140,a3),d1
	xor 1,d1
	mov d1,(140,a3)
	mov (a2),d1
	cmp d1,d0
	beq .L96
.L94:
	mov d2,d1
	mov (12,sp),d0
	call _sign_word,[],0
	mov (140,a3),d1
	xor 1,d1
	mov d1,(140,a3)
	mov (a2),d1
	cmp d0,d1
	bne .L93
	mov (108,a3),d0
	mov d0,(a2)
.L93:
	inc4 a2
	mov (16,sp),d0
	cmp a2,d0
	bne .L92
	jmp .L90
.L96:
	mov (108,a3),d0
	mov d0,(a2)
	jmp .L94
.L90:
	ret [d2,d3,a2,a3],36
	.size	_sign_strip, .-_sign_strip
	.section	.text.put_row,"ax",@progbits
	.type	_put_row, @function
_put_row:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov (_ST+68),d2
	mov (_ST+56),d1
	mov 3,d0
	mul d0,d1
	mov d1,(4,sp)
	mov d2,d0
	add d1,d0
	mov d0,(sp)
	mov (_ST+40),d3
	mov d3,(8,sp)
	mov (_ST+44),a1
	mov (_ST+48),d1
	mov (_ST+52),a0
	mov (_ST+144),d0
	mov d0,(12,sp)
	mov d2,a2
	sub d2,d3
	mov d3,(16,sp)
.L98:
	mov (sp),d0
	cmp a2,d0
	bls .L106
	mov (16,sp),a3
	add a2,a3
	movbu (a2),d0
	movbu d0,(a3)
	add d0,d1
	add d1,a0
	mov a1,d3
	xor d3,d0
	mov d0,d3
	lsr 8,d3
	extbu d0
	asl2 d0
	mov (12,sp),a3
	add d0,a3
	mov (a3),d0
	xor d0,d3
	mov d3,a1
	inc a2
	jmp .L98
.L106:
	cmp d0,d2
	bls .L103
	clr d0
	jmp .L101
.L103:
	mov (4,sp),d0
.L101:
	mov (8,sp),d2
	add d2,d0
	mov d0,(_ST+40)
	mov a1,(_ST+44)
	mov 65521,d0
	clr d3
	mov d3,mdr
	divu d0,d1
	mov mdr,d2
	mov d2,(_ST+48)
	mov a0,d1
	mov d3,mdr
	divu d0,d1
	mov mdr,d0
	mov d0,(_ST+52)
	ret [d2,d3,a2,a3],36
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
	beq .L108
	mov a0,d0
	mov a0,(12,sp)
	call _fw_close,[],0
	mov (12,sp),a0
.L108:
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
	mov (_ST+20),d0
	cmp 0,d0
	bne .L117
	mov d0,(_ST+16)
	mov 14,d3
	mov 8192,d2
.L116:
	mov (_ST+16),d0
	add d2,d0
	cmp 10000,d0
	bhi .L115
	add -1,d0
	call _exists,[],0
	cmp 0,d0
	beq .L115
	mov (_ST+16),d0
	add d2,d0
	mov d0,(_ST+16)
.L115:
	lsr 1,d2
	add -1,d3
	bne .L116
	mov 1,d0
	mov d0,(_ST+20)
	jmp .L117
.L125:
	call _exists,[],0
	cmp 0,d0
	beq .L118
	mov (_ST+16),d0
	inc d0
	mov d0,(_ST+16)
.L117:
	mov (_ST+16),d0
	cmp 9999,d0
	bls .L125
.L118:
	mov (_ST+16),d0
	ret [d2,d3,a2],24
	.size	_number, .-_number
	.section	.text.sign_hide,"ax",@progbits
	.type	_sign_hide, @function
_sign_hide:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
#APP
# 461 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (116,a2),d0
	cmp 0,d0
	beq .L126
	mov (140,a2),d0
	cmp 0,d0
	beq .L128
	mov 400,d0
	call _fw_sleep,[],0
.L128:
	clr d3
	mov 2,a3
.L129:
	clr d2
.L133:
	mov (116,a2),d0
	cmp d2,d0
	bls .L141
	mov d2,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov a3,(12,sp)
	mov (96,a2),d1
	mov (120,a0),d0
	call _sign_do,[],0
	inc d2
	jmp .L133
.L141:
	mov (92,a2),d0
	call _shown,[],0
	mov -1,d1
	add d0,d1
	cmp -1073741826,d1
	bhi .L131
	mov 2,d1
	mov d1,(12,sp)
	mov (96,a2),d1
	call _sign_do,[],0
.L131:
	cmp 0,d3
	beq .L132
	clr d0
	mov d0,(116,a2)
	jmp .L126
.L132:
	mov 60,d0
	call _fw_sleep,[],0
	mov 1,d3
	jmp .L129
.L126:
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
	bls .L153
	call _fw_lock,[],0
	mov d0,(20,sp)
	call _fw_mode,[],0
	mov d0,a3
	jmp .L143
.L153:
	mov 0,a3
	mov a3,(20,sp)
.L143:
	call _fw_flush,[],0
	clr d1
	mov d1,d0
.L144:
	mov (64,sp),d3
	cmp 0,d3
	beq .L157
	mov d2,d3
	lsr 27,d3
	mov d3,(16,sp)
	cmp d1,d3
	beq .L145
	mov d2,d0
	cmp -1006632961,d2
	bls .L155
	call _fw_map,[],0
.L155:
	and -134217728,d0
	cmp -1073741825,d0
	bhi .L145
	add -1073741824,d0
.L145:
	mov d2,d1
	and 134217727,d1
	mov 134217728,a1
	sub d1,a1
	mov (40,a2),a0
	cmp a1,a0
	bls .L148
	mov a1,a0
.L148:
	or d0,d1
	mov d1,(24,sp)
	mov a0,d1
	lsr 2,d1
	asl2 d1
	mov d1,(28,sp)
	clr d1
.L149:
	mov (28,sp),d3
	cmp d1,d3
	beq .L158
	mov (52,sp),a1
	add d1,a1
	mov (24,sp),a0
	add d1,a0
	mov (a0),a0
	mov a0,(a1)
	add 4,d1
	jmp .L149
.L158:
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
	jmp .L144
.L157:
	mov (12,sp),a0
	cmp -1006632960,a0
	bls .L142
	mov a3,d0
	call _fw_mode_set,[],0
	mov (20,sp),d0
	call _fw_unlock,[],0
.L142:
	ret [d2,d3,a2,a3],48
	.size	_lines_in, .-_lines_in
	.section	.text.copy_all,"ax",@progbits
	.type	_copy_all, @function
_copy_all:
	movm [d2,d3,a2,a3],(sp)
	add -52,sp
	mov d0,(72,sp)
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
	mov d0,(40,sp)
	clr d2
.L178:
	mov 48,d0
	mul d2,d0
	mov (_ST+76),a2
	add d0,a2
	mov (a2),d0
	cmp 0,d0
	beq .L161
	mov (40,a2),d0
	mov 8192,d3
	clr d1
	mov d1,mdr
	divu d0,d3
	mov d3,(44,sp)
	cmp 2,d2
	bls .L184
	mov 1,d3
	mov d3,(48,sp)
	jmp .L163
.L184:
	mov 2,a1
	mov a1,(48,sp)
.L163:
	mov 4,d3
	mov d3,(36,sp)
.L176:
	mov d2,d0
	call _shown,[],0
	mov d0,d3
	cmp 2,d2
	bls .L179
.L168:
	mov d2,d0
	call _shown,[],0
	mov d0,a0
	mov d0,(a2)
	cmp 0,d0
	beq .L161
	mov 0,a1
	mov a1,(32,sp)
	mov a1,a3
	jmp .L167
.L179:
	mov 60,a3
.L165:
	mov d2,d0
	call _shown,[],0
	cmp d3,d0
	bne .L168
	mov 1,d0
	call _fw_sleep,[],0
	add -1,a3
	bne .L165
	jmp .L168
.L198:
	mov d2,d0
	mov a0,(28,sp)
	call _shown,[],0
	mov (28,sp),a0
	cmp a0,d0
	beq .L173
	mov d2,d0
	call _shown,[],0
	mov d0,a0
	mov (32,sp),a1
	inc a1
	mov a1,(32,sp)
.L173:
	mov (20,sp),d3
	add d3,a3
.L167:
	mov (44,a2),d3
	cmp a3,d3
	bls .L197
	sub a3,d3
	mov d3,(20,sp)
	mov (44,sp),d0
	cmp d0,d3
	bls .L170
	mov d0,(20,sp)
.L170:
	mov (20,sp),d3
	mov d3,(16,sp)
	mov a3,(12,sp)
	mov a2,d1
	mov (40,sp),d0
	mov a0,(28,sp)
	call _lines_in,[],0
	clr d1
	mov (28,sp),a0
.L171:
	mov (40,a2),d0
	mov d0,(24,sp)
	mov (20,sp),d3
	mul d3,d0
	cmp d1,d0
	bls .L198
	mov (40,sp),a1
	add d1,a1
	mov (24,sp),d0
	mov a3,d3
	mul d3,d0
	mov (72,sp),d3
	add d3,d0
	mov d0,(24,sp)
	mov (a1),a1
	mov a1,d3
	mov d1,a1
	add d0,a1
	mov d3,(a1)
	add 4,d1
	jmp .L171
.L197:
	mov (32,sp),a1
	mov (48,sp),d3
	cmp d3,a1
	bcs .L175
	mov (36,sp),a1
	add -1,a1
	mov a1,(36,sp)
	bne .L176
.L175:
	mov (a2),d0
	cmp 0,d0
	beq .L161
	mov (72,sp),d3
	mov d3,(a2)
	mov (40,a2),d1
	mov d1,(4,a2)
	mov (_ST+116),d0
	cmp 0,d0
	beq .L177
	mov (_ST+92),d0
	cmp d2,d0
	bne .L177
	mov 2,d0
	mov d0,(12,sp)
	mov d3,d0
	call _sign_do,[],0
.L177:
	mov (44,a2),d0
	mov (40,a2),d1
	mul d1,d0
	mov (72,sp),d3
	add d0,d3
	mov d3,(72,sp)
.L161:
	inc d2
	cmp 6,d2
	bne .L178
	ret [d2,d3,a2,a3],68
	.size	_copy_all, .-_copy_all
	.section	.text.draw,"ax",@progbits
	.type	_draw, @function
_draw:
	movm [d2,d3,a2,a3],(sp)
	add -68,sp
	mov d0,d3
	mov 48,d0
	mul d3,d0
	mov (_ST+76),a3
	add d0,a3
	mov (a3),d0
	cmp 0,d0
	beq .L199
	mov (12,a3),a0
	mov d1,d2
	sub a0,d2
	bns .L199
	mov (20,a3),d0
	cmp d2,d0
	ble .L199
	mov (_ST+64),d0
	mov d0,(40,sp)
	mov (_ST+72),d1
	mov d1,(48,sp)
	mov 8388605,d0
	add d3,d0
	asl 9,d0
	mov d0,(52,sp)
	mov (24,a3),d0
	mov d0,(60,sp)
	mov (32,a3),d1
	mov d1,(44,sp)
	mov (8,a3),d0
	mov d0,(32,sp)
	mov (16,a3),d0
	mov (32,sp),d1
	add d0,d1
	mov d1,(64,sp)
	mov (_ST+56),d0
	mov d0,(56,sp)
	mov 3,d0
	mov (32,sp),d1
	mul d1,d0
	mov (_ST+68),a2
	add d0,a2
	mov 1,d0
	mov d0,(16,sp)
	mov (28,a3),d0
	mul d2,d0
	lsr 12,d0
	mov d0,(12,sp)
	mov a3,d1
	mov (40,sp),d0
	call _lines_in,[],0
	mov (_ST+92),d0
	cmp d3,d0
	bne .L202
	mov (_ST+112),d0
	cmp 0,d0
	beq .L202
	mov (_ST+32),d0
	cmp 0,d0
	bne .L202
	mov (28,a3),d0
	mul d2,d0
	lsr 12,d0
	call _sign_strip,[],0
.L202:
	mov 256,d3
	mov 2048,d0
.L231:
	mov d0,(36,sp)
	mov (32,sp),d2
	mov (64,sp),d0
	cmp d0,d2
	bge .L199
	mov (56,sp),d0
	mov (32,sp),d2
	cmp d2,d0
	bls .L203
	mov (36,sp),d1
	lsr 12,d1
	mov (44,sp),d2
	cmp 2,d2
	bne .L204
	mov (40,sp),a0
	add d1,a0
	movbu (a0),d0
	and 127,d0
	asl2 d0
	mov (52,sp),a0
	add d0,a0
	mov (48,sp),d2
	add d2,a0
	movbu (3,a0),d3
	cmp 0,d3
	beq .L203
	asl2 d3
	add d3,d3
	movbu (a0),d0
	mov d0,(28,sp)
	movbu (1,a0),d1
	mov d1,(24,sp)
	movbu (2,a0),d0
	jmp .L205
.L204:
	mov (44,sp),d2
	cmp 1,d2
	bne .L206
	asl2 d1
	mov (40,sp),a0
	add d1,a0
	mov (36,a3),d0
	cmp 0,d0
	bne .L217
	movbu (a0),d0
	jmp .L207
.L217:
	mov 255,d0
.L207:
	mov d0,d3
	lsr 7,d3
	add d0,d3
	movbu (1,a0),d0
	movbu (2,a0),d1
	mov d1,(24,sp)
	movbu (3,a0),d2
	mov d2,(28,sp)
	jmp .L205
.L206:
	mov (36,sp),d0
	lsr 13,d0
	asl2 d0
	mov (40,sp),a0
	add d0,a0
	mov (a0),d2
	movbu (1,a0),d0
	add -128,d0
	mov d0,(20,sp)
	mov d2,d0
	lsr 24,d0
	mov d0,a1
	add -128,a1
	btst 1,d1
	bne .L230
	asl 16,d2
.L230:
	and 16711680,d2
	mov d2,a0
	mov a1,d2
	mov 91881,d0
	mul d0,d2
	add a0,d2
	add 32768,d2
	bns .L218
	cmp 16777215,d2
	bgt .L219
	lsr 16,d2
	jmp .L210
.L218:
	clr d2
	jmp .L210
.L219:
	mov 255,d2
.L210:
	mov d2,(28,sp)
	mov -22554,d1
	mov (20,sp),d0
	mul d0,d1
	mov d1,d2
	add a0,d2
	mov a1,d0
	mov -46802,d1
	mul d1,d0
	mov d2,d1
	add d0,d1
	add 32768,d1
	bns .L220
	cmp 16777215,d1
	bgt .L221
	lsr 16,d1
	jmp .L211
.L220:
	clr d1
	jmp .L211
.L221:
	mov 255,d1
.L211:
	mov d1,(24,sp)
	mov (20,sp),d1
	mov 116130,d0
	mul d0,d1
	mov d1,d0
	add a0,d0
	add 32768,d0
	bns .L222
	cmp 16777215,d0
	bgt .L223
	lsr 16,d0
	jmp .L205
.L222:
	clr d0
	jmp .L205
.L223:
	mov 255,d0
.L205:
	cmp 256,d3
	bne .L213
	mov (28,sp),d1
	movbu d1,(a2)
	mov (24,sp),d2
	movbu d2,(1,a2)
	movbu d0,(2,a2)
	jmp .L203
.L213:
	mov 256,a1
	sub d3,a1
	movbu (a2),d1
	mov a1,d2
	mul d2,d1
	mov (28,sp),d2
	mul d3,d2
	add d1,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(a2)
	movbu (1,a2),d2
	mov a1,d1
	mul d1,d2
	mov (24,sp),d1
	mul d3,d1
	add d1,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(1,a2)
	movbu (2,a2),d1
	mov a1,d2
	mul d2,d1
	mul d3,d0
	add d0,d1
	add 128,d1
	lsr 8,d1
	movbu d1,(2,a2)
.L203:
	mov (32,sp),d2
	inc d2
	mov d2,(32,sp)
	add 3,a2
	mov (36,sp),d0
	mov (60,sp),d2
	add d2,d0
	jmp .L231
.L199:
	ret [d2,d3,a2,a3],84
	.size	_draw, .-_draw
	.section	.text.send,"ax",@progbits
	.type	_send, @function
_send:
	movm [d2,d3],(sp)
	add -16,sp
	mov (_ST+32),d3
	cmp 0,d3
	bne .L236
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
	mov (_ST+40),d2
	sub d0,d2
	mov d0,(_ST+40)
	mov (_ST+36),d1
	mov d1,(12,sp)
	mov d2,d1
	call _fw_write,[],0
	mov 1,a0
	cmp d0,d2
	beq .L235
	mov d3,a0
.L235:
	mov a0,d0
	jmp .L233
.L236:
	mov 1,d0
.L233:
	ret [d2,d3],24
	.size	_send, .-_send
	.section	.text.head,"ax",@progbits
	.type	_head, @function
_head:
	movm [d2,d3,a2,a3],(sp)
	add -24,sp
	clr d2
.L239:
	mov d2,a0
	movbu (_sig.2,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L239
	mov 13,d0
	call _put32,[],0
	mov -1,d2
	mov d2,(_ST+44)
	mov 1229472850,d0
	call _put32,[],0
	mov (_ST+56),d0
	call _put32,[],0
	mov (_ST+60),d0
	call _put32,[],0
	mov 134348800,d0
	call _put32,[],0
	clr d0
	call _put,[],0
	call _chunk_end,[],0
	mov 422,d0
	call _put32,[],0
	mov d2,(_ST+44)
	mov 1950701684,d0
	call _put32,[],0
	clr d2
.L240:
	mov d2,a0
	movbu (_key.1,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L240
	mov _regs.0,a2
	mov 0,a3
.L241:
	cmp 8,a3
	bhi .L251
	mov -1677721600,a0
	jmp .L256
.L251:
	mov _ST,a0
.L256:
	mov a0,(20,sp)
	clr d3
.L249:
	movhu (2,a2),d0
	cmp d3,d0
	bls .L258
	movhu (a2),d0
	mov (20,sp),a0
	add d0,a0
	mov d3,d0
	asl2 d0
	add d0,a0
	mov (a0),a0
	mov d2,d1
.L243:
	mov a0,d0
	lsr 28,d0
	mov d0,a1
	cmp 9,d0
	bhi .L250
	mov 48,d0
	jmp .L242
.L250:
	mov 87,d0
.L242:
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
	bne .L243
	mov 32,d0
	call _put,[],0
	inc d3
	jmp .L249
.L258:
	inc a3
	inc4 a2
	cmp 11,a3
	bne .L241
	call _chunk_end,[],0
	ret [d2,d3,a2,a3],40
	.size	_head, .-_head
	.section	.text.block_ok,"ax",@progbits
	.type	_block_ok, @function
_block_ok:
	movm [d2,d3,a2],(sp)
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L260
.L262:
	clr d0
	jmp .L259
.L260:
	movbu (1643847153),d0
	cmp 6,d0
	beq .L262
	mov (_ST+88),d3
	mov 32481280,a2
	add d3,a2
	mov 1616083872,a1
.L264:
	mov (a1),a0
	cmp 0,a0
	beq .L263
	mov (8,a0),d1
	movhu (24,a0),d0
	cmp a2,d1
	bcc .L263
	mov (12,a0),d2
	exthu d0
	mul d0,d2
	add d2,d1
	cmp d1,d3
	bcc .L263
	movhu (20,a0),d1
	cmp d1,d0
	bne .L262
.L263:
	add 8,a1
	cmp 1616084584,a1
	bne .L264
	mov 1,d0
.L259:
	ret [d2,d3,a2],12
	.size	_block_ok, .-_block_ok
	.section	.text.stop,"ax",@progbits
	.type	_stop, @function
_stop:
	add -12,sp
	mov (_ST+8),d0
	cmp 0,d0
	beq .L274
.L276:
	mov 2,d0
	jmp .L273
.L274:
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L276
	mov (_ST+32),d0
	cmp 0,d0
	beq .L273
	call _block_ok,[],0
	add d0,d0
	xor 2,d0
.L273:
	ret [],12
	.size	_stop, .-_stop
	.section	.text.sign_show,"ax",@progbits
	.type	_sign_show, @function
_sign_show:
	movm [d2,d3,a2,a3],(sp)
	add -28,sp
#APP
# 461 "shot.c" 1
	mov _ST,a2
# 0 "" 2
#NO_APP
	mov (92,a2),d0
	cmp 0,d0
	beq .L282
	mov (32,a2),d0
	cmp 0,d0
	bne .L284
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bls .L282
	movbu (1643847153),d0
	cmp 6,d0
	bne .L282
.L284:
	mov (132,a2),d1
	mov (136,a2),d0
	cmp d0,d1
	bne .L285
.L287:
	mov (92,a2),d1
	mov d1,(20,sp)
	mov d1,d0
	call _shown,[],0
	mov d0,d3
	mov -1,d0
	add d3,d0
	cmp -1073741826,d0
	bls .L327
	jmp .L282
.L285:
	mov (140,a2),d2
	cmp 0,d2
	bne .L287
	mov (116,a2),d0
	cmp d2,d0
	beq .L287
	mov d2,d3
	mov 2,a3
.L288:
	mov (116,a2),d0
	cmp d3,d0
	bls .L330
	mov d3,d0
	asl2 d0
	mov a2,a0
	add d0,a0
	mov a3,(12,sp)
	mov (96,a2),d1
	mov (120,a0),d0
	call _sign_do,[],0
	inc d3
	jmp .L288
.L330:
	mov 1,d0
	mov d0,(140,a2)
	mov 120,a3
	add a2,a3
	mov d2,d3
.L290:
	mov (116,a2),d0
	cmp d3,d0
	bls .L331
	clr d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov (a3),d0
	call _sign_do,[],0
	cmp 0,d0
	beq .L291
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
.L291:
	inc d3
	inc4 a3
	jmp .L290
.L331:
	mov d2,(116,a2)
	cmp 0,d2
	bne .L287
	jmp .L282
.L327:
	mov (116,a2),d1
	cmp 2,d1
	bhi .L282
	mov 120,a0
	add a2,a0
	mov d1,d0
	asl2 d0
	add a0,d0
.L293:
	cmp d0,a0
	beq .L332
	inc4 a0
	mov (-4,a0),a1
	cmp d3,a1
	bne .L293
	jmp .L282
.L332:
	cmp 0,d1
	bne .L295
	mov (76,a2),a0
	mov (20,sp),d0
	add -3,d0
	asl 9,d0
	mov (72,a2),a1
	add d0,a1
	mov d1,(112,a2)
	inc4 a1
	mov 1,d0
.L300:
	movbu (3,a1),d2
	mov d2,a3
	cmp 32,d2
	bne .L298
	movbu (a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L297
	movbu (1,a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L298
	movbu (2,a1),d2
	mov d2,a3
	cmp 200,d2
	bls .L298
	mov d0,d1
	asl 8,d1
	jmp .L298
.L297:
	cmp 39,d2
	bhi .L298
	movbu (1,a1),d2
	mov d2,a3
	cmp 39,d2
	bhi .L298
	movbu (2,a1),d2
	mov d2,a3
	cmp 39,d2
	bhi .L298
	mov d0,(112,a2)
.L298:
	inc d0
	inc4 a1
	cmp 32,d0
	bne .L300
	cmp 0,d1
	beq .L328
	mov (112,a2),a3
	cmp 0,a3
	beq .L328
	mov (20,sp),d2
	mov 48,d0
	mul d0,d2
	add d2,a0
	mov a3,d0
	or d1,d0
	mov d0,(112,a2)
	mov 4,a3
.L303:
	mov (44,a0),d0
	clr d1
	mov d1,mdr
	mov 5,d1
	divu d1,d0
	mov 22,d1
	add a3,d1
	cmp d1,d0
	bcs .L328
	mov (40,a0),d2
	add -92,d2
	lsr 2,d2
	asl2 d2
.L304:
	mov (40,a0),d0
	cmp d2,d0
	bls .L333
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
	beq .L305
.L306:
	add -32,d2
	jmp .L304
.L305:
	clr d0
	mov d0,(12,sp)
	mov (16,sp),d1
	mov d3,d0
	mov a0,(24,sp)
	call _sign_do,[],0
	mov (24,sp),a0
	cmp 0,d0
	beq .L306
.L309:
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
	jmp .L282
.L333:
	add 12,a3
	jmp .L303
.L328:
	clr d0
	mov d0,(92,a2)
	jmp .L282
.L295:
	clr d0
	mov d0,(12,sp)
	mov (96,a2),d1
	mov d3,d0
	call _sign_do,[],0
	cmp 0,d0
	bne .L309
.L282:
	ret [d2,d3,a2,a3],44
	.size	_sign_show, .-_sign_show
	.section	.text.save,"ax",@progbits
	.type	_save, @function
_save:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
	mov (_ST+88),d2
	add 16777216,d2
	mov (_ST+40),a3
	mov (_ST+12),d3
	add 63,d3
	and -64,d3
.L335:
	cmp a3,d2
	bcc .L344
	call _stop,[],0
	cmp 0,d0
	bne .L340
	mov a3,a2
	sub d2,a2
	cmp 16320,a2
	bls .L337
	mov 16320,a2
.L337:
	clr d0
.L338:
	mov d0,a1
	add d2,a1
	mov d0,a0
	add d3,a0
	mov (a1),d1
	mov d1,(a0)
	add 4,d0
	cmp d0,a2
	bhi .L338
	call _sign_show,[],0
	mov (_ST+36),d0
	mov d0,(12,sp)
	mov a2,d1
	mov d3,d0
	call _fw_write,[],0
	cmp a2,d0
	bne .L341
	add a2,d2
	jmp .L335
.L344:
	clr d0
	jmp .L334
.L340:
	mov 2,d0
	jmp .L334
.L341:
	mov 3,d0
.L334:
	ret [d2,d3,a2,a3],32
	.size	_save, .-_save
	.section	.text.make_file,"ax",@progbits
	.type	_make_file, @function
_make_file:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov (_ST+56),d2
	mov (_ST+32),d0
	cmp 0,d0
	beq .L346
	mov (_ST+88),d0
	add 16777216,d0
	jmp .L347
.L346:
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
.L347:
	mov d0,(_ST+40)
	call _head,[],0
	call _send,[],0
	cmp 0,d0
	beq .L362
	mov 3,d0
	mul d0,d2
	inc d2
	mov d2,(16,sp)
	mov 16288,d0
	clr d1
	mov d1,mdr
	divu d2,d0
	mov d0,a3
	mov 1,d0
	mov d0,(_ST+48)
	mov d1,d2
	mov d1,(_ST+52)
.L349:
	mov (_ST+60),d3
	cmp d2,d3
	bls .L369
	call _stop,[],0
	cmp 0,d0
	bne .L363
	sub d2,d3
	cmp a3,d3
	bls .L350
	mov a3,d3
.L350:
	mov (16,sp),d0
	mul d3,d0
	mov d0,a2
	cmp 0,d2
	beq .L364
	mov 5,d0
	jmp .L351
.L364:
	mov 7,d0
.L351:
	add d2,d3
	mov d3,(12,sp)
	mov 1,d1
	mov (_ST+60),a0
	cmp d3,a0
	beq .L352
	clr d1
.L352:
	asl2 d1
	add a2,d1
	add d1,d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229209940,d0
	call _put32,[],0
	cmp 0,d2
	bne .L353
	mov 120,d0
	call _put,[],0
	mov 1,d0
	call _put,[],0
.L353:
	mov 1,d0
	mov (_ST+60),d1
	mov (12,sp),d3
	cmp d3,d1
	beq .L354
	clr d0
.L354:
	call _put,[],0
	mov a2,d0
	extbu d0
	call _put,[],0
	mov a2,d0
	lsr 8,d0
	call _put,[],0
	mov a2,d0
	not d0
	mov d0,a2
	extbu d0
	call _put,[],0
	mov a2,d0
	lsr 8,d0
	extbu d0
	call _put,[],0
.L355:
	mov (12,sp),a0
	cmp d2,a0
	beq .L370
	clr d0
.L358:
	mov (_ST+56),d1
	mov 3,d3
	mul d3,d1
	cmp d0,d1
	bls .L371
	mov (_ST+68),a0
	add d0,a0
	clr d1
	movbu d1,(a0)
	inc d0
	jmp .L358
.L371:
	mov 0,a2
.L357:
	mov d2,d1
	movbu (_order.3,a2),d0
	call _draw,[],0
	inc a2
	cmp 6,a2
	bne .L357
	clr d0
	call _put,[],0
	mov (_ST+52),d0
	mov (_ST+48),d1
	add d1,d0
	mov d0,(_ST+52)
	call _put_row,[],0
	inc d2
	jmp .L355
.L370:
	mov (_ST+60),d0
	cmp d2,d0
	bne .L359
	mov (_ST+52),d0
	asl 16,d0
	mov (_ST+48),d1
	or d1,d0
	call _put32,[],0
.L359:
	call _chunk_end,[],0
	mov (_ST+60),d0
	cmp d2,d0
	bne .L360
	clr d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229278788,d0
	call _put32,[],0
	call _chunk_end,[],0
.L360:
	call _send,[],0
	cmp 0,d0
	beq .L366
	call _sign_show,[],0
	mov 1,d0
	call _fw_sleep,[],0
	jmp .L349
.L369:
	clr d0
	jmp .L345
.L362:
	mov 1,d0
	jmp .L345
.L363:
	mov 2,d0
	jmp .L345
.L366:
	mov 3,d0
.L345:
	ret [d2,d3,a2,a3],36
	.size	_make_file, .-_make_file
	.section	.text.shoot,"ax",@progbits
	.type	_shoot, @function
_shoot:
	movm [d2,d3,a2,a3],(sp)
	add -32,sp
	clr d0
	movhu d0,(14,sp)
	mov _ST,a3
	clr d2
	mov d2,(112,a3)
	mov d2,(140,a3)
	mov d2,(116,a3)
	mov (132,a3),d0
	mov d0,(136,a3)
	call _fw_flush,[],0
	call _fw_mounted,[],0
	cmp d2,d0
	beq .L386
	call _number,[],0
	mov d0,d3
	cmp 9999,d0
	bhi .L387
	call _layers,[],0
	cmp d2,d0
	beq .L388
	mov d3,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _path_of,[],0
	mov d2,(32,a3)
	mov d2,(88,a3)
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bls .L374
	movbu (1643847153),d0
	cmp 6,d0
	beq .L374
	mov sp,a0
	add 14,a0
	mov a0,d0
	call _fw_block_get,[],0
	cmp d2,d0
	bne .L375
	movhu (14,sp),d0
	call _fw_block_at,[],0
	mov d0,(88,a3)
	mov (1616083864),a0
	cmp d2,a0
	beq .L376
	mov (12,a0),d1
	cmp 32481279,d1
	bls .L376
	mov (8,a0),d1
	cmp d1,d0
	bcs .L376
	mov (12,a0),a1
	mov 32481280,a2
	add d0,a2
	movhu (24,a0),d2
	mov a1,d0
	mul d0,d2
	add d2,d1
	cmp d1,a2
	bhi .L376
	call _block_ok,[],0
	cmp 0,d0
	beq .L376
	mov 1,d0
	mov d0,(32,a3)
	jmp .L374
.L376:
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L375:
	mov (32,a3),d0
	cmp 0,d0
	beq .L389
.L374:
	call _sign_show,[],0
	mov (32,a3),d0
	cmp 0,d0
	beq .L377
	mov (88,a3),d0
	call _copy_all,[],0
	call _make_file,[],0
	mov d0,d2
	cmp 0,d0
	bne .L378
.L377:
	mov _wr,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_open,[],0
	mov a0,(36,a3)
	cmp 0,a0
	beq .L390
	mov (32,a3),d0
	cmp 0,d0
	beq .L379
	call _save,[],0
	jmp .L413
.L379:
	call _make_file,[],0
.L413:
	mov d0,d2
	mov (36,a3),d0
	call _fw_close,[],0
	cmp 0,d0
	beq .L381
	cmp 0,d2
	bne .L382
	mov 14,d2
	jmp .L382
.L381:
	cmp d0,d2
	beq .L378
.L382:
	mov (8,a3),d0
	cmp 0,d0
	bne .L378
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L378
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_remove,[],0
	jmp .L378
.L390:
	mov 13,d2
.L378:
	mov (32,a3),d0
	cmp 0,d0
	beq .L384
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L384:
	call _sign_hide,[],0
	cmp 0,d2
	bne .L372
	inc d3
	mov d3,(16,a3)
	mov (24,a3),d0
	inc d0
	mov d0,(24,a3)
	jmp .L372
.L386:
	mov 10,d2
	jmp .L372
.L387:
	mov 11,d2
	jmp .L372
.L388:
	mov 12,d2
	jmp .L372
.L389:
	mov 15,d2
.L372:
	mov d2,d0
	ret [d2,d3,a2,a3],48
	.size	_shoot, .-_shoot
	.section	.text.shot_key,"ax",@progbits
	.global _shot_key
	.type	_shot_key, @function
_shot_key:
	movm [d2,d3,a2],(sp)
	add -16,sp
	mov d0,d2
	movbu (1643847153),d0
	mov d0,a2
	mov d2,d0
	lsr 24,d0
	cmp 2,d0
	bne .L416
	mov 1024,d0
	call _fw_key,[],0
	mov d0,d3
	cmp 1,d0
	beq .L417
	mov (_ST+4),d0
	cmp 0,d0
	beq .L417
	mov 1,d0
	mov d0,(_ST+8)
.L417:
	mov d2,d1
	exthu d1
	mov d1,(12,sp)
	mov 4,d0
	mov _keys,a0
	jmp .L418
.L421:
	add -1,d0
	beq .L416
	add 6,a0
.L418:
	movhu (a0),d1
	mov d1,a1
	mov (12,sp),d1
	cmp d1,a1
	bne .L421
	movhu (4,a0),d1
	movhu (2,a0),d0
	call _fw_prop,[],0
	exthu d0
	cmp 3265,d0
	beq .L445
.L416:
	clr d0
	jmp .L415
.L445:
	lsr 16,d2
	cmp 512,d2
	bne .L422
	mov (_ST+80),d0
	inc d0
	mov d0,(_ST+80)
.L422:
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L423
	mov a2,d0
	extbu d0
	cmp 6,d0
	beq .L423
	cmp 17,d0
	beq .L423
	cmp 512,d2
	bne .L416
	mov 1,d0
	mov d0,(_ST+84)
	jmp .L416
.L423:
	cmp 512,d2
	bne .L424
	mov _ST,a2
	mov (4,a2),d0
	cmp 0,d0
	beq .L425
	mov 2,d0
	mov d0,(84,a2)
	mov (132,a2),d0
	inc d0
	mov d0,(132,a2)
	jmp .L424
.L425:
	cmp 1,d3
	beq .L426
	mov 3,d0
	jmp .L443
.L426:
	mov d0,(8,a2)
	mov (12,a2),d0
	cmp 0,d0
	bne .L427
	mov 16384,d0
	call _fw_malloc,[],0
	mov a0,(12,a2)
	cmp 0,a0
	bne .L427
	mov 4,d0
.L443:
	mov d0,(84,a2)
.L424:
	mov 1,d0
	jmp .L415
.L427:
	clr d0
	mov d0,(84,a2)
	mov (a2),d0
	cmp 0,d0
	ble .L428
	mov 1,d1
	mov d1,(4,a2)
	call _fw_wake,[],0
	jmp .L424
.L428:
	mov (68,a2),d0
	cmp 0,d0
	bne .L429
	mov 16384,d0
	call _fw_malloc,[],0
	cmp 0,a0
	bne .L430
	mov 5,d0
	jmp .L443
.L430:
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
.L429:
	mov 1,d0
	mov d0,(4,a2)
	mov 6144,d1
	mov (16,a2),d0
	call _fw_task,[],0
	mov d0,(a2)
	cmp 0,d0
	bgt .L424
	clr d0
	mov d0,(4,a2)
	mov 6,d0
	jmp .L443
.L415:
	ret [d2,d3,a2],28
	.size	_shot_key, .-_shot_key
	.section	.text.shot_task,"ax",@progbits
	.global _shot_task
	.type	_shot_task, @function
_shot_task:
	movm [d2,d3,a2],(sp)
	add -12,sp
	mov (_ST+76),a1
	mov 288,d2
	add a1,d2
	clr d0
.L447:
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
	mov d1,(288,a2)
	inc d0
	cmp 256,d0
	bne .L447
	mov d2,(_ST+144)
	clr d2
.L448:
	call _shoot,[],0
	mov d0,(_ST+28)
	mov d2,(_ST+4)
	mov -1,d0
	call _fw_wait,[],0
	jmp .L448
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
	.ascii	"\211PNG\r\n\032\n"
	.type	_order.3, @object
	.size	_order.3, 6
_order.3:
	.string	""
	.ascii	"\001\002\004\005\003"
	.type	_font.4, @object
	.size	_font.4, 42
_font.4:
	.ascii	"\016\016\021\016\021\016"
	.ascii	"\021\021\021\004\031\021"
	.ascii	"\020\021\021\004\031\020"
	.ascii	"\016\037\021\004\025\027"
	.ascii	"\001\021\021\004\023\021"
	.ascii	"\021\021\n\004\023\021"
	.ascii	"\016\021\004\016\021\017"
	.type	_form.5, @object
	.size	_form.5, 16
_form.5:
	.string	"C:\\SHOT0000.PNG"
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
	.size	_keys, 24
_keys:
	.hword	4616
	.hword	-4926
	.hword	0
	.hword	4618
	.hword	-4926
	.hword	1
	.hword	4617
	.hword	-4926
	.hword	2
	.hword	8706
	.hword	-4894
	.hword	0
	.ident	"GCC: (GNU) 16.2.0"
