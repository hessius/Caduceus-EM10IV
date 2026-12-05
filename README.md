# Caduceus for the Olympus OM-D E-M10 Mark IV (`E140`)

Custom film-simulation firmware for the **Olympus OM-D E-M10 Mark IV** (model code `E140`, firmware **v1.1**),
based on **Caduceus for the Olympus PEN E-P7** by [cakelesscoder](https://github.com/cakelesscoder/caduceus-ep7).

> **Unofficial, experimental firmware modification.** Flashing can brick the camera or lose data. Provided
> "as is", without warranty (Apache License 2.0 §7–8). **Never flash an E-M10 IV build on another body.**
>
> **`v0.1.0` is camera-tested (`camera-tested` PASS, 2026-12-04):** Gate A (ART), Gate B (Color Creator,
> 12-look pack) and Gate C (edge/stress, Color Creator build) passed with no crashes, freezes, or corruption.
> Evidence: [`port/docs/test_logs/phase4_hardware.md`](port/docs/test_logs/phase4_hardware.md). Read
> [`docs/INSTALL.md`](docs/INSTALL.md) before flashing.

## Release status

- **Current release:** `v0.1.0` (firmware screen `Caduceus 0.1`, `camera-tested`).
- **Builds:** the `v0.1.0` release ships two mutually exclusive images — **ART Filter** (default) and
  **Color Creator** (`--ux color_creator`). Development builds now support a selectable entry point with
  `--film-entry=art-mode|color-wheel|both`; the combined build is camera-tested (user report, 2026-12-05)
  but is not part of `v0.1.0` and still needs a full edge/stress gate before release
  ([#36](https://github.com/hessius/Caduceus-EM10IV/issues/36)).
- **Next:** the planned modular release line adds one build with a selectable film-simulation entry point
  (**ART Filter**, **Color Creator**, or **both**), the camera-tested per-look base curve and LCD tint,
  more photography and video features, and a public-beta installer. IR R↔B swap remains opt-in for
  IR-converted bodies and is still `emulator-only`.
- **Tracking:** the full plan lives in the
  [roadmap tracker #35](https://github.com/hessius/Caduceus-EM10IV/issues/35) and its child issues.

---

## What it does

- **Film simulations in the ART Filter menu** (31 slots: ART1..ART16 with I/II/III variations) with the look
  name shown in the camera UI.
- **Film simulations in Color Creator** (Hue selects a look from `LOOKS.BIN`). The separate
  `--ux color_creator` build is camera-tested with **12-look** and **31-look** packs (the 31-look test used
  the latest Color Creator build, 2026-12-04); the 32-look pack is emulator-verified. It is **not** part of
  the default `v0.1.0` ART artifact.
- Reads the shared **Caduceus `LOOKS.BIN` v3/v4** file from `EM10MOD/` on the SD card — the same format and
  `pk1_` share codes as the [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/).
  An E140 export target is included in `port/control_panel/` (upstream PR pending
  [#25](https://github.com/hessius/Caduceus-EM10IV/issues/25)).
- Applies the look's **12-sector HSL**, **v4 colour matrix** and **Blacks/Whites tone LUT** to the JPEG
  pipeline; the RAW `.ORF` is left untouched.
- Fixes the Color Creator **white-balance tint** for active looks (neutral-WB fix).
- **Auto-loads `LOOKS.BIN` on boot**; missing or corrupt files fall back silently to 100% stock behaviour.
- Optional **`DEBUG.TXT` → `CADLOG.TXT`** diagnostic log on the card (zero writes when absent).
- Includes a **stock restore** file for the official v1.1 `0x100` component (the only component the release modifies).

## Supported hardware

| Camera | Model | Firmware | Status |
|---|---|---|---|
| Olympus OM-D E-M10 Mark IV | `E140` (`0x1400`) | **v1.1 only** (`OLY_E_140_1100_0000_0000.BIN`) | `camera-tested` (Phase 4 ladder, ART 31-slot, Color Creator 4-look MVP, 12/31-look packs, combined `both` build) |

Do **not** flash on the E-M10 Mark I/II/III, E-P7, OM-3, OM-5, E-M1 II, or any other body. Addresses are
verified only for `E140` v1.1.

---

## Quick start

### 1. Get the stock firmware

Download the official **E-M10 Mark IV firmware v1.1** (`OLY_E_140_1100_0000_0000.BIN`,
`111,017,984` bytes, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd`)
from OM System's firmware update page and place it at:

```
firmware/stock/OLY_E_140_1100_0000_0000.BIN
```

The builder verifies the exact size and SHA-256 and refuses any other file. The firmware is **not** included
in this repository or its releases.

### 2. Build the update on your computer

Requires **Python 3.10+** with `numpy` (`python3 -m pip install numpy`).

**Turnkey (no CLI):** double-click `Build Caduceus (Mac).command` (macOS), `Build Caduceus (Windows).bat`
(Windows), or run `./build-caduceus-linux.sh` (Linux). The installer asks for the film-simulation entry point
and writes a ready-to-copy `SD card files/` folder.

**Recommended CLI (no compiler/toolchain needed):**

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.1.0/edits.json \
  --gate-b --dist dist/v0.1.0
```

**From source** (also needs GNU binutils for MN10300 — see [`docs/INSTALL.md`](docs/INSTALL.md)):

```bash
python3 port/scripts/build_em10iv.py --release v0.1.0 --ux art_filter --gate-b
```

`--gate-b` is a deliberate **release-safety interlock**, not a per-build hardware certification: the builder
refuses to write a card-flashable `DCOLYMP/E1409999.BIN` unless the flag is present. The `v0.1.0` release
already completed its hardware gate ([#27](https://github.com/hessius/Caduceus-EM10IV/issues/27)); passing the
flag is an explicit "I intend to flash this" acknowledgement.

Either command produces:

```
dist/v0.1.0/
├── DCOLYMP/E1409999.BIN   patched firmware update   -> copy to the SD card
├── restore/E1409999.BIN   stock v1.1 main component -> keep on the computer (undo)
├── EM10MOD/LOOKS.BIN      4-look diagnostic sample -> replace with a Control Panel export
├── README.txt
└── SHA256SUMS.txt
```

> **The `LOOKS.BIN` in the build is a four-look diagnostic sample** (`Portra Warm`, `Velvia Pop`,
> `Classic Chrome`, `Diag Shift`). It proves SD loading and the colour pipeline work; it is **not** a curated
> film pack. For real looks, export a pack from the live Control Panel — see
> [Get film looks](#get-film-looks).

Use `--ux color_creator` instead of `art_filter` to build the Color Creator UX (source builds only; the
committed `v0.1.0` release edits target ART Filter, so Color Creator is **not** in the `v0.1.0` artifact).

### 3. Flash

1. Battery **100%**. Camera **off**.
2. Copy `DCOLYMP/` and `EM10MOD/` to the **root** of a camera-formatted SD card (next to `DCIM/`).
3. Hold **OK** and switch the camera on. Keep holding until the status light comes on.
4. **Solid** light = writing. Never power off, open the battery door, or remove the card.
5. **Steady blink (~2 Hz)** = finished. Power off, then on.
6. Delete `DCOLYMP/E1409999.BIN` from the shooting card after the flash.

*Setup → Firmware* should show **`Caduceus`** and version **`0.1`**.

### 4. Restore to stock

Copy `restore/E1409999.BIN` to `DCOLYMP/E1409999.BIN` on the card and flash exactly as above. It is the
unmodified official v1.1 `0x100` component (the release touches no other component).

Full details, pre-flight checklist, and failure modes: [`docs/INSTALL.md`](docs/INSTALL.md).
Looks, slot mapping, and Control Panel: [`docs/LOOKS.md`](docs/LOOKS.md).
Problems: [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md).

---

## Get film looks

The release build writes a **four-look diagnostic sample** to `dist/<version>/EM10MOD/LOOKS.BIN`
(`Portra Warm`, `Velvia Pop`, `Classic Chrome`, `Diag Shift`). It is there to prove the SD loader and colour
pipeline work — replace it before real shooting.

1. Open the live **[Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/)**.
2. Pick/tweak looks, or paste a `pk1_` share code.
3. Export `LOOKS.BIN`. Until the E-M10 IV target lands upstream, choose the **E-P7** target.
4. Replace `dist/<version>/EM10MOD/LOOKS.BIN`, or copy the export directly to `EM10MOD/LOOKS.BIN` on the
   card. The E-P7 export is byte-identical; only the folder name changes (`EP7MOD/` → `EM10MOD/`).
5. Reboot the camera; looks auto-load on boot.

The E140 export target is implemented in [`port/control_panel/`](port/control_panel/README.md) but is still
an upstream PR ([#25](https://github.com/hessius/Caduceus-EM10IV/issues/25)). Until it lands, the E-P7 export
is the supported path. See [`docs/LOOKS.md`](docs/LOOKS.md) for slot mapping, share codes, and diagnostics.

---

## Using film looks

Copy your exported `EM10MOD/LOOKS.BIN` to the card root. Every look record can carry:

- 12-sector hue / lightness / saturation,
- Blacks/Whites tone,
- `v4` colour matrix. The optional base-curve field is carried in the format but is **not applied** on this
  port yet; parity work is tracked in [#37](https://github.com/hessius/Caduceus-EM10IV/issues/37).

**ART Filter UX:** Picture Mode → Art Filter → *ART1..ART16* (variations I/II/III fill 31 slots). The look
name replaces the stock filter name; unassigned slots keep the stock ART effect.

**Color Creator UX (only in the `--ux color_creator` build):** Picture Mode → Color Creator. Turn the Hue wheel:
`0 .. min(n,30)-1` applies `LOOKS.BIN` looks by index. Hue values at or above the number of looks keep
**stock** Color Creator behaviour (they are not clamped to the last look).

Without a `LOOKS.BIN`, the camera behaves as stock. Looks are re-read on every boot; no manual half-press is
required in `v0.1.0`.

---

## Verification status

`AGENTS.md` Rule 12 requires every claim to be labeled:

| Area | Label | Evidence |
|---|---|---|
| Stock v1.1 update + `OK + Power` restore round-trip | `camera-tested` | Phase 4, #10 |
| Harmless text/data/no-op safety steps | `camera-tested` | Phase 4, #11 |
| Film simulations, 4-look Color Creator MVP | `camera-tested` | Phase 4, #12 |
| 31-slot ART Filter UX + names/initials | `camera-tested` — release build `4342ea…` (Gate A) and earlier #20 build `34ea206e…` | #20, #27 |
| Color Creator 12-look pack | `camera-tested` — camera-tested build `9929af…` (Gate B) | #22, #27 |
| ART 31-look pack | `camera-tested` — ART implementation (earlier build, not the final `v0.1.0` artifact) | #14 |
| Color Creator 31-look pack | `camera-tested` — latest Color Creator build, 2026-12-04 | #22, #27 |
| Color Creator 32-look pack | `emulator-only` | #22 |
| Combined ART + Color Creator (`--film-entry=both`) | `camera-tested` — user report, 2026-12-05 | #36, #50 |
| Numbered ART live-view thumbnails (`0x102`) | `emulator-only` — **not in v0.1.0** | #20 |
| Current `v0.1.0` release artifact | `camera-tested` (Gate A; Gate C on the CC build) | #27 |

The release build is **0x100-only**; it does not touch ART thumbnails (`0x102`) until that path is
camera-tested.

**One build or two?** `v0.1.0` ships two mutually exclusive builds: the default ART build and a separate
`--ux color_creator` build. Development builds now support a selectable entry point through
`--film-entry=art-mode|color-wheel|both` ([#36](https://github.com/hessius/Caduceus-EM10IV/issues/36)).
The combined build has a user-reported `camera-tested` functional pass (2026-12-05) but is not part of
`v0.1.0` and still needs a full edge/stress gate before release.

---

## Roadmap

The next stage is tracked in GitHub. The coordinating issue is
[**#35 — E-M10 Mark IV (E140) Modular Feature Expansion & Public Release Tracker**](https://github.com/hessius/Caduceus-EM10IV/issues/35);
it links every child issue, acceptance criteria, and the current space/RAM budget.

| Stage | What it means for users | Tracking |
|---|---|---|
| Modular entry points | One firmware with **ART Filter**, **Color Creator**, or **both** | [#36](https://github.com/hessius/Caduceus-EM10IV/issues/36) |
| Extended look effects | Split toning, base curves, grain/bloom/clarity/halation, LCD colour fix | [#37](https://github.com/hessius/Caduceus-EM10IV/issues/37) |
| Inherited photography features | `Lowest S/S`, shading/sharpness off, XPan 65:24 / 21:9 | [#38](https://github.com/hessius/Caduceus-EM10IV/issues/38) |
| More photography & video | Panasonic aperture ring, hybrid shutter, IR swap, Log/Flat, 4K bitrates, vertical video, Clean HDMI | [#39](https://github.com/hessius/Caduceus-EM10IV/issues/39) |
| Public beta & installer | Double-click installer, entry-point picker, firmware fetch/verify, public docs, feedback workflow | [#40](https://github.com/hessius/Caduceus-EM10IV/issues/40) |

Tier 2 is executed one feature at a time, in this order:
[button/dial customization (#41)](https://github.com/hessius/Caduceus-EM10IV/issues/41),
[quality-of-life tweaks (#42)](https://github.com/hessius/Caduceus-EM10IV/issues/42),
[bracketing drive modes (#43)](https://github.com/hessius/Caduceus-EM10IV/issues/43),
[RAW Data Edit (#44)](https://github.com/hessius/Caduceus-EM10IV/issues/44),
[Live ND (#45)](https://github.com/hessius/Caduceus-EM10IV/issues/45),
[MySets / quick profiles (#46)](https://github.com/hessius/Caduceus-EM10IV/issues/46).

These are plans, not shipped features. Every item still has to pass `om-emu`, a binary/section audit, and a
real-camera gate before it is described as camera-tested.

### Hardware limits (not planned)

- **PDAF & AI subject tracking** — the E-M10 IV sensor is CDAF-only and TruePic VIII has no PDAF pixels or
  TruePic X NPU, so phase-detect/AI tracking cannot be added by patching.
- **Handheld High Res Shot (HHHR)** — requires more RAM and a secondary ARM coprocessor that the E-M10 IV
  does not have.
- **USB charging during operation / native USB UVC webcam** — the USB power circuit only charges while the
  camera is off, and TruePic VIII has no UVC stack. Clean HDMI is the planned alternative (#39); use a
  BLS-50 dummy battery and an HDMI-to-USB capture dongle for long calls.

---

## Repository layout

```
AGENTS.md                 hard safety rules (read before contributing)
PROJECT_PLAN.md           original phased execution plan (read-only)
Build Caduceus (Mac).command / Build Caduceus (Windows).bat / build-caduceus-linux.sh
                          turnkey installer launchers
port/scripts/caduceus_install.py
                          installer: verify stock, choose entry point, write SD card files
port/config/              E140 target definitions (sections, hooks, RAM slots)
port/patches/             modular MN10300 patch builders
port/control_panel/       E140 Control Panel export target + validation
port/scripts/             builder, section/signature audits, om-emu harness
port/releases/v0.1.0/     committed, reproducible release edits.json
port/docs/                space audit, address map, architecture, test logs
docs/                     public install / looks / troubleshooting / release notes
firmware/                 local stock input + build outputs (git-ignored)
refs/                     read-only upstream references (git-ignored)
```

## Building / testing from source

- Full emulator regression: `node port/scripts/test_em10iv_emu.mjs`
  (writes `port/docs/test_logs/phase3_regression.md`; needs `refs/om-emu` and the MN10300 toolchain).
- All development targets + binary audit: `python3 port/scripts/build_em10iv.py --package-all`.
- Release build: see above.
- Modular entry-point builds (emulator-only): `python3 port/scripts/build_em10iv.py --film-entry=art-mode
  --emit-edits /tmp/art.json` (or `color-wheel` / `both`).
- Architecture, verified addresses, and space audit: [`port/docs/architecture.md`](port/docs/architecture.md),
  [`port/docs/address_map.md`](port/docs/address_map.md), [`port/docs/space_audit.md`](port/docs/space_audit.md).
- Current roadmap and workstreams: the [tracker #35](https://github.com/hessius/Caduceus-EM10IV/issues/35).

---

## Safety rules (summary)

1. **Section tails only** — no injected byte may land in an inter-section gap.
2. **Never touch** the bootloader, updater, early reset vectors, or the `OK + Power` recovery path.
3. **Emulator first** — every patch passes `om-emu` before a flashable build is produced.
4. **Verify before flashing** — battery 100%, dedicated Stock Restore card, never remove the card while the
   LED is solid.
5. **No firmware redistribution** — builds are made locally from each user's official stock file.
6. **CI binary guard** — every pull request is scanned for firmware, ROM, RAW, and large opaque artifacts.

The full rules and the hardware safety ladder are in [`AGENTS.md`](AGENTS.md).

---

## Attribution & license

Based on Caduceus for the Olympus PEN E-P7 by **cakelesscoder**
([github.com/cakelesscoder/caduceus-ep7](https://github.com/cakelesscoder/caduceus-ep7)), with research and
tooling from `flatpanda/om-emu`, `emudojo/caduceus` (E-M1 II), `androidfanman/caduceus-om3`, and
`tadejs/caduceus-om5`.

Caduceus patch code, tools and docs are released under the [Apache License 2.0](LICENSE). The Olympus
firmware itself is © OM Digital Solutions and is **not** distributed here. See [NOTICE](NOTICE).
