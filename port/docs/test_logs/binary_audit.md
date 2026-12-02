# E140 v1.1 Binary & Section-Tail Audit Report

- **Stock Input:** `firmware/stock/OLY_E_140_1100_0000_0000.BIN` (`111,017,984` B, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd`)
- **Component `0x100` Base / Size:** `0x60020020` / `26,214,336` B
- **Proven Section-Tail Rule (`AGENTS.md` Rule 3):** **0 bytes permitted in any of the 9 inter-section gaps (`7,080,832 B` FORBIDDEN).**
- **Opcode Rule (`AGENTS.md` Rule 11):** **0 `clr aN` instructions permitted.**
- **Bootloader / Updater / `OK + Power` Recovery:** Component-selective `0x100` only; bootloader/updater components (`0x101`, `0x106`, `0x10e`, `0x102`) untouched.

## 1. Stock Restore Package
- `firmware/builds/restore/E140_stock_restore.pkg.bin`: `26,214,400` B, SHA-256 `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579`, `0` bytes changed vs stock `0x100`.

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
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '0.1' Body version replacement in proven sec-6 tail |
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
- **Package:** `firmware/builds/sd_loader/E140_sd_loader.pkg.bin` (`26,214,400` B, SHA-256 `837412d815641d5f3955b4891f5c97aed587a7a0a2c26d15789a60cb8830c926`)
- **Edits:** `2` spans, `1328` bytes modified in `0x100` (`1344` B in proven section tails, `8` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |

### Target `mvp_film_sims` (safety_step3_text, feature_sd_loader, feature_film_sims)
- **Package:** `firmware/builds/mvp_film_sims/E140_mvp_film_sims.pkg.bin` (`26,214,400` B, SHA-256 `7cc9d7d88e8363c4424515d4f384bdd71a492f98501564368de6de7d3d23a980`)
- **Edits:** `13` spans, `2872` bytes modified in `0x100` (`2874` B in proven section tails, `57` B in allowlisted stock hook/data sites, **`0` B in inter-section gaps**).
- **`clr aN` Check:** PASS (`0` instances).
- **OE Re-parse & Checksum Check:** PASS.

| Address Range | Bytes | Changed | Placement | Purpose |
|---|---|---|---|---|
| `0x61142680..0x61142688` | 8 | 4 | `allowlisted_hook_or_data` | Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail |
| `0x6121bf00..0x6121bf15` | 21 | 20 | `section_6_tail` | fw_val Body version suffix helper in proven sec-6 tail |
| `0x6121bfb0..0x6121bfb9` | 9 | 9 | `section_6_tail` | ASCII 'Caduceus' label in proven sec-6 tail |
| `0x6121bfc0..0x6121bfc8` | 8 | 8 | `section_6_tail` | UTF-16LE '0.1' Body version replacement in proven sec-6 tail |
| `0x60d79642..0x60d79649` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 2-version Body setter call to fw_val |
| `0x60d7969e..0x60d796a5` | 7 | 4 | `allowlisted_hook_or_data` | Redirect 1-version Body setter call to fw_val |
| `0x605b1900..0x605b1e40` | 1344 | 1321 | `section_3_tail` | SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail (1344 B) |
| `0x602d70a6..0x602d70ae` | 8 | 7 | `allowlisted_hook_or_data` | Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load) |
| `0x60210090..0x60210664` | 1492 | 1468 | `section_1_tail` | Stage 5 Option A film_sims pipeline in proven sec-1 tail (1492 B, fs_apply=0x602102a8) |
| `0x603bd31a..0x603bd321` | 7 | 7 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd31a -> sec-1 cc_sel (unpack sat + route Color Creator via color_builder) |
| `0x603bd337..0x603bd33d` | 6 | 6 | `allowlisted_hook_or_data` | Hook color_selector @ 0x603bd337 -> sec-1 cc_hl (apply 12-sector Hue/Lightness after color_builder) |
| `0x603be46b..0x603be470` | 5 | 5 | `allowlisted_hook_or_data` | Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage |
| `0x603c2862..0x603c286b` | 9 | 9 | `allowlisted_hook_or_data` | Hook wb_gain_calc @ 0x603c2862 -> sec-1 cc_wb (bypass Color Creator WB wheel tint when look active) |

