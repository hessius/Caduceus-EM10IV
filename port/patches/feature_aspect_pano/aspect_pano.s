/* feature_aspect_pano (#38, --xpan): AF / overlay lookups for the repurposed aspect ids
 * 6 (Panorama, XPan 65:24) and 7 (Wide, 21:9). Placed in the Sec 6 extension; every site is in
 * Section 6 itself (0x60dc..0x60e3), so no section gate is needed (the extension loads with Sec 6).
 *
 * Policy (same as upstream aspect_fix t1, ours re-derived on E140): these lookups only know the
 * stock ids 1,3,2,4,9,10; a miss for 6/7 leaves a field unwritten (AF selector mask pointer /
 * style, the selected-point validity index -> stack garbage into a 48-way jump table) or draws
 * nothing. Panorama/Wide are centred full-width crops, so 16:9 (id 3) geometry is the correct
 * superset: map 6/7 -> 3 for the lookup only (local register / the GetValue out word of the
 * AF selector, which is a local copy).
 *
 *   af_sel <- E140_AF_SEL_SITE (5 B: mov 270,d0; calls (a2))  a1 = sp+24 = GetValue out
 *   ag1    <- E140_AG1_SITE   (5 B: clr d3; mov (228,a3),a0) AF frame display geometry
 *   ag2    <- E140_AG2_SITE   (5 B: same, second list)
 *   mt     <- E140_MT_SITE    (5 B: mov 0,a1; clr d2; mov (52,sp),d0) metering marks
 *   sv     <- E140_SV_SITE    (6 B: mov (8,sp),a1; clr d1; mov (4,a1),d2) selected-point validity
 * Each stub replays the replaced instructions, remaps, and jumps to the resume (flags are dead at
 * every resume: the next compare recomputes them). No absolute stores, no mul/div/setlb.
 */
 .am33_2
 .text
 .global _start
_start:

 .balign 4
af_sel:
 mov 270,d0
 calls (a2)
 mov (24,sp),d0
 cmp 6,d0
 beq 1f
 cmp 7,d0
 bne 2f
1:
 mov 3,d0
 mov d0,(24,sp)
2:
 jmp E140_AF_SEL_RET

ag1:
 clr d3
 mov (228,a3),a0
 cmp 6,a0
 beq 3f
 cmp 7,a0
 bne 4f
3:
 mov 3,a0
4:
 jmp E140_AG1_RET

ag2:
 clr d3
 mov (228,a3),a0
 cmp 6,a0
 beq 5f
 cmp 7,a0
 bne 6f
5:
 mov 3,a0
6:
 jmp E140_AG2_RET

mt:
 mov 0,a1
 clr d2
 mov (52,sp),d0
 cmp 6,d0
 beq 7f
 cmp 7,d0
 bne 8f
7:
 mov 3,d0
8:
 jmp E140_MT_RET

sv:
 mov (8,sp),a1
 clr d1
 mov (4,a1),d2
 cmp 6,d2
 beq 9f
 cmp 7,d2
 bne 10f
9:
 mov 3,d2
10:
 jmp E140_SV_RET

df:                                  # display_frame_convert 0x60baacef: ids 6/7 take the 16:9 case (docs/xpan_af.md)
 cmp 6,d1
 beq 11f
 cmp 7,d1
 bne 12f
11:
 mov 3,d1
12:
 movbu d1,(20,sp)
 movbu d0,(21,sp)
 jmp E140_DF_RET

pano_end:
