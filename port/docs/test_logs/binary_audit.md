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
- **Package:** `firmware/builds/step5_noop/E140_step5_noop.pkg.bin` (`26,214,400` B, SHA-256 `ecaa18cc1f0676ddea92203b3532692d4242c5bec60e20e29fc9d56637f4dbce`)
- **Edits:** `2` spans, `15` bytes modified in `0x100` (`12` B in proven section tails, `5` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b190c` | 12 | 10 | `section_3_tail` | Safety Step 5 register-preserving no-op trampoline in proven sec-3 tail |
| `0x602d70a1..0x602d70a6` | 5 | 5 | `allowlisted_hook_or_data` | Hook appevent_s1_hook_site -> sec-3 no-op trampoline |

### Target `sd_loader` (feature_sd_loader)
- **Package:** `firmware/builds/sd_loader/E140_sd_loader.pkg.bin` (`26,214,400` B, SHA-256 `b08a2a50f50cfed8b66fd0e082e7e1e3c92b96d0fa5460581c216912367fd333`)
- **Edits:** `2` spans, `1328` bytes modified in `0x100` (`1344` B in proven section tails, `8` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |

### Target `mvp_film_sims` (safety_step3_text, feature_sd_loader, feature_film_sims)
- **Package:** `firmware/builds/mvp_film_sims/E140_mvp_film_sims.pkg.bin` (`26,214,400` B, SHA-256 `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2`)
- **Edits:** `13` spans, `2872` bytes modified in `0x100` (`2874` B in proven section tails, `57` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x60210664` | 1492 | 1468 | `section_1_tail` | Stage 5 Option A film_sims pipeline in proven sec-1 tail (1492 B, fs_apply=0x602102a8) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route Color Creator via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> sec-1 cc_wb (bypass Color Creator WB wheel tint when look active) |

### Target `mvp_art_filter` (safety_step3_text, feature_sd_loader, feature_art_filter, feature_art_thumbnails)
- **Package:** `firmware/builds/mvp_art_filter/E140_mvp_art_filter.pkg.bin` (`39,321,600` B, SHA-256 `852f34f6b93e6d125dde5ae019aca993d510cd4678ce59423f108b698edc100c`)
- **Edits:** `19` spans, `5132` bytes modified in `0x100` (`5154` B in proven section tails, `78` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107c8` | 1848 | 1823 | `section_1_tail` | Option B 31-slot ART Filter pipeline in proven sec-1 tail (1848 B, fs_apply=0x60210498 art_key_hook=0x602100a5 lv_mono_hook=0x60210161) |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | Option B 31-slot ART Filter look labels & initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> sec-1 art_key_hook (route active 31 ART slots via {0,0,2}) |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> sec-1 lv_mono_hook (clear LV B&W flag for active Grainy/Dramatic looks) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route ART looks via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> sec-9 hookA (display 31-slot ART look names & initials) |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> sec-9 hookB (display 31-slot ART look names & initials) |
| `0x61378c80..0x61378f6c` | 748 | 727 | `section_7_tail` | ART atlas #3 tile drawer in proven sec-7 tail (748 B, art_atlas_hook=0x61378c80 art_atlas_draw=0x61378cb5) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP call -> sec-7 art_atlas_hook (jmp + movm trampoline preserves SP for correct stack args) |

### Target `caduceus_art` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain)
- **Package:** `firmware/builds/caduceus_art/E140_caduceus_art.pkg.bin` (`26,214,400` B, SHA-256 `7cac9ba227fd03064bc79b6ad22be7dce9cfb576f0121f9ca3e5cb032f8ab5cb`)
- **Edits:** `29` spans, `5495` bytes modified in `0x100` (`4966` B in proven section tails, `5965` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107c8` | 1848 | 1823 | `section_1_tail` | caduceus_core (art-mode) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1848 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x60210498) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |

### Target `caduceus_cc` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain)
- **Package:** `firmware/builds/caduceus_cc/E140_caduceus_cc.pkg.bin` (`26,214,400` B, SHA-256 `a05d5f32d946a63772a08d58475378a060c54bb239f5bc33ad8d16a9c7218c15`)
- **Edits:** `26` spans, `3797` bytes modified in `0x100` (`3266` B in proven section tails, `5951` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x60210578` | 1256 | 1234 | `section_1_tail` | caduceus_core (color-wheel) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1256 B, cc_sel=0x602100a5 cc_hl=0x60210133 fs_hook=0x60210090 fs_apply=0x60210278) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |

### Target `caduceus_both` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain)
- **Package:** `firmware/builds/caduceus_both/E140_caduceus_both.pkg.bin` (`26,214,400` B, SHA-256 `121f9e63d19d3942948478b5128970cc8b311221b00c92661c193dd7bce453d2`)
- **Edits:** `31` spans, `5579` bytes modified in `0x100` (`5046` B in proven section tails, `5974` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |

### Target `caduceus_both_base_curve` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve)
- **Package:** `firmware/builds/caduceus_both_base_curve/E140_caduceus_both_base_curve.pkg.bin` (`26,214,400` B, SHA-256 `ad6b6610c8aeeb57ea017f149f4d0583c9fd56f14958c628a811574ad187e22b`)
- **Edits:** `21` spans, `4645` bytes modified in `0x100` (`4646` B in proven section tails, `85` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |

### Target `caduceus_both_lcd_tint` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_lcd_tint)
- **Package:** `firmware/builds/caduceus_both_lcd_tint/E140_caduceus_both_lcd_tint.pkg.bin` (`26,214,400` B, SHA-256 `08406b13e144fe1c8f786472a6630f922c0693b6b430ee17bbbfe4f8f1224981`)
- **Edits:** `23` spans, `4996` bytes modified in `0x100` (`4486` B in proven section tails, `5933` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |

### Target `caduceus_both_ir_swap` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_ir_swap)
- **Package:** `firmware/builds/caduceus_both_ir_swap/E140_caduceus_both_ir_swap.pkg.bin` (`26,214,400` B, SHA-256 `ffd1daa08ca2b35f6bd1a1d16d564dbda80252bd72fd6f50801e8457e8ab094a`)
- **Edits:** `33` spans, `5685` bytes modified in `0x100` (`5150` B in proven section tails, `5979` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |
| `0x6055b750..0x6055b7b8` | 104 | 101 | `section_2_tail` | feature_ir_swap wrapper in proven sec-2 tail (104 B, ir_e=0x6055b750, ir_swap_matrix=0x6055b791) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e |

### Target `caduceus_both_experimental` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_ir_swap)
- **Package:** `firmware/builds/caduceus_both_experimental/E140_caduceus_both_experimental.pkg.bin` (`26,214,400` B, SHA-256 `ffd1daa08ca2b35f6bd1a1d16d564dbda80252bd72fd6f50801e8457e8ab094a`)
- **Edits:** `33` spans, `5685` bytes modified in `0x100` (`5150` B in proven section tails, `5979` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |
| `0x6055b750..0x6055b7b8` | 104 | 101 | `section_2_tail` | feature_ir_swap wrapper in proven sec-2 tail (104 B, ir_e=0x6055b750, ir_swap_matrix=0x6055b791) |
| `0x603be3fb..0x603be400` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage1_ccm @ 0x603be3fb -> feature_ir_swap ir_e |

### Target `caduceus_both_grain_host` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain_gain)
- **Package:** `firmware/builds/caduceus_both_grain_host/E140_caduceus_both_grain_host.pkg.bin` (`26,214,400` B, SHA-256 `f37d0e32b32b90992e17a7571c57780c692911df2159bbe30ec8481595a51cca`)
- **Edits:** `21` spans, `4490` bytes modified in `0x100` (`4486` B in proven section tails, `92` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x604ed5fe..0x604ed604` | 6 | 4 | `allowlisted_hook_or_data` | grain gain table 110/300/600 -> 55/150/300 (experimental) |
| `0x604ed604..0x604ed60a` | 6 | 3 | `allowlisted_hook_or_data` | grain gain table 50/75/100 -> 25/38/50 (experimental) |

### Target `caduceus_both_grain_select` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain_select)
- **Package:** `firmware/builds/caduceus_both_grain_select/E140_caduceus_both_grain_select.pkg.bin` (`26,214,400` B, SHA-256 `5fe64ac7b9674eccfe21e08466f8a19f254324b4f2a5deb32f852b7a95608abe`)
- **Edits:** `21` spans, `4583` bytes modified in `0x100` (`4582` B in proven section tails, `85` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x605b1e90..0x605b1ef0` | 96 | 95 | `section_3_tail` | feature_grain_select code (96 B, gs_e=0x605b1e90) |
| `0x603c2290..0x603c2295` | 5 | 5 | `allowlisted_hook_or_data` | grain selector: look effect_id 2 -> combiner 35 |

### Target `caduceus_both_grain` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_grain)
- **Package:** `firmware/builds/caduceus_both_grain/E140_caduceus_both_grain.pkg.bin` (`26,214,400` B, SHA-256 `1735c0ae71813e7b6131763718e794fcb6b98d8e5b3e2c67c641563f63ac9b8c`)
- **Edits:** `25` spans, `4904` bytes modified in `0x100` (`4886` B in proven section tails, `116` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |

### Target `caduceus_both_halation` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_halation)
- **Package:** `firmware/builds/caduceus_both_halation/E140_caduceus_both_halation.pkg.bin` (`26,214,400` B, SHA-256 `125f900b93c8f6b61fd1fec4b2775b7ba0fdb5fb31e9c2550fc73f1864503ada`)
- **Edits:** `35` spans, `6055` bytes modified in `0x100` (`5506` B in proven section tails, `5996` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |
| `0x61378c80..0x61378e4c` | 460 | 455 | `section_7_tail` | feature_halation code (460 B, hl_wl=0x61378c80 hl_w=0x61378d20 hl_c11=0x61378dad) |
| `0x60362471..0x60362478` | 7 | 6 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) |

### Target `caduceus_both_halation_cpu` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_grain, feature_halation, feature_halation_cpu)
- **Package:** `firmware/builds/caduceus_both_halation_cpu/E140_caduceus_both_halation_cpu.pkg.bin` (`26,214,400` B, SHA-256 `e3aa638e637264c3d20489e1366f12096d046b37fe652067aa83cc207acba993`)
- **Edits:** `48` spans, `7971` bytes modified in `0x100` (`7471` B in proven section tails, `6004` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |
| `0x61378c80..0x61378e50` | 464 | 459 | `section_7_tail` | feature_halation code (464 B, hl_wl=0x61378c80 hl_w=0x61378d20 hl_c11=0x61378db1) |
| `0x60362471..0x60362478` | 7 | 6 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) |
| `0x6143a68c..0x6143a7f7` | 363 | 358 | `section_9_tail` | feature_halation_cpu .hlc_entry (363/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 348 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x605b1e88..0x605b1ff6` | 366 | 357 | `section_3_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61378e54..0x61378ff1` | 413 | 403 | `section_7_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6055b750..0x6055b7f8` | 168 | 166 | `section_2_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x607477c0..0x607477f6` | 54 | 52 | `section_4_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x60b8efe0..0x60b8eff4` | 20 | 19 | `section_5_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x602107d4..0x602107f5` | 33 | 33 | `section_1_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 4 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x6143a68c |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |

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

### Target `caduceus_both_full_ux` (safety_step3_text, feature_sd_loader, feature_caduceus, feature_base_curve, feature_lcd_tint, feature_sec6_ext, feature_art_atlas, feature_art_ux, feature_grain, feature_halation, feature_halation_cpu)
- **Package:** `firmware/builds/caduceus_both_full_ux/E140_caduceus_both_full_ux.pkg.bin` (`26,214,400` B, SHA-256 `e71d57a962f396e3d3f0aa2f2348ca14ab45912a33488ee352b4c7fdb99deaf7`)
- **Edits:** `114` spans, `10907` bytes modified in `0x100` (`9976` B in proven section tails, `6501` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x602107d4` | 1860 | 1835 | `section_1_tail` | caduceus_core (both) shared HSL/CCM/Tone pipeline in proven sec-1 tail (1860 B, cc_sel=0x60210275 cc_hl=0x60210303 fs_hook=0x60210090 fs_apply=0x602104a4) |
| `0x605b1e40..0x605b1e84` | 68 | 64 | `section_3_tail` | entry_color_wheel resolver + WB bypass in proven sec-3 free tail (68 B, cc_lookup=0x605b1e40) |
| `0x603c2862..0x603c286b` | 9 | 8 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> entry_color_wheel cc_wb |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> caduceus_core cc_sel |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> caduceus_core cc_hl |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> caduceus_core fs_hook |
| `0x6035712a..0x60357130` | 6 | 6 | `allowlisted_hook_or_data` | Hook effect_key_map @ 0x6035712a -> entry_art_mode art_key_hook |
| `0x6031968f..0x60319694` | 5 | 5 | `allowlisted_hook_or_data` | Hook is_lv_mono @ 0x6031968f -> entry_art_mode lv_mono_hook |
| `0x6143a1f0..0x6143a688` | 1176 | 1158 | `section_9_tail` | entry_art_mode look labels/initials in proven sec-9 tail (1176 B, hookA=0x6143a1f0 hookB=0x6143a3a1) |
| `0x60deaf1e..0x60deaf24` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_by_value @ 0x60deaf1e -> entry_art_mode hookA |
| `0x60deaf9b..0x60deafa1` | 6 | 6 | `allowlisted_hook_or_data` | Hook label_from_src @ 0x60deaf9b -> entry_art_mode hookB |
| `0x6055b6b0..0x6055b750` | 160 | 157 | `section_2_tail` | feature_base_curve wrapper in proven sec-2 tail (160 B, gm_e=0x6055b6b0) |
| `0x603bbdd0..0x603bbdd5` | 5 | 5 | `allowlisted_hook_or_data` | Hook gamma_stage @ 0x603bbdd0 -> feature_base_curve gm_e (post-call R/G/B curve rewrite) |
| `0x60244746..0x60245e20` | 5850 | 510 | `allowlisted_hook_or_data` | LCD panel 0xd9 green/magenta trim +8% (225 rows x 26 B) |
| `0x60244556..0x60244557` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x6024461a..0x6024461b` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x60245e92..0x60245e93` | 1 | 1 | `allowlisted_hook_or_data` | LCD panel 0xd9 G gain (init/template, step-7 value) |
| `0x600457cc..0x600457d0` | 4 | 1 | `allowlisted_hook_or_data` | Extend Section 6 loaded_end 0x6121c000 -> 0x6122c000 (+64 KiB) |
| `0x6121c000..0x6121c010` | 16 | 16 | `section_6_tail` | Section 6 +64 KiB extension header sentinel @ 0x6121c000 (16 B) |
| `0x6121c040..0x6121c5c0` | 1408 | 1377 | `section_6_tail` | Dynamic ART Atlas #3 tile drawer in extended Sec 6 (1408 B, data @ 0x6121c463) |
| `0x60c50d86..0x60c50d8d` | 7 | 6 | `allowlisted_hook_or_data` | Hook c3d_load_atlas vgCreateImageDataDMP -> art_atlas_hook |
| `0x6121d000..0x6121d4c8` | 1224 | 1210 | `section_6_tail` | feature_art_ux OSD GetString + 3-slider helpers in extended Sec 6 (1224 B) |
| `0x60d0c550..0x60d0c556` | 6 | 5 | `allowlisted_hook_or_data` | Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100) |
| `0x60fbb64c..0x60fbb654` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[0] -> Grain(461) + Halation(463) |
| `0x60fbb668..0x60fbb670` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[1] -> Grain(461) + Halation(463) |
| `0x60fbb684..0x60fbb68c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[2] -> Grain(461) + Halation(463) |
| `0x60fbb6a0..0x60fbb6a8` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[3] -> Grain(461) + Halation(463) |
| `0x60fbb6bc..0x60fbb6c4` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[4] -> Grain(461) + Halation(463) |
| `0x60fbb6d8..0x60fbb6e0` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[5] -> Grain(461) + Halation(463) |
| `0x60fbb710..0x60fbb718` | 8 | 4 | `allowlisted_hook_or_data` | ART sidebar tbl1[7] -> Grain(461) + Halation(463) |
| `0x60fbb72c..0x60fbb734` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[8] -> Grain(461) + Halation(463) |
| `0x60fbb748..0x60fbb750` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[9] -> Grain(461) + Halation(463) |
| `0x60fbb764..0x60fbb76c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[10] -> Grain(461) + Halation(463) |
| `0x60fbb780..0x60fbb788` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[11] -> Grain(461) + Halation(463) |
| `0x60fbb79c..0x60fbb7a4` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[12] -> Grain(461) + Halation(463) |
| `0x60fbb7b8..0x60fbb7c0` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[13] -> Grain(461) + Halation(463) |
| `0x60fbb7d4..0x60fbb7dc` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[14] -> Grain(461) + Halation(463) |
| `0x60fbb7f0..0x60fbb7f8` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[15] -> Grain(461) + Halation(463) |
| `0x60fbb80c..0x60fbb814` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[16] -> Grain(461) + Halation(463) |
| `0x60fbb828..0x60fbb830` | 8 | 4 | `allowlisted_hook_or_data` | ART sidebar tbl1[17] -> Grain(461) + Halation(463) |
| `0x60fbb844..0x60fbb84c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[18] -> Grain(461) + Halation(463) |
| `0x60fbb860..0x60fbb868` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[19] -> Grain(461) + Halation(463) |
| `0x60fbb87c..0x60fbb884` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[20] -> Grain(461) + Halation(463) |
| `0x60fbb898..0x60fbb8a0` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[21] -> Grain(461) + Halation(463) |
| `0x60fbb8b4..0x60fbb8bc` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[22] -> Grain(461) + Halation(463) |
| `0x60fbb8d0..0x60fbb8d8` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[23] -> Grain(461) + Halation(463) |
| `0x60fbb8ec..0x60fbb8f4` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[24] -> Grain(461) + Halation(463) |
| `0x60fbb908..0x60fbb910` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[25] -> Grain(461) + Halation(463) |
| `0x60fbb924..0x60fbb92c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[26] -> Grain(461) + Halation(463) |
| `0x60fbb940..0x60fbb948` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[27] -> Grain(461) + Halation(463) |
| `0x60fbb95c..0x60fbb964` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[28] -> Grain(461) + Halation(463) |
| `0x60fbb978..0x60fbb980` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[29] -> Grain(461) + Halation(463) |
| `0x60fbb994..0x60fbb99c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl1[30] -> Grain(461) + Halation(463) |
| `0x60fbcf1c..0x60fbcf24` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[0] -> Grain(461) + Halation(463) |
| `0x60fbcf38..0x60fbcf40` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[1] -> Grain(461) + Halation(463) |
| `0x60fbcf54..0x60fbcf5c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[2] -> Grain(461) + Halation(463) |
| `0x60fbcf70..0x60fbcf78` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[3] -> Grain(461) + Halation(463) |
| `0x60fbcf8c..0x60fbcf94` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[4] -> Grain(461) + Halation(463) |
| `0x60fbcfa8..0x60fbcfb0` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[5] -> Grain(461) + Halation(463) |
| `0x60fbcfe0..0x60fbcfe8` | 8 | 4 | `allowlisted_hook_or_data` | ART sidebar tbl2[7] -> Grain(461) + Halation(463) |
| `0x60fbcffc..0x60fbd004` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[8] -> Grain(461) + Halation(463) |
| `0x60fbd018..0x60fbd020` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[9] -> Grain(461) + Halation(463) |
| `0x60fbd034..0x60fbd03c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[10] -> Grain(461) + Halation(463) |
| `0x60fbd050..0x60fbd058` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[11] -> Grain(461) + Halation(463) |
| `0x60fbd06c..0x60fbd074` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[12] -> Grain(461) + Halation(463) |
| `0x60fbd088..0x60fbd090` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[13] -> Grain(461) + Halation(463) |
| `0x60fbd0a4..0x60fbd0ac` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[14] -> Grain(461) + Halation(463) |
| `0x60fbd0c0..0x60fbd0c8` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[15] -> Grain(461) + Halation(463) |
| `0x60fbd0dc..0x60fbd0e4` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[16] -> Grain(461) + Halation(463) |
| `0x60fbd0f8..0x60fbd100` | 8 | 4 | `allowlisted_hook_or_data` | ART sidebar tbl2[17] -> Grain(461) + Halation(463) |
| `0x60fbd114..0x60fbd11c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[18] -> Grain(461) + Halation(463) |
| `0x60fbd130..0x60fbd138` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[19] -> Grain(461) + Halation(463) |
| `0x60fbd14c..0x60fbd154` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[20] -> Grain(461) + Halation(463) |
| `0x60fbd168..0x60fbd170` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[21] -> Grain(461) + Halation(463) |
| `0x60fbd184..0x60fbd18c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[22] -> Grain(461) + Halation(463) |
| `0x60fbd1a0..0x60fbd1a8` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[23] -> Grain(461) + Halation(463) |
| `0x60fbd1bc..0x60fbd1c4` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[24] -> Grain(461) + Halation(463) |
| `0x60fbd1d8..0x60fbd1e0` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[25] -> Grain(461) + Halation(463) |
| `0x60fbd1f4..0x60fbd1fc` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[26] -> Grain(461) + Halation(463) |
| `0x60fbd210..0x60fbd218` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[27] -> Grain(461) + Halation(463) |
| `0x60fbd22c..0x60fbd234` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[28] -> Grain(461) + Halation(463) |
| `0x60fbd248..0x60fbd250` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[29] -> Grain(461) + Halation(463) |
| `0x60fbd264..0x60fbd26c` | 8 | 8 | `allowlisted_hook_or_data` | ART sidebar tbl2[30] -> Grain(461) + Halation(463) |
| `0x60b8ee50..0x60b8efe0` | 400 | 386 | `section_5_tail` | feature_grain code (400 B, gr_wl=0x60b8ee69 gr_alloc=0x60b8eee8 gr_free=0x60b8ef3a gr_sel=0x60b8ef51 gr_c1=0x60b8ef7e) |
| `0x6036248a..0x60362492` | 8 | 8 | `allowlisted_hook_or_data` | hook work-list dispatch -> gr_wl (0x8001 grain list) |
| `0x603624f0..0x603624f6` | 6 | 6 | `allowlisted_hook_or_data` | hook tile alloc dispatch -> gr_alloc |
| `0x60362502..0x60362509` | 7 | 7 | `allowlisted_hook_or_data` | hook tile free dispatch -> gr_free |
| `0x603c21a2..0x603c21ab` | 9 | 9 | `allowlisted_hook_or_data` | hook combiner selector -> gr_sel (kind 0 stage 0x0100 -> Combiner 1) |
| `0x603ad9b2..0x603ad9b8` | 6 | 5 | `allowlisted_hook_or_data` | hook Combiner 1 -> gr_c1 (colour chroma + Y-only grain gain) |
| `0x61378c80..0x61378de6` | 358 | 352 | `section_7_tail` | feature_halation code (358 B, hl_wl=0x61378c80 hl_w=0x61378d09 hl_c11=0x61378d47) |
| `0x60362471..0x60362478` | 7 | 6 | `allowlisted_hook_or_data` | hook work-list dispatch -> hl_wl (job+16 |= 0x80) |
| `0x603ad6db..0x603ad6e1` | 6 | 6 | `allowlisted_hook_or_data` | hook Soft Focus weight fn -> hl_w (bloom/halation/clarity) |
| `0x603adcfd..0x603add06` | 9 | 9 | `allowlisted_hook_or_data` | hook Combiner 11 tail -> hl_c11 (tinted chroma spread) |
| `0x6143a68c..0x6143a7d2` | 326 | 322 | `section_9_tail` | feature_halation_cpu .hlc_entry (326/368 B) |
| `0x6121bd8c..0x6121bef2` | 358 | 348 | `section_6_tail` | feature_halation_cpu .hlc_run (358/368 B) |
| `0x605b1e88..0x605b1ff6` | 366 | 357 | `section_3_tail` | feature_halation_cpu .hlc_passb (366/372 B) |
| `0x61378e54..0x61378ff1` | 413 | 403 | `section_7_tail` | feature_halation_cpu .hlc_hot (413/424 B) |
| `0x6055b750..0x6055b7f8` | 168 | 166 | `section_2_tail` | feature_halation_cpu .hlc_pc (168/172 B) |
| `0x6121bf18..0x6121bf9e` | 134 | 130 | `section_6_tail` | feature_halation_cpu .hlc_open (134/144 B) |
| `0x607477c0..0x607477f6` | 54 | 52 | `section_4_tail` | feature_halation_cpu .hlc_box (54/60 B) |
| `0x60b8efe0..0x60b8eff4` | 20 | 19 | `section_5_tail` | feature_halation_cpu .hlc_x98 (20/28 B) |
| `0x602107d4..0x602107f5` | 33 | 33 | `section_1_tail` | feature_halation_cpu .hlc_ztab (33/40 B) |
| `0x6121bfc8..0x6121bffc` | 52 | 40 | `section_6_tail` | feature_halation_cpu .hlc_data (52/52 B) |
| `0x60365d97..0x60365d9b` | 4 | 4 | `allowlisted_hook_or_data` | hook SF final work-list word 0x60365d97 -> hlc_sf_final=0x6143a68c |
| `0x6005b241..0x6005b243` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 1) |
| `0x6005bcfd..0x6005bcff` | 2 | 1 | `allowlisted_hook_or_data` | halation-cpu WDT timeout 10s -> 30s (site 2) |

