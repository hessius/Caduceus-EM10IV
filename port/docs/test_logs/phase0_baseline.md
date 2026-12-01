# Phase 0 Emulator Baseline Verification Log (`E140` v1.1)

- **Target Body:** Olympus OM-D E-M10 Mark IV (`E140`)
- **Stock Firmware:** `firmware/stock/OLY_E_140_1100_0000_0000.BIN` (`111,017,984` bytes, v1.1)
- **Stock SHA-256:** `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd` (matches `refs/om-emu/BLOBS.sha256` line 28)
- **Emulator:** `refs/om-emu` (`node` v26.0.0)

---

## Summary Table

| # | Baseline Check | Result | Verification Evidence |
|---|---|---|---|
| 0 | `om-emu` pure unit tests | **PASS** | `node refs/om-emu/emu/bin/test-pure.mjs --no-facts` — all suites passed (`purity: 275/275`, `all passed`). |
| 1 | Clean boot (TFT + EVF) | **PASS** | `modelcheck.mjs --no-port E140` reached shooting screen `0x108` (`SS_COMMON/ID_ST_CA_REQ_DISP`) on both TFT (`720x480`) and EVF (`1024x768`). |
| 2 | `MENU` → `Setup → Firmware` | **PASS** | `session.mjs --model E140` opened `Shooting Menu 1` → `Setup Menu` (`Firmware` row #7) → `Firmware` screen. **Emulator quirk noted:** `om-emu` renders `Body : 0.0` (stand-in flash/SCPU version query), whereas real hardware displays `1.1`. |
| 3 | Picture Modes (`Color Creator` & `Art Filters`) | **PASS** | Navigated `Shooting Menu 1 → Picture Mode`: confirmed `i-Enhance`, `Vivid`, `Natural`, `Muted`, `Portrait`, `Monochrome`, `Custom`, `e-Portrait`, **`Color Creator`**, and **`ART` Filters** (`Pop Art I`, `Pop Art II`, `Soft Focus`, `Pale&Light Color I/II`, ...). Selecting `Color Creator` updates the Live Control bar (`45_scp_with_cc.png`). |
| 4 | `S1` half-press | **PASS** | `session.mjs` & `modelcheck.mjs` completed `s1` cleanly (`gui: SS_COMMON/ID_ST_CA_REQ_DISP`, remaining-shots count probe verified at box `660,447,710,473` TFT / `929,717,1010,759` EVF). |
| 5 | `S2` capture & SD write | **PASS** | Native FAT32 card formatting (`8 GiB SDHC: FAT32 'NO NAME' at sector 8192 (32 KiB clusters)`), `826 shots` reported, `DCIM/100OLYMP/P1010001.JPG` (`62,857` bytes) written and read back cleanly. |
| 6 | Playback mode (`PLAY` + `INFO`) | **PASS** | `play` entered `SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE` (`100-0001`, `2020.01.01 00:00:00`), `info` switched to `SS_PLAY_SINGLE/ID_ST_DISP_DETAIL`, second `play` returned to `SS_COMMON/ID_ST_CA_REQ_DISP`. |

---

## Executed Commands & Outputs

### 1. Automated `modelcheck` (TFT + EVF)
```sh
node refs/om-emu/emu/bin/modelcheck.mjs --no-port E140
```
Output:
```text
E140 (E-M10 IV) tft: ok — start 0x108 0 720x480, s1 0x108 0 720x480, s2 0x108 1 720x480, play 0x608 1 720x480, info 0x60b 1 720x480, play 0x108 1 720x480, menu 0x1102 1 720x480, down 0x1102 1 720x480, menu 0x108 1 720x480, count at 660,447,710,473; card 8 GiB SDHC: FAT32 'NO NAME' at sector 8192 (32 KiB clusters) formatted, 826 shots, 1 file(s) read back
E140 (E-M10 IV) evf: ok — start 0x108 0 1024x768, s1 0x108 0 1024x768, s2 0x108 1 1024x768, play 0x608 1 1024x768, info 0x60b 1 1024x768, play 0x108 1 1024x768, menu 0x1102 1 1024x768, down 0x1102 1 1024x768, menu 0x108 1 1024x768, count at 929,717,1010,759; card 8 GiB SDHC: FAT32 'NO NAME' at sector 8192 (32 KiB clusters) formatted, 826 shots, 1 file(s) read back
```
*(Note: `--no-port` uses `om-emu`'s pre-committed `src/fw/ports.mjs` so `E143` firmware does not need to be unpacked just for `modelcheck`.)*

### 2. Scripted Shoot + S1 + S2 + Playback + Live Control
```sh
node refs/om-emu/emu/bin/session.mjs --model E140 --out /tmp/e140_baseline \
  'shot:01_boot.png' 's1' 'shot:02_s1.png' 's2' 'shot:03_s2.png' 'play' 'shot:04_play.png' 'play' 'ok' 'shot:05_ok_scp.png' 'menu' 'shot:06_menu.png'
```
- Exit code `0`, `13 step(s) on E140; no poke`.
- Card artifacts: `DCIM/100OLYMP/P1010001.JPG` (`62857` bytes).
- Note on `ok` (Live Control / SCP): pressing `ok` enters `SS_MENU_LV/ID_ST_ANIMATION` briefly while drawing the right-hand Live Control bar (`P`, `ISO AUTO`, `WB AUTO`, `S-AF`, `4:3`, `LF`, `4K 30p`, Picture Mode icon).

### 3. Picture Modes Navigation (`Color Creator` & `Art Filters`)
```sh
node refs/om-emu/emu/bin/session.mjs --model E140 --out /tmp/e140_baseline \
  'menu' 'ok' 'down' 'ok' 'shot:20_picmode_1.png' \
  'down' 'down' 'down' 'down' 'down' 'shot:21_picmode_down5.png' \
  'down' 'shot:22_picmode_down6.png' \
  'down' 'shot:23_picmode_down7.png' \
  'down' 'shot:24_picmode_down8.png'
```
- Exit code `0`, visually verified screenshots:
  - `20_picmode_1.png`: `i-Enhance`, `Vivid`, `Natural` (selected, with sub-menu `>`), `Muted`, `Portrait`, `Monochrome`, `Custom`.
  - `21_picmode_down5.png`: `e-Portrait`, `Color Creator`, `ART 1 I Pop Art I`, `ART 1 II Pop Art II`, `ART 2 Soft Focus`, `ART 3 I Pale&Light Color I`, `ART 3 II Pale&Light Color II`.
  - `22_picmode_down6.png`: `Color Creator` highlighted (notice: no `>` sub-menu indicator in the Picture Mode list).
  - `24_picmode_down8.png`: `Pop Art II` highlighted.

### 4. `MENU` → `Setup → Firmware`
```sh
node refs/om-emu/emu/bin/session.mjs --model E140 --out /tmp/e140_baseline \
  'menu' 'down' 'down' 'down' 'down' 'down' 'shot:30_setup_tab.png' \
  'right' 'down' 'down' 'down' 'down' 'down' 'down' 'shot:33_fw_row.png' 'ok' 'shot:34_fw_screen.png'
```
- Exit code `0`, visually verified screenshots:
  - `30_setup_tab.png`: `Setup Menu` (`Card Setup`, Date/Time, Language, Monitor Adjust, `Rec View`, `Wi-Fi/Bluetooth Settings`, `Firmware`).
  - `33_fw_row.png`: `Firmware` highlighted.
  - `34_fw_screen.png`: `Firmware` screen renders `Body : 0.0` (important `om-emu` quirk: Safety Step 3 text verification should either patch the static string / format label or inspect the rendered buffer/string table accordingly, since `0.0` comes from the stand-in flash version read).

### 5. `Color Creator` Selection in Live Control
```sh
node refs/om-emu/emu/bin/session.mjs --model E140 --out /tmp/e140_baseline \
  'menu' 'ok' 'down' 'ok' 'down' 'down' 'down' 'down' 'down' 'down' 'ok' 'menu' \
  'wait:300' 'ok' 'wait:400' 'shot:45_scp_with_cc.png'
```
- Exit code `0`; `45_scp_with_cc.png` confirms the `Color Creator` icon appears at the top of the right-hand Live Control bar after selection.

---

## Relevant `om-emu` Observations for Phases 1–3
1. `--nvram off` is the default in `session.mjs` (fresh camera state each run unless `--nvram FILE` is provided).
2. `01_boot.png` on a blank camera shows the orange clock icon (`Y/M/D`), which dismisses cleanly on `s1`, `menu`, or `ok`.
3. `Setup Menu` → `Firmware` displays `Body : 0.0` in `om-emu` because the SCPU/flash version stand-in is zeroed; when designing Safety Step 3 (`safety_step3_text`), verify where the `Body` / version format string sits in `E140` (`0x100` vs `0x101`) so the modified label renders visibly in `om-emu` too.
4. `Color Creator` is present natively in `E140` Picture Mode and Live Control.
