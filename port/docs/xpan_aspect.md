# XPan 65:24 / 21:9 still aspects (`feature_aspect_pano`, `--xpan`, #38)

**Status (2026-12-14):** opt-in module, `emulator-only`. rc2 camera run failed on the SCP strip, the size title and
the live view (`camera-tested`, phase4_hardware.md §25); the first two are fixed in `v0.5.0-test-xpan2`
([rc3_xpan.md](rc3_xpan.md)), not yet camera-tested. Recon and upstream background:
[tier0_xpan_recon.md](tier0_xpan_recon.md), `refs/caduceus-ep7/docs/ASPECT.md`.

## What it does

The hidden stock aspect ids **6** (7:6) and **7** (6:5) become **Panorama = XPan 65:24** and **Wide = 21:9**
(labels are the stock strings 241 "Panorama" / 2661 "Wide"; E140 has the same ids as E-P7).

| Area | Ids 6/7 behave as | How | Label |
|---|---|---|---|
| Selectable | new values | validator sid 270 (record `0x604d1134`) list -> `[1,3,2,4,9,6,7]` (7 new bytes at the end of the Sec 1 tail, `0x602107f8`), count 7; main-menu descriptor `0x6115faf0` -> 8-entry list; SCP / Live Control record `0x6115bbfc` -> 7-entry lists A'/B' (6/7 = icons `0x7e00..0x7e03`; type-4 text until rc6, cut off on camera) | emulator-only (om-emu SET 270=6/7 accepted, 5 refused; base refuses 6) |
| JPEG / ORF size | XPan / 21:9 | 43 per-aspect size tables + split capture W/H rows + rec-view rows (`tables.json`, upstream values, byte-identical stock rows on both bodies), ORF AspectFrame JT `0x6053b664` ids 6/7 -> width-limited case `0x603f8d11` | W/H getters emulator-only; files analysis/guess |
| UI 640-class sizes S1-S4, playback frame S10 | 640x240 / 640x272 | dead 5:4/7:6/6:5 case blocks rewritten in place (15 B each); JT id 5 -> default (4:3), 6/7 -> new blocks; id 8 untouched | emulator-only |
| SCP aspect pop-up strip (`Lv_Control` row 16 `0x61150084`) | icons for the five stock aspects, then filled-box tiles "XPan" / "21:9" (stock size and style, normal and selected) | 7-entry A'/B' lists in Sec 6 ext: stock icon entries + kind-3 entries `{6/7, 3, 0x7e00..0x7e03, cond 0x61148f04}`; the new RIDs resolve through a 29-B stub on `osd_bitmap_get` (site `0x60d0c509`) to fmt-10 PackBits records in Sec 6 ext (full spec: [xpan_labels.md](xpan_labels.md)) | emulator-only (real SCP walk); camera: the earlier plain-text cells were too wide / unboxed |
| Pop-up pixel-size title (`0x60e9f01d`, table `0x611d11e4`/`0x611d11ee`) | 5184x1920 / 5184x2224 (and the other 9 size keys) | 7-column copy of the readout table in Sec 6 ext; 5 literals + 5 imm8 retargeted; 6/7 taken from `tables.json`, stock columns build-asserted against the capture tables | emulator-only |
| UI ratio S5 / fit group S6 | 65:24, 21:9 / wide group | immediates of the dead 7:6/6:5 cases; S6 JT `0x60af2c6c` | emulator-only |
| **Live view box** (CapThr S7 `0x6087bd4e` / S8 `0x6087c054` / S9 `0x6087c54a`, JT entries 5..8 at `0x60af3580` / `0x60af35ac` / `0x60af35d8`) | **640x240 / 640x272** (fix B) | dead 20-B case blocks rewritten in place (assembled from source, build-asserted); entries 5/8 -> default, 6/7 -> the blocks | emulator-only (stack + registers match the stock 16:9 case except the height) |
| Live view ratio pair (u8 `0x60245f70` + u16 `0x604e2006`), 320x240 bounds `0x604db692` | **16:9** | data only | emulator-only |
| AF / AE | 16:9 | AF rows/cols compare chains `0x6066333c` / `0x606633ae` recompacted in place (misses keep the stock result, minus the log call); AF window rows `0x60716f74` / `0x60716fa0`; 5 Sec 6 hooks (below) | emulator-only |

**Fix B (live-view squish, `analysis/guess`).** On camera (`v0.5.0-test-xpan2`) live view was squished in XPan/21:9. Likely cause, static analysis only and **not proven on camera**: the image-job source crop for ids 6/7 is 65:24 / 21:9 (table `T` at `0x604eab8c`, scaler `0x60363560`), but the CapThr output box pointed at 16:9 640x360, a mismatch of this port's own making ([xpan_liveview.md](xpan_liveview.md)). Camera fact: camera-tested (user, 2026-12-15, `v0.5.0-test-xpan2`, XPan): the top and bottom edges of the squished live view match the saved JPEG, i.e. the source crop is already 65:24 and only the output box is wrong (check C of section 5, predicted outcome). This supports fix B but does not prove that `0x6087bd4e` / `0x6087c054` / `0x6087c54a` set that box. Not reported: 21:9, the measured squeeze ratio, and whether the picture area is 16:9 or 4:3 (the user describes it as squished into 4:3).  The box is now 640x240 (id 6) / 640x272 (id 7), so a true XPan band is shown. Stock ids and movie mode (ids 1/3/10) are byte-identical in state and stack; never-selectable ids 5 and 8 now give the 4:3 default (stock 5:4 640x512 / 7:5 672x480). Known risk: AF/AE data stays 16:9 (pair, bounds, AF rows/cols, AF windows, hooks), so **AF frames, touch AF and metering marks may be offset vertically** against the narrower band; fine zoom (S8/S9) changes too. Fallback if unacceptable: fix C (16:9 live view), see xpan_liveview.md section 4.

The AF/AE inputs below remain **16:9** (older text, still true for AF/AE): the picture is the centred full-width band of what you see (XPan: 66 %
of the 16:9 height, 21:9: 76 %). Upstream framed live view as XPan with pair 65:24 + 640x240 boxes, which
needs five pair-keyed AF/AE driver hooks in Sec 4 (`pr_w1..3`, `au_mask`, `au_thr`); every Sec <= 5 tail
and the Sec 2/7 gate pools are full, so this port keeps every live-view/AF/AE input at the proven 16:9 path
instead. That also makes the upstream AF crash class (#23 upstream) impossible by construction for the pair
dispatches.

## Hooks (all Section 6 sites -> Sec 6 ext, no section gate needed)

Stubs at `0x6122b600` (108 B), data at `0x6122b700..` (menu/SCP lists, row-16 lists + the now unused strings, size ids + rows; 756 B); window `0x6122b600..0x6122bc00`.
The XPan / 21:9 label tiles add (2,345 B, `patch.py` + `tiles.txt`): resolver stub `0x6122b9f4` (29 B), pointers/headers `0x6122ba14..0x6122ba84`, row
bodies `0x6122ba84..0x6122bbfd`, row tables + bodies `0x61227c00..0x61227ffd` and `0x6122bcb0..0x6122bfef`. These
windows are reserved in `module_layout.SEC6_EXT_WINDOWS` and `fw.py space`: **`--xpan` cannot be combined with the space
probes** (their code starts at `0x6122bc40`; the builder refuses it); `--rs-probe` (`0x6122bc40..0x6122bcb0`) and
`--movie-log` (`0x6122bc00..0x6122bc40`) fit. Hook (6 stock bytes `fca0580efc61` -> `jmp stub; nop`) in `osd_bitmap_get`:

| Hook | Site (displaced) | Resume | What |
|---|---|---|---|
| `af_sel` | `0x60dcf86d` `2c0e01f0f2` | `0x60dcf872` | AF target selector GetValue(270) out `(24,sp)`: 6/7 -> 3 (else mask pointer/style unwritten -> upstream crash) |
| `ag1` / `ag2` | `0x60df0298` / `0x60df0463` `0cfa23e400` | `+5` | AF frame display geometry lookup key `(228,a3)` -> local `a0` |
| `mt` | `0x60e276e9` `9500085834` | `0x60e276ee` | metering marks lookup `(52,sp)` -> local `d0` |
| `bitmap_get` | `0x60d0c509` `fca0580efc61` | `0x60d0c50f` | RIDs `0x7e00..0x7e03` -> the label records (stub writes only a0; everything else returns the stock pointer) |
| `sv` | `0x60e3075f` `5d0804f80904` | `0x60e30765` | selected-point validity `(4,a1)` -> local `d2` (else stack garbage -> 48-way jump table) |
| `df` | `0x60baacef` `f89614f89215` | `0x60baacf5` | AF frame drawing (`display_frame_convert`): d1 aspect id 6/7 -> 3 before the two stores (21 B in the code area, `emulator-only`; docs/xpan_af.md) |

Stub window now `0x6122b600..0x6122b680` (128 B, includes `df`).

### SCP aspect tile and live-view info icon (docs/xpan_scp_tile.md, `emulator-only`)

1,916 B in the Sec 6 ext window `0x61229600..0x61229e00` (data to `0x61229d7c`, SHA-256 asserted in `patch.py`), reserved in `module_layout.SEC6_EXT_WINDOWS`
(also for `feature_min_ss`: data `0x61229000..0x612295c4`, `DATA_LIMIT` `0x61229600`) and `fw.py space`. `0x61229e00..0x6122a000` stays unclaimed. Sites (all
registered in `e140.json` `aspect_pano_sites`, covered for legacy and v2 by `check_release_audit.py`): both SCP value tables (literal + count 6 -> 7, writers `0x60df93f8` / `0x60dff75a`),
SCP widget `0x6108b2c0`, live-view tables `0x60e24eee` / `0x60e24f1f` (counts 5 -> 7, 4 -> 6), widget `0x610779c4`, draw chain `0x60d994f4`. New RIDs
`0x7e04` (XPan) / `0x7e05` (21:9): 106x31 PackBits records (bands `[S6]`/`[S7]` in `tiles.txt`, `gen_tiles.py`); the info icon reuses `0x7e00` / `0x7e01`. The resolver stub
limit is now `0x7e05`, its pointer array PTRS' `0x61229600` (4 strip headers + 2 tile headers). Trap: the widget record's style pointer is a u16 array with one entry per image
(14+ zero bytes for 7). Camera unknown: palette indices `0x16..0x18` in the SCP cell colours (highlighted cell uses the same record).

Each stub replays the displaced instructions; only registers the displaced code already wrote are touched.

## Not done (and why)

- **XPan live-view frame / frame lines**: see above (no Sec <= 5 code space); grid lines need new OSD bitmaps.
- **Still open (not fixed)**: (1) the small aspect badge in the right column while the aspect strip is open stays empty for 6/7 (draw `0x60dc02d1`, widget `0x610d4ee8`, list
  `0x610d3a64`; the state writer was not found; about 2 sites, no new pixels once found); (2) the **AF grid frame in the SCP** (132x82) stays the 4:3 frame for 6/7 while the
  module uses 16:9 for AF (needs three 8-entry tables, 6 literals, 2 counts; decide with docs/xpan_af.md); (3) **playback info** (widgets `0x6104731c`, `0x610490c4`) not traced.
  The SCP current-value tile and the live-view info icon are now fixed (section above, `emulator-only`, not camera-tested).
- **Tap-to-focus frame position**: fixed by hook `df` (`emulator-only`): the frame follows the focus point (tap 540,240: centre 520 -> 539 px, 16:9 gives 536). The SCP AF grid outline stays 4:3 (known, not fixed).
- The XPan / 21:9 tiles are redrawn smaller (selected 42/39 x 19 px, margins 6-8 px; normal 34/33 x 17 px) with one or two edge-AA
  levels (A: palette 0x17, B: 0x5a), generated by `gen_tiles.py`; the window pool is full (17 B spare), so no richer AA. Camera-only unknowns: the real
  panel's CLUT for indices `0x16`, `0x5c..0x70`, and the OSD engine reading fmt 10 records from Sec 6 ext (art_ux already uses
  fmt 10 / 8 bpp, but from a stack buffer). (Older note, all since fixed: Live Control list, SCP current-value tile, info icon.)
- **Live view distortion** (camera, rc2/xpan2): addressed by fix B above, untested on camera. Earlier note: unchanged. om-emu traces of S1-S5, S7-S10 across boot, aspect change,
  S1/S2, playback and menu gave **zero hits**, so which switch sizes the live-view display window cannot be
  proven in the emulator; no change was made (rc3_xpan.md §2 option L1 not applied).
- Ids 5 (5:4) in S1-S4/S10 now take the default (4:3) case: id 5 is not selectable (validator).
- The main-menu Image Aspect descriptor is patched but the E-M10 IV Shooting Menu 1 shows no Image Aspect
  row (om-emu walk): the aspect is set from the SCP / Live Control.
- om-emu keeps no setting across a restart (a stock 16:9 resets to 4:3 too): power-cycle persistence is a
  camera check.

## Verification

`port/scripts/emu_harness/verify_xpan_emu.mjs` (wired into `test_em10iv_emu.mjs`, on `caduceus_both_full_ux_xpan`
and `caduceus_both_full_ux_xpan_log`): runs every consumer natively on the patched build and on the same build
without the module and compares (183 stock-id results identical), plus the size-title readout (all 10 keys)
and the real SCP pop-up strip (cell order, cell contents, highlighted cell for all seven values), plus the `osd_bitmap_get`
resolver: RIDs `0x7e00..0x7e03` -> the records, 20 other RIDs return the stock `a0` with every other register unchanged (psw excepted),
record headers and every PackBits row terminator. Since the SCP tile: RIDs `0x7e00..0x7e05` -> PTRS' `0x61229600 + 4*i`, `0x7e06` stock; both SCP writers and
both live-view tables for values 0..12 (6/7 -> states 7/8 and 7/9, stock values and counts identical to base), the state -> image-index chain (stock states
identical to base in every register, 7 -> 5, 9 -> 6), widgets / image lists / 14 zero style bytes, the `df` hook (ids 0..10 x 2 output kinds x 4 points; 6/7 == 16:9, others
identical incl. registers and stack; tap 540,240 -> 245,105,30,30 before, 253,103,33,33 after) and real SCP / live-view screens for 1,3,2,9,4,6,7 (stock aspects
pixel-identical to the build without the module; 6/7 differ only in the tile / icon rectangle). `fw.py --ep7 dis|read|find` reads the
upstream E-P7 image for side-by-side porting (reference only, rule 6).

## Camera status (2026-12-15, `camera-tested`)
Fix B (live view) confirmed on camera in `v0.5.0-test-v2`; menu labels fixed. Remaining faults: Super Control Panel shows 4:3 while XPan is active; tap-to-focus misses (half-press AF hits). Not reported: 21:9 separately, JPEG sizes, other aspects.

## Known limit: displayed grid in XPan / 21:9 live view (`emulator-only`, found while checking #144)

With Displayed Grid = Rule of Thirds (sid 155 = 1) the live view shows no grid lines at aspect 6 (XPan) in `om-emu`. Same capture with 4:3 shows them (4200 changed pixels vs grid off); with XPan there are 0 changed pixels, in the rc5 recipe (no `--border` code), in a `--border` build with Border Off, and with Black -4. So it does not come from photo borders; the grid bitmaps are probably keyed on the stock aspect ids and have no entry for 6/7. Not fixed; camera behaviour unknown. Captures: `border/final/xpan_cmp_*` in the #144 QA folder.
