# ART quick menu sidebar: show each row's current value (spec, rc9)

Status: research in progress. Camera input (camera-tested, 2026-12-16, rc8): all rows work, but Glow / tints / amounts / Sharpness icons never change and Border shows only WHT/BLK.

## Findings so far
- Separate name+value tiles need 6 rows x 5 values x 2 states + 11 Border = 71 tiles of 56x48. Free + reusable area in A0..A3 holds about 38-41 (analysis). So they do not all fit.

## Done / Next steps / commands
- Done: read rc8 tables, atlas rect map.
- Next: how the slot sprites are drawn (callers of c3d_find_sprite 0x60c50749, 0x60c50864, 0x60c50ec4, 0x60c50f17), usSettingIconBaseID, two sprites per slot.
