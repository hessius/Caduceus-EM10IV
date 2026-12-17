# rc3: XPan (`--xpan`, `feature_aspect_pano`) camera faults: diagnosis and patch spec

**Status (2026-12-14):** static analysis on E140 v1.1 (fw.py disassembly). Every claim is labelled.
Inputs: `phase4_hardware.md` §25 item 6 (`camera-tested`, rc2), [xpan_aspect.md](xpan_aspect.md),
upstream `refs/caduceus-ep7/docs/ASPECT.md` §1b–§1j (background only; every E140 address below was read on E140).

## 1. SCP Image Aspect strip: 5 icons right-aligned, blank marker, title `0x0`

### What the SCP uses (analysis/guess: disassembly; the camera symptoms match exactly)

The LV Super Control Panel aspect pop-up is **not** the record our module patched (`0x6115bbfc` = record 14 of the
`Lv_Control_Mode_Viewer::lv_vertical_select` array, header `0x6115bd7c {0, 30, 0x6115baac}`). It is the
`Lv_Control` **item table** `0x6114fd10` (74 × 52 B, header `0x61150c4c {0, 74, base}`, user `0x60df5119`),
**row key 16 at `0x61150084`** `{16, A 0x6114c180, B 0x6114c1bc, count 5}` = type-3 icons only, values 1,3,2,9,4.
The module leaves that row stock on purpose (xpan_aspect.md "Not done").

- Layout table `0x61147e80` (32-B entries `{key, …, +0x14 title fn, +0x18 list fn}`): key 16 → title fn
  **`0x60df369b`**, list fn 0 → the default strip.
- Default strip (code at `0x60df37fc..0x60df3977`): picks a cell group by option count (1..7 cells; >7 scrolls,
  arrows at self+3323/3324) and calls the cell filler **`0x60df4ac7`** with start 0, n = count.
- Cell filler `0x60df4ac7`: for each option index, value = option object vt+16(index) (the validator value list,
  in validator order); label via `label_by_value 0x60deaeca` from row+8 (B, green 64×48 = the selected "marker")
  for the current value, row+4 (A, white 50×38) for the others, count row+12. A miss leaves the 74-B cell empty;
  the fallback lists (row+16/+20, count +24) are null for row 16.

**Cause of "5 slots right-aligned, two empty on the left":** the module set the validator list to the stock run
`0x604ce2a8 = [6,7,1,3,2,4,9]`. The strip shows all 7 options in validator order, so cells 0 and 1 are 6/7
(no row-16 label → blank) and the 5 stock icons sit in cells 2..6.
**"Right past the last one → no marker":** dial stepping wraps from 9 (3:4, last) to index 0 = 6 and then 7; their
selected (B) label misses too, so no green icon = no marker. Both still save (the value is valid).

**Cause of the title `0x0` / `109x0`:** `0x60df369b` calls the pixel-size readout **`0x60e9f01d`**
(d0 aspect, d1 size key, a0 &w = sp+24, a1 &h = sp+26). The readout table `0x611d11e4` has ids `u16[5] = 1,3,2,4,9`
then 10 rows × 22 B `{key, w[5], h[5]}` (keys 0,13,11,8,7,6,5,3,20,21). Ids 6/7 miss → w/h never written, and
the caller never initialises (24,sp)/(26,sp) → stale stack prints `0x0` or garbage (`109x0`). Same miss for the
other two callers `0x60df3554` (quality title, key 14) and `0x60ec89b9` (info display). The miss path only reads
out of range for a debug log (harmless).

### Fix spec (low risk, data + immediates; no new code hook)

**F1. Validator order (7 new bytes):** no stock 7-byte run with the five stock ids first and 6,7 last exists
(whole-image search). Put `01 03 02 04 09 06 07` in a tail that loads **no later than Sec 2** (validator record
`0x604d1134` is Sec 2 data): the **Sec 1 tail** (`0x60210078..`, unused in the rc2 recipe; loads first) or the
Sec 7 tail free run `0x61378d5e..` (loads before Sec 2). Not Sec 6 ext (a pre-Sec-6 reader cannot be excluded).
Edit `0x604d1138` (record +4) → that address; count byte `0x604d1140` stays 7. Coordinate with the space-probe
work (§26) that also targets the Sec 1/7 area. Result: stock icons in cells 0..4, Panorama/Wide in 5..6.

**F2. Row 16 labels for 6/7:** new 7-entry A'/B' lists (12-B entries, cond `0x61148f04` like the stock row) in the
module's own Sec 6 ext window (`0x6122b808..0x6122bc00` is free inside `0x6122b600..0x6122bc00`; UI-time reader,
no gate): stock 5 entries copied + `{6, kind 5, 0, ptr "XPan"}`, `{7, kind 5, 0, ptr "21:9"}`
(ASCII, NUL-terminated, in the same window). Edit row 16 `0x61150088` → `{A', B', count 7}`.
Kind 5 = inline text: `label_by_value` memsets cell+8 (66 B), strlen + widen the +8 pointer into it. This is the
exact cell state `art_ux`'s label hook writes when it turns kind-3 ART icons into kind-5 initials, which is
**camera-tested** in the strips. Kind 4 (string id 241/2661) is the alternative, but whether the strip renderer
draws kind 4 in a 50×38 cell was not traced; prefer kind 5. Expected (analysis/guess): text cells "XPan"/"21:9",
and a visible selection marker only if the strip highlights text cells the way it does for ART initials.

**F3. Size title:** 7-column copy of the readout table in the Sec 6 ext window: ids `u16[7] = 1,3,2,4,9,6,7`
(14 B) + 10 rows × 30 B `{key, w[7], h[7]}` (stock columns copied; ids 6/7 = the recorded sizes the module writes:
L 5184×1920 / 5184×2224, key 13 3200×1184/1376, 11 2560×944/1104, 8 1600×592/688, 7 1280×480/544,
6 1024×384/432, 5 640×240/272, 3 1920×704/816, 20 8160×3008/3504, 21 5760×2128/2464; take them from
`tables.json`/capture W/H rows, build-assert the stock columns). Edits in `0x60e9f01d` (Sec 6 code):

| Site | Stock | New |
|---|---|---|
| `0x60e9f02c` literal (shortcut w) | `0x611d11f0` | rows' + 2 |
| `0x60e9f034` literal (shortcut h) | `0x611d11fa` | rows' + 16 |
| `0x60e9f069` literal (rows) | `0x611d11ee` | rows' |
| `0x60e9f07c` literal (ids) | `0x611d11e4` | ids' |
| `0x60e9f0b1` literal (rows, log) | `0x611d11ee` | rows' |
| insn `0x60e9f09e` `a5 05` cmp 5,d1 (imm byte `0x60e9f09f`) | 5 | 7 |
| insn `0x60e9f0a4` `20 16` add 22,a0 (imm `0x60e9f0a5`) | 22 | 30 |
| insn `0x60e9f0aa` `f9 02 16` mul 22,d2 (imm `0x60e9f0ac`) | 22 | 30 |
| insn `0x60e9f08f` `20 0c` add 12,a0, h column (imm `0x60e9f090`) | 12 | 16 |
| insn `0x60e9f0c3` `22 0c` add 12,a2, log only (imm `0x60e9f0c4`) | 12 | 16 |

Literal rows above give the address of the 4-byte literal (instruction + 2).

(Upstream E-P7 shipped the same shape as aspect v7; there it fixed `0x0` on camera.) Byte-check each site before
editing; emulate `0x60e9f01d` for all 10 keys × ids 1,2,3,4,9 (identical) and 6/7 (new) in om-emu.

**Not fixed (cosmetic, needs OSD bitmaps):** the SCP grid's current-value tile for the aspect (upstream §1j: a
separate widget with 106×31 parts; it shows 4:3 for 6/7) and the info-display aspect icon. Not traced on E140.

## 2. Live view squished into 4:3 (cause NOT proven)

What is verified (analysis/guess, disassembly):
- CapThr getOutputSize (`0x6087bd19`, JT `0x60af356c`) takes the id from `0x6087b0f9`: movie (sid 44 == 1) or
  modes 15..19 → 10/1/3 from the movie resolution; else raw sid 270. With the module, 6/7 → the 16:9 case
  (640×360). The paired-immediate search (560/576 within 48 B) finds only the 8 switch sites the module already
  handles (S1–S4, S7–S10) plus one false positive (`0x608ffc2e`, vtable offsets). No unpatched 7:6/6:5 LV box.
- Effective-aspect `0x602f6c6d` (JT `0x604db840`) maps 6/7 to themselves (not clamped).

The module is internally **inconsistent**: LV crop/box/AF are 16:9 (ratio pair u8/u16, 320×240 bounds, S7–S9)
while the UI 640-class switches S1–S4 / S10 return 640×240 / 640×272 and the UI ratio S5 returns 65:24 / 21:9,
S6 the wide fit group. Upstream E-P7 got an undistorted XPan view (camera, v6) only with **all** of them at the
XPan geometry (pair 65:24, CapThr 640×240/272). Leading hypothesis (analysis/guess): the LV display window is
sized from one of S1–S6 (XPan/21:9) or another per-id table while the delivered frame is 16:9, so the picture is
scaled into the wrong box. Which of S1–S4 is the LV display window was not traced (S1 `0x608843d7`, S2
`0x608844aa`, S3 `0x60892b66`, S4 `0x6089499c`).

Two ways forward, neither proven:
- **L1 (consistent 16:9 view):** make every LV-display consumer 16:9 for 6/7 (S1–S4 / S5 / S6 to the 16:9 case)
  while capture and rec-view keep XPan. Needs an om-emu trace of which switch feeds the LV display vs.
  rec-view/playback first (S10 = playback must stay XPan). Moderate risk, one camera iteration.
- **L2 (upstream XPan view):** pair 65:24 / 21:9 + CapThr 640×240/272. Requires upstream's AF/AE pair hooks
  (`pr_w1..3`, `au_mask`, `au_thr`) in Sec 4 code, which has no gate-able space (xpan_aspect.md). High risk.

## 3. Movie / 4K link (analysis/guess)

No link found. In movie mode (sid 44 == 1) both the CapThr id getter `0x6087b0f9` and `0x602f6c6d` take the
aspect from the movie resolution and never read sid 270, so a stored still aspect of 6/7 does not reach the movie
LV/encode path through these. Not excluded: other sid-270 readers in movie (e.g. AF pair globals, our Sec 6 hooks
`af_sel/ag*/mt/sv`, which only remap lookups). The ~6 fps 4K is more plausibly another rc2 module; a quick camera
discriminator: 4K 30p with aspect 4:3 set before entering movie vs. Panorama set.

## 4. Recommendation

Keep `--xpan` **out of rc3** as shipped: the LV distortion has no proven cause. If XPan is wanted in rc3, ship
F1+F2+F3 (proven causes, low risk, data/immediates in Sec 1/7 + Sec 6 ext, no hooks) only in a separate
`v0.5.0-test-xpan2` camera build, together with an L1 trace in om-emu first. Product fallback if F2 draws badly:
keep 6/7 last (F1) and accept blank cells, or replace a seldom-used aspect (3:4 / 1:1) instead of adding values
(trade-off for the user).

## 5. Implementation (branch `feat/v050-xpan2`, `emulator-only`)

F1, F2, F3 are implemented in `feature_aspect_pano`; details in [xpan_aspect.md](xpan_aspect.md). Differences from
the spec above:

- §1: stock row-16 value order is **1,3,2,9,4** (copied as is; lookup is by value).
- F1: list at `0x602107f8` (end of the Sec 1 tail, free in every xpan target).
- F3: `d1` of `0x60e9f01d` is a size **setting id**, not the table key; the function reads that setting's value
  into `(28,sp)` and searches the 10 keys (setting id 22 is the row-0 shortcut).
- §2 L1: **not applied**. om-emu never executes S1-S5/S7-S10 during live view, shutter, playback or menu (zero
  trace hits), so the live-view display window cannot be attributed to any switch. Live view is untouched.
