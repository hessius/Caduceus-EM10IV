# Cross-port research — 2026-12-06

Repos reviewed: `androidfanman/caduceus-om3`, `yogihybo/Olympus-EM5ii-Firmware`,
`emudojo/caduceus` (all branches), `tadejs/caduceus-om5`, `JuiceLee999/caduceus-epl9`,
`Meghnus/om10mi-mods`, `atx/fenykl`, `cmdada/em10-fw`.

E-M5 II is the most useful reference: it implements hardware grain, bloom, halation and clarity on a
close TruePic architecture, and it hooks the global OSD name resolver.

## 1. Hardware grain (E-M5 II)

E-M5 II uses:

- **Combiner 35 = Fine grain** (stock colour-preserving Y gain 256)
- **Combiner 36 = Film grain** (their Y gain 512)
- Job ctor: allocate the stock `0x8001` grain tile, cache it at `job+13732`, set Soft Focus flag `0x80`.
- Work-list: add the grain passes (Block 1 fast path, Block 2 composable).
- Selector: mode 9 grain pass returns combiner 35 (Fine) or 36 (Film).
- Grain-aware NR: Fine → Low, Film → Off.

Their hook map (E-M5 II addresses, **not E140**):

| Hook | E-M5 II | Purpose |
|---|---|---|
| 10 | `0x604ae733` | grain tile alloc (`0x8001`, job+13732) |
| 11 | `0x604ad605` | Block-1 grain work-list |
| 12 | `0x604e35d3` | selector: 35 Fine / 36 Film |
| 13 | `0x604d2406` | combiner 36 grain + 11/12 bloom/halation/clarity |
| 14 | `0x604aa016` | job ctor: Hue/Vivid cache, soft-focus flag |
| 15 | `0x604ad9b7` | Block-2 composable grain |
| 16 | `0x6023fb30` | grain-aware NR override |

E140 already has combiner-table entries **35/36** at `0x60522258..` (handlers `0x603adef9`,
`0x603adf83`), plus 11/12 at `0x603adc8d`/`0x603adcb8`. The missing piece is the E140 work-list /
selector / job-ctor mapping. This is a much better route than the failed E-P7 31/32 relocation.

## 2. Halation / bloom (E-M5 II)

E-M5 II reuses the stock Soft Focus passes and combiners 11/12:

- effect_id 1 = bloom, 2 = red halation
- per-look tint 0..4 (neutral/red/amber/warm/cool)
- weight `w` from strength 1..5; blur share `b = 1024 - w`
- tinted chroma: `B_c = min(k_c*b >> 3, 1024)`, `A_c = 1024 - B_c`
- flag `0x80` set in the job ctor.

E140 has the 11/12 handlers and weight function `0x603ad6db`; the flag/work-list side is still missing.

## 3. Quick-menu / localized names (E-M5 II)

E-M5 II hooks the **global OSD GetString** at `0x60bc57e0` (hook 9), checking OSD IDs (e.g. 1270
“Color Creator”, 2323 icon variant) and returning the LOOKS.BIN name. That covers SCP and Picture Mode
without touching each label builder.

E140’s quick menu still shows stock **localized** names (Swedish `Mjuk Ton`, `Grovkornig Film I`).
The label-builder kind-1/2 attempt did not reach it. The next approach is to find E140’s global OSD
GetString and hook the ART/localized IDs there.

## 4. Menu rows (OM-3, E-M10)

OM-3 `research/BUTTONS.md` documents the working recipe:

- menu **mode table** `{id, ptr, n}` (12 B) selects a row list;
- row **item-info** records `{sid, title, …, value-label list, n, help/icon}`;
- validator record for the sid;
- rule/picker tables for OK;
- adding a row means extending the **mode-list count** and item-info record. This was tested in
  `om-emu` and the row appeared.

E-M10 I `cmdada/em10-fw/notes/menu.md` reaches the same conclusion: a new row needs its id in the
tab’s item list and label tables, plus a popup or right/OK transition; all tables are counted, so the
list must be relocated and the page record’s pointer/count patched.

This is directly relevant to `Lowest S/S`: prefer a menu-table row over trying to hook the renderer.

## 5. Other observations

- `Meghnus/om10mi-mods`: menu rows cannot be added/removed on E-M10 I, but look slots can be reordered
  and labels rewritten; confirms counted tables.
- `JuiceLee999/caduceus-epl9`, `tadejs/caduceus-om5`: E-P7-derived ports, same 31/32 grain combiners
  as E-P7; no new E140 technique.
- `atx/fenykl`: E-M10 II mod loader/UI tooling; not a firmware-effect reference.
- `cmdada/em10-fw`: E-M10 I menu/OS internals; useful for the new-row recipe, not addresses.

## Follow-up issues

- [#98](https://github.com/hessius/Caduceus-EM10IV/issues/98) — hardware grain (E-M5 II combiners 35/36).
- [#99](https://github.com/hessius/Caduceus-EM10IV/issues/99) — bloom/halation (combiners 11/12 + tint).
- [#100](https://github.com/hessius/Caduceus-EM10IV/issues/100) — global OSD GetString for quick-menu/localized names.
- [#101](https://github.com/hessius/Caduceus-EM10IV/issues/101) — Lowest S/S via menu tables.
