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

**Status:** first public release (`v0.1.0`, firmware screen `Caduceus 0.1`). Two separate builds are
available — **ART Filter** (default) and **Color Creator** (`--ux color_creator`). A single build that binds
both is not yet available (issue #32).

---

## What it does

- **Film simulations in the ART Filter menu** (31 slots: ART1..ART16 with I/II/III variations) with the look
  name shown in the camera UI.
- **Film simulations in Color Creator** (Hue selects a look from `LOOKS.BIN`; 4 looks are camera-tested, up to
  30 are emulator-verified — see #22/#27). **Requires a separate `--ux color_creator` build; it is not in the
  `v0.1.0` ART release artifact.**
- Reads the shared **Caduceus `LOOKS.BIN` v3/v4** file from `EM10MOD/` on the SD card — the same format and
  `pk1_` share codes as the [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/).
- Applies the look's **12-sector HSL**, **v4 colour matrix** and **Blacks/Whites tone LUT** to the JPEG
  pipeline; the RAW `.ORF` is left untouched.
- **Auto-loads `LOOKS.BIN` on boot**; missing or corrupt files fall back silently to 100% stock behaviour.
- Optional **`DEBUG.TXT` → `CADLOG.TXT`** diagnostic log on the card (zero writes when absent).
- Includes a **stock restore** file for the official v1.1 `0x100` component (the only component the release modifies).

## Supported hardware

| Camera | Model | Firmware | Status |
|---|---|---|---|
| Olympus OM-D E-M10 Mark IV | `E140` (`0x1400`) | **v1.1 only** (`OLY_E_140_1100_0000_0000.BIN`) | `camera-tested` (Phase 4 ladder, ART 31-slot, Color Creator 4-look) |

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

**Recommended (no compiler/toolchain needed):**

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.1.0/edits.json \
  --gate-b --dist dist/v0.1.0
```

**From source** (also needs GNU binutils for MN10300 — see [`docs/INSTALL.md`](docs/INSTALL.md)):

```bash
python3 port/scripts/build_em10iv.py --release v0.1.0 --ux art_filter --gate-b
```

`--gate-b` is the explicit **HUMAN GATE B** switch: the builder refuses to emit a card-flashable
`DCOLYMP/E1409999.BIN` without it. Use it only after the hardware gate (#27) is approved.

Either command produces:

```
dist/v0.1.0/
├── DCOLYMP/E1409999.BIN   patched firmware update   -> copy to the SD card
├── restore/E1409999.BIN   stock v1.1 main component -> keep on the computer (undo)
├── EM10MOD/LOOKS.BIN      sample look pack          -> copy to the SD card
├── README.txt
└── SHA256SUMS.txt
```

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

## Using film looks

Copy `EM10MOD/LOOKS.BIN` to the card root. `LOOKS.BIN` is the canonical Caduceus v3/v4 file — export it from
the shared Control Panel and copy it to `EM10MOD/`. Every look record can carry:

- 12-sector hue / lightness / saturation,
- Blacks/Whites tone,
- `v4` colour matrix (and optional base curve).

**ART Filter UX:** Picture Mode → Art Filter → *ART1..ART16* (variations I/II/III fill 31 slots). The look
name replaces the stock filter name; unassigned slots keep the stock ART effect.

**Color Creator UX (only in the `--ux color_creator` build):** Picture Mode → Color Creator. Turn the Hue wheel: `0 .. min(n,30)-1` applies `LOOKS.BIN`
looks by index. Hue values at or above the number of looks keep **stock** Color Creator behaviour (they are
not clamped to the last look).

Without a `LOOKS.BIN`, the camera behaves as stock. Looks are re-read on every boot; no manual half-press is
required in `v0.1.0`.

---

## Verification status

`AGENTS.md` Rule 12 requires every claim to be labeled:

| Area | Label | Evidence |
|---|---|---|
| Stock v1.1 update + `OK + Power` restore round-trip | `camera-tested` | Phase 4, issues #10 |
| Harmless text/data/no-op safety steps | `camera-tested` | Phase 4, issue #11 |
| Film simulations, 4-look Color Creator MVP | `camera-tested` | Phase 4, issue #12 |
| 31-slot ART Filter UX + names/initials | `camera-tested` — release build `4342ea…` (Gate A) and earlier #20 build `34ea206e…` | #20, #27 |
| Color Creator >4 looks (12/30-look packs) | `camera-tested` — 12-look release build `9929af…` (Gate B) | #22, #27 |
| Numbered ART live-view thumbnails (`0x102`) | `emulator-only` — **not in v0.1.0** | issue #20 |
| Current `v0.1.0` release binary | `camera-tested` (Gate A; Gate C on the CC build) | issue #27 |

The release build is **0x100-only**; it does not touch ART thumbnails (`0x102`) until that path is
camera-tested.

**One build or two?** `v0.1.0` ships two mutually exclusive builds: the default ART build and a separate
`--ux color_creator` build. Enabling both in one firmware requires a combined resolver and its own hardware
test; it is tracked in issue #32.

---

## Repository layout

```
AGENTS.md                 hard safety rules (read before contributing)
PROJECT_PLAN.md           original phased execution plan (read-only)
port/config/              E140 target definitions (sections, hooks, RAM slots)
port/patches/             modular MN10300 patch builders
port/scripts/             builder, section/signature audits, om-emu harness
port/releases/v0.1.0/     committed, reproducible release edits.json
port/docs/                space audit, address map, architecture, release roadmap, test logs
docs/                     public install / looks / troubleshooting / release notes
firmware/                 local stock input + build outputs (git-ignored)
refs/                     read-only upstream references (git-ignored)
```

## Building / testing from source

- Full emulator regression: `node port/scripts/test_em10iv_emu.mjs`
  (writes `port/docs/test_logs/phase3_regression.md`; needs `refs/om-emu` and the MN10300 toolchain).
- All development targets + binary audit: `python3 port/scripts/build_em10iv.py --package-all`.
- Release build: see above.
- Architecture, verified addresses, and space audit: [`port/docs/architecture.md`](port/docs/architecture.md),
  [`port/docs/address_map.md`](port/docs/address_map.md), [`port/docs/space_audit.md`](port/docs/space_audit.md).
- Release roadmap and GitHub milestone: [`port/docs/release_roadmap.md`](port/docs/release_roadmap.md).

---

## Safety rules (summary)

1. **Section tails only** — no injected byte may land in an inter-section gap.
2. **Never touch** the bootloader, updater, early reset vectors, or the `OK + Power` recovery path.
3. **Emulator first** — every patch passes `om-emu` before a flashable build is produced.
4. **Verify before flashing** — battery 100%, dedicated Stock Restore card, never remove the card while the
   LED is solid.
5. **No firmware redistribution** — builds are made locally from each user's official stock file.

The full rules and the hardware safety ladder are in [`AGENTS.md`](AGENTS.md).

---

## Attribution & license

Based on Caduceus for the Olympus PEN E-P7 by **cakelesscoder**
([github.com/cakelesscoder/caduceus-ep7](https://github.com/cakelesscoder/caduceus-ep7)), with research and
tooling from `flatpanda/om-emu`, `emudojo/caduceus` (E-M1 II), `androidfanman/caduceus-om3`, and
`tadejs/caduceus-om5`.

Caduceus patch code, tools and docs are released under the [Apache License 2.0](LICENSE). The Olympus
firmware itself is © OM Digital Solutions and is **not** distributed here. See [NOTICE](NOTICE).
