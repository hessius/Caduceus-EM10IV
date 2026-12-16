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
 * The stock Add Effect (rec+296 / struct+6) is NOT tested: an active look runs no Add Effect pass in movie, and a left-over
 * stock value in the slot (e.g. 3 = 10 fps) must not hold the divider (port/docs/movie_glow_stutter.md). resolve_look takes
 * no register input (it reads the picture-mode prop itself), so d0 is free at the call in both hooks.
 * No active look (a0 == 0) -> stock path, which still includes the stock Add Effect reduction.
 */
    .am33_2
    .text
    .global _start
_start:
    .global mr_a
    .global mr_b
    .global mr_k

mr_a:
    cmp   100,d3
    blt   a_lt100
    mov   (176,a3),d0                /* rec+176 == 1: movie (stills live view keeps the stock rate) */
    cmp   1,d0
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

/* mr_k  0x60314c39  movie recorder kind pick 0x60314c10: stock `extbu d2; cmp 106,d2; bne 0x60314c42` (d2 = picture mode).
 * Stock pm 106 (Diorama I/II) -> kind 3 (time-lapse: every captured frame output twice). mr_a/mr_b lift the 2 fps capture
 * limit but not that repeat, so an active look in these slots would output fps x 2. An active look therefore takes the
 * normal-movie path 0x60314c42 (kind 1/2); pm 106 without a look = stock (0x60314c3e). Other pm -> 0x60314c42 as stock.
 * extbu d2 is kept (stock clobbers d2 there). d0/d1/a0/a1 are overwritten at both targets; resolve_look restores
 * d2,d3,a2,a3; MDR is dead. Expected side effect: no sound in these slots (analysis/guess). */
mr_k:
    extbu d2
    cmp   106,d2
    bne   k_normal
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    bne   k_normal
    jmp   E140_RK_STOCK
k_normal:
    jmp   E140_RK_NORMAL
