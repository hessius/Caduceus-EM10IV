/* feature_movie_rate: skip the stock per-ART-filter movie frame-rate divider for active Caduceus looks
 * (port/docs/movie_4k_stutter.md fix 1; emulator-only). Two hooks, each a 5 B jmp from Sec 2 (section-gated):
 *
 *   mr_a  0x60315de6  reader A imgpro_rate_calc: stock `cmp 100,d3; blt 0x60315e50; mov d3,d0`
 *         live: a3 = rec, d3 = picture mode, d2 = 0 (must survive). Movie only (rec+176 == 1).
 *   mr_b  0x6031671f  reader B movie_rate_query: stock `cmp 100,d0; blt 0x60316751; mov sp,a0`
 *         live: a2 = struct, d0 = picture mode, d2 = d3 = 0 (must survive).
 *
 * Active look (core resolve_look returns a0 != 0) -> the "no divider" path (the same one picture modes < 100 take,
 * 0x60315e88 / 0x603167e2); anything else -> the displaced stock instructions and resume. d0/d1/a0/a1 are free at
 * both resumes; resolve_look restores d2,d3,a2,a3 (its own ret [d2,d3,a2,a3],32). MDR is dead on every path.
 * Stock Art Effect != 0 (rec+296 / struct+6) keeps the stock path (its effect passes still run).
 */
    .am33_2
    .text
    .global _start
_start:
    .global mr_a
    .global mr_b

mr_a:
    cmp   100,d3
    blt   a_lt100
    mov   (176,a3),d0                /* rec+176 == 1: movie (stills live view keeps the stock rate) */
    cmp   1,d0
    bne   a_stock
    movbu (296,a3),d0                /* stock Art Effect */
    cmp   0,d0
    bne   a_stock
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    bne   a_active
a_stock:
    mov   sp,a0
    add   40,a0
    mov   d3,d0
    jmp   E140_RA_RESUME
a_lt100:
    jmp   E140_RA_LT100
a_active:
    jmp   E140_RA_ACTIVE

mr_b:
    cmp   100,d0
    blt   b_lt100
    movbu (6,a2),d0                  /* stock Art Effect */
    cmp   0,d0
    bne   b_stock
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    bne   b_active
b_stock:
    movbu (5,a2),d0
    mov   sp,a0
    jmp   E140_RB_RESUME
b_lt100:
    jmp   E140_RB_LT100
b_active:
    jmp   E140_RB_ACTIVE
