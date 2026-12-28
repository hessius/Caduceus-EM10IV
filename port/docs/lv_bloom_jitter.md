# Live-view jitter with Glow = Bloom (#166)

Status: cause found by static reading and emulator, fix implemented, **`emulator-only`, not camera-tested**. Branch `claude/project-thread-o8to25`
(from v0.5.2-rc1). Labels: `camera-tested` / `emulator-only` / `analysis/guess`.

## Answer

- Symptom (`camera-tested`, reporter on v0.5.1): in ART, live view is very jittery when a look's Glow is Bloom or Bloom+. Calm while the shutter is
  half-pressed. Same look through Color Creator is fine (Color Creator never runs Bloom).
- **Likely cause (`analysis/guess`, numbers `emulator-only`): Bloom runs the stock Soft Focus pass at twice the frame rate stock allows for it.** Stock photo live view
  runs at 60 fps in most ART slots, but at 30 whenever the Soft Focus pass is active. We add the pass and left the slot at 60.
- Fix: a look that previews Bloom gets the stock Soft Focus rate (30). Option `--lv-bloom` / `--no-lv-bloom` turns the preview on or off; photos keep Bloom.
- Default: **on for the test build. The camera result decides**: fixed -> stays on; not fixed -> default off + follow-up issue.

## Evidence

`frame_skip_decide` 0x60318674 -> `imgpro_rate_calc` 0x60315d8b reads `art_movie_rate_table` 0x604e0f70 (20 filters x 10 Add Effects x 21 bytes; see
movie_4k_stutter.md). In `art_rate_pick` 0x603169b4 a non-movie record takes byte 0 (rec+276 bits 0-1 clear) or byte 1. Byte 0, fps:

| ART filter (picture mode) | No Add Effect | Add Effect Soft Focus (index 1) |
|---|---|---|
| Pop Art 100, Pale & Light 102, Vintage 121, Partial Color 122, Bleach Bypass 123 | 60 | **30** |
| Light Tone 103, Grainy Film 104, Dramatic Tone 109 | 60 | no entry (0) |
| **Soft Focus 101** | **30** | no entry (0) |
| Pin Hole 105, Diorama 106, Cross Process 107, Gentle Sepia 108, Key Line 119, Instant Film 124 | 30 | 30, 15 or no entry |
| Watercolor 120 | 15 | 15 |

Every 60 fps filter that offers Soft Focus as an Add Effect drops to 30 with it.

- `hl_wl_lv` adds the pass (job+16 = 0x80 -> 0x6036b00d / 0x6036ae94: one reduce + one full-frame blend) only for job type exactly 0x0030. `job_type_get`
  0x60321cc3 adds 0x100 when rec+276 != 0, so the preview exists only in the mode that uses byte 0 (60 vs 30).
- Half-press: 0x60315ede limits the rate to 30 or 15 when rec+281 has bit 1 or 2 set. If those bits are the AF state, this explains the calm (`analysis/guess`).
- Prediction: looks in slots whose stock rate is 30 or lower (Key Line, Cross Process, Soft Focus...) should not jitter, even on v0.5.1. Cheap to check on the camera.

Not shown: that the camera really misses frames at 60. om-emu has no image pipeline.

Refuted or not needed: `feature_movie_rate` lifting the limit in live view (it acts only when rec+176 == 1, movie). Stale-buffer and stabiliser theories were not
followed further: the rate difference alone separates our route from stock, which runs the same two stages.

## Fix (code in `feature_movie_rate/movie_rate.s`, marker module `feature_lv_bloom`)

1. `mr_a` (0x60315de6): photo live view with an active Bloom preview looks up filter 101 (Soft Focus), Add Effect 0, instead of the slot's own row.
2. `mr_c` (new site 0x6031871a, 8 B, gated): the stock change check 0x6031a666 compares picture mode, Add Effect, movie flag and so on, but not our Glow row. `mr_c`
   sets the same "recompute now" flag when the Bloom state changed.
3. `lb_state` tests the same conditions as `hl_wl_lv`. Its one state byte is 0x62669395, padding between the stock statics 0x62669394 (byte) and 0x62669398 (word): no
   reference in the image, untouched in the write-probe. It is real RAM; the image must never be written (v0.5.2_buttons.md). 0x6266939d looks like padding too but **is used**.

Option off: `hl_wl` has no live-view branch, neither rate change is assembled. `--no-movie-rate` and layout legacy also leave the preview out.
Installer: `lv_bloom` is the 9th stored option, so a release now builds 1024 combinations instead of 512, and `variants.json` doubles (about 23 -> 45 MB).

## Checks

`port/scripts/emu_harness/verify_lv_bloom_emu.mjs` (in the regression as `testLvBloom`) runs the whole stock per-frame function: stock 60/30/30; Bloom 30; Glow Off and
Clarity 60; a Glow change acts on the next frame and causes no repeated recompute; no LOOKS.BIN = stock; option off = no pass in live view, photos keep Bloom.

## Camera checklist

Pop Art is a 60 fps slot, Key Line a 30 fps slot. Image stabilisation on, photo mode dial on ART, card with the usual `LOOKS.BIN`.

Before flashing (optional, 1 minute, on the current firmware; tests the cause):

| # | Do | Expected if the cause is right |
|---|---|---|
| 0 | Glow = Bloom+ on a look in a Pop Art slot, then on a look in a Key Line or Cross Process slot | Pop Art jitters, the other does not |

After flashing `v0.5.2-lvbloom1`:

| # | Do | Expected |
|---|---|---|
| 1 | Look in a Pop Art slot, Glow = Off, pan slowly | Smooth, as before |
| 2 | Same look, Glow = Bloom, then Bloom+; hold still, then pan | No shaking; glow visible. Slightly less fluid than 1 is normal (30 instead of 60 fps) |
| 3 | Half-press and release a few times with Bloom+ | No jump or jitter |
| 4 | Glow Off -> Bloom+ -> Off in the Art menu without switching the camera off | Changes at once, no freeze |
| 5 | Take 5 photos quickly with Bloom+ | All saved, glow in the photos, live view returns |
| 6 | Turn the dial ART -> P -> ART, then a 10 s video with the look | Normal; video without glow (by design) |

Without the preview: `v0.5.2-lvbloom1-nopreview`. Both recipes have rc1's modules (IR swap row included); `v0.5.2-lvbloom1` adds only `feature_lv_bloom`. Rebuild: `build_em10iv.py --from-edits port/releases/<tag>/edits.json --dist dist/<tag>`. Their `variants.json` (45 MB) is not committed.

## Done / Next

- Done: cause, fix, option, installer question, emulator check.
- Done: full regression + binary audit PASS; the exact test recipe passes `verify_lv_bloom_emu`. `verify_glow_emu` cannot run on full releases, rc1 included: it expects Glow as the last row, but Noise Filter follows it. It passes on its regression target.
- Next: camera result from Jesper. Fixed -> keep default on, close #166 at release. Not fixed -> make `lv_bloom` default off in `build_em10iv.py` (the block that sets
  `args.lv_bloom = True`), open the follow-up issue, stop there (one bounded attempt was agreed).
