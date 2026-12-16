# ART quick menu sidebar: rows for every ART image menu option (E140 v1.1, `--border` builds)

Status: implemented, `emulator-only`. Builds on `art_sidebar_scroll.md` (hook sites, `disp_info` layout; its single Border row is replaced by the table below).

## Rows

| Row | Setting | sid | Values | Row icon sel / unsel |
|---|---|---|---|---|
| 0..4 | EV, ART, Grain, Halation, Halo Color | - | unchanged | stock bank |
| 5 | Glow | 890 | Look, Off, Bloom, Bloom+, Clarity | `0x59` / `0x24` |
| 6 | Shadow Tint | 887 | Look, Off, 3 presets (`ui.split_tint_presets`) | `0x5a` / `0x25` |
| 7 | Shadow Amount | 462 | Look, Off, Low, Med, High | `0x1a1` / `0x26` |
| 8 | Highlight Tint | 888 | as Shadow Tint | `0x1a2` / `0x27` |
| 9 | Highlight Amount | 464 | as Shadow Amount | `0x1a3` / `0x28` |
| 10 | Sharpness (only with `--sharp-off`) | 877 | Look, Off, Low, Med, Camera | `0x1a4` / `0x1a0` |
| last | Border | 878 | Off, White +1..+5, Black -1..-5 | `0x56..58` / not visible |

- Same sids as Picture Mode -> ART -> right, so both menus show and change the same setting.
- Row table: `extra_sidebar_rows()` in `feature_art_ux/patch.py` -> 16 B records `{u16 sid, u16 n, u32 labels, u32 icons, u32 0}; icon entries {v_sel, h_sel, h_unsel, v_unsel}`. A new row is one entry there plus its tiles.
- Viewport: rows 0..4 as stock; for row >= 5 the five slots show rows row-4..row, with the selected row in slot 4 (`disp_info+48` = 4).
- None of the sids is in the stock exclusion (`0x61137db4`) or clamp (`0x61137ce8`) lists; every value is selectable on all 16 ART filters (`emulator-only`).
- Touch on the vertical bar moves one row per tap towards the tapped slot, like stock. Rows below the last visible one need the arrow keys or the dial.

## Icons

- Sprite lookup `0x60c50e37(a0 = out, d0 = set, d1 = icon id)`: linear search in the set's `{id, atlas << 16 | rect}` pairs (descriptors `0x60f08364 + 8*set` = `{ptr, count}`, ids < 442), then the rect `{x, y, w, h}` from the atlas table (`0x60f07734 + 8*atlas` = `{ptr, count}`). Sprites are drawn 1:1 from their lower left corner.
- The sidebar is set 5: pairs `0x60f0782c`, 207 entries. Its loader `0x60c4f6a6` loads sets 5, 0 and 9, so Atlas #0 is always there too. No extra graphics memory is used.
- `feature_art_atlas` copies the set-5 map and the Atlas #0 / #2 rect tables to `0x61224000..0x61224a60` (Sec 6 -> Sec 6 ext) and appends 13 sprites in free atlas area: ids `0x1a0..0x1a4` = A2[76..80], `0x1a5..0x1ac` = A0[23..30].
- It also repaints the tiles of stock effects 5..9 (A2[5..9, 57..61], A3[2..6, 22..26]), which no row shows while `LOOKS.BIN` is loaded.
- LOOK / OFF / LOW / MED / HIGH are the Halation option tiles, now without the "HALO" header, shared by all rows with those values. The row icon and the text line name the row.
- Row icons show the current value (rc9, `emulator-only`): each extra row's icon is a 56x48 name card plus a 56x24 value strip drawn over it (composite id `0x8000 | strip << 9 | name id`, split by two hooks at `0x60c50425` / `0x60c50476`), selected and unselected, Border as `B-1..B-5` / `W+1..W+5`. Details: `art_sidebar_values.md`.
- Atlas #0 is also loaded by other screens: it is painted only when looks are already loaded, never triggers an SD load, and only the 8 new rects change.

## Checks (`emulator-only`)

- `verify_border_sidebar_emu.mjs` (11 rows; 12 on the max stack): stock actuator and viewer through all rows and values, stored byte, strip, text line, icons, wrap, touch, no-LOOKS fallback.
- `verify_sidebar_draw_emu.mjs`: stock painter `0x60c501fd` with a sprite logger; all 71 composite ids in all 5 slots give base, card, strip at the right place.
- `verify_art_atlas_emu.mjs`: 41 icon ids + 34 strips through the stock lookup, all painted, all different, nothing else in the atlases changed.
- om-emu does not draw this menu; how it looks needs the camera.
