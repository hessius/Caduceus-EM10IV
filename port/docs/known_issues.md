# Known Issues (open)

## 1. On-camera split-tone sliders don't stick (blocked on firmware setting type)
- **Symptom:** Menu -> Picture Mode -> right shows the 4 split rows, but they display
  stock "shift" defaults ("Yellow"/"Orange-red"/blank) and changing them neither
  updates the row nor bends the image. Built-in LOOKS.BIN split DOES work.
- **Root cause:** the split sliders reuse sids 891/892/893, which are the camera's
  stock Highlight/Shadow/Midtone **shift** settings (30-value signed lists, w4=0x0401,
  non-zero defaults, a shift setter). The DSE keys (0xf609/0xf619/0xf629) point at the
  right storage, but the sid semantics are wrong, so the menu can't read/write them as
  a 14-value Look/Off+hue list.
- **Finding:** the firmware's "slider" setting type (w4=0x0100, used by Grain 461 /
  Halation 463 / Halo Color 889) only exists with **5-value** lists. 14-value sids are
  "mode"/"list"/"shift" types (w4=0x0301/0x0500/0x0401) with different setters. There
  are **no free settings-table records** to register fresh 14-value sids.
- **Plan:** either (a) accept a 5-value on-camera tint preset (Look/Off/Warm/Neutral/
  Cool) using free 5-value sids (128/129/202/203/209/210/462/464/887/888/890), or
  (b) keep split-tone as LOOKS.BIN + Control Panel only and drop the on-camera sliders.

## 2. ART sidebar limited to 5 rows
- **Symptom:** the 9-row sidebar experiment rendered 5 visible rows + 4 invisible rows.
- **Root cause:** `Art_Select_Menu_Viewer` is a fixed 5-row layout (row descriptors at
  1820..1836). Reverted to 5 rows (commit 8552638). Revisit if a scrollable/9-row
  viewer layout is ever reverse-engineered.

## 3. Boot-time "Art Effect" frame on the first ART slot (Bonus 1)
- **Symptom:** booting into Kodak Chrome (1.1) shows a stale stock "Add Effect" frame
  (2nd ART dial); switching away and back clears it. No other film sim affected.
- **Root cause:** a per-filter stock "Add Effect" selector with a persisted value;
  selector sid/DSE key not yet located. Cosmetic.
