# Photo Borders — Phase 2: Live-View Border Band / Frame Guide Preview (`#144`)

> **Status:** Complete MN10300 / E140 v1.1 reverse-engineering specification — ready for implementation inside `feature_border` (`port/patches/feature_border/`).
> **Evidence labels:** Every claim is explicitly labelled `camera-tested` (observed on a real E-M10 IV), `emulator-only` (observed in `om-emu`), or `analysis/guess` (static disassembly of `OLY_E_140_1100_0000_0000.BIN`).
> **Companion doc:** [photo_borders.md](photo_borders.md) covers Phase 1 (JPEG border pass `bd_run` + `cr_bdc`, SID 878 → `0xF5F1 idx 11`, ART Image Menu row, `ux_border_level`).

---

## 1. Architecture Summary — Why E140 Differs from OM-3

OM-3 (`TruePic X`, `refs/caduceus-om3/firmware/src/editor.s` `bl_gv`/`bl_tail` + `crop.s` `cr_gm`) draws its Live View Displayed Grid from a 68-byte vector table (`{grid_val, V_rects[5], H_rects[3]}`) and therefore hijacks the Displayed Grid setting to draw 2 px inner-edge border frame lines (which suppresses the user's framing grid while a border is active).

**E140 (`TruePic VIII`) does NOT have a vector grid table for Live View** (`analysis/guess` + `emulator-only`):
- E140 draws its Live View Displayed Grid using **pre-baked fmt-14 OSD bitmaps** (RIDs `0x176c..0x17df`, `0x1a6b..0x1a6e`) bound to a full-screen `GPicture` widget (**Widget 26**) on the Live View panel (`0x60d97ecd`).
- Note: E140's `~grid_draw_lookup` (`0x60defbf1`, Sec 6) is a **separate UI panel** (prints `"Line = %d, orientation_value "` @ `0x61146d14`, only 4 grid keys `{8, 6, 5, 7}`, writes `u8` to `a3+396..399`), **NOT** the Live View shooting grid (`analysis/guess`).
- **Crucial E140 discovery:** The Live View panel has a **second, completely unused full-screen `GPicture` widget — Widget 29** — wired end-to-end through its own **dead 8-byte Topic 39 model builder (`0x60e2755c`)** and **own panel updater (`0x60d9a18b`)** with **Palette 6** already bound (`analysis/guess` + `emulator-only`)!

### Design Decision: Unused Widget 29 + Direct `GD_FillRect` (`0x60d083f8`)
1. **Hook 1 (`0x60e2755c`, Sec 6):** Replace the dead 8-byte Topic 39 `+260` (`obj+1820`) builder stub with `lv_bdr_build`. When active, pack `{disp_mode, is_black, aspect_idx, level_idx}` into a 16-bit tag `0xB000..0xB2FF` and write it to `*(u16*)(obj+1820)` (and cache in `P+250`). Stock Topic 39 `memcmp` automatically detects ANY change (level, aspect, LCD↔EVF, Picture Mode, Movie/Stills) and publishes Topic 39 to the LV panel.
2. **Hook 2 (`0x60d9a1b6`, Sec 6):** Inside Widget 29's panel updater `0x60d9a18b`, intercept `gui_set_icon(widget_29, 0, tag)` when `(tag & 0xFC00) == 0xB000`. Cache `tag` to `P+250` and bind Widget 29's image pointer directly via stock `widget_set_image_ptr(widget_29, 0, &lv_bdr_ptr_ptr)` (`0x60d444de`) — pointing to a static 24-byte `fmt=10` fake header in flash (marks Widget 29 transparent so background/grid underneath always repaints cleanly with zero ghosting, and unconditionally invalidates Widget 29 on every update). Does **not** touch `osd_bitmap_get` (`0x60d0c509`), so **zero conflict with `--xpan`**.
3. **Hook 3 (`0x60d058a0`, Sec 6):** Inside `osd_icon_draw` (`0x60d05896`, immediately after `feature_art_ux`'s `osd_icon_hook`), match `a1 == &lv_bdr_ptr_ptr` and draw the border bands directly onto `gc` via stock clipped `GD_FillRect` (`0x60d0c664` → `0x60d0c5c1` → `0x60d083f8`) using **Palette 6** translucent white/black + 1 px crisp inner edge (or optional 2 px inner-edge frame line).

**Major advantages over OM-3's grid hijack:**
- **ALL 7 stock Displayed Grids (Off, Rule of Thirds, Golden, 6×4, Scale, Diagonal, Movie Frame) stay 100% stock and render simultaneously** on Widget 26 alongside our border preview on Widget 29!
- **Real translucent White vs Black border bands** matching the exact JPEG border thickness `B` (not just monochrome lines), visually distinguishing White (`+1..+5`) from Black (`-1..-5`) in Live View!
- **All 3 hooks are in Section 6** → **ZERO early-section gates**, **ZERO RAM buffers**, **ZERO `.text` writes**, **ZERO bitmap blobs** (~650 B total in `reloc` v2).

---

## 2. Verified E140 Live View Grid & Widget 29 Pipeline

### 2.1 Displayed Grid SIDs & Properties (`analysis/guess`)
| Setting | SID | Prop Key / Idx | SID Table Entry | Validator Rec | Valid Values |
|---|---|---|---|---|---|
| Stills Displayed Grid | `155` | `0x97f1` idx `0` | `0x604d8a80` | rec `472` (`0x604cdf00`) | `[0, 5, 6, 1, 7, 8, 9]` (`0`=Off, `1`=Thirds, `5`=6×4, `6`=Golden, `7`=Scale, `8`=Diagonal, `9`=Movie) |
| Movie Displayed Grid | `447` | `0xd7c1` idx `0` | `0x604d8f10` | rec `611` | `[0, 5, 6, 1, 7, 8, 9]` |
| Grid Display Color | `1118`, `1400..1407` | `0x5251`, `0x5031..` | — | — | Written by `0x60e2779a` → `model+1824..1836` → CLUT `124..126` of Palettes 6/9/12 via `0x60d9a1d2` |
| Stills Aspect Ratio | `270` | `0x3081` idx `0` | `0x604d8c4c` | `0x604ce3f0` | Stock `[1,3,2,4,9]`; `--xpan` `[1,3,2,4,9,6,7]` (`1`=4:3, `2`=3:2, `3`=16:9, `4`=1:1, `9`=3:4, `6`=XPan 65:24, `7`=21:9) |
| Picture Mode | `111` | `0x9481` idx `0` | — | — | `9`=Color Creator; `100..130`=ART slots (verified in `feature_caduceus`) |
| Movie Flag / Mode | `44` | `0x8551` idx `0` | — | — | `0`=Stills, `1`=Movie (checked at `0x60e27256` & `0x60e272d4`) |
| Border Setting (`#144`) | `878` | `0xf5f1` idx `11` | `0x604d95cc` | rec `550` (`0x604d19cc`) | `[0..10]` (`0`=Off, `1..5`=-1..-5 Black, `6..10`=+5..+1 White; decoded by `ux_border_level`) |

### 2.2 Live View Model Builder Loop & Topic 39 Pub/Sub (`analysis/guess` + `emulator-only`)
- **Builder dispatch loop (`0x60e2065f..0x60e20924`, Sec 6):**
  - Calls all **123** model builders in function-pointer table `0x61fc2f0c` via `calls (a1)` (`0x60e2069e`), passing `a0 = model_obj`.
  - Relevant table entries:
    - `0x61fc308c` → `0x60e271af`: Displayed Grid builder → writes `u16` RID to `obj+1560` (Topic 39 `+0`).
    - `0x61fc3094` → **`0x60e2755c`**: **Dead 8-byte stub** (`clr d0; movhu d0, (1820, a0); retf [], 0`) → sole writer of `obj+1820` (Topic 39 `+260`) across the entire firmware (`fw.py find 701c07` = 1 hit).
    - `0x61fc309c` → `0x60e27564`: Metering Marks builder (hooked by `--xpan` `xpan_mt_hook` at `0x60e276e9`) → writes `u8` to `obj+1562` (Topic 39 `+2`).
  - **Automatic diff + publish (`0x60e208ee..0x60e20924`):** `memcmp` (`0x600dadeb`) compares the 280-byte Topic 39 payload (`obj+1560..1839`) against snapshot `0x6246d3a4`. Whenever ANY byte changes (including `obj+1820`!), it copies the snapshot and publishes Topic 39 (`call 0x60cfa607(39, buf, 280)`).
  - Verified live in `om-emu` (`emulator-only`): `0x60e2755c` executes on LV boot and on every setting change (`SET:155=*`, `SET:270=*`, etc.).

### 2.3 Sole Live View Panel Consumer & Widget 29 (`analysis/guess` + `emulator-only`)
- Audited all 9 callers of `0x60cfa5ef` for Topic 39 (280 B): **only panel `0x60d97ecd`** (194 widgets, `.data` table `0x61fb9750` = flash `0x60260a10`, Sec 6) consumes Topic 39 `+0` (`panel+2092` → Widget 26) and Topic 39 `+260` (`panel+2352` → Widget 29).
- Panel refresh handlers `0x60d9846b/72/79` and `0x60d98a3f/46/4d` call in order:
  1. `0x60d9a0fb` → Widget 30 (Metering Marks, `panel+2094`)
  2. `0x60d9a144` → Widget 26 (Displayed Grid, `panel+2092`, descriptor `0x61076e90`, type `0x8003` `GPicture`, rect `0x61076002` `(0,0,640,480)`)
  3. **`0x60d9a18b` → Widget 29** (`panel+2352`, descriptor `0x61076f40`, type `0x8003` `GPicture`, rect `0x61076022` `(0,0,640,480)`):
     ```asm
     60d9a18b: mov a0, d2                 ; d2 = panel
     60d9a18d: mov 29, d0
     60d9a18f: call 0x60d97ecd,[],0       ; a0 = widget_29
     60d9a194: mov 2352, a2
     60d9a197: add d2, a2                 ; a2 = panel + 2352
     60d9a199: movhu (a2), d0
     60d9a19b: mov a0, a3                 ; a3 = widget_29
     60d9a19c: cmp 0, d0
     60d9a19e: bne 0x60d9a1a9
     60d9a1a0: call 0x60e775d5,[d2,d3,a2],16  ; gui_set_visible(widget_29, 0)
     60d9a1a7: bra 0x60d9a1cf
     60d9a1a9: mov 1, d0
     60d9a1ab: call 0x60e775d5,[d2,d3,a2],16  ; gui_set_visible(widget_29, 1)
     60d9a1b2: movhu (a2), d1                 ; d1 = *(u16*)(panel+2352)
     60d9a1b4: mov a3, a0                     ; a0 = widget_29
     60d9a1b5: clr d0                         ; d0 = 0 (state 0)
     60d9a1b6: call 0x60e77623,[d2,a2],12     ; <--- HOOK 2 (gui_set_icon)
     60d9a1bd: mov d2, a0
     60d9a1bf: call 0x60d9a1d2,[d2,d3,a2,a3],20 ; updates CLUT 124..126
     60d9a1c4: clr d0
     60d9a1c5: mov 6, d1
     60d9a1c7: mov a3, a0
     60d9a1c8: call 0x60e7783a,[d2,d3,a2],16  ; set widget_29 state-0 palette = 6
     60d9a1cf: ret [d2,a2,a3],16
     ```
- **Z-order & Palette 6 guarantee (`analysis/guess` + `emulator-only`):**
  - `widget_set_image_ptr` (`0x60d444de`) only marks `widget_29` dirty (`0x60cfa3fb`), it does not paint synchronously; `0x60e7783a(widget_29, 0, 6)` completes before the GUI paint pass runs.
  - Inside `GPicture::Draw` (`0x60d43d75..0x60d43daa`), the widget's palette ID (`6` from `0x60d44713(widget, 0)`) is fetched via `0x60d52049(6)` and bound to `gc` via `0x60d51f46(gc, pal)` **before** `osd_icon_draw` (`0x60d05896`) is invoked at `0x60d44043`.
  - In `om-emu`, `Widget 26` and `Widget 29` live bounds are identical: `(0, 0, 720, 480)` on `tft` (LCD) and `(0, 0, 640, 480)` on `evf` (EVF), with `gc` origin `(0, 0)` and clip rect `[0, 0, 719, 479]` / `[0, 0, 639, 479]` (`emulator-only`).
- **Transparency & zero-ghosting guarantee (`analysis/guess`):**
  - `widget_set_image_ptr` (`0x60d444de..0x60d44537`) sets `*(widget+172) = &lv_bdr_ptr_ptr` and **unconditionally** invalidates Widget 29 (`0x60d4453c` → `0x60d00949` → `0x60cfa3fb`) whenever `old_ptr != 0 || new_ptr != 0` — meaning changing border level (`+1` → `+2`), color (White ↔ Black), aspect (`4:3` → `16:9`), or display (LCD ↔ EVF) ALWAYS triggers a full repaint even though the pointer `&lv_bdr_ptr_ptr` itself does not change!
  - `0x60d4453c` returns `1` (**transparent**, `0x60d44655`) rather than `2` (opaque, `0x60d44651`) whenever:
    - `state[0].rid == 0 && state[0].bg_color == -1` (lines `0x60d44558..0x60d4456c`), OR
    - `(*(widget+172))->fmt` is in `{10..17, 26, 27}` (lines `0x60d44589..0x60d445b6`).
  - Setting `lv_bdr_fake_hdr.fmt = 10` (`w = 640, h = 480, bpp = 8, flags = 1`) guarantees `0x60d4453c == 1` on every path → the GUI compositor always redraws live view / Widget 26 grid underneath before invoking Widget 29, preventing any ghosting.
  - When border turns OFF (`tag == 0`), `0x60d9a19c..0x60d9a1a7` calls `gui_set_visible(widget_29, 0)`, which hides Widget 29 and invalidates its rect, erasing the border completely.

---

## 3. Exact Display Modes, Picture Geometry, Thickness & Palette 6 Colors

### 3.1 Display Mode Selection (`analysis/guess`, verified at `0x60e274c3..0x60e27515`)
Matches stock `0x60e271af` exactly (where `a0 = model_obj`, `s = model_obj + 1392`):
- **Mode `0` — Rear LCD (`720×480`, 3:2 TFT, square px):**
  - `*(u32*)(obj + 2692) == 1`, OR
  - `*(u32*)(obj + 2692) == 5 && *(u32*)(obj + 1392 + 56) in {1, 2}` (when `*(u32*)(obj + 1020) != 1`).
  - Stock table `0x6116fbd8` (`0x176c..0x1785`). Measured in `om-emu`: `720×480` (`emulator-only`).
- **Mode `2` — HDMI 16:9 TV (`720×480` anamorphic, horizontal DAR `≈ 27/32`):**
  - `*(u32*)(obj + 2692) != 1 && *(u32*)(obj + 1020) == 1`.
  - Stock table `0x6116fc20` (`0x17c2..0x17df`).
- **Mode `1` — EVF (`640×480`, 4:3 OLED, square px):**
  - `*(u32*)(obj + 2692) == 4`, OR `*(u32*)(obj + 2692) == 5 && *(u32*)(obj + 1392 + 56) == 3`, OR default fallback.
  - Stock table `0x6116fc68` (`0x178a..0x17a7`). Measured in `om-emu`: `640×480` (`emulator-only`).

### 3.2 Exact Active Picture Rects `{x0, y0, x1, y1}` (Inclusive Pixels)
Derived from E140's stock Diagonal grid bitmap dimensions (`0x176c..0x17df`, verified in `0x101`) and live `om-emu` `osd_icon_draw` placement (`emulator-only`). XPan (`6`) and 21:9 (`7`) match `feature_aspect_pano` Fix B (`640×240` and `640×272` on 4:3 EVF; exact `× 9/8` horizontal scale on 3:2 LCD = `720×270` and `720×306`; anamorphic HDMI 16:9 = `720×320` and `720×362`).

Aspect index encoding (`asp_idx`, 3 bits `0..6`):
`0`→id `1` (4:3), `1`→id `2` (3:2), `2`→id `3` (16:9), `3`→id `4` (1:1), `4`→id `9` (3:4), `5`→id `6` (XPan 65:24), `6`→id `7` (21:9). Unknown aspect ids default to `0` (4:3).

Border thickness formula (reuses Phase 1 `bd_tab` = `{983, 1966, 2949, 3932, 4915}` = 1.5%, 3.0%, 4.5%, 6.0%, 7.5% of short side):
```
S = min(w, h)                    // logical short side (for HDMI Mode 2, use h)
By = max(1, (S * bd_tab[lvl-1]) >> 16)
Bx = (disp == 2) ? max(1, (By * 54) >> 6) : By   // 54/64 = 0.84375 ≈ 406/480 anamorphic DAR
```

#### Mode 0 — Rear LCD (`720×480`, square pixels)
| `asp_idx` | Aspect ID | Label | Picture W×H | Rect `{x0, y0, x1, y1}` | Short side `S` | `B` for levels `1..5` (px) |
|---|---|---|---|---|---|---|
| `0` | `1` | `4:3` | `640×480` | `{ 40,   0, 679, 479}` | `480` | `7, 14, 21, 28, 36` |
| `1` | `2` | `3:2` | `720×480` | `{  0,   0, 719, 479}` | `480` | `7, 14, 21, 28, 36` |
| `2` | `3` | `16:9` | `720×405` | `{  0,  37, 719, 441}` | `405` | `6, 12, 18, 24, 30` |
| `3` | `4` | `1:1` | `480×480` | `{120,   0, 599, 479}` | `480` | `7, 14, 21, 28, 36` |
| `4` | `9` | `3:4` | `360×480` | `{180,   0, 539, 479}` | `360` | `5, 10, 16, 21, 27` |
| `5` | `6` | `XPan 65:24` | `720×270` | `{  0, 105, 719, 374}` | `270` | `4,  8, 12, 16, 20` |
| `6` | `7` | `21:9` | `720×306` | `{  0,  87, 719, 392}` | `306` | `4,  9, 13, 18, 22` |

#### Mode 1 — EVF (`640×480`, square pixels)
| `asp_idx` | Aspect ID | Label | Picture W×H | Rect `{x0, y0, x1, y1}` | Short side `S` | `B` for levels `1..5` (px) |
|---|---|---|---|---|---|---|
| `0` | `1` | `4:3` | `640×480` | `{  0,   0, 639, 479}` | `480` | `7, 14, 21, 28, 36` |
| `1` | `2` | `3:2` | `640×426` | `{  0,  27, 639, 452}` | `426` | `6, 12, 19, 25, 31` |
| `2` | `3` | `16:9` | `640×360` | `{  0,  60, 639, 419}` | `360` | `5, 10, 16, 21, 27` |
| `3` | `4` | `1:1` | `480×480` | `{ 80,   0, 559, 479}` | `480` | `7, 14, 21, 28, 36` |
| `4` | `9` | `3:4` | `360×480` | `{140,   0, 499, 479}` | `360` | `5, 10, 16, 21, 27` |
| `5` | `6` | `XPan 65:24` | `640×240` | `{  0, 120, 639, 359}` | `240` | `3,  7, 10, 14, 18` |
| `6` | `7` | `21:9` | `640×272` | `{  0, 104, 639, 375}` | `272` | `4,  8, 12, 16, 20` |

#### Mode 2 — HDMI 16:9 TV (`720×480`, anamorphic DAR `≈ 54/64`)
| `asp_idx` | Aspect ID | Label | Picture W×H | Rect `{x0, y0, x1, y1}` | `By` short side | Note |
|---|---|---|---|---|---|---|
| `0` | `1` | `4:3` | `540×480` | `{ 90,   0, 629, 479}` | `480` | `Bx = (By*54)>>6` |
| `1` | `2` | `3:2` | `608×480` | `{ 56,   0, 663, 479}` | `480` | `Bx = (By*54)>>6` |
| `2` | `3` | `16:9` | `720×480` | `{  0,   0, 719, 479}` | `480` | `Bx = (By*54)>>6` |
| `3` | `4` | `1:1` | `406×480` | `{157,   0, 562, 479}` | `480` | `Bx = (By*54)>>6` |
| `4` | `9` | `3:4` | `304×480` | `{208,   0, 511, 479}` | `360` | `S = min(w_sq=360, h=480)` → store `S` or compute `min(w_eff, h)` (see §3.4) |
| `5` | `6` | `XPan 65:24` | `720×320` | `{  0,  80, 719, 399}` | `320` | `Bx = (By*54)>>6` |
| `6` | `7` | `21:9` | `720×362` | `{  0,  59, 719, 420}` | `362` | `Bx = (By*54)>>6` |

*(For HDMI 3:4, `w = 304 < h = 480`, so `min(w, h)` gives `304` — ~15% thinner than square-px `360`, or even simpler: `min(h, (w * 76) >> 6)` recovers `360` cleanly; either is within 1–3 px on HDMI. Table storage is only `21 × 8 B = 168 B` as `{u16 x0, u16 y0, u16 x1, u16 y1}`!)*

### 3.3 Rendering Geometry (4 Non-Overlapping Bands + 4 Crisp 1 px Inner-Edge Lines)
Given picture rect `{x0, y0, x1, y1}` and thicknesses `Bx, By`:
- **4 non-overlapping border bands** (drawn with `band_col`, never double-blending corners!):
  1. **Top band:**    `{x0,        y0,        x1,        y0 + By - 1}`
  2. **Bottom band:** `{x0,        y1 - By+1, x1,        y1         }`
  3. **Left band:**   `{x0,        y0 + By,   x0 + Bx-1, y1 - By    }`
  4. **Right band:**  `{x1 - Bx+1, y0 + By,   x1,        y1 - By    }`
- **4 crisp 1 px inner-edge frame lines** (drawn with `edge_col`, immediately inside the bands at the exact JPEG crop boundary):
  5. **Top inner:**    `{x0 + Bx,   y0 + By,   x1 - Bx,   y0 + By    }`
  6. **Bottom inner:** `{x0 + Bx,   y1 - By,   x1 - Bx,   y1 - By    }`
  7. **Left inner:**   `{x0 + Bx,   y0 + By+1, x0 + Bx,   y1 - By-1  }`
  8. **Right inner:**  `{x1 - Bx,   y0 + By+1, x1 - Bx,   y1 - By-1  }`

### 3.4 Verified Palette 6 CLUT Entries (`emulator-only`, dumped live from `om-emu`)
| Palette 6 Index | ARGB (`0xAARRGGBB`) | Appearance | Role |
|---|---|---|---|
| `0x17` | `0x82FFFFFF` | 51% translucent white | **White border band** (`+1..+5`) & **Black inner hairline** |
| `0x16` | `0xFAFFFFFF` | ~98% opaque white | **White inner 1 px edge** (`+1..+5`) |
| `0x2B` | `0xCC000000` | 80% translucent black | **Black border band** (`-1..-5`, clearly dark even on bright scenes) |
| `0x11` | `0x88000000` | 53% translucent black | Alternative lighter Black band |
| `0x53` | `0xFFFFFFFF` | 100% opaque white | Full-opaque white (alternative) |
| `0x10` | `0xFF000000` | 100% opaque black | Full-opaque black (alternative) |

**Recommended color pair:**
- **White (`L > 0`):** `band_col = 0x17` (51% white), `edge_col = 0x16` (opaque white 1 px inner frame).
- **Black (`L < 0`):** `band_col = 0x2B` (80% black), `edge_col = 0x17` (51% white 1 px inner hairline so the inner edge stays visible against dark shadows).
- *(Optional OM-3 parity fallback: omit rects 1–4 and draw only 2 px inner lines using `0x16` / `0x10` + `0x17` — trivial 4-rect subset of the same `lv_bdr_fill_rect` helper.)*

---

## 4. Hardware Fill Primitive & Helper ABI (`analysis/guess`)

Copied directly from stock `GD_DrawRect` (`0x60d07b85..0x60d07c08`, Sec 6):

| Function | Addr (Sec 6) | Call Spec | Inputs | Output / Clobbers |
|---|---|---|---|---|
| `GD_OffsetRect` | `0x60d0c664` | `call 0x60d0c664, [], 4` | `a0 = gc`, `a1 = &rect` (`{s16 x0,y0,x1,y1}`) | Translates `*a1` in-place by `-(gc+12, gc+14)` (or viewport xform if `(64,gc)&1`). Preserves `d2,d3,a2,a3`; clobbers `d0,d1,a0,a1,mdr`. |
| `GD_IntersectRect` | `0x60d0c5c1` | `call 0x60d0c5c1, [d2,d3,a2,a3], 32` | `a0 = &rect_a`, `a1 = gc + 24` (clip rect), `d0 = &rect_out` | Returns `d0 = 1` if non-empty (writes `*rect_out`), `0` if empty. Clobbers `d0,d1,a0,a1,mdr`. |
| `GD_FillRect` | `0x60d083f8` | `call 0x60d083f8, [d2,d3,a2,a3], 60` | `a0 = gc`, `d0 = cx0`, `d1 = cy0`, `a1 = cx1`, `(4,sp) = cy1`, `(8,sp) = color_idx`, `(12,sp) = exth(movhu(66, gc))` | Hardware-accelerated fill via `(*(gc+72))->vtbl[+92]` (fallback `DrawHLine` `vtbl[+80]`). Clobbers `d0,d1,a0,a1,mdr`. |

**`lv_bdr_fill_rect` helper (`call lv_bdr_fill_rect, [d2,d3,a2,a3], 48`):**
- Inputs: `a0 = gc`, `d0 = (y0 << 16) | (x0 & 0xffff)` (or stack rect in `a1`), `d1 = color_idx`. Even cleaner: `a0 = gc`, `a1 = &rect_src` (8 B on caller's stack), `d0 = color_idx`.
- Frame (48 B): `(4..12,sp)` outgoing args to `GD_FillRect`, `(16..23,sp)` working rect `r`, `(24..31,sp)` clipped rect `c`, `a3 = gc`, `d3 = color_idx`.
- Steps:
  1. Copy 8 B from `(a1)` → `(16,sp)` (two 32-bit `mov`s). Guard `x0 <= x1 && y0 <= y1`.
  2. `mov a3, a0; mov sp, a1; add 16, a1; call 0x60d0c664, [], 4`
  3. `mov sp, a0; add 16, a0; mov a3, a1; add 24, a1; mov sp, d0; add 24, d0; call 0x60d0c5c1, [d2,d3,a2,a3], 32`
  4. `exth d0; cmp 0, d0; beq .Ldone`
  5. Load `cx0=(24,sp), cy0=(26,sp), cx1=(28,sp), cy1=(30,sp)` with `movhu` + `exth`, store `cy1` → `(4,sp)`, `d3` → `(8,sp)`, `exth(movhu (66, a3))` → `(12,sp)`, `a0 = a3`, `call 0x60d083f8, [d2,d3,a2,a3], 60`.
  6. `ret [d2,d3,a2,a3], 48`.

---

## 5. Exact Three-Hook Specification (All Section 6 — Zero Early-Section Gates)

### 5.1 Tag Encoding & Safe RAM Cache (`P+250`)
- **16-bit tag (`u16`):**
  ```
  bits 15..10 : 0b101100  (prefix 0xB000..0xB3FF; mask 0xFC00 == 0xB000)
  bits  9..8  : disp      (0 = LCD 720x480, 1 = EVF 640x480, 2 = HDMI 16:9 720x480)
  bit   7     : reserved  (0)
  bit   6     : is_black  (0 = White +1..+5, 1 = Black -1..-5)
  bits  5..3  : asp_idx   (0..6 -> aspect ids {1, 2, 3, 4, 9, 6, 7})
  bits  2..0  : lvl_idx   (0..4 -> |L| - 1 for |L| in 1..5)
  ```
  - Tag range `0xB000..0xB27C` is **100% disjoint** from stock RIDs (`< 0x1E00`) and `--xpan` synthetic RIDs (`0x7E00..0x7E03`).
  - `0x0000` = border preview OFF.
- **Safe RAM cache — `P + 250` (`u16 P_LV_BDR_TAG`):**
  - Audited all patches (`feature_sd_loader/sd_loader.s`, `feature_caduceus/core.s`, and all `p_get` callers): `P` is a 256-byte zero-initialized Pool 1 heap block (`P_SIZE = 256`), currently used up to `+248`: `feature_sd_loader` `+0..+39`, `feature_art_ux` `+40..+248` (ring buffer `P+40..`, SCP badge `P+240..248`). Review R5 corrected the earlier claim that only `+0..+39` was in use.
  - `P + 250` (`0xFA`, 2-byte aligned) is unused by every patch (the last `feature_art_ux` byte is `P+248`; confirmed with `Grep` over `port/patches`; write-probed in `verify_border_lv_emu.mjs`), validated via `p_get` (`a0 != 0`), never writes into `.text`, and never touches unsafe RAM (`0x622caa00..08`).

### 5.2 Section-Order Proof (`AGENTS.md` Rule 5)
E140 copies sections sequentially `1, 2, 3, 4, 5, 6, 7, 8, 9` (`port/docs/load_order_check.md`, `analysis/guess`).
- Section 6 spans `0x60b8f000..0x6121c000` (extended by `feature_sec6_ext` to `0x6122c000`, containing v2 `reloc` `0x61225000..0x61227000`).
- **All 3 hook sites are in Section 6:** `0x60e2755c`, `0x60d9a1b6`, `0x60d058a0`.
- **Every callee reachable from these hooks lives in Section ≤ 6:**
  - `feature_border` code/data: Sec 6 ext (`reloc` v2)
  - `p_get`: Sec 3 (`feature_sd_loader`)
  - `resolve_art_look` / `resolve_look`: Sec 1 or Sec 6 (`feature_caduceus`)
  - `ux_border_level`: Sec 6 (`feature_art_ux`)
  - `prop_getter` (`0x6005e96f`): Sec 1
  - `0x6076a6fe`: Sec 5 (`0x60747800..0x60b8f000`)
  - `0x607f2719` (`setting_manager`), `0x60e77623` (`gui_set_icon`), `0x60d444de` (`widget_set_image_ptr`), `0x60d0c664`, `0x60d0c5c1`, `0x60d083f8`: Sec 5/6.
- **Result:** **ZERO early-section gates needed** (`section_gate.reach_audit` passes with 0 gates).

### 5.3 Hook 1 — `0x60e2755c` (`lv_bdr_build`, Section 6)
- **Site:** `0x60e2755c` (8 bytes, sole builder for Topic 39 `+260` / `obj+1820`).
- **Verified stock bytes:** `00 fa 70 1c 07 de 00 00` (`clr d0; movhu d0,(1820,a0); retf [],0`).
- **Patch (8 B):** `jmp lv_bdr_build` (5 B `dc <rel32>`) + `nop; nop; nop` (`cb cb cb`).
- **Caller ABI:** Invoked via `calls (a1)` from `0x60e2069e` with `a0 = model_obj`. Must use full non-leaf prologue/epilogue matching neighbors `0x60e271af` and `0x60e27564`:
  - Prologue: `movm [d2,d3,a2,a3], (sp)` + `add -N, sp` (e.g., `N = 24`, so total `ret` size `N + 16 = 40`).
  - Epilogue: `ret [d2,d3,a2,a3], 40` (restores `d2,d3,a2,a3` and returns to `calls` caller; `mdr` is caller-saved).
- **Exact logic & strict gating checklist (any failure returns with `*(u16*)(obj+1820) = 0`):**
  1. Immediately clear `*(u16*)(obj + 1820) = 0` (`a3 = obj`).
  2. **Stills / Photo mode ONLY (reject Movie & S&Q):**
     - `*(u32*)(obj + 1392 + 8) == 0` (stock LV movie-state flag checked at `0x60e2727b` & `0x60e272e0`).
     - `prop_getter(0x8551, 0, 0) == 0` (SID 44 movie flag, checked at `0x60e27256` & `0x60e272d4`).
     - `*(u32*)(0x61fa74fc)` (value returned by `0x6076a6fe`) NOT in `15..19` (movie / S&Q / movie-rec shooting modes; `15..19` check = `add -15, d0; cmp 5, d0; bcs .Loff`).
  3. **Stock Live View screen-state gates (matching `0x60e271df..0x60e27247`):**
     - `*(u32*)(obj + 1392 + 68) != 1` (LV suppressed flag, `0x60e27224`).
     - If `*(u32*)(obj + 1392 + 12) == 3`:
       - Require `*(u32*)(obj + 2620) != 0` (`0x60e27206`),
       - Require `*(u32*)(obj + 1392 + 4) != 1` (`0x60e27218`),
       - Require `sid 3281` (via `setting_manager` or `prop_getter`) not in `{38, 39}` (`0x60e271f0..0x60e271ff`). *(Optional: calling `0x607f2719` is already done 10+ times in `0x60e271af` right before us on the same thread!)*
     - Require `*(u32*)(obj + 2624)` matches one of the 13 `u32` values in stock ROM table `0x6116f7bc`:
       `{0x15, 0x01, 0x02, 0x03, 0x08, 0x1f, 0x0a, 0x0b, 0x0e, 0x18, 0x19, 0x1a, 0x1b}` (verified from `read 0x6116f7bc 52`).
       *(This ensures the border never leaks onto playback, menus, SCP, or non-LV screens!)*
  4. **LOOKS.BIN loaded + active ART look ONLY (excludes Color Creator `pm == 9`, non-ART modes, unassigned ART slots):**
     - `call E140_RESOLVE_LOOK, [d2,d3,a2,a3], 32` (wired to `cc_trim.resolve_art_look` when Color Creator entry is active, else `resolve_look`, identical to `feature_halation/patch.py:30`!).
     - If `a0 == 0` (`P == 0` / no LOOKS.BIN / `pm == 9` / not in ART / unassigned ART slot): clear `P+250` if `p_get != 0` and return with `0`.
     - Save `a2 = a0` (`P`).
  5. **Border level active (`ux_border_level != 0`):**
     - `call E140_UX_BORDER_LEVEL, [d2,d3,a2,a3], 24` (`d0` = `-5..+5`).
     - If `d0 == 0`: store `0` to `*(u16*)(P + 250)` and return with `0`.
     - Split into `is_black = (d0 < 0) ? 1 : 0`, `lvl_idx = abs(d0) - 1` (`0..4`).
  6. **Aspect ratio (`prop_getter(0x3081, 0, 0)`):**
     - Map `{1→0, 2→1, 3→2, 4→3, 9→4, 6→5, 7→6}`, default `0`.
  7. **Display mode `disp` (`0`=LCD, `1`=EVF, `2`=HDMI 16:9) matching `0x60e274c3..0x60e27515`:**
     - `m = *(u32*)(obj + 2692)`
     - If `m == 1` → `disp = 0`
     - Else if `*(u32*)(obj + 1020) == 1` → `disp = 2`
     - Else if `m == 5 && *(u32*)(obj + 1392 + 56) in {1, 2}` → `disp = 0`
     - Else → `disp = 1`
  8. **Pack & publish:**
     - `tag = 0xB000 | (disp << 8) | (is_black << 6) | (asp_idx << 3) | lvl_idx`
     - `movhu tag, (1820, obj)`
     - `movhu tag, (250, P)`
     - Return `ret [d2,d3,a2,a3], 40`.

### 5.4 Hook 2 — `0x60d9a1b6` (`lv_bdr_bind`, Section 6)
- **Site:** `0x60d9a1b6` (7 bytes inside `0x60d9a18b` Widget 29 updater).
- **Verified stock bytes:** `dd 6d d4 0d 00 a0 0c` (`call 0x60e77623, [d2,a2], 12` = `gui_set_icon`).
- **Resume:** `0x60d9a1bd` (`mov d2, a0; call 0x60d9a1d2...; call 0x60e7783a(widget_29, 0, 6)`).
- **Patch (7 B):** `jmp lv_bdr_bind` (5 B) + `nop; nop` (`cb cb`).
- **Entry registers:** `a0 = widget_29` (`== a3`), `d0 = 0`, `d1 = *(u16*)(panel+2352)` (`tag`), `d2 = panel` (preserved!), `a2 = panel + 2352` (preserved!), `a3 = widget_29` (preserved!).
- **Clobbers:** Must preserve `d2, a2, a3` across the hook (`0x60d9a1bd..0x60d9a1cf` uses `d2` and `a3`). `d0, d1, a0, a1, mdr` are scratch.
- **Exact logic:**
  ```asm
  lv_bdr_bind:
      mov   d1, d0
      and   0xFC00, d0
      cmp   0xB000, d0
      bne   .Lbind_stock
      /* Defensive cache update: write tag to P+250 via p_get */
      mov   d1, d3                 /* wait: d3 is NOT saved in 0x60d9a18b's [d2,a2,a3],16! */
  ```
  > **CRITICAL REGISTER CHECK (`analysis/guess`):** Look at `0x60d9a1cf`: `ret [d2,a2,a3], 16`! `0x60d9a18b` does **NOT** save `d3`! Therefore `lv_bdr_bind` **MUST NOT clobber `d3`** (only `d0, d1, a0, a1` are caller-saved scratch; `call` preserves any register listed in its `[regs]` mask!).
  - Use a small helper call `call lv_bdr_bind_do, [d2,d3,a2,a3], 24` with `a0 = widget_29`, `d1 = tag`:
    1. Inside `lv_bdr_bind_do`: save `a3 = a0`, `d3 = d1`; call `p_get,[d2],8`; if `a0 != 0` store `movhu d3, (250, a0)`.
    2. `mov a3, a0; clr d0; mov lv_bdr_ptr_ptr, a1; call 0x60d444de, [d2,d3,a2,a3], 24` (`widget_set_image_ptr`).
    3. `ret [d2,d3,a2,a3], 24` → back in `lv_bdr_bind`, `jmp 0x60d9a1bd`.
  - Non-border fallback `.Lbind_stock`: `clr d0; call 0x60e77623, [d2,a2], 12; jmp 0x60d9a1bd`.
- **Static flash descriptor (28 B in `reloc` v2 data, 4-byte aligned):**
  ```asm
      .balign 4
  lv_bdr_ptr_ptr:
      .long lv_bdr_fake_hdr
  lv_bdr_fake_hdr:
      .short 10          /* +0  fmt = 10 -> 0x60d4453c returns 1 (transparent, zero ghosting!) */
      .short 640         /* +2  w   = 640 (<= 640 EVF and <= 720 LCD) */
      .short 480         /* +4  h   = 480 */
      .short 8           /* +6  bpp = 8 */
      .short 1           /* +8  flags = 1 */
      .short 0           /* +10 pad */
      .long  0           /* +12 size = 0 */
      .long  0           /* +16 data = 0 */
      .long  0           /* +20 trans = 0 */
  ```

### 5.5 Hook 3 — `0x60d058a0` (`lv_bdr_draw`, Section 6)
- **Site:** `0x60d058a0` (8 bytes inside `osd_icon_draw`, immediately after `feature_art_ux`'s `osd_icon_hook` at `0x60d05896..0x60d0589f`).
- **Verified stock bytes:** `71 a0 00 c9 05 df f0 28` (`mov (a1), d0; cmp 0, d0; bne 0x60d058a8; ret [d2,d3,a2,a3], 40`).
- **Resume:** `0x60d058a8` (`mov d0, (20, sp); mov (a1), a0; ...`).
- **Patch (8 B):** `jmp lv_bdr_draw` (5 B) + `nop; nop; nop` (`cb cb cb`).
- **Interaction with `feature_art_ux` (`osd_icon_hook` @ `0x60d05896`):**
  - `osd_icon_hook` checks whether `a1` lies in `[iconTblPtr, iconTblPtr + 0x1e00*4)`. Our `&lv_bdr_ptr_ptr` lives in Section 6 ext (`0x61225xxx`), outside `iconTblPtr`, so `osd_icon_hook` replays `mov a0,a3; mov d1,d2; mov d0,d3; cmp 0,a1; bne 0x60d058a0` and jumps directly to `0x60d058a0` with **zero conflict**!
- **Entry registers at `0x60d058a0`:** `a3 = gc`, `a1 = &rec_ptr`, `d3 = x`, `d2 = y`, caller frame `[d2,d3,a2,a3], 40`.
- **Exact logic:**
  ```asm
  lv_bdr_draw:
      mov   lv_bdr_ptr_ptr, d0
      cmp   d0, a1
      bne   .Ldraw_stock
      mov   a3, a0                       /* a0 = gc */
      call  lv_bdr_paint, [d2,d3,a2,a3], 48
      ret   [d2,d3,a2,a3], 40
  .Ldraw_stock:
      mov   (a1), d0
      cmp   0, d0
      bne   0x60d058a8
      ret   [d2,d3,a2,a3], 40
  ```
- **Inside `lv_bdr_paint(a0 = gc)` (`[d2,d3,a2,a3], 48`):**
  1. Save `a3 = gc`. Call `p_get, [d2], 8`. If `a0 == 0`, return.
  2. Load `d2 = *(u16*)(a0 + 250)` (`tag`). Verify `(d2 & 0xFC00) == 0xB000`; else return.
  3. Decode:
     - `disp = (d2 >> 8) & 3` (clamp `>= 3` → return)
     - `is_black = (d2 >> 6) & 1`
     - `asp_idx = (d2 >> 3) & 7` (clamp `>= 7` → return)
     - `lvl_idx = d2 & 7` (clamp `>= 5` → return)
  4. Look up `{x0, y0, x1, y1}` at `lv_rect_tbl + (disp * 7 + asp_idx) * 8`.
  5. Compute `w = x1 - x0 + 1`, `h = y1 - y0 + 1`, `S = (disp == 2) ? ((asp_idx == 4) ? 360 : h) : min(w, h)`.
  6. Compute `By = (S * bd_tab[lvl_idx]) >> 16`; if `By == 0` set `By = 1`.
  7. Compute `Bx = (disp == 2) ? max(1, (By * 54) >> 6) : By`.
  8. Select Palette 6 colors:
     - If `is_black == 0`: `band_col = 0x17`, `edge_col = 0x16`
     - Else: `band_col = 0x2B`, `edge_col = 0x17`
  9. Emit the 4 border band rects (§3.3 #1–#4) with `band_col` via `lv_bdr_fill_rect`, then the 4 crisp 1 px inner-edge rects (§3.3 #5–#8) with `edge_col` via `lv_bdr_fill_rect` (guarding `x0 + Bx <= x1 - Bx` and `y0 + By <= y1 - By`).
  10. Return `ret [d2,d3,a2,a3], 48`.

---

## 6. Integration Plan into `feature_border`

1. **`port/patches/feature_border/border.s`:**
   - Append `lv_bdr_build`, `lv_bdr_bind`, `lv_bdr_bind_do`, `lv_bdr_draw`, `lv_bdr_paint`, `lv_bdr_fill_rect` before `data_start:`.
   - Append `lv_bdr_ptr_ptr`, `lv_bdr_fake_hdr` (28 B), and `lv_rect_tbl` (21 × 8 B = 168 B) after `data_start:` (next to `bd_tab`, reusing `bd_tab` directly!).
   - Estimated Phase 2 footprint: **~480 B code + 196 B data = ~676 B** → total `feature_border` ~1,530 B out of ~3,850 B free in v2 `reloc` (`0x61225000..0x61227000`), leaving **>3,100 B** spare headroom.
2. **`port/patches/feature_border/patch.py`:**
   - Read from `syms_in = helpers.get("symbols", {})`:
     - `E140_P_GET = syms_in["p_get"]`
     - `E140_RESOLVE_LOOK = syms_in.get("cc_trim.resolve_art_look") or syms_in.get("resolve_look")` (fail-closed if `cc.cc_lookup` present without `cc_trim.resolve_art_look`, matching `feature_halation/patch.py:30`!)
     - `E140_UX_BORDER_LEVEL = syms_in["ux_border_level"]`
   - Verify build order: `feature_sd_loader` (`p_get`), `feature_caduceus` (`resolve_art_look` / `resolve_look`), and `feature_art_ux` (`ux_border_level`) all build **before** `feature_border` in `build_em10iv.py` (verified lines 368–377, 682).
   - Add stock-byte verification + 3 `jmp + nop` edits + `allowlisted_sites` for:
     - `(0x60e2755c, 0x60e27564)` expect `00fa701c07de0000`
     - `(0x60d9a1b6, 0x60d9a1bd)` expect `dd6dd40d00a00c`
     - `(0x60d058a0, 0x60d058a8)` expect `71a000c905dff028`
   - Assemble with `audit=True` + `audit_forbidden_ext_forms` (`code_ranges=[(code_at, data_start)]`).
3. **`port/config/modules.json`:**
   - Update `feature_border` `"estimated_bytes"` (`900` → `1600`) and `"hooks": ["0x60e2755c", "0x60d9a1b6", "0x60d058a0"]`.
4. **Compatibility check:**
   - `feature_art_ux`: `osd_icon_hook` is at `0x60d05896..0x60d0589f`; our Hook 3 is at `0x60d058a0..0x60d058a7` → disjoint, zero overlap.
   - `feature_aspect_pano` (`--xpan`): hooks `0x60d0c509` (`osd_bitmap_get`) and `0x60e276e9` (Metering Marks) → disjoint, zero overlap; `asp_idx` 5 & 6 natively support XPan 65:24 and 21:9!
   - Stock Displayed Grid (`sid 155`): renders on Widget 26 independently of Widget 29 → all 7 stock grids work simultaneously!

---

## 7. Verification Plan

### 7.1 `om-emu` Verification (`emulator-only`)
1. Run `build_em10iv.py --package-all` (verifies zero forbidden opcodes, zero `clr aN`, zero `0xf9`/`0xfb`, zero section-order reach violations, zero hook ownership conflicts, valid `reloc` bounds).
2. Run `node port/scripts/test_em10iv_emu.mjs` (full regression must remain green).
3. Targeted `om-emu` screenshot & trace checks on **both `tft` (LCD) and `evf` (EVF)**:
   - ART slot with LOOKS.BIN loaded + Border = `0` (Off) → Widget 29 hidden (`0x60d9a1a0`), zero border pixels.
   - Border = White `+1`, `+3`, `+5` → translucent white bands + crisp white 1 px inner edge at exact `B` px.
   - Border = Black `-1`, `-3`, `-5` → translucent dark bands + 1 px inner hairline at exact `B` px.
   - Aspect sweep: `SET:270=1` (4:3), `2` (3:2), `3` (16:9), `4` (1:1), `9` (3:4), and (with `--xpan`) `6` (XPan 65:24) & `7` (21:9) → bands hug exact aspect letterbox/pillarbox edges with zero ghosting on transitions!
   - Simultaneous Displayed Grid: `SET:155=1` (Rule of Thirds) + Border = `+3` → BOTH thirds grid AND white border render cleanly together.
   - Strict gating: Color Creator (`SET:111=9`), standard Natural (`SET:111=1`), unassigned ART slot, Movie mode (`SET:44=1`), and Menu/SCP overlay → Widget 29 hidden (`tag == 0`).

### 7.2 Real Hardware Verification (`camera-tested` — required after flashing)
- Verify LCD (`720×480`) and EVF (`640×480`) eye-sensor switching updates border geometry immediately with zero flicker or ghosting.
- Verify Movie dial & S&Q suppress border preview completely.
- Verify live-view border edge aligns visually with the resulting captured JPEG border (Phase 1 `bd_run`) across 4:3, 3:2, 16:9, 1:1, 3:4, and `--xpan` 65:24 / 21:9.
- Verify toggling Displayed Grid (Off / Thirds / Golden / 6×4 / Scale / Diagonal) renders simultaneously with the border preview.
- Verify entering Menu, SCP, Info, and Playback hides the border cleanly and returning to Live View restores it.
