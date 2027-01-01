# Install Caduceus on the OM-D E-M10 Mark IV (`E140`)

> **Read this whole page before flashing.** This is an unofficial firmware modification. A failed flash can
> leave the camera unusable; recovery is proven on this body but is not guaranteed. You flash at your own risk.
>
> These steps are for **`v0.5.3`**. What was tested on a real camera, and when:
> [`v0.5.3_test2.md`](../port/docs/v0.5.3_test2.md), and for earlier versions
> [`phase4_hardware.md`](../port/docs/test_logs/phase4_hardware.md).

## In a web browser (nothing to install)

<https://hessius.github.io/Caduceus-EM10IV/> builds the same files as the installer below, from your own copy of
the official firmware. The build runs on your computer and the file is not uploaded. Download the zip, unzip it
and continue with §3–§4. To get the firmware file, see [below](#get-and-verify-the-stock-firmware).

## Easiest: the installer

Double-click the launcher for your system, or run it from a terminal:

- macOS: **`Build Caduceus (Mac).command`**
- Windows: **`Build Caduceus (Windows).bat`**
- Linux: **`./build-caduceus-linux.sh`**

It needs only Python 3.9 or newer (no venv, pip, `numpy` or internet). It finds and verifies the official stock
firmware (in `firmware/stock/`, your Downloads folder, or `--stock PATH`), asks about the optional features
(press Enter to keep the release's choice), and writes a ready-to-copy **`SD card files/`** folder:

```
SD card files/
├── DCOLYMP/E1409999.BIN
├── restore/E1409999.BIN
├── EM10MOD/LOOKS.BIN
├── BUILD_INFO.txt
├── README.txt
└── SHA256SUMS.txt
```

It does **not** flash the camera. Continue with §3–§4.

With every answer left at its default, the files are byte-identical to Option A below. Every option combination
is stored with the release, so options need no extra tools either. From a terminal, pass the options as flags
instead of answering questions, e.g. `./build-caduceus-linux.sh --movie-4k-150` (add `--yes` to skip the
confirmation). `BUILD_INFO.txt` lists what was built.

## Features and options

| Feature | What it does | Status | Install script (`caduceus_install.py`) | Double-click installer |
|---|---|---|---|---|
| Film looks in the Art menu | 31 looks, each under its own name, replace the Art Filters. | Always on (can't be turned off) | — | — |
| Fine-tuning in the Art menu & Super Control Panel | Every Film Sim setting (grain, halation, halo color, glow, shadow/highlight tints, sharpness, border) is in the ART quick-menu sidebar with live value icons, in *Picture Mode → Art Filter → right*, and the top four (**Glow**, **Border** or **Halo Color**, **Grain**, **Halation**) appear as live tiles in the LV Super Control Panel (P/A/S/M). Art menu only. | Always on, except that builds without photo borders have a shorter ART sidebar ([#150](https://github.com/hessius/Caduceus-EM10IV/issues/150)) | — | — |
| Sharpness Off and the ART Sharpness row | Photos taken with a look in the Art menu get no in-camera sharpening. The Sharpness row in the same menu sets Off, Low, Med or the camera's own. | Always on (can't be turned off; choose **Camera** in the row for normal sharpening) | — | — |
| Color Creator looks | The colour-only way to use each look: the Hue wheel picks the look (`Color: <name>` in the Picture Mode list, `C:<name>` in the Super Control Panel), Vividness/Highlight/Shadow adjust it, and the camera's own Sharpness applies. No grain or glow. | On by default | `--art-only` turns it off (Color Creator stays stock) | Answer **n** to "Color Creator looks" |
| EXIF look name | Writes the active look's name to `ImageDescription` (`0x010E`) and `Caduceus <name>` to `UserComment` (`0x9286`) on both JPEG and ORF files (ART and Color Creator). Unassigned slots and stock modes stay untouched. | Always on (can't be turned off in installer; `--no-exif-name` from source) | — | — |
| 9-hour video limit (v0.5.1) | Raises the 29-minute / 2-hour movie recording caps to 9 hours; the time shown on screen follows. Not yet tested on a camera past 30 minutes. 4 GB file split, battery and heat limits stay stock. | Always on (can't be turned off in installer; `--no-rec-limit` from source) | — | — |
| `_` in Edit Filename (v0.5.1) | The file-name character picker offers `_` after `Z`. | Always on (can't be turned off in installer; `--no-filename-us` from source) | — | — |
| Noise Filter per look (v0.5.1) | A **Noise Filter** row in the Art menu: the look's own value, Off, Low, Std or the camera's setting. Photos with Art menu looks only. | Always on (can't be turned off in installer; `--no-nf-look` from source) | — | — |
| Hidden camera settings (v0.5.1) | **Focus Ring** and **Lens Info Settings** in Custom Menu A, **EV Step** in Custom Menu D1, and the full three-row **Peaking** page. | Always on (can't be turned off in installer; `--no-focus-ring`, `--no-lens-info`, `--no-ev-iso-step`, `--no-peaking-page` from source) | — | — |
| Your own looks from the SD card | Loads `EM10MOD/LOOKS.BIN` (the starter pack, or your [Control Panel](https://cakelesscoder.github.io/caduceus-ep7/) export) at start-up. Without the file the camera behaves as stock. | Always on (can't be turned off) | — | — |
| Lowest shutter speed for Auto ISO | A Custom Menu D1 row under ISO-Auto Set keeps P and A modes at or above the speed you set, raising ISO first. **Auto** = stock. | Always on (can't be turned off; leave it on **Auto** for stock behaviour) | — | — |
| Rear screen colour | Corrects a slight magenta cast on the rear display. Photos are unaffected. | Always on (can't be turned off) | — | — |
| Upright vertical videos | Movies started with the camera on its side or upside down play the right way up on computers and phones. | On by default | `--no-video-rot` turns it off | Answer **n** to "Upright vertical videos" |
| Video at full frame rate with a look | Without this, some looks recorded 4K 30p at 10 frames per second or less. | Always on (can't be turned off) | — | — |
| Grain, halation and glow in photos only | Videos get the look's colours and tones, but not these effects, which the camera can't apply at full frame rate. | Always on (can't be turned off) | — | — |
| Photo borders | A **Border** row in the Art menu adds a white or black frame to the JPEG, in five widths. The camera setting starts at Off. RAW, video and Color Creator photos get no border. | On by default | `--no-border` turns it off | Answer **n** to "Photo borders" |
| Crash logger | After a crash, saves `EM10MOD/CRASH.BIN` at the next start, to help find the cause. Writes nothing otherwise. | On by default | `--no-crash-log` turns it off | — |
| XPan and 21:9 | Two extra photo formats: 65:24 (5184×1920) and 21:9 (5184×2224), with matching live view. | On by default | `--no-xpan` turns it off | Answer **n** to "XPan (65:24) and 21:9" |
| Log video | In movie mode, Picture Mode **Muted** records a flat picture for colour grading. Muted photos are not affected. | On by default | `--no-movie-log` turns it off | Answer **n** to "Log video" |
| 4K at 150 Mbit/s | Records 4K movies at 150 Mbit/s instead of 100. Needs a V30 card. | Off by default | `--movie-4k-150` turns it on | Answer **y** to "4K movies at 150 Mbit/s" |
| IR swap | Swaps red and blue, for **infrared-converted cameras only**. On a normal camera, colours come out wrong. | Off by default | `--ir-swap` turns it on | Answer **y** to "IR swap" |
| Panasonic/Leica aperture ring | The aperture ring on these lenses sets the aperture in A and M modes. `camera-tested` only with the DJI 15 mm (contributor reports on [#127](https://github.com/hessius/Caduceus-EM10IV/issues/127)); other lenses are untested. | On by default from v0.5.2 (off in v0.5.0/v0.5.1 recipes) | `--no-panapring` turns it off | Answer **n** to "Panasonic/Leica lens aperture ring" |
| Bloom preview in live view (after v0.5.2-rc1) | Shows a look's Bloom glow in the photo live view too. Live view then runs at 30 instead of 60 frames per second, the same as Olympus's own Soft Focus filter. Photos get the glow either way. `emulator-only` ([#166](https://github.com/hessius/Caduceus-EM10IV/issues/166)). | On by default | `--no-lv-bloom` turns it off | Answer **n** to "Bloom preview" |
| Delete default | Deleting a single picture opens the prompt with **Yes** selected. All Erase, Format and reset prompts still start on No. `emulator-only`. | On by default from v0.5.2 | `--no-del-yes` (build option) | Not asked |
| Shutter records video | In **Video mode** the shutter button starts and stops recording; the **REC button then does nothing in Video mode**. REC in P/A/S/M is unchanged. `emulator-only` (not tested on a camera). | On by default from v0.5.2 | `--no-movie-s2` (build option) | Not asked |
| High Res Shot and Live ND (v0.5.3) | Shooting Menu 1. **High Res Shot:** an 80 MP raw file from a tripod; macOS can't show it, use OM Workspace. **Live ND Shooting:** 2, 4 or 8 exposures averaged into one 20 MP raw file, in S and M only. Wait until the card light is off before the next shot. `camera-tested` | Always there, both start at Off | — | — |
| Pro Capture (v0.5.3) | Drive modes Pro CapH and Pro CapL save pictures from just before the full press. `camera-tested` | Always there, used only when chosen | — | — |
| AF area Small, Preset MF, Custom Menu A2 (v0.5.3) | A smaller AF area, a saved manual focus distance as AF mode, and a menu page with more AF/MF settings. `camera-tested`, but not every setting on the new page was checked. | Always there, used only when chosen | — | — |
| Charging while on (v0.5.3, experimental) | Charges in live view from a **USB wall adapter**, up to 2 hours per plug-in. **Never use a computer, hub or power bank.** `camera-tested` (one 2-hour run) | Off until the empty files `EM10MOD/USBLIVE.ON` and `EM10MOD/USBCHG.ON` are on the card | — | — |
| Firmware name | *Setup → Firmware* reads **Caduceus 0.5.3**, so you can tell the mod is installed. | Always on (can't be turned off) | — | — |

RAW files are never changed by any of these.

## 0. Check your camera

- Camera: **Olympus OM-D E-M10 Mark IV**, model code **`E140`**.
- Firmware: **v1.1** — check *Setup → Firmware*. If you are on v1.0, update to official v1.1 first.
- **Do not** use a build for any other body (E-P7 `E142`, OM-3 `E147`, E-M1 II `E125`, OM-5 `E144`, …).

## 1. Prepare

You need:

- A **fully charged battery** (100%).
- A **camera-formatted SD card**.
- A second SD card (or folder) prepared as a **dedicated Stock Restore card** — label it.
- A computer with **Python 3.9+** (`numpy` is optional and only makes the build faster).
- The official **E-M10 IV v1.1** firmware file (see below).

### Get and verify the stock firmware

OM System offers no direct `.BIN` download. Use the command in the [README](../README.md#2-download-the-official-firmware),
then verify the file:

```bash
shasum -a 256 OLY_E_140_1100_0000_0000.BIN
# 73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd
```

Place it exactly here (the file name and hash are checked by the builder):

```
firmware/stock/OLY_E_140_1100_0000_0000.BIN
```

The firmware is not distributed with this project.

## 2. Build the update file

### Option A — reproducible release edits (recommended, no toolchain)

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.5.3/edits.json \
  --dist dist/v0.5.3
```

This applies the reviewed, committed patch set to your stock file. It does **not** need a C compiler or an
MN10300 assembler.

### Option B — build from the patch sources

This also needs GNU binutils for `mn10300-elf` (`as`, `ld`, `objcopy`, `objdump`, `nm`).
A helper script is provided:

```bash
bash port/scripts/setup_toolchain.sh        # builds binutils 2.42 under ~/ep7fw-toolchains
python3 port/scripts/build_em10iv.py --release v0.5.3 --film-entry full-ux --fw-version 0.5.3 --sharp-off --ir-swap --ae-bkt --iso-floor --tl-looks --art-types --mix-scale --mix-scale2 --myset-recall --myset-save --myset-menu --play-name --movie-s2-tolerant --movie-s2-focus --boot-look --scp-toggle --scp-button --boot-refresh --lens-corr --screenshot --small-target --pro-capture --menu-a2 --high-res --usb-live --usb-charge-on
```

Vertical-video rotation, photo borders, the crash logger, EXIF look names, XPan and 21:9, and Log video are included by default; add `--no-video-rot`,
`--no-border`, `--no-crash-log`, `--no-exif-name`, `--no-xpan`, `--no-movie-log`, `--no-rec-limit`, `--no-filename-us`, `--no-focus-ring`, `--no-lens-info`, `--no-ev-iso-step`, `--no-peaking-page`, `--no-nf-look`, `--no-panapring` or `--no-lv-bloom` to leave one out. Opt in with `--movie-4k-150` or `--ir-swap`. Use `--film-entry full-art` for an Art-menu-only build. The release also writes
`variants.json` (every option combination); apply one with `--from-edits … --variant full-art:video_rot`.

### Output

```
dist/v0.5.3/
├── DCOLYMP/E1409999.BIN   patched update      -> SD card
├── restore/E1409999.BIN   stock 1.1 main       -> keep on the computer
├── EM10MOD/LOOKS.BIN      starter look pack (or your Control Panel export) -> SD card
├── README.txt
└── SHA256SUMS.txt
```

`DCOLYMP/E1409999.BIN` is `26,214,400` bytes (a single patched `0x100` component). Compare the hashes with
`SHA256SUMS.txt` before copying anything.

## 3. Copy to the SD card

Put the camera's SD card in the computer and copy the **`DCOLYMP`** and **`EM10MOD`** folders to the **top
level** of the card (next to `DCIM/`):

```
SD/
├── DCIM/
├── DCOLYMP/
│   └── E1409999.BIN
└── EM10MOD/
    └── LOOKS.BIN
```

Eject the card properly.

## 4. Flash

> Pre-flight: battery **100%**; Stock Restore card prepared; camera **off**; do not touch the card or battery
> door while the LED is solid.

1. Insert the card. Camera **off**.
2. Hold **OK** and switch the camera **on**. Keep holding OK until the status light comes on.
3. The light stays **solid** while the update is written. **Do not power off, open the battery door, or remove
   the card.**
4. When the light **blinks steadily (~2 Hz)**, the update is finished. Power the camera off, then on normally.
5. Check *Setup → Firmware*: it should show **`Caduceus`** and **`0.5.3`**.
6. On the computer, **delete `DCOLYMP/E1409999.BIN`** from the shooting card. Keep `EM10MOD/`.

**If the light blinks fast immediately** (no solid phase), the camera rejected the file and nothing was
written. Rebuild, re-copy, and try again.

## 5. Use it

- **ART Filter:** *Picture Mode → Art Filter → ART1..ART16* (I/II/III variations). Look names replace stock
  filter names. On the **ART** dial position, the quick-menu sidebar lists all Film Sim settings with live value
  icons. In P/A/S/M with **LV-SCP** enabled, the four tiles below the Film Sim badge control **Glow** (`Gl:*`),
  **Border** (`Bd:*`, or Halo Color `HC:*` in `--no-border` builds), **Grain** (`Gr:*`), and **Halation** (`Ha:*`)
  via the sub-dial or OK popup.
- **Color Creator:** *Picture Mode → Color Creator* (shown as `Color: <name>` in the Picture Mode list and
  `C:<name>` in LV-SCP), turn the **Hue** wheel to pick a look (colour only; see the README's *Using it*). Builds
  made with `--art-only` leave Color Creator stock.
- **EXIF look name:** photos shot with an active ART or Color Creator look automatically record the look name in
  `ImageDescription` and `Caduceus <name>` in `UserComment` on both JPEG and ORF files.
- **Vertical video:** a clip started with the camera on its side is tagged with its rotation (±90°, or 180°
  upside down), so it plays upright on computers and phones. The orientation at the start of the clip is kept.
- **Photo borders:** *Picture Mode → Art Filter → (a look) → right → Border*, or go down to **Border** in the menu on the
  ART dial position. One setting for all looks. That menu also has Glow, the shadow and highlight tints, and Sharpness.
- **XPan and 21:9:** choose the format under *Image Aspect* in the Super Control Panel or the quick menu.
- **Log video:** movie mode, *Picture Mode → Muted*. The screen shows the flat picture too. Clips may
  come out bright; if so, try -1 to -2 exposure compensation.
- Looks auto-load on boot. Without `LOOKS.BIN`, the camera behaves as stock.
- The build includes a 32-look starter pack (31 are reachable on the ART slots). For your own looks, open the
  [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/), export a pack (choose the E-M10 IV
  target) and replace `EM10MOD/LOOKS.BIN`.

See [`LOOKS.md`](LOOKS.md) for slot mapping, share codes, and diagnostics.

## 6. Restore to stock / uninstall

1. Copy `restore/E1409999.BIN` to the card as `DCOLYMP/E1409999.BIN` (replace the patched file).
2. Flash exactly as in step 4.
3. *Setup → Firmware* returns to **`1.1`**. This restores the official v1.1 `0x100` component; the release
touches no other component.
4. Delete `DCOLYMP/E1409999.BIN` from the card and remove `EM10MOD/` if you no longer want looks.

Keep the restore file on your computer for as long as you use the modified firmware.

## 7. If something goes wrong

- **Fast blink, no write:** wrong file, corrupted copy, or wrong camera. Rebuild and re-copy.
- **Camera does not boot normally:** remove the battery, wait, reinsert; put the **Stock Restore** card in and
  flash with **OK + Power**. This is the proven recovery path.
- **Looks do not appear:** check `EM10MOD/LOOKS.BIN` exists, is a valid Control Panel export, and matches the
  camera/firmware. Add an empty `EM10MOD/DEBUG.TXT`, take one shot, and read `EM10MOD/CADLOG.TXT`.

More: [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md).

## Known limitations

See [`RELEASE_NOTES.md`](RELEASE_NOTES.md) and [`known_issues.md`](../port/docs/known_issues.md).
