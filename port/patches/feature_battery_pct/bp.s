/* feature_battery_pct (port/docs/battery_percent.md section 7). emulator-only / analysis/guess.
 * Symbols from patch.py: BP_ST (state, 0x14 B of fixed RAM), BP_MIN (smallest count taken), BP_LO / BP_N (curve table),
 * ENABLE_BP_RAW (1: show the count instead of the percentage), BP_RESUME, BP_TAP_FN, BP_TAP_RESUME.
 * State: +0 u8 magic (0xB5 = a sample was taken)  +1 u8 ring index  +2 u8 shown percent  +4 u16 median count
 *        +6 u16 average (counts * 16)  +8 u16 ring[5]
 */
    .am33_2
    .text
    .global _start
_start:

/* bp_sample: d0 = 10-bit A/D counts of channel 1, d1 = event byte of the check (0 = periodic).
 * Called with `call` (from bp_tap). Keeps d2, d3, a2, a3; clobbers d0, d1, a0, a1, MDR, flags. */
    .global bp_sample
bp_sample:
    movm [d2,d3,a2,a3],(sp)
    add -12,sp
    cmp 0,d1
    bne s_out
    movbu (0xa2715d00),d1          /* 1 = charger enabled: the voltage is pushed up, do not use it */
    cmp 1,d1
    beq s_out
    cmp BP_MIN,d0
    blt s_out
    cmp 1023,d0
    bgt s_out
    mov BP_ST,a2
    movbu (0,a2),d1
    cmp 0xB5,d1
    beq s_have
    mov BP_ST+8,a0                 /* first sample: fill the ring and the average with it */
    mov 5,d1
s_seed:
    movhu d0,(a0)
    add 2,a0
    add -1,d1
    bne s_seed
    mov d0,d2
    asl 4,d2
    movhu d2,(6,a2)
    clr d2
    movbu d2,(1,a2)
    movbu d2,(2,a2)
s_have:
    movbu (1,a2),d1
    mov d1,d2
    add d2,d2
    mov BP_ST+8,a0
    add d2,a0
    movhu d0,(a0)
    inc d1
    cmp 5,d1
    blt 1f
    clr d1
1:  movbu d1,(1,a2)
    /* median of 5: bubble sort a copy on the stack */
    mov BP_ST+8,a0
    mov sp,a1
    mov 5,d1
s_copy:
    movhu (a0),d0
    movhu d0,(a1)
    add 2,a0
    add 2,a1
    add -1,d1
    bne s_copy
    mov 4,d3
s_pass:
    mov sp,a0
    mov 4,d2
s_cmp:
    movhu (a0),d0
    movhu (2,a0),d1
    cmp d0,d1
    bge 1f
    movhu d1,(a0)
    movhu d0,(2,a0)
1:  add 2,a0
    add -1,d2
    bne s_cmp
    add -1,d3
    bne s_pass
    movhu (4,sp),d0
    movhu d0,(4,a2)
    /* slow average: avg += (median*16 - avg) / 4 */
    movhu (6,a2),d1
    mov d0,d2
    asl 4,d2
    sub d1,d2
    asr 2,d2
    add d2,d1
    movhu d1,(6,a2)
    /* curve: counts -> percent */
    add 8,d1
    asr 4,d1
    sub BP_LO,d1
    mov 1,d0
    cmp 0,d1
    blt s_pct
    asr 1,d1                       /* one table byte per 2 counts */
    mov 100,d0
    cmp BP_N,d1
    bge s_pct
    mov bp_curve,a0
    add d1,a0
    movbu (a0),d0
s_pct:
    /* hysteresis: move only by 2 points or more, or onto an end of the scale */
    movbu (2,a2),d1
    cmp 0,d1
    beq s_take
    cmp 1,d0
    beq s_take
    cmp 100,d0
    beq s_take
    mov d0,d2
    sub d1,d2
    add 1,d2                       /* difference -1..+1 -> 0..2 (unsigned) */
    cmp 2,d2
    bls s_valid
s_take:
    movbu d0,(2,a2)
s_valid:
    mov 0xB5,d0
    movbu d0,(0,a2)                /* last: the display reads it first */
s_out:
    add 12,sp
    ret [d2,d3,a2,a3],16

/* Hook A2 at 0x6017430c (jmp; section 9): the first instruction of the power event notifier, which the stock battery
 * check calls with code 259 right after each sample. Only that caller (both return addresses) is taken. At the site
 * (4,sp) = 0x6005f82b, (8,sp) = 0x6005f718, (18,sp) = u8 sample (10 bit >> 2), (23,sp) = u8 event byte.
 * Keeps d0, d1, a0, a1 (arguments) and d2, d3, a2, a3; replays the displaced call. (0,sp) stays unused: call writes it. */
    .global bp_tap
bp_tap:
    cmp 259,d0
    bne t_replay
    add -20,sp
    mov d0,(4,sp)
    mov d1,(8,sp)
    mov a0,(12,sp)
    mov a1,(16,sp)
    mov (24,sp),d0
    cmp 0x6005f82b,d0
    bne t_out
    mov (28,sp),d0
    cmp 0x6005f718,d0
    bne t_out
    movbu (43,sp),d1               /* event byte */
    movbu (38,sp),d0
    asl 2,d0                       /* back to the 10-bit scale: steps of 4 counts */
    call bp_sample,[],0
t_out:
    mov (4,sp),d0
    mov (8,sp),d1
    mov (12,sp),a0
    mov (16,sp),a1
    add 20,sp
t_replay:
    call BP_TAP_FN,[d2,d3,a2,a3],88
    jmp BP_TAP_RESUME

/* Hook B at 0x60e96c7f (jmp): d0 = result of the stock record call, record at (120,sp) {u8 status, +2 u16 percent,
 * +4 u16 minutes}. Replays `mov d0,d2; mov 0x611ce008,d0`; with a sample it supplies the record and d2 = 0, without one
 * d2 = 1 (the stock "no record" branch: no digits, so no stray "0"). Uses d0, d1 only; keeps d3. */
    .global bp_supply
bp_supply:
    movbu (BP_ST),d1
    cmp 0xB5,d1
    bne b_none
    mov 2,d0
    movbu d0,(120,sp)
    .if ENABLE_BP_RAW
    movhu (BP_ST+4),d0
    cmp 999,d0
    ble 1f
    mov 999,d0
1:
    .else
    movbu (BP_ST+2),d0
    .endif
    movhu d0,(122,sp)
    clr d0
    movhu d0,(124,sp)
    clr d2
    bra b_done
b_none:
    mov 1,d2
b_done:
    mov 0x611ce008,d0
    jmp BP_RESUME

    .global bp_curve
bp_curve:
    BP_CURVE
