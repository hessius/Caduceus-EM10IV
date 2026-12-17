# ART Quick Menu Sidebar (`0x13c3`) — 6th Item Virtual Scroll for Photo Borders (`E140` v1.1)

> **Superseded for rows 5..:** the code now has a row table with up to 12 rows, see `art_sidebar_rows.md`. Hook sites and layouts here are still right.

**Status:** Reverse-engineering specification complete (`analysis/guess` static disassembly on E140 v1.1; existing 5-row sidebar hooks `camera-tested` / `emulator-only`, `sid 878` Border storage & validator `emulator-only` via `verify_border_emu.mjs`). Ready for implementation on `.worktrees/photo-borders` (`feat/144-photo-borders`).

**Goal:** Expose **Border** (`sid 878`, `0xF5F1[11]`, 11 values `0..10` = `Off`, `White +1..+5`, `Black -1..-5`, per `port/docs/photo_borders.md` §3.3) as a **6th row (Row 5)** in E140's Live-View ART Quick Menu left-hand sidebar (`0x13c3`), while keeping all 5 physical UI widgets, `disp_info` ID `201` (176 B), the `65515` (`0xffeb`) graphics packet, and the TruePic VIII OSD draw command 100% stock.

**Headline properties:**
- **Design:** **Option A — Stateless Virtual Vertical Scrolling** (`scroll_top = (logical_row == 5) ? 1 : 0`).
- **RAM workspace:** **0 bytes** (no `P` block byte, no open/close reset hook, zero desync risk).
- **Early-section hooks:** **0** (every hook site is in **Section 6**, `0x60d5a0bf..0x60de29ae`; 0 section-load gates).
- **Fallback:** 100% stock when `LOOKS.BIN` is absent or `feature_border` (`--border`) is not enabled; Art Bracketing (`sid 280 == 3`) stays clamped to 2 rows.

---

## 1. Complete E140 v1.1 ART Sidebar Architecture (`analysis/guess`)

### 1.1 Object Graph & Lifecycle

| Component | E140 Address / Size | Section | Role |
|---|---|---|---|
| `Art_Select_Menu_Actuator` ctor / dtor | `0x60d5d880` (`220 B`) / `0x60d5d986` | Sec 6 | Owns `models[0]` (`+116` = vertical `0x13c3`) and `models[1]` (`+120` = active row's horizontal list). Vtable `0x60fbd798`. |
| Actuator event dispatcher | `0x60d5e098` (hash `0x60fbd698..0x60fbd798`) | Sec 6 | Routes UP/DOWN/LEFT/RIGHT/dial/touch events. UP (`0x60d5daa1`/`0x60d5dacb`), DOWN (`0x60d5db2a`/`0x60d5db54`), LEFT (`0x60d5dba2`), RIGHT (`0x60d5dcc0`), Touch vertical row (`0x60d5e6ff`), Touch horizontal icon (`0x60d5e485`). |
| Vertical row count builder | `0x60de2941` (`0x611386b0`, `sid 0x13c3`) | Sec 6 | Sets `(88, model) = row_count`, allocates `(96, model)` (`u16[n]` enable flags, all `0`), `(100, model)` (`u32[n]` row IDs `0..n-1`), clamps/loads `(90, model)` from global `0x61fc1dc8`, installs steppers `0x60de42a9` / `0x60de42c0`. |
| Vertical UP / DOWN steppers | `0x60de42a9` → `0x60ddee9a`, `0x60de42c0` → `0x60ddef86` | Sec 6 | Steps `(90, model)` and mirrors to `0x61fc1dc8`. Because `0x13c3` is **not** in the clamp table `0x61137ce8` (102 `u16`s), `(104, model) == 0` → **wraps cleanly** (`0 ↔ n-1`). |
| Row → SID horizontal builder | `0x60d5e849` (`art_sidebar_row_sid`) | Sec 6 | Called on open (`0x60d5d96e`), UP/DOWN (`0x60d5db1b`, `0x60d5db93`), and vertical touch (`0x60d5e78b`). Switches on `row_id`, stores `sid` at `(12, sp)`, destroys old `models[1]`, creates new horizontal model via `0x60dced16(0, &sid)` → `0x60de44da`. |
| Default horizontal model init | `0x60de44da` (via `0x60ddcd60` → `0x60ddce74` → `0x60ddceed`) | Sec 6 | Queries `setting_manager->vtable[6](sid)` (validator count), reads current value, checks `canexec_get(sid)` (`0x607b3b80` → `0x6081fad2`), populates `(100, model)[0..n-1]` from validator list, enables each item via `setting_manager->vtable[9](sid, val)`. |
| `Art_Select_Menu_Viewer` ctor / dtor | `0x60d59caa` (`1880 B`) → `0x60d59cca` / `0x60d59e0a` | Sec 6 | Vtable `0x60fbca00` (`vtable[0] = 0x60d59ea0` → `Update`). Sets row label table pointers `(1824..1836, this)`, calls `Update` (`0x60d59d99`). |
| `Art_Select_Menu_Viewer::Update` | `0x60d59ea5..0x60d5a3a4` | Sec 6 | Queries `models[0]` (`row_id`, `vert_count`) & `models[1]` (`horiz_count`), sets `disp_info+160 = min(horiz_count, 7)`, calls `update_vertical_items` (`0x60d5a3a4`), dispatches horizontal strip by `row_id` (`0..4`), submits `disp_info` ID `201` (`176 B`, `this+1560`) via `0x60cfa607`. |
| `update_vertical_items` | `0x60d5a3a4..0x60d5a6b8` | Sec 6 | Fills `disp_info+52` (`u32 ucSettingIconID[5]`) for rows `0..4` (`sel` iff `i == row_id`, else `unsel`) and `disp_info+164` (`u16 usSettingIconBaseID[5]`) for `vert_count == 3` or `5`. |
| Layout IPC packer & sender | `0x60d59c3a` → `0x60e94dd5(65515)` → `0x60d19a80` → `0x60798098` → `0x602f0f24` → `0x602ec167` | Sec 6 / Sec 2 | Packs `disp_info` (`176 B`) into `46 B` packet `65515` (`0xffeb`), validates `disp_info+48` via `0x607999b1`, copies exactly **5** vertical icons + **5** vertical bases + **9** horizontal icons into `48 B` TruePic VIII OSD draw command (`0x602d8d33`). |

### 1.2 Exact `disp_info` (`ID 201`, `176 B` at `viewer + 1560`) & `65515` Packet Layout

Verified by `0x60d59c3a`, `0x60798174`, `0x607999b1`, and `0x602ec167`:

| `disp_info` offset | Type | `65515` pkt offset | `0x602ec167` cmd offset | Meaning & Hardware Constraint |
|---|---|---|---|---|
| `+2` | `u8` | *(widget `0x60d59a78`)* | — | Show option text label banner (`1` = visible) |
| `+8` | `u8` | `+44` (`u8`) | `+44` (`u8`) | Horizontal icon alignment (`1` = odd centered `1,3,5,7,8+`; `0` = even `2,4,6`) |
| `+12..+47` | `u32[9]` | `+26..+43` (`u16[9]`) | `+26..+43` (`u16[9]`) | **9** horizontal option strip icon IDs (`0` = empty slot) |
| `+48` | `u8` | `+4` (`u8`) | `+4` (`u8` via `0x607999b1`) | **Active row mode (MUST be `0..5`!)**: `5`→`5` (EV bar, slot 0), `1`→`0` (ART strip, slot 1), `2`→`1` (Effects, slot 2), `3`→`2` (Filter, slot 3), `4`→`3` (Pictone, slot 4), `0`→`4` (touch drag). **Values `> 5` fail `0x607999b1` with error `0x60768030`!** |
| `+49` | `u8` | `+5` (`u8`) | `+5` (`u8`) | **Visible vertical row count (MUST be `2`, `3`, or `5`!)** |
| `+52..+71` | `u32[5]` | `+6..+15` (`u16[5]`) | `+6..+15` (`u16[5]`) | **Fixed 5** vertical bar icon IDs `ucSettingIconID[0..4]` (selected vs unselected icon drives left-bar highlight!) |
| `+72..+146` | `76 B` | *(widget `0x60d59a78`)* | — | Option text banner struct populated by `label_by_value` (`0x60deaeca`) |
| `+156` | `u32` | *(touch `0x60d5e485`)* | — | Selected horizontal slot index (`0..8`) for touchscreen tap delta |
| `+160` | `u16` | — | — | Visible horizontal item count `min(horiz_count, 7)` (set at `0x60d59f5d..0x60d59f79`) |
| `+164..+173` | `u16[5]` | `+16..+25` (`u16[5]`) | `+16..+25` (`u16[5]`) | **Fixed 5** vertical pill base frames `usSettingIconBaseID[0..4]` (`[0x14a, 0x14c, 0x14d, 0x14d, 0x14e]` for 5 rows) |

### 1.3 Why Commit `8552638` (9 Rows) Failed on Camera (`analysis/guess` + `camera-tested` history)

Static disassembly now explains **all four** reasons setting `row_count = 9` in commit `8552638` only rendered 5 rows with 4 invisible rows:
1. `disp_info` (`ID 201`, `176 B`), `0x60d59c3a`, and the TruePic VIII OSD command (`0x602ec167`) all hardcode **5 vertical slots** (`+52..+71`, `+164..+173`).
2. `update_vertical_items` (`0x60d5a5ef`) only handles `vert_count == 3` or `5`; for any other count (`6..9`), `usSettingIconBaseID[0..4]` stays all zero.
3. `Update` (`0x60d5a0a7`) only switches on `row_id == 0..4`; `row_id >= 5` falls into default (`0x60d5a32c`: sets `disp_info+48 = 0`, hiding the horizontal strip and drawing no label!).
4. Writing label descriptors past `(1836, this)` (`1840..1852`) overwrote `Art_Select_Menu_Viewer`'s live display-cursor fields (`+1840` = `art_disp_cursor`, `+1844` = `effect_disp_cursor`, `+1848..1871` = `u16[12]` horizontal shift cache)!

### 1.4 Verification of `0x61fc1dc8` and `sid 878` Compatibility (`analysis/guess`)

- **All 12 references to `0x61fc1dc8`** (`u16` last-selected sidebar row):
  - `0x60de29d2`, `0x60de2a4e..0x60de2a69`: clamps `0x61fc1dc8` against `row_count - 1` (resets to `1` if `> row_count - 1`), loads `(90, model)`. So `row == 5` persists cleanly when `row_count == 6` and auto-clamps to `1` if `LOOKS.BIN` is removed!
  - `0x60de42b7`, `0x60de42ce`: updated on vertical UP/DOWN.
  - `0x60dd9436`, `0x60de2c70`, `0x60de41ff`, `0x60dea6a7`, `0x60e4f82b`: reset to `1` on mode/boot transitions.
  - `0x60e3a678`: passive read into unrelated viewer field `(1560, a3)`.
- **`sid 878` in `0x60de44da` (default horizontal list model):**
  - **Not** in the `147`-entry exclusion list `0x61137db4` (checked all 147 `u16`s).
  - **Not** in the `102`-entry clamp list `0x61137ce8` → `(104, horiz_model) == 0` → **LEFT/RIGHT wraps cleanly** (`0 ↔ 10`).
  - **Not** in the `604`-entry mode-restriction table `0x60ad0c48` (`0x6082234e(878) == NULL`), so `canexec_get(878)` falls through to `0x602bf9ba(878, 2, 3200)` which already succeeds across ART modes (`emulator-only` proven on Pop Art I in `verify_border_emu.mjs`).
  - With `feature_border`'s validator record 550 (`0x604d19d0` → stock Sec 2 list `0x604cdf07`, `count = 11`, `[0..10]`), `0x60de44da` automatically constructs an 11-item selectable horizontal model `[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]`!

---

## 2. Design Comparison: Option A vs B vs C

| Option | Feasibility & Tradeoffs | Verdict |
|---|---|---|
| **Option A — Stateless Virtual Vertical Scrolling (`scroll_top = (row == 5) ? 1 : 0`)** | Keeps 5 physical slots, `ID 201`, `65515`, and TruePic VIII IPC 100% stock. Logical rows `0..5` map into slots `0..4`: rows `0..4` use viewport `[0..4]` (`disp_info+48 = 5,1,2,3,4`); row `5` (Border) slides viewport up by 1 to `[1..5]` (`[ART, Grain, Halation, HaloColor, Border*]`) with active highlight on slot `4` (`disp_info+48 = 4`). **0 B RAM state**, **0 early-section hooks**, natural UP/DOWN navigation + wrap. | **SELECTED** |
| **Option A (sticky `scroll_top` in `P+249`)** | **Hardware hazard:** if `scroll_top == 1` stayed sticky while stepping UP to Row 2 (Grain, at slot 1) or Row 1 (ART, at slot 0), `disp_info+48` cannot simultaneously specify the row's horizontal strip type (`2`/`1`) and its physical slot (`1`/`0`), because `disp_info+48 == 5` forces EV bar and `== 1` forces ART Filter strip! Stateless `scroll_top = (row == 5) ? 1 : 0` avoids this completely (every active row `0..4` stays on its native physical slot, and Row `5` uses slot `4` with native mode `4`!). | Rejected (strictly worse) |
| **Option B — 6th physical widget in `ID 201`** | **Infeasible without rewriting TruePic VIII co-processor IPC:** `disp_info` (`176 B`), `0x60d59c3a` (`46 B`), `0x607999b1` (`0..5` guard), and `0x602ec167` (`48 B` hardware draw command) are all fixed at 5 vertical slots. | Infeasible |
| **Option C — Page toggle / extra button** | Requires hijacking an extra key, storing page state in `P`, and breaking standard UP/DOWN sidebar ergonomics. | Rejected |

### Visual Behavior of Option A (`scroll_top = (row == 5) ? 1 : 0`)

| Active Logical Row | `scroll_top` | Physical Slots `0..4` (`*` = selected icon) | `disp_info+48` | `disp_info+49` | Bottom Strip |
|---|---|---|---|---|---|
| `0` (EV) | `0` | `[EV*, ART, Grain, Halation, HaloColor]` | `5` | `5` | Stock EV bar |
| `1` (ART) | `0` | `[EV, ART*, Grain, Halation, HaloColor]` | `1` | `5` | Stock 31-slot ART strip |
| `2` (Grain) | `0` | `[EV, ART, Grain*, Halation, HaloColor]` | `2` | `5` | Stock 5-icon strip + `"Grain: ..."` |
| `3` (Halation) | `0` | `[EV, ART, Grain, Halation*, HaloColor]` | `3` | `5` | Stock 5-icon strip + `"Halation: ..."` |
| `4` (Halo Color) | `0` | `[EV, ART, Grain, Halation, HaloColor*]` | `4` | `5` | Stock 5-icon strip + `"Color: ..."` |
| **`5` (Border)** | **`1`** | **`[ART, Grain, Halation, HaloColor, Border*]`** | **`4`** | **`5`** | **7-icon sliding strip (`0..10`) + `"Border: Off"` / `"White +1..+5"` / `"Black -1..-5"`** |

**Navigation transitions:**
- `Row 4 (Halo Color)` + **DOWN** → `Row 5 (Border)`: left bar slides up 1 row, bottom slot becomes `Border*`.
- `Row 5 (Border)` + **UP** → `Row 4 (Halo Color)`: left bar slides back down 1 row, top slot restores `EV`, bottom slot is `HaloColor*`.
- `Row 5 (Border)` + **DOWN** → wraps to `Row 0 (EV*)` (viewport `[0..4]`).
- `Row 0 (EV*)` + **UP** → wraps to `Row 5 (Border*)` (viewport `[1..5]`).
- *(Future extensibility: if a 7th row is ever added, generalize to `scroll_top = (row >= 5) ? (row - 4) : 0`, always keeping active rows `>= 5` on slot `4` with `disp_info+48 = 4`.)*

---

## 3. Border 11-Value Horizontal Strip, Icons & Labels (`analysis/guess`)

### 3.1 Stock ART Sidebar Icon Bank (`0x60fbb218`, 20 B/entry `{val, h_sel, h_unsel, v_sel, v_unsel}`)

> **Corrected 2026-12-15 (`camera-tested` fault in `v0.5.0-rc6-test2`):** the icon ids in the table below showed "GRAIN" tiles.
> They belong to stock effects 0, 3 and 4, and `feature_art_atlas` paints exactly those tiles as Grain LOOK / MED / HIGH once
> `LOOKS.BIN` is loaded. The row now uses the icons of stock effects 5..7, which no row shows while `LOOKS.BIN` is loaded, and the
> atlas paints them as BORDER OFF / WHITE / BLACK (`--border` builds only, `emulator-only`):
>
> | Border state | `v_sel` | `h_unsel` | `h_sel` | Atlas tiles |
> |---|---|---|---|---|
> | Off | `0x56` | `0x6a` | `0x7e` | A2[57], A3[2], A3[22] |
> | White | `0x57` | `0x6b` | `0x7f` | A2[58], A3[3], A3[23] |
> | Black | `0x58` | `0x6c` | `0x80` | A2[59], A3[4], A3[24] |
>
> The code listings further down still show the old ids. Still free: effects 8 and 9 (`0x59/0x5a`, `0x6d/0x6e`, `0x81/0x82`).

The firmware's stock Art Effect icon table `0x60fbb218` **already contains** built-in icons for Off, White Edge (white border), and Frame (black border)!

| Border State | Stored `u8` (`0xF5F1[11]`) | Vertical Icon (`v_sel`) | Horizontal Selected (`h_sel`) | Horizontal Unselected (`h_unsel`) | Stock Art Effect Icon |
|---|---|---|---|---|---|
| `Off` (`level = 0`) | `0` | `0x51` | `0x79` | `0x65` | None / Off (`0x60fbb22c`) |
| `Black -1 .. Black -5` | `1 .. 5` | `0x55` | `0x7d` | `0x69` | **Frame** (black border, `0x60fbb268`) |
| `White +5 .. White +1` | `6 .. 10` | `0x54` | `0x7c` | `0x68` | **White Edge** (white border, `0x60fbb254`) |

- Because `disp_info+12[0..8]` is a raw array of 9 icon IDs rendered independently by the graphics engine (`0x602ec329`), repeating `0x69` across the 5 Black pills and `0x68` across the 5 White pills (with `0x7d` / `0x7c` on the active pill) works natively with **zero custom icon bitmaps**.

### 3.2 Sliding 7-Slot Horizontal Viewport (Centered Slots `1..7`)

`Art_Select_Menu_Viewer::Update` (`0x60d59f5d..0x60d59f79`) already caps `disp_info+160 = min(horiz_count, 7) = 7` for `count = 11`.
Instead of reusing `update_horizontal_items_pictone` (`0x60d5cf8d`, which hardcodes a 5-entry icon table and `start_slot = 2`), `ux_sb_update_border(this)` computes a clean sliding 7-slot window over `0..10` centered in slots `1..7` (`disp_info+8 = 1`, `disp_info+12[0] = 0`, `disp_info+12[8] = 0`):

```
win_start = clamp(cur_idx - 3, 0, count - 7)    // for count=11: clamp(cur_idx - 3, 0, 4)
win_end   = win_start + 6                        // 7 visible items in slots 1..7
for k = 0..6:
    idx  = win_start + k
    slot = 1 + k                                 // 1..7
    val  = horiz_model->get_val(idx)             // 0..10
    if idx == cur_idx:
        disp_info+156 = slot                     // active slot for touchscreen tap delta (0x60d5e485)
        call 0x60cfa607(disp_info, 201, 176, 1)  // match stock mid-loop publish (0x60d5d073)
        disp_info+12[slot] = h_sel(val)
    else:
        disp_info+12[slot] = h_unsel(val)
```

- **LEFT/RIGHT stepping direction (from `0 = Off`):**
  - **LEFT** (prev, wraps): `0 (Off)` → `10 (White +1)` → `9 (White +2)` → `8 (White +3)` → `7 (White +4)` → `6 (White +5)` → `5 (Black -5)` …
  - **RIGHT** (next, wraps): `0 (Off)` → `1 (Black -1)` → `2 (Black -2)` → `3 (Black -3)` → `4 (Black -4)` → `5 (Black -5)` → `6 (White +5)` …
  - Uses the exact stock validator `0x604cdf07` (`[0..10]`) already configured by `feature_border` — **zero changes to `feature_border` or NVRAM format!**

### 3.3 Option Text Banner (`disp_info+72` via `label_by_value` `0x60deaeca`)

Add **1** custom string ID to `ux_custom_str_tbl` (under `.if ENABLE_BORDER` in `art_ux.s`):
- **`0x7F36`**: `"Border: Off"` (24 B UTF-16LE — immediately identifies the row when scrolled down to Row 5 at default `0`, matching `"Grain: Off"`, `"Halation: Off"`, `"Color: Look"`!).
- Reuse existing **`0x7F2C..0x7F30`** (`"White +1"`..`"White +5"`) and **`0x7F31..0x7F35`** (`"Black -1"`..`"Black -5"`) for `10..6` and `1..5` (0 B extra string pool; concise enough never to clip in the ART sidebar banner).
- Emit an 11-entry `sb_row5_vals` table (`11 × 12 B = 132 B`) in `UX_MENU_DATA` (`0x6121f000..0x61225000`, `>9 KiB` free):
  - `(0, 0x7F360004, SB_LBL_EMPTY_STR)`, `(10, 0x7F2C0004, ...)`, …, `(5, 0x7F350004, ...)`.
  - Pass `E140_SB_LBL_ROW5_ARR` (`vals_ptr`) and `d1 = 11` directly to `label_by_value` (`0x60deaeca`), then write `movhu 2, (6, disp_info+72)` and `movbu 1, (2, disp_info)` (matching `0x60d5d0d2..0x60d5d0e0`).

---

## 4. Exact Hook Sites, Stock Bytes, ABIs & Clobbers (ALL Section 6)

**Section proof:** Section 6 spans `0x60b8f000..0x6121c000` (plus extended Section 6 `0x6121c000..0x6122c000`). All 6 hook sites below lie in `0x60d5a0bf..0x60de29ae` (**100% Section 6**, **0 section-load gates**).

All new hooks are installed **only when `border_row = ("feature_border" in selected)`** (so non-`--border` builds remain byte-identical to stock/current 5-row builds!).

| # | Name | Site (Sec 6) | Len | Verified Stock Bytes (`fw.py read`) | Displaced Instructions | Resume Target(s) |
|---|---|---|---|---|---|---|
| 1 | `SB_ROWS_SITE` *(existing)* | `0x60DE29AE` | 6 B | `580ca04ac806` | `mov (12,sp),d0; cmp 74,d0; beq 0x60de29b8` | `0x60DE29B4` / `0x60DE29B8` / `0x60DE29C6` (`E140_SB_ROWS_STORE`) |
| 2 | `SB_ROW5_SITE` *(new)* | `0x60D5E891` | 10 B | `aa00c905cc9101cc8601` | `cmp 0,d2; bne +5; jmp 0x60d5ea26; jmp 0x60d5ea1e` | `0x60D5EA26` (`DONE`) / `0x60D5EA1E` (`ART`) |
| 3 | `SB_VSCROLL_SITE` *(new)* | `0x60D5A5EF` | 5 B | `1ca003c921` | `exthu d0; cmp 3,d0; bne 0x60d5a613` | `0x60D5A5F4` (`3 rows`) / `0x60D5A613` (`5 rows`) |
| 4 | `SB_ROW2_CNT_SITE` *(new)* | `0x60D5A30C` | 6 B | `58345c14f050` | `mov (52,sp),d0; mov (20,sp),a0; movbu d0,(a0)` | `0x60D5A312` |
| 5 | `SB_ROW5_UPD_SITE` *(new)* | `0x60D5A0BF` | 10 B | `a004c905cc5d02cc6602` | `cmp 4,d0; bne +5; jmp 0x60d5a320; jmp 0x60d5a32c` | `0x60D5A320` (`Row 4`) / `0x60D5A32C` (`Def`) / `0x60D5A332` (`Done`) |
| 6 | `SB_TOUCH_VROW_SITE` *(new, touch polish)* | `0x60D5E740` | 5 B | `1c1da4c20d` | `exthu d0; exthu d1; cmp d1,d0; bge 0x60d5e750` | `0x60D5E745` (`DOWN`) / `0x60D5E750` (`UP/EQ`) |

*Branch-target safety verified for every site:* No external branch or jump lands inside the displaced byte range of any of sites 1–6.

### 4.1 Exact MN10300 Implementation (Zero `clr aN`, Zero `0xf9/0xfb` Forms)

All code goes into `port/patches/feature_art_ux/art_ux.s` (under `.if ENABLE_BORDER`, in `UX_CODE_AT 0x6121d000..0x6121f000`, which has `~2,400 B` free; total addition is `~330 B` code + `24 B` string = `~354 B`!).

#### Hook 1 (`ux_art_sb_rows`, modified @ `0x60DE29AE`):
```asm
ux_art_sb_rows:
    call    ux_has_looks, [d2, d3, a2, a3], 24
    mov     d0, d1
    mov     (12, sp), d0             /* restore sid 280 for 0x60de29c8 Art Bracketing check */
    cmp     0, d1
.if ENABLE_BORDER
    bne     .Lsb_six                 /* LOOKS.BIN + Border -> 6 logical rows (5-slot virtual scroll) */
.else
    bne     .Lsb_five                /* LOOKS.BIN active -> 5 rows */
.endif
    cmp     74, d0                   /* stock Grainy Film -> 5 rows */
    beq     .Lsb_five
    jmp     E140_SB_ROWS_CHK_DT      /* 0x60de29b4 */
.if ENABLE_BORDER
.Lsb_six:
    mov     (8, sp), a2
    mov     6, d1
    add     88, a2
    jmp     E140_SB_ROWS_STORE       /* 0x60de29c6 (stores 6; sid280==3 still clamps to 2 at 0x60de29c8!) */
.endif
.Lsb_five:
    jmp     E140_SB_ROWS_FIVE        /* 0x60de29b8 */
```

#### Hook 2 (`ux_art_sb_row5` @ `0x60D5E891`):
- **Live on entry:** `d2 = row_id` (`0`, `1`, or `5`), `(12, sp) = 2`. **Clobbers:** `d0` (dead at resume).
```asm
.if ENABLE_BORDER
ux_art_sb_row5:
    cmp     0, d2
    beq     .Lsr5_done               /* Row 0 (EV) -> keep (12,sp)=2 */
    cmp     5, d2
    bne     .Lsr5_art                /* Row 1 (ART) -> stock 0x60d5ea1e */
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lsr5_art
    mov     878, d0                  /* SID_BORDER = 878 */
    mov     d0, (12, sp)
.Lsr5_done:
    jmp     E140_SB_ROW_DONE         /* 0x60d5ea26 */
.Lsr5_art:
    jmp     E140_SB_ROW_FALLBACK     /* 0x60d5ea1e */
```

#### Hook 3 (`ux_art_sb_vscroll` @ `0x60D5A5EF`):
- **Live on entry:** `d0 = vert_count`, `a2 = 0`, `a3 = 0`, `(20,sp) = &ucSettingIconID[0]`, `(28,sp) = row_id`, `(40,sp) = disp_info`.
- **Clobbers:** `d0, d1, a0, a1` (all dead at `0x60d5a5f4` / `0x60d5a613`); `d2, d3` are dead; `a2, a3` explicitly set to `0` before resuming.
```asm
ux_art_sb_vscroll:
    exthu   d0
    cmp     6, d0
    bne     .Lvs_stock
    mov     (40, sp), a0
    mov     5, d0
    movbu   d0, (49, a0)             /* clamp disp_info+49 to 5 visible physical rows */
    mov     (28, sp), d0             /* row_id 0..5 */
    cmp     5, d0
    bne     .Lvs_five                /* rows 0..4: viewport [0..4] already populated */
    /* scroll_top = 1: shift unsel icons [1..4] -> [0..3], place selected Border icon in slot 4 */
    mov     (20, sp), a0
    mov     (4, a0), d0
    mov     d0, (0, a0)              /* slot 0 <- ART (unsel) */
    mov     (8, a0), d0
    mov     d0, (4, a0)              /* slot 1 <- Grain (unsel) */
    mov     (12, a0), d0
    mov     d0, (8, a0)              /* slot 2 <- Halation (unsel) */
    mov     (16, a0), d0
    mov     d0, (12, a0)             /* slot 3 <- Halo Color (unsel) */
    PROP_GET 0xF5F1, 11              /* raw border u8: 0=Off, 1..5=Black, 6..10=White */
    mov     0x51, d1                 /* Off selected vertical icon */
    cmp     0, d0
    beq     1f
    cmp     10, d0
    bhi     1f
    mov     0x55, d1                 /* Black Frame selected vertical icon */
    cmp     5, d0
    bls     1f
    mov     0x54, d1                 /* White Edge selected vertical icon */
1:
    mov     (20, sp), a0
    mov     d1, (16, a0)             /* slot 4 <- Border (selected) */
.Lvs_five:
    mov     0, a2
    mov     0, a3
    mov     5, d0
    jmp     E140_SB_VSCROLL_FIVE     /* 0x60d5a613 (copies 5-row usSettingIconBaseID + touch highlight) */
.Lvs_stock:
    cmp     3, d0
    bne     .Lvs_chk5
    jmp     E140_SB_VSCROLL_THREE    /* 0x60d5a5f4 */
.Lvs_chk5:
    jmp     E140_SB_VSCROLL_FIVE     /* 0x60d5a613 */
```

#### Hook 4 (`ux_art_sb_row2_cnt` @ `0x60D5A30C`):
- **Live on entry:** `(52,sp) = vert_count`, `(20,sp) = &disp_info+49`. **Clobbers:** `d0, a0` (same as displaced).
```asm
ux_art_sb_row2_cnt:
    mov     (52, sp), d0
    cmp     5, d0
    ble     1f
    mov     5, d0
1:
    mov     (20, sp), a0
    movbu   d0, (a0)
    jmp     E140_SB_ROW2_CNT_RESUME  /* 0x60d5a312 */
```

#### Hook 5 (`ux_art_sb_row5_upd` @ `0x60D5A0BF` + `ux_sb_update_border`):
- **Live on entry:** `d0 = row_id`, `(16,sp) = disp_info`, `(24,sp) = this`.
- **Clobbers:** `d0, d1, a0, a1` (dead at `0x60d5a332`; `d2, d3, a2, a3` saved/restored by callee).
```asm
ux_art_sb_row5_upd:
    cmp     4, d0
    beq     .Lr5u_row4
    cmp     5, d0
    bne     .Lr5u_def
    call    ux_has_looks, [d2, d3, a2, a3], 24
    cmp     0, d0
    beq     .Lr5u_def
    mov     (24, sp), a0             /* a0 = this (Art_Select_Menu_Viewer*) */
    call    ux_sb_update_border, [d2, d3, a2, a3], 48
    mov     4, d0                    /* disp_info+48 = 4 (option strip, physical slot 4) */
    mov     (16, sp), a0
    movbu   d0, (48, a0)
    jmp     E140_SB_UPD_DONE         /* 0x60d5a332 */
.Lr5u_row4:
    jmp     E140_SB_UPD_ROW4         /* 0x60d5a320 */
.Lr5u_def:
    jmp     E140_SB_UPD_DEF          /* 0x60d5a32c */

/* ux_sb_update_border(a0 = this): populate 7-slot sliding horizontal strip + label for sid 878 (11 vals)
 * Frame: [d2, d3, a2, a3], 48 -> locals at (4..28, sp):
 *   (4,sp)  = call arg slot
 *   (8,sp)  = this
 *   (12,sp) = horiz_model
 *   (16,sp) = cur_idx
 *   (20,sp) = cur_val
 *   (24,sp) = win_end
 *   (28,sp) = disp_info (this + 1560)
 */
ux_sb_update_border:
    mov     a0, (8, sp)
    mov     a0, a3
    add     1560, a3
    mov     a3, (28, sp)             /* a3 = disp_info */

    /* Fetch horiz_model = actuator->vtable[7](1), cur_idx, cur_val, count */
    mov     (1792, a0), a0           /* actuator */
    mov     1, d0
    mov     (a0), a1
    mov     (28, a1), a1
    calls   (a1)
    mov     a0, (12, sp)             /* horiz_model */
    mov     (a0), a1
    mov     (4, a1), a1
    calls   (a1)                     /* d0 = cur_idx */
    exthu   d0
    mov     d0, (16, sp)
    mov     (12, sp), a0
    mov     (a0), a1
    mov     (16, a1), a1
    calls   (a1)                     /* d0 = cur_idx -> returns cur_val */
    mov     d0, (20, sp)
    mov     (12, sp), a0
    mov     (a0), a1
    mov     (8, a1), a1
    calls   (a1)                     /* d0 = count (11) */
    exthu   d0
    mov     d0, d3                   /* d3 = count */

    /* Set stock redraw flag 0x61fb3ad6 = 1 (matches 0x60d5cfe8) */
    mov     1, d0
    movhu   d0, (E140_SB_HORIZ_FLAG) /* 0x61fb3ad6 */

    /* Zero disp_info+12[0..8] (9 x u32) */
    mov     a3, a0
    add     12, a0
    clr     d0
    clr     d1
1:
    mov     d0, (a0)
    add     4, a0
    inc     d1
    cmp     9, d1
    blt     1b

    /* Compute sliding 7-slot window [d2 .. (24,sp)] and starting physical slot in a2 (1..4) */
    cmp     0, d3
    ble     .Lsb_b_lbl
    cmp     7, d3
    bgt     .Lsb_b_slide
    clr     d2                       /* win_start = 0 */
    mov     d3, d0
    add     -1, d0
    mov     d0, (24, sp)             /* win_end = count - 1 */
    mov     9, d0
    sub     d3, d0
    lsr     1, d0
    mov     d0, a2                   /* slot = (9 - count) >> 1 */
    bra     .Lsb_b_loop
.Lsb_b_slide:
    mov     (16, sp), d2             /* cur_idx */
    add     -3, d2                   /* cur_idx - 3 */
    cmp     0, d2
    bge     2f
    clr     d2                       /* clamp >= 0 */
2:
    mov     d3, d0
    add     -7, d0                   /* max_start = count - 7 (= 4) */
    cmp     d0, d2
    ble     3f
    mov     d0, d2                   /* clamp <= count - 7 */
3:
    mov     d2, d0
    add     6, d0
    mov     d0, (24, sp)             /* win_end = win_start + 6 */
    mov     1, a2                    /* centered slots 1..7 */

.Lsb_b_loop:
    mov     (24, sp), d0
    cmp     d0, d2
    bgt     .Lsb_b_lbl
    mov     (12, sp), a0             /* horiz_model */
    mov     d2, d0
    mov     (a0), a1
    mov     (16, a1), a1
    calls   (a1)                     /* d0 = val (0..10) */
    mov     (16, sp), d1             /* cur_idx */
    cmp     d1, d2
    bne     .Lsb_b_unsel
    /* Selected item: store disp_info+156 = slot, publish 201, choose h_sel */
    mov     a2, d1
    mov     d1, (156, a3)
    mov     a3, a0
    mov     201, d0
    mov     176, d1
    mov     1, a1
    call    E140_DISP_PUBLISH, [d2, a2], 16   /* 0x60cfa607 (saves [d2,a2] only; clobbers d3/a3!) */
    mov     (28, sp), a3             /* reload disp_info */
    mov     (20, sp), d3             /* reload cur_val (idx == cur_idx => val == cur_val) */
    mov     0x79, d0                 /* Off h_sel */
    cmp     0, d3
    beq     .Lsb_b_put
    cmp     10, d3
    bhi     .Lsb_b_put
    mov     0x7d, d0                 /* Black Frame h_sel */
    cmp     5, d3
    bls     .Lsb_b_put
    mov     0x7c, d0                 /* White Edge h_sel */
    bra     .Lsb_b_put
.Lsb_b_unsel:
    mov     0x65, d1                 /* Off h_unsel */
    cmp     0, d0
    beq     4f
    cmp     10, d0
    bhi     4f
    mov     0x69, d1                 /* Black Frame h_unsel */
    cmp     5, d0
    bls     4f
    mov     0x68, d1                 /* White Edge h_unsel */
4:
    mov     d1, d0
.Lsb_b_put:
    mov     a2, d1
    asl2    d1
    mov     a3, a0
    add     12, a0
    add     d1, a0
    mov     d0, (a0)                 /* disp_info+12[slot] = icon_id */
    inc     a2
    inc     d2
    bra     .Lsb_b_loop

.Lsb_b_lbl:
    mov     1, d0
    movbu   d0, (8, a3)              /* disp_info+8 = 1 (odd centered 7-slot layout) */
    mov     a3, a2
    add     72, a2                   /* a2 = disp_info + 72 (label output struct) */
    mov     a2, (4, sp)
    mov     (8, sp), a0              /* this */
    mov     (20, sp), d0             /* cur_val */
    mov     E140_SB_LBL_ROW5_ARR, a1 /* 11-entry label table in UX_MENU_DATA */
    mov     11, d1
    call    E140_LABEL_BY_VALUE, [d2, d3, a2, a3], 24  /* 0x60deaeca */
    mov     2, d0
    movhu   d0, (6, a2)
    mov     1, d0
    movbu   d0, (2, a3)
    ret     [d2, d3, a2, a3], 48
```

**Register-clobber note in `ux_sb_update_border`:**
- `0x60cfa607` (`E140_DISP_PUBLISH`) has ABI `call 0x60cfa607,[d2,a2],16` — it saves/restores `d2` and `a2`, NOT `d3` or `a3`. Because we only call `0x60cfa607` on the `idx == cur_idx` iteration, `val` is already in `(20, sp)` (`cur_val`), so reloading both `mov (28, sp), a3` and `mov (20, sp), d3` right after the call completely prevents register clobbering.

#### Hook 6 (`ux_art_sb_touch_vrow` @ `0x60D5E740`):
- **Live on entry:** `d0 = cur_row` (`0..5`), `d1 = touched_phys_slot` (`0..4`). **Clobbers:** none extra.
```asm
ux_art_sb_touch_vrow:
    exthu   d0
    exthu   d1
    cmp     5, d0
    bne     1f
    inc     d1                       /* scroll_top==1: physical slot k -> logical row k+1 (1..5) */
1:
    cmp     d1, d0
    bge     2f
    jmp     E140_SB_TOUCH_DOWN       /* 0x60d5e745 */
2:
    jmp     E140_SB_TOUCH_UP_OR_EQ   /* 0x60d5e750 */
.endif
```

---

## 5. Config Allowlist, Space Budget & Wiring Checklist

### 5.1 `port/config/e140.json` Allowlist Additions (`border_data_sites.extra_sites`)

Add these 5 Section 6 hook sites to `hooks.border_data_sites.extra_sites` (all inside Section 6, verified stock bytes above):
- `0x60d5e891` (length `10` — `SB_ROW5_SITE`)
- `0x60d5a5ef` (length `5` — `SB_VSCROLL_SITE`)
- `0x60d5a30c` (length `6` — `SB_ROW2_CNT_SITE`)
- `0x60d5a0bf` (length `10` — `SB_ROW5_UPD_SITE`)
- `0x60d5e740` (length `5` — `SB_TOUCH_VROW_SITE`)

*(Note: `0x60de29ae` length `6` is already in `e140.json`!)*

### 5.2 Space Budget (`feature_art_ux` Extended Section 6)

- `UX_CODE_AT` (`0x6121d000..0x6121f000`, `8,192 B`): `~5,750 B` currently used with `ENABLE_BORDER` → `~2,440 B` free. This feature adds **`~360 B`** (`~6,110 / 8,192 B`, `>2 KiB` free).
- `UX_MENU_DATA_AT` (`0x6121f000..0x61225000`, `24,576 B`): `>9,300 B` free. `sb_row5_vals` adds **`132 B`** (`11 × 12 B`).
- `reloc` (`0x61225000..0x61227000`): **0 B added**.
- Sections 1–5, 7, 9: **0 B added**.

### 5.3 Exact `asm_syms` Additions in `port/patches/feature_art_ux/patch.py`

When `border_row` is True:
- `E140_SB_ROWS_STORE = 0x60DE29C6`
- `E140_SB_ROW_FALLBACK = 0x60D5EA1E`
- `E140_SB_VSCROLL_THREE = 0x60D5A5F4`
- `E140_SB_VSCROLL_FIVE = 0x60D5A613`
- `E140_SB_ROW2_CNT_RESUME = 0x60D5A312`
- `E140_SB_UPD_ROW4 = 0x60D5A320`
- `E140_SB_UPD_DEF = 0x60D5A32C`
- `E140_SB_UPD_DONE = 0x60D5A332`
- `E140_SB_TOUCH_DOWN = 0x60D5E745`
- `E140_SB_TOUCH_UP_OR_EQ = 0x60D5E750`
- `E140_SB_HORIZ_FLAG = 0x61FB3AD6`
- `E140_DISP_PUBLISH = 0x60CFA607`
- `E140_LABEL_BY_VALUE = 0x60DEAECA`
- `E140_SB_LBL_ROW5_ARR = sb_row5_vals_ptr` (11-entry array: `0 -> 0x7F360004`, `10..6 -> 0x7F2C..0x7F30`, `1..5 -> 0x7F31..0x7F35`)

---

## 6. Verification Plan (`om-emu` + Camera)

### 6.1 Emulator Verification (`verify_border_emu.mjs` + `verify_art_ux_emu.mjs`, `emulator-only`)

1. **Row count (`0x60de2941`):**
   - With `LOOKS.BIN` + `--border`: Pop Art (`69`), Soft Focus (`70`), Grainy Film (`74`) → **`6`** rows; Art Bracketing (`3`) → **`2`** rows!
   - Without `LOOKS.BIN`: Pop Art (`69`) → **`3`**, Grainy Film (`74`) → **`5`** (100% stock!).
   - Without `--border` (`caduceus_both_full_ux`): Pop Art (`69`) → **`5`** (existing `verify_art_ux_emu.mjs` stays green!).
2. **Row → SID dispatch (`0x60d5e891`):**
   - `d2 = 0` → `sid = 2` (EV); `d2 = 1` → `0x60d5ea1e` (ART); `d2 = 5` with `LOOKS.BIN` → `sid = 878`; `d2 = 5` without `LOOKS.BIN` → `0x60d5ea1e`.
   - Real `0x60dced16(0, &878)` call creates an 11-entry horizontal model `[0..10]` with all 11 entries enabled (`(96, model)[0..10] == 0`)!
3. **Vertical scroll hook (`0x60d5a5ef`):**
   - Seed `ucSettingIconID[0..4] = [328, 0x01, 0x1f, 0x29, 0x2e]`, `disp_info+49 = 6`.
   - Call with `d0 = 6, row_id = 4` → `disp_info+49 == 5`, `d0 == 5`, `ucSettingIconID[0..4]` unchanged!
   - Call with `d0 = 6, row_id = 5` and `0xF5F1[11] = 0 / 3 / 8` → `disp_info+49 == 5`, `d0 == 5`, `ucSettingIconID[0..3] == [0x01, 0x1f, 0x29, 0x2e]`, and `ucSettingIconID[4] == 0x51 / 0x55 / 0x54`!
4. **Row 2 count clamp (`0x60d5a30c`):** `(52, sp) = 6` → `disp_info+49 == 5`.
5. **Row 5 horizontal strip (`ux_sb_update_border` via `0x60d5a0bf`):**
   - Test `cur_idx = 0` (`Off`), `3` (`Black -3`), `5` (`Black -5`), `6` (`White +5`), `10` (`White +1`):
     - Verify `disp_info+48 == 4`, `disp_info+8 == 1`, `disp_info+12[0] == 0`, `disp_info+12[8] == 0`, exact 7 icon IDs in `disp_info+12[1..7]`, `disp_info+156 == active_slot`, and `disp_info+72` label string ID matches `0x7F36` (`"Border: Off"`) / `0x7F33` (`"Black -3"`) / `0x7F35` (`"Black -5"`) / `0x7F30` (`"White +5"`) / `0x7F2C` (`"White +1"`).
6. **Live UI walk in `om-emu` (ART mode → open ART Quick Menu):**
   - Press DOWN from Row 1 → Row 2 (Grain) → Row 3 (Halation) → Row 4 (Halo Color) → Row 5 (Border): verify `"Border: Off"` renders, LEFT writes `10` (`White +1`) to `0xF5F1[11]` (`0x6250cc1e`), RIGHT×2 writes `1` (`Black -1`), UP returns to Row 4 (Halo Color), DOWN+DOWN wraps to Row 0 (EV), UP wraps back to Row 5 (Border), and no `0x60768030` error is triggered!
7. **Binary & layout audits:** `build_em10iv.py --package-all` PASS (0 gap bytes, 0 `clr aN`, 0 `0xf9/0xfb` forms, section-load reach audit PASS, `--from-edits` allowlist PASS).

### 6.2 Real-Camera Test Checklist (User Flashes `--border` Build)

1. Turn mode dial to **ART**, press OK/left to open ART Quick Menu sidebar.
2. Scroll DOWN through all 6 rows: EV → ART → Grain → Halation → Halo Color → **Border**:
   - On Halo Color → DOWN: left column shifts smoothly up by 1 (top icon becomes ART, bottom icon becomes Border highlighted).
   - Banner reads `"Border: Off"`; 7 horizontal icons render cleanly centered (Off + 5 Black Frame + 1 White Edge).
3. Press LEFT 5× (`White +1` .. `White +5`) and RIGHT back through `Off` to `Black -1` .. `Black -5`: verify horizontal strip slides cleanly, icons highlight on active slot, and vertical Border icon switches Off (`0x51`) ↔ White Edge (`0x54`) ↔ Black Frame (`0x55`).
4. Shoot a photo with Border set from the ART Quick Menu and verify the JPEG has the matching white/black border!
5. Tap touchscreen slots on Row 5 (Border) and horizontal pills: no crash/freeze, clean selection.
6. Test **Art Bracketing** (`sid 280 == 3`): stays 2 rows (EV + ART), no crash.
7. Remove `LOOKS.BIN` (or test card without `LOOKS.BIN`): 100% stock 3/5-row sidebar.

---

## Done / Next Steps Handoff

- **Done:** Full E140 v1.1 RE of `Art_Select_Menu_Actuator`, `Art_Select_Menu_Viewer`, `disp_info` ID `201`, `65515` IPC, TruePic VIII draw path (`0x60798098`/`0x607999b1`/`0x602ec167`), `canexec` verification for `sid 878`, and exact hook ABIs/bytes/asm for Option A stateless virtual vertical scrolling.
- **Next steps (Implementation on `.worktrees/photo-borders`):**
  1. Add `0x7F36` (`"Border: Off"`), `ux_art_sb_row5`, `ux_art_sb_vscroll`, `ux_art_sb_row2_cnt`, `ux_art_sb_row5_upd`, `ux_sb_update_border` (reloading `(20,sp)` into `d3` and `(28,sp)` into `a3` after `E140_DISP_PUBLISH`!), `ux_art_sb_touch_vrow`, and `.Lsb_six` to `port/patches/feature_art_ux/art_ux.s`.
  2. Wire the 5 new Section 6 hooks + `sb_row5_vals` table (gated on `border_row`) in `port/patches/feature_art_ux/patch.py` and add the 5 sites to `port/config/e140.json` (`border_data_sites.extra_sites`).
  3. Extend `port/scripts/emu_harness/verify_border_emu.mjs` with the 6-row sidebar unit + live UI walk tests.
  4. Run `python3 port/scripts/build_em10iv.py --package-all` and `node port/scripts/test_em10iv_emu.mjs`.
