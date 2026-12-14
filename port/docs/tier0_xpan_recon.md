# Tier 0 — XPan 65:24 / 21:9 recon (`E140` v1.1, #38)

**Status (2026-12-14):** implemented as `feature_aspect_pano` (`--xpan`), see [xpan_aspect.md](xpan_aspect.md). Recon below (2026-12-13) kept for history. All addresses are `analysis/guess` leads
(signature matches) until each one is confirmed by disassembly / emulation on E140 (AGENTS.md rule 7).

## 1. Upstream reference

E-P7 (`refs/caduceus-ep7/docs/ASPECT.md`) repurposes hidden aspect ids **6 → XPan 65:24** and **7 → 21:9**.
It took four patches and about ten camera iterations:

| Patch | What | Size on E-P7 |
|---|---|---|
| `patches/aspect` (v1–v8) | validator list, main-menu + SCP option lists, 44 geometry tables, capture W/H, ORF frame, LV ratio, `CapThr` LV output switches S1–S10, rec-view, size readout, icons + "XPAN %dx%d" label | 150 main edits + 6 OSD |
| `patches/aspect_fix` (t1) | AF target selector crash (unwritten mask pointer), AF grid/window, tracking/AUTO pair, metering, AF frame geometry, boot clamp removed | 13 stubs, 484 B |
| `patches/aspect_icons` | row-16 Live Control list, in-place XP/21:9 strip bitmaps | 11 edits + OSD |
| `patches/aspect_scp` | SCP current-value cell part list + 2 bitmaps | record + OSD |

The AF selector crash fix is **mandatory**: without it, opening the AF target selector in Panorama crashed the
E-P7 (issue #23 upstream).

## 2. E140 starting facts

- Same sensor (5184×3888) and the same stock still ids: validator sid 270 = `[1,3,2,4,9]`, record #440
  `0x604cf134`; ids 6/7 are rejected (`e140_settings.py --sid 270`).
- Sid 270 key `0x3081` (sid→key table `0x604d8814`).

## 3. Signature match of `patches/aspect/edits.json` (`e140_sigmatch.py`)

150 main-component edits:

| Result | Count | Which |
|---|---:|---|
| unique shifted match | 98 | every table-row edit: u16 (w,h) panel boxes, u16 rects, u16 (id,0,w,h), u16 (w,h,code), u32 (id,w,h), capture W/H rows, LV/AF ratio pairs, 320×240 grid rows, rec-view W/H, readout rows |
| "same" address | 5 | E-P7 free-space claims (`0x60210e90/f00/f70`, `0x61242f00/f60`). **Not usable**: on E140 these are not proven tails (rule 5). Re-place in our tails / Sec 6 ext |
| no match | 47 | see below |

Unmatched, needing fresh E140 tracing:

- **Menus / validator:** main-menu option descriptor `{270, 6, list}`, SCP/Live Control record `{270, 5, A, B}`
  and list A, validator record +4/+12.
- **Switch jump tables (18 entries):** S1–S4 640-class size switches, S5 ratio, S6 fit group, S7–S9 `CapThr`
  LV output size (getOutputSize / ForFineZoom / getTakeAreaSize), S10 playback `get_aspect_frame`, ORF frame fit
  entries. Find by the 7:6/6:5 immediate pairs (560/576 × 480) as upstream did.
- **Pixel-size readout:** the function (E-P7 `0x60eac4a9`) with its 4 table pointers and stride/offset
  immediates.
- **Icons:** info-display icon records (E-P7 `0x6123dd04`…, skin 1/2), XPAN/21:9 bitmaps (OSD 0x101 edits:
  this port has not shipped an OSD-component edit yet).
- **Code blocks:** LV case blocks, readout table, label stubs. Upstream put them in E-P7 dead EVF tables; here
  they must go to Sec 6 ext (with section gates where a hook site loads earlier).
- **Boot clamp:** dropped upstream in aspect_fix; do not port.

## 4. Proposed E140 plan (one camera iteration per step)

1. **x1 (selectable + correct file):** validator list, main menu list (text "Panorama"/"Wide"), capture W/H rows
   for ids 6/7, ORF frame entries, LV ratio pair, the 44 geometry tables (98 matched edits, each confirmed),
   `CapThr` S7–S10 LV output switches, **plus the aspect_fix AF set** (selector mask/style, AF grid/window,
   tracking/AUTO pair, metering, AF frame geometry). Expect the SCP cell to show 4:3 and no icons.
2. **x2 (UI polish):** SCP strip + current-value cell, info-display icons, size readout ("XPAN 5184x1920"),
   OSD bitmaps.
3. **x3:** grid guides (upstream never fixed these: they need new grid bitmaps).

Space estimate: x1 ≈ 1.5–2 KB (tables in place + about 0.6 KB of code/data in Sec 6 ext); x2 adds OSD edits.
Each step needs the emulator table checks upstream used (`refs/caduceus-ep7/patches/aspect/build.py`, check
groups V/F/R2/S7–S10/U) re-run on E140, and a camera pass of the aspect_fix test list (§1i upstream).
