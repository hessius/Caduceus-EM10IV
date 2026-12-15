# E140 v1.1 Binary & Section-Tail Audit Report

- **Stock Input:** `firmware/stock/OLY_E_140_1100_0000_0000.BIN` (`111,017,984` B, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd`)
- **Component `0x100` Base / Size:** `0x60020020` / `26,214,336` B
- **Proven Section-Tail Rule (`AGENTS.md` Rule 3):** **0 bytes permitted in any of the 9 inter-section gaps (`7,080,832 B` FORBIDDEN).**
- **Opcode Rule (`AGENTS.md` Rule 11):** **0 `clr aN` instructions permitted.**
- **Bootloader / Updater / `OK + Power` Recovery:** bootloader/updater components (`0x101`, `0x106`, `0x10e`) strictly untouched; `0x102` (`RES_MODE_PIC`) modified only in `mvp_art_filter` across the 43 ART sample JPEG slots (0 directory bytes changed).

## 1. Stock Restore Packages
- `firmware/builds/restore/E140_stock_restore.pkg.bin`: `26,214,400` B, SHA-256 `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`, `0` bytes changed vs stock `0x100`.
- `firmware/builds/restore/E140_stock_restore_100_102.pkg.bin`: `39,321,600` B, SHA-256 `f6d1b6cb675e36f30e002e7727d18d8a3f4dd4a0b96db362d0d95e2b9c6d0a17`, `0` bytes changed vs stock `0x100 + 0x102`.

## 2. Build Matrix & Audits

### Target `step3_text` (safety_step3_text)
- **Package:** `firmware/builds/step3_text/E140_step3_text.pkg.bin` (`26,214,400` B, SHA-256 `4a3a06e12c20d07c809e61452d8156e43dbd2db5b664b7777ed0e14e92818a02`)
- **Edits:** `6` spans, `49` bytes modified in `0x100` (`38` B in proven section tails, `22` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |

### Target `step4_data` (safety_step4_data)
- **Package:** `firmware/builds/step4_data/E140_step4_data.pkg.bin` (`26,214,400` B, SHA-256 `e89c2ea9a5d6e1270b19cf16818433ded42ebfebc2d1e230decdc2785e490d30`)
- **Edits:** `1` spans, `2` bytes modified in `0x100` (`0` B in proven section tails, `2` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x603274ce..0x603274d0` | 2 | 2 | `allowlisted_hook_or_data` | Safety Step 4 reversible data edit: movie rec_limit 1740s -> 7200s |

### Target `step5_noop` (safety_step5_noop)
- **Package:** `firmware/builds/step5_noop/E140_step5_noop.pkg.bin` (`26,214,400` B, SHA-256 `4cde056de8cd31c892f57e8531bb11fcb74439004509ccef5373c6a86f56e388`)
- **Edits:** `3` spans, `39` bytes modified in `0x100` (`38` B in proven section tails, `5` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b190c` | 12 | 10 | `section_3_tail` | Safety Step 5 register-preserving no-op trampoline in proven sec-3 tail |
| `0x602d70a1..0x602d70a6` | 5 | 5 | `allowlisted_hook_or_data` | Hook appevent_s1_hook_site -> sec-3 no-op trampoline [via section gate 0x6055b690] |
| `0x6055b690..0x6055b6aa` | 26 | 24 | `section_2_tail` | section gate (appevent_s1 -> step-5 trampoline): wait for all sections before 0x605b1900 |

### Target `sd_loader` (feature_sd_loader)
- **Package:** `firmware/builds/sd_loader/E140_sd_loader.pkg.bin` (`26,214,400` B, SHA-256 `81b48862b67889411447f7ff96a2b81be4d08274442b5ff8d9254a0f03a152aa`)
- **Edits:** `3` spans, `1354` bytes modified in `0x100` (`1371` B in proven section tails, `8` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |

### Target `mvp_film_sims` (safety_step3_text, feature_sd_loader, feature_film_sims)
- **Package:** `firmware/builds/mvp_film_sims/E140_mvp_film_sims.pkg.bin` (`26,214,400` B, SHA-256 `4f404f11db5a0f359c24282512061acc6cb342342109bf55ed1988019c460e54`)
- **Edits:** `14` spans, `2898` bytes modified in `0x100` (`2901` B in proven section tails, `57` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x60210664` | 1492 | 1468 | `section_1_tail` | Stage 5 Option A film_sims pipeline in proven sec-1 tail (1492 B, fs_apply=0x602102a8) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route Color Creator via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> sec-1 cc_wb (bypass Color Creator WB wheel tint when look active) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |

### Target `mvp_art_filter` (safety_step3_text, feature_sd_loader, feature_art_filter, feature_art_thumbnails)
- **Package:** `firmware/builds/mvp_art_filter/E140_mvp_art_filter.pkg.bin` (`39,321,600` B, SHA-256 `c98e930a460027b20a906e53fa30306cc3687f515fc814f9ea2a7dc0ec8772db`)
- **Edits:** `23` spans, `5245` bytes modified in `0x100` (`5267` B in proven section tails, `78` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.
- **Component `0x102` (`RES_MODE_PIC`):** `43` ART JPEG slots (`31` unique tiles), JPEG size `9005..13556` B (0 directory bytes touched, `1,244,731` B changed vs stock `0x102`; `0x101`/`0x106`/`0x10e` untouched).

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107c8` | 1848 | 1823 | `section_1_tail` | Option B 31-slot ART Filter pipeline in proven sec-1 tail (1848 B, fs_apply=0x60210498 art_key_hook=0x602100a5 lv_mono_hook=0x60210161) |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | Option B 31-slot ART Filter look labels & initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> sec-1 art_key_hook (route active 31 ART slots via {0,0,2}) |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> sec-1 lv_mono_hook (clear LV B&W flag for active Grainy/Dramatic looks) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route ART looks via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> sec-9 hookA (display 31-slot ART look names & initials) [via section gate 0x6055b6ab] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> sec-9 hookB (display 31-slot ART look names & initials) [via section gate 0x6055b6c9] |
| `0x61378c80..0x61378f6c` | 748 | 727 | `section_7_tail` | ART atlas #3 tile drawer in proven sec-7 tail (748 B, art_atlas_hook=0x61378c80 art_atlas_draw=0x61378cb5) |
| `0x60c50d86..0x60c50d8d` | 7 | 7 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP call -> sec-7 art_atlas_hook (jmp + movm trampoline preserves SP for correct stack args) [via section gate 0x6055b6e7] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 30 | `section_2_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6055b6c9..0x6055b6e7` | 30 | 30 | `section_2_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |
| `0x6055b6e7..0x6055b701` | 26 | 26 | `section_2_tail` | section gate (atlas load vgCreateImageDataDMP call -> art_atlas_hook (dev-only feature_art_thumbnails, Sec 7 tail code)): wait for all sections before 0x61378c80 |

### Target `caduceus_art` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain)
- **Package:** `firmware/builds/caduceus_art/E140_caduceus_art.pkg.bin` (`26,214,400` B, SHA-256 `032f3be0265e8ca114aaf9c6191015e141af8952d2af0e6e34d8980723aa2a84`)
- **Edits:** `37` spans, `5701` bytes modified in `0x100` (`5180` B in proven section tails, `5965` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107c8` | 1848 | 1823 | `section_1_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1848 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x60210498 resolve_look=0x602103fa) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6055b7df] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x602107cc] |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 374 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b754] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76f] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b78b] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7aa] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c6] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b76f` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76f..0x6055b78b` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b78b..0x6055b7aa` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7aa..0x6055b7c6` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c6..0x6055b7df` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7df..0x6055b7fd` | 30 | 30 | `section_2_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x602107cc..0x602107ea` | 30 | 30 | `section_1_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_cc` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_cc/E140_caduceus_cc.pkg.bin` (`26,214,400` B, SHA-256 `f2dba92289c559dad3e6b7003be7802ed035723e2b81dda686e38437a477a358`)
- **Edits:** `37` spans, `4476` bytes modified in `0x100` (`3954` B in proven section tails, `5955` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x60210578` | 1256 | 1234 | `section_1_tail` | caduceus_core (color-wheel) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1256 B, cc_sel=0x602100a5 cc_hl=0x60210133 fs_hook=0x60210090 fs_apply=0x60210278 resolve_look=0x6021022a) |
| `0x605b1e40..0x605b1e78` | 56 | 52 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 434 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b754] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b772] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a9] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e4] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b772` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b772..0x6055b78d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78d..0x6055b7a9` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a9..0x6055b7c8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c8..0x6055b7e4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e4..0x6055b7fd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |

### Target `caduceus_both` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_both/E140_caduceus_both.pkg.bin` (`26,214,400` B, SHA-256 `2ea753480b4422e9f61e4775c984b99416bded254e92f70b4893c573f2e79e5c`)
- **Edits:** `44` spans, `6310` bytes modified in `0x100` (`5794` B in proven section tails, `5978` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e78` | 56 | 52 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 434 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b754] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b772] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a9] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e4] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b772` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b772..0x6055b78d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78d..0x6055b7a9` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a9..0x6055b7c8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c8..0x6055b7e4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e4..0x6055b7fd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_base_curve` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve)
- **Package:** `firmware/builds/caduceus_both_base_curve/E140_caduceus_both_base_curve.pkg.bin` (`26,214,400` B, SHA-256 `3a7ffd56fae6795176e80ac8bafa8a9e7fb67e5411c3293f7fadf72fe5024fd0`)
- **Edits:** `25` spans, `4760` bytes modified in `0x100` (`4763` B in proven section tails, `85` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b754] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6055b772] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6055b790] |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b772` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e66 |
| `0x6055b772..0x6055b790` | 30 | 30 | `section_2_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6055b790..0x6055b7ae` | 30 | 30 | `section_2_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_lcd_tint` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_lcd_tint)
- **Package:** `firmware/builds/caduceus_both_lcd_tint/E140_caduceus_both_lcd_tint.pkg.bin` (`26,214,400` B, SHA-256 `2962e9a7bf2a79386bf949ddac5bc3ac7fd362b9c1b15c9fa066f0f6d8d1a0ce`)
- **Edits:** `27` spans, `5111` bytes modified in `0x100` (`4603` B in proven section tails, `5933` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6055b6c9] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6055b6e7] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e66 |
| `0x6055b6c9..0x6055b6e7` | 30 | 30 | `section_2_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6055b6e7..0x6055b705` | 30 | 30 | `section_2_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_ir_swap` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_sec6_ext, feature_ir_swap)
- **Package:** `firmware/builds/caduceus_both_ir_swap/E140_caduceus_both_ir_swap.pkg.bin` (`26,214,400` B, SHA-256 `6791245e501d9d96032e3fe4f7bfebedd76d1399e5c3ab9cd7c29be0f8e518a7`)
- **Edits:** `47` spans, `6384` bytes modified in `0x100` (`5866` B in proven section tails, `5983` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e78` | 56 | 52 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 434 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b754] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b772] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a9] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e4] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602107d8] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b772` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b772..0x6055b78d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78d..0x6055b7a9` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a9..0x6055b7c8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c8..0x6055b7e4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e4..0x6055b7fd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x602107d8..0x602107f2` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_experimental` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_sec6_ext, feature_ir_swap)
- **Package:** `firmware/builds/caduceus_both_experimental/E140_caduceus_both_experimental.pkg.bin` (`26,214,400` B, SHA-256 `6791245e501d9d96032e3fe4f7bfebedd76d1399e5c3ab9cd7c29be0f8e518a7`)
- **Edits:** `47` spans, `6384` bytes modified in `0x100` (`5866` B in proven section tails, `5983` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e78` | 56 | 52 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 434 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b754] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b772] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a9] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e4] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602107d8] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b754..0x6055b772` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b772..0x6055b78d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78d..0x6055b7a9` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a9..0x6055b7c8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c8..0x6055b7e4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e4..0x6055b7fd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x602107d8..0x602107f2` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_grain_host` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain_gain)
- **Package:** `firmware/builds/caduceus_both_grain_host/E140_caduceus_both_grain_host.pkg.bin` (`26,214,400` B, SHA-256 `b248e49abcd2e74e67ec8716ca3415e5e49ad730ddb4fd34aade00dace7577c8`)
- **Edits:** `25` spans, `4605` bytes modified in `0x100` (`4603` B in proven section tails, `92` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4 resolve_look=0x602103fa) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6055b6c9] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6055b6e7] |
| `0x604ed5fe..0x604ed604` | 6 | 4 | `allowlisted_hook_or_data` | grain gain table 110/300/600 -> 55/150/300 (experimental) |
| `0x604ed604..0x604ed60a` | 6 | 3 | `allowlisted_hook_or_data` | grain gain table 50/75/100 -> 25/38/50 (experimental) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e66 |
| `0x6055b6c9..0x6055b6e7` | 30 | 30 | `section_2_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6055b6e7..0x6055b705` | 30 | 30 | `section_2_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_grain_select` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain_select, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_both_grain_select/E140_caduceus_both_grain_select.pkg.bin` (`26,214,400` B, SHA-256 `010ce93f5b43b0ba14e1027fe967405349843fdbc43399c4dd7da9c5ff40c411`)
- **Edits:** `35` spans, `5334` bytes modified in `0x100` (`5363` B in proven section tails, `89` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x605b1e90..0x605b1ef0` | 96 | 96 | `section_3_tail` | feature_grain_select code (96 B, gs_e=0x605b1e90) |
| `0x603c2290..0x603c2295` | 5 | 5 | `allowlisted_hook_or_data` | grain selector: look effect_id 2 -> combiner 35 [via section gate 0x6055b756] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b769` | 19 | 19 | `section_2_tail` | section gate (grain selector -> grain_select (experimental)): wait for all sections before 0x605b1e90 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_grain` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_both_grain/E140_caduceus_both_grain.pkg.bin` (`26,214,400` B, SHA-256 `e0e8a6e6e872faf00ac3e8d1a33d252be41c453a30ad1d847272cde965d2c068`)
- **Edits:** `43` spans, `5756` bytes modified in `0x100` (`5775` B in proven section tails, `120` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b756] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b771] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b78d] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7ac] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c8] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b771` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b771..0x6055b78d` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b78d..0x6055b7ac` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7ac..0x6055b7c8` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c8..0x6055b7e1` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_halation` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_lcd_tint, feature_grain, feature_halation, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_both_halation/E140_caduceus_both_halation.pkg.bin` (`26,214,400` B, SHA-256 `aa247eebc70f969068612db63a7cfff73b4e34441b4ea31984229f0877d4db01`)
- **Edits:** `54` spans, `6807` bytes modified in `0x100` (`6300` B in proven section tails, `5995` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b756] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b771] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b78d] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7ac] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c8] |
| `0x61225744..0x61225900` | 444 | 437 | `section_6_tail` | feature_halation code (444 B, hl_wl=0x61225744 hl_w=0x612257dd hl_c11=0x61225866) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7e1] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b771` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b771..0x6055b78d` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b78d..0x6055b7ac` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7ac..0x6055b7c8` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c8..0x6055b7e1` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7e1..0x6055b800` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257dd |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225866 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_halation_cpu` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_lcd_tint, feature_grain, feature_halation, feature_halation_cpu, feature_sec6_ext)
- **Package:** `firmware/builds/caduceus_both_halation_cpu/E140_caduceus_both_halation_cpu.pkg.bin` (`26,214,400` B, SHA-256 `73b4f40b5c5c105b9198914248dd789637ee0157167b4a617484408385876540`)
- **Edits:** `68` spans, `8721` bytes modified in `0x100` (`8280` B in proven section tails, `6003` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b756] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b771] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b78d] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7ac] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c8] |
| `0x61225744..0x61225904` | 448 | 441 | `section_6_tail` | feature_halation code (448 B, hl_wl=0x61225744 hl_w=0x612257dd hl_c11=0x6122586a) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7e1] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x61225904..0x61225a6b` | 359 | 350 | `section_6_tail` | feature_halation_cpu .hlc_entry (359/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a74..0x61225be2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225be8..0x61225d85` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d90..0x61225dc6` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225dcc..0x61225ded` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x61225904 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b771` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b771..0x6055b78d` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b78d..0x6055b7ac` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7ac..0x6055b7c8` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c8..0x6055b7e1` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7e1..0x6055b800` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257dd |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122586a |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x61225904 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_split` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_lcd_tint, feature_grain, feature_sec6_ext, feature_gamma)
- **Package:** `firmware/builds/caduceus_both_split/E140_caduceus_both_split.pkg.bin` (`26,214,400` B, SHA-256 `a05214a1221791579028bf3e41bf5bfe60ca43cf45df07a332095583632b58c9`)
- **Edits:** `50` spans, `7127` bytes modified in `0x100` (`6641` B in proven section tails, `5978` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b756] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b771] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b78d] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7ac] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c8] |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b7e1] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b771` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b771..0x6055b78d` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b78d..0x6055b7ac` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7ac..0x6055b7c8` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c8..0x6055b7e1` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7e1..0x6055b7fb` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `sec6_ext_probe` (safety_step3_text, feature_sec6_ext)
- **Package:** `firmware/builds/sec6_ext_probe/E140_sec6_ext_probe.pkg.bin` (`26,214,400` B, SHA-256 `f809d22844e7124d58b6c1e5487c344f8b3fcb97d882dcd179687a70d941d61a`)
- **Edits:** `8` spans, `66` bytes modified in `0x100` (`54` B in proven section tails, `26` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |

### Target `caduceus_both_full_ux` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss)
- **Package:** `firmware/builds/caduceus_both_full_ux/E140_caduceus_both_full_ux.pkg.bin` (`26,214,400` B, SHA-256 `fb77dfe06b1e99003ebab9b9399bf58b0bdbc22fa3a6d3cc3dfabd7245e7b690`)
- **Edits:** `316` spans, `33673` bytes modified in `0x100` (`32353` B in proven section tails, `7915` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 3 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 3 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 3 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 3 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 3 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 3 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 3 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 3 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6121f000..0x612223b8` | 13240 | 13235 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (13240 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_art_ux` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss)
- **Package:** `firmware/builds/caduceus_art_ux/E140_caduceus_art_ux.pkg.bin` (`26,214,400` B, SHA-256 `6dd9559f8bd11a0a7c2d5040012b5f562a2271219bf218dccfd872874047f404`)
- **Edits:** `311` spans, `32951` bytes modified in `0x100` (`31641` B in proven section tails, `7906` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225738` | 1848 | 1814 | `section_6_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1848 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225408 resolve_look=0x6122536a) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6ab] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6ca] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b6e3] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b6fd] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b71b] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228324` | 804 | 793 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (804 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b738] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e4ea` | 5354 | 5281 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5354 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 3 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 3 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 3 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 3 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 3 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 3 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 3 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 3 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6121f000..0x612223b8` | 13240 | 13235 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (13240 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b752] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b789] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7a8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c4] |
| `0x61225738..0x612258c8` | 400 | 382 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225738 hl_w=0x612257f3 hl_c11=0x6122582d) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7dd] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x612258c8..0x61225a0a` | 322 | 311 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a38..0x61225ba6` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bac..0x61225d49` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d54..0x61225d8a` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d90..0x61225db1` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258c8 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6ca` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6ca..0x6055b6e3` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b6e3..0x6055b6fd` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b6fd..0x6055b71b` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b71b..0x6055b738` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b738..0x6055b752` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b752..0x6055b76d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76d..0x6055b789` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b789..0x6055b7a8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7a8..0x6055b7c4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c4..0x6055b7dd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7dd..0x6055b7fc` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225738 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257f3 |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122582d |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258c8 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_art_ux_sharp_off` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off)
- **Package:** `firmware/builds/caduceus_art_ux_sharp_off/E140_caduceus_art_ux_sharp_off.pkg.bin` (`26,214,400` B, SHA-256 `e6abed7b7dd3fada0f7a37d531823e2daf073784beb5a380de6b397ede981b39`)
- **Edits:** `320` spans, `37319` bytes modified in `0x100` (`35990` B in proven section tails, `7956` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225738` | 1848 | 1814 | `section_6_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1848 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225408 resolve_look=0x6122536a) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6ab] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6ca] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b6e3] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b6fd] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b71b] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228324` | 804 | 793 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (804 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b738] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e4ea` | 5354 | 5281 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5354 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b752] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b789] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7a8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c4] |
| `0x61225738..0x612258c8` | 400 | 382 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225738 hl_w=0x612257f3 hl_c11=0x6122582d) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7dd] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x612258c8..0x61225a0a` | 322 | 311 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a38..0x61225ba6` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bac..0x61225d49` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d54..0x61225d8a` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d90..0x61225db1` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258c8 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae4b` | 75 | 71 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (75 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100bd] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6ca` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6ca..0x6055b6e3` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b6e3..0x6055b6fd` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b6fd..0x6055b71b` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b71b..0x6055b738` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b738..0x6055b752` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b752..0x6055b76d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76d..0x6055b789` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b789..0x6055b7a8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7a8..0x6055b7c4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c4..0x6055b7dd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7dd..0x6055b7fc` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225738 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257f3 |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122582d |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258c8 |
| `0x602100bd..0x602100d7` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_art_ux_tier1` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate)
- **Package:** `firmware/builds/caduceus_art_ux_tier1/E140_caduceus_art_ux_tier1.pkg.bin` (`26,214,400` B, SHA-256 `7871b7eccd87192b34e202252f98c66cf01d27ff0a9197e276f6d662ccf91551`)
- **Edits:** `327` spans, `37409` bytes modified in `0x100` (`36062` B in proven section tails, `7977` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225738` | 1848 | 1814 | `section_6_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1848 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225408 resolve_look=0x6122536a) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6ab] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6ca] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b6e3] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b6fd] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b71b] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228324` | 804 | 793 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (804 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b738] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e4ea` | 5354 | 5281 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5354 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b752] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b789] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7a8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c4] |
| `0x61225738..0x612258c8` | 400 | 382 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225738 hl_w=0x612257f3 hl_c11=0x6122582d) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7dd] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x612258c8..0x61225a0a` | 322 | 311 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a38..0x61225ba6` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bac..0x61225d49` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d54..0x61225d8a` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d90..0x61225db1` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258c8 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae4b` | 75 | 71 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (75 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100bd] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100d7] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6ca` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6ca..0x6055b6e3` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b6e3..0x6055b6fd` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b6fd..0x6055b71b` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b71b..0x6055b738` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b738..0x6055b752` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b752..0x6055b76d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76d..0x6055b789` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b789..0x6055b7a8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7a8..0x6055b7c4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c4..0x6055b7dd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7dd..0x6055b7fc` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225738 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257f3 |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122582d |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258c8 |
| `0x602100bd..0x602100d7` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100d7..0x602100f1` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_tier1` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_ir_swap, feature_movie_bitrate)
- **Package:** `firmware/builds/caduceus_both_full_ux_tier1/E140_caduceus_both_full_ux_tier1.pkg.bin` (`26,214,400` B, SHA-256 `ba87029c37ea6d6e3cb8ec95eba619d6db125aafe176e3f047ced4e30c35330f`)
- **Edits:** `323` spans, `33763` bytes modified in `0x100` (`32425` B in proven section tails, `7936` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->8) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->9) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->9) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->8) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->8) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 3 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 3 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 3 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 3 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 3 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 3 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 3 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 3 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->8) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6121f000..0x612223b8` | 13240 | 13235 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (13240 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100dc] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_art_ux_video_rot` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_video_rot)
- **Package:** `firmware/builds/caduceus_art_ux_video_rot/E140_caduceus_art_ux_video_rot.pkg.bin` (`26,214,400` B, SHA-256 `0c140516f81f342b6b917334cc5e2edc7ee83a9bc85577270ebb56b69ffb5916`)
- **Edits:** `325` spans, `37649` bytes modified in `0x100` (`36320` B in proven section tails, `7967` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225738` | 1848 | 1814 | `section_6_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1848 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225408 resolve_look=0x6122536a) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6ab] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6ca] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b6e3] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b6fd] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b71b] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228324` | 804 | 793 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (804 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b738] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e4ea` | 5354 | 5281 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5354 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b752] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b789] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7a8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c4] |
| `0x61225738..0x612258c8` | 400 | 382 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225738 hl_w=0x612257f3 hl_c11=0x6122582d) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7dd] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x612258c8..0x61225a0a` | 322 | 311 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a38..0x61225ba6` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bac..0x61225d49` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d54..0x61225d8a` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d90..0x61225db1` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258c8 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae4b` | 75 | 71 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (75 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100bd] |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x602100d7] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6ca` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6ca..0x6055b6e3` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b6e3..0x6055b6fd` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b6fd..0x6055b71b` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b71b..0x6055b738` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b738..0x6055b752` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b752..0x6055b76d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76d..0x6055b789` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b789..0x6055b7a8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7a8..0x6055b7c4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c4..0x6055b7dd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7dd..0x6055b7fc` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225738 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257f3 |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122582d |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258c8 |
| `0x602100bd..0x602100d7` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100d7..0x602100ea` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_art_ux_tier1_rot` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot)
- **Package:** `firmware/builds/caduceus_art_ux_tier1_rot/E140_caduceus_art_ux_tier1_rot.pkg.bin` (`26,214,400` B, SHA-256 `d43b352ca342b401b181fb455b37920191d339fea1d55e3bd97964f686490abc`)
- **Edits:** `332` spans, `37739` bytes modified in `0x100` (`36392` B in proven section tails, `7988` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225738` | 1848 | 1814 | `section_6_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1848 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225408 resolve_look=0x6122536a) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6ab] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6ca] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b6e3] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b6fd] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b71b] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228324` | 804 | 793 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (804 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b738] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e4ea` | 5354 | 5281 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5354 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b752] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b76d] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b789] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7a8] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7c4] |
| `0x61225738..0x612258c8` | 400 | 382 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225738 hl_w=0x612257f3 hl_c11=0x6122582d) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x6055b7dd] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210078] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x60210091] |
| `0x612258c8..0x61225a0a` | 322 | 311 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a38..0x61225ba6` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bac..0x61225d49` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d54..0x61225d8a` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d90..0x61225db1` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258c8 [via section gate 0x602100aa] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae4b` | 75 | 71 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (75 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100bd] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100d7] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x602100f1] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6ca` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6ca..0x6055b6e3` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b6e3..0x6055b6fd` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b6fd..0x6055b71b` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b71b..0x6055b738` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b738..0x6055b752` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b752..0x6055b76d` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b76d..0x6055b789` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b789..0x6055b7a8` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7a8..0x6055b7c4` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7c4..0x6055b7dd` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x6055b7dd..0x6055b7fc` | 31 | 29 | `section_2_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225738 |
| `0x60210078..0x60210091` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257f3 |
| `0x60210091..0x602100aa` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x6122582d |
| `0x602100aa..0x602100bd` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258c8 |
| `0x602100bd..0x602100d7` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100d7..0x602100f1` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x602100f1..0x60210104` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_sharp_off` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off)
- **Package:** `firmware/builds/caduceus_both_full_ux_sharp_off/E140_caduceus_both_full_ux_sharp_off.pkg.bin` (`26,214,400` B, SHA-256 `ca7fd23bf403369bb26666503244f5a796317d332b8410a2224d1d1ec324e9b7`)
- **Edits:** `325` spans, `38061` bytes modified in `0x100` (`36722` B in proven section tails, `7965` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_all` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot)
- **Package:** `firmware/builds/caduceus_both_full_ux_all/E140_caduceus_both_full_ux_all.pkg.bin` (`26,214,400` B, SHA-256 `f5b7e581529137d9b75ff160d2f43137e0d00dea358211d9a94c3265e916deab`)
- **Edits:** `337` spans, `38481` bytes modified in `0x100` (`37124` B in proven section tails, `7997` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100f6] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x60210110] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210110` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x60210110..0x60210123` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_xpan` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot, feature_aspect_pano)
- **Package:** `firmware/builds/caduceus_both_full_ux_xpan/E140_caduceus_both_full_ux_xpan.pkg.bin` (`26,214,400` B, SHA-256 `e57addd640579494b3a1b16b81d4eeeb74de04d620a5d89281d21e001c71e360`)
- **Edits:** `497` spans, `44353` bytes modified in `0x100` (`42280` B in proven section tails, `9438` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100f6] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x60210110] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x602107f8..0x602107ff` | 7 | 7 | `section_1_tail` | feature_aspect_pano: aspect value list [1,3,2,4,9,6,7] in the Sec 1 tail @0x602107f8 |
| `0x604d1138..0x604d113c` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 list -> [1,3,2,4,9,6,7] @0x602107f8 |
| `0x604d1140..0x604d1141` | 1 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 count 5 -> 7 |
| `0x6122b700..0x6122b9f4` | 756 | 756 | `section_6_tail` | feature_aspect_pano: option lists in Sec 6 ext: main menu 8 @0x6122b700, SCP A' 7 @0x6122b760, B' 7 @0x6122b7b4 (+6 Panorama, +7 Wide, text), row-16 A' @0x6122b808 B' @0x6122b85c, size readout ids @0x6122b8ba rows @0x6122b8c8 |
| `0x6115faf2..0x6115faf8` | 6 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: main-menu Image Aspect descriptor: count 6 -> 8, list -> ext |
| `0x6115bbfe..0x6115bc08` | 10 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP/Live Control 270 record: count 5 -> 7, lists -> ext |
| `0x61150088..0x61150094` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: Lv_Control row 16 (SCP aspect strip): 7-entry A'/B' in ext |
| `0x60e9f02c..0x60e9f030` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f02c -> rows'+2 |
| `0x60e9f034..0x60e9f038` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f034 -> rows'+16 |
| `0x60e9f069..0x60e9f06d` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f069 -> rows'+0 |
| `0x60e9f07c..0x60e9f080` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f07c -> ids'+0 |
| `0x60e9f0b1..0x60e9f0b5` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f0b1 -> rows'+0 |
| `0x60e9f09e..0x60e9f0a0` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout cmp 5,d1 -> 7 (id count) |
| `0x60e9f0a4..0x60e9f0a6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 22,a0 -> 30 (row size) |
| `0x60e9f0aa..0x60e9f0ad` | 3 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout mul 22,d2 -> 30 (row size) |
| `0x60e9f08f..0x60e9f091` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a0 -> 16 (h column) |
| `0x60e9f0c3..0x60e9f0c5` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a2 -> 16 (h column, log) |
| `0x601e5c88..0x601e5c8c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id6 (560, 480) -> (720, 272) (XPan 65:24, align 16, stock class 4) [E-P7 0x601e5fe4] |
| `0x601e5c8c..0x601e5c90` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id7 (576, 480) -> (720, 304) (21:9, align 16, stock class 4) [E-P7 0x601e5fe8] |
| `0x601e5cbc..0x601e5cc0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id6 (784, 672) -> (1008, 368) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e6018] |
| `0x601e5cc0..0x601e5cc4` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id7 (806, 672) -> (1008, 432) (21:9, align 16, stock class 2) [E-P7 0x601e601c] |
| `0x601e5cf0..0x601e5cf4` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e604c] |
| `0x601e5cf4..0x601e5cf8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id7 (920, 768) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x601e6050] |
| `0x60256fe4..0x60256fe8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248060] |
| `0x60256fe8..0x60256fec` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60248064] |
| `0x6025700c..0x60257010` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248088] |
| `0x60257010..0x60257014` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x6024808c] |
| `0x60257034..0x60257038` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480b0] |
| `0x60257038..0x6025703c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602480b4] |
| `0x6025705c..0x60257060` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480d8] |
| `0x60257060..0x60257064` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602480dc] |
| `0x60257084..0x60257088` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id6 (140, 120) -> (160, 64) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248100] |
| `0x60257088..0x6025708c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id7 (144, 120) -> (160, 64) (21:9, align 16, stock class 2) [E-P7 0x60248104] |
| `0x602570d4..0x602570d8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248150] |
| `0x602570d8..0x602570dc` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 2) [E-P7 0x60248154] |
| `0x602570fc..0x60257100` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248178] |
| `0x60257100..0x60257104` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 2) [E-P7 0x6024817c] |
| `0x60257124..0x60257128` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481a0] |
| `0x60257128..0x6025712c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 8) [E-P7 0x602481a4] |
| `0x6025714c..0x60257150` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481c8] |
| `0x60257150..0x60257154` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602481cc] |
| `0x60257174..0x60257178` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481f0] |
| `0x60257178..0x6025717c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602481f4] |
| `0x6025719c..0x602571a0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id6 (224, 192) -> (320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248218] |
| `0x602571a0..0x602571a4` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id7 (288, 240) -> (320, 144) (21:9, align 16, stock class 8) [E-P7 0x6024821c] |
| `0x60520144..0x60520148` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x605223fc] |
| `0x60520148..0x6052014c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x60522400] |
| `0x6053120c..0x6053121c` | 16 | 9 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id6 (40, 0, 560, 480, 40, 34, 599, 445) -> (0, 120, 640, 240, 0, 120, 639, 359) (XPan 65:24, [E-P7 0x605338d0] |
| `0x6053121c..0x6053122c` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id7 (32, 0, 576, 480, 32, 34, 607, 445) -> (0, 104, 640, 272, 0, 104, 639, 375) (21:9, align [E-P7 0x605338e0] |
| `0x605312bc..0x605312cc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id6 (180, 120, 280, 240, 20, 17, 299, 222) -> (160, 184, 320, 112, 0, 64, 319, 175) (XPan 65 [E-P7 0x60533980] |
| `0x605312cc..0x605312dc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id7 (176, 120, 288, 240, 16, 17, 303, 222) -> (160, 168, 320, 144, 0, 48, 319, 191) (21:9, a [E-P7 0x60533990] |
| `0x60252540..0x60252548` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id6 (6, 0, 7136, 6120) -> (6, 0, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x6024350c] |
| `0x60252548..0x60252550` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id7 (7, 0, 7344, 6120) -> (7, 0, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60243514] |
| `0x60252598..0x602525a0` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id6 (6, 0, 5040, 4320) -> (6, 0, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60243564] |
| `0x602525a0..0x602525a8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id7 (7, 0, 5184, 4320) -> (7, 0, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x6024356c] |
| `0x60afb814..0x60afb81c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id6 (6, 0, 3536, 3024) -> (6, 0, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a220] |
| `0x60afb81c..0x60afb824` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id7 (7, 0, 3632, 3024) -> (7, 0, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b0a228] |
| `0x60afb86c..0x60afb874` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id6 (6, 0, 1120, 960) -> (6, 0, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a278] |
| `0x60afb874..0x60afb87c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id7 (7, 0, 1152, 960) -> (7, 0, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b0a280] |
| `0x60afb8bc..0x60afb8c4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id6 (6, 0, 1344, 1152) -> (6, 0, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a2c8] |
| `0x60afb8c4..0x60afb8cc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id7 (7, 0, 1440, 1200) -> (7, 0, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b0a2d0] |
| `0x60afb90c..0x60afb914` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id6 (6, 0, 1680, 1440) -> (6, 0, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a318] |
| `0x60afb914..0x60afb91c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id7 (7, 0, 1728, 1440) -> (7, 0, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b0a320] |
| `0x60afb9ac..0x60afb9b4` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id6 (6, 0, 2240, 1920) -> (6, 0, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a3b8] |
| `0x60afb9b4..0x60afb9bc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id7 (7, 0, 2304, 1920) -> (7, 0, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b0a3c0] |
| `0x60afba4c..0x60afba54` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id6 (6, 0, 2800, 2400) -> (6, 0, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a458] |
| `0x60afba54..0x60afba5c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id7 (7, 0, 2880, 2400) -> (7, 0, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b0a460] |
| `0x60afbb3c..0x60afbb44` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id6 (6, 0, 4544, 3888) -> (6, 0, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a548] |
| `0x60afbb44..0x60afbb4c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id7 (7, 0, 4672, 3888) -> (7, 0, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b0a550] |
| `0x60afbbdc..0x60afbbe4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id6 (6, 0, 224, 192) -> (6, 0, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a5e8] |
| `0x60afbbe4..0x60afbbec` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id7 (7, 0, 288, 240) -> (7, 0, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b0a5f0] |
| `0x60afbc2c..0x60afbc34` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id6 (6, 0, 560, 480) -> (6, 0, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a638] |
| `0x60afbc34..0x60afbc3c` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id7 (7, 0, 576, 480) -> (7, 0, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b0a640] |
| `0x60afbc7c..0x60afbc84` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id6 (6, 0, 896, 768) -> (6, 0, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a688] |
| `0x60afbc84..0x60afbc8c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id7 (7, 0, 912, 760) -> (7, 0, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b0a690] |
| `0x604eabb0..0x604eabb6` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id6 (4544, 3888, 1543) -> (5184, 1920, 6209) (XPan 65:24, align 16, stock class 8) [E-P7 0x604e92e4] |
| `0x604eabb6..0x604eabbc` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id7 (4672, 3888, 1286) -> (5184, 2224, 2325) (21:9, align 16, stock class 8) [E-P7 0x604e92ea] |
| `0x6051ff04..0x6051ff0a` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id6 (3472, 2976, 1543) -> (3968, 1472, 6209) (XPan 65:24, align 16, stock class 2) [E-P7 0x605221bc] |
| `0x6051ff0a..0x6051ff10` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id7 (3572, 2976, 1286) -> (3968, 1696, 2325) (21:9, align 16, stock class 2) [E-P7 0x605221c2] |
| `0x60b7d83c..0x60b7d848` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id6 (6, 3536, 3024) -> (6, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c6ec] |
| `0x60b7d848..0x60b7d854` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id7 (7, 3632, 3024) -> (7, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b8c6f8] |
| `0x60b7d8b4..0x60b7d8c0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id6 (6, 1120, 960) -> (6, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c764] |
| `0x60b7d8c0..0x60b7d8cc` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id7 (7, 1152, 960) -> (7, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b8c770] |
| `0x60b7d92c..0x60b7d938` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id6 (6, 1344, 1152) -> (6, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c7dc] |
| `0x60b7d938..0x60b7d944` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id7 (7, 1440, 1200) -> (7, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b8c7e8] |
| `0x60b7da94..0x60b7daa0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id6 (6, 2240, 1920) -> (6, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c944] |
| `0x60b7daa0..0x60b7daac` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id7 (7, 2304, 1920) -> (7, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b8c950] |
| `0x60b7db84..0x60b7db90` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id6 (6, 2800, 2400) -> (6, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8ca34] |
| `0x60b7db90..0x60b7db9c` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id7 (7, 2880, 2400) -> (7, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b8ca40] |
| `0x60b7dcec..0x60b7dcf8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id6 (6, 4544, 3888) -> (6, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cb9c] |
| `0x60b7dcf8..0x60b7dd04` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id7 (7, 4672, 3888) -> (7, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b8cba8] |
| `0x60b7dddc..0x60b7dde8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id6 (6, 1680, 1440) -> (6, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cc8c] |
| `0x60b7dde8..0x60b7ddf4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id7 (7, 1728, 1440) -> (7, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b8cc98] |
| `0x60b7de54..0x60b7de60` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id6 (6, 224, 192) -> (6, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd04] |
| `0x60b7de60..0x60b7de6c` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id7 (7, 288, 240) -> (7, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b8cd10] |
| `0x60b7decc..0x60b7ded8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id6 (6, 7136, 6120) -> (6, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd7c] |
| `0x60b7ded8..0x60b7dee4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id7 (7, 7344, 6120) -> (7, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60b8cd88] |
| `0x60b7df44..0x60b7df50` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id6 (6, 5040, 4320) -> (6, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cdf4] |
| `0x60b7df50..0x60b7df5c` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id7 (7, 5184, 4320) -> (7, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x60b8ce00] |
| `0x60b7e05c..0x60b7e068` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id6 (6, 560, 480) -> (6, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf0c] |
| `0x60b7e068..0x60b7e074` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id7 (7, 576, 480) -> (7, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b8cf18] |
| `0x60b7e0d4..0x60b7e0e0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id6 (6, 896, 768) -> (6, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf84] |
| `0x60b7e0e0..0x60b7e0ec` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id7 (7, 912, 760) -> (7, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b8cf90] |
| `0x6053b848..0x6053b878` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id6: (4544, 0, 140, 1680, 224, 560, 896, 1120, 1344, 0, 0, 2240, 0, 2800, 0, 0 [E-P7 0x6053df0c] |
| `0x6053b878..0x6053b8a8` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id7: (4672, 0, 144, 1728, 288, 576, 912, 1152, 1440, 0, 0, 2304, 0, 2880, 0, 0 [E-P7 0x6053df3c] |
| `0x6053b9f8..0x6053ba28` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id6: (3888, 0, 120, 1440, 192, 480, 768, 960, 1152, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0bc] |
| `0x6053ba28..0x6053ba58` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id7: (3888, 0, 120, 1440, 240, 480, 760, 960, 1200, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0ec] |
| `0x6053bb82..0x6053bb86` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class W ids 6/7 (560, 576) -> (640, 640) [E-P7 0x6053e246] |
| `0x6053bb94..0x6053bb98` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class H ids 6/7 (480, 480) -> (240, 272) [E-P7 0x6053e258] |
| `0x6053b678..0x6053b680` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: ORF AspectFrame ids 6/7 -> width-limited case 0x603f8d11 |
| `0x60af2c6c..0x60af2c74` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S6 fit group ids 6/7 -> wide group 0x60872fe7 |
| `0x6085b970..0x6085b978` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b970 -> 65:24 |
| `0x6085b978..0x6085b97c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b978 -> 21:9 |
| `0x608843d7..0x608843e6` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a18..0x60af5a24` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608844aa..0x608844b9` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a44..0x60af5a50` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60892b66..0x60892b75` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff0e8..0x60aff0f4` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 jump entries 5 -> default, 6/7 -> new blocks |
| `0x6089499c..0x608949ab` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff6dc..0x60aff6e8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608d3d75..0x608d3d84` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60b10954..0x60b10960` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60245f70..0x60245f74` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: LV/AF u8 ratio pair ids 6/7 (7:6, 6:5) -> 16:9 (.data, RAM copy) |
| `0x604e2006..0x604e200e` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16 ratio pair ids 6/7 -> 16:9 |
| `0x604db692..0x604db6a2` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: 320x240 per-aspect bounds ids 6/7 -> the 16:9 row |
| `0x6087bd4e..0x6087bd62` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af3580..0x60af3590` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c054..0x6087c068` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35ac..0x60af35bc` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c54a..0x6087c55e` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35d8..0x60af35e8` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x60716f74..0x60716f7c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f5c ids 6/7 (0,0) -> 16:9 row |
| `0x60716fa0..0x60716fa8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f88 ids 6/7 (0,0) -> 16:9 row |
| `0x6066333c..0x60663356` | 26 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x6066333c: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x606633ae..0x606633c8` | 26 | 12 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x606633ae: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x6122b600..0x6122b680` | 128 | 122 | `section_6_tail` | feature_aspect_pano: AF/overlay lookup stubs in Sec 6 ext (128 B) |
| `0x60dcf86d..0x60dcf872` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook af_sel @0x60dcf86d -> 0x6122b600 |
| `0x60df0298..0x60df029d` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag1 @0x60df0298 -> 0x6122b618 |
| `0x60df0463..0x60df0468` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag2 @0x60df0463 -> 0x6122b62c |
| `0x60e276e9..0x60e276ee` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook mt @0x60e276e9 -> 0x6122b640 |
| `0x60e3075f..0x60e30765` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook sv @0x60e3075f -> 0x6122b654 |
| `0x60baacef..0x60baacf5` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook df @0x60baacef -> 0x6122b669 |
| `0x61227c00..0x61227ffe` | 1022 | 1022 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (1022 B) |
| `0x6122b9f4..0x6122ba11` | 29 | 28 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (29 B) |
| `0x6122ba14..0x6122bbff` | 491 | 491 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (491 B) |
| `0x6122bcb0..0x6122bfd7` | 807 | 807 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (807 B) |
| `0x60d0c509..0x60d0c50f` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: osd_bitmap_get hook @0x60d0c509 -> RID 0x7e00..0x7e03 resolver 0x6122b9f4 |
| `0x61229600..0x61229d7c` | 1916 | 1888 | `section_6_tail` | feature_aspect_pano: SCP aspect tile + LV info icon data (1916 B): PTRS' @0x61229600, 106x31 records RID 0x7e04/0x7e05, 7-entry state tables and image lists, style zeros |
| `0x60df93f8..0x60df93fc` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60df93f8 -> 7 entries |
| `0x60df93fc..0x60df93fe` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x60dff75a..0x60dff75e` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60dff75a -> 7 entries |
| `0x60dff75e..0x60dff760` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x6108b2c0..0x6108b2cc` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect tile widget: 7 images |
| `0x60e24eee..0x60e24ef2` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24eee |
| `0x60e24ef4..0x60e24ef6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 5 -> 7 |
| `0x60e24f1f..0x60e24f23` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24f1f |
| `0x60e24f25..0x60e24f27` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 4 -> 6 |
| `0x610779c4..0x610779d0` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon widget: 7 images |
| `0x60d994f4..0x60d99518` | 36 | 35 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon draw: state -> image index (2,4,6,5,3 -> 0,1,2,4,3; 7 -> 5, 9 -> 6) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210110` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x60210110..0x60210123` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_movie_log` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot, feature_movie_log)
- **Package:** `firmware/builds/caduceus_both_full_ux_movie_log/E140_caduceus_both_full_ux_movie_log.pkg.bin` (`26,214,400` B, SHA-256 `f9af66f2f4eccbd639c063a9e6e99e96aa3a3b07d01faaaf654305834993c7cd`)
- **Edits:** `338` spans, `38500` bytes modified in `0x100` (`37124` B in proven section tails, `8016` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100f6] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x60210110] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6031c64e..0x6031c661` | 19 | 19 | `allowlisted_hook_or_data` | feature_movie_log in-place +929 writer rewrite @ 0x6031c64e (19 B, no hook/gate): movie pm 3 -> +929 = 2 |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210110` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x60210110..0x60210123` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_xpan_log` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot, feature_movie_log, feature_aspect_pano)
- **Package:** `firmware/builds/caduceus_both_full_ux_xpan_log/E140_caduceus_both_full_ux_xpan_log.pkg.bin` (`26,214,400` B, SHA-256 `50e421a06404288af4a7ecd228617718c10181a1493489c39f318bb5d3e9253e`)
- **Edits:** `498` spans, `44372` bytes modified in `0x100` (`42280` B in proven section tails, `9457` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100f6] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x60210110] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6031c64e..0x6031c661` | 19 | 19 | `allowlisted_hook_or_data` | feature_movie_log in-place +929 writer rewrite @ 0x6031c64e (19 B, no hook/gate): movie pm 3 -> +929 = 2 |
| `0x602107f8..0x602107ff` | 7 | 7 | `section_1_tail` | feature_aspect_pano: aspect value list [1,3,2,4,9,6,7] in the Sec 1 tail @0x602107f8 |
| `0x604d1138..0x604d113c` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 list -> [1,3,2,4,9,6,7] @0x602107f8 |
| `0x604d1140..0x604d1141` | 1 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 count 5 -> 7 |
| `0x6122b700..0x6122b9f4` | 756 | 756 | `section_6_tail` | feature_aspect_pano: option lists in Sec 6 ext: main menu 8 @0x6122b700, SCP A' 7 @0x6122b760, B' 7 @0x6122b7b4 (+6 Panorama, +7 Wide, text), row-16 A' @0x6122b808 B' @0x6122b85c, size readout ids @0x6122b8ba rows @0x6122b8c8 |
| `0x6115faf2..0x6115faf8` | 6 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: main-menu Image Aspect descriptor: count 6 -> 8, list -> ext |
| `0x6115bbfe..0x6115bc08` | 10 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP/Live Control 270 record: count 5 -> 7, lists -> ext |
| `0x61150088..0x61150094` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: Lv_Control row 16 (SCP aspect strip): 7-entry A'/B' in ext |
| `0x60e9f02c..0x60e9f030` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f02c -> rows'+2 |
| `0x60e9f034..0x60e9f038` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f034 -> rows'+16 |
| `0x60e9f069..0x60e9f06d` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f069 -> rows'+0 |
| `0x60e9f07c..0x60e9f080` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f07c -> ids'+0 |
| `0x60e9f0b1..0x60e9f0b5` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f0b1 -> rows'+0 |
| `0x60e9f09e..0x60e9f0a0` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout cmp 5,d1 -> 7 (id count) |
| `0x60e9f0a4..0x60e9f0a6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 22,a0 -> 30 (row size) |
| `0x60e9f0aa..0x60e9f0ad` | 3 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout mul 22,d2 -> 30 (row size) |
| `0x60e9f08f..0x60e9f091` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a0 -> 16 (h column) |
| `0x60e9f0c3..0x60e9f0c5` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a2 -> 16 (h column, log) |
| `0x601e5c88..0x601e5c8c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id6 (560, 480) -> (720, 272) (XPan 65:24, align 16, stock class 4) [E-P7 0x601e5fe4] |
| `0x601e5c8c..0x601e5c90` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id7 (576, 480) -> (720, 304) (21:9, align 16, stock class 4) [E-P7 0x601e5fe8] |
| `0x601e5cbc..0x601e5cc0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id6 (784, 672) -> (1008, 368) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e6018] |
| `0x601e5cc0..0x601e5cc4` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id7 (806, 672) -> (1008, 432) (21:9, align 16, stock class 2) [E-P7 0x601e601c] |
| `0x601e5cf0..0x601e5cf4` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e604c] |
| `0x601e5cf4..0x601e5cf8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id7 (920, 768) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x601e6050] |
| `0x60256fe4..0x60256fe8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248060] |
| `0x60256fe8..0x60256fec` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60248064] |
| `0x6025700c..0x60257010` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248088] |
| `0x60257010..0x60257014` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x6024808c] |
| `0x60257034..0x60257038` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480b0] |
| `0x60257038..0x6025703c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602480b4] |
| `0x6025705c..0x60257060` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480d8] |
| `0x60257060..0x60257064` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602480dc] |
| `0x60257084..0x60257088` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id6 (140, 120) -> (160, 64) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248100] |
| `0x60257088..0x6025708c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id7 (144, 120) -> (160, 64) (21:9, align 16, stock class 2) [E-P7 0x60248104] |
| `0x602570d4..0x602570d8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248150] |
| `0x602570d8..0x602570dc` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 2) [E-P7 0x60248154] |
| `0x602570fc..0x60257100` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248178] |
| `0x60257100..0x60257104` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 2) [E-P7 0x6024817c] |
| `0x60257124..0x60257128` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481a0] |
| `0x60257128..0x6025712c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 8) [E-P7 0x602481a4] |
| `0x6025714c..0x60257150` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481c8] |
| `0x60257150..0x60257154` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602481cc] |
| `0x60257174..0x60257178` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481f0] |
| `0x60257178..0x6025717c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602481f4] |
| `0x6025719c..0x602571a0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id6 (224, 192) -> (320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248218] |
| `0x602571a0..0x602571a4` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id7 (288, 240) -> (320, 144) (21:9, align 16, stock class 8) [E-P7 0x6024821c] |
| `0x60520144..0x60520148` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x605223fc] |
| `0x60520148..0x6052014c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x60522400] |
| `0x6053120c..0x6053121c` | 16 | 9 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id6 (40, 0, 560, 480, 40, 34, 599, 445) -> (0, 120, 640, 240, 0, 120, 639, 359) (XPan 65:24, [E-P7 0x605338d0] |
| `0x6053121c..0x6053122c` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id7 (32, 0, 576, 480, 32, 34, 607, 445) -> (0, 104, 640, 272, 0, 104, 639, 375) (21:9, align [E-P7 0x605338e0] |
| `0x605312bc..0x605312cc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id6 (180, 120, 280, 240, 20, 17, 299, 222) -> (160, 184, 320, 112, 0, 64, 319, 175) (XPan 65 [E-P7 0x60533980] |
| `0x605312cc..0x605312dc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id7 (176, 120, 288, 240, 16, 17, 303, 222) -> (160, 168, 320, 144, 0, 48, 319, 191) (21:9, a [E-P7 0x60533990] |
| `0x60252540..0x60252548` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id6 (6, 0, 7136, 6120) -> (6, 0, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x6024350c] |
| `0x60252548..0x60252550` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id7 (7, 0, 7344, 6120) -> (7, 0, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60243514] |
| `0x60252598..0x602525a0` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id6 (6, 0, 5040, 4320) -> (6, 0, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60243564] |
| `0x602525a0..0x602525a8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id7 (7, 0, 5184, 4320) -> (7, 0, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x6024356c] |
| `0x60afb814..0x60afb81c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id6 (6, 0, 3536, 3024) -> (6, 0, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a220] |
| `0x60afb81c..0x60afb824` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id7 (7, 0, 3632, 3024) -> (7, 0, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b0a228] |
| `0x60afb86c..0x60afb874` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id6 (6, 0, 1120, 960) -> (6, 0, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a278] |
| `0x60afb874..0x60afb87c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id7 (7, 0, 1152, 960) -> (7, 0, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b0a280] |
| `0x60afb8bc..0x60afb8c4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id6 (6, 0, 1344, 1152) -> (6, 0, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a2c8] |
| `0x60afb8c4..0x60afb8cc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id7 (7, 0, 1440, 1200) -> (7, 0, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b0a2d0] |
| `0x60afb90c..0x60afb914` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id6 (6, 0, 1680, 1440) -> (6, 0, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a318] |
| `0x60afb914..0x60afb91c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id7 (7, 0, 1728, 1440) -> (7, 0, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b0a320] |
| `0x60afb9ac..0x60afb9b4` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id6 (6, 0, 2240, 1920) -> (6, 0, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a3b8] |
| `0x60afb9b4..0x60afb9bc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id7 (7, 0, 2304, 1920) -> (7, 0, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b0a3c0] |
| `0x60afba4c..0x60afba54` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id6 (6, 0, 2800, 2400) -> (6, 0, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a458] |
| `0x60afba54..0x60afba5c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id7 (7, 0, 2880, 2400) -> (7, 0, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b0a460] |
| `0x60afbb3c..0x60afbb44` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id6 (6, 0, 4544, 3888) -> (6, 0, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a548] |
| `0x60afbb44..0x60afbb4c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id7 (7, 0, 4672, 3888) -> (7, 0, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b0a550] |
| `0x60afbbdc..0x60afbbe4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id6 (6, 0, 224, 192) -> (6, 0, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a5e8] |
| `0x60afbbe4..0x60afbbec` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id7 (7, 0, 288, 240) -> (7, 0, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b0a5f0] |
| `0x60afbc2c..0x60afbc34` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id6 (6, 0, 560, 480) -> (6, 0, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a638] |
| `0x60afbc34..0x60afbc3c` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id7 (7, 0, 576, 480) -> (7, 0, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b0a640] |
| `0x60afbc7c..0x60afbc84` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id6 (6, 0, 896, 768) -> (6, 0, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a688] |
| `0x60afbc84..0x60afbc8c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id7 (7, 0, 912, 760) -> (7, 0, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b0a690] |
| `0x604eabb0..0x604eabb6` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id6 (4544, 3888, 1543) -> (5184, 1920, 6209) (XPan 65:24, align 16, stock class 8) [E-P7 0x604e92e4] |
| `0x604eabb6..0x604eabbc` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id7 (4672, 3888, 1286) -> (5184, 2224, 2325) (21:9, align 16, stock class 8) [E-P7 0x604e92ea] |
| `0x6051ff04..0x6051ff0a` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id6 (3472, 2976, 1543) -> (3968, 1472, 6209) (XPan 65:24, align 16, stock class 2) [E-P7 0x605221bc] |
| `0x6051ff0a..0x6051ff10` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id7 (3572, 2976, 1286) -> (3968, 1696, 2325) (21:9, align 16, stock class 2) [E-P7 0x605221c2] |
| `0x60b7d83c..0x60b7d848` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id6 (6, 3536, 3024) -> (6, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c6ec] |
| `0x60b7d848..0x60b7d854` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id7 (7, 3632, 3024) -> (7, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b8c6f8] |
| `0x60b7d8b4..0x60b7d8c0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id6 (6, 1120, 960) -> (6, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c764] |
| `0x60b7d8c0..0x60b7d8cc` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id7 (7, 1152, 960) -> (7, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b8c770] |
| `0x60b7d92c..0x60b7d938` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id6 (6, 1344, 1152) -> (6, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c7dc] |
| `0x60b7d938..0x60b7d944` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id7 (7, 1440, 1200) -> (7, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b8c7e8] |
| `0x60b7da94..0x60b7daa0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id6 (6, 2240, 1920) -> (6, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c944] |
| `0x60b7daa0..0x60b7daac` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id7 (7, 2304, 1920) -> (7, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b8c950] |
| `0x60b7db84..0x60b7db90` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id6 (6, 2800, 2400) -> (6, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8ca34] |
| `0x60b7db90..0x60b7db9c` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id7 (7, 2880, 2400) -> (7, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b8ca40] |
| `0x60b7dcec..0x60b7dcf8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id6 (6, 4544, 3888) -> (6, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cb9c] |
| `0x60b7dcf8..0x60b7dd04` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id7 (7, 4672, 3888) -> (7, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b8cba8] |
| `0x60b7dddc..0x60b7dde8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id6 (6, 1680, 1440) -> (6, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cc8c] |
| `0x60b7dde8..0x60b7ddf4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id7 (7, 1728, 1440) -> (7, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b8cc98] |
| `0x60b7de54..0x60b7de60` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id6 (6, 224, 192) -> (6, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd04] |
| `0x60b7de60..0x60b7de6c` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id7 (7, 288, 240) -> (7, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b8cd10] |
| `0x60b7decc..0x60b7ded8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id6 (6, 7136, 6120) -> (6, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd7c] |
| `0x60b7ded8..0x60b7dee4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id7 (7, 7344, 6120) -> (7, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60b8cd88] |
| `0x60b7df44..0x60b7df50` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id6 (6, 5040, 4320) -> (6, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cdf4] |
| `0x60b7df50..0x60b7df5c` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id7 (7, 5184, 4320) -> (7, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x60b8ce00] |
| `0x60b7e05c..0x60b7e068` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id6 (6, 560, 480) -> (6, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf0c] |
| `0x60b7e068..0x60b7e074` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id7 (7, 576, 480) -> (7, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b8cf18] |
| `0x60b7e0d4..0x60b7e0e0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id6 (6, 896, 768) -> (6, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf84] |
| `0x60b7e0e0..0x60b7e0ec` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id7 (7, 912, 760) -> (7, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b8cf90] |
| `0x6053b848..0x6053b878` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id6: (4544, 0, 140, 1680, 224, 560, 896, 1120, 1344, 0, 0, 2240, 0, 2800, 0, 0 [E-P7 0x6053df0c] |
| `0x6053b878..0x6053b8a8` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id7: (4672, 0, 144, 1728, 288, 576, 912, 1152, 1440, 0, 0, 2304, 0, 2880, 0, 0 [E-P7 0x6053df3c] |
| `0x6053b9f8..0x6053ba28` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id6: (3888, 0, 120, 1440, 192, 480, 768, 960, 1152, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0bc] |
| `0x6053ba28..0x6053ba58` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id7: (3888, 0, 120, 1440, 240, 480, 760, 960, 1200, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0ec] |
| `0x6053bb82..0x6053bb86` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class W ids 6/7 (560, 576) -> (640, 640) [E-P7 0x6053e246] |
| `0x6053bb94..0x6053bb98` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class H ids 6/7 (480, 480) -> (240, 272) [E-P7 0x6053e258] |
| `0x6053b678..0x6053b680` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: ORF AspectFrame ids 6/7 -> width-limited case 0x603f8d11 |
| `0x60af2c6c..0x60af2c74` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S6 fit group ids 6/7 -> wide group 0x60872fe7 |
| `0x6085b970..0x6085b978` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b970 -> 65:24 |
| `0x6085b978..0x6085b97c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b978 -> 21:9 |
| `0x608843d7..0x608843e6` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a18..0x60af5a24` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608844aa..0x608844b9` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a44..0x60af5a50` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60892b66..0x60892b75` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff0e8..0x60aff0f4` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 jump entries 5 -> default, 6/7 -> new blocks |
| `0x6089499c..0x608949ab` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff6dc..0x60aff6e8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608d3d75..0x608d3d84` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60b10954..0x60b10960` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60245f70..0x60245f74` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: LV/AF u8 ratio pair ids 6/7 (7:6, 6:5) -> 16:9 (.data, RAM copy) |
| `0x604e2006..0x604e200e` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16 ratio pair ids 6/7 -> 16:9 |
| `0x604db692..0x604db6a2` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: 320x240 per-aspect bounds ids 6/7 -> the 16:9 row |
| `0x6087bd4e..0x6087bd62` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af3580..0x60af3590` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c054..0x6087c068` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35ac..0x60af35bc` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c54a..0x6087c55e` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35d8..0x60af35e8` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x60716f74..0x60716f7c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f5c ids 6/7 (0,0) -> 16:9 row |
| `0x60716fa0..0x60716fa8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f88 ids 6/7 (0,0) -> 16:9 row |
| `0x6066333c..0x60663356` | 26 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x6066333c: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x606633ae..0x606633c8` | 26 | 12 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x606633ae: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x6122b600..0x6122b680` | 128 | 122 | `section_6_tail` | feature_aspect_pano: AF/overlay lookup stubs in Sec 6 ext (128 B) |
| `0x60dcf86d..0x60dcf872` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook af_sel @0x60dcf86d -> 0x6122b600 |
| `0x60df0298..0x60df029d` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag1 @0x60df0298 -> 0x6122b618 |
| `0x60df0463..0x60df0468` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag2 @0x60df0463 -> 0x6122b62c |
| `0x60e276e9..0x60e276ee` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook mt @0x60e276e9 -> 0x6122b640 |
| `0x60e3075f..0x60e30765` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook sv @0x60e3075f -> 0x6122b654 |
| `0x60baacef..0x60baacf5` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook df @0x60baacef -> 0x6122b669 |
| `0x61227c00..0x61227ffe` | 1022 | 1022 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (1022 B) |
| `0x6122b9f4..0x6122ba11` | 29 | 28 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (29 B) |
| `0x6122ba14..0x6122bbff` | 491 | 491 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (491 B) |
| `0x6122bcb0..0x6122bfd7` | 807 | 807 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (807 B) |
| `0x60d0c509..0x60d0c50f` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: osd_bitmap_get hook @0x60d0c509 -> RID 0x7e00..0x7e03 resolver 0x6122b9f4 |
| `0x61229600..0x61229d7c` | 1916 | 1888 | `section_6_tail` | feature_aspect_pano: SCP aspect tile + LV info icon data (1916 B): PTRS' @0x61229600, 106x31 records RID 0x7e04/0x7e05, 7-entry state tables and image lists, style zeros |
| `0x60df93f8..0x60df93fc` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60df93f8 -> 7 entries |
| `0x60df93fc..0x60df93fe` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x60dff75a..0x60dff75e` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60dff75a -> 7 entries |
| `0x60dff75e..0x60dff760` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x6108b2c0..0x6108b2cc` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect tile widget: 7 images |
| `0x60e24eee..0x60e24ef2` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24eee |
| `0x60e24ef4..0x60e24ef6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 5 -> 7 |
| `0x60e24f1f..0x60e24f23` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24f1f |
| `0x60e24f25..0x60e24f27` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 4 -> 6 |
| `0x610779c4..0x610779d0` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon widget: 7 images |
| `0x60d994f4..0x60d99518` | 36 | 35 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon draw: state -> image index (2,4,6,5,3 -> 0,1,2,4,3; 7 -> 5, 9 -> 6) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210110` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x60210110..0x60210123` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_rs_probe` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_video_rot, feature_rs_probe)
- **Package:** `firmware/builds/caduceus_both_full_ux_rs_probe/E140_caduceus_both_full_ux_rs_probe.pkg.bin` (`26,214,400` B, SHA-256 `5af917d3de5f2798953d731e3a97c5774633354f31ae178fd9b1462661b2ce3f`)
- **Edits:** `333` spans, `38528` bytes modified in `0x100` (`37184` B in proven section tails, `7983` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x602100f6] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x6122bc40..0x6122bcaa` | 106 | 104 | `section_6_tail` | feature_rs_probe rs_e in Sec 6 ext (106 B): rs_flg = 1 only at M 1/4000 single, no strobe, not silent (#123 camera probe) |
| `0x602ac1c2..0x602ac1c9` | 7 | 7 | `allowlisted_hook_or_data` | rs decider call 0x602ac1c2 -> feature_rs_probe rs_e [via section gate 0x60210109] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210109` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x60210109..0x60210123` | 26 | 26 | `section_1_tail` | section gate (rs decider call -> rs_probe rs_e (#123)): wait for all sections before 0x6122bc40 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_max` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_ir_swap, feature_movie_bitrate, feature_video_rot, feature_aspect_pano, feature_movie_log, feature_rs_probe)
- **Package:** `firmware/builds/caduceus_both_full_ux_max/E140_caduceus_both_full_ux_max.pkg.bin` (`26,214,400` B, SHA-256 `c1c89e725fa46badf207453acbf1f28a38e3607059f346767d915a168c85a63e`)
- **Edits:** `501` spans, `44509` bytes modified in `0x100` (`42412` B in proven section tails, `9464` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122ad80..0x6122adae` | 46 | 43 | `section_6_tail` | feature_ir_swap wrapper in Sec 6 ext (46 B, ir_e=0x6122ad80, ir_swap_matrix=0x6122ad98) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e [via section gate 0x602100f6] |
| `0x60537538..0x6053753c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 30p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537548..0x6053754c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 25p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x60537558..0x6053755c` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: 4K UHD 24p (table 0x605374c0 mode 1, column F) 100 M -> 150 M bit/s |
| `0x603de91f..0x603de923` | 4 | 4 | `allowlisted_hook_or_data` | feature_movie_bitrate: ulMaxBitrate 0x603de91d mov 105000000,d0 -> 157500000 |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x60210110] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x602107f8..0x602107ff` | 7 | 7 | `section_1_tail` | feature_aspect_pano: aspect value list [1,3,2,4,9,6,7] in the Sec 1 tail @0x602107f8 |
| `0x604d1138..0x604d113c` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 list -> [1,3,2,4,9,6,7] @0x602107f8 |
| `0x604d1140..0x604d1141` | 1 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: validator sid 270 count 5 -> 7 |
| `0x6122b700..0x6122b9f4` | 756 | 756 | `section_6_tail` | feature_aspect_pano: option lists in Sec 6 ext: main menu 8 @0x6122b700, SCP A' 7 @0x6122b760, B' 7 @0x6122b7b4 (+6 Panorama, +7 Wide, text), row-16 A' @0x6122b808 B' @0x6122b85c, size readout ids @0x6122b8ba rows @0x6122b8c8 |
| `0x6115faf2..0x6115faf8` | 6 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: main-menu Image Aspect descriptor: count 6 -> 8, list -> ext |
| `0x6115bbfe..0x6115bc08` | 10 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP/Live Control 270 record: count 5 -> 7, lists -> ext |
| `0x61150088..0x61150094` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: Lv_Control row 16 (SCP aspect strip): 7-entry A'/B' in ext |
| `0x60e9f02c..0x60e9f030` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f02c -> rows'+2 |
| `0x60e9f034..0x60e9f038` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f034 -> rows'+16 |
| `0x60e9f069..0x60e9f06d` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f069 -> rows'+0 |
| `0x60e9f07c..0x60e9f080` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f07c -> ids'+0 |
| `0x60e9f0b1..0x60e9f0b5` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout literal @0x60e9f0b1 -> rows'+0 |
| `0x60e9f09e..0x60e9f0a0` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout cmp 5,d1 -> 7 (id count) |
| `0x60e9f0a4..0x60e9f0a6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 22,a0 -> 30 (row size) |
| `0x60e9f0aa..0x60e9f0ad` | 3 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout mul 22,d2 -> 30 (row size) |
| `0x60e9f08f..0x60e9f091` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a0 -> 16 (h column) |
| `0x60e9f0c3..0x60e9f0c5` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: size readout add 12,a2 -> 16 (h column, log) |
| `0x601e5c88..0x601e5c8c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id6 (560, 480) -> (720, 272) (XPan 65:24, align 16, stock class 4) [E-P7 0x601e5fe4] |
| `0x601e5c8c..0x601e5c90` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e5fd0 id7 (576, 480) -> (720, 304) (21:9, align 16, stock class 4) [E-P7 0x601e5fe8] |
| `0x601e5cbc..0x601e5cc0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id6 (784, 672) -> (1008, 368) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e6018] |
| `0x601e5cc0..0x601e5cc4` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6004 id7 (806, 672) -> (1008, 432) (21:9, align 16, stock class 2) [E-P7 0x601e601c] |
| `0x601e5cf0..0x601e5cf4` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x601e604c] |
| `0x601e5cf4..0x601e5cf8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x601e6038 id7 (920, 768) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x601e6050] |
| `0x60256fe4..0x60256fe8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248060] |
| `0x60256fe8..0x60256fec` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024804c id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60248064] |
| `0x6025700c..0x60257010` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248088] |
| `0x60257010..0x60257014` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248074 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 8) [E-P7 0x6024808c] |
| `0x60257034..0x60257038` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480b0] |
| `0x60257038..0x6025703c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024809c id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602480b4] |
| `0x6025705c..0x60257060` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602480d8] |
| `0x60257060..0x60257064` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480c4 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602480dc] |
| `0x60257084..0x60257088` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id6 (140, 120) -> (160, 64) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248100] |
| `0x60257088..0x6025708c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602480ec id7 (144, 120) -> (160, 64) (21:9, align 16, stock class 2) [E-P7 0x60248104] |
| `0x602570d4..0x602570d8` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248150] |
| `0x602570d8..0x602570dc` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024813c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 2) [E-P7 0x60248154] |
| `0x602570fc..0x60257100` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 2) [E-P7 0x60248178] |
| `0x60257100..0x60257104` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248164 id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 2) [E-P7 0x6024817c] |
| `0x60257124..0x60257128` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id6 (1680, 1440) -> (1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481a0] |
| `0x60257128..0x6025712c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x6024818c id7 (1728, 1440) -> (1920, 816) (21:9, align 16, stock class 8) [E-P7 0x602481a4] |
| `0x6025714c..0x60257150` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id6 (1120, 960) -> (1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481c8] |
| `0x60257150..0x60257154` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481b4 id7 (1152, 960) -> (1280, 544) (21:9, align 16, stock class 8) [E-P7 0x602481cc] |
| `0x60257174..0x60257178` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id6 (560, 480) -> (640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x602481f0] |
| `0x60257178..0x6025717c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x602481dc id7 (576, 480) -> (640, 272) (21:9, align 16, stock class 8) [E-P7 0x602481f4] |
| `0x6025719c..0x602571a0` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id6 (224, 192) -> (320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60248218] |
| `0x602571a0..0x602571a4` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x60248204 id7 (288, 240) -> (320, 144) (21:9, align 16, stock class 8) [E-P7 0x6024821c] |
| `0x60520144..0x60520148` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id6 (896, 768) -> (1024, 384) (XPan 65:24, align 16, stock class 2) [E-P7 0x605223fc] |
| `0x60520148..0x6052014c` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16wh@0x605223e8 id7 (912, 760) -> (1024, 432) (21:9, align 16, stock class 2) [E-P7 0x60522400] |
| `0x6053120c..0x6053121c` | 16 | 9 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id6 (40, 0, 560, 480, 40, 34, 599, 445) -> (0, 120, 640, 240, 0, 120, 639, 359) (XPan 65:24, [E-P7 0x605338d0] |
| `0x6053121c..0x6053122c` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533880 id7 (32, 0, 576, 480, 32, 34, 607, 445) -> (0, 104, 640, 272, 0, 104, 639, 375) (21:9, align [E-P7 0x605338e0] |
| `0x605312bc..0x605312cc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id6 (180, 120, 280, 240, 20, 17, 299, 222) -> (160, 184, 320, 112, 0, 64, 319, 175) (XPan 65 [E-P7 0x60533980] |
| `0x605312cc..0x605312dc` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: rect16@0x60533930 id7 (176, 120, 288, 240, 16, 17, 303, 222) -> (160, 168, 320, 144, 0, 48, 319, 191) (21:9, a [E-P7 0x60533990] |
| `0x60252540..0x60252548` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id6 (6, 0, 7136, 6120) -> (6, 0, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x6024350c] |
| `0x60252548..0x60252550` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x602434e4 id7 (7, 0, 7344, 6120) -> (7, 0, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60243514] |
| `0x60252598..0x602525a0` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id6 (6, 0, 5040, 4320) -> (6, 0, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60243564] |
| `0x602525a0..0x602525a8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x6024353c id7 (7, 0, 5184, 4320) -> (7, 0, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x6024356c] |
| `0x60afb814..0x60afb81c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id6 (6, 0, 3536, 3024) -> (6, 0, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a220] |
| `0x60afb81c..0x60afb824` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a1f8 id7 (7, 0, 3632, 3024) -> (7, 0, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b0a228] |
| `0x60afb86c..0x60afb874` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id6 (6, 0, 1120, 960) -> (6, 0, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a278] |
| `0x60afb874..0x60afb87c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a250 id7 (7, 0, 1152, 960) -> (7, 0, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b0a280] |
| `0x60afb8bc..0x60afb8c4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id6 (6, 0, 1344, 1152) -> (6, 0, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a2c8] |
| `0x60afb8c4..0x60afb8cc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2a0 id7 (7, 0, 1440, 1200) -> (7, 0, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b0a2d0] |
| `0x60afb90c..0x60afb914` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id6 (6, 0, 1680, 1440) -> (6, 0, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a318] |
| `0x60afb914..0x60afb91c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a2f0 id7 (7, 0, 1728, 1440) -> (7, 0, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b0a320] |
| `0x60afb9ac..0x60afb9b4` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id6 (6, 0, 2240, 1920) -> (6, 0, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a3b8] |
| `0x60afb9b4..0x60afb9bc` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a390 id7 (7, 0, 2304, 1920) -> (7, 0, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b0a3c0] |
| `0x60afba4c..0x60afba54` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id6 (6, 0, 2800, 2400) -> (6, 0, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a458] |
| `0x60afba54..0x60afba5c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a430 id7 (7, 0, 2880, 2400) -> (7, 0, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b0a460] |
| `0x60afbb3c..0x60afbb44` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id6 (6, 0, 4544, 3888) -> (6, 0, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a548] |
| `0x60afbb44..0x60afbb4c` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a520 id7 (7, 0, 4672, 3888) -> (7, 0, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b0a550] |
| `0x60afbbdc..0x60afbbe4` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id6 (6, 0, 224, 192) -> (6, 0, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a5e8] |
| `0x60afbbe4..0x60afbbec` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a5c0 id7 (7, 0, 288, 240) -> (7, 0, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b0a5f0] |
| `0x60afbc2c..0x60afbc34` | 8 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id6 (6, 0, 560, 480) -> (6, 0, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a638] |
| `0x60afbc34..0x60afbc3c` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a610 id7 (7, 0, 576, 480) -> (7, 0, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b0a640] |
| `0x60afbc7c..0x60afbc84` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id6 (6, 0, 896, 768) -> (6, 0, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b0a688] |
| `0x60afbc84..0x60afbc8c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16id0wh@0x60b0a660 id7 (7, 0, 912, 760) -> (7, 0, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b0a690] |
| `0x604eabb0..0x604eabb6` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id6 (4544, 3888, 1543) -> (5184, 1920, 6209) (XPan 65:24, align 16, stock class 8) [E-P7 0x604e92e4] |
| `0x604eabb6..0x604eabbc` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x604e92c6 id7 (4672, 3888, 1286) -> (5184, 2224, 2325) (21:9, align 16, stock class 8) [E-P7 0x604e92ea] |
| `0x6051ff04..0x6051ff0a` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id6 (3472, 2976, 1543) -> (3968, 1472, 6209) (XPan 65:24, align 16, stock class 2) [E-P7 0x605221bc] |
| `0x6051ff0a..0x6051ff10` | 6 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: u16whcode@0x6052219e id7 (3572, 2976, 1286) -> (3968, 1696, 2325) (21:9, align 16, stock class 2) [E-P7 0x605221c2] |
| `0x60b7d83c..0x60b7d848` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id6 (6, 3536, 3024) -> (6, 4032, 1488) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c6ec] |
| `0x60b7d848..0x60b7d854` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c6b0 id7 (7, 3632, 3024) -> (7, 4032, 1728) (21:9, align 16, stock class 8) [E-P7 0x60b8c6f8] |
| `0x60b7d8b4..0x60b7d8c0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id6 (6, 1120, 960) -> (6, 1280, 480) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c764] |
| `0x60b7d8c0..0x60b7d8cc` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c728 id7 (7, 1152, 960) -> (7, 1280, 544) (21:9, align 16, stock class 8) [E-P7 0x60b8c770] |
| `0x60b7d92c..0x60b7d938` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id6 (6, 1344, 1152) -> (6, 1600, 592) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c7dc] |
| `0x60b7d938..0x60b7d944` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c7a0 id7 (7, 1440, 1200) -> (7, 1600, 688) (21:9, align 16, stock class 8) [E-P7 0x60b8c7e8] |
| `0x60b7da94..0x60b7daa0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id6 (6, 2240, 1920) -> (6, 2560, 944) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8c944] |
| `0x60b7daa0..0x60b7daac` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c908 id7 (7, 2304, 1920) -> (7, 2560, 1104) (21:9, align 16, stock class 8) [E-P7 0x60b8c950] |
| `0x60b7db84..0x60b7db90` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id6 (6, 2800, 2400) -> (6, 3200, 1184) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8ca34] |
| `0x60b7db90..0x60b7db9c` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8c9f8 id7 (7, 2880, 2400) -> (7, 3200, 1376) (21:9, align 16, stock class 8) [E-P7 0x60b8ca40] |
| `0x60b7dcec..0x60b7dcf8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id6 (6, 4544, 3888) -> (6, 5184, 1920) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cb9c] |
| `0x60b7dcf8..0x60b7dd04` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cb60 id7 (7, 4672, 3888) -> (7, 5184, 2224) (21:9, align 16, stock class 8) [E-P7 0x60b8cba8] |
| `0x60b7dddc..0x60b7dde8` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id6 (6, 1680, 1440) -> (6, 1920, 704) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cc8c] |
| `0x60b7dde8..0x60b7ddf4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cc50 id7 (7, 1728, 1440) -> (7, 1920, 816) (21:9, align 16, stock class 8) [E-P7 0x60b8cc98] |
| `0x60b7de54..0x60b7de60` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id6 (6, 224, 192) -> (6, 320, 112) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd04] |
| `0x60b7de60..0x60b7de6c` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ccc8 id7 (7, 288, 240) -> (7, 320, 144) (21:9, align 16, stock class 8) [E-P7 0x60b8cd10] |
| `0x60b7decc..0x60b7ded8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id6 (6, 7136, 6120) -> (6, 8160, 3008) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cd7c] |
| `0x60b7ded8..0x60b7dee4` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cd40 id7 (7, 7344, 6120) -> (7, 8160, 3504) (21:9, align 16, stock class 8) [E-P7 0x60b8cd88] |
| `0x60b7df44..0x60b7df50` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id6 (6, 5040, 4320) -> (6, 5760, 2128) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cdf4] |
| `0x60b7df50..0x60b7df5c` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cdb8 id7 (7, 5184, 4320) -> (7, 5760, 2464) (21:9, align 16, stock class 8) [E-P7 0x60b8ce00] |
| `0x60b7e05c..0x60b7e068` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id6 (6, 560, 480) -> (6, 640, 240) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf0c] |
| `0x60b7e068..0x60b7e074` | 12 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8ced0 id7 (7, 576, 480) -> (7, 640, 272) (21:9, align 16, stock class 8) [E-P7 0x60b8cf18] |
| `0x60b7e0d4..0x60b7e0e0` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id6 (6, 896, 768) -> (6, 1024, 384) (XPan 65:24, align 16, stock class 8) [E-P7 0x60b8cf84] |
| `0x60b7e0e0..0x60b7e0ec` | 12 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u32idwh@0x60b8cf48 id7 (7, 912, 760) -> (7, 1024, 432) (21:9, align 16, stock class 8) [E-P7 0x60b8cf90] |
| `0x6053b848..0x6053b878` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id6: (4544, 0, 140, 1680, 224, 560, 896, 1120, 1344, 0, 0, 2240, 0, 2800, 0, 0 [E-P7 0x6053df0c] |
| `0x6053b878..0x6053b8a8` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table W@0x6053de1c id7: (4672, 0, 144, 1728, 288, 576, 912, 1152, 1440, 0, 0, 2304, 0, 2880, 0, 0 [E-P7 0x6053df3c] |
| `0x6053b9f8..0x6053ba28` | 48 | 21 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id6: (3888, 0, 120, 1440, 192, 480, 768, 960, 1152, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0bc] |
| `0x6053ba28..0x6053ba58` | 48 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: capture size table H@0x6053dfcc id7: (3888, 0, 120, 1440, 240, 480, 760, 960, 1200, 0, 0, 1920, 0, 2400, 0, 0, [E-P7 0x6053e0ec] |
| `0x6053bb82..0x6053bb86` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class W ids 6/7 (560, 576) -> (640, 640) [E-P7 0x6053e246] |
| `0x6053bb94..0x6053bb98` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: rec-view 640-class H ids 6/7 (480, 480) -> (240, 272) [E-P7 0x6053e258] |
| `0x6053b678..0x6053b680` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: ORF AspectFrame ids 6/7 -> width-limited case 0x603f8d11 |
| `0x60af2c6c..0x60af2c74` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S6 fit group ids 6/7 -> wide group 0x60872fe7 |
| `0x6085b970..0x6085b978` | 8 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b970 -> 65:24 |
| `0x6085b978..0x6085b97c` | 4 | 2 | `allowlisted_hook_or_data` | feature_aspect_pano: S5 ratio switch case @0x6085b978 -> 21:9 |
| `0x608843d7..0x608843e6` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a18..0x60af5a24` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S1 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608844aa..0x608844b9` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af5a44..0x60af5a50` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S2 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60892b66..0x60892b75` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff0e8..0x60aff0f4` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S3 jump entries 5 -> default, 6/7 -> new blocks |
| `0x6089499c..0x608949ab` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60aff6dc..0x60aff6e8` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S4 jump entries 5 -> default, 6/7 -> new blocks |
| `0x608d3d75..0x608d3d84` | 15 | 14 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60b10954..0x60b10960` | 12 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: S10 jump entries 5 -> default, 6/7 -> new blocks |
| `0x60245f70..0x60245f74` | 4 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: LV/AF u8 ratio pair ids 6/7 (7:6, 6:5) -> 16:9 (.data, RAM copy) |
| `0x604e2006..0x604e200e` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: u16 ratio pair ids 6/7 -> 16:9 |
| `0x604db692..0x604db6a2` | 16 | 8 | `allowlisted_hook_or_data` | feature_aspect_pano: 320x240 per-aspect bounds ids 6/7 -> the 16:9 row |
| `0x6087bd4e..0x6087bd62` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af3580..0x60af3590` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S7 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c054..0x6087c068` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35ac..0x60af35bc` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S8 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x6087c54a..0x6087c55e` | 20 | 19 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x240 / id 7 640x272 |
| `0x60af35d8..0x60af35e8` | 16 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: S9 CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks |
| `0x60716f74..0x60716f7c` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f5c ids 6/7 (0,0) -> 16:9 row |
| `0x60716fa0..0x60716fa8` | 8 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: AF window table 0x60716f88 ids 6/7 (0,0) -> 16:9 row |
| `0x6066333c..0x60663356` | 26 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x6066333c: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x606633ae..0x606633c8` | 26 | 12 | `allowlisted_hook_or_data` | feature_aspect_pano: AF rows/cols chain 0x606633ae: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock result without the log call) |
| `0x6122b600..0x6122b680` | 128 | 122 | `section_6_tail` | feature_aspect_pano: AF/overlay lookup stubs in Sec 6 ext (128 B) |
| `0x60dcf86d..0x60dcf872` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook af_sel @0x60dcf86d -> 0x6122b600 |
| `0x60df0298..0x60df029d` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag1 @0x60df0298 -> 0x6122b618 |
| `0x60df0463..0x60df0468` | 5 | 4 | `allowlisted_hook_or_data` | feature_aspect_pano: hook ag2 @0x60df0463 -> 0x6122b62c |
| `0x60e276e9..0x60e276ee` | 5 | 5 | `allowlisted_hook_or_data` | feature_aspect_pano: hook mt @0x60e276e9 -> 0x6122b640 |
| `0x60e3075f..0x60e30765` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook sv @0x60e3075f -> 0x6122b654 |
| `0x60baacef..0x60baacf5` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: hook df @0x60baacef -> 0x6122b669 |
| `0x61227c00..0x61227ffe` | 1022 | 1022 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (1022 B) |
| `0x6122b9f4..0x6122ba11` | 29 | 28 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (29 B) |
| `0x6122ba14..0x6122bbff` | 491 | 491 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (491 B) |
| `0x6122bcb0..0x6122bfd7` | 807 | 807 | `section_6_tail` | feature_aspect_pano: XPan/21:9 filled-box label data (807 B) |
| `0x60d0c509..0x60d0c50f` | 6 | 6 | `allowlisted_hook_or_data` | feature_aspect_pano: osd_bitmap_get hook @0x60d0c509 -> RID 0x7e00..0x7e03 resolver 0x6122b9f4 |
| `0x61229600..0x61229d7c` | 1916 | 1888 | `section_6_tail` | feature_aspect_pano: SCP aspect tile + LV info icon data (1916 B): PTRS' @0x61229600, 106x31 records RID 0x7e04/0x7e05, 7-entry state tables and image lists, style zeros |
| `0x60df93f8..0x60df93fc` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60df93f8 -> 7 entries |
| `0x60df93fc..0x60df93fe` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x60dff75a..0x60dff75e` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table literal @0x60dff75a -> 7 entries |
| `0x60dff75e..0x60dff760` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect state table count 6 -> 7 |
| `0x6108b2c0..0x6108b2cc` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: SCP aspect tile widget: 7 images |
| `0x60e24eee..0x60e24ef2` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24eee |
| `0x60e24ef4..0x60e24ef6` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 5 -> 7 |
| `0x60e24f1f..0x60e24f23` | 4 | 3 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table literal @0x60e24f1f |
| `0x60e24f25..0x60e24f27` | 2 | 1 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon state table count 4 -> 6 |
| `0x610779c4..0x610779d0` | 12 | 7 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon widget: 7 images |
| `0x60d994f4..0x60d99518` | 36 | 35 | `allowlisted_hook_or_data` | feature_aspect_pano: LV aspect icon draw: state -> image index (2,4,6,5,3 -> 0,1,2,4,3; 7 -> 5, 9 -> 6) |
| `0x6031c64e..0x6031c661` | 19 | 19 | `allowlisted_hook_or_data` | feature_movie_log in-place +929 writer rewrite @ 0x6031c64e (19 B, no hook/gate): movie pm 3 -> +929 = 2 |
| `0x6122bc40..0x6122bcaa` | 106 | 104 | `section_6_tail` | feature_rs_probe rs_e in Sec 6 ext (106 B): rs_flg = 1 only at M 1/4000 single, no strobe, not silent (#123 camera probe) |
| `0x602ac1c2..0x602ac1c9` | 7 | 7 | `allowlisted_hook_or_data` | rs decider call 0x602ac1c2 -> feature_rs_probe rs_e [via section gate 0x60210123] |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210110` | 26 | 26 | `section_1_tail` | section gate (swap stage -> ir_swap (experimental)): wait for all sections before 0x6122ad80 |
| `0x60210110..0x60210123` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x60210123..0x6021013d` | 26 | 26 | `section_1_tail` | section gate (rs decider call -> rs_probe rs_e (#123)): wait for all sections before 0x6122bc40 |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_space_probe` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_video_rot, feature_space_probe)
- **Package:** `firmware/builds/caduceus_both_full_ux_space_probe/E140_caduceus_both_full_ux_space_probe.pkg.bin` (`26,214,400` B, SHA-256 `ce670f0ebb83b7a836f481bc2c48dfa18fd39ee4eb8db5db98e85829f0c89d9b`)
- **Edits:** `604` spans, `42900` bytes modified in `0x100` (`37496` B in proven section tails, `12335` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 2 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x612c7000 (DIAGNOSTIC space probe) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x602100f6] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x600457ac..0x600457b0` | 4 | 2 | `allowlisted_hook_or_data` | space probe: section_end(1) 0x60210800 -> 0x6023f800 (DIAGNOSTIC) |
| `0x600457d4..0x600457d8` | 4 | 2 | `allowlisted_hook_or_data` | space probe: section_end(7) 0x61379000 -> 0x613bd000 (DIAGNOSTIC) |
| `0x60210800..0x60210818` | 24 | 23 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60210800 (DIAGNOSTIC) |
| `0x60211800..0x60211810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60211800 (DIAGNOSTIC) |
| `0x60212800..0x60212810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60212800 (DIAGNOSTIC) |
| `0x60213800..0x60213810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60213800 (DIAGNOSTIC) |
| `0x60214800..0x60214810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60214800 (DIAGNOSTIC) |
| `0x60215800..0x60215810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60215800 (DIAGNOSTIC) |
| `0x60216800..0x60216810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60216800 (DIAGNOSTIC) |
| `0x60217800..0x60217810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60217800 (DIAGNOSTIC) |
| `0x60218800..0x60218810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60218800 (DIAGNOSTIC) |
| `0x60219800..0x60219810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60219800 (DIAGNOSTIC) |
| `0x6021a800..0x6021a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021a800 (DIAGNOSTIC) |
| `0x6021b800..0x6021b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021b800 (DIAGNOSTIC) |
| `0x6021c800..0x6021c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021c800 (DIAGNOSTIC) |
| `0x6021d800..0x6021d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021d800 (DIAGNOSTIC) |
| `0x6021e800..0x6021e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021e800 (DIAGNOSTIC) |
| `0x6021f800..0x6021f810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021f800 (DIAGNOSTIC) |
| `0x60220800..0x60220810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60220800 (DIAGNOSTIC) |
| `0x60221800..0x60221810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60221800 (DIAGNOSTIC) |
| `0x60222800..0x60222810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60222800 (DIAGNOSTIC) |
| `0x60223800..0x60223810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60223800 (DIAGNOSTIC) |
| `0x60224800..0x60224810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60224800 (DIAGNOSTIC) |
| `0x60225800..0x60225810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60225800 (DIAGNOSTIC) |
| `0x60226800..0x60226810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60226800 (DIAGNOSTIC) |
| `0x60227800..0x60227810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60227800 (DIAGNOSTIC) |
| `0x60228800..0x60228810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60228800 (DIAGNOSTIC) |
| `0x60229800..0x60229810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60229800 (DIAGNOSTIC) |
| `0x6022a800..0x6022a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022a800 (DIAGNOSTIC) |
| `0x6022b800..0x6022b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022b800 (DIAGNOSTIC) |
| `0x6022c800..0x6022c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022c800 (DIAGNOSTIC) |
| `0x6022d800..0x6022d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022d800 (DIAGNOSTIC) |
| `0x6022e800..0x6022e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022e800 (DIAGNOSTIC) |
| `0x6022f800..0x6022f810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022f800 (DIAGNOSTIC) |
| `0x60230800..0x60230810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60230800 (DIAGNOSTIC) |
| `0x60231800..0x60231810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60231800 (DIAGNOSTIC) |
| `0x60232800..0x60232810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60232800 (DIAGNOSTIC) |
| `0x60233800..0x60233810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60233800 (DIAGNOSTIC) |
| `0x60234800..0x60234810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60234800 (DIAGNOSTIC) |
| `0x60235800..0x60235810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60235800 (DIAGNOSTIC) |
| `0x60236800..0x60236810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60236800 (DIAGNOSTIC) |
| `0x60237800..0x60237810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60237800 (DIAGNOSTIC) |
| `0x60238800..0x60238810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60238800 (DIAGNOSTIC) |
| `0x60239800..0x60239810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60239800 (DIAGNOSTIC) |
| `0x6023a800..0x6023a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023a800 (DIAGNOSTIC) |
| `0x6023b800..0x6023b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023b800 (DIAGNOSTIC) |
| `0x6023c800..0x6023c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023c800 (DIAGNOSTIC) |
| `0x6023d800..0x6023d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023d800 (DIAGNOSTIC) |
| `0x6023e800..0x6023e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023e800 (DIAGNOSTIC) |
| `0x61379000..0x61379018` | 24 | 23 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61379000 (DIAGNOSTIC) |
| `0x6137a000..0x6137a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137a000 (DIAGNOSTIC) |
| `0x6137b000..0x6137b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137b000 (DIAGNOSTIC) |
| `0x6137c000..0x6137c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137c000 (DIAGNOSTIC) |
| `0x6137d000..0x6137d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137d000 (DIAGNOSTIC) |
| `0x6137e000..0x6137e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137e000 (DIAGNOSTIC) |
| `0x6137f000..0x6137f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137f000 (DIAGNOSTIC) |
| `0x61380000..0x61380010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61380000 (DIAGNOSTIC) |
| `0x61381000..0x61381010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61381000 (DIAGNOSTIC) |
| `0x61382000..0x61382010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61382000 (DIAGNOSTIC) |
| `0x61383000..0x61383010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61383000 (DIAGNOSTIC) |
| `0x61384000..0x61384010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61384000 (DIAGNOSTIC) |
| `0x61385000..0x61385010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61385000 (DIAGNOSTIC) |
| `0x61386000..0x61386010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61386000 (DIAGNOSTIC) |
| `0x61387000..0x61387010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61387000 (DIAGNOSTIC) |
| `0x61388000..0x61388010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61388000 (DIAGNOSTIC) |
| `0x61389000..0x61389010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61389000 (DIAGNOSTIC) |
| `0x6138a000..0x6138a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138a000 (DIAGNOSTIC) |
| `0x6138b000..0x6138b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138b000 (DIAGNOSTIC) |
| `0x6138c000..0x6138c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138c000 (DIAGNOSTIC) |
| `0x6138d000..0x6138d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138d000 (DIAGNOSTIC) |
| `0x6138e000..0x6138e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138e000 (DIAGNOSTIC) |
| `0x6138f000..0x6138f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138f000 (DIAGNOSTIC) |
| `0x61390000..0x61390010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61390000 (DIAGNOSTIC) |
| `0x61391000..0x61391010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61391000 (DIAGNOSTIC) |
| `0x61392000..0x61392010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61392000 (DIAGNOSTIC) |
| `0x61393000..0x61393010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61393000 (DIAGNOSTIC) |
| `0x61394000..0x61394010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61394000 (DIAGNOSTIC) |
| `0x61395000..0x61395010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61395000 (DIAGNOSTIC) |
| `0x61396000..0x61396010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61396000 (DIAGNOSTIC) |
| `0x61397000..0x61397010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61397000 (DIAGNOSTIC) |
| `0x61398000..0x61398010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61398000 (DIAGNOSTIC) |
| `0x61399000..0x61399010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61399000 (DIAGNOSTIC) |
| `0x6139a000..0x6139a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139a000 (DIAGNOSTIC) |
| `0x6139b000..0x6139b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139b000 (DIAGNOSTIC) |
| `0x6139c000..0x6139c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139c000 (DIAGNOSTIC) |
| `0x6139d000..0x6139d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139d000 (DIAGNOSTIC) |
| `0x6139e000..0x6139e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139e000 (DIAGNOSTIC) |
| `0x6139f000..0x6139f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139f000 (DIAGNOSTIC) |
| `0x613a0000..0x613a0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a0000 (DIAGNOSTIC) |
| `0x613a1000..0x613a1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a1000 (DIAGNOSTIC) |
| `0x613a2000..0x613a2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a2000 (DIAGNOSTIC) |
| `0x613a3000..0x613a3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a3000 (DIAGNOSTIC) |
| `0x613a4000..0x613a4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a4000 (DIAGNOSTIC) |
| `0x613a5000..0x613a5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a5000 (DIAGNOSTIC) |
| `0x613a6000..0x613a6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a6000 (DIAGNOSTIC) |
| `0x613a7000..0x613a7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a7000 (DIAGNOSTIC) |
| `0x613a8000..0x613a8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a8000 (DIAGNOSTIC) |
| `0x613a9000..0x613a9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a9000 (DIAGNOSTIC) |
| `0x613aa000..0x613aa010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613aa000 (DIAGNOSTIC) |
| `0x613ab000..0x613ab010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ab000 (DIAGNOSTIC) |
| `0x613ac000..0x613ac010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ac000 (DIAGNOSTIC) |
| `0x613ad000..0x613ad010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ad000 (DIAGNOSTIC) |
| `0x613ae000..0x613ae010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ae000 (DIAGNOSTIC) |
| `0x613af000..0x613af010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613af000 (DIAGNOSTIC) |
| `0x613b0000..0x613b0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b0000 (DIAGNOSTIC) |
| `0x613b1000..0x613b1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b1000 (DIAGNOSTIC) |
| `0x613b2000..0x613b2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b2000 (DIAGNOSTIC) |
| `0x613b3000..0x613b3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b3000 (DIAGNOSTIC) |
| `0x613b4000..0x613b4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b4000 (DIAGNOSTIC) |
| `0x613b5000..0x613b5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b5000 (DIAGNOSTIC) |
| `0x613b6000..0x613b6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b6000 (DIAGNOSTIC) |
| `0x613b7000..0x613b7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b7000 (DIAGNOSTIC) |
| `0x613b8000..0x613b8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b8000 (DIAGNOSTIC) |
| `0x613b9000..0x613b9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b9000 (DIAGNOSTIC) |
| `0x613ba000..0x613ba010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ba000 (DIAGNOSTIC) |
| `0x613bb000..0x613bb010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613bb000 (DIAGNOSTIC) |
| `0x613bc000..0x613bc010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613bc000 (DIAGNOSTIC) |
| `0x6122c000..0x6122c018` | 24 | 23 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6122c000 (DIAGNOSTIC) |
| `0x6122d000..0x6122d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6122d000 (DIAGNOSTIC) |
| `0x6122e000..0x6122e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6122e000 (DIAGNOSTIC) |
| `0x6122f000..0x6122f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6122f000 (DIAGNOSTIC) |
| `0x61230000..0x61230010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61230000 (DIAGNOSTIC) |
| `0x61231000..0x61231010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61231000 (DIAGNOSTIC) |
| `0x61232000..0x61232010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61232000 (DIAGNOSTIC) |
| `0x61233000..0x61233010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61233000 (DIAGNOSTIC) |
| `0x61234000..0x61234010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61234000 (DIAGNOSTIC) |
| `0x61235000..0x61235010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61235000 (DIAGNOSTIC) |
| `0x61236000..0x61236010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61236000 (DIAGNOSTIC) |
| `0x61237000..0x61237010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61237000 (DIAGNOSTIC) |
| `0x61238000..0x61238010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61238000 (DIAGNOSTIC) |
| `0x61239000..0x61239010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61239000 (DIAGNOSTIC) |
| `0x6123a000..0x6123a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123a000 (DIAGNOSTIC) |
| `0x6123b000..0x6123b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123b000 (DIAGNOSTIC) |
| `0x6123c000..0x6123c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123c000 (DIAGNOSTIC) |
| `0x6123d000..0x6123d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123d000 (DIAGNOSTIC) |
| `0x6123e000..0x6123e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123e000 (DIAGNOSTIC) |
| `0x6123f000..0x6123f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6123f000 (DIAGNOSTIC) |
| `0x61240000..0x61240010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61240000 (DIAGNOSTIC) |
| `0x61241000..0x61241010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61241000 (DIAGNOSTIC) |
| `0x61242000..0x61242010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61242000 (DIAGNOSTIC) |
| `0x61243000..0x61243010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61243000 (DIAGNOSTIC) |
| `0x61244000..0x61244010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61244000 (DIAGNOSTIC) |
| `0x61245000..0x61245010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61245000 (DIAGNOSTIC) |
| `0x61246000..0x61246010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61246000 (DIAGNOSTIC) |
| `0x61247000..0x61247010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61247000 (DIAGNOSTIC) |
| `0x61248000..0x61248010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61248000 (DIAGNOSTIC) |
| `0x61249000..0x61249010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61249000 (DIAGNOSTIC) |
| `0x6124a000..0x6124a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124a000 (DIAGNOSTIC) |
| `0x6124b000..0x6124b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124b000 (DIAGNOSTIC) |
| `0x6124c000..0x6124c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124c000 (DIAGNOSTIC) |
| `0x6124d000..0x6124d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124d000 (DIAGNOSTIC) |
| `0x6124e000..0x6124e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124e000 (DIAGNOSTIC) |
| `0x6124f000..0x6124f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6124f000 (DIAGNOSTIC) |
| `0x61250000..0x61250010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61250000 (DIAGNOSTIC) |
| `0x61251000..0x61251010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61251000 (DIAGNOSTIC) |
| `0x61252000..0x61252010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61252000 (DIAGNOSTIC) |
| `0x61253000..0x61253010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61253000 (DIAGNOSTIC) |
| `0x61254000..0x61254010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61254000 (DIAGNOSTIC) |
| `0x61255000..0x61255010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61255000 (DIAGNOSTIC) |
| `0x61256000..0x61256010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61256000 (DIAGNOSTIC) |
| `0x61257000..0x61257010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61257000 (DIAGNOSTIC) |
| `0x61258000..0x61258010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61258000 (DIAGNOSTIC) |
| `0x61259000..0x61259010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61259000 (DIAGNOSTIC) |
| `0x6125a000..0x6125a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125a000 (DIAGNOSTIC) |
| `0x6125b000..0x6125b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125b000 (DIAGNOSTIC) |
| `0x6125c000..0x6125c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125c000 (DIAGNOSTIC) |
| `0x6125d000..0x6125d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125d000 (DIAGNOSTIC) |
| `0x6125e000..0x6125e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125e000 (DIAGNOSTIC) |
| `0x6125f000..0x6125f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6125f000 (DIAGNOSTIC) |
| `0x61260000..0x61260010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61260000 (DIAGNOSTIC) |
| `0x61261000..0x61261010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61261000 (DIAGNOSTIC) |
| `0x61262000..0x61262010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61262000 (DIAGNOSTIC) |
| `0x61263000..0x61263010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61263000 (DIAGNOSTIC) |
| `0x61264000..0x61264010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61264000 (DIAGNOSTIC) |
| `0x61265000..0x61265010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61265000 (DIAGNOSTIC) |
| `0x61266000..0x61266010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61266000 (DIAGNOSTIC) |
| `0x61267000..0x61267010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61267000 (DIAGNOSTIC) |
| `0x61268000..0x61268010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61268000 (DIAGNOSTIC) |
| `0x61269000..0x61269010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61269000 (DIAGNOSTIC) |
| `0x6126a000..0x6126a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126a000 (DIAGNOSTIC) |
| `0x6126b000..0x6126b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126b000 (DIAGNOSTIC) |
| `0x6126c000..0x6126c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126c000 (DIAGNOSTIC) |
| `0x6126d000..0x6126d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126d000 (DIAGNOSTIC) |
| `0x6126e000..0x6126e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126e000 (DIAGNOSTIC) |
| `0x6126f000..0x6126f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6126f000 (DIAGNOSTIC) |
| `0x61270000..0x61270010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61270000 (DIAGNOSTIC) |
| `0x61271000..0x61271010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61271000 (DIAGNOSTIC) |
| `0x61272000..0x61272010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61272000 (DIAGNOSTIC) |
| `0x61273000..0x61273010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61273000 (DIAGNOSTIC) |
| `0x61274000..0x61274010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61274000 (DIAGNOSTIC) |
| `0x61275000..0x61275010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61275000 (DIAGNOSTIC) |
| `0x61276000..0x61276010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61276000 (DIAGNOSTIC) |
| `0x61277000..0x61277010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61277000 (DIAGNOSTIC) |
| `0x61278000..0x61278010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61278000 (DIAGNOSTIC) |
| `0x61279000..0x61279010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61279000 (DIAGNOSTIC) |
| `0x6127a000..0x6127a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127a000 (DIAGNOSTIC) |
| `0x6127b000..0x6127b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127b000 (DIAGNOSTIC) |
| `0x6127c000..0x6127c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127c000 (DIAGNOSTIC) |
| `0x6127d000..0x6127d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127d000 (DIAGNOSTIC) |
| `0x6127e000..0x6127e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127e000 (DIAGNOSTIC) |
| `0x6127f000..0x6127f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6127f000 (DIAGNOSTIC) |
| `0x61280000..0x61280010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61280000 (DIAGNOSTIC) |
| `0x61281000..0x61281010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61281000 (DIAGNOSTIC) |
| `0x61282000..0x61282010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61282000 (DIAGNOSTIC) |
| `0x61283000..0x61283010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61283000 (DIAGNOSTIC) |
| `0x61284000..0x61284010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61284000 (DIAGNOSTIC) |
| `0x61285000..0x61285010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61285000 (DIAGNOSTIC) |
| `0x61286000..0x61286010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61286000 (DIAGNOSTIC) |
| `0x61287000..0x61287010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61287000 (DIAGNOSTIC) |
| `0x61288000..0x61288010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61288000 (DIAGNOSTIC) |
| `0x61289000..0x61289010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61289000 (DIAGNOSTIC) |
| `0x6128a000..0x6128a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128a000 (DIAGNOSTIC) |
| `0x6128b000..0x6128b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128b000 (DIAGNOSTIC) |
| `0x6128c000..0x6128c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128c000 (DIAGNOSTIC) |
| `0x6128d000..0x6128d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128d000 (DIAGNOSTIC) |
| `0x6128e000..0x6128e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128e000 (DIAGNOSTIC) |
| `0x6128f000..0x6128f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6128f000 (DIAGNOSTIC) |
| `0x61290000..0x61290010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61290000 (DIAGNOSTIC) |
| `0x61291000..0x61291010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61291000 (DIAGNOSTIC) |
| `0x61292000..0x61292010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61292000 (DIAGNOSTIC) |
| `0x61293000..0x61293010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61293000 (DIAGNOSTIC) |
| `0x61294000..0x61294010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61294000 (DIAGNOSTIC) |
| `0x61295000..0x61295010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61295000 (DIAGNOSTIC) |
| `0x61296000..0x61296010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61296000 (DIAGNOSTIC) |
| `0x61297000..0x61297010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61297000 (DIAGNOSTIC) |
| `0x61298000..0x61298010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61298000 (DIAGNOSTIC) |
| `0x61299000..0x61299010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x61299000 (DIAGNOSTIC) |
| `0x6129a000..0x6129a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129a000 (DIAGNOSTIC) |
| `0x6129b000..0x6129b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129b000 (DIAGNOSTIC) |
| `0x6129c000..0x6129c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129c000 (DIAGNOSTIC) |
| `0x6129d000..0x6129d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129d000 (DIAGNOSTIC) |
| `0x6129e000..0x6129e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129e000 (DIAGNOSTIC) |
| `0x6129f000..0x6129f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x6129f000 (DIAGNOSTIC) |
| `0x612a0000..0x612a0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a0000 (DIAGNOSTIC) |
| `0x612a1000..0x612a1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a1000 (DIAGNOSTIC) |
| `0x612a2000..0x612a2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a2000 (DIAGNOSTIC) |
| `0x612a3000..0x612a3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a3000 (DIAGNOSTIC) |
| `0x612a4000..0x612a4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a4000 (DIAGNOSTIC) |
| `0x612a5000..0x612a5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a5000 (DIAGNOSTIC) |
| `0x612a6000..0x612a6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a6000 (DIAGNOSTIC) |
| `0x612a7000..0x612a7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a7000 (DIAGNOSTIC) |
| `0x612a8000..0x612a8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a8000 (DIAGNOSTIC) |
| `0x612a9000..0x612a9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612a9000 (DIAGNOSTIC) |
| `0x612aa000..0x612aa010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612aa000 (DIAGNOSTIC) |
| `0x612ab000..0x612ab010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612ab000 (DIAGNOSTIC) |
| `0x612ac000..0x612ac010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612ac000 (DIAGNOSTIC) |
| `0x612ad000..0x612ad010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612ad000 (DIAGNOSTIC) |
| `0x612ae000..0x612ae010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612ae000 (DIAGNOSTIC) |
| `0x612af000..0x612af010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612af000 (DIAGNOSTIC) |
| `0x612b0000..0x612b0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b0000 (DIAGNOSTIC) |
| `0x612b1000..0x612b1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b1000 (DIAGNOSTIC) |
| `0x612b2000..0x612b2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b2000 (DIAGNOSTIC) |
| `0x612b3000..0x612b3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b3000 (DIAGNOSTIC) |
| `0x612b4000..0x612b4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b4000 (DIAGNOSTIC) |
| `0x612b5000..0x612b5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b5000 (DIAGNOSTIC) |
| `0x612b6000..0x612b6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b6000 (DIAGNOSTIC) |
| `0x612b7000..0x612b7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b7000 (DIAGNOSTIC) |
| `0x612b8000..0x612b8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b8000 (DIAGNOSTIC) |
| `0x612b9000..0x612b9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612b9000 (DIAGNOSTIC) |
| `0x612ba000..0x612ba010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612ba000 (DIAGNOSTIC) |
| `0x612bb000..0x612bb010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612bb000 (DIAGNOSTIC) |
| `0x612bc000..0x612bc010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612bc000 (DIAGNOSTIC) |
| `0x612bd000..0x612bd010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612bd000 (DIAGNOSTIC) |
| `0x612be000..0x612be010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612be000 (DIAGNOSTIC) |
| `0x612bf000..0x612bf010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612bf000 (DIAGNOSTIC) |
| `0x612c0000..0x612c0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c0000 (DIAGNOSTIC) |
| `0x612c1000..0x612c1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c1000 (DIAGNOSTIC) |
| `0x612c2000..0x612c2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c2000 (DIAGNOSTIC) |
| `0x612c3000..0x612c3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c3000 (DIAGNOSTIC) |
| `0x612c4000..0x612c4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c4000 (DIAGNOSTIC) |
| `0x612c5000..0x612c5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c5000 (DIAGNOSTIC) |
| `0x612c6000..0x612c6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 6 block 0x612c6000 (DIAGNOSTIC) |
| `0x6122bc40..0x6122bdfc` | 444 | 440 | `section_6_tail` | feature_space_probe sp_fw checker + region table in Sec 6 ext (444 B, DIAGNOSTIC) |
| `0x60d795e1..0x60d795e8` | 7 | 4 | `allowlisted_hook_or_data` | Setup -> Firmware first version-row setter call -> feature_space_probe sp_fw (DIAGNOSTIC) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210109` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

### Target `caduceus_both_full_ux_space_probe_early` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_gamma, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu, feature_min_ss, feature_sharp_off, feature_video_rot, feature_space_probe_early)
- **Package:** `firmware/builds/caduceus_both_full_ux_space_probe_early/E140_caduceus_both_full_ux_space_probe_early.pkg.bin` (`26,214,400` B, SHA-256 `40a4b9e6d6b9dd732a293602aa0dbb2809a9cb5073161300ce65eb43d93e5dba`)
- **Edits:** `449` spans, `40552` bytes modified in `0x100` (`37472` B in proven section tails, `9847` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '{version}' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) [via section gate 0x6055b690] |
| `0x61225000..0x61225744` | 1860 | 1825 | `section_6_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in Sec 6 extension #51 window (1860 B, cc_sel=0x612251e5 cc_hl=0x61225273 fs_hook=0x61225000 fs_apply=0x61225414 resolve_look=0x6122536a) |
| `0x605b1e40..0x605b1e78` | 56 | 53 | `section_3_tail` | entry_color_wheel resolver + CC Vividness/Highlight/Shadow trims + WB bypass in proven sec-3 free tail (56 B, cc_lookup=0x605b1e40) |
| `0x61227800..0x612279b4` | 436 | 432 | `section_6_tail` | Color Creator Vividness/Highlight/Shadow trims (#117) in extended Sec 6 (436 B, cc_trim=0x61227800) |
| `0x61227bc0..0x61227c00` | 64 | 64 | `section_6_tail` | Color Creator trimmed look record copy (64 B runtime scratch) in extended Sec 6 |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb [via section gate 0x6055b6ab] |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel [via section gate 0x6055b6c9] |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl [via section gate 0x6055b6e8] |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook [via section gate 0x6055b701] |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook [via section gate 0x6055b71b] |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook [via section gate 0x6055b739] |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA [via section gate 0x6122b000] |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB [via section gate 0x6122b01e] |
| `0x61228000..0x61228348` | 840 | 829 | `section_6_tail` | feature_gamma base curve + split tone wrapper in extended Sec 6 (840 B, gm_hook=0x61228000) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_gamma gm_hook (base curve + split tone) [via section gate 0x6055b756] |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121cc88` | 3144 | 3073 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (3144 B, data @ 0x6121c964) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121e538` | 5432 | 5360 | `section_6_tail` | feature_art_ux OSD GetString + sidebar + 3-slider helpers in extended Sec 6 (5432 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60de29ae..0x60de29b4` | 6 | 6 | `allowlisted_hook_or_data` | ART sidebar row count 3->5 -> ux_art_sb_rows |
| `0x60d5e89b..0x60d5e8a2` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 2 -> sid 461 (ux_art_sb_row2) |
| `0x60d5e923..0x60d5e92a` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 3 -> sid 463 (ux_art_sb_row3) |
| `0x60d5e996..0x60d5e99d` | 7 | 7 | `allowlisted_hook_or_data` | ART sidebar row 4 -> sid 889 (ux_art_sb_row4) |
| `0x60d5a4a5..0x60d5a4af` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 2 -> sid 461 (ux_art_sb_icon2) |
| `0x60d5a518..0x60d5a522` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 3 -> sid 463 (ux_art_sb_icon3) |
| `0x60d5a593..0x60d5a59d` | 10 | 10 | `allowlisted_hook_or_data` | ART sidebar icon 4 -> sid 889 (ux_art_sb_icon4) |
| `0x60d59d99..0x60d59d9e` | 5 | 5 | `allowlisted_hook_or_data` | ART viewer row2/3/4 option labels -> ux_art_sb_lbls |
| `0x60d05896..0x60d0589d` | 7 | 6 | `allowlisted_hook_or_data` | Hook global osd_icon_draw (0x60d05896) -> osd_icon_hook |
| `0x60df955e..0x60df9565` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile ART tag -> slot badge record (scp_pm_tag_hook) |
| `0x60da50c7..0x60da50ce` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: show slot badge in icon widget 202 (scp_pm_show_hook) |
| `0x60da4fe3..0x60da4fea` | 7 | 7 | `allowlisted_hook_or_data` | LV SCP Picture Mode tile: restore widget 202 stock rect (scp_pm_rect_hook) |
| `0x611a4e54..0x611a4e5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e6c..0x611a4e74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e84..0x611a4e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4e9c..0x611a4ea4` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4eb4..0x611a4ebc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ecc..0x611a4ed4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4ee4..0x611a4eec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4efc..0x611a4f04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f14..0x611a4f1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f2c..0x611a4f34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f44..0x611a4f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f5c..0x611a4f64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f74..0x611a4f7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4f8c..0x611a4f94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fa4..0x611a4fac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fbc..0x611a4fc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fd4..0x611a4fdc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a4fec..0x611a4ff4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5004..0x611a500c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a501c..0x611a5024` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5034..0x611a503c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a504c..0x611a5054` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5064..0x611a506c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a507c..0x611a5084` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5094..0x611a509c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50ac..0x611a50b4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50c4..0x611a50cc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50dc..0x611a50e4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a50f4..0x611a50fc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a510c..0x611a5114` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5124..0x611a512c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a513c..0x611a5144` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5154..0x611a515c` | 8 | 3 | `allowlisted_hook_or_data` | PM ART pmA[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a516c..0x611a5174` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5184..0x611a518c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a519c..0x611a51a4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51b4..0x611a51bc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51cc..0x611a51d4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51e4..0x611a51ec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a51fc..0x611a5204` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a5214..0x611a521c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a528c..0x611a5294` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611a52a4..0x611a52ac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmA[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1aec..0x611b1af4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[1] pg=0x4d items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b04..0x611b1b0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[2] pg=0x4e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b1c..0x611b1b24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[3] pg=0x4f items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b34..0x611b1b3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[4] pg=0x50 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b4c..0x611b1b54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[5] pg=0x51 items (7->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b64..0x611b1b6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[6] pg=0x52 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b7c..0x611b1b84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[7] pg=0x53 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1b94..0x611b1b9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[8] pg=0x54 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bac..0x611b1bb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[9] pg=0x55 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bc4..0x611b1bcc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[10] pg=0x56 items (5->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bdc..0x611b1be4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[11] pg=0x57 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1bf4..0x611b1bfc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[12] pg=0x58 items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c0c..0x611b1c14` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[13] pg=0x59 items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c24..0x611b1c2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[14] pg=0x5a items (4->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c3c..0x611b1c44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[15] pg=0x5b items (3->10) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c54..0x611b1c5c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[16] pg=0x5c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c6c..0x611b1c74` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[17] pg=0x5d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c84..0x611b1c8c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[18] pg=0x5e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1c9c..0x611b1ca4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[19] pg=0x5f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cb4..0x611b1cbc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[20] pg=0x60 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ccc..0x611b1cd4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[21] pg=0x61 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1ce4..0x611b1cec` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[22] pg=0x62 items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1cfc..0x611b1d04` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[23] pg=0x63 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d14..0x611b1d1c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[24] pg=0x64 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d2c..0x611b1d34` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[25] pg=0x65 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d44..0x611b1d4c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[26] pg=0x66 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d5c..0x611b1d64` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[27] pg=0x67 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d74..0x611b1d7c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[28] pg=0x68 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1d8c..0x611b1d94` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[29] pg=0x69 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1da4..0x611b1dac` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[30] pg=0x6a items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dbc..0x611b1dc4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[31] pg=0x6b items (3->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dd4..0x611b1ddc` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[32] pg=0x6c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1dec..0x611b1df4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[33] pg=0x6d items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e04..0x611b1e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[34] pg=0x6e items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e1c..0x611b1e24` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[35] pg=0x6f items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e34..0x611b1e3c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[36] pg=0x70 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e4c..0x611b1e54` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[37] pg=0x71 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e64..0x611b1e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[38] pg=0x72 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e7c..0x611b1e84` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[39] pg=0x73 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1e94..0x611b1e9c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[40] pg=0x74 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1eac..0x611b1eb4` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[41] pg=0x75 items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f24..0x611b1f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[46] pg=0x7b items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x611b1f3c..0x611b1f44` | 8 | 4 | `allowlisted_hook_or_data` | PM ART pmB[47] pg=0x7c items (1->9) w/ Grain+Halation+HaloColor+SplitTone+Glow |
| `0x61136dfc..0x61136e04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e04..0x61136e0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=9+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e1c..0x61136e24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e24..0x61136e2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=11+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e3c..0x61136e44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+8 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e44..0x61136e4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=13+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136e5c..0x61136e64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e64..0x61136e6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e6c..0x61136e74` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=14+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e7c..0x61136e84` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e84..0x61136e8c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=15+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136e9c..0x61136ea4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ea4..0x61136eac` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=16+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ebc..0x61136ec4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ec4..0x61136ecc` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=18+16 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61136edc..0x61136ee4` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136ee4..0x61136eec` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=19+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136efc..0x61136f04` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f04..0x61136f0c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=20+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f1c..0x61136f24` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f24..0x61136f2c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f2c..0x61136f34` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=21+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f3c..0x61136f44` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f44..0x61136f4c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f4c..0x61136f54` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=22+24 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f5c..0x61136f64` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+8 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61136f64..0x61136f6c` | 8 | 4 | `allowlisted_hook_or_data` | PM multi-var pg=23+16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137318..0x61137320` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[0] id=9 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137324..0x6113732c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[1] id=10 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137330..0x61137338` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[2] id=11 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113733c..0x61137344` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[3] id=12 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137348..0x61137350` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[4] id=13 sids (4->10) w/ Grain+Halation+HaloColor |
| `0x61137354..0x6113735c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[5] id=14 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137360..0x61137368` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[6] id=15 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113736c..0x61137374` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[7] id=16 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137378..0x61137380` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[8] id=17 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137384..0x6113738c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[9] id=18 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x61137390..0x61137398` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[10] id=19 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x6113739c..0x611373a4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[11] id=20 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373a8..0x611373b0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[12] id=21 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373b4..0x611373bc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[13] id=22 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373c0..0x611373c8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[14] id=23 sids (2->10) w/ Grain+Halation+HaloColor |
| `0x611373cc..0x611373d4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_base[15] id=24 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137768..0x61137770` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[0] id=144 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137774..0x6113777c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[1] id=145 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137780..0x61137788` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[2] id=146 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113778c..0x61137794` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[3] id=147 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137798..0x611377a0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[4] id=148 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377a4..0x611377ac` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[5] id=149 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x611377b0..0x611377b8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[6] id=150 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377bc..0x611377c4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[7] id=151 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377c8..0x611377d0` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[8] id=152 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377d4..0x611377dc` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[9] id=153 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377e0..0x611377e8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[10] id=154 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377ec..0x611377f4` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[11] id=155 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611377f8..0x61137800` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[12] id=156 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137804..0x6113780c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[13] id=157 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137810..0x61137818` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[14] id=158 sids (3->9) w/ Grain+Halation+HaloColor |
| `0x6113781c..0x61137824` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[15] id=159 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137828..0x61137830` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[16] id=160 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137834..0x6113783c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[17] id=161 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137840..0x61137848` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[18] id=162 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113784c..0x61137854` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[19] id=163 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137858..0x61137860` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[20] id=164 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137864..0x6113786c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[21] id=165 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137870..0x61137878` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[22] id=166 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x6113787c..0x61137884` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[23] id=167 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137888..0x61137890` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[24] id=168 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x61137894..0x6113789c` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[25] id=169 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611378a0..0x611378a8` | 8 | 4 | `allowlisted_hook_or_data` | PM vis_var[26] id=170 sids (1->9) w/ Grain+Halation+HaloColor |
| `0x611326f4..0x611326fc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[0] pg=0x9 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132718..0x61132720` | 8 | 4 | `allowlisted_hook_or_data` | PM act[1] pg=0xa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113273c..0x61132744` | 8 | 4 | `allowlisted_hook_or_data` | PM act[2] pg=0xb (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132760..0x61132768` | 8 | 4 | `allowlisted_hook_or_data` | PM act[3] pg=0xc (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132784..0x6113278c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[4] pg=0xd (7->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327a8..0x611327b0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[5] pg=0xe (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327cc..0x611327d4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[6] pg=0xf (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611327f0..0x611327f8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[7] pg=0x10 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132814..0x6113281c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[8] pg=0x11 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132838..0x61132840` | 8 | 4 | `allowlisted_hook_or_data` | PM act[9] pg=0x12 (5->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113285c..0x61132864` | 8 | 4 | `allowlisted_hook_or_data` | PM act[10] pg=0x13 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132880..0x61132888` | 8 | 4 | `allowlisted_hook_or_data` | PM act[11] pg=0x14 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328a4..0x611328ac` | 8 | 4 | `allowlisted_hook_or_data` | PM act[12] pg=0x15 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328c8..0x611328d0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[13] pg=0x16 (4->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611328ec..0x611328f4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[14] pg=0x17 (3->10) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132910..0x61132918` | 8 | 4 | `allowlisted_hook_or_data` | PM act[15] pg=0x18 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132934..0x6113293c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[16] pg=0x90 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132958..0x61132960` | 8 | 4 | `allowlisted_hook_or_data` | PM act[17] pg=0x91 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x6113297c..0x61132984` | 8 | 4 | `allowlisted_hook_or_data` | PM act[18] pg=0x92 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329a0..0x611329a8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[19] pg=0x93 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329c4..0x611329cc` | 8 | 4 | `allowlisted_hook_or_data` | PM act[20] pg=0x94 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611329e8..0x611329f0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[21] pg=0x95 (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a0c..0x61132a14` | 8 | 4 | `allowlisted_hook_or_data` | PM act[22] pg=0x96 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a30..0x61132a38` | 8 | 4 | `allowlisted_hook_or_data` | PM act[23] pg=0x97 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a54..0x61132a5c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[24] pg=0x98 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a78..0x61132a80` | 8 | 4 | `allowlisted_hook_or_data` | PM act[25] pg=0x99 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132a9c..0x61132aa4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[26] pg=0x9a (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ac0..0x61132ac8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[27] pg=0x9b (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132ae4..0x61132aec` | 8 | 4 | `allowlisted_hook_or_data` | PM act[28] pg=0x9c (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b08..0x61132b10` | 8 | 4 | `allowlisted_hook_or_data` | PM act[29] pg=0x9d (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b2c..0x61132b34` | 8 | 4 | `allowlisted_hook_or_data` | PM act[30] pg=0x9e (3->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b50..0x61132b58` | 8 | 4 | `allowlisted_hook_or_data` | PM act[31] pg=0x9f (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b74..0x61132b7c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[32] pg=0xa0 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132b98..0x61132ba0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[33] pg=0xa1 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132bbc..0x61132bc4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[34] pg=0xa2 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132be0..0x61132be8` | 8 | 4 | `allowlisted_hook_or_data` | PM act[35] pg=0xa3 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c04..0x61132c0c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[36] pg=0xa4 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c28..0x61132c30` | 8 | 4 | `allowlisted_hook_or_data` | PM act[37] pg=0xa5 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c4c..0x61132c54` | 8 | 4 | `allowlisted_hook_or_data` | PM act[38] pg=0xa6 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c70..0x61132c78` | 8 | 4 | `allowlisted_hook_or_data` | PM act[39] pg=0xa7 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132c94..0x61132c9c` | 8 | 4 | `allowlisted_hook_or_data` | PM act[40] pg=0xa8 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cb8..0x61132cc0` | 8 | 4 | `allowlisted_hook_or_data` | PM act[41] pg=0xa9 (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x61132cdc..0x61132ce4` | 8 | 4 | `allowlisted_hook_or_data` | PM act[42] pg=0xaa (1->9) w/ Grain(405)+Halation(409)+HaloColor(410)+Split+Glow(412) |
| `0x611bd5c0..0x611bd5c8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Grain(0x69) vals + blank help |
| `0x611bd620..0x611bd628` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Halation(0x6d) vals + blank help |
| `0x611bd638..0x611bd640` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) vals + blank help |
| `0x611bd5d8..0x611bd5e0` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowTint(0x6a) vals + blank help |
| `0x611bd5f0..0x611bd5f8` | 8 | 6 | `allowlisted_hook_or_data` | PM picker ShadowAmt(0x6b) vals + blank help |
| `0x611bd608..0x611bd610` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightTint(0x6c) vals + blank help |
| `0x611bd650..0x611bd658` | 8 | 6 | `allowlisted_hook_or_data` | PM picker HighlightAmt(0x6f) vals + blank help |
| `0x611bd668..0x611bd670` | 8 | 6 | `allowlisted_hook_or_data` | PM picker Glow(0x70) vals + blank help |
| `0x611bd5d0..0x611bd5d4` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowTint header -> split title |
| `0x611bd5e8..0x611bd5ec` | 4 | 3 | `allowlisted_hook_or_data` | PM picker ShadowAmt header -> split title |
| `0x611bd600..0x611bd604` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightTint header -> split title |
| `0x611bd648..0x611bd64c` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HighlightAmt header -> split title |
| `0x611bd660..0x611bd664` | 4 | 3 | `allowlisted_hook_or_data` | PM picker Glow header -> split title |
| `0x611bd630..0x611bd634` | 4 | 3 | `allowlisted_hook_or_data` | PM picker HaloColor(0x6e) header -> Halo Color (0x7f00) |
| `0x611b514c..0x611b5150` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid461) |
| `0x611b5164..0x611b5168` | 4 | 3 | `allowlisted_hook_or_data` | ART sidebar/SCP value labels (sid463) |
| `0x6117df84..0x6117df9c` | 24 | 5 | `allowlisted_hook_or_data` | #119 group-8 state 0x18b (dropped Add-Effect page) -> 5-value popup on sid 877, label 0x76 |
| `0x6122a100..0x6122abe0` | 2784 | 2784 | `section_6_tail` | #119 relocated popup descriptor table (115 stock + 1 extra, 2784 B, Sec 6 ext) |
| `0x60e89904..0x60e89908` | 4 | 3 | `allowlisted_hook_or_data` | #119 popup descriptor lookup base -> relocated table |
| `0x60e89919..0x60e8991a` | 1 | 1 | `allowlisted_hook_or_data` | #119 popup descriptor lookup count 115 -> 116 |
| `0x6121f000..0x61222970` | 14704 | 14697 | `section_6_tail` | feature_art_ux ART submenu item/value tables in extended Sec 6 (14704 B) |
| `0x60b8ee50..0x60b8efd4` | 388 | 375 | `section_5_tail` | feature_grain code (388 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee4 gr_free=0x60b8ef36 gr_sel=0x60b8ef4d gr_c1=0x60b8ef76) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) [via section gate 0x6055b770] |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc [via section gate 0x6055b78b] |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free [via section gate 0x6055b7a7] |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) [via section gate 0x6055b7c6] |
| `0x603ad9b2..0x603ad9b8` | 6 | 6 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) [via section gate 0x6055b7e2] |
| `0x61225744..0x612258d4` | 400 | 388 | `section_6_tail` | feature_halation code (400 B, hl_wl=0x61225744 hl_w=0x612257ff hl_c11=0x61225839) |
| `0x60362471..0x60362478` | 7 | 7 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) [via section gate 0x60210078] |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) [via section gate 0x60210097] |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) [via section gate 0x602100b0] |
| `0x612258d4..0x61225a16` | 322 | 313 | `section_6_tail` | feature_halation_cpu .hlc_entry (322/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 352 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x61225a44..0x61225bb2` | 366 | 352 | `section_6_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61225bb8..0x61225d55` | 413 | 401 | `section_6_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6122a000..0x6122a0a8` | 168 | 158 | `section_6_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x61225d60..0x61225d96` | 54 | 52 | `section_6_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x6122a0b0..0x6122a0c4` | 20 | 18 | `section_6_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x61225d9c..0x61225dbd` | 33 | 33 | `section_6_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 3 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x612258d4 [via section gate 0x602100c9] |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |
| `0x61229000..0x612295c4` | 1476 | 1476 | `section_6_tail` | min_ss: data (1476 B, extended Sec 6): 1147 value labels (40), 2 OK tables + 1147 -> picker 0x1a6, D1 row-info arrays of both trees with the Lowest S/S record, D1 column list |
| `0x61137a12..0x61137a18` | 6 | 4 | `allowlisted_hook_or_data` | min_ss: D1 (Exp/ISO/BULB) column: count 4 -> 5, list -> [273, 112, 1147, 143, 35] |
| `0x61146050..0x61146054` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61146044 rows -> copy (239 -> Lowest S/S) |
| `0x61163630..0x61163634` | 4 | 3 | `allowlisted_hook_or_data` | min_ss: row-info entry 0x61163624 rows -> copy (239 -> Lowest S/S) |
| `0x61133408..0x61133418` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4b OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x6113342c..0x6113343c` | 16 | 8 | `allowlisted_hook_or_data` | min_ss: Custom Menu kind 0x4c OK tables -> copies + row 1147 -> state 0x1a6 (stock picker) |
| `0x611b99c4..0x611b99cc` | 8 | 4 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 2048 (stock default) -> string 71 "Auto" |
| `0x611b98a4..0x611b98ac` | 8 | 1 | `allowlisted_hook_or_data` | min_ss: stock Lowest S/S picker: label of value 0 ("1''") -> the stock "1/250" text |
| `0x604d3f28..0x604d3f2c` | 4 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator list -> stock list from value 0 |
| `0x604d3f30..0x604d3f32` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 validator bytes 110 -> 80 (40 values) |
| `0x604ceaaa..0x604ceaac` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 0 -> 2048 (Auto first) |
| `0x604ceada..0x604ceadc` | 2 | 1 | `allowlisted_hook_or_data` | min_ss: sid 1147 value list: slot of 2048 -> 0 (= 1/250) |
| `0x60433f64..0x60433f90` | 44 | 44 | `allowlisted_hook_or_data` | min_ss: AE record builder: +30 = 1147 == 2048 ? 0x7eee : (1147 == 0 ? 2048 : 1147); 1146 not read |
| `0x604d95c8..0x604d95cc` | 4 | 1 | `allowlisted_hook_or_data` | #119 sid 877 (dropped Pin Hole III Add Effect) -> key 0xF5F1 idx 10 (no E140 ART): Sharpness row storage |
| `0x604d18f4..0x604d18fe` | 10 | 3 | `allowlisted_hook_or_data` | #119 validator record 539 (sid 877): list -> stock [0..4], count 2 -> 5 |
| `0x6122ae00..0x6122ae5f` | 95 | 91 | `section_6_tail` | feature_sharp_off sh_get in Sec 6 ext (95 B): Sharpness -5 when a Caduceus look is active |
| `0x602b6f86..0x602b6f8d` | 7 | 6 | `allowlisted_hook_or_data` | stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get [via section gate 0x602100dc] |
| `0x6122b400..0x6122b51e` | 286 | 277 | `section_6_tail` | feature_video_rot stubs in Sec 6 ext (286 B, rot_disp=0x6122b400, rot_mat=0x6122b46e, latch=0x6203c8ba) |
| `0x603e0f40..0x603e0f45` | 5 | 5 | `allowlisted_hook_or_data` | Hook AVM command dispatch @ 0x603e0f40 -> feature_video_rot rot_disp [via section gate 0x602100f6] |
| `0x61308ad0..0x61308ad6` | 6 | 6 | `allowlisted_hook_or_data` | Hook video tkhd serialiser @ 0x61308ad0 -> feature_video_rot rot_mat [via section gate 0x61378c68] |
| `0x600457ac..0x600457b0` | 4 | 2 | `allowlisted_hook_or_data` | space probe: section_end(1) 0x60210800 -> 0x6023f800 (DIAGNOSTIC) |
| `0x600457d4..0x600457d8` | 4 | 2 | `allowlisted_hook_or_data` | space probe: section_end(7) 0x61379000 -> 0x613bd000 (DIAGNOSTIC) |
| `0x60210800..0x60210818` | 24 | 23 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60210800 (DIAGNOSTIC) |
| `0x60211800..0x60211810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60211800 (DIAGNOSTIC) |
| `0x60212800..0x60212810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60212800 (DIAGNOSTIC) |
| `0x60213800..0x60213810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60213800 (DIAGNOSTIC) |
| `0x60214800..0x60214810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60214800 (DIAGNOSTIC) |
| `0x60215800..0x60215810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60215800 (DIAGNOSTIC) |
| `0x60216800..0x60216810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60216800 (DIAGNOSTIC) |
| `0x60217800..0x60217810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60217800 (DIAGNOSTIC) |
| `0x60218800..0x60218810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60218800 (DIAGNOSTIC) |
| `0x60219800..0x60219810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60219800 (DIAGNOSTIC) |
| `0x6021a800..0x6021a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021a800 (DIAGNOSTIC) |
| `0x6021b800..0x6021b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021b800 (DIAGNOSTIC) |
| `0x6021c800..0x6021c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021c800 (DIAGNOSTIC) |
| `0x6021d800..0x6021d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021d800 (DIAGNOSTIC) |
| `0x6021e800..0x6021e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021e800 (DIAGNOSTIC) |
| `0x6021f800..0x6021f810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6021f800 (DIAGNOSTIC) |
| `0x60220800..0x60220810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60220800 (DIAGNOSTIC) |
| `0x60221800..0x60221810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60221800 (DIAGNOSTIC) |
| `0x60222800..0x60222810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60222800 (DIAGNOSTIC) |
| `0x60223800..0x60223810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60223800 (DIAGNOSTIC) |
| `0x60224800..0x60224810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60224800 (DIAGNOSTIC) |
| `0x60225800..0x60225810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60225800 (DIAGNOSTIC) |
| `0x60226800..0x60226810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60226800 (DIAGNOSTIC) |
| `0x60227800..0x60227810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60227800 (DIAGNOSTIC) |
| `0x60228800..0x60228810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60228800 (DIAGNOSTIC) |
| `0x60229800..0x60229810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60229800 (DIAGNOSTIC) |
| `0x6022a800..0x6022a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022a800 (DIAGNOSTIC) |
| `0x6022b800..0x6022b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022b800 (DIAGNOSTIC) |
| `0x6022c800..0x6022c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022c800 (DIAGNOSTIC) |
| `0x6022d800..0x6022d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022d800 (DIAGNOSTIC) |
| `0x6022e800..0x6022e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022e800 (DIAGNOSTIC) |
| `0x6022f800..0x6022f810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6022f800 (DIAGNOSTIC) |
| `0x60230800..0x60230810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60230800 (DIAGNOSTIC) |
| `0x60231800..0x60231810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60231800 (DIAGNOSTIC) |
| `0x60232800..0x60232810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60232800 (DIAGNOSTIC) |
| `0x60233800..0x60233810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60233800 (DIAGNOSTIC) |
| `0x60234800..0x60234810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60234800 (DIAGNOSTIC) |
| `0x60235800..0x60235810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60235800 (DIAGNOSTIC) |
| `0x60236800..0x60236810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60236800 (DIAGNOSTIC) |
| `0x60237800..0x60237810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60237800 (DIAGNOSTIC) |
| `0x60238800..0x60238810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60238800 (DIAGNOSTIC) |
| `0x60239800..0x60239810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x60239800 (DIAGNOSTIC) |
| `0x6023a800..0x6023a810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023a800 (DIAGNOSTIC) |
| `0x6023b800..0x6023b810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023b800 (DIAGNOSTIC) |
| `0x6023c800..0x6023c810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023c800 (DIAGNOSTIC) |
| `0x6023d800..0x6023d810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023d800 (DIAGNOSTIC) |
| `0x6023e800..0x6023e810` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 1 block 0x6023e800 (DIAGNOSTIC) |
| `0x61379000..0x61379018` | 24 | 23 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61379000 (DIAGNOSTIC) |
| `0x6137a000..0x6137a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137a000 (DIAGNOSTIC) |
| `0x6137b000..0x6137b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137b000 (DIAGNOSTIC) |
| `0x6137c000..0x6137c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137c000 (DIAGNOSTIC) |
| `0x6137d000..0x6137d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137d000 (DIAGNOSTIC) |
| `0x6137e000..0x6137e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137e000 (DIAGNOSTIC) |
| `0x6137f000..0x6137f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6137f000 (DIAGNOSTIC) |
| `0x61380000..0x61380010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61380000 (DIAGNOSTIC) |
| `0x61381000..0x61381010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61381000 (DIAGNOSTIC) |
| `0x61382000..0x61382010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61382000 (DIAGNOSTIC) |
| `0x61383000..0x61383010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61383000 (DIAGNOSTIC) |
| `0x61384000..0x61384010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61384000 (DIAGNOSTIC) |
| `0x61385000..0x61385010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61385000 (DIAGNOSTIC) |
| `0x61386000..0x61386010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61386000 (DIAGNOSTIC) |
| `0x61387000..0x61387010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61387000 (DIAGNOSTIC) |
| `0x61388000..0x61388010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61388000 (DIAGNOSTIC) |
| `0x61389000..0x61389010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61389000 (DIAGNOSTIC) |
| `0x6138a000..0x6138a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138a000 (DIAGNOSTIC) |
| `0x6138b000..0x6138b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138b000 (DIAGNOSTIC) |
| `0x6138c000..0x6138c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138c000 (DIAGNOSTIC) |
| `0x6138d000..0x6138d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138d000 (DIAGNOSTIC) |
| `0x6138e000..0x6138e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138e000 (DIAGNOSTIC) |
| `0x6138f000..0x6138f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6138f000 (DIAGNOSTIC) |
| `0x61390000..0x61390010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61390000 (DIAGNOSTIC) |
| `0x61391000..0x61391010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61391000 (DIAGNOSTIC) |
| `0x61392000..0x61392010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61392000 (DIAGNOSTIC) |
| `0x61393000..0x61393010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61393000 (DIAGNOSTIC) |
| `0x61394000..0x61394010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61394000 (DIAGNOSTIC) |
| `0x61395000..0x61395010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61395000 (DIAGNOSTIC) |
| `0x61396000..0x61396010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61396000 (DIAGNOSTIC) |
| `0x61397000..0x61397010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61397000 (DIAGNOSTIC) |
| `0x61398000..0x61398010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61398000 (DIAGNOSTIC) |
| `0x61399000..0x61399010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x61399000 (DIAGNOSTIC) |
| `0x6139a000..0x6139a010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139a000 (DIAGNOSTIC) |
| `0x6139b000..0x6139b010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139b000 (DIAGNOSTIC) |
| `0x6139c000..0x6139c010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139c000 (DIAGNOSTIC) |
| `0x6139d000..0x6139d010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139d000 (DIAGNOSTIC) |
| `0x6139e000..0x6139e010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139e000 (DIAGNOSTIC) |
| `0x6139f000..0x6139f010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x6139f000 (DIAGNOSTIC) |
| `0x613a0000..0x613a0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a0000 (DIAGNOSTIC) |
| `0x613a1000..0x613a1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a1000 (DIAGNOSTIC) |
| `0x613a2000..0x613a2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a2000 (DIAGNOSTIC) |
| `0x613a3000..0x613a3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a3000 (DIAGNOSTIC) |
| `0x613a4000..0x613a4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a4000 (DIAGNOSTIC) |
| `0x613a5000..0x613a5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a5000 (DIAGNOSTIC) |
| `0x613a6000..0x613a6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a6000 (DIAGNOSTIC) |
| `0x613a7000..0x613a7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a7000 (DIAGNOSTIC) |
| `0x613a8000..0x613a8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a8000 (DIAGNOSTIC) |
| `0x613a9000..0x613a9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613a9000 (DIAGNOSTIC) |
| `0x613aa000..0x613aa010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613aa000 (DIAGNOSTIC) |
| `0x613ab000..0x613ab010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ab000 (DIAGNOSTIC) |
| `0x613ac000..0x613ac010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ac000 (DIAGNOSTIC) |
| `0x613ad000..0x613ad010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ad000 (DIAGNOSTIC) |
| `0x613ae000..0x613ae010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ae000 (DIAGNOSTIC) |
| `0x613af000..0x613af010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613af000 (DIAGNOSTIC) |
| `0x613b0000..0x613b0010` | 16 | 14 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b0000 (DIAGNOSTIC) |
| `0x613b1000..0x613b1010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b1000 (DIAGNOSTIC) |
| `0x613b2000..0x613b2010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b2000 (DIAGNOSTIC) |
| `0x613b3000..0x613b3010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b3000 (DIAGNOSTIC) |
| `0x613b4000..0x613b4010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b4000 (DIAGNOSTIC) |
| `0x613b5000..0x613b5010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b5000 (DIAGNOSTIC) |
| `0x613b6000..0x613b6010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b6000 (DIAGNOSTIC) |
| `0x613b7000..0x613b7010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b7000 (DIAGNOSTIC) |
| `0x613b8000..0x613b8010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b8000 (DIAGNOSTIC) |
| `0x613b9000..0x613b9010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613b9000 (DIAGNOSTIC) |
| `0x613ba000..0x613ba010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613ba000 (DIAGNOSTIC) |
| `0x613bb000..0x613bb010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613bb000 (DIAGNOSTIC) |
| `0x613bc000..0x613bc010` | 16 | 15 | `allowlisted_hook_or_data` | space probe marker region 7 block 0x613bc000 (DIAGNOSTIC) |
| `0x6122bc40..0x6122bde4` | 420 | 416 | `section_6_tail` | feature_space_probe sp_fw checker + region table in Sec 6 ext (420 B, DIAGNOSTIC) |
| `0x60d795e1..0x60d795e8` | 7 | 4 | `allowlisted_hook_or_data` | Setup -> Firmware first version-row setter call -> feature_space_probe sp_fw (DIAGNOSTIC) |
| `0x6055b690..0x6055b6ab` | 27 | 26 | `section_2_tail` | section gate (appevent_any -> sd_hook): wait for all sections before 0x605b1900 |
| `0x6055b6ab..0x6055b6c9` | 30 | 28 | `section_2_tail` | section gate (wb_gain_calc -> cc_wb): wait for all sections before 0x605b1e5d |
| `0x6055b6c9..0x6055b6e8` | 31 | 29 | `section_2_tail` | section gate (color_selector -> cc_sel (#51)): wait for all sections before 0x612251e5 |
| `0x6055b6e8..0x6055b701` | 25 | 24 | `section_2_tail` | section gate (color_selector -> cc_hl (#51)): wait for all sections before 0x61225273 |
| `0x6055b701..0x6055b71b` | 26 | 24 | `section_2_tail` | section gate (dev_stage_list -> fs_hook (#51)): wait for all sections before 0x61225000 |
| `0x6055b71b..0x6055b739` | 30 | 28 | `section_2_tail` | section gate (effect_key_map -> art_key_hook (#51)): wait for all sections before 0x61225015 |
| `0x6055b739..0x6055b756` | 29 | 27 | `section_2_tail` | section gate (is_lv_mono -> lv_mono_hook (#51)): wait for all sections before 0x612250d1 |
| `0x6055b756..0x6055b770` | 26 | 24 | `section_2_tail` | section gate (gamma_stage -> gm_hook): wait for all sections before 0x61228000 |
| `0x6055b770..0x6055b78b` | 27 | 25 | `section_2_tail` | section gate (work-list -> gr_wl): wait for all sections before 0x60b8ee69 |
| `0x6055b78b..0x6055b7a7` | 28 | 26 | `section_2_tail` | section gate (tile alloc -> gr_alloc): wait for all sections before 0x60b8eee4 |
| `0x6055b7a7..0x6055b7c6` | 31 | 29 | `section_2_tail` | section gate (tile free -> gr_free): wait for all sections before 0x60b8ef36 |
| `0x6055b7c6..0x6055b7e2` | 28 | 27 | `section_2_tail` | section gate (combiner selector -> gr_sel): wait for all sections before 0x60b8ef4d |
| `0x6055b7e2..0x6055b7fb` | 25 | 24 | `section_2_tail` | section gate (Combiner 1 -> gr_c1): wait for all sections before 0x60b8ef76 |
| `0x60210078..0x60210097` | 31 | 31 | `section_1_tail` | section gate (work-list -> hl_wl): wait for all sections before 0x61225744 |
| `0x60210097..0x602100b0` | 25 | 25 | `section_1_tail` | section gate (Soft Focus weight -> hl_w): wait for all sections before 0x612257ff |
| `0x602100b0..0x602100c9` | 25 | 25 | `section_1_tail` | section gate (Combiner 11 tail -> hl_c11): wait for all sections before 0x61225839 |
| `0x602100c9..0x602100dc` | 19 | 19 | `section_1_tail` | section gate (SF final work-list word -> hlc_sf_final): wait for all sections before 0x612258d4 |
| `0x602100dc..0x602100f6` | 26 | 25 | `section_1_tail` | section gate (capture Sharpness getter -> sh_get): wait for all sections before 0x6122ae00 |
| `0x602100f6..0x60210109` | 19 | 19 | `section_1_tail` | section gate (AVM command dispatch -> rot_disp (#125)): wait for all sections before 0x6122b400 |
| `0x61378c68..0x61378c81` | 25 | 23 | `section_7_tail` | section gate (video tkhd serialiser -> rot_mat (#125)): wait for all sections before 0x6122b46e |
| `0x6122b000..0x6122b01e` | 30 | 26 | `section_6_tail` | section gate (label_by_value -> hookA): wait for all sections before 0x6143a1f0 |
| `0x6122b01e..0x6122b03c` | 30 | 26 | `section_6_tail` | section gate (label_from_src -> hookB): wait for all sections before 0x6143a3a1 |

