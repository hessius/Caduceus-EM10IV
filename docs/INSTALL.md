# Install Caduceus on the OM-D E-M10 Mark IV (`E140`)

> **Read this whole page before flashing.** This is an unofficial firmware modification. A failed flash can
> leave the camera unusable; recovery is proven on this body but is not guaranteed. You flash at your own risk.
>
> **`v0.4.1`** = the camera-tested `v0.4.0` (§12) + vertical-video rotation, with no other edit changed.
> Rotation is `camera-tested` in `v0.4.1-test-all` (2026-12-13, §15); the exact `v0.4.1` file awaits its own
> smoke test. Evidence: `port/docs/test_logs/phase4_hardware.md`.

## Easiest: the installer

Double-click the launcher for your system, or run it from a terminal:

- macOS: **`Build Caduceus (Mac).command`**
- Windows: **`Build Caduceus (Windows).bat`**
- Linux: **`./build-caduceus-linux.sh`**

On first run it sets up Python (a `.venv` folder with `numpy`). It finds and verifies the official stock
firmware (in `firmware/stock/`, your Downloads folder, or `--stock PATH`), then builds the published release,
byte-identical to Option A below, into a ready-to-copy **`SD card files/`** folder:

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

**Options** (terminal only, e.g. `./build-caduceus-linux.sh --movie-4k-150`). These change the firmware, so they
are built from the patch sources and need the MN10300 toolchain (Option B); without it the installer says so and
stops.

| Option | What it does |
|---|---|
| `--ir-swap` | Swaps red and blue, for **infrared-converted bodies only**. Do not use it on a normal camera. |
| `--movie-4k-150` | Records 4K at 150 Mbit/s instead of 100. Needs a V30 card. |
| `--no-video-rot` | Leaves out vertical-video rotation (the build then equals `v0.4.0`). |

`--ir-swap --movie-4k-150` gives the same firmware as the camera-tested `v0.4.1-test-all` (§15).

## 0. Check your camera

- Camera: **Olympus OM-D E-M10 Mark IV**, model code **`E140`**.
- Firmware: **v1.1** — check *Setup → Firmware*. If you are on v1.0, update to official v1.1 first.
- **Do not** use a build for any other body (E-P7 `E142`, OM-3 `E147`, E-M1 II `E125`, OM-5 `E144`, …).

## 1. Prepare

You need:

- A **fully charged battery** (100%).
- A **camera-formatted SD card**.
- A second SD card (or folder) prepared as a **dedicated Stock Restore card** — label it.
- A computer with **Python 3.9+** and `numpy`.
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
python3 -m pip install numpy
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.4.1/edits.json \
  --dist dist/v0.4.1
```

This applies the reviewed, committed patch set to your stock file. It does **not** need a C compiler or an
MN10300 assembler.

### Option B — build from the patch sources

This also needs GNU binutils for `mn10300-elf` (`as`, `ld`, `objcopy`, `objdump`, `nm`).
A helper script is provided:

```bash
bash port/scripts/setup_toolchain.sh        # builds binutils 2.42 under ~/ep7fw-toolchains
python3 port/scripts/build_em10iv.py --release v0.4.1 --film-entry full-art --sharp-off --fw-version 0.4
```

Vertical-video rotation is included by default; add `--no-video-rot` to leave it out, or `--ir-swap` /
`--movie-4k-150` to opt in.

### Output

```
dist/v0.4.1/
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
5. Check *Setup → Firmware*: it should show **`Caduceus`** and **`0.4`**.
6. On the computer, **delete `DCOLYMP/E1409999.BIN`** from the shooting card. Keep `EM10MOD/`.

**If the light blinks fast immediately** (no solid phase), the camera rejected the file and nothing was
written. Rebuild, re-copy, and try again.

## 5. Use it

- **ART Filter:** *Picture Mode → Art Filter → ART1..ART16* (I/II/III variations). Look names replace stock
  filter names.
- **Color Creator:** stock in `v0.4.1`.
- **Vertical video:** a clip started with the camera on its side is tagged with its rotation (±90°, or 180°
  upside down), so it plays upright on computers and phones. The orientation at the start of the clip is kept.
- Looks auto-load on boot. Without `LOOKS.BIN`, the camera behaves as stock.
- The build includes a 32-look starter pack (31 are reachable on the ART slots). For your own looks, open the
  [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/), export a pack (choose the E-P7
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
