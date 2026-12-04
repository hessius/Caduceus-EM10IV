# Release notes — Caduceus for the OM-D E-M10 Mark IV

## v0.1.0 — first public release (release candidate)

> **Unofficial, experimental firmware.** Flashing can brick the camera or lose data. Read
> [`INSTALL.md`](INSTALL.md). Never flash on a body other than the OM-D E-M10 Mark IV (`E140`) v1.1.

### Highlights

- **ART Filter film simulations**: 31 slots (ART1..ART16 with I/II/III variations), look names and initials
  in the camera UI, stock ART preserved for unassigned slots.
- **Color Creator film simulations**: Hue `0..29` selects a look from `LOOKS.BIN`.
- **Auto-loading** of `EM10MOD/LOOKS.BIN` (shared Caduceus v3/v4 format, Control Panel share codes).
- **12-sector HSL + v4 colour matrix + Blacks/Whites tone** applied to JPEG; `.ORF` left untouched.
- **Silent stock fallback** for missing, truncated, corrupt, or out-of-range looks.
- **Opt-in `DEBUG.TXT` → `CADLOG.TXT`** diagnostics; zero writes when absent.
- **Stock restore** file included.

### Build

Requires the official E-M10 IV v1.1 firmware (not distributed) and Python 3.10+ with `numpy`:

```bash
python3 port/scripts/build_em10iv.py \
  --from-edits port/releases/v0.1.0/edits.json \
  --dist dist/v0.1.0
```

Source builds (`--release v0.1.0 --ux art_filter`) additionally need the MN10300 binutils; see
[`INSTALL.md`](INSTALL.md).

Release-candidate hashes (regenerate and compare at tag time):

```
ee58201b57ade118260f0816c2be610d5c8933192d30160c20e183724db58d0e  DCOLYMP/E1409999.BIN
9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579  restore/E1409999.BIN
bc74212e3ca9a4b2b00c1a676b8af3ee6ba6713a2404e4f413ba25ed7ffa7c2e  EM10MOD/LOOKS.BIN
```

### Verification status

- `camera-tested`: stock v1.1 update/restore, safety steps 3–5, 4-look Color Creator MVP, 31-slot ART
  pipeline.
- `emulator-only`: 12/30-look Color Creator indexing, current `v0.1.0` release binary (final hardware gate
  pending, issue #27).
- Not included: ART live-view numbered thumbnails (`0x102`), pending issue #20.

### Known issues

- Color Creator has 4 looks proven on hardware; >4 looks is emulator-verified only until #27.
- Colour matrix calibration beyond the neutral-WB fix is in progress (#16).
- ART live-view thumbnails are stock in this release.
- Glow/halation/grain/clarity/aspect overlays are not implemented.
- Monochrome looks are not applied in this release.

### Upgrade / uninstall

Replace `DCOLYMP/E1409999.BIN` with the new build and flash. To uninstall, flash
`restore/E1409999.BIN` and remove `EM10MOD/`.

### Credits

Based on [Caduceus for the Olympus PEN E-P7](https://github.com/cakelesscoder/caduceus-ep7) by
**cakelesscoder**. Research/tooling from `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3`,
and `tadejs/caduceus-om5`. See `NOTICE`. Licensed Apache-2.0; Olympus firmware is not distributed.
