# ART quick menu sidebar: show each row's current value (spec, rc9)

Status: research in progress. Camera input (camera-tested, 2026-12-16, rc8): all rows work, but Glow / tints / amounts / Sharpness icons never change and Border shows only WHT/BLK.

## Findings so far (analysis/guess from disassembly unless noted)
- rc8 limit re-checked: separate name+value tiles need 6 rows x 5 values x 2 states + 11 Border = 71 tiles of 56x48; free + reusable area in A0..A3 holds about 41. True limit, for full tiles.
- The slot painter is `0x60c501fd` (a0 = 48 B command, C3D mode 6, Sec 6). It already draws two sprites per slot: base pill (set 9, u16 cmd+16[i], x=0, y=78+68k) then icon (set 5, u16 cmd+6[i], x=17, y=89+68k).
- Icon draw call sites: slot 0 `0x60c50425`, slots 1..4 `0x60c50476`, both 5 B `call 0x60c50eba,[d2,d3,a2],32` (d0=set, d1=id, a0=x float, a1=y float). Origin lower left.
- Blend mode set by the loader 0x60c50cb5: (0x1104, 0x2001) = VG_BLEND_SRC_OVER.

## Candidate design
Composite id 0x8000 | value_idx << 9 | name sprite id in disp_info+52[i]; a stub at both call sites draws the name card (56x48), then a 56x24 value strip at the same (x, y), which lands at the bottom of the card. 34 strips: 12 values x 2 colours + 10 Border. A1 free area x 392..504, y 0..240 (20) + A2 y 480 row (9) + A2 x 416, y 48..192 (6).
Values for unselected rows: 4th u16 of the icon entry (spare today) = v_unsel.

## Rejected
- 71 full tiles: no room. In-place repaint: buffer stays at 0x626548e4[aid], but image ownership/cache after vgCreateImageDataDMP is unknown.

## Done / Next steps / commands
- Next: prove ids pass unmodified disp_info -> 65515 -> 48 B command; size budgets; emulate 0x60c501fd.

## Progress log
- Packet path checked in disassembly: 0x60d59c3a (u32 -> u16), 0x60798174 (memcpy 10 B), 0x602ec30c (movhu copy) -> 48 B command cmd+6. Icon ids are copied as plain u16, no range check. (analysis/guess)
- om-emu prototype (scratch, rc8 recipe + stub): stock 0x60c501fd draws per slot (set 9 base at x 0) then (set 5 icon at x 17); y = 363, 293, 225, 157, 89 for slots 0..4. cmd+4 must not be 4.
- Budgets in rc8: atlas module 3596/4032 B, art_ux 7602/8192 B, icon data 0x61224000..0x61224a60 of 0x61225000.
