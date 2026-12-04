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
- **Package:** `firmware/builds/sd_loader/E140_sd_loader.pkg.bin` (`26,214,400` B, SHA-256 `5b397557b3d074314fe44c4822f7c3310158696dbaf48560ae887620b813e0d4`)
- **Edits:** `2` spans, `1316` bytes modified in `0x100` (`1332` B in proven section tails, `8` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b1e34` | 1332 | 1309 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1332 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |

### Target `mvp_film_sims` (safety_step3_text, feature_sd_loader, feature_film_sims)
- **Package:** `firmware/builds/mvp_film_sims/E140_mvp_film_sims.pkg.bin` (`26,214,400` B, SHA-256 `63fbd83d61795b838bbf915e21dc471f87d531277840985d274adbbadf63d876`)
- **Edits:** `13` spans, `2860` bytes modified in `0x100` (`2862` B in proven section tails, `57` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x605b1900..0x605b1e34` | 1332 | 1309 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1332 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x60210664` | 1492 | 1468 | `section_1_tail` | Stage 5 Option A film_sims pipeline in proven sec-1 tail (1492 B, fs_apply=0x602102a8) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route Color Creator via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> sec-1 cc_wb (bypass Color Creator WB wheel tint when look active) |

### Target `mvp_art_filter` (safety_step3_text, feature_sd_loader, feature_art_filter, feature_art_thumbnails)
- **Package:** `firmware/builds/mvp_art_filter/E140_mvp_art_filter.pkg.bin` (`39,321,600` B, SHA-256 `219b2182c8ef5ae6cee201a8a1d96bc0c2b3c237cd52347d24036bdc89012bad`)
- **Edits:** `19` spans, `5120` bytes modified in `0x100` (`5142` B in proven section tails, `78` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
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
| `0x605b1900..0x605b1e34` | 1332 | 1309 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1332 B) |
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

