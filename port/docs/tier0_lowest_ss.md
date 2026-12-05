# Tier 0 — `Lowest S/S Setting` (`E140` v1.1)

**Status:** research (`analysis/guess` + `emulator-only` menu evidence); no firmware change.
**Issue:** #38.

## 1. What stock shows (`emulator-only`)

Scripted `om-emu` menu walk on untouched E140 v1.1:

- **Custom Menu → D1. Exp/ISO/BULB → ISO-Auto Set**
- The page shows only **Upper Limit** and **Default**.
- There is **no** `Lowest S/S Setting` row.

The string exists in the OSD resource (`0x101+0x5d33c4`), so it is a hidden/omitted row, not missing text.

## 2. The AE path already supports it

E140 code at `0x60433f20`:

- reads property key `0x5351` (sid 1146) through the pointer at `0x6229f568`;
- if zero → writes `0x7eee` (unset) to AE record `+30`;
- if nonzero → reads key `0x536a` (sid 1147) through `0x6229f56c` and writes it to `+30`.

This is the same `1146 ? 1147 : unset` shape as the E-P7 reference. The keys are registered in the
property-init code at `0x6020d12d`/`0x6020d13d`.

## 3. Settings

The validator records confirm the data model:

- sid 1146: two values, `{0, 1}` (off/on).
- sid 1147: 110 s16 entries; the first 55 are the APEX speed list
  (`-1280 = 30 s` … `3328 = 1/8000`). The record's 110-entry count includes adjacent data; the E-P7
  reference uses 55 entries.

`port/scripts/e140_settings.py --sid 1146` / `--sid 1147` dumps them.

## 4. Missing piece: menu row exposure

The remaining work is the menu layer, not AE:

1. locate the E140 ISO-Auto Set page's row list (the page currently has rows for Upper Limit/Default);
2. add a row for sid 1146/1147, or reuse an existing hidden row;
3. provide the speed picker (the stock list on sid 1147 is the likely target);
4. verify the page in `om-emu` and then on hardware.

The E-P7 reference (`refs/caduceus-ep7/docs/MIN_SHUTTER.md`) documents the m2–m4 row-list/picker
approach; its addresses are leads only and must be re-mapped to E140.

## 5. Status

- AE logic: already present (`analysis/guess` from disassembly).
- Menu row: hidden/absent on stock (`emulator-only` screenshot).
- No patch has been written.

## 6. Menu row-list trace update (2026-12-05)

A candidate was tested and rejected:

- `0x61136b9a` holds u16 row IDs `[112, 1146, 1150, 1157, …]`.
- `0x611378ac` holds `{ptr=0x61136b9a, count=2, id=0xac}`.
- `trace:mem:0x611378b0:4:r` during menu navigation reported **0 hits**, and writing `count=4`
  at `0x611378b0` did not change the ISO-Auto Set page.

So this is not the live page row list. The next trace should start from the page record that is actually
read when the ISO-Auto Set screen opens.

## 7. D1-vs-submenu read trace (2026-12-05)

The full row-ID sequence also exists at `0x6113643c`, `0x61137dda`, and `0x61168598`. Tracing 64-byte
windows during the D1 page vs the ISO-Auto Set submenu gives:

| Window | D1 reads | ISO-Auto reads |
|---|---:|---:|
| `0x61137d00` | 0 | 64 |
| `0x61137d40` | 0 | 64 |
| `0x61137d80` | 0 | 64 |
| `0x61137dc0` | 0 | 1 |
| `0x61136400` | 0 | 0 |
| `0x61168580` | 0 | 0 |

So only the `0x61137d00..0x61137e00` copy is used by the submenu. It contains sid 1147 (`0x47b`) at
`0x61137dac`, but replacing the second visible row ID at `0x61137d02` did not change the page. The
submenu therefore applies a page-specific filter/count to this global row table; the filter record is
still unidentified.
