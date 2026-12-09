# Known Issues (open)

## 1. Full 12-hue on-camera tint not available (5-value presets shipped instead)
- **Status:** RESOLVED with a limitation. The on-camera split-tone sliders now use four
  free **5-value "slider" sids** (462/887/888/464 — standard setter, verified storage),
  with Tint = Look/Off + 3 hue presets and Amount = Look/Off/Low/Med/High.
- **Limitation:** the 12-hue wheel is not reachable because the firmware's "slider"
  setting type (w4=0x0100) only exists as 5-value lists; 14-value sids are "mode"/"list"/
  "shift" types with different setters, and there are no free settings-table records to
  register a fresh 14-value slider.
- **Workaround:** the 3 tint presets are build-configurable via
  `port/config/e140.json` -> `ui.split_tint_presets` (default `[1,10,6]` = Orange, Green,
  Blue; 0=Yellow .. 11=Yellow-green). Full hue selection remains available in
  LOOKS.BIN / Control Panel.

## 2. ART sidebar limited to 5 rows
- **Symptom:** the 9-row sidebar experiment rendered 5 visible rows + 4 invisible rows.
- **Root cause:** `Art_Select_Menu_Viewer` is a fixed 5-row layout (row descriptors at
  1820..1836). Reverted to 5 rows (commit 8552638). Revisit if a scrollable/9-row viewer
  layout is ever reverse-engineered.

## 3. Boot-time "Art Effect" frame on the first ART slot (Bonus 1)
- **Symptom:** booting into Kodak Chrome (1.1) shows a stale stock "Add Effect" frame
  (2nd ART dial); switching away and back clears it. No other film sim affected.
- **Root cause:** a per-filter stock "Add Effect" selector with a persisted value;
  selector sid/DSE key not yet located. Cosmetic.
