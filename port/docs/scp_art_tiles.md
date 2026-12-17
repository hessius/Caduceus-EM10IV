# LV Super Control Panel (SCP) — Picture Mode / ART Cluster RE (`E140` v1.1)

> **Evidence status:** Unless noted as `camera-tested` or `emulator-only`, all addresses, tables, structs, and call flows below are **`analysis/guess`** verified directly by disassembly and binary reads on stock `E140` v1.1 (`OLY_E_140_1100_0000_0000.BIN`) via `port/scripts/fw.py`. All SCP code and tables reside in **Section 6** (`0x60d00000..0x6121c000`) — **zero section gates** are needed for hooks in this pipeline.

This document maps the Picture Mode / ART cluster in the 720×480 Live View Super Control Panel (LV-SCP) to explain and fix three `camera-tested` (`v0.5.0-rc9`) UI quirks:
- **(a)** Stock **ART Add-Effect** tile (cursor **18**) is still selectable in SCP and exposes stock ART effects.
- **(b)** Adjacent slot-dependent tile (cursor **17**, stock Pop Art I / Soft Focus / Partial Color sub-effect) sits unused (`"--"`) on 28/31 ART slots.
- **(c)** Tiles **19** & **20** show header labels `"Grain"` and `"Halation"` (from `art_ux.s` renaming string IDs `0x0249` / `0x024a`), but display stock filled-circle **"F"** and **"T"** icons (`0x18d0` / `0x18d1`) + `"N"`/`"Ye"`/`"Or"`/`"R"`/`"G"` or `"N"`/`"S"`/`"B"`/`"P"`/`"G"` preview text, and open stock Filter / Monochrome Tone pickers instead of `Look / Off / Low / Med / High` — and are only active on 3 of 31 ART slots (Grainy Film I/II and Dramatic Tone II, with GF II / DT II pointing at `887/889` and `888/890`!).

---

## 1. Complete Map of the SCP Picture Mode / ART Cluster (Cursors 14–20)

The PM / ART cluster occupies `x = 390..634, y = 96..268` on the 720×480 LV-SCP screen.

### 1.1 Tile Slot Matrix

| Cursor | Screen rect (`x, y, w, h`) | Standard PM role | Stock ART role (`pm` in ART) | `obj+92` offset | Model offset (`view+48`) / Render offset (`d3=view+1656`) | Data builder | Renderer ART-branch widgets (`0x60da503d..`) |
|---|---|---|---|---|---|---|---|
| **14** | `390, 117, 244, 40` | Picture Mode (`sid 111`) | Picture Mode (`sid 111`); Film Sim badge via `scp_pm_tag_hook` / `scp_pm_show_hook` (`camera-tested`) | `+28` | `model+2040` / `d3+432` | `0x60df9494` | text `wid 180` (`a2`); icon `wid 202` (`(36,sp)`, moved onto `180` for Film Sim badge) |
| **15** | `452, 139, 35, 40` | Sharpness (`sid 7`) | **Hidden & skipped** (`3200`) | `+30` | `model+2088` / `d3+480` | `0x60df9565` | hidden in ART (`0x60da5059..0x60da50c4`) |
| **16** | `580, 139, 35, 40` | Contrast (`sid 8`) | **Hidden & skipped** (`3200`) | `+32` | `model+2112` / `d3+504` | `0x60df9620` | hidden in ART (`0x60da5059..0x60da50c4`) |
| **17 = Tile (b)** | `395, 186, 106, 32` | Saturation (`sid 59`) | **Slot-dependent:** Pop Art I (`pm=8, var=1` → `sid 1629`), Soft Focus (`pm=9` → `sid 1630`), Partial Color (`pm=27` → `sid 665`); other **28/31 ART slots = `3200` (`"--"`)** | `+34` | `model+2160` / `d3+552` | **`0x60dfa261`** | icon `wid 147` (`(40,sp)`, `395,186,106,32`, RIDs `0x16f1`/`0x1d4a`); **full-tile text `wid 199`** (`(28,sp)`, `395,186,105,30`, stock `"--"`) |
| **18 = Tile (a)** | `523, 186, 106, 32` | Gradation (`sid 105`) | **ART Add-Effect (ALL 31 ART slots):** per-slot effect SID (`0x172..0x5b5` via `0x6113f9c8`, incl. `sid 877` on Pin Hole III & `sid 878` on Diorama II!) | `+36` | `model+2208` / `d3+600` | **`0x60dfa126`** | icon `wid 173` (`(48,sp)`, `523,186,106,32`, `gui_set_icon(0, RID)`, 10 stock RIDs `0x16fb..0x16f2`). **No dedicated text widget** (see §3.2) |
| **19 = Tile (c1 = Grain)** | `395, 230, 105, 30` | Color Filter (`sid 128`, Mono `pm=3`) | **Grainy Film I (`pm=12, var=1` → `sid 461`)**, GF II (`pm=12, var=2` → `sid 887`), Dramatic Tone II (`pm=17, var=2` → `sid 888`); other **28/31 ART slots = `3200` (`"--"`)** | `+38` | `model+2280` / `d3+672` | **`0x60df97a8`** | left icon `wid 145` (`(80,sp)`, `411,229,32,32`, 1-entry list `[0x18d0]` **"F"** circle); right short text `wid 187` (`(76,sp)`, `452,226,35,40`); **full-tile text `wid 200`** (`(92,sp)`, `395,230,105,30`, stock `"--"`) |
| **20 = Tile (c2 = Halation)** | `522, 230, 105, 30` | Mono Tone (`sid 129`, Mono `pm=3`) | **Grainy Film I (`pm=12, var=1` → `sid 463`)**, GF II (`pm=12, var=2` → `sid 889`), Dramatic Tone II (`pm=17, var=2` → `sid 890`); other **28/31 ART slots = `3200` (`"--"`)** | `+40` | `model+2304` / `d3+696` | **`0x60df9933`** | left icon `wid 146` (`(72,sp)`, `539,229,32,32`, 1-entry list `[0x18d1]` **"T"** circle); right short text `wid 176` (`(68,sp)`, `580,225,35,40`); **full-tile text `wid 201`** (`(88,sp)`, `522,230,105,30`, stock `"--"`) |

### 1.2 Navigation & Visibility in ART Mode (Already Visits All 4 Tiles!)

- **Controller:** `Func_Scp_Actuator` (`0x60de8de8` ctor, vtable `0x61140bc0`, global ptr `*(0x61fc3918)`).
- **Static grid descriptor:** `0x6113f2d0` (27 entries × 14 B: `{u16 default_sid, u16 up, u16 down, u16 left, u16 right, u16 dial_next, u16 dial_prev}`).
- **Dynamic SID array:** `obj + 92` (`u16[39]`), initialized from `0x6113f2d0` by `0x60de9e31` (`initActModeDetail`) and refreshed on mode/setting change by **`0x60de9e9f`** (`scp_update_act_mode_detail`). Sentinel **`3200` (`0x0c80`)** means disabled/unselectable: both `SsMenuLv_DtlScp_ok` (`0x60e4aee7`) and `scp_sub_dial` (`0x60de9593` / `0x60e4b194`) ignore `3200`.
- **Cursor movement (`up` `0x60de907e`, `down` `0x60de9166`, `left` `0x60de924e`, `right` `0x60de9355`, `main_dial` `0x60de943d`):**
  - `0x60dea468` (`scp_is_tile_enabled`, jump table `0x61140b40`): cursors `15..20` jump to `0x60dea488`, returning `0` when `obj+68 == 1` (ART mode, `pm` in 41-entry list `0x6113fd00`), `obj+76 == 1` (Color Creator `pm==21`), or `obj+80 == 1` (Underwater `pm==20`).
  - When `isTileEnabled == 0`, D-pad calls `0x60dea711` (`scp_adjust_move_cursor`) using ART table **`0x6113f54c`** (11 × 6 B `{from, to, adj}`: `(14,15)->17`, `(17,15)->14`, `(18,16)->14`) and main dial calls `0x60dea7cc` using **`0x6113f618`** (8 × 6 B: `(14,15)->17`, `(17,16)->14`).
  - `0x60de9b9b` (`scp_update_cursor_detail`) calls `0x60deac61`, which redirects only cursors `15`/`16` → `14` in ART mode and **keeps cursors 17, 18, 19, 20 selectable**.
  - **Key takeaway:** D-pad and main dial **already navigate across all four tiles 17, 18, 19, 20** in every ART slot while skipping 15 & 16. **Zero grid/navigation table edits are needed.**

---

## 2. Exact Firmware Mechanism & Root Causes of `(a)`, `(b)`, `(c)`

### 2.1 Dynamic SID Assignment (`0x60de9e9f`, `scp_update_act_mode_detail`)

`0x60de9e9f` reads `sid 111` (Picture Mode), stores `obj + 92` at `(8, sp)`, and populates offsets `+30..+40` (cursors `15..20`). For non-iAuto (`pm != 6`, path `0x60dea076..0x60dea24f`):
- **Cursor 17 (`(34, obj+92)`, `0x60dea0c7..0x60dea106`):** Scans 11-entry table `0x6113f940` (`8 B/entry: {u32 pm, u16 sid, u16 0}`), with a special check for `pm == 8` requiring `sid 363 == 1` (Pop Art I). Writes `1629` (Pop Art I), `1630` (Soft Focus), `665` (Partial Color), or `3200` for all other 28 ART slots.
- **Cursor 19 (`(38, obj+92)`, `0x60dea109..0x60dea178`):**
  - If `pm == 12` (Grainy Film): reads `sid 364` (variation) → `1 ? 461 : 887`.
  - Else if `pm == 17` (Dramatic Tone): reads `sid 368` (variation) → `1 ? 3200 : 888`.
  - Else scans 4-entry table `0x6113fb60` (`pm=3` → `128`; `pm=7` → `299`; etc.), default `3200`.
- **Cursor 20 (`(40, obj+92)`, `0x60dea17b..0x60dea1ed`):**
  - If `pm == 12` (Grainy Film): reads `sid 364` → `1 ? 463 : 889`.
  - Else if `pm == 17` (Dramatic Tone): reads `sid 368` → `1 ? 3200 : 890`.
  - Else scans 3-entry table `0x6113fb90` (`pm=3` → `129`; etc.), default `3200`.
- **Cursor 18 (`(36, obj+92)`, `0x60dea1f0..0x60dea24c`):**
  - Packs variation via 12-entry table `0x6113fda4` (`(var_sid << 16) | var_val`), then scans 45-entry table **`0x6113f9c8`** (`{u32 pm_or_packed, u16 add_effect_sid, u16 0}`).
  - Every one of the 31 ART slots maps to its stock Add-Effect SID (`0x172..0x5b5`), including **`0x16d0003 -> 0x036d (877)`** (Pin Hole III — repurposed by `feature_sharp_off`!) and **`0x2530002 -> 0x036e (878)`** (Diorama II — repurposed by `feature_border`!).
- Both iAuto (`0x60dea073`) and non-iAuto branches converge at **`0x60dea24f`** (`call 0x607f2719,[],4`), with `(8, sp) = obj + 92`.

### 2.2 Top Header Bar Builder (`0x60df85c6`, `scp_header_and_layout_builder`)

Dispatches on the active cursor via jump table `0x61153d54` and writes the SCP top-banner string ID (`u16`) to `*(28, sp)` via `lookup_u32_to_u16` (`0x60deae96`) at `0x60df8967`:
- **Case 17 (`0x60df8706..0x60df873f`):** `pm ∈ {0,1,2,5,7,21,27,9}` or `(pm==8 && sid 363==1)` → table `0x611519e0` (9 entries); all other ART slots clear `*(28, sp) = 0` (blank header).
- **Case 18 (`0x60df8742..0x60df8826`):** For ART modes, resolves packed `(pm, var)` via 27-entry table, looks up the Add-Effect SID in 31-entry table `0x61153c5c`, reads its current value, and maps `0..9` via `0x61151cb0` (10 Add-Effect title strings).
- **Case 19 (`0x60df886a..0x60df88d2`):** If `pm ∈ {3, 7, 12}` or `(pm==17 && sid 368==2)`, looks up `pm` in 4-entry table `0x61151d00` → **`0x0249`** (`"Color Filter"`).
- **Case 20 (`0x60df88d4..0x60df8936`):** If `pm ∈ {3, 12}` or `(pm==17 && sid 368==2)`, looks up `pm` in 3-entry table `0x61151d20` → **`0x024a`** (`"Monochrome Color"`).
- At **`0x60df896e`** (`mov (28,sp),a3; clr d0; add 3,a3; movbu d0,(a3)`), the top-banner string ID at `*(u16*)(28, sp)` is finalized and `(24, sp)` holds `model` (`*(u16*)(model + 1584)` = active cursor `0..26`).

### 2.3 Tile Data Builders (`model` object = `view + 48`)

Each builder writes a 24-byte tile record `{u16 state_or_rid, u8 type(=2), u8 style, u16 reserved, u16 val_idx, ...}` into `model`:
- **Style byte (`rec+3`):** `0` = disabled/grey, `1` = unselected white, `2` = selected orange/yellow (whenever `*(u16*)(model + 1584) == cursor`).
- **Tile 17 (`0x60dfa261`, `model + 2160`):** Sets `rec+0 = 1` (`pm=27`), `2` (`pm=8, var=1` or `pm=9`), or `0` (all other 28 ART slots).
- **Tile 18 (`0x60dfa126`, `model + 2208`):** Resolves packed `(pm, var)` via 27-entry table `0x61151d38`, reads the slot's Add-Effect SID from 31-entry table `0x61153c5c`, and maps its `0..9` value to a stock icon RID (`0x16fb..0x16f2`) via `0x611534c8` (selected, `style==2`) or `0x61153478` (unselected, `style==1`) into `rec+0`.
- **Tile 19 (`0x60df97a8`, `model + 2280`):** If `pm ∈ {3, (6 & sid211==3), 12, (17 & sid368==2)}`, reads proxy **`sid 130`** (prop `0x9651`), writes **`2288` (`0x08f0`)** to `rec+0`, and maps value `0..4` via `0x61153300` (`0→0 "N"`, `1→5 "Ye"`, `2→6 "Or"`, `3→7 "R"`, `4→4 "G"`) into `rec+6`. For all other 28 ART slots, `rec+0 = 0` (`"--"`).
- **Tile 20 (`0x60df9933`, `model + 2304`):** Same `pm` check, reads proxy **`sid 131`** (prop `0x9661`), writes **`2289` (`0x08f1`)** to `rec+0`, and maps value `0..4` via `0x61153348` (`0→0 "N"`, `1→1 "S"`, `2→2 "B"`, `3→3 "P"`, `4→4 "G"`) into `rec+6`. Other 28 ART slots → `rec+0 = 0` (`"--"`).
- *(Non-interactive / movie twin at `0x60dffxxx` — e.g. `0x60dff7e0..0x60dff900` — always writes `style = 1`, covers only 14 ART modes, and is never invoked by interactive LV-SCP; see `xpan_scp_tile.md`.)*

### 2.4 Tile Renderer (`0x60da4f02..0x60da5918`, `scp_pm_cluster_render`)

- Entry: `a0 = view` (saved at `(16, sp)`). Fetches 22 widgets via `0x60da3cdb`, hides `199`/`200`/`201`, then checks ART layout flag `(*(u8*)(view + 1643)) & 2` (`0x60da5027..0x60da5038`).
- In the ART branch (`0x60da503d`): sets `d3 = view + 1656` (**`= model + 1608`**, so **`model + 1584` (current cursor `u16`) is `*(u16*)(d3 - 24)`**!).
- Renders Tile 14 (`wid 180`), hides 11 Standard-mode widgets (`179, 181, 191, 177, 188, 184, 190, 189, 148, 174, 202`), and enters **`scp_pm_show_hook` (`0x60da50c7`)**.
- **After `0x60da50c7`:**
  - **Tile 17 (`0x60da50c7..0x60da5156`, `a3 = d3 + 552`):** If `(a3) != 0`: hides `178/199/147`, calls `gui_select_icon(wid 147, (a3)-1)` + `gui_set_icon_style(wid 147, (3,a3))`. Else (`== 0`): hides `147/178`, shows **`wid 199`** (`(28,sp)`), calls `0x60d18a33` (`"--"`), `fw_text_setter(199)`, `gui_set_text_style(199, (3,a3))`.
  - **Tile 18 (`0x60da5157..0x60da5184`, `a2 = d3 + 600`):** If `(a2) != 0`: shows **`wid 173`** (`(48,sp)`), calls **`gui_set_icon(wid 173, 0, (a2))`** + `gui_set_icon_style(wid 173, (3,a2))`. *(Never hides `wid 173` on `== 0`, because stock ART always supplies a non-zero Add-Effect RID.)*
  - **Tile 19 (`0x60da5185..0x60da522f`, `a3 = d3 + 672`):** Shows `wid 187`, hides `wid 200`. If `(a3) != 0`: calls `gui_select_icon(wid 145, extbu((a3)-2))`, styles `145` & `187`, and writes `0x610870c4 + ((6,a3) << 3)` (`"N","S","B","P","G","Ye","Or","R"`) to `wid 187`. Else: hides `145/187`, shows **`wid 200`** (`(92,sp)`), sets `"--"` + `gui_set_text_style`.
  - **Tile 20 (`0x60da5230..0x60da5296`, `a3 = d3 + 696`):** Same pattern with `wid 146` (`(72,sp)`), `wid 176` (`(68,sp)`), and full-tile text **`wid 201`** (`(88,sp)`). Note that non-zero `(a3)` jumps to **`0x60da588e`** (sharing the Standard-mode tail) and returns at **`0x60da5918`** (`ret [d2,d3,a2,a3], 140`).

### 2.5 OK Press, Sub-Dial & Picker Dispatch (and `canexec_get` Audit)

- **OK press (`SsMenuLv_DtlScp_ok`, `0x60e4ae76`):** Reads `g_direct_mode = obj+92[cursor]` via `vtable[1]` (`0x60de901f`, which first runs `scp_update_act_mode_detail`), skips if `3200`, stores `g_direct_mode` in **`0x61fc395c`**, and enters state 7.
- **State 7 entry (`0x60e4d301`, `~SsMenuLv_open_editor`):** Calls `group_state_lookup(group=18, state=*(u16*)0x61fc395c)` (`0x60e413de`), stores the returned viewer object in `0x61fc3920`, and dispatches event `38729` (`0x9749`).
- **Group 18 state table (`0x611808ac`, 196 × 24 B `{u32 state, u32 type, u32 sid, u32 viewer, u32 label, u32 0}`, via `0x611822d4[0x12]`):**
  - `0x611819fc` (`461`), `0x61181a14` (`887`), `0x61181a2c` (`888`): `{sid, 0x1a, sid, 0x3f, 0x17, 0}` — **shares `label = 0x17` with Monochrome Color Filter (`sid 128`, `0x6118129c`)!**
  - `0x61181a44` (`463`), `0x61181a5c` (`889`), `0x61181a74` (`890`): `{sid, 0x1a, sid, 0x3f, 0x18, 0}` — **shares `label = 0x18` with Monochrome Tone (`sid 129`, `0x611812cc`)!**
  - Also note: Group 18 **already** uses `{type=0x1a, sid, viewer=0x19, label}` (the vertical popup list viewer!) for 3 stock SCP items (`448`, `591`, `770`), and State 7's event forwarders (`0x60e4c9c4`, `0x60e4ca36`, `0x60e4ca76`) simply forward all key/dial events generically to `*(0x61fc3920)` via `screen_event` (`0x60e41568`).
- **`viewer = 0x3f` (`Direct_Mode_Base_Viewer`, `0x60df0d9d` → `0x60df190c` → `0x60df4e27`):**
  - Looks up `label` in the 74-entry × 52 B descriptor table **`0x6114fd10`** (returned by `0x60df510b` via `0x61150c4c`):
    - `label 0x17` (`0x61150224`): icon lists `0x6114c764`/`0x6114c7a0` (`0x216..0x21a` / `0x20c..0x210`), text `0x6114c7dc` (`0x0b0e`, `0x007c`, `0x0078`, `0x007a`, `0x0076` → `"N:Look"`, `"Ye:Yellow"`, `"Or:Orange"`, `"R:Red"`, `"G:Green"`).
    - `label 0x18` (`0x61150258`): icon lists `0x6114c818`/`0x6114c854` (`0x21b..0x21f` / `0x211..0x215`), text `0x6114c890` (`0x0b0f`, `0x007b`, `0x0075`, `0x0079`, `0x0076` → `"N:Look"`, `"S:Sepia"`, `"B:Blue"`, `"P:Purple"`, `"G:Green"`).
- **`canexec_get` (`0x607b3b80` → `0x607b3bf4` → `0x6081fad2` → `0x6082224c`):**
  - Audited all 604 entries of `0x60ad0c48`, all 186 entries of `0x60467058`, and all 4 custom hooks at `0x604464bc` (`0x6f, 0x1f9, 0x1fa, 0x4`).
  - **None of our Film Sim SIDs (`461, 463, 887, 888, 889, 890, 462, 464, 877, 878`) appear in any `canexec` blocklist!** All return `1` (always allowed in every ART mode).
- **Sub-dial (`0x60de9593`):** For SIDs not in the special hash table `0x61140a40`, turning the dial calls `setting_manager` vtable[0] directly on `obj+92[cursor]`. Direct dial-cycling therefore works out-of-the-box for `461, 463, 889, 890, 877, 878` across all 31 ART slots once `obj+92[17..20]` holds those SIDs.

### 2.6 Summary of Exact Root Causes on `v0.5.0-rc9`

1. **Quirk (a):** `scp_update_act_mode_detail` (`0x60de9e9f`) still maps cursor 18 to stock ART Add-Effect SIDs (`0x6113f9c8`) across all 31 slots (including `877` on Pin Hole III and `878` on Diorama II), and `0x60dfa126` draws the stock Add-Effect RID onto `wid 173`.
2. **Quirk (b):** `0x60de9e9f` and `0x60dfa261` only enable cursor 17 on Pop Art I (`1629`), Soft Focus (`1630`), and Partial Color (`665`); the other 28 slots write `3200` (`"--"`).
3. **Quirk (c):** Three independent pieces collide:
   - **Header label:** `0x60df88c6` / `0x60df892c` emit string IDs `0x0249` / `0x024a`, which `art_ux.s` (`ux_str_tbl`) renames globally to `"Grain"` and `"Halation"` whenever `LOOKS.BIN` is loaded *(note: this also leaks `"Grain"`/`"Halation"` onto Monochrome `pm=3` SCP headers today unless scoped!)*.
   - **Tile preview ("F" & "T" circles):** `wid 145` (`0x6108d0cc`, list `0x61088aac = [0x18d0]`) and `wid 146` (`0x6108d124`, list `0x61088ac0 = [0x18d1]`) are 1-image widgets hardwired to the `"F"` and `"T"` circle bitmaps, while `0x60df97a8`/`0x60df9933` read proxy `sid 130`/`131` and map `0..4` to `"N"/"Ye"/"Or"/"R"/"G"` & `"N"/"S"/"B"/"P"/"G"` via `0x610870c4` — AND only activate on Grainy Film I/II and Dramatic Tone II (showing `"--"` on the other 28 ART slots, and binding GF II / DT II to `887/889` and `888/890`!).
   - **Wrong picker options:** Group 18 (`0x611808ac`) gives `461/887/888` and `463/889/890` `viewer = 0x3f` with `label = 0x17` and `0x18` (shared with Monochrome Filter/Tone in `0x6114fd10`). `feature_art_ux` only patched `viewer = 0x19` popup descriptors (`0x6122a100`) and the ART sidebar (`0x60fbb644`/`0x60fbcf14`), never Group 18 or `0x6114fd10`.

---

## 3. Feasibility & Hook / Data Architecture

Because every single component in the LV-SCP pipeline lives in **Section 6** and `canexec_get` already allows all Film Sim SIDs, fixing **(c)** and repurposing **(a)** & **(b)** across **all 31 assigned Film Sim slots** (with **100% stock fallback** when `LOOKS.BIN` is absent, the current ART slot is unassigned, or `pm` is Monochrome/Standard) is completely feasible in **4 tiny Sec 6 hooks** (one of which — `scp_pm_show_hook` at `0x60da50c7` — is already installed!).

### 3.1 Clean Hook Points (All Section 6, Zero Section Gates)

1. **Dynamic SID hook at `0x60dea24f`** (in `scp_update_act_mode_detail`, right after the iAuto & non-iAuto branches converge; displaced 7 B: `call 0x607f2719,[],4`):
   - Frame: `[d2,d3,a2,a3],52`, `(8,sp) = obj + 92`.
   - Calls a shared `ux_art_slot_active` helper (reads `sid 111` + active variation prop `0x44c1`, checks `P_SD_STATE == 1`, `P_LOOKS_PTR != 0`, `slot < n_looks`, `name[0] != 0` — identical check to `scp_tag_to_badge`).
   - If assigned Film Sim active, writes our 4 chosen Film Sim SIDs into:
     - `(34, a0)` = **Cursor 17 (Tile b)** (e.g. `SID_GLOW = 890` or `SID_SHARP = 877`)
     - `(36, a0)` = **Cursor 18 (Tile a)** (e.g. `SID_HAL_COLOR = 889` or `SID_BORDER = 878`)
     - `(38, a0)` = **Cursor 19 (Tile c1)** = **`461` (Grain)**
     - `(40, a0)` = **Cursor 20 (Tile c2)** = **`463` (Halation)**
   - Immediately enables both **OK picker** and **sub-dial live cycling** for all 4 tiles across all 31 assigned Film Sim slots!
   - If not assigned (Monochrome, Standard PM, unassigned ART slot, no `LOOKS.BIN`) → untouched stock `obj+92[17..20]`.

2. **Top Header Bar hook at `0x60df896e`** (in `scp_header_and_layout_builder`, right after `lookup_u32_to_u16`; displaced 6 B: `mov (28,sp),a3; clr d0; add 3,a3; movbu d0,(a3)`):
   - `(24, sp) = model`, so `cursor = *(u16*)(model + 1584)`; `(28, sp)` points to the `u16` header string ID.
   - If `ux_art_slot_active` and `cursor ∈ {17, 18, 19, 20}`, overwrite `*(u16*)(28, sp)` with the tile's Film Sim string ID (e.g. `0x7f25` `"Glow"`, `0x7f0e`/`0x7f29`/`0x7f2b`, `0x0249` `"Grain"`, `0x024a` `"Halation"`).
   - *(Bonus fix for Monochrome `pm=3`: if `art_ux.s` scopes `0x0249`/`0x024a` away from `pm=3` or uses dedicated `0x7fxx` IDs for SCP/ART Grain & Halation instead of hijacking stock `0x0249`/`0x024a`, Monochrome keeps `"Color Filter"` / `"Monochrome Color"` cleanly!)*

3. **Tile Visual Renderer — extend existing `scp_pm_show_hook` at `0x60da50c7`** (no need to hook the 4 data builders `0x60dfa261/126/97a8/9933`!):
   - `scp_pm_tag_hook` (`0x60df955e`) **already** stamps `(2, d3 + 432) = 2` iff the current ART slot is an assigned Film Sim! That gives `scp_pm_show_hook` a zero-cost, 100%-exact gate.
   - At `0x60da50c7`: `(16,sp) = view`, `d3 = view + 1656 = model + 1608`, so **`active_cursor = *(u16*)(d3 - 24)`**.
   - When `(2, d3 + 432) == 2`:
     1. Run existing Film Sim badge draw on Tile 14 (`wid 180` / `202`).
     2. Read each of the 4 tile SIDs directly via `setting_manager` (or lock-free `prop_getter`!).
     3. Compute `style = (active_cursor == tile_cursor) ? 2 : 1` for each of tiles `17, 18, 19, 20`.
     4. Render all 4 tiles (see §3.2 options below) and **`jmp 0x60da5918`** (`ret [d2,d3,a2,a3], 140`), bypassing stock tiles `17..20` completely!
   - When `(2, d3 + 432) != 2` (unassigned ART slot / no `LOOKS.BIN`): falls through to `0x60da50ce` → 100% stock rendering.

4. **OK Picker Hook at `0x60e4d303`** (`~SsMenuLv_open_editor`, displaced 7 B: `call 0x60e413de,[d2,d3,a2,a3],52`, `d0 = 18`, `d1 = g_direct_mode = *(u16*)0x61fc395c`) — see two picker architectures in §3.3.

---

### 3.2 Tile Visual Rendering Options (Constraints on Widgets `145/146/147/173/176/179/187/199/200/201`)

| Option | Tile 17 (b) (`395,186`) | Tile 18 (a) (`523,186`) | Tile 19 (c1 = Grain) (`395,230`) | Tile 20 (c2 = Halation) (`522,230`) | Pros / Cons |
|---|---|---|---|---|---|
| **R1 — Full-Tile Text (Recommended for v1)** | Hide `147`, show **`wid 199`** (`395,186,105,30`) | Hide `173`, borrow hidden Standard text **`wid 179`** (`(20,sp)`) moved to `(522,186,105,30)` via `WG_SET_RECT` (saved/restored in `P` via `scp_pm_rect_hook`, identical to `wid 202`!) | Hide `145`/`187`, show **`wid 200`** (`395,230,105,30`) | Hide `146`/`176`, show **`wid 201`** (`522,230,105,30`) | **Zero custom icon bitmaps**, fits clean `"G:Look"`, `"G:High"`, `"H:Med"`, `"Gl:Blm"`, `"HC:Red"`, `"Sh:Cam"`, `"Bd:+2"` in 105×30 px; native `gui_set_text_style` orange cursor highlight; works for 5-value AND 11-value (Border) settings. |
| **R2 — Custom Icons (`osd_icon_hook`)** | `wid 147` (`106×32`) via `gui_set_icon(0, custom_RID)` | `wid 173` (`106×32`) via `gui_set_icon(0, custom_RID)` | `wid 145` (`32×32`) `"G"` circle via `gui_set_icon` + `wid 187` (`35×40`) short text, OR hide `145/187` & use `wid 200` | `wid 146` (`32×32`) `"H"` circle via `gui_set_icon` + `wid 176` (`35×40`) short text, OR hide `146/176` & use `wid 201` | Looks closest to stock ART tiles on `17`/`18`. **Constraint:** `wid 187`/`176` are only **35 px wide** — `"Look"`/`"High"`/`"Bloom+"` will clip (max 2–3 narrow chars like `"Lk"`, `"Hi"`, `"Md"`, `"--"`), whereas `105×30` text widgets `199/200/201` or `106×32` dynamic icons on `147/173` have 3× the width. |

- **Note on `wid 173` (`(48,sp)`):** Always hide `wid 173` explicitly in R1 (stock doesn't hide it when `d3+600 == 0`) AND restore `wid 179`'s stock rect in `scp_pm_rect_hook` (`0x60da4fe3`, just like `wid 202` via 9 bytes in `P`).
- **Note on `fw_text_setter` (`0x60d480fe`):** Accepts a null-terminated UTF-16LE buffer (`a1`) directly, just like `0x60da51db` (`0x610870c4 + (idx << 3)`)! No `0x60d18a33` formatting needed — a compact table of UTF-16LE literals in `UX_MENU_DATA_AT` works directly.

---

### 3.3 Picker Architectures for OK Press (Options A vs B)

| | **Option A — Reuse `viewer = 0x19` Popup List (Recommended first)** | **Option B — Native `viewer = 0x3f` Bottom Strip** |
|---|---|---|
| **How it works** | Hook `0x60e4d303` (`~SsMenuLv_open_editor`). When `ux_art_slot_active` and `d1` (`g_direct_mode`) is one of our 4 Film Sim SIDs, construct/return the viewer via a synthetic `{state, 0x1a, sid, 0x19, art_popup_label, 0}` record (or jump into `0x60e413de`'s creator) pointing straight at our **already-built** `POPUP_TBL_AT` (`0x6122a100`) descriptors (`0x69` Grain, `0x6d` Halation, `0x6e` Halo Color, `0x70` Glow, `0x76` Sharpness, `0x77` Border)! | Hook `0x60df4ea6` (inside `direct_mode_viewer_init`) or rewrite spare ART Add-Effect labels in `0x6114fd10` (`0x3b..0x50` — 18 spare 52 B descriptors!) to point at custom 52 B descriptors using our existing `art_ux` UTF-16 banner strings (`0x0afc..0x0b05`, `0x7f01..0x7f36`) + custom/dynamic icons via `osd_icon_hook` (`0x60d05896`). |
| **Icon cost** | **Zero custom picker icons!** Full text option rows (`Look / Off / Low / Med / High`, `Bloom / Bloom+ / Clarity`, `Border -5..+5`). | Requires 1 selected + 1 unselected icon RID per option (5–11 pairs per setting; must synthesize text pills via `osd_icon_hook` or allocate RIDs). |
| **Value count support** | Arbitrary (already proven for 5-value Grain/Halation/Glow/HaloColor/Sharpness AND **11-value Border**!). | Works for 5-value & 11-value strips, but needs an icon RID for every value. |
| **Stock fallback** | 100% stock: when `ux_art_slot_active == 0` (Monochrome `pm=3`, unassigned ART, no `LOOKS.BIN`), calls stock `group_state_lookup(18, d1)` untouched (`461/463` never reached in Mono anyway, and `128/129` stay stock). | Same 100% stock fallback if gated on `ux_art_slot_active`. |
| **Risk / verification needed** | Group 18 already uses `{type=0x1a, viewer=0x19}` on 3 stock SCP items (`448, 591, 770`), and state 7 forwards events generically (`0x60e4ca76`). **Must verify in `om-emu`** that D-pad Up/Down + OK + Menu/Back inside state 7 closes cleanly back to SCP and redraws the tile. | Native SCP bottom-strip lifecycle already matches `461/463`, zero state-7 lifecycle surprises, higher code/icon complexity. |

---

### 3.4 Recommended 4-Tile Assignment & Constraints

- **Cursor 19 (Tile c1):** **`sid 461` — Grain** (`Look / Off / Low / Med / High`, 5 values).
- **Cursor 20 (Tile c2):** **`sid 463` — Halation** (`Look / Off / Low / Med / High`, 5 values).
- **Cursor 17 (Tile b) & Cursor 18 (Tile a):** Any two of our Film Sim settings — strongest candidates:
  - **`sid 890` — Glow** (`Look / Off / Bloom / Bloom+ / Clarity`, 5 values, always present in `feature_art_ux`)
  - **`sid 889` — Halo Color** (`Look / Red / Orange / Warm / Gold`, 5 values, always present)
  - **`sid 877` — Sharpness** (`Look / Off / Low / Med / Camera`, 5 values, requires `feature_sharp_off` selected)
  - **`sid 878` — Border** (`Off / +1..+5 / -1..-5`, 11 values, requires `feature_border` selected; works seamlessly with R1 full-tile text + Option A `viewer=0x19` popup + sub-dial!).
  - **Constraint for optional modules (`877` / `878`):** `patch.py` already tracks `sharp_row = "feature_sharp_off" in selected` and `border_row = "feature_border" in selected`; if a build omits one of them, fall back to `890`/`889` (or disable that tile with `3200`).
  - **Pin Hole III / Diorama II safety:** On unassigned Pin Hole III (`pm=13, var=3`) or Diorama II (`pm=15, var=2`), stock `0x6113f9c8` maps cursor 18 to `877` / `878`. Since `ux_art_slot_active == 0` on unassigned slots, stock behavior runs (and if `LOOKS.BIN` is loaded on an assigned slot, our hook explicitly assigns our chosen 4 SIDs).
- **Sec 6 Space Cost:**
  - 4 hooks + `ux_art_slot_active` reuse + R1 renderer + compact UTF-16LE label table ≈ **~500–750 B** code/data.
  - Fits inside `feature_art_ux`'s existing Sec 6 ext windows (`UX_CODE_AT 0x6121d000..0x6121f000`, `UX_MENU_DATA_AT 0x6121f000..0x61224000`), with additional free windows at `0x61229e00..0x6122a000` (512 B) and `0x61227610..0x61227800` (496 B) if needed.
  - **RAM (`P` block):** Only 9 extra bytes needed if borrowing `wid 179` for Tile 18 (`P+252..259` saved rect + `P+260` moved flag, right after `P_SCP_RECT=240` / `P_SCP_MOVED=248`).
  - **Section gates:** **0** (all hooks and targets are in Section 6).

---

## 4. Verified E140 Symbols & Emulator Verification Checklist

### 4.1 Verified E140 Symbols (`analysis/guess`, promoted to `port/config/e140_atlas.json`)

| Address | Symbol | Role |
|---|---|---|
| `0x60de8de8` | `Func_Scp_Actuator_ctor` | LV-SCP grid controller constructor (vtable `0x61140bc0`) |
| `0x60de9593` | `scp_sub_dial` | Sub-dial handler (cycles `obj+92[cursor]` via `setting_manager`) |
| `0x60de9b9b` | `scp_update_cursor_detail` | Refreshes active cursor & writes `sid 294` |
| `0x60de9e9f` | `scp_update_act_mode_detail` | Populates dynamic `obj+92[0..38]` SIDs per Picture Mode (hook `0x60dea24f`) |
| `0x60dea468` | `scp_is_tile_enabled` | Per-cursor enablement check (`15..20` → `0` in ART) |
| `0x60dea711` | `scp_adjust_move_cursor` | D-pad cursor jump table (`0x6113f54c`) skipping 15 & 16 in ART |
| `0x60df85c6` | `scp_header_and_layout_builder` | SCP top-banner title string builder (hook `0x60df896e`) |
| `0x60df97a8` | `scp_filter_tile_builder` | Cursor 19 (Color Filter) tile builder (`model+2280`) |
| `0x60df9933` | `scp_tone_tile_builder` | Cursor 20 (Mono Tone) tile builder (`model+2304`) |
| `0x60dfa126` | `scp_art_effect_tile_builder` | Cursor 18 (ART Add-Effect) tile builder (`model+2208`) |
| `0x60dfa261` | `scp_art_sub_tile_builder` | Cursor 17 (ART sub-effect) tile builder (`model+2160`) |
| `0x60da4f02` | `scp_pm_cluster_render` | Renders SCP PM/ART cluster widgets (`d3 = view+1656 = model+1608`) |
| `0x60da66b9` | `gui_set_text_style` | Applies SCP text highlight style (`0`=grey, `1`=white, `2`=orange) |
| `0x60e7759f` | `gui_set_str_id` | Binds string ID (`d0`) to text widget (`a0`) |
| `0x60df4e27` | `direct_mode_viewer_init` | `viewer = 0x3f` bottom-strip picker init (`0x6114fd10`) |
| `0x6113f2d0` | `scp_grid_table` | 27 × 14 B static SCP grid navigation & default SID table |
| `0x6114fd10` | `direct_mode_viewer_table` | 74 × 52 B `viewer = 0x3f` bottom-strip descriptor table |
| `0x611808ac` | `group18_scp_states` | 196 × 24 B Group 18 SCP OK-picker state table |

### 4.2 `om-emu` Verification Plan (for Implementation Phase)

1. **Assigned Film Sim ART slot (e.g. Pop Art I = Slot 0, NOT Grainy Film I!):**
   - Open LV-SCP, verify Tile 14 shows Film Sim badge and Tiles 17, 18, 19, 20 ALL show Film Sim labels/values (no `"--"`, no `"F"`/`"T"` circles, no stock Add-Effect icon).
   - Navigate with D-pad across 14 → 17 → 18 → 19 → 20; verify top header bar shows each Film Sim setting title and active tile highlights orange.
   - Turn sub-dial on each of 17, 18, 19, 20; verify value cycles live and persists.
   - Press OK on each of 17, 18, 19, 20; verify picker opens with the exact Film Sim options (`Look / Off / Low / Med / High`, etc.), selection updates tile & setting, and OK/Menu returns cleanly to LV-SCP.
2. **Grainy Film I / II & Dramatic Tone II:** Verify Tiles 19 & 20 always edit `461` (Grain) & `463` (Halation), NOT `887/888/889/890`.
3. **Stock fallback checks:**
   - **Monochrome (`pm = 3`):** Verify Tiles 15–20 render stock Sharpness/Contrast/Saturation/Gradation/Filter("F")/Tone("T"), stock headers, and stock `viewer=0x3f` pickers, with `wid 179` & `wid 202` rects restored cleanly.
   - **Unassigned ART slot** (or `LOOKS.BIN` absent): Verify 100% stock ART SCP tiles and pickers.
