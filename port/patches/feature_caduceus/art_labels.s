/* ============================================================================
 * Caduceus OM-D E-M10 Mark IV (E140 v1.1) — 31-Slot ART Filter Labels & Badges
 * Rewrites ART1..ART16 (+ I/II/III variations, slots 0..30) across:
 *   - kind == 4 UI labels (picker/SCP + Shooting Menu 1 Picture Mode):
 *       replaces text with LOOKS.BIN ASCII look name (<= 15 chars, kind = 5)
 *   - kind == 3 UI icon badges (50x38, 64x48, 44x32):
 *       replaces icon with 2-letter uppercase initials (e.g. "PW", "CC")
 *       (not when patch.py sets ICON_TILES: feature_art_ux then draws these icons as look tiles,
 *       so the labels must stay icons)
 * whenever slot < n and non-empty ASCII name exists at looks_ptr+112+(slot<<6).
 *
 * Hooked sites (both copy kind + id into label before checking kind == 1):
 *   - hookA @ 0x60deaf1e in label_by_value (0x60deaeca, frame [d2,d3,a2,a3],24)
 *   - hookB @ 0x60deaf9b in label_from_src (0x60deaf74, frame [d2,a2,a3],20)
 *
 * Placement: Proven Section 9 FF tail (0x6143a1f0 .. <0x6143a7e0, 1,520 B max).
 * STRICT ABI: Uses ONLY d0, d1, a0, a1 (Builder B does NOT save d3!).
 *             Zero stack usage, zero calls, zero setlb/Lcc, zero clr aN.
 * ============================================================================ */
    .am33_2
    .text
    .ifndef ICON_TILES
    .set  ICON_TILES,0
    .endif
    .global _start
    .global hookA
    .global hookB
    .global art_tables
    .global picker_str_ids
    .global menu_str_ids
    .global str_ids_end
    .global icon50_ids
    .global icon64_ids
    .global icon44_ids
    .global icon_ids_end

_start:

    .macro HOOK p, ret_x, t1_x, next_x
hook\p:
    movhu (a3),d0
    cmp   4,d0
    beq   k4_\p
    .if ICON_TILES == 0
    cmp   3,d0
    beq   k3_\p
    .endif
    bra   rep\p                  /* non-kind-3/4: replay stock without touching d1/a0/a1 */

k4_\p:
    mov   picker_str_ids,a0
    mov   str_ids_end,a1
    movhu (4,a3),d1              /* d1 = label str_id */
sk4_\p:
    movhu (a0),d0
    cmp   d1,d0
    beq   hk4_\p
    add   2,a0
    cmp   a1,a0
    bne   sk4_\p
    bra   rpa\p
hk4_\p:
    mov   a0,d1
    mov   picker_str_ids,d0
    sub   d0,d1
    lsr   1,d1                   /* d1 = index 0..61 */
    cmp   31,d1
    blt   chk\p
    add   -31,d1
    bra   chk\p

k3_\p:
    mov   icon50_ids,a0
    mov   icon_ids_end,a1
    movhu (2,a3),d1              /* d1 = icon rid */
sk3_\p:
    movhu (a0),d0
    cmp   d1,d0
    beq   hk3_\p
    add   2,a0
    cmp   a1,a0
    bne   sk3_\p
    bra   rpa\p
hk3_\p:
    mov   a0,d1
    mov   icon50_ids,d0
    sub   d0,d1
    lsr   1,d1                   /* d1 = index 0..92 */
mod\p:
    cmp   31,d1
    blt   chk\p
    add   -31,d1
    bra   mod\p

chk\p:
    /* Validate heap state P via handle @ E140_P_HANDLE; d1 = slot (0..30) */
    movhu (E140_P_HANDLE),d0
    cmp   0,d0
    beq   rpa\p
    asl   7,d0
    mov   d0,a0
    add   E140_P_BASE,a0         /* a0 = P */
    mov   E140_P_POOL1_LO,a1
    cmp   a1,a0
    bcs   rpa\p
    mov   E140_P_POOL1_HI,a1
    cmp   a1,a0
    bcc   rpa\p
    mov   (0,a0),d0
    cmp   E140_P_MAGIC,d0
    bne   rpa\p
    movhu (4,a0),d0
    asl   7,d0
    add   E140_P_BASE,d0
    mov   d0,a1
    cmp   a0,a1
    bne   rpa\p                  /* P_HCOPY mismatch */

    mov   (8,a0),a1              /* a1 = looks_ptr */
    cmp   0,a1
    beq   rpa\p
    movhu (12,a0),d0             /* n = looks_meta & 0xffff */
    cmp   1,d0
    blt   rpa\p
    cmp   32,d0
    bgt   rpa\p
    cmp   d0,d1
    bcc   rpa\p                  /* unsigned slot >= n -> stock fallback */

    /* ASCII name ptr a0 = looks_ptr + 112 + (slot << 6) */
    mov   d1,d0
    asl   6,d0
    mov   a1,a0
    add   d0,a0
    add   112,a0
    movbu (a0),d0
    cmp   0,d0
    beq   rpa\p                  /* empty name -> stock fallback */

    /* Clear text[0..32] (33 UTF-16 halfwords) while preserving orig kind at (a3) */
    mov   a3,a1
    add   8,a1
    mov   33,d1
    clr   d0
clr\p:
    movhu d0,(a1)
    add   2,a1
    add   -1,d1
    bne   clr\p

    movhu (a3),d1                /* d1 = orig kind (3 or 4) */
    mov   5,d0
    movhu d0,(a3)                /* kind = 5 inline UTF-16 */
    mov   a3,a1
    add   8,a1
    cmp   3,d1
    beq   inits\p

    /* kind == 4 -> copy up to 15 ASCII chars of look name */
    clr   d1
cp\p:
    movbu (a0),d0
    cmp   0,d0
    beq   end\p
    extb  d0
    movhu d0,(a1)
    inc   a0
    add   2,a1
    inc   d1
    cmp   15,d1
    bne   cp\p
end\p:
    mov   d1,d0                  /* return UTF-16 character count */
    jmp   \ret_x

inits\p:
    /* kind == 3 -> clear (2,a3) id2, emit 1-2 uppercase initials at text[0..1] */
    clr   d0
    movhu d0,(2,a3)
    movbu (a0),d0                /* ch0 (verified non-zero) */
    cmp   97,d0
    blt   1f
    cmp   122,d0
    bgt   1f
    add   -32,d0
1:
    extb  d0
    movhu d0,(a1)
    inc   a0
    movbu (a0),d0
    cmp   0,d0
    bne   2f
    mov   1,d0
    jmp   \ret_x
2:
    /* Tentative second char = upper(name[1]) */
    cmp   97,d0
    blt   3f
    cmp   122,d0
    bgt   3f
    add   -32,d0
3:
    extb  d0
    movhu d0,(2,a1)
    mov   14,d1
sps\p:
    movbu (a0),d0
    cmp   0,d0
    beq   spd\p
    cmp   32,d0
    bne   spn\p
spk\p:
    inc   a0
    add   -1,d1
    beq   spd\p
    movbu (a0),d0
    cmp   0,d0
    beq   spd\p
    cmp   32,d0
    beq   spk\p
    cmp   97,d0
    blt   4f
    cmp   122,d0
    bgt   4f
    add   -32,d0
4:
    extb  d0
    movhu d0,(2,a1)
    bra   sp2\p
spn\p:
    inc   a0
    add   -1,d1
    bne   sps\p
spd\p:
    /* If name[1] was space and no word 2 followed, trim trailing space to len=1 */
    movhu (2,a1),d0
    cmp   32,d0
    bne   sp2\p
    clr   d0
    movhu d0,(2,a1)
    mov   1,d0
    jmp   \ret_x
sp2\p:
    mov   2,d0
    jmp   \ret_x

rpa\p:
    mov   (4,sp),a0              /* restore a0 as stock */
rep\p:
    movhu (a3),d0                /* displaced 6 stock bytes */
    cmp   1,d0
    bne   nx\p
    jmp   \t1_x
nx\p:
    jmp   \next_x
    .endm

    HOOK A, E140_LBL_A_RET, E140_LBL_A_T1, E140_LBL_A_NEXT
    HOOK B, E140_LBL_B_RET, E140_LBL_B_T1, E140_LBL_B_NEXT

    .balign 2
art_tables:
picker_str_ids:
    /* 31 slots (0..30) in ART picker / SCP / Live Control (0x6114d7cc) */
    .hword 0x0a75, 0x0a76, 0x0044, 0x0a77, 0x0a78, 0x0041, 0x0a79, 0x0a7a
    .hword 0x0a7b, 0x0a7c, 0x0a7d, 0x0a7e, 0x0a7f, 0x0a80, 0x0a81, 0x003f
    .hword 0x0a82, 0x0a83, 0x0a84, 0x0a85, 0x0a86, 0x0a87, 0x0a88, 0x0a89
    .hword 0x0a8a, 0x0a8b, 0x0a8c, 0x0a8d, 0x0d25, 0x0d26, 0x0d66
menu_str_ids:
    /* 31 slots (0..30) in Shooting Menu 1 -> Picture Mode (0x611ac884) */
    .hword 0x0a98, 0x0a99, 0x0a8f, 0x0a9a, 0x0a9b, 0x04c9, 0x0a9c, 0x0a9d
    .hword 0x0a9e, 0x0a9f, 0x0aa0, 0x0aa1, 0x0aa2, 0x0aa3, 0x0aa4, 0x0a92
    .hword 0x0aa5, 0x0aa6, 0x0aa7, 0x0aa8, 0x0aa9, 0x0aaa, 0x0aab, 0x0aac
    .hword 0x0aad, 0x0aae, 0x0aaf, 0x0ab0, 0x0d28, 0x0d29, 0x0d67
str_ids_end:

icon50_ids:
    /* 31 slots (0..30) 50x38 ART badges (0x6114cb18) */
    .hword 0x110f, 0x1110, 0x1111, 0x1112, 0x1113, 0x1114, 0x1115, 0x1116
    .hword 0x1117, 0x1118, 0x1119, 0x111a, 0x111b, 0x111c, 0x111d, 0x111e
    .hword 0x111f, 0x1120, 0x1121, 0x1122, 0x1123, 0x1124, 0x1125, 0x1126
    .hword 0x1127, 0x1128, 0x1129, 0x112a, 0x1c2a, 0x1c2c, 0x1cc2
icon64_ids:
    /* 31 slots (0..30) 64x48 ART badges (0x6114d0f4) */
    .hword 0x1130, 0x1131, 0x1132, 0x1133, 0x1134, 0x1135, 0x1136, 0x1137
    .hword 0x1138, 0x1139, 0x113a, 0x113b, 0x113c, 0x113d, 0x113e, 0x113f
    .hword 0x1140, 0x1141, 0x1142, 0x1143, 0x1144, 0x1145, 0x1146, 0x1147
    .hword 0x1148, 0x1149, 0x114a, 0x114b, 0x1c27, 0x1c28, 0x1cca
icon44_ids:
    /* 31 slots (0..30) 44x32 ART badges (0x6115f1f4) */
    .hword 0x11bb, 0x11bc, 0x11d3, 0x11bd, 0x11be, 0x11d5, 0x11bf, 0x11c0
    .hword 0x11c1, 0x11c2, 0x11c3, 0x11c4, 0x11c5, 0x11c6, 0x11c7, 0x11da
    .hword 0x11c8, 0x11c9, 0x11ca, 0x11cb, 0x11cc, 0x11cd, 0x11ce, 0x11cf
    .hword 0x11d0, 0x11d1, 0x11e0, 0x11e1, 0x1c56, 0x1c57, 0x1cbf
icon_ids_end:
    .balign 4
