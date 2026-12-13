# Tier 0 — `Lowest S/S Setting` (`E140` v1.1)

**Status:** implemented as `feature_min_ss` (#101), `emulator-only`; camera test pending. §1–7 are the
original research trail; §8 is the working recipe.
**Issue:** #101 (part of #38).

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

## 8. Implementation: `feature_min_ss` (#101, 2026-12-13, `emulator-only`)

The §6/§7 traces were reading the hidden OM-style submenu (kind `0xac`, rows `[112, 1146]`), not the
D1 page. The camera-tested E-P7 recipe (`refs/caduceus-ep7/docs/MIN_SHUTTER.md`, m4 / v0.30) maps
1:1 onto E140 once each table is found by its shape:

| Piece | E140 v1.1 | Notes |
|---|---|---|
| D1 column (mode 93) | record `0x61137a10` `{0, 4, 0x61fc1664}` | list `[273, 112, 143, 35]` in RAM `.data`; init image = RAM − `0x1d58d40` (`0x60268924`) |
| Column table | `0x61137a48` `{u16 mode, u16 1, rec}` | modes 87..116, same as E-P7 |
| Row-info entries | `0x61146044` / `0x61163624` `{u16 id 0xcff, u16 n 8, label 8 B, rows, X}` | rows `0x611454c8` / `0x61162b08`, 36-B records; 8th = 239 (never drawn in D1) |
| Custom Menu kinds | `0x611333f4` (0x4b, mode 93), `0x61133418` (0x4c, mode 94) | `{kind, 4, mode, items 0x61132044 n10, ok1 0x6112fa94 n8, ok2 0x6112fb54 n7}`; row 112 → state `0x45` (ISO-Auto wizard) |
| Kind → page | `0x6113e8f8` `{kind, fn, page}` | 0x4b → 0x13cc (not the row-info source; same as E-P7) |
| Picker state | `0x6117f784` `{0x1a6, 5, sid 1147, viewer 0x19, label 0x71, 0}` | E-P7: 0x1aa / 0x75 |
| Picker labels | entry `0x611bdefc` → title str 3067, 55 kind-5 labels `0x611b97ec` keyed by Tv | |
| Validator 1147 | record 1028 `0x604d3f24`, list `0x604cea8c` | +12 = **bytes** (110 = 55 values) |
| AE builder | `0x60433f64..0x60433f90` (44 B, ends at `movhu d0,(30,a3)`) | sole semantic reader of 1146/1147 handles `0x6229f568/56c` |

**E140 difference — stock default.** E140's fresh-NVRAM value of sid 1147 is **2048 (1/250)**, not 0
as on E-P7 (`om-emu` `setting:1147`), and every camera already holds it. E-P7's "0 = Auto" builder would
silently switch a 1/250 floor on. `feature_min_ss` therefore stores **2048 = Auto** and **0 = 1/250**:
validator list from value 0 with the 0/2048 slots swapped in place (picker order Auto, 1/1.3 …
1/200, 1/250, 1/320 … 1/8000), picker labels swapped to match, and the builder computes
`v == 2048 ? 0x7eee : (v == 0 ? 2048 : v)`. 1146 is never written, so stock firmware (gated on 1146)
behaves as stock after a restore whatever 1147 holds.

Edits (all data except the builder): 1,476 B data block at `0x61229000` (extended Sec 6: 40 value
labels, two OK-table copies + `{1, 1147, 0, 0, 8, 0x1a6, 0}`, both row-info arrays with 239 → 1147
`{1147, 40, 40, str 3067, str 3068, list, 0, list}`, column list `[273, 112, 1147, 143, 35]`), plus
in-place pointer/count edits at the column record, row-info entries, both kinds, validator record,
two value-list slots and two picker labels.

`verify_min_ss_emu.mjs` (`emulator-only`): fresh NVRAM reads Auto and the builder gives `0x7eee`; D1
fetches string 3067; picker commits 1/250 (stored 0 → Tv 2048) and 1/320 (2133); MENU cancels; back
to Auto → `0x7eee`; 1146 untouched; S1/S2 afterwards.

**Camera test:** D1 shows *Lowest S/S Setting* = Auto under ISO-Auto Set; ISO-Auto Set still opens
its stock screen; OK on the row opens the picker (up = faster); pick 1/250 → row reads 1/250. In P/A
with ISO Auto in dim light: Auto = stock; 1/250 keeps the shutter at ≥ 1/250 and ISO rises first.
S/M unaffected. Value survives a power cycle.
