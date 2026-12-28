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
	movbu (_form.4,a2),d2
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
	mov (-1677721352),a0
	mov (-1677721348),d3
	mov (-1677721352),d1
	exthu d1
	mov d1,(_ST+56)
	mov (-1677721344),d0
	exthu d0
	mov d0,(_ST+60)
	cmp 720,d1
	bne .L21
	cmp 480,d0
	jmp .L70
.L21:
	cmp 1024,d1
	bne .L22
	cmp 768,d0
.L70:
	bne .L22
	clr d2
	mov d2,(_ST+116)
	mov d2,(_ST+120)
	mov a0,d1
	lsr 16,d1
	mov d1,(24,sp)
	lsr 16,d3
	mov d3,(28,sp)
.L45:
	mov 52,d0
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
	beq .L46
	mov (-1677721596,a1),d0
	mov d0,(12,sp)
	jmp .L24
.L46:
	mov 4096,d3
	mov d3,(12,sp)
.L24:
	mov (12,sp),d0
	mov d0,(24,a2)
	btst 16,d1
	beq .L47
	mov (-1677721588,a1),d1
	jmp .L25
.L47:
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
	beq .L71
	btst 511,d1
	beq .L71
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
	bhi .L48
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
.L48:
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
	mov (a2),d0
	cmp 0,d2
	bne .L40
	mov (32,a2),d1
	cmp d2,d1
	bne .L40
	mov (16,a2),d1
	cmp 640,d1
	bne .L40
	mov (_ST+56),d1
	cmp 720,d1
	bne .L40
	mov (24,a2),d1
	cmp 4096,d1
	bne .L40
	mov d0,d1
	extbu d1
	cmp 64,d1
	bne .L40
	movbu (1643847153),d0
	xor 6,d0
	not d0
	inc d0
	lsr 31,d0
	asl2 d0
	add d0,d0
	mov d0,(48,a2)
	jmp .L41
.L40:
	clr d1
	mov d1,(48,a2)
	cmp d1,d0
	beq .L26
.L41:
	mov (44,a2),d0
	mul d0,d3
	mov (_ST+116),d0
	add d3,d0
	mov d0,(_ST+116)
	cmp 3,d2
	beq .L42
	bhi .L43
.L71:
	inc d2
	jmp .L45
.L43:
	mov (_ST+120),d0
	cmp 3,d0
	beq .L26
.L42:
	mov d2,(_ST+120)
	mov (4,a2),d0
	mov d0,(_ST+124)
.L26:
	inc d2
	cmp 6,d2
	bne .L45
	mov 1,d0
	jmp .L20
.L22:
	clr d0
.L20:
	ret [d2,d3,a2,a3],48
	.size	_layers, .-_layers
	.section	.text.rival,"ax",@progbits
	.type	_rival, @function
_rival:
	movm [d2,d3,a2,a3],(sp)
	add -4,sp
	mov (_ST+104),a3
	mov (_ST+112),d3
	mov (_ST+108),a2
	clr d0
.L76:
	mov d0,d1
	asl2 d1
	add d1,d1
	mov d1,a0
	mov (1616083864,a0),a0
	cmp 0,a0
	beq .L74
	cmp d0,a3
	beq .L74
	mov (8,a0),a1
	movhu (24,a0),d2
	cmp a1,d3
	bls .L74
	mov (12,a0),d1
	mov d1,(sp)
	mov d2,d1
	exthu d1
	mov (sp),d2
	mul d1,d2
	add d2,a1
	cmp a2,a1
	bls .L74
	movhu (20,a0),d2
	cmp d2,d1
	beq .L74
	inc d0
	jmp .L73
.L74:
	inc d0
	cmp 90,d0
	bne .L76
	clr d0
.L73:
	ret [d2,d3,a2,a3],20
	.size	_rival, .-_rival
	.section	.text.sign_word,"ax",@progbits
	.type	_sign_word, @function
_sign_word:
	movm [d2,d3,a2],(sp)
	add -12,sp
	add -4,d1
	lsr 1,d1
	mov d1,(sp)
	mov -6,a2
	add d0,a2
	mov (_ST+140),d0
	mov d0,(4,sp)
	clr d0
	mov d0,a1
.L86:
	mov (sp),d1
	cmp 6,d1
	bhi .L83
	mov a2,d2
	add a1,d2
	mov d2,d3
	lsr 1,d3
	cmp 71,d2
	bls .L84
.L83:
	movbu (4,sp),d2
	jmp .L85
.L84:
	mov 6,d2
	mov d3,d1
	clr d3
	mov d3,mdr
	divu d2,d1
	mov mdr,d3
	mov d3,(8,sp)
	mov d1,a0
	cmp 5,d3
	beq .L83
	mov (sp),d1
	mul d1,d2
	add d2,a0
	movbu (_font.5,a0),d2
	mov 4,a0
	sub d3,a0
	mov a0,d1
	asr d1,d2
	btst 1,d2
	beq .L83
	mov (4,sp),d2
	lsr 8,d2
.L85:
	mov a1,d3
	asl2 d3
	add d3,d3
	asl d3,d2
	or d2,d0
	inc a1
	cmp 4,a1
	bne .L86
	ret [d2,d3,a2],24
	.size	_sign_word, .-_sign_word
	.section	.text.sign_do,"ax",@progbits
	.type	_sign_do, @function
_sign_do:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov d1,a0
	mov (48,sp),a3
	mov (_ST+128),d2
	add d0,d2
	mov (_ST+132),d0
	mul d1,d0
	add d0,d2
	mov 0,a2
.L96:
	clr d3
.L101:
	mov d3,a1
	add d2,a1
	cmp 0,a3
	bne .L97
	mov (a1),d1
	mov (_ST+136),d0
	cmp d0,d1
	beq .L99
	jmp .L107
.L97:
	mov a2,d1
	mov d3,d0
	mov a0,(12,sp)
	mov a1,(16,sp)
	call _sign_word,[],0
	mov (12,sp),a0
	mov (16,sp),a1
	cmp 1,a3
	beq .L105
	mov (a1),d1
	cmp d0,d1
	bne .L99
	mov (_ST+136),d0
.L105:
	mov d0,(a1)
.L99:
	add 4,d3
	cmp 84,d3
	bne .L101
	inc a2
	add a0,d2
	cmp 22,a2
	bne .L96
	mov 1,d0
	jmp .L95
.L107:
	mov a3,d0
.L95:
	ret [d2,d3,a2,a3],36
	.size	_sign_do, .-_sign_do
	.section	.text.sign_show,"ax",@progbits
	.type	_sign_show, @function
_sign_show:
	movm [d2,d3,a2,a3],(sp)
	add -28,sp
	mov (_ST+120),d1
	mov d1,(20,sp)
	cmp 0,d1
	beq .L108
	mov (_ST+76),a3
	mov d1,d0
	call _shown,[],0
	mov d0,d3
	mov -1,d0
	add d3,d0
	cmp -1073741826,d0
	bhi .L108
	mov (_ST+144),a1
	cmp 2,a1
	bhi .L108
	clr d1
.L110:
	cmp d1,a1
	beq .L138
	mov d1,d2
	asl2 d2
	mov d2,a0
	mov (_ST+148,a0),a0
	cmp d3,a0
	beq .L108
	inc d1
	jmp .L110
.L138:
	cmp 0,d1
	bne .L112
	mov (20,sp),d0
	add -3,d0
	asl 9,d0
	mov (_ST+72),a1
	add d0,a1
	mov d1,(_ST+140)
	inc4 a1
	mov 1,d0
.L117:
	movbu (3,a1),d2
	cmp 32,d2
	bne .L115
	movbu (a1),d2
	cmp 200,d2
	bls .L114
	movbu (1,a1),d2
	cmp 200,d2
	bls .L115
	movbu (2,a1),d2
	cmp 200,d2
	bls .L115
	mov d0,d1
	asl 8,d1
	jmp .L115
.L114:
	cmp 39,d2
	bhi .L115
	movbu (1,a1),d2
	cmp 39,d2
	bhi .L115
	movbu (2,a1),d2
	cmp 39,d2
	bhi .L115
	mov d0,(_ST+140)
.L115:
	inc d0
	inc4 a1
	cmp 32,d0
	bne .L117
	cmp 0,d1
	beq .L118
	mov (_ST+140),a1
	cmp 0,a1
	bne .L119
.L118:
	clr d0
	mov d0,(_ST+120)
	jmp .L108
.L119:
	mov (20,sp),d2
	mov 52,d0
	mul d0,d2
	mov a3,a0
	add d2,a0
	mov a1,d0
	or d1,d0
	mov d0,(_ST+140)
	mov 4,a3
.L120:
	mov (44,a0),d0
	clr d1
	mov d1,mdr
	mov 5,d1
	divu d1,d0
	mov 22,d1
	add a3,d1
	cmp d1,d0
	bcs .L118
	mov (40,a0),d2
	add -92,d2
	lsr 2,d2
	asl2 d2
.L121:
	mov (40,a0),d0
	cmp d2,d0
	bls .L139
	mov d2,(_ST+128)
	mov a3,(_ST+132)
	mov (_ST+124),d1
	mov d1,(16,sp)
	mov a3,d0
	mul d1,d0
	mov d3,a1
	add d0,a1
	add d2,a1
	mov (a1),a1
	mov a1,(_ST+136)
	mov a1,d0
	extbu d0
	mov 16843009,d1
	mul d1,d0
	cmp d0,a1
	beq .L122
.L123:
	add -32,d2
	jmp .L121
.L122:
	clr d0
	mov d0,(12,sp)
	mov (16,sp),d1
	mov d3,d0
	mov a0,(24,sp)
	call _sign_do,[],0
	mov (24,sp),a0
	cmp 0,d0
	beq .L123
.L126:
	mov (_ST+144),d0
	mov 1,d1
	add d0,d1
	mov d1,(_ST+144)
	asl2 d0
	mov d0,a0
	mov d3,(_ST+148,a0)
	mov 1,d0
	mov d0,(12,sp)
	mov (_ST+124),d1
	mov d3,d0
	call _sign_do,[],0
	jmp .L108
.L139:
	add 12,a3
	jmp .L120
.L112:
	clr d0
	mov d0,(12,sp)
	mov (_ST+124),d1
	mov d3,d0
	call _sign_do,[],0
	cmp 0,d0
	bne .L126
.L108:
	ret [d2,d3,a2,a3],44
	.size	_sign_show, .-_sign_show
	.section	.text.put_row,"ax",@progbits
	.type	_put_row, @function
_put_row:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
	mov (_ST+68),a0
	mov (_ST+56),d0
	mov 3,d1
	mul d1,d0
	add a0,d0
	mov d0,(12,sp)
	mov (_ST+84),d0
	mov d0,(4,sp)
	mov (_ST+40),a2
	mov (_ST+44),d1
	mov (_ST+48),d0
	mov (_ST+52),a1
.L141:
	mov (12,sp),a3
	cmp a3,a0
	bcc .L146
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
	bne .L142
	mov (12,sp),d3
	mov (8,sp),a3
	sub a3,d3
	cmp 2,d3
	ble .L142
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
	jmp .L143
.L142:
	inc a2
	mov (sp),a0
	movbu d2,(a0)
.L143:
	mov (8,sp),a0
	jmp .L141
.L146:
	mov a2,(_ST+40)
	mov d1,(_ST+44)
	mov 65521,d1
	clr d3
	mov d3,mdr
	divu d1,d0
	mov mdr,d2
	mov d2,(_ST+48)
	mov a1,d2
	mov d3,mdr
	divu d1,d2
	mov mdr,d0
	mov d0,(_ST+52)
	ret [d2,d3,a2,a3],32
	.size	_put_row, .-_put_row
	.section	.text.give_back,"ax",@progbits
	.type	_give_back, @function
_give_back:
	movm [d2,d3],(sp)
	add -12,sp
	mov d0,d3
	call _fw_lock,[],0
	mov (_ST+88),d2
	cmp 0,d3
	beq .L148
	mov (_ST+92),d1
	cmp 0,d1
	bne .L151
.L148:
	clr d1
	mov d1,(_ST+88)
	jmp .L149
.L151:
	clr d2
.L149:
	call _fw_unlock,[],0
	cmp 0,d2
	beq .L147
	call _fw_flush,[],0
	mov d2,d0
	call _fw_block_free,[],0
.L147:
	ret [d2,d3],20
	.size	_give_back, .-_give_back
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
	beq .L160
	mov a0,d0
	mov a0,(12,sp)
	call _fw_close,[],0
	mov (12,sp),a0
.L160:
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
	bne .L169
	mov d0,(_ST+16)
	mov 14,d3
	mov 8192,d2
.L168:
	mov (_ST+16),d0
	add d2,d0
	cmp 10000,d0
	bhi .L167
	add -1,d0
	call _exists,[],0
	cmp 0,d0
	beq .L167
	mov (_ST+16),d0
	add d2,d0
	mov d0,(_ST+16)
.L167:
	lsr 1,d2
	add -1,d3
	bne .L168
	mov 1,d0
	mov d0,(_ST+20)
	jmp .L169
.L177:
	call _exists,[],0
	cmp 0,d0
	beq .L170
	mov (_ST+16),d0
	inc d0
	mov d0,(_ST+16)
.L169:
	mov (_ST+16),d0
	cmp 9999,d0
	bls .L177
.L170:
	mov (_ST+16),d0
	ret [d2,d3,a2],24
	.size	_number, .-_number
	.section	.text.sign_hide,"ax",@progbits
	.type	_sign_hide, @function
_sign_hide:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
	mov (_ST+144),d0
	cmp 0,d0
	beq .L178
	clr d3
	mov 2,a3
.L180:
	clr d2
.L183:
	mov (_ST+144),d0
	cmp d2,d0
	bls .L188
	mov d2,d0
	asl2 d0
	mov a3,(12,sp)
	mov (_ST+124),d1
	mov d0,a0
	mov (_ST+148,a0),d0
	call _sign_do,[],0
	inc d2
	jmp .L183
.L188:
	mov (_ST+120),d0
	call _shown,[],0
	mov -1,d1
	add d0,d1
	cmp -1073741826,d1
	bhi .L182
	mov 2,d1
	mov d1,(12,sp)
	mov (_ST+124),d1
	call _sign_do,[],0
.L182:
	cmp 0,d3
	bne .L178
	mov 60,d0
	call _fw_sleep,[],0
	mov 1,d3
	jmp .L180
.L178:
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
	bls .L200
	call _fw_lock,[],0
	mov d0,(20,sp)
	call _fw_mode,[],0
	mov d0,a3
	jmp .L190
.L200:
	mov 0,a3
	mov a3,(20,sp)
.L190:
	call _fw_flush,[],0
	clr d1
	mov d1,d0
.L191:
	mov (64,sp),d3
	cmp 0,d3
	beq .L204
	mov d2,d3
	lsr 27,d3
	mov d3,(16,sp)
	cmp d1,d3
	beq .L192
	mov d2,d0
	cmp -1006632961,d2
	bls .L202
	call _fw_map,[],0
.L202:
	and -134217728,d0
	cmp -1073741825,d0
	bhi .L192
	add -1073741824,d0
.L192:
	mov d2,d1
	and 134217727,d1
	mov 134217728,a1
	sub d1,a1
	mov (40,a2),a0
	cmp a1,a0
	bls .L195
	mov a1,a0
.L195:
	or d0,d1
	mov d1,(24,sp)
	mov a0,d1
	lsr 2,d1
	asl2 d1
	mov d1,(28,sp)
	clr d1
.L196:
	mov (28,sp),d3
	cmp d1,d3
	beq .L205
	mov (52,sp),a1
	add d1,a1
	mov (24,sp),a0
	add d1,a0
	mov (a0),a0
	mov a0,(a1)
	add 4,d1
	jmp .L196
.L205:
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
	jmp .L191
.L204:
	mov (12,sp),a0
	cmp -1006632960,a0
	bls .L189
	mov a3,d0
	call _fw_mode_set,[],0
	mov (20,sp),d0
	call _fw_unlock,[],0
.L189:
	ret [d2,d3,a2,a3],48
	.size	_lines_in, .-_lines_in
	.section	.text.playing,"ax",@progbits
	.type	_playing, @function
_playing:
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bls .L208
	movbu (1643847153),d0
	xor 6,d0
	add -1,d0
	lsr 31,d0
	rets
.L208:
	mov 1,d0
	rets
	.size	_playing, .-_playing
	.section	.text.stop,"ax",@progbits
	.type	_stop, @function
_stop:
	add -12,sp
	mov (_ST+8),d0
	cmp 0,d0
	beq .L211
.L213:
	mov 2,d0
	jmp .L210
.L211:
	mov (_ST+96),d0
	cmp 0,d0
	bne .L213
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L213
	mov (_ST+32),d0
	cmp 0,d0
	beq .L210
	call _playing,[],0
	cmp 0,d0
	bne .L213
	call _rival,[],0
	clr d1
	sub d0,d1
	or d1,d0
	lsr 31,d0
	add d0,d0
.L210:
	ret [],12
	.size	_stop, .-_stop
	.section	.text.copy_all,"ax",@progbits
	.type	_copy_all, @function
_copy_all:
	movm [d2,d3,a2,a3],(sp)
	add -48,sp
	mov d0,(68,sp)
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
	mov d0,(40,sp)
	clr d2
.L239:
	mov 52,d0
	mul d2,d0
	mov (_ST+76),a2
	add d0,a2
	mov (a2),d0
	cmp 0,d0
	beq .L221
	mov 8192,d1
	mov (40,a2),d0
	clr d3
	mov d3,mdr
	divu d0,d1
	mov d1,(44,sp)
	mov 4,d3
	mov d3,(32,sp)
.L237:
	mov d2,d0
	call _shown,[],0
	mov d0,d3
	cmp 2,d2
	bls .L240
.L225:
	mov d2,d0
	call _shown,[],0
	mov d0,(24,sp)
	mov d0,(a2)
	cmp 0,d0
	beq .L221
	clr d3
	mov d3,(28,sp)
	mov d3,a3
	jmp .L224
.L240:
	mov 60,a3
.L222:
	mov d2,d0
	call _shown,[],0
	cmp d3,d0
	bne .L225
	mov 1,d0
	call _fw_sleep,[],0
	add -1,a3
	bne .L222
	jmp .L225
.L234:
	mov (40,a2),d1
	mov d1,(20,sp)
	call _stop,[],0
	mov (20,sp),d1
	cmp 0,d0
	bne .L241
	mov a3,d0
	mul d1,d0
	mov (68,sp),d1
	add d0,d1
	mov d1,(36,sp)
	sub a3,d3
	mov (44,sp),d0
	cmp d0,d3
	bls .L228
	mov d0,d3
.L228:
	mov (24,sp),d1
	mov d3,(16,sp)
	mov a3,(12,sp)
	cmp -1073741825,d1
	mov a2,d1
	bhi .L229
	mov (36,sp),d0
	call _lines_in,[],0
.L230:
	mov d2,d0
	call _shown,[],0
	mov (24,sp),d1
	cmp d1,d0
	beq .L233
	mov d2,d0
	call _shown,[],0
	mov d0,(24,sp)
	mov (28,sp),d0
	inc d0
	mov d0,(28,sp)
.L233:
	add d3,a3
.L224:
	mov (44,a2),d3
	cmp a3,d3
	bhi .L234
	jmp .L258
.L229:
	mov (40,sp),d0
	call _lines_in,[],0
	mov (40,a2),d1
	mul d3,d1
	lsr 2,d1
	asl2 d1
	clr d0
.L231:
	cmp d0,d1
	beq .L230
	mov (40,sp),a1
	add d0,a1
	mov (36,sp),a0
	add d0,a0
	mov (a1),a1
	mov a1,(a0)
	add 4,d0
	jmp .L231
.L258:
	cmp 2,d2
	bhi .L242
	mov 2,d0
	jmp .L235
.L242:
	mov 1,d0
.L235:
	mov (28,sp),d3
	cmp d0,d3
	bcs .L236
	mov (32,sp),d3
	add -1,d3
	mov d3,(32,sp)
	bne .L237
.L236:
	mov (a2),d0
	cmp 0,d0
	beq .L221
	mov (68,sp),d3
	mov d3,(a2)
	mov (40,a2),d1
	mov d1,(4,a2)
	mov (_ST+144),d0
	cmp 0,d0
	beq .L238
	mov (_ST+120),d0
	cmp d2,d0
	bne .L238
	mov 2,d0
	mov d0,(12,sp)
	mov d3,d0
	call _sign_do,[],0
.L238:
	mov (44,a2),d0
	mov (40,a2),d1
	mul d1,d0
	mov (68,sp),d3
	add d0,d3
	mov d3,(68,sp)
.L221:
	inc d2
	cmp 6,d2
	bne .L239
	call _fw_flush,[],0
	clr d0
	jmp .L219
.L241:
	mov 2,d0
.L219:
	ret [d2,d3,a2,a3],64
	.size	_copy_all, .-_copy_all
	.section	.text.borrow,"ax",@progbits
	.type	_borrow, @function
_borrow:
	movm [d2,d3,a3],(sp)
	add -16,sp
	clr d0
	mov d0,(_ST+80)
	mov 1,d2
.L260:
	call _playing,[],0
	cmp 0,d0
	bne .L271
	cmp 1,d2
	bne .L272
	mov d0,d1
	jmp .L261
.L272:
	mov 15,d1
.L261:
	mov d1,(_ST+104)
	mov d1,d0
	asl2 d0
	add d0,d0
	mov d0,a0
	mov (1616083864,a0),a0
	cmp 0,a0
	beq .L273
	mov (12,a0),a3
	jmp .L262
.L273:
	mov a0,a3
.L262:
	clr d0
	movhu d0,(14,sp)
	mov (_ST+116),d0
	cmp a3,d0
	bls .L263
.L266:
	mov 254,a3
	jmp .L264
.L263:
	cmp 1,d2
	beq .L265
	movhu (20,a0),d0
	exthu d0
	movhu (24,a0),d3
	cmp d3,d0
	bne .L266
.L265:
	asl 8,d1
	mov sp,a0
	add 14,a0
	mov a0,d0
	call _fw_block_get,[],0
	cmp 0,d0
	bne .L266
	movhu (14,sp),d0
	call _fw_block_at,[],0
	mov d0,(_ST+108)
	add d0,a3
	mov a3,(_ST+112)
	cmp -1610612737,d0
	bls .L267
	cmp -1073741824,a3
	bhi .L267
	call _rival,[],0
	mov d0,a3
	cmp 0,d0
	bne .L268
	movhu (14,sp),d0
	mov d0,(_ST+88)
	jmp .L259
.L267:
	mov 255,a3
.L268:
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L264:
	mov -1,d1
	add d2,d1
	asl2 d1
	add d1,d1
	mov a3,d0
	asl d1,d0
	mov (_ST+80),d1
	or d1,d0
	mov d0,(_ST+80)
	cmp 2,d2
	bne .L274
.L271:
	clr d2
	jmp .L259
.L274:
	mov 2,d2
	jmp .L260
.L259:
	mov d2,d0
	ret [d2,d3,a3],28
	.size	_borrow, .-_borrow
	.section	.text.draw,"ax",@progbits
	.type	_draw, @function
_draw:
	movm [d2,d3,a2,a3],(sp)
	add -92,sp
	mov d0,a3
	mov 52,d0
	mov a3,d2
	mul d2,d0
	mov (_ST+76),a2
	add d0,a2
	mov (a2),d0
	cmp 0,d0
	beq .L279
	mov (12,a2),a0
	mov d1,d2
	sub a0,d2
	bns .L279
	mov (20,a2),d1
	cmp d2,d1
	ble .L279
	mov (_ST+72),d3
	mov d3,(76,sp)
	mov 8388605,d1
	add a3,d1
	asl 9,d1
	mov d1,(80,sp)
	mov (24,a2),d3
	mov d3,(56,sp)
	mov (32,a2),a0
	mov a0,(72,sp)
	mov (8,a2),d3
	mov d3,(36,sp)
	mov (16,a2),d1
	add d1,d3
	mov d3,(88,sp)
	mov (_ST+56),a0
	mov a0,(84,sp)
	mov (_ST+68),a1
	mov a1,(44,sp)
	mov 3,d1
	mov (36,sp),d3
	mul d1,d3
	mov d3,(52,sp)
	mov (28,a2),d3
	mul d3,d2
	lsr 12,d2
	mov (_ST+32),d1
	cmp 0,d1
	beq .L281
	mov (4,a2),d1
	mul d2,d1
	add -1073741824,d0
	add d0,d1
	mov d1,(48,sp)
	jmp .L282
.L281:
	mov (_ST+64),d3
	mov d3,(48,sp)
	mov 1,d0
	mov d0,(16,sp)
	mov d2,(12,sp)
	mov a2,d1
	mov d3,d0
	call _lines_in,[],0
	mov (_ST+32),d3
	cmp 0,d3
	bne .L282
	mov (_ST+144),d0
	cmp d3,d0
	beq .L282
	mov (_ST+120),d0
	cmp a3,d0
	bne .L282
	mov (_ST+132),d1
	mov d2,d0
	sub d1,d0
	cmp 21,d0
	bhi .L282
	mov (_ST+64),a0
.L286:
	mov (_ST+128),a3
	add a0,a3
	add d3,a3
	mov (a3),a1
	mov (_ST+132),d1
	mov d2,d0
	sub d1,d0
	mov d0,d1
	mov d3,d0
	mov a0,(32,sp)
	mov a1,(28,sp)
	call _sign_word,[],0
	mov (32,sp),a0
	mov (28,sp),a1
	cmp d0,a1
	bne .L285
	mov (_ST+136),d0
	mov d0,(a3)
.L285:
	add 4,d3
	cmp 84,d3
	bne .L286
.L282:
	mov (48,a2),d0
	mov (36,sp),d2
	add d0,d2
	mov d2,(40,sp)
	mov 3,d1
	mul d0,d1
	mov (52,sp),a0
	add d1,a0
	mov (44,sp),d2
	add d2,a0
	mov (56,sp),d2
	mul d2,d0
	add 2048,d0
	mov d0,(36,sp)
	clr d3
	mov d3,(44,sp)
	mov d3,(68,sp)
	mov d3,(64,sp)
	mov -1,a1
	mov a1,(60,sp)
	mov 256,d0
.L287:
	mov (40,sp),a1
	mov (88,sp),d2
	cmp d2,a1
	bge .L279
	mov (84,sp),d2
	mov (40,sp),d3
	cmp d3,d2
	bls .L288
	mov (36,sp),d1
	lsr 12,d1
	mov d1,(24,sp)
	mov (72,sp),d2
	cmp 2,d2
	bne .L289
	mov (48,sp),d3
	mov d1,a3
	add d3,a3
	movbu (a3),d1
	mov d1,d0
	and 127,d0
	asl2 d0
	mov (80,sp),a1
	add d0,a1
	mov (76,sp),d2
	add d2,a1
	movbu (3,a1),d0
	cmp 0,d0
	bne .L290
	mov (56,sp),d3
	cmp 4096,d3
	bne .L288
	mov (24,sp),d2
	btst 3,d2
	bne .L288
	extbu d1
	mov 16843009,d2
	mul d2,d1
	mov (a3),a1
	cmp d1,a1
	bne .L288
	mov (40,sp),d1
	add 3,d1
	mov d1,(40,sp)
	add 9,a0
	mov (36,sp),d2
	add 12288,d2
	mov d2,(36,sp)
	jmp .L288
.L290:
	asl2 d0
	add d0,d0
	movbu (a1),d3
	mov d3,(24,sp)
	movbu (1,a1),d1
	mov d1,(20,sp)
	movbu (2,a1),d1
	jmp .L291
.L289:
	mov (72,sp),d2
	cmp 1,d2
	bne .L292
	mov (24,sp),d2
	asl2 d2
	mov (48,sp),a1
	add d2,a1
	mov (36,a2),d0
	cmp 0,d0
	bne .L304
	movbu (a1),d1
	jmp .L293
.L304:
	mov 255,d1
.L293:
	mov d1,d0
	lsr 7,d0
	add d1,d0
	movbu (1,a1),d1
	movbu (2,a1),d3
	mov d3,(20,sp)
	movbu (3,a1),d2
	mov d2,(24,sp)
	jmp .L291
.L292:
	mov (36,sp),d3
	lsr 13,d3
	mov d3,(52,sp)
	mov d3,d1
	asl2 d1
	mov (48,sp),a1
	add d1,a1
	mov (a1),d1
	mov (60,sp),a1
	cmp a1,d3
	beq .L294
	mov d1,d3
	lsr 8,d3
	extbu d3
	add -128,d3
	mov d3,(44,sp)
	mov d1,d2
	lsr 24,d2
	mov d2,a1
	add -128,a1
	mov a1,d2
	mov 91881,d3
	mul d3,d2
	mov d2,a3
	mov 32768,d2
	add a3,d2
	mov d2,(64,sp)
	mov -22554,a3
	mov a3,d2
	mov (44,sp),d3
	mul d3,d2
	mov d2,a3
	add 32768,a3
	mov a1,d2
	mov -46802,d3
	mul d3,d2
	mov a3,a1
	add d2,a1
	mov a1,(68,sp)
	mov (44,sp),d3
	mov 116130,d2
	mul d2,d3
	add 32768,d3
	mov d3,(44,sp)
.L294:
	mov (24,sp),d3
	btst 1,d3
	bne .L318
	asl 16,d1
.L318:
	and 16711680,d1
	mov (64,sp),d2
	add d1,d2
	bns .L305
	cmp 16777215,d2
	bgt .L306
	lsr 16,d2
	jmp .L297
.L305:
	clr d2
	jmp .L297
.L306:
	mov 255,d2
.L297:
	mov d2,(24,sp)
	mov (68,sp),d3
	add d1,d3
	bns .L307
	cmp 16777215,d3
	bgt .L308
	lsr 16,d3
	jmp .L298
.L307:
	clr d3
	jmp .L298
.L308:
	mov 255,d3
.L298:
	mov d3,(20,sp)
	mov (44,sp),a1
	add a1,d1
	bns .L309
	cmp 16777215,d1
	bgt .L310
	lsr 16,d1
	jmp .L299
.L309:
	clr d1
	jmp .L299
.L310:
	mov 255,d1
.L299:
	mov (52,sp),d2
	mov d2,(60,sp)
.L291:
	cmp 256,d0
	bne .L300
	mov (24,sp),d3
	movbu d3,(a0)
	mov (20,sp),d2
	movbu d2,(1,a0)
	movbu d1,(2,a0)
	jmp .L288
.L300:
	mov 256,a3
	sub d0,a3
	movbu (a0),d3
	mov a3,d2
	mul d2,d3
	mov (24,sp),d2
	mul d0,d2
	add d3,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(a0)
	movbu (1,a0),d2
	mov a3,d3
	mul d3,d2
	mov (20,sp),d3
	mul d0,d3
	add d3,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(1,a0)
	movbu (2,a0),d2
	mov a3,d3
	mul d3,d2
	mul d0,d1
	add d1,d2
	add 128,d2
	lsr 8,d2
	movbu d2,(2,a0)
.L288:
	mov (40,sp),d1
	inc d1
	mov d1,(40,sp)
	add 3,a0
	mov (36,sp),d2
	mov (56,sp),d3
	add d3,d2
	mov d2,(36,sp)
	jmp .L287
.L279:
	ret [d2,d3,a2,a3],108
	.size	_draw, .-_draw
	.section	.text.send,"ax",@progbits
	.type	_send, @function
_send:
	movm [d2],(sp)
	add -16,sp
	mov (_ST+32),d0
	cmp 1,d0
	beq .L320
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
	beq .L322
	mov 0,a0
.L322:
	mov a0,d0
.L320:
	ret [d2],20
	.size	_send, .-_send
	.section	.text.save,"ax",@progbits
	.type	_save, @function
_save:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
	mov (_ST+108),d2
	add 16777216,d2
	mov (_ST+40),a3
	mov (_ST+12),d3
	add 63,d3
	and -64,d3
.L326:
	cmp a3,d2
	bcc .L335
	call _stop,[],0
	cmp 0,d0
	bne .L331
	mov a3,a2
	sub d2,a2
	cmp 16320,a2
	bls .L328
	mov 16320,a2
.L328:
	clr d0
.L329:
	mov d0,a1
	add d2,a1
	mov d0,a0
	add d3,a0
	mov (a1),d1
	mov d1,(a0)
	add 4,d0
	cmp d0,a2
	bhi .L329
	call _sign_show,[],0
	mov (_ST+36),d0
	mov d0,(12,sp)
	mov a2,d1
	mov d3,d0
	call _fw_write,[],0
	cmp a2,d0
	bne .L332
	add a2,d2
	jmp .L326
.L335:
	clr d0
	jmp .L325
.L331:
	mov 2,d0
	jmp .L325
.L332:
	mov 3,d0
.L325:
	ret [d2,d3,a2,a3],32
	.size	_save, .-_save
	.section	.text.head,"ax",@progbits
	.type	_head, @function
_head:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	clr d2
.L337:
	mov d2,a0
	movbu (_sig.2,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L337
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
	clr d3
.L338:
	mov d3,a0
	movbu (_key.1,a0),d0
	call _put,[],0
	inc d3
	cmp 8,d3
	bne .L338
	mov _regs.0,a2
	clr d2
.L339:
	mov 0,a3
.L347:
	movhu (2,a2),d0
	cmp a3,d0
	bls .L353
	cmp 8,d2
	bhi .L340
	movhu (a2),d0
	add -1677721600,d0
	jmp .L341
.L340:
	cmp 9,d2
	bne .L342
	mov _ST+28,d0
	jmp .L341
.L342:
	mov _ST+80,d0
.L341:
	mov a3,d1
	asl2 d1
	mov d0,a0
	add d1,a0
	mov (a0),a0
	mov d3,d1
.L344:
	mov a0,d0
	lsr 28,d0
	mov d0,a1
	cmp 9,d0
	bhi .L348
	mov 48,d0
	jmp .L343
.L348:
	mov 87,d0
.L343:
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
	bne .L344
	mov 32,d0
	call _put,[],0
	inc a3
	jmp .L347
.L353:
	inc d2
	inc4 a2
	cmp 11,d2
	bne .L339
	call _chunk_end,[],0
	ret [d2,d3,a2,a3],36
	.size	_head, .-_head
	.section	.text.make_file,"ax",@progbits
	.type	_make_file, @function
_make_file:
	movm [d2,d3,a2,a3],(sp)
	add -24,sp
	mov (_ST+56),d2
	mov (_ST+32),d0
	cmp 1,d0
	bne .L355
	mov (_ST+108),d0
	add 16777216,d0
	jmp .L356
.L355:
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
.L356:
	mov d0,(_ST+40)
	call _head,[],0
	call _send,[],0
	cmp 0,d0
	beq .L372
	mov 3,d0
	mul d0,d2
	inc d2
	mov d2,(16,sp)
	mov 16288,d0
	clr d1
	mov d1,mdr
	divu d2,d0
	mov d0,(20,sp)
	mov 1,d0
	mov d0,(_ST+48)
	mov d1,a3
	mov d1,(_ST+52)
	mov d1,d2
.L358:
	mov (_ST+60),d3
	cmp d2,d3
	bls .L379
	call _stop,[],0
	cmp 0,d0
	bne .L373
	sub d2,d3
	mov (20,sp),d0
	cmp d0,d3
	bls .L359
	mov d0,d3
.L359:
	mov (16,sp),d0
	mul d3,d0
	mov d0,a2
	cmp 0,d2
	beq .L374
	mov 5,d0
	jmp .L360
.L374:
	mov 7,d0
.L360:
	add d2,d3
	mov d3,(12,sp)
	mov 1,d1
	mov (_ST+60),a0
	cmp d3,a0
	beq .L361
	clr d1
.L361:
	asl2 d1
	add a2,d1
	add d1,d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229209940,d0
	call _put32,[],0
	cmp 0,d2
	bne .L362
	mov 120,d0
	call _put,[],0
	mov 1,d0
	call _put,[],0
.L362:
	mov 1,d0
	mov (_ST+60),d1
	mov (12,sp),d3
	cmp d3,d1
	beq .L363
	clr d0
.L363:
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
.L364:
	mov (12,sp),a0
	cmp d2,a0
	beq .L380
	clr d0
.L367:
	mov (_ST+56),d1
	mov 3,d3
	mul d3,d1
	cmp d0,d1
	bls .L381
	mov (_ST+68),a0
	add d0,a0
	clr d1
	movbu d1,(a0)
	inc d0
	jmp .L367
.L381:
	mov 0,a2
.L366:
	mov d2,d1
	movbu (_order.3,a2),d0
	call _draw,[],0
	inc a2
	cmp 6,a2
	bne .L366
	clr d0
	call _put,[],0
	mov (_ST+52),d0
	mov (_ST+48),d1
	add d1,d0
	mov d0,(_ST+52)
	call _put_row,[],0
	inc d2
	jmp .L364
.L380:
	mov (_ST+60),d0
	cmp d2,d0
	bne .L368
	mov (_ST+52),d0
	asl 16,d0
	mov (_ST+48),d1
	or d1,d0
	call _put32,[],0
.L368:
	call _chunk_end,[],0
	mov (_ST+60),d0
	cmp d2,d0
	bne .L369
	clr d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229278788,d0
	call _put32,[],0
	call _chunk_end,[],0
.L369:
	call _send,[],0
	cmp 0,d0
	beq .L376
	call _sign_show,[],0
	inc a3
	mov a3,d0
	btst 7,d0
	bne .L358
	mov 1,d0
	call _fw_sleep,[],0
	jmp .L358
.L379:
	clr d0
	jmp .L354
.L372:
	mov 1,d0
	jmp .L354
.L373:
	mov 2,d0
	jmp .L354
.L376:
	mov 3,d0
.L354:
	ret [d2,d3,a2,a3],40
	.size	_make_file, .-_make_file
	.section	.text.shoot,"ax",@progbits
	.type	_shoot, @function
_shoot:
	movm [d2,a2,a3],(sp)
	add -28,sp
	clr d0
	mov d0,(_ST+144)
	mov d0,(_ST+96)
	mov d0,(_ST+32)
	call _fw_flush,[],0
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L394
	call _layers,[],0
	cmp 0,d0
	beq .L395
	call _sign_show,[],0
	mov 1,d0
	mov d0,(_ST+92)
	call _borrow,[],0
	mov d0,(_ST+32)
	cmp 0,d0
	beq .L396
	mov (_ST+108),d0
	call _copy_all,[],0
.L396:
	mov d0,a3
	clr d0
	mov d0,(_ST+92)
	call _number,[],0
	mov d0,d2
	cmp 9999,d0
	bls .L385
	mov 11,a3
.L385:
	mov d2,d1
	mov sp,a0
	add 12,a0
	mov a0,d0
	call _path_of,[],0
	mov (_ST+32),d0
	cmp 1,d0
	bne .L386
	cmp 0,a3
	bne .L387
	call _make_file,[],0
	mov d0,a3
.L386:
	cmp 0,a3
	bne .L387
	mov _wr,d1
	mov sp,a0
	add 12,a0
	mov a0,d0
	call _fw_open,[],0
	mov a0,(_ST+36)
	cmp a3,a0
	beq .L398
	mov (_ST+32),d0
	cmp 1,d0
	bne .L388
	call _save,[],0
	jmp .L406
.L388:
	call _make_file,[],0
.L406:
	mov d0,a3
	mov (_ST+36),d0
	call _fw_close,[],0
	cmp 0,d0
	beq .L390
	cmp 0,a3
	bne .L391
	mov 14,a3
	jmp .L391
.L390:
	cmp d0,a3
	beq .L387
.L391:
	mov (_ST+8),d0
	cmp 0,d0
	bne .L387
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L387
	mov sp,a0
	add 12,a0
	mov a0,d0
	call _fw_remove,[],0
	jmp .L387
.L398:
	mov 13,a3
.L387:
	clr d0
	call _give_back,[],0
	call _sign_hide,[],0
	cmp 0,a3
	bne .L382
	mov 1,d0
	add d2,d0
	mov d0,(_ST+16)
	mov (_ST+24),d0
	inc d0
	mov d0,(_ST+24)
	jmp .L382
.L394:
	mov 10,a3
	jmp .L382
.L395:
	mov 12,a3
.L382:
	mov a3,d0
	ret [d2,a2,a3],40
	.size	_shoot, .-_shoot
	.section	.text.shot_key,"ax",@progbits
	.global _shot_key
	.type	_shot_key, @function
_shot_key:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov d0,d2
	movbu (1643847153),d3
	movbu d3,(15,sp)
	lsr 24,d0
	cmp 2,d0
	bne .L409
	mov 1024,d0
	call _fw_key,[],0
	cmp 1,d0
	beq .L410
	mov 1,d0
	mov d0,(_ST+8)
.L410:
	mov (_ST+4),d0
	mov d2,d1
	exthu d1
	cmp 0,d0
	beq .L411
	mov (_ST+32),d0
	cmp 2,d0
	bne .L411
	mov d2,d0
	lsr 16,d0
	cmp 512,d0
	bne .L411
	mov (_ST+100),d0
	cmp d1,d0
	beq .L411
	mov 1,d0
	mov d0,(_ST+96)
	mov d1,(16,sp)
	call _give_back,[],0
	mov (16,sp),d1
.L411:
	mov 6,d0
	mov _keys,a3
	jmp .L412
.L415:
	add -1,d0
	beq .L409
	add 8,a3
.L412:
	movhu (a3),d3
	cmp d1,d3
	bne .L415
	movhu (4,a3),d1
	movhu (2,a3),d0
	call _fw_prop,[],0
	exthu d0
	cmp 3265,d0
	beq .L445
.L409:
	clr d0
	jmp .L408
.L445:
	movhu (6,a3),d0
	cmp 0,d0
	beq .L416
	movbu (15,sp),d1
	cmp 17,d1
	bhi .L409
	mov 131094,d0
	lsr d1,d0
	btst 1,d0
	beq .L409
.L416:
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L417
	movbu (15,sp),d3
	cmp 6,d3
	beq .L417
	cmp 17,d3
	bne .L409
.L417:
	lsr 16,d2
	cmp 512,d2
	bne .L418
	mov (_ST+4),d0
	mov (_ST+8),d1
	or d1,d0
	beq .L419
.L418:
	mov 1,d0
	jmp .L408
.L419:
	mov (_ST+12),d0
	cmp 0,d0
	bne .L420
	mov 16384,d0
	call _fw_malloc,[],0
	mov a0,(_ST+12)
	cmp 0,a0
	beq .L418
.L420:
	movhu (a3),d0
	mov d0,(_ST+100)
	mov (_ST),d0
	cmp 0,d0
	ble .L421
	mov 1,d1
	mov d1,(_ST+4)
	call _fw_wake,[],0
	jmp .L418
.L421:
	mov (_ST+68),d0
	cmp 0,d0
	bne .L422
	mov 16384,d0
	call _fw_malloc,[],0
	cmp 0,a0
	beq .L418
	mov a0,(_ST+16)
	mov 6207,d0
	add a0,d0
	and -64,d0
	mov -1073741824,d1
	add d0,d1
	mov d1,(_ST+64)
	mov -1073737728,a0
	add d0,a0
	mov a0,(_ST+68)
	mov 3072,d0
	add a0,d0
	mov d0,(_ST+72)
	mov 4608,d0
	add a0,d0
	mov d0,(_ST+76)
	add 4920,a0
	mov a0,(_ST+84)
.L422:
	mov 1,d0
	mov d0,(_ST+4)
	mov 6144,d1
	mov (_ST+16),d0
	call _fw_task,[],0
	mov d0,(_ST)
	cmp 0,d0
	bgt .L418
	clr d0
	mov d0,(_ST+4)
	jmp .L418
.L408:
	ret [d2,d3,a2,a3],36
	.size	_shot_key, .-_shot_key
	.section	.text.shot_task,"ax",@progbits
	.global _shot_task
	.type	_shot_task, @function
_shot_task:
	movm [d2,a2],(sp)
	add -12,sp
	mov (_ST+84),a1
	clr d0
.L447:
	mov d0,d1
	and 15,d1
	asl2 d1
	mov d1,a0
	mov d0,d1
	lsr 4,d1
	mov (_crc4,a0),a0
	mov a0,d2
	xor d2,d1
	mov d0,d2
	asl2 d2
	mov a1,a2
	add d2,a2
	mov d1,d2
	and 15,d2
	asl2 d2
	mov d2,a0
	lsr 4,d1
	mov (_crc4,a0),a0
	mov a0,d2
	xor d2,d1
	mov d1,(a2)
	inc d0
	cmp 256,d0
	bne .L447
	mov 0,a2
.L448:
	call _shoot,[],0
	mov d0,(_ST+28)
	mov a2,(_ST+4)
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
	.hword	0
	.hword	2
	.hword	0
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
