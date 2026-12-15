# XPan / 21:9: live view squished (cause search and fix spec)

**Status (2026-12-15):** finished, static reading of E140 v1.1. Every claim is `analysis/guess` unless labelled.
**Cause: strong mechanism found, NOT proven on camera.** Fix spec in section 4, checks in section 5.

Camera facts (`camera-tested`, `v0.5.0-test-xpan2`): after booting in XPan the first ~0.5 s of live view looks correct,
then look and geometry change together and the view is squished ("into 4:3"). The same happens in Natural, so no
active Caduceus look is needed.

**Camera update:** camera-tested (user, 2026-12-15, `v0.5.0-test-xpan2`, XPan): the top and bottom edges of the squished live view match the saved JPEG, i.e. the source crop is already 65:24 and only the output box is wrong (check C of section 5, predicted outcome). This supports fix B but does not prove that `0x6087bd4e` / `0x6087c054` / `0x6087c54a` set that box. Not reported: 21:9, the measured squeeze ratio, and whether the picture area is 16:9 or 4:3 (the user describes it as squished into 4:3).

## 1. Most likely cause: the module feeds a 65:24 crop into a 16:9 box

Two independent per-aspect geometries must agree in live view. This module set them differently for ids 6/7:

| Stage | Source of the id | Value for 6 / 7 in this module | Set by |
|---|---|---|---|
| Image-job source crop, Sec 2, `0x60363560` | job+4+19 = record+881 | `T[6]` 5184x1920, `T[7]` 5184x2224 (65:24, 21:9) | `tables.json` edits of `T` at `0x604eabb0`, `0x604eabb6` |
| CapThr output box, Sec 5, S7/S8/S9 | sid 270 (S7: three getters, below) | 640x360 (16:9) | jump-table edits `0x60af3584`, `0x60af35b0`, `0x60af35dc` |

Path for a plain stills live-view job, Natural included:

1. `0x60321cc3` (job type) returns type `0x30` and writes the aspect byte from **record+881**, with no mapping; the job
   builders (`0x6031fa29`, `0x603296c1`) store it in job parameters +18 and +19.
2. Job class (job+11341) is written at `0x603617ea` from `0x603c245f`: type `0x3x` with a default mode byte gives **8**.
3. The stock work list for class 8 contains op `0x60376acf` (list: address_map.md line 235, `emulator-only`).
4. `0x60376acf` calls the pass `0x603751a6` with a null 5th argument, which takes the branch at `0x603752ec` and calls
   the crop scaler **`0x60363560`** on the source rectangle (call site `0x603752f6`).
5. `0x60363560`: `w' = w*T[id].w/T[1].w`, `h' = h*T[id].h/T[1].h`. Skipped for classes 4..7, id 1, parameter +21 == 1,
   job+317 == 16, or parameter +28 != 0. Class 8 is not skipped.

Arithmetic on a 640x480 source. For every stock aspect the crop matches the CapThr box; only 6/7 do not:

| id | crop by `T` | CapThr box | horizontal scale error |
|---|---|---|---|
| 1 / 3 / 4 | 640x480 / 640x360 / 480x480 | same | 1.00 |
| 2 / 9 | 640x426 / 359x480 | 624x416 / 384x512 | 1.00 |
| **6** | 640x237 | 640x360 | **0.66** (squeezed) |
| **7** | 640x274 | 640x360 | **0.76** (squeezed) |

This is this port's own inconsistency, not a stock 4:3 default. Upstream E-P7 (lead only) has `T` and the box both at
XPan and reports an undistorted view; its earlier version with an XPan `T` and a non-XPan box was also squished.

**Not established:**
- That the live-view job meets every condition in step 5 at run time (+21, +28, job+317), and that its source rectangle
  is the 4:3 frame. The second is implied by stock 16:9 working, not read.
- Why the first frames are correct. Plausible: they come before the image job runs with the real record+881. Not traced.
- The user's "4:3". This mechanism predicts a squeezed picture **inside a 16:9 frame**. If the frame itself is 4:3,
  this is not the (whole) cause.

## 2. Questions 1 and 2: start versus reconfigure, and id handling

- CapThr `getOutputSize` (entry `0x6087bbf0`) picks the id by its type argument: 1 -> `0x6087b1eb` (sid 554 if
  `0x60769887()`, else sid 270), 2 -> `0x6087b17b` (movie resolution), else `0x6087b0f9` (movie, or raw sid 270). All
  three reach switch S7.
- `0x6087c746` fills image size, clip and the aspect byte (+46). It serves `getThroughArea` (`0x60873e60`),
  `updateThrough` `0x60877c18` and the path at `0x60878592`, so those CapThr paths use the same 640x360. No difference
  between start and update was found in CapThr; the only different geometry found is in the image job.
- The panel side (`0x60a319b4`, `0x60a31d39`) uses the panel's own aspect, not sid 270.

Whole-image scan for switches on 1/2/3/4/9 where 6/7 fall to a default. It covers compare chains and jump tables of the
shapes scanned, so it is not a proof of absence. None was shown to drive the plain live-view size:

| Site | 6/7 give | Role / verdict |
|---|---|---|
| `0x602e4381` (`0x602e430c`) | 4:3 column | size by sid 620 for three coordinate converters, probably Wi-Fi live view. Not the LCD view |
| `0x60884d4f` (`0x60884d4b`) | 0 = same code as 4:3 | field +60 of the request built by `0x60889a61`; looks like recording / rec view. Not shown in live view |
| `0x6032e65f` (`0x6032e3f8`, "DiUP") | 255 | display-update record, code at +68. Reader not found. **Open** |
| `0x606a479f` (`0x606a4766`) | first (4:3) row of `0x607236cc` / `0x607236f4` | role not traced |
| `0x6054fd0c`, `0x6054fd75` | default | address range suggests exposure; not traced |
| `0x60bab28b` | no change | role not traced |
| `0x60d5321e`, `0x60ccd644`, `0x60d16ba0`, `0x60d8d152` | default | UI address range; not traced |
| `0x6017ea6e` | nothing written | its only direct caller is the `disp` debug command |
| `0x60893de1` | 640x360 | component size, 16:9. Fine |

Upstream's notes do not mention patching equivalents of these defaults (lead only).

**Second consumer of `T`:** `0x603641ad` (via `0x603642ba`, `0x603642dc`) fits a 640x480-class size to the ratio code bytes
of `T[id]`: id 6 -> 640x236, id 7 -> 640x274. It is used by ART-builder ops and the Soft Focus / Bloom output passes
(`0x60364453`, `0x60364eda`, `0x603689b7`, `0x60369ba6`). With the 640x360 box these disagree too; with the fix in
section 4 they agree to within 4 lines.

**Refuted as the cause:** op `0x60363e18`, appended to the work list for every id other than 1 (`0x603624a1`), makes a
half-size copy of a buffer and reads no aspect table.

## 3. Question 3: can a Caduceus look hook cause it?

**No evidence for it, and not needed.** The camera shows the squish in Natural. A text search of caduceus, grain*,
halation*, gamma, video_rot, art_ux, art_filter, base_curve and sharp_off for aspect terms, 640/480/360 constants and the
geometry functions above found no live-view geometry use (the only 640 is a grain buffer constant). In the xpan2 recipe
the only edits in the job code ranges checked are the two work-list hooks `0x60362471` and `0x6036248a`; they choose
passes, not sizes. The module that matters is `feature_aspect_pano` itself.

## 4. Fix spec

**Recommended, fix B: CapThr box = XPan, matching the crop.** Result: a true XPan / 21:9 band, undistorted. Data plus dead
case blocks rewritten in place, all Sec 5. No hook, no new space, no section gate.

Each 20-byte block replaces the unreachable 5:4 / 7:6 / 6:5 / 7:5 cases (ids 5..8). Entry +0 is id 6 (640x240), entry +5
is id 7 (640x272). All numbers are stock-relative: the module currently points entries 6/7 at the 16:9 case, so
replace the `LV_SWITCHES` edits rather than adding to them.

| Switch | Block address | Stock 20 B | New 20 B |
|---|---|---|---|
| S7 getOutputSize | `0x6087bd4e` | `2c8002ca142c3002ca232c4002ca1e2ca002ca19` | `2df000ca052d10012c8002422c4630ca23cbcbcb` |
| S8 FineZoom | `0x6087c054` | same bytes | `25f000ca052510012c80024228472cca23cbcbcb` |
| S9 getTakeAreaSize | `0x6087c54a` | same bytes | `2df000ca052d10012c800242304634ca23cbcbcb` |

| Switch | Jump table, entries 5..8 at | Stock entries | New entries 5, 6, 7, 8 |
|---|---|---|---|
| S7 | `0x60af3580` | `0x6087bd4e`, `..53`, `..58`, `..5d` | `0x6087bd76`, `0x6087bd4e`, `0x6087bd53`, `0x6087bd76` |
| S8 | `0x60af35ac` | `0x6087c054`, `..59`, `..5e`, `..63` | `0x6087c07c`, `0x6087c054`, `0x6087c059`, `0x6087c07c` |
| S9 | `0x60af35d8` | `0x6087c54a`, `..4f`, `..54`, `..59` | `0x6087c572`, `0x6087c54a`, `0x6087c54f`, `0x6087c572` |

Block logic: `mov 240,r; bra +5; mov 272,r; mov 640,d0; store W; store H; bra join; nop x3`, with r = d1 (S7, S9) or
a1 (S8), the register the stock 1:1 case uses the same way. Joins: `0x6087bd80`, `0x6087c086`, `0x6087c57c`. Checked with
a small script model: all three give 640x240 / 640x272 at the right stack slots. Not assembled, not run in om-emu.
The implementer should assemble and audit the blocks and run S7..S9 natively for ids 1, 2, 3, 4, 9, 10 (unchanged).

Leave alone: ratio pairs `0x60245f70` / `0x604e2006`, bounds `0x604db692`, AF rows/columns, AF windows and the five AF
hooks all stay 16:9, because the Sec 4 pair dispatches (upstream's crash class) read the pair.

Risks of fix B:
- AF frames, touch AF and metering marks are placed on a 16:9 grid over a narrower band. Expect vertical offsets and
  top/bottom AF rows outside the picture. This port's mix of a 16:9 pair with an XPan box has never run on a camera.
- Magnify / fine zoom (S8, S9) changes as well.
- If another 16:9 input also sizes the view, some distortion remains.

**Fallback, fix C: 16:9 live view.** In `0x60363560`, for class >= 8 and id 6/7, use `T[3]`. It must not touch classes 0..3
(stills), so `T` itself cannot be put back to 16:9. Space looks sufficient in place (`0x60363567..0x6036359d`: branch to the
shared `ret` at `0x603635cd`, merge the four class compares), Sec 2, no gate; it still has to be written and assembled.
AF overlay stays correct, but the ART / Bloom passes (`0x603641ad`) would still disagree. Only worth it if fix B's AF
offsets are unacceptable.

## 5. Discriminators

On the flashed `v0.5.0-test-xpan2` (no new build), in Natural:

| Check | Section 1 cause predicts | If not |
|---|---|---|
| A. Point at a round object, Panorama, then Wide, then 16:9 | width/height about 0.66, 0.76, 1.0 | same squeeze for both, or stretched wide: other cause |
| B. Shape of the picture area in Panorama | 16:9 frame, bars as in 16:9 | 4:3 frame: window is wrong too, trace DiUP `0x6032e3f8` |
| C. Compare the top/bottom scene edges in live view with the saved JPEG | same edges: live view already shows only the XPan band | live view shows more height: crop is not from `T`, section 1 is wrong |
| D. Switch 16:9 -> Panorama while live view runs | squeezed after the switch, perhaps after a short delay | correct until restart: start-up state matters |

**C is the decisive one**, A is the quickest. Optional: a Glow look in Panorama, to see whether the ART passes add to it.

Build worth making: a tagged test build with fix B only (for example `v0.5.0-test-xpan3`).
- Undistorted XPan band: cause confirmed; next decide on the AF overlay offsets.
- Still squeezed by the same amount: the box is not S7; look at the display-update path (`0x6032e3f8`, `0x6032f76a`).
- Squeezed the other way (too wide): the crop is 16:9, not `T`; go back to the 16:9 box and drop section 1.

## 6. Next steps for a fresh agent

1. Get answers to A..C before building, if possible.
2. Implement fix B in `feature_aspect_pano`, replacing the `LV_SWITCHES` edits; extend `verify_xpan_emu.mjs`.
3. Cheap extra evidence: run `0x60363560` natively in om-emu on a synthetic class-8 job with ids 3, 6, 7.
4. If fix B fails: find the reader of the DiUP aspect code (+68) after `0x60175b44` -> `0x601853ad` -> `0x60186201`.

## 7. Symbols to add

All from disassembly only. `T` row 0 is empty; a row is `{u16 w, u16 h, u8 ratioW, u8 ratioH}`.

| addr | name | kind | status | notes |
|---|---|---|---|---|
| `0x604eab8c` | aspect_whcode_table | table | analysis/guess | `T`, 6 B per id 0..10 |
| `0x6035cc67` | aspect_whcode_get | func | analysis/guess | d0 id, d1 0 (1/2 = movie rows) -> a0 row; 23 direct callers |
| `0x60363560` | job_crop_scale_by_aspect | func | analysis/guess | a0 job, a1 &w, d0 &h; scales by T[id]/T[1]; skips class 4..7 |
| `0x603751a6` | job_main_pass | func | analysis/guess | calls the crop scaler at `0x603752f6` |
| `0x60376acf` | lv_job_main_op | func | analysis/guess | op in the plain LV work list, calls `0x603751a6` |
| `0x603c245f` | job_class_get | func | analysis/guess | d0 job type, d1 mode -> class; `0x3x` default 8 |
| `0x603641ad` | job_output_size_by_aspect | func | analysis/guess | class 8: size class fitted to the T ratio bytes |
| `0x6035ccb5` | job_size_class_get | func | analysis/guess | d0 0..3 -> `0x604eabce` {640x480, 640x480, 800x600, 1024x768} |
| `0x6087bbf0` | capthr_get_output_size | func | analysis/guess | real entry; S7 inside |
| `0x6087b1eb` | capthr_aspect_get_still | func | analysis/guess | sid 554 or sid 270 |
| `0x6087c746` | capthr_fill_through_info | func | analysis/guess | sizes + aspect byte +46, movie resolution +47 |
| `0x60877c18` | capthr_update_through | func | analysis/guess | named by its log string |
| `0x6032e3f8` | display_update_diup | func | analysis/guess | aspect code +68, 255 for ids 5..8 |
| `0x602e430c` | remote_lv_size_by_aspect | func | analysis/guess | sid 620 x aspect -> `0x604da98c` rows; unknown id -> 4:3 |
| `0x60884d4b` | rec_request_aspect_code | func | analysis/guess | unknown id -> 0, the 4:3 code |

## Camera status (2026-12-15, `camera-tested`)
Fix B is confirmed on camera (`v0.5.0-test-v2`): XPan live view no longer squishes, top and bottom match the saved JPEG, menu labels fixed. Remaining faults: the Super Control Panel shows 4:3 as the current aspect while XPan is active; tap-to-focus misses while half-press focus hits. Not reported: 21:9 separately, JPEG sizes, other aspects. See `xpan_scp_tile.md` and `xpan_af.md` (research in progress).
