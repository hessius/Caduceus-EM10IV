# Color Creator Label / Name Render Sites (`E140` v1.1)

> **Evidence status:** Unless noted as `camera-tested` or `emulator-only`, all string-table audits, binary scans, table classifications, widget rectangles, and disassembly traces below are **`analysis/guess`** verified directly on stock `E140` v1.1 (`OLY_E_140_1100_0000_0000.BIN`, components `0100` & `0101`) via `port/scripts/fw.py` and `refs/om-emu/unpacked/E140/`. All Color Creator UI tables, viewers, `osd_str_get` (`0x60d0c550`), and `feature_art_ux` (`0x6121d000..0x6122c000`) reside in **Section 6** — **zero section gates** are required.

This document resolves the PR #149 review question:
> *"when looking at the image modes in the main menu color creator is only signified by its icon, the text label reads only the filter in use, with cc dial at zero that is the same as the first film sim, i.e. the next line below it. Maybe we should prepend `'Color:'` in the main menu, and `'C:'` in the super control panel."*

---

## 1. Executive Summary

1. **Exact Color Creator string IDs in E140 v1.1 (exhaustive scan of all 26 MB of `0101.bin`):**
   There are **ONLY TWO** English strings containing `"Color Creator"` (or `"Creator"`) in the entire firmware (`analysis/guess`, verified by sequential UTF-16LE string count `0x0913 - 0x04f6 = 1053` across `0101.bin`):
   - **`0x0913`** (`0101.bin +0x5c7ed2`): **`"@A042@Color Creator"`** (icon escape `@A042@` + text)
   - **`0x04f6`** (`0101.bin +0x5bb920`): **`"Color Creator"`** (plain text)
   - No short forms (`"CC"`, `"C.C."`, `"COLOR"`, `"Col. Creator"`) exist in the English string table (`"Color"` / `"Color/Vivid"` are dial-axis labels, not Picture Mode names).

2. **`0x0913` vs `0x04f6` CLEANLY SEPARATES Main Menu Picture Mode list vs SCP (`analysis/guess`):**
   - **`0x0913`** is used **exclusively** by the Main Menu 2-column Picture Mode lists:
     - **Main Menu → Shooting Menu 1 → Picture Mode** (`Wizard_2CNL_Viewer`, `0x611ac8aa` inside `0x611ac784`, right above Pop Art I / slot 0)
     - **Main Menu → Picture Mode Checkbox list** (`Wizard_2CNL_Checkbox_Viewer`, `0x6119fc72` inside `0x6119fb4c`)
     - **Never** used in SCP, SCP Picker, Live Control, Playback, or Button Function menus.
   - **`0x04f6`** is used by:
     - **LV-SCP Picture Mode tile (Cursor 14, `wid 180`)** (`scp_pm_value_table` `0x61152ff8` → `0x6115303c`; Movie/non-interactive twin `0x6115609c`)
     - **LV-SCP / Live Control Picture Mode bottom-strip picker** (`Direct_Mode_Base_Viewer`, `viewer=0x3f`, `label=0x1a` → `0x6114d68e`, plus alternate strips `0x6114e02a`/`0x6114e246`/`0x6114e816`)
     - **Main Menu → Shooting Menu 1 top-level right-side current-value column** (`Wizard_1CNL_Right_Viewer`, `0x6119690e`, `w = 220 px` — where short `"C:"` is preferable to `"Color:"` anyway!)
     - **Playback Single-Frame Info** (`CPlaySingleFrame`, code `0x60d2b416`), **Playback RAW Data Edit** (`userMenuPlay_RawEditSelect`, `0x61217968`), **Playback/EXIF Info** (`0x61049692`, `0x611719c0`), and **Button Function / Multi-Function assignment menus** (`0x6114f572`, `0x61196b7e`, `0x6120fa64`).
   - **LV-SCP Top Header Bar** (`scp_header_and_layout_builder` `0x60df85c6`, table `0x611517d0`) emits **`0x00cb` (`"Picture Mode"`)** when Cursor 14 is on Color Creator (`pm = 21`) — **NOT** `0x04f6` or `0x0913`.
   - **Color Creator Wheel screen** (`0x6116a324`/`0x6116a84c`) does **NOT** reference `0x04f6` or `0x0913` anywhere.

3. **Render path (`osd_str_hook` vs `art_labels.s`):**
   - **Every** real Color Creator label site resolves through **`osd_str_hook` (`0x60d0c550` in `port/patches/feature_art_ux/art_ux.s`)** (`camera-tested` for #117 Phase 3a).
   - `Wizard_2CNL_Viewer`, `Wizard_2CNL_Checkbox_Viewer`, `Wizard_1CNL_Right_Viewer`, and `Direct_Mode_Base_Viewer` pass through `label_by_value` (`0x60deaeca`) / `label_from_src` (`0x60deaf74`), where `art_labels.s` (`hookA`/`hookB`) skips `0x0913`/`0x04f6` (it only intercepts the 31 ART slots and has a zero-call ABI in Section 9, so it cannot call `prop_getter` for CC Hue `0xe8f1`). The label stays `kind == 4` and is resolved via `osd_str_get` (`0x60d0c550`).
   - LV-SCP Tile 14 (`wid 180`) never touches `art_labels.s`: `scp_pm_tag_builder` (`0x60df9494`) looks up `pm == 21` in `0x61152ff8` → `0x04f6`, `scp_pm_cluster_render` (`0x60da5299`..`0x60da5331`, Color Creator branch `*(u8*)(view+1643) & 16`) calls `gui_set_str_id(wid 180, 0x04f6)`, and text paint (`0x60d47c3e`) calls `osd_str_get(0x04f6)`.

4. **CRITICAL BUFFER OVERFLOW GUARD (`P_RING_BUF` = 4 × 48 B = 23 UTF-16 chars + NUL):**
   - `P_RING_BUF` at `P+48..P+239` holds **48 B = 24 UTF-16LE halfwords** (23 chars + NUL). Right after slot 3 sits `P_SCP_RECT` (`P+240..247`), `P_SCP_MOVED` (`P+248`), and `P_SCP_MOVED179` (`P+249`) inside the 256 B `P` block (`P_SIZE = 256`, only 6 B free at `P+250..255`).
   - **`0x04f6` with `"C:"` or `"C: "` fits inside 48 B:**
     - `"C:"` (2) + 15-char look name + NUL = **18 units (36 B ≤ 48 B)**
     - `"C: "` (3) + 15-char look name + NUL = **19 units (38 B ≤ 48 B)**
   - **`0x0913` with `"@A042@Color:"` or `"@A042@Color: "` OVERFLOWS 48 B if the loop still copies up to 15 chars!**
     - `@A042@` (6) + `"Color:"` (6) + 15 + NUL = **28 units (56 B → 8 B overflow into `P_SCP_RECT`/`P_SCP_MOVED`!)**
     - `@A042@` (6) + `"Color: "` (7) + 15 + NUL = **29 units (58 B → 10 B overflow!)**
   - **Fix:** Either route `0x0913` to a dedicated **64 B** UTF-16LE scratch buffer in Sec 6 ext RAM (31 chars + NUL → fits full 15-char look name with zero truncation and keeps `P_RING_BUF` 4-slot wrap untouched for `verify_art_ux_emu.mjs:352`), OR cap the `0x0913` look name copy to **11 chars** (`"Color:"`) / **10 chars** (`"Color: "`).

---

## 2. Exhaustive Reference Audit in `E140` (`0100` Binary)

### 2.1 All `0x0913` (`"@A042@Color Creator"`) Occurrences (5 UI-data hits; 0 UI-code immediates)

| Address | Table / Base | Owner / Class | Screen & Context | Real String ID? | Render Path |
|---|---|---|---|---|---|
| **`0x611ac8aa`** | `0x611ac784` (entry `{pm=0x15, kind=4, sid=0x0913}`, ref `0x611b13f8` ← `0x60e7f60d`) | **`Wizard_2CNL_Viewer`** | **Main Menu → Shooting Menu 1 → Picture Mode** list (immediately above `pm=0x1d` Pop Art I / first Film Sim at `0x611ac884`) | **YES** | `label_by_value`/`label_from_src` → `kind=4` → `Wizard` (`0x60e7798c`) → **`osd_str_hook` (`0x60d0c550`)** |
| **`0x6119fc72`** | `0x6119fb4c` (entry `{pm=0x15, kind=4, sid=0x0913}`, ref `0x611a4760` ← `0x60e7cab4`) | **`Wizard_2CNL_Checkbox_Viewer`** | **Main Menu → Picture Mode checkbox list** (exact checkbox twin of `0x611ac784`) | **YES** | Same (`label_by_value`/`label_from_src` → `osd_str_hook`) |
| `0x6110cf9a` | `0x6110cf54` (ref `0x60268170`) | Font glyph RID map | ASCII `'0'..'9','%','*','+','-','.',':','M','_','m','±'` → glyph bitmap RIDs (`0x0913` is glyph RID for `'_'`) | No (false positive) | — |
| `0x61138450` | `0x6113816c` | Function pointer table | Low 16 bits of code pointer `0x60de0913` | No (false positive) | — |
| `0x611c499c` | `0x611c483c` | Key→ptr table | Key `0x00000913` in `{0x0413, 0x0513, 0x0613, 0x0913, 0x0a13, 0x0713}` → `0x61125b..` | No (false positive) | — |

*(Note: code immediate `0x60917dd9` (`mov 0x0913, d1`) is outside UI in non-UI Section 4/5 code.)*

### 2.2 All `0x04f6` (`"Color Creator"`) Occurrences (16 aligned UI-data hits + 1 UI-code immediate)

| Address | Table / Base | Owner / Class | Screen & Context | Real String ID? | Render Path |
|---|---|---|---|---|---|
| **`0x6115303c`** | `0x61152ff8` (`scp_pm_value_table`, `{pm=0x15, sid=0x04f6}`, refs `0x60df9470`/`0x60df953b`/`0x60dfa334`) | `scp_pm_tag_builder` (`0x60df9494`) → `scp_pm_cluster_render` (`0x60da5299`..`0x60da5331`) | **LV Super Control Panel (SCP) → Picture Mode tile (Cursor 14, `wid 180`)** | **YES** | `gui_set_str_id(wid 180, 0x04f6)` → paint (`0x60d47c3e`) → **`osd_str_hook`** (no `art_labels.s`) |
| **`0x6115609c`** | `0x61156048` (`{pm=0x15, sid=0x04f6}`, refs `0x60dff7c4`/`0x60dff87e`/`0x60e00ca9`/`0x60e00d07`) | Movie / non-interactive SCP builder | **Movie / Non-interactive SCP Picture Mode tile** | **YES** | `gui_set_str_id` → **`osd_str_hook`** |
| **`0x6114d68e`** | `0x6114d61c` (`{pm=0x15, kind=4, sid=0x04f6}`, `direct_mode_viewer_table` `0x6114fd10` **`label=0x1a`**, Group 18 `state=111, sid=111, viewer=0x3f`) | **`Direct_Mode_Base_Viewer`** (`0x60df4e27`) | **LV-SCP Picture Mode bottom-strip picker** (pressing OK on Cursor 14) & **Live Control Picture Mode picker** | **YES** | `label_by_value` (`0x60deaeca`) → `kind=4` → **`osd_str_hook`** |
| **`0x6114e02a`** | `0x6114dfc4` (`{pm=0x15, kind=4, sid=0x04f6}`, `0x6114fd10` `label=0x1f`, Group 18 `sid=3544`) | `Direct_Mode_Base_Viewer` | Alternate `viewer=0x3f` Picture Mode picker (Movie / Custom) | **YES** | `label_by_value` → **`osd_str_hook`** |
| **`0x6114e246`** | Secondary `0x6114e...` table (`{pm=0x15, kind=4, sid=0x04f6}`) | `Direct_Mode_Base_Viewer` | Alternate `viewer=0x3f` Picture Mode picker (with `@A0B2@Color Profile 1`) | **YES** | `label_by_value` → **`osd_str_hook`** |
| **`0x6114e816`** | `0x6114e7b0` (`{pm=0x15, kind=4, sid=0x04f6}`, `0x61150c18` → `0x61150c4c` → `0x60df510b` `label=0x1f`) | `Direct_Mode_Base_Viewer` | Secondary `viewer=0x3f` Picture Mode picker (video/alt bank) | **YES** | `label_by_value` → **`osd_str_hook`** |
| **`0x6119690e`** | `0x611968a8` (`{val=0x024c, kind=4, sid=0x04f6}`, `0x61196cb0` id=`0x0e` ← `0x60e7abfd`) | **`Wizard_1CNL_Right_Viewer`** | **Main Menu → Shooting Menu 1 top-level row right-side current-value column** (`Picture Mode | [Color Creator]`) | **YES** | `label_by_value`/`label_from_src` → **`osd_str_hook`** |
| **`0x60d2b416`** | Code (`mov 1270, d3`, inside `0x60d2b2a0..0x60d2b585`) | **`CPlaySingleFrame`** | **Playback Single-Frame Detailed Info** | **YES** | **`osd_str_hook`** |
| **`0x61217968`** | `0x6121791c` (`{pm=0x15, sid=0x04f6}`, refs `0x60ec7c60`/`0x60ec7dd4`/`0x61218850`) | **`userMenuPlay_RawEditSelect`** (`0x60ec7c55`) | **Playback → RAW Data Edit → Picture Mode** | **YES** | **`osd_str_hook`** |
| **`0x61049692`** | `0x61049680` (48-entry `u16[]`, ref `0x60d83336`, ctor `0x60d83356` ← `0x60d2f79b`) | Playback / Info overlay | **Playback / Info Picture Mode text widget** (`gui_set_str_id` at `0x60d8333c`) | **YES** | `gui_set_str_id` → **`osd_str_hook`** |
| **`0x611719c0`** | `0x611718a4` (39-entry `{exif_pm, sid}`, `22 → 0x04f6`, ref `0x60e2e701`) | Playback / EXIF info builder (`0x60e2e50e..0x60e2e70e`) | **Playback EXIF Info Picture Mode label** (1-based EXIF PM codes: `1=Vivid..21=e-Portrait, 22=Color Creator`) | **YES** | **`osd_str_hook`** |
| **`0x6114f572`** | `0x6114f560` (`0x6114fd10` `label=0x2d`, Group 18 `state=653, sid=653`) | `Direct_Mode_Base_Viewer` | **Button Function / Multi-Function assignment picker** (`[Highlight&Shadow Control, Color Creator, Magnify]`) | **YES** | `label_by_value` → **`osd_str_hook`** |
| **`0x61196b7e`** | `0x61196b78` (`0x61196cb0` id=`0x11` ← `0x60e7abfd`) | `Wizard_1CNL_Right_Viewer` | **Main Menu → Button Function right-side value** (`[Highlight&Shadow, Level Gauge, Color Creator, ISO/WB]`) | **YES** | `label_by_value`/`label_from_src` → **`osd_str_hook`** |
| **`0x6120fa64`** | `0x6120f700` (ref `0x60ebab4a`) | Button / Help / Quick Menu table | **Button Function / Help label** | **YES** | **`osd_str_hook`** |
| `0x6100126c`, `0x6104b6ee`, `0x610e096c` | `0x8003` widget records | UI layout data | Low 16 bits of rect ptrs (`0x610004f6`, `0x610e04f6`) or widget ID (`0x04f6`) | No (false positives) | — |

### 2.3 Screens Confirmed NOT to Use `0x04f6` or `0x0913`

- **LV-SCP Top Header Bar (Cursor 14 on Color Creator):** `scp_header_and_layout_builder` (`0x60df85c6`) looks up `pm = 21` in `0x611517d0` (66 entries) → **`0x00cb` (`"Picture Mode"`)**. Only ART modes (`0x1d..`) display their filter name in the SCP top header bar (`(11, 51, 500, 40)`, font 28).
- **Color Creator Wheel Screen** (`0x6116a324`/`0x6116a84c`): zero references to `0x04f6` or `0x0913` in either UI data tables or code immediates.

---

## 3. Widget Rectangles, Stock String Lengths, and Buffer Limits

### 3.1 On-Screen Widget Geometry (`analysis/guess`, from `0x8010` UI layout records)

| Screen & Widget | String ID | Widget Descriptor / Rect `(x, y, w, h)` | Font / Align | Longest Stock String in Same Table | Prefixed Look Fit Assessment |
|---|---|---|---|---|---|
| **Main Menu → Shooting Menu 1 → Picture Mode** (`Wizard_2CNL_Viewer`) | **`0x0913`** | 7-row menu list (`0x61030000`..`0x61040000`): **`w = 384..400 px`**, `h = 40 px` (left-aligned `0x100`, font 25) | font 25 / left | `'@A062@Pale&Light Color@A04F@'` (28 code units: `[icon]` + 16 chars + `[II]`) | **`@A042@Color:`** + 15 chars (`[icon]` + 21 chars) or **`@A042@Color: `** + 15 chars (`[icon]` + 22 chars): fits comfortably in 384–400 px for typical 10–15 char look names. |
| **LV-SCP Picture Mode Tile (Cursor 14, `wid 180`)** | **`0x04f6`** | `0x6108e4fc` (rect `0x6108a4ba`, ref `0x602651a4`): **`(390, 117, 244, 40)`** | font `0x19` (25 px) / centered `0x101` | `'@A024@ Monochrome'` (`[icon]` + 11 chars), `'Color Creator'` (13 chars) | **`"C:"`** + look: `"C:Portra 400"` = 12 chars (shorter than stock `"Color Creator"`!). Up to ~16–17 proportional chars (~220–240 px) fit cleanly in 244 px; `"C:"` saves ~7–8 px over `"C: "` on 14–15 char names like `"C:Cinestill 800T"` (16 chars). |
| **Main Menu → Shooting Menu 1 right column** (`Wizard_1CNL_Right_Viewer`) | **`0x04f6`** | 7-row menu right column (`0x61038000`): **`(369, y, 220, 40)`** | font 25 / right `0x102` | `'Pale&Light Color@A04F@'` (16 chars + `[II]`) | **`"C:"`** + 14–15 chars = 16–17 chars, matches stock `'Pale&Light Color II'` width in 220 px! (If `"Color:"` were used here it would be 21–22 chars and clip/ellipsis.) |
| **LV-SCP / Live Control Picture Mode Bottom-Strip Picker** (`Direct_Mode_Base_Viewer`, `viewer=0x3f`) | **`0x04f6`** | Bottom-strip label (`0x610b2fa4` / `0x610b7994`): **`w = 400..436 px`**, `h = 40 px` | font 25 / centered `0x101` | `'Pale&Light Color@A04F@'` | `"C:"` or `"C: "` + 15 chars fits with wide margin. |
| **LV-SCP Top Header Bar** (`wid 10`, `0x6108e1fc`) | `0x00cb` (not CC) | `(11, 51, 500, 40)` | font `0x1c` (28 px) / left `0x100` | `"Picture Mode"` | Not affected by `0x04f6`/`0x0913`. |

*(Note: `0x60d47c4d`..`0x60d47c84` invokes helper `0x60d4783f` when widget flag `+176 != 0` to measure/truncate overflowed strings.)*

### 3.2 `P_RING_BUF` & Heap Block `P` Byte Budget (`analysis/guess`, verified in `art_ux.s` & `sd_loader.s`)

- Heap block `P` (`sd_loader.s`): **`P_SIZE = 256` bytes** (`P+0..P+255`).
  - `P+40..P+43`: `P_RING_IDX` (`u32`)
  - `P+44..P+47`: unused (4 B)
  - `P+48..P+239`: **`P_RING_BUF` = 4 × 48 B** (`192 B`). Each slot holds **24 UTF-16LE code units = 23 chars + NUL**.
  - `P+240..P+247`: `P_SCP_RECT` (saved `wid 202` rect, 8 B)
  - `P+248`: `P_SCP_MOVED` (1 B)
  - `P+249`: `P_SCP_MOVED179` (1 B)
  - `P+250..P+255`: 6 B free.
- `LOOKS.BIN` look names (`looks_ptr + 112 + (slot << 6)`): ASCII, max **15 chars** (`cmp 15, d1` in `art_ux.s:286`).
- **Exact UTF-16LE slot usage:**

| String ID | Prefix | Prefix units (bytes) | Max name units | Total w/ NUL | Fits in 48 B `P_RING_BUF`? |
|---|---|---:|---:|---:|---|
| `0x04f6` (current) | *(none)* | 0 (0 B) | 15 | 16 (32 B) | YES (16 B spare) |
| `0x04f6` + `"C:"` | `"C:"` | 2 (4 B) | 15 | **18 (36 B)** | **YES (12 B spare)** |
| `0x04f6` + `"C: "` | `"C: "` | 3 (6 B) | 15 | **19 (38 B)** | **YES (10 B spare)** |
| `0x0913` (current) | `"@A042@"` | 6 (12 B) | 15 | 22 (44 B) | YES (4 B spare) |
| `0x0913` + `"Color:"` | `"@A042@Color:"` | 12 (24 B) | 15 | **28 (56 B)** | **NO — OVERFLOWS 48 B by 8 B! (max 11 name chars in 48 B)** |
| `0x0913` + `"Color: "` | `"@A042@Color: "` | 13 (26 B) | 15 | **29 (58 B)** | **NO — OVERFLOWS 48 B by 10 B! (max 10 name chars in 48 B)** |

- **Lifetime verification (`0x60d47c2d`, `0x60d480fe`, `0x60e7798c`):**
  - `gui_set_str_id` (`0x60e7759f` → `0x60d47623`) stores only the `u16 str_id` at `(130, widget)`; paint (`0x60d47c3e`) calls `osd_str_get(str_id)` on demand and draws immediately without caching the pointer.
  - `Wizard` (`0x60e7798c`) calls `osd_str_get`, formats into a stack buffer, and copies into the widget via `fw_text_setter` (`0x60d480fe`, which `malloc`s + `memcpy`s).
  - Therefore, a single dedicated **64 B** UTF-16LE buffer for `0x0913` (31 chars + NUL) in writable Sec 6 ext RAM (like `cc_rec` at `0x61227bc0`) is completely safe: only one `0x0913` row exists on screen, and no caller holds the pointer across calls.
  - **Test constraint:** `port/scripts/emu_harness/verify_art_ux_emu.mjs:352` explicitly asserts 4-slot wrap on `P_RING_BUF` (`assert.equal(sf.ptr, gfMenu.ptr, 'expected 4-slot ring wrap on 5th look string')`), so keeping `P_RING_BUF` at 4×48 B and giving `0x0913` a dedicated 64 B Sec 6 ext buffer avoids breaking that invariant.

---

## 4. Design Options

### Option 1 (Recommended) — Prefix Directly in `osd_str_hook` (`art_ux.s`), Zero New Hooks

Because `0x0913` is 100% exclusive to the Main Menu Picture Mode lists and `0x04f6` covers SCP Tile 14, SCP Picker, and Shooting Menu 1 right column:
- **`0x0913` (Main Menu Picture Mode list):** Emit **`"@A042@Color:" + name`** (or **`"@A042@Color: " + name`**) into a dedicated **64 B** Sec 6 ext RAM buffer (fits full 15-char name = 56–58 B ≤ 64 B; zero truncation, zero `P_RING_BUF` overflow, `verify_art_ux_emu.mjs` 4-slot ring wrap preserved).
  - *Alternative (0 extra RAM):* Keep `0x0913` in `P_RING_BUF` (48 B) and cap the name copy loop at **11 chars** (`"Color:"`) or **10 chars** (`"Color: "`). Downside: truncates common 14–15 char look names (`"Cinestill 800T"` → `"Cinestill 8"`).
- **`0x04f6` (LV-SCP Tile 14, SCP/LC Picker, Shooting Menu 1 right column):** Emit **`"C:" + name`** (or **`"C: " + name`**) into the normal 48 B `P_RING_BUF` slot (max 36–38 B ≤ 48 B).
  - **`"C:"` vs `"C: "` recommendation:** Prefer **`"C:"`** (no space) on `0x04f6` to save ~7–8 px inside the 220 px Shooting Menu 1 right column and 244 px SCP Tile 14 (and matches existing SCP Film Sim tile labels `"Gr:Look"`, `"Ha:Med"`, `"Gl:Blm+"` in `patch.py:349-359`), and **`"Color: "`** or **`"Color:"`** on `0x0913` (Main Menu row has 384–400 px width; `"Color: "` matches `"Grain: Look"` / `"Color: Red"` in `art_ux.s`).
- **Stock fallback (Rule 8):** Missing `LOOKS.BIN`, `Hue >= n_looks`, or empty name → falls through to `.Lres_null` → 100% stock `"@A042@Color Creator"` / `"Color Creator"`.
- **Cost & risk:** ~50–70 B code in `UX_CODE_AT` (`0x6121d000..0x6121f000`) + 64 B scratch RAM in Sec 6 ext; **0 new hooks**, **0 ROM table edits**, **0 section gates**.
- **Known minor trade-off (unchanged from #117 Phase 3a):** Because `0x04f6` is shared globally, Button Function / Multi-Function assignment menus (`sid 653`, `0x6114f572`/`0x61196b7e`/`0x6120fa64`) and Playback Info (`0x60d2b416`/`0x61049692`/`0x611719c0`/`0x61217968`) also display `"C:<current Hue look>"` while `Hue < n_looks`.

### Option 2 — Scoped Custom String ID for SCP / Picker Only (Optional Upgrade)

If we want Button Function assignment menus (`sid 653`) and Playback Info to keep showing stock `"Color Creator"` instead of `"C:<look>"`:
- Keep `0x0913` in `osd_str_hook` as in Option 1 (already 100% exclusive to Main Menu Picture Mode list).
- Leave `0x04f6` completely stock in `osd_str_hook`.
- Patch the 7 Section-6 ROM table `u16` cells for live SCP/Picker/Menu-value sites (`0x6115303c`, `0x6115609c`, `0x6114d68e`, `0x6114e02a`, `0x6114e246`, `0x6114e816`, `0x6119690e`) from `0x04f6` to a custom ID (e.g. `0x7f38`).
- In `osd_str_hook`, resolve `0x7f38` → `"C:" + name` when `LOOKS.BIN` is loaded and `Hue < n_looks`, **and remap `0x7f38 → 0x04f6` before `.Losd_stock` whenever `LOOKS.BIN` is absent or `Hue >= n_looks`** (preserving 100% stock fallback per Rule 8).
- **Cost:** Option 1 + 7 two-byte Section-6 data edits + ~16 B fallback remap in `osd_str_hook`. Still **0 new hooks** and **0 section gates**.

---

## 5. Implementation & Verification Checklist (for Implementer)

1. Decide prefix spelling: `"Color:"` vs `"Color: "` for `0x0913`, `"C:"` vs `"C: "` for `0x04f6`, and Option 1 vs Option 2.
2. In `port/patches/feature_art_ux/art_ux.s` (lines 138–154 & 259–288):
   - Note current `d3` encoding: `osd_str_resolve` clears `d3` and sets `d3 = 0x0913` only for `E140_STR_CC_ICON`, leaving `d3 = 0` for `E140_STR_CC` (`0x04f6`). To distinguish `0x04f6` from ART slots (which reach `.Lslot_ok` with `d3 <= 31` or `0`), set `d3 = E140_STR_CC` (`0x04f6`) on the `0x04f6` branch as well (both `0x04f6` and `0x0913` are `> 31`, cleanly disjoint from ART `max_var`).
   - For `0x0913`, use a 64 B Sec 6 ext buffer (allocated via `patch.py` / `module_layout.py --check`) so `6 + 6..7 + 15 + 1 <= 31` UTF-16 units never overflows `P_RING_BUF`.
3. Update emulator tests:
   - `port/scripts/emu_harness/verify_cc_quick_menu_emu.mjs` lines 155–164 (test both short and 15-char look names for `0x04f6` and `0x0913`, verify zero corruption of `P+240..249`, and verify `Hue >= n` → stock `'Color Creator'` / `'@A042@Color Creator'`).
   - `port/scripts/emu_harness/verify_art_ux_emu.mjs` line 347 (update expected `0x04f6` text in ART+CC builds, keep `'Color Creator'` in ART-only builds).
4. Visually inspect `om-emu` screenshots of:
   - Main Menu → Shooting Menu 1 (right column `0x04f6`) and Shooting Menu 1 → Picture Mode (`0x0913` right above slot 0)
   - LV-SCP with Picture Mode = Color Creator (`wid 180`, `0x04f6`) and SCP Picture Mode picker (`viewer=0x3f`, `0x04f6`)
   with a 15-character look name (e.g. `"Cinestill 800T"`, `"Long Look Name1"`) to confirm zero pixel clipping (`emulator-only` until camera-tested).
