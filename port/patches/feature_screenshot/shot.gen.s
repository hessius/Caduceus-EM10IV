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
	mov (-1677721352),d3
	mov (-1677721348),d2
	mov (-1677721352),d1
	exthu d1
	mov d1,(_ST+56)
	mov (-1677721344),d0
	exthu d0
	mov d0,(_ST+60)
	cmp 720,d1
	bne .L21
	cmp 480,d0
	jmp .L56
.L21:
	cmp 1024,d1
	bne .L22
	cmp 768,d0
.L56:
	bne .L22
	lsr 16,d3
	mov d3,(24,sp)
	lsr 16,d2
	mov d2,(28,sp)
	clr d2
.L40:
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
	movhu (_scale.5,a0),d0
	mov d0,a1
	mov (-1677721600,a1),d1
	btst 1,d1
	beq .L41
	mov (-1677721596,a1),d0
	mov d0,(12,sp)
	jmp .L24
.L41:
	mov 4096,d3
	mov d3,(12,sp)
.L24:
	mov (12,sp),d0
	mov d0,(24,a2)
	btst 16,d1
	beq .L42
	mov (-1677721588,a1),d1
	jmp .L25
.L42:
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
	beq .L57
	btst 511,d1
	bne .L30
.L57:
	inc d2
	jmp .L40
.L30:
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
	bhi .L43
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
.L43:
	mov mdr,d1
.L35:
	mov a1,a3
	add d0,a3
	movbu d1,(-1536,a3)
	inc d0
	cmp 512,d0
	bne .L38
.L33:
	mov (40,a2),d0
	cmp 4096,d0
	bhi .L26
	mov (4,a2),d1
	cmp d1,d0
	bhi .L26
	mov d2,d0
	call _shown,[],0
	mov d0,(a2)
.L26:
	inc d2
	cmp 6,d2
	bne .L40
	mov 1,d0
	jmp .L20
.L22:
	clr d0
.L20:
	ret [d2,d3,a2,a3],48
	.size	_layers, .-_layers
	.section	.text.put_row,"ax",@progbits
	.type	_put_row, @function
_put_row:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov (_ST+68),d2
	mov (_ST+56),d1
	mov 3,d0
	mul d0,d1
	mov d1,(8,sp)
	mov d2,d0
	add d1,d0
	mov d0,(sp)
	mov (_ST+40),d3
	mov d3,(4,sp)
	mov (_ST+44),a1
	mov (_ST+48),d1
	mov (_ST+52),a0
	mov d2,a2
	sub d2,d3
	mov d3,(16,sp)
.L60:
	mov (sp),d0
	cmp a2,d0
	bls .L68
	mov (16,sp),a3
	add a2,a3
	movbu (a2),d0
	movbu d0,(a3)
	add d0,d1
	add d1,a0
	mov a1,d3
	xor d3,d0
	mov d0,d3
	lsr 4,d3
	and 15,d0
	asl2 d0
	mov d0,a3
	mov (_crc4,a3),d0
	xor d3,d0
	mov d0,d3
	lsr 4,d3
	and 15,d0
	asl2 d0
	mov d0,a3
	mov (_crc4,a3),d0
	xor d0,d3
	mov d3,a1
	inc a2
	jmp .L60
.L68:
	cmp d0,d2
	bls .L65
	clr d0
	jmp .L63
.L65:
	mov (8,sp),d0
.L63:
	mov (4,sp),d2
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
	beq .L70
	mov a0,d0
	mov a0,(12,sp)
	call _fw_close,[],0
	mov (12,sp),a0
.L70:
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
	bne .L79
	mov d0,(_ST+16)
	mov 14,d3
	mov 8192,d2
.L78:
	mov (_ST+16),d0
	add d2,d0
	cmp 10000,d0
	bhi .L77
	add -1,d0
	call _exists,[],0
	cmp 0,d0
	beq .L77
	mov (_ST+16),d0
	add d2,d0
	mov d0,(_ST+16)
.L77:
	lsr 1,d2
	add -1,d3
	bne .L78
	mov 1,d0
	mov d0,(_ST+20)
	jmp .L79
.L87:
	call _exists,[],0
	cmp 0,d0
	beq .L80
	mov (_ST+16),d0
	inc d0
	mov d0,(_ST+16)
.L79:
	mov (_ST+16),d0
	cmp 9999,d0
	bls .L87
.L80:
	mov (_ST+16),d0
	ret [d2,d3,a2],24
	.size	_number, .-_number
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
	bls .L99
	call _fw_lock,[],0
	mov d0,(20,sp)
	call _fw_mode,[],0
	mov d0,a3
	jmp .L89
.L99:
	mov 0,a3
	mov a3,(20,sp)
.L89:
	call _fw_flush,[],0
	clr d1
	mov d1,d0
.L90:
	mov (64,sp),d3
	cmp 0,d3
	beq .L103
	mov d2,d3
	lsr 27,d3
	mov d3,(16,sp)
	cmp d1,d3
	beq .L91
	mov d2,d0
	cmp -1006632961,d2
	bls .L101
	call _fw_map,[],0
.L101:
	and -134217728,d0
	cmp -1073741825,d0
	bhi .L91
	add -1073741824,d0
.L91:
	mov d2,d1
	and 134217727,d1
	mov 134217728,a1
	sub d1,a1
	mov (40,a2),a0
	cmp a1,a0
	bls .L94
	mov a1,a0
.L94:
	or d0,d1
	mov d1,(24,sp)
	mov a0,d1
	lsr 2,d1
	asl2 d1
	mov d1,(28,sp)
	clr d1
.L95:
	mov (28,sp),d3
	cmp d1,d3
	beq .L104
	mov (52,sp),a1
	add d1,a1
	mov (24,sp),a0
	add d1,a0
	mov (a0),a0
	mov a0,(a1)
	add 4,d1
	jmp .L95
.L104:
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
	jmp .L90
.L103:
	mov (12,sp),a0
	cmp -1006632960,a0
	bls .L88
	mov a3,d0
	call _fw_mode_set,[],0
	mov (20,sp),d0
	call _fw_unlock,[],0
.L88:
	ret [d2,d3,a2,a3],48
	.size	_lines_in, .-_lines_in
	.section	.text.block_ok,"ax",@progbits
	.type	_block_ok, @function
/* hand-written 2026-12-24 (no compiler at hand), as block_ok() in shot.c: range [ST.base, ST.base + BLOCK_SIZE), pools 1..89 */
_block_ok:
	movm [d2,d3],(sp)
	mov (1643803900),d1
	add -15,d1
	cmp 4,d1
	bhi .L106
.L108:
	clr d0
	jmp .L105
.L106:
	movbu (1643847153),d1
	cmp 6,d1
	beq .L108
	mov (_ST+88),d3
	mov 1616083872,a0
.L110:
	mov (a0),a1
	cmp 0,a1
	beq .L109
	mov (8,a1),d1
	movhu (24,a1),d0
	mov d3,d2
	add 32481280,d2
	cmp d2,d1
	bcc .L109
	mov (12,a1),d2
	mul d0,d2
	add d2,d1
	cmp d3,d1
	bls .L109
	movhu (20,a1),d1
	cmp d1,d0
	bne .L108
.L109:
	add 8,a0
	cmp 1616084584,a0
	bne .L110
	mov 1,d0
.L105:
	ret [d2,d3],8
	.size	_block_ok, .-_block_ok
	.section	.text.direct,"ax",@progbits
	.type	_direct, @function
/* hand-written 2026-12-24, as direct() in shot.c: 1 = movie mode or playback */
_direct:
	mov (1643803900),d1
	add -15,d1
	cmp 4,d1
	bls 1f
	movbu (1643847153),d1
	cmp 6,d1
	beq 1f
	clr d0
	rets
1:	mov 1,d0
	rets
	.size	_direct, .-_direct
	.section	.text.block_fits,"ax",@progbits
	.type	_block_fits, @function
/* hand-written 2026-12-24, as block_fits() in shot.c: pool 0's blocks are >= BLOCK_SIZE, ST.base + BLOCK_SIZE inside pool 0 */
_block_fits:
	mov (1616083864),a0
	cmp 0,a0
	beq 1f
	mov (12,a0),d1
	cmp 32481280,d1
	bcs 1f
	movhu (24,a0),d0
	mul d0,d1
	mov (8,a0),d0
	add d0,d1
	mov (_ST+88),a1
	cmp d0,a1
	bcs 1f
	add 32481280,a1
	cmp a1,d1
	bcs 1f
	mov 1,d0
	rets
1:	clr d0
	rets
	.size	_block_fits, .-_block_fits
	.section	.text.stop,"ax",@progbits
	.type	_stop, @function
_stop:
	add -12,sp
	mov (_ST+8),d0
	cmp 0,d0
	beq .L120
.L122:
	mov 2,d0
	jmp .L119
.L120:
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L122
	mov (_ST+32),d0
	cmp 0,d0
	beq .L119
	call _block_ok,[],0
	add d0,d0
	xor 2,d0
.L119:
	ret [],12
	.size	_stop, .-_stop
	.section	.text.save,"ax",@progbits
	.type	_save, @function
_save:
	movm [d2,d3,a2,a3],(sp)
	add -16,sp
	mov (_ST+40),a3
	mov (_ST+12),d2
	add 63,d2
	and -64,d2
	mov (_ST+88),a2			/* hand edit: ST.base + BLOCK_FILE */
	add 16777216,a2
.L129:
	cmp a3,a2
	bcc .L138
	call _stop,[],0
	cmp 0,d0
	bne .L134
	mov a3,d3
	sub a2,d3
	cmp 16320,d3
	bls .L131
	mov 16320,d3
.L131:
	clr d0
.L132:
	mov a2,a1
	add d0,a1
	mov d0,a0
	add d2,a0
	mov (a1),d1
	mov d1,(a0)
	add 4,d0
	cmp d0,d3
	bhi .L132
	mov (_ST+36),d0
	mov d0,(12,sp)
	mov d3,d1
	mov d2,d0
	call _fw_write,[],0
	cmp d3,d0
	bne .L135
	add d3,a2
	jmp .L129
.L138:
	clr d0
	jmp .L128
.L134:
	mov 2,d0
	jmp .L128
.L135:
	mov 3,d0
.L128:
	ret [d2,d3,a2,a3],32
	.size	_save, .-_save
	.section	.text.draw,"ax",@progbits
	.type	_draw, @function
_draw:
	movm [d2,d3,a2,a3],(sp)
	add -68,sp
	mov 48,d2
	mul d0,d2
	mov (_ST+76),a3
	add d2,a3
	mov (a3),a0
	cmp 0,a0
	beq .L139
	mov (12,a3),a0
	sub a0,d1
	bns .L139
	mov (20,a3),a0
	cmp d1,a0
	ble .L139
	mov (_ST+64),d2
	mov d2,(40,sp)
	mov (_ST+72),a0
	mov a0,(48,sp)
	add 8388605,d0
	asl 9,d0
	mov d0,(52,sp)
	mov (24,a3),d2
	mov d2,(60,sp)
	mov (32,a3),a0
	mov a0,(44,sp)
	mov (8,a3),d2
	mov d2,(32,sp)
	mov (16,a3),d0
	add d0,d2
	mov d2,(64,sp)
	mov (_ST+56),a0
	mov a0,(56,sp)
	mov 3,d0
	mov (32,sp),d2
	mul d2,d0
	mov (_ST+68),a2
	add d0,a2
	mov 1,d0
	mov d0,(16,sp)
	mov (28,a3),d0
	mul d0,d1
	lsr 12,d1
	mov d1,(12,sp)
	mov a3,d1
	mov (40,sp),d0
	call _lines_in,[],0
	mov 256,d3
	mov 2048,d0
.L167:
	mov d0,(36,sp)
	mov (32,sp),d2
	mov (64,sp),a0
	cmp a0,d2
	bge .L139
	mov (56,sp),a0
	mov (32,sp),d2
	cmp d2,a0
	bls .L143
	mov (36,sp),d1
	lsr 12,d1
	mov (44,sp),d2
	cmp 2,d2
	bne .L144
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
	beq .L143
	asl2 d3
	add d3,d3
	movbu (a0),d0
	mov d0,(28,sp)
	movbu (1,a0),d1
	mov d1,(24,sp)
	movbu (2,a0),d0
	jmp .L145
.L144:
	mov (44,sp),d2
	cmp 1,d2
	bne .L146
	asl2 d1
	mov (40,sp),a0
	add d1,a0
	mov (36,a3),d0
	cmp 0,d0
	bne .L156
	movbu (a0),d0
	jmp .L147
.L156:
	mov 255,d0
.L147:
	mov d0,d3
	lsr 7,d3
	add d0,d3
	movbu (1,a0),d0
	movbu (2,a0),d1
	mov d1,(24,sp)
	movbu (3,a0),d2
	mov d2,(28,sp)
	jmp .L145
.L146:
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
	bne .L166
	asl 16,d2
.L166:
	and 16711680,d2
	mov d2,a0
	mov a1,d2
	mov 91881,d0
	mul d0,d2
	add a0,d2
	add 32768,d2
	bns .L157
	cmp 16777215,d2
	bgt .L158
	lsr 16,d2
	jmp .L150
.L157:
	clr d2
	jmp .L150
.L158:
	mov 255,d2
.L150:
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
	bns .L159
	cmp 16777215,d1
	bgt .L160
	lsr 16,d1
	jmp .L151
.L159:
	clr d1
	jmp .L151
.L160:
	mov 255,d1
.L151:
	mov d1,(24,sp)
	mov (20,sp),d1
	mov 116130,d0
	mul d0,d1
	mov d1,d0
	add a0,d0
	add 32768,d0
	bns .L161
	cmp 16777215,d0
	bgt .L162
	lsr 16,d0
	jmp .L145
.L161:
	clr d0
	jmp .L145
.L162:
	mov 255,d0
.L145:
	cmp 256,d3
	bne .L153
	mov (28,sp),d1
	movbu d1,(a2)
	mov (24,sp),d2
	movbu d2,(1,a2)
	movbu d0,(2,a2)
	jmp .L143
.L153:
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
.L143:
	mov (32,sp),d2
	inc d2
	mov d2,(32,sp)
	add 3,a2
	mov (36,sp),d0
	mov (60,sp),d2
	add d2,d0
	jmp .L167
.L139:
	ret [d2,d3,a2,a3],84
	.size	_draw, .-_draw
	.section	.text.copy_all.constprop.0,"ax",@progbits
	.type	_copy_all.constprop.0, @function
_copy_all.constprop.0:
	movm [d2,d3,a2,a3],(sp)
	add -60,sp
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
	mov d0,(48,sp)
	mov (_ST+88),d3			/* hand edit: copy_all(ST.base) */
	mov d3,(40,sp)
	clr d2
.L187:
	mov 48,d0
	mul d2,d0
	mov (_ST+76),a2
	add d0,a2
	mov (a2),d0
	cmp 0,d0
	beq .L171
	mov (40,a2),d0
	mov 8192,d3
	clr d1
	mov d1,mdr
	divu d0,d3
	mov d3,(52,sp)
	cmp 2,d2
	bls .L192
	mov 1,d3
	mov d3,(56,sp)
	jmp .L173
.L192:
	mov 2,a1
	mov a1,(56,sp)
.L173:
	mov 4,d3
	mov d3,(44,sp)
.L186:
	mov d2,d0
	call _shown,[],0
	mov d0,d3
	cmp 2,d2
	bls .L188
.L178:
	mov d2,d0
	call _shown,[],0
	mov d0,a0
	mov d0,(a2)
	cmp 0,d0
	beq .L171
	mov 0,a1
	mov a1,(36,sp)
	mov a1,a3
	jmp .L177
.L188:
	mov 60,a3
.L175:
	mov d2,d0
	call _shown,[],0
	cmp d0,d3
	bne .L178
	mov 1,d0
	call _fw_sleep,[],0
	add -1,a3
	bne .L175
	jmp .L178
.L204:
	mov d2,d0
	mov a0,(32,sp)
	call _shown,[],0
	mov (32,sp),a0
	cmp a0,d0
	beq .L183
	mov d2,d0
	call _shown,[],0
	mov d0,a0
	mov (36,sp),a1
	inc a1
	mov a1,(36,sp)
.L183:
	mov (20,sp),d3
	add d3,a3
.L177:
	mov (44,a2),d3
	cmp a3,d3
	bls .L203
	sub a3,d3
	mov d3,(20,sp)
	mov (52,sp),d0
	cmp d0,d3
	bls .L180
	mov d0,(20,sp)
.L180:
	mov (20,sp),d3
	mov d3,(16,sp)
	mov a3,(12,sp)
	mov a2,d1
	mov (48,sp),d0
	mov a0,(32,sp)
	call _lines_in,[],0
	clr d0
	mov (32,sp),a0
.L181:
	mov (40,a2),d1
	mov d1,(24,sp)
	mov (20,sp),d3
	mul d3,d1
	cmp d1,d0
	bcc .L204
	mov (48,sp),a1
	add d0,a1
	mov a1,(28,sp)
	mov (24,sp),d1
	mov a3,d3
	mul d3,d1
	mov d1,(24,sp)
	mov (40,sp),a1
	add a1,d1
	mov (28,sp),a1
	mov (a1),a1
	mov a1,d3
	mov d0,a1
	add d1,a1
	mov d3,(a1)
	add 4,d0
	jmp .L181
.L203:
	mov (36,sp),a1
	mov (56,sp),d0
	cmp d0,a1
	bcs .L185
	mov (44,sp),a1
	add -1,a1
	mov a1,(44,sp)
	bne .L186
.L185:
	mov (a2),d0
	cmp 0,d0
	beq .L171
	mov (40,sp),a1
	mov a1,(a2)
	mov (40,a2),d0
	mov d0,(4,a2)
	mul d3,d0
	add d0,a1
	mov a1,(40,sp)
.L171:
	inc d2
	cmp 6,d2
	bne .L187
	ret [d2,d3,a2,a3],76
	.size	_copy_all.constprop.0, .-_copy_all.constprop.0
	.section	.text.send,"ax",@progbits
	.type	_send, @function
_send:
	movm [d2,d3],(sp)
	add -16,sp
	mov (_ST+32),d3
	cmp 0,d3
	bne .L208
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
	beq .L207
	mov d3,a0
.L207:
	mov a0,d0
	jmp .L205
.L208:
	mov 1,d0
.L205:
	ret [d2,d3],24
	.size	_send, .-_send
	.section	.text.head,"ax",@progbits
	.type	_head, @function
_head:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	clr d2
.L211:
	mov d2,a0
	movbu (_sig.2,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L211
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
	mov 422,d0			/* hand edit: 46 words in the comment */
	call _put32,[],0
	mov d2,(_ST+44)
	mov 1950701684,d0
	call _put32,[],0
	clr d2
.L212:
	mov d2,a0
	movbu (_key.1,a0),d0
	call _put,[],0
	inc d2
	cmp 8,d2
	bne .L212
	mov _regs.0,a2
	mov 0,a3
.L213:
	clr d3
.L220:
	movhu (2,a2),d0
	cmp d3,d0
	bls .L226
	cmp 9,a3
	bcc .L214			/* hand edit: entries 9, 10 are of ST */
	movhu (a2),d0
	add -1677721600,d0
	jmp .L215
.L214:
	movhu (a2),d0
	mov _ST,d1
	add d1,d0
.L215:
	mov d3,d1
	asl2 d1
	mov d0,a0
	add d1,a0
	mov (a0),a0
	mov d2,d1
.L217:
	mov a0,d0
	lsr 28,d0
	mov d0,a1
	cmp 9,d0
	bhi .L221
	mov 48,d0
	jmp .L216
.L221:
	mov 87,d0
.L216:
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
	bne .L217
	mov 32,d0
	call _put,[],0
	inc d3
	jmp .L220
.L226:
	inc a3
	inc4 a2
	cmp 11,a3
	bne .L213
	call _chunk_end,[],0
	ret [d2,d3,a2,a3],36
	.size	_head, .-_head
	.section	.text.make_file,"ax",@progbits
	.type	_make_file, @function
_make_file:
	movm [d2,d3,a2,a3],(sp)
	add -20,sp
	mov (_ST+56),d2
	mov (_ST+32),d0
	cmp 0,d0
	bne .L243
	mov (_ST+12),d0
	add 63,d0
	and -64,d0
	jmp .L228
.L243:
	mov (_ST+88),d0			/* hand edit: ST.base + BLOCK_FILE */
	add 16777216,d0
.L228:
	mov d0,(_ST+40)
	call _head,[],0
	call _send,[],0
	cmp 0,d0
	beq .L244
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
.L230:
	mov (_ST+60),d3
	cmp d2,d3
	bls .L251
	call _stop,[],0
	cmp 0,d0
	bne .L245
	sub d2,d3
	cmp a3,d3
	bls .L231
	mov a3,d3
.L231:
	mov (16,sp),d0
	mul d3,d0
	mov d0,a2
	cmp 0,d2
	beq .L246
	mov 5,d0
	jmp .L232
.L246:
	mov 7,d0
.L232:
	add d2,d3
	mov d3,(12,sp)
	mov 1,d1
	mov (_ST+60),a0
	cmp d3,a0
	beq .L233
	clr d1
.L233:
	asl2 d1
	add a2,d1
	add d1,d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229209940,d0
	call _put32,[],0
	cmp 0,d2
	bne .L234
	mov 120,d0
	call _put,[],0
	mov 1,d0
	call _put,[],0
.L234:
	mov 1,d0
	mov (_ST+60),d1
	mov (12,sp),d3
	cmp d3,d1
	beq .L235
	clr d0
.L235:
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
.L236:
	mov (12,sp),a0
	cmp d2,a0
	beq .L252
	clr d0
.L239:
	mov (_ST+56),d1
	mov 3,d3
	mul d3,d1
	cmp d0,d1
	bls .L253
	mov (_ST+68),a0
	add d0,a0
	clr d1
	movbu d1,(a0)
	inc d0
	jmp .L239
.L253:
	mov 0,a2
.L238:
	mov d2,d1
	movbu (_order.3,a2),d0
	call _draw,[],0
	inc a2
	cmp 6,a2
	bne .L238
	clr d0
	call _put,[],0
	mov (_ST+52),d0
	mov (_ST+48),d1
	add d1,d0
	mov d0,(_ST+52)
	call _put_row,[],0
	inc d2
	jmp .L236
.L252:
	mov (_ST+60),d0
	cmp d2,d0
	bne .L240
	mov (_ST+52),d0
	asl 16,d0
	mov (_ST+48),d1
	or d1,d0
	call _put32,[],0
.L240:
	call _chunk_end,[],0
	mov (_ST+60),d0
	cmp d2,d0
	bne .L241
	clr d0
	call _put32,[],0
	mov -1,d0
	mov d0,(_ST+44)
	mov 1229278788,d0
	call _put32,[],0
	call _chunk_end,[],0
.L241:
	call _send,[],0
	cmp 0,d0
	beq .L248
	mov 1,d0
	call _fw_sleep,[],0
	jmp .L230
.L251:
	clr d0
	jmp .L227
.L244:
	mov 1,d0
	jmp .L227
.L245:
	mov 2,d0
	jmp .L227
.L248:
	mov 3,d0
.L227:
	ret [d2,d3,a2,a3],36
	.size	_make_file, .-_make_file
	.section	.text.shoot,"ax",@progbits
	.type	_shoot, @function
_shoot:
	movm [d2,a2,a3],(sp)
	add -32,sp
	clr d0
	movhu d0,(14,sp)
	call _fw_flush,[],0
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L268
	call _number,[],0
	mov d0,d2
	cmp 9999,d0
	bhi .L269
	call _layers,[],0
	cmp 0,d0
	beq .L270
	mov d2,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _path_of,[],0
	clr d0				/* hand edit 2026-12-24: any block of pool 0, checked; none: 15 */
	mov d0,(_ST+32)
	mov d0,(_ST+88)
	call _direct,[],0
	cmp 0,d0
	bne .L256
	mov sp,a0
	add 14,a0
	mov a0,d0
	call _fw_block_get,[],0
	cmp 0,d0
	bne .L257
	movhu (14,sp),d0
	call _fw_block_at,[],0
	mov d0,(_ST+88)
	call _block_fits,[],0
	cmp 0,d0
	beq .L258
	call _block_ok,[],0
	cmp 0,d0
	beq .L258
	mov 1,d0
	mov d0,(_ST+32)
	jmp .L259
.L258:
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L257:
	mov 15,a3
	jmp .L254
.L259:
	call _copy_all.constprop.0,[],0
	call _make_file,[],0
	mov d0,a3
	cmp 0,d0
	bne .L260
.L256:
	mov _wr,d1
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_open,[],0
	mov a0,(_ST+36)
	cmp 0,a0
	beq .L271
	mov (_ST+32),d0
	cmp 0,d0
	beq .L261
	call _save,[],0
	jmp .L288
.L261:
	call _make_file,[],0
.L288:
	mov d0,a3
	mov (_ST+36),d0
	call _fw_close,[],0
	cmp 0,d0
	beq .L263
	cmp 0,a3
	bne .L264
	mov 14,a3
	jmp .L264
.L263:
	cmp d0,a3
	beq .L260
.L264:
	mov (_ST+8),d0
	cmp 0,d0
	bne .L260
	call _fw_mounted,[],0
	cmp 0,d0
	beq .L260
	mov sp,a0
	add 16,a0
	mov a0,d0
	call _fw_remove,[],0
	jmp .L260
.L271:
	mov 13,a3
.L260:
	mov (_ST+32),d0
	cmp 0,d0
	beq .L266
	movhu (14,sp),d0
	call _fw_block_free,[],0
.L266:
	cmp 0,a3
	bne .L254
	inc d2
	mov d2,(_ST+16)
	mov (_ST+24),d0
	inc d0
	mov d0,(_ST+24)
	jmp .L254
.L268:
	mov 10,a3
	jmp .L254
.L269:
	mov 11,a3
	jmp .L254
.L270:
	mov 12,a3
.L254:
	mov a3,d0
	ret [d2,a2,a3],44
	.size	_shoot, .-_shoot
	.section	.text.shot_key,"ax",@progbits
	.global _shot_key
	.type	_shot_key, @function
_shot_key:
	movm [d2,d3,a2],(sp)
	add -20,sp
	mov d0,d2
	movbu (1643847153),d0
	mov d0,(12,sp)
	mov d2,d0
	lsr 24,d0
	cmp 2,d0
	bne .L291
	mov 1024,d0
	call _fw_key,[],0
	mov (SH_STP),a2
	mov 0,d1
	cmp 1,d0
	beq .L320
	mov 1,d1
.L320:
	mov d1,(16,sp)
	cmp 0,d1
	beq .L292
	mov (4,a2),d0
	cmp 0,d0
	beq .L292
	mov d1,(8,a2)
.L292:
	mov d2,d1
	exthu d1
	mov 4,d0
	mov _keys,a0
	jmp .L293
.L296:
	add -1,d0
	beq .L291
	add 6,a0
.L293:
	movhu (a0),d3
	cmp d1,d3
	bne .L296
	movhu (4,a0),d1
	movhu (2,a0),d0
	call _fw_prop,[],0
	exthu d0
	cmp 3265,d0
	beq .L316
.L291:
	clr d0
	jmp .L290
.L316:
	mov d2,d0
	lsr 16,d0
	cmp 512,d0
	bne .L321
	mov (80,a2),d0
	inc d0
	mov d0,(80,a2)
.L321:
	mov (1643803900),d0
	add -15,d0
	cmp 4,d0
	bhi .L297
	mov (12,sp),d0
	extbu d0
	cmp 6,d0
	beq .L297
	cmp 17,d0
	beq .L297
	lsr 16,d2
	cmp 512,d2
	bne .L291
	mov 1,d0
	mov d0,(84,a2)
	jmp .L291
.L297:
	lsr 16,d2
	cmp 512,d2
	bne .L298
	mov 2,d1
	mov (4,a2),d0
	cmp 0,d0
	bne .L322
	mov 3,d1
	mov (16,sp),d0
	cmp 0,d0
	bne .L322
	mov d0,(8,a2)
	mov (12,a2),d0
	cmp 0,d0
	bne .L300
	mov 16384,d0
	call _fw_malloc,[],0
	mov a0,(12,a2)
	mov 4,d1
	cmp 0,a0
	beq .L322
.L300:
	mov 0,d0
	mov d0,(84,a2)
	mov (a2),d0
	cmp 0,d0
	ble .L301
	mov 1,d1
	mov d1,(4,a2)
	call _fw_wake,[],0
	jmp .L298
.L301:
	mov (68,a2),d0
	cmp 0,d0
	bne .L302
	mov 16384,d0
	call _fw_malloc,[],0
	mov 5,d1
	cmp 0,a0
	beq .L322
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
.L302:
	mov 1,d0
	mov d0,(4,a2)
	mov 6144,d1
	mov (16,a2),d0
	call _fw_task,[],0
	mov d0,(a2)
	cmp 0,d0
	bgt .L298
	clr d0
	mov d0,(4,a2)
	mov 6,d1
.L322:
	mov d1,(84,a2)
.L298:
	mov 1,d0
.L290:
	ret [d2,d3,a2],32
	.size	_shot_key, .-_shot_key
	.section	.text.shot_task,"ax",@progbits
	.global _shot_task
	.type	_shot_task, @function
_shot_task:
	movm [d2],(sp)
	add -12,sp
	clr d2
.L318:
	call _shoot,[],0
	mov d0,(_ST+28)
	mov d2,(_ST+4)
	mov -1,d0
	call _fw_wait,[],0
	jmp .L318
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
	.align 1
	.type	_scale.5, @object
	.size	_scale.5, 12
_scale.5:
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
