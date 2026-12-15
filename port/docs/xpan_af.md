# XPan / 21:9: tap-to-focus misses (cause and fix spec)

**Status (2026-12-15): cause found in the code and reproduced with native calls in om-emu; not proven on camera.**
Labels: `emulator-only` = firmware functions run natively on the `v0.5.0-test-v2` recipe; `analysis/guess` = disassembly only.

**Cause (likely):** the AF frame is drawn in the wrong place, not the focus. `display_frame` treats ids 6/7 as the old pillarboxed 7:6 / 6:5
aspects, while the picture fills the full panel width. The frame is drawn at 8/9 of its true distance from the centre. The focus point
computed from a tap is right and identical to 16:9. Fix: one 21-byte hook (section 4), tested in om-emu.

Camera facts (`camera-tested`, `v0.5.0-test-v2`): XPan live view is an undistorted wide band; tap-to-focus misses the tapped spot, half-press
hits. Not reported: direction and size of the miss, 21:9.

## Done / Next steps

Done: tap path, focus-point maths, band width, frame drawing, raw id, hook tested from a scratch spec.

Not done:
1. A complete tap in om-emu. Touches can be injected and reach the GUI, but the live-view hit test rejects them, because the hit rectangle
   (`0x6078d017` getMovableArea) comes back 0,0,0,0 without a live-view service. The steps after it were run one by one.
2. That the frame after a tap is drawn by `display_frame`, and that a normal tap goes through `selectDirectMove`: both `analysis/guess`.
3. Implement section 4 in `feature_aspect_pano` and add the section 5 test to `verify_xpan_emu.mjs`.

## 1. Tap path

**Correction:** the event is GUI index **71**, not 72. The rows at `0x60257ff4` are {index, event}: 49 RECEIVED, 50 MOVE_POSITION, 61 START_SHOOTING,
64 START_ZOOM_FRAME, 71 START_TARGET_AF (`0x200001a`), 72 END_TARGET_AF, 73 CHG_TOUCH_OPERATION, 74 MOVE_POSITION_AF, 75 START_ZOOM_FRAME_AF.

| Step | Address | What |
|---|---|---|
| Touch input | `0x60cd36ba` | raw panel x, y, 720x480 (`emulator-only`) |
| GUI hit test | `0x60ea482c` | rectangle from facade `0x607f40d7` vtable +212 (`0x607f59aa` -> `0x6078d017`), test `0x60d0c80d`; posts 71 at `0x60ea49e9`, 61, 64/75, 50/74 |
| GUI post | `0x60e92c1e` -> `0x60e93db7` -> `0x60cf31eb` | x, y unscaled (`emulator-only` for the events that were posted) |
| Frame move | `0x6087ca62` selectDirectMove | pad = (panel - take)/2; pct = (point - pad)*200/take - 100; then clamp to the aspect row `0x6087c7c6` |
| take | `0x6087c458` getTakeAreaSize | 4:3 frame as it would appear on the panel: 640x480 for narrow ids, 720x540 for full-width ids |
| Driver | `0x606d4d7a` | pct -> 640x480 full 4:3 frame, halved to 320x240 |
| Drawing | `0x60baacef` -> `0x60bab0e6` | 320x240 -> 360x240 panel grid, by aspect id |

The GUI does not convert the point; the aspect step is in `selectDirectMove`. No ratio pair, no 320x240 bounds. S9 (changed by fix B) only picks
narrow or full width there; 640x360, 640x272 and 640x240 all give 720x540, so fix B did not break the tap.

startTouchAF `0x60825f08` also converts a point, without an aspect step, but sends it on only when sid 25 == 2 and sid 1598 == 1.

## 2. Results (`emulator-only`)

Window size on the panel, getOutputSize `0x6087bbf0` (d0 = 1, d1 = 1): 4:3 720x480, 16:9 720x405, **XPan 720x270, 21:9 720x306**. The band is
**720 px wide**, not 640. (For 4:3 the function returns the whole panel; the picture inside it is 640 px wide.)

`display_frame` reads property `0x3081` (sid 270) in stills and passes it on unchanged (`0x60baa4d8..0x60baa530`, `analysis/guess`), so it gets the
**raw id 6/7**. LCD branch `0x60bab4c6`: subtract origin A[id] (`0x60ed05c4`), multiply by 9/8 for ids 2, 3, 10 only, add origin L[id] (`0x60ed082c`).
For 6/7 the result is x+20, y+0.

| Tap (panel px) | Focus pct, 16:9 / XPan / 21:9 | Drawn centre 16:9 | Drawn centre XPan and 21:9 | Error for 6/7 |
|---|---|---|---|---|
| 360,240 (centre) | 0,0 | 356,238 | 358,238 | none |
| 540,240 | 50,0 | 536,238 | **518,238** | 22 px inward |
| 450,300 | 25,22 | 446,298 | **438,292** | 12 px and 8 px inward |
| 200,330 | -45,33 | 194,328 | **214,318** | 14 px and 12 px inward |

(Drawn values are the converted point in px, 2 px steps; 16:9 and 4:3 show the normal rounding of 2 to 6 px.) In om-emu `selectDirectMove` returned x with
the sign flipped for every aspect: the mirror step `0x60873e03` was active there. The table has the sign turned back.

## 3. Predicted error on camera

The AF frame is 1/9 (11 %) too close to the centre and 1/9 too small, the same in XPan and 21:9. No error at the centre.
- Sideways: about 20 px of 720 halfway to the side, about 28 px at the furthest tap position, 40 px for a frame at the very edge.
- Vertically: about 15 px at the top / bottom edge of the XPan band, about 17 px in 21:9.
- The subject under the tapped spot should be in focus.

**If the photo is sharp somewhere other than the tapped spot, this defect is not the whole cause.**

Separate stock behaviour: with the default 10x setting the point is clamped to +-70 % of the half width, so a tap more than about 252 px from the centre
is pulled in, in 16:9 too. It is easier to hit in a wide XPan picture.

Half-press: targets near the centre have little error, so it looks right. A half-press target at the side should show the same offset. Not traced:
touch-shutter position, spot metering and AE marks.

## 4. Fix spec

No change to the tap side is needed: tap point and focus point already agree. Only the drawing has to follow, so one hook makes all three agree
for both ids. Enlarging about the centre is the same operation for every centred full-width band, so the 16:9 case is right for 6/7.

| Item | Value |
|---|---|
| Site | `0x60baacef`, function entry, Sec 6 |
| Stock bytes (6) | `f89614` movbu d1,(20,sp); `f89215` movbu d0,(21,sp) |
| New bytes | `dc<rel32>` jmp stub, `cb` nop |
| Stub (21 B) | `a506 c806 a507 c904 8503 f89614 f89215 dc<rel32>`: cmp 6,d1; beq +6; cmp 7,d1; bne +4; mov 3,d1; both displaced stores; jmp resume |
| Resume | `0x60baacf5` |
| Clobbers | flags; d1 for ids 6/7 (reloaded at the resume address). Stack and MDR untouched |
| Placement | Sec 6 ext, `0x6122b670` in the test; `0x6122b66c..0x6122b700` is unused in the test-v2 recipe and lies in the module's reserved window |
| Gate | none (Sec 6 site -> Sec 6 ext) |

With stub `0x6122b670` the site bytes are `dc81096800cb` and the stub ends `dc75f697ff`.

**Crash risk: low.** It passes a value stock already uses. Ratio pair, AF rows/columns, windows and the five AF hooks stay 16:9, so the upstream crash
class is not touched. Face frames and other output kinds go through the same function and get the 16:9 case too.

Rejected: moving the ratio pair to 65:24 / 21:9 with the Sec 4 driver hooks. The tap path does not read it.

## 5. om-emu test

Done once from a scratch spec (test-v2 recipe + hook), comparing before and after:
- Call `0x60baacef` with frame [0xf0, 44], d1 = id, a1 = x, stack args y, w, h, output kind; stop at `0x60baad60`; read four s16 at a0.
- Ids 0..10, output kinds 1 and 2, four points. **Ids other than 6/7: all identical. Ids 6 and 7: equal to id 3 in every case. No faults.**
- Example, frame 60x60 centred at 479,239 (the focus point of tap 540,240): before 245,105,30,30 = centre 520 px; after 253,103,33,33 = centre 539 px.

Also worth adding to the verifier: `0x6087bbf0` (band size) and `0x6087ca62` (tap -> pct) for ids 3, 6, 7. Touch injection: `s.input({type:'touch',
action:'down'|'up', x, y})`. Scratch scripts: xpanaf/t10.mjs, t11.mjs, t12.mjs (temporary, not in the repo).

## 6. Camera checks

1. Tap a small high-contrast object about halfway to the right edge, in XPan. Expected: the frame sits about 20 px towards the centre, but the object itself is
   sharp in the photo.
2. The same tap in 16:9: frame on the object.
3. The band should reach both side edges of the screen (720 px).

## 7. Other findings

- `0x60ccd5d9` starts the histogram with the 4:3 code for ids 6/7.
- Clamp rows for ids 6/7 are still the stock 7:6 / 6:5 rows (y limit of 4:3, +-70 % at 10x). In-band taps are not affected.
- `0x6032f8fe` (fit of an aspect into a display, table `0x604e4270`) returns 0x0 for unknown ids; no direct caller was found.
- `0x60bab28b`, "role not traced" in xpan_liveview.md, is an external-output branch of the frame drawing.
- `0x60dd0908` / `0x60dd1458` (AF target cycling) compare ids 9, 4, 3, 2 only. What 6/7 do there was not read.

## 8. Symbols to add

| addr | name | kind | status | notes |
|---|---|---|---|---|
| `0x6087ca62` | capthr_select_direct_move | func | emulator-only | a0 obj, a1 -> u32 {x, y}, d0; panel px -> pct |
| `0x6087c458` | capthr_get_take_area_size | func | emulator-only | S9 inside; a1 -> u16 {w, h} |
| `0x6087c7c6` | capthr_clip_row_get | func | analysis/guess | aspect row for sid 1415 / 100 |
| `0x60251d48` | touch_clip_tables | table | analysis/guess | pointer at +4*n, n >= 1; rows {u8 id, s8 x0,x1,y0,y1}; RAM `0x61faaa88` |
| `0x60872e20` | capthr_finished_af_update | func | analysis/guess | S6 inside |
| `0x60871b16` | capthr_convert_take_clip | func | analysis/guess | v*200/size - 100 |
| `0x60825f08` | capready_start_touch_af | func | analysis/guess | log "startTouchAF" |
| `0x6079433a` | hfw_touch_target_af | func | analysis/guess | log "touchTargetAf start" |
| `0x6078d017` | hfw_get_movable_area | func | analysis/guess | corners TL, TR, BL, BR |
| `0x60ea482c` | gui_lv_touch_hit_test | func | analysis/guess | posts the live-view touch index |
| `0x60e93db7` | gui_post_touch_event | func | emulator-only | d0 = 32, d1 index, a1 x, stack y |
| `0x60cf31eb` | gui_ca_notify | func | analysis/guess | a1 -> {event, params} |
| `0x60257ff4` | gui_touch_event_map | table | analysis/guess | {u32 index, u32 event}; RAM `0x61fb0d34`, 75 rows |
| `0x60553ca0` | fcs_touch_frame_set | func | analysis/guess | `*(0xa2786fc0)` +70..+78 |
| `0x606d4d7a` | fcs_af_point_get_320 | func | analysis/guess | pct -> 320x240 |
| `0x60baacef` | display_frame_convert | func | emulator-only | d1 aspect id |
| `0x60bab0e6` | display_frame_to_panel | func | emulator-only | d0 aspect id, d1 output kind (1 = LCD), a0 -> u16 {x,y,w,h} |
| `0x60ed05c4` | display_frame_area_320 | table | emulator-only | u16 {x0,x1,y0,y1}, 8 B per id 0..10 |
| `0x60ed082c` | display_frame_area_lcd | table | emulator-only | same, 360x240 grid |
| `0x60ccd5d9` | ui_start_histogram | func | analysis/guess | 6/7 -> code 0 |
