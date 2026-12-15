# Photo borders (#144): independent safety review

Reviewed: `feat/144-photo-borders` at `56038e7` (`git diff feat/v050-v2-default...56038e7`), compared with rc5 (`release/v0.5.0`).
Evidence is `analysis/guess` (source, stock disassembly, a separate geometry model) unless marked `emulator-only`. Nothing is camera-tested.

**Status: main findings complete; emulator re-run pending (see the end).**

## Verdicts

| Part | Verdict |
|---|---|
| Phase 1 (JPEG border) | **Safe after changes** R1 and R2. Do not flash it without the rc5 job-type gate. |
| Sidebar (6th row) | No fault found in the hooks. Camera check needed for the display. |
| Phase 2 (live view) | Design and hook sites are sound. The code at `56038e7` is unfinished and needs its own test run. |

## Required changes

| # | Change | Where |
|---|---|---|
| R1 | Merge rc5 first and keep `ENABLE_STILL_ONLY_FX` in `hl_wl`, `gr_wl` and `hlc_sf_final`. Make `feature_border` refuse to build without `feature_movie_still_fx`. | `feature_border/patch.py`, `modules.json`, `build_em10iv.py` (`--no-movie-still-fx`) |
| R2 | Reject the buffer if `phys & 3 != 0` or the pitch in pixels is odd. | `border.s`, record checks in `bd_run` |

Recommended, not required:

- R3: lower `BD_BUDGET` from 24000 to about 6000 pairs (section 3).
- R4: add tests for movie job types with Border on, a misaligned buffer, and a full 5184 x 3888 buffer.
- R5: correct the docs. `photo_borders_lv.md` 5.1 says only `P+0..39` is used; `feature_art_ux` uses `P+40..248`. `P+250` is still free.

## 1. Memory writes

**The painted area cannot leave the image buffer.**

- **Buffer:** record `0x1000` of the job (`job + 6592 + 88 * idx`, `idx < 48`). `sf_blend_intermediate` (`0x6036aca8`) allocates it just before the border runs.
- **Layout:** one interleaved plane, format `0x0302` (YCbCr 4:2:2, 4 bytes per 2 pixels). The `0x0c02` in the roadmap is wrong for this body. Any other format gives no border.
- **Dimensions:** W, H, pitch, size and address all come from that record. The allocator stores `pitch * H * 2` as the size, with pitch rounded up to 32 pixels.
- **Checks before the first write:** format, offsets 0, W 64..8192 and a multiple of 4, pitch >= W, H 64..8192, no 32-bit overflow, size >= pitch * H, address range inside the DRAM windows `hl_run` uses. A failed check means no border.
- **Crop:** `cr_bdc` only shrinks the area, then adds up to 32 rows or 16 pairs back, never more than it removed. Thickness is clamped to half the height and width.
- **Model check:** 772,800 combinations of W, H, aspect 0..9 and levels 1 and 5: 0 outside the buffer, 0 misaligned for an aligned buffer.

| Case | Result |
|---|---|
| Every aspect, XPan, 21:9 | Inside the buffer (model). Aspect id from `job+23`, the field stock uses for the output crop (`0x603642dc`). |
| M and S sizes | Inside the buffer; dimensions come from the record. The crop is computed from rounding rules checked for L only, so the edge may be a few pixels off. |
| Digital teleconverter | Inside the buffer. Where stock crops for it was not traced, so the border may be cut off or missing. |
| In-camera RAW edit | Never runs: playback jobs use key 1, the hook needs key 2 (`movie_4k_stutter.md`). Edited RAWs get no border. |
| Rotated shots | Assumed stored in landscape with an orientation tag; not traced. No write risk. |
| Bursts | Each job has its own record; `bd_run` keeps all state on its stack. |
| Tiled or split jobs | None found on this path. A tile would get its own border: wrong picture, no stray write. |
| Unexpected aspect id | Falls back to the aspect setting, then to no crop. |

**R2, alignment.** `bd_fill_span` writes 32-bit words. `hl_run` writes bytes, so its camera-tested checks never had to cover alignment. A misaligned word write can raise an exception. Stock's 32-pixel pitch makes this unlikely, but nothing checks it.

## 2. When it runs

Path: `hl_wl` adds the Soft Focus passes if glow, halation **or border** is on; their last step is `hlc_sf_final`, which calls `bd_run`.

- **With glow, halation and grain all off, the border still runs.** `ux_hl_should_run` returns 1 and the blur weight is 1024 (neutral).
- **Not reached:** RAW data (the hook works on the developed YCbCr buffer), live view `0x0030` (uses `lv_soft_focus_stage_b`), Color Creator (key 11), empty ART slots, no `LOOKS.BIN`.
- **Reached without the rc5 gate: movie jobs.** The branch still has the old gate, which lets `0x2002..0x2005` and `0x32..0x3f` through. With Border on, every such frame would get the Soft Focus passes and the CPU fill. This is the 4K stutter cause again, now triggered by Border alone.
- **After merging rc5:** no new gate is needed. The border call must stay after the type check in `hlc_sf_final`, and `ux_hl_should_run` must stay behind the check in `hl_wl`. Both are true if the rc5 hunks are kept.
- **Thumbnail, preview and rec-view image:** expected to show the border if they are made from the same output; not traced.

A trial patch onto rc5 applies cleanly to `border.s`, `halation_cpu.s`, `art_ux.s` and `art_ux/patch.py`. Hunks fail in `e140.json`, `modules.json`, `halation_cpu/patch.py`, `build_em10iv.py` and `check_release_audit.py`; these need a manual merge.

## 3. Time and cache

| Level 5, L | Pixel pairs | Data | Bus locks |
|---|---|---|---|
| 4:3 | 2,473,896 | 9.9 MB | 103 |
| 3:2 | 2,272,424 | 9.1 MB | 95 |
| 16:9 | 1,837,512 | 7.4 MB | 77 |
| XPan | 1,142,496 | 4.6 MB | 48 |

- **CPU time:** about 10 M instructions for 4:3. Estimate: 0.05 to 0.2 s per photo. The clock and memory speed are not known.
- **Added passes:** Border alone also switches on the Soft Focus hardware passes, as halation does. Their cost per photo is not known and may be larger than the fill.
- **Watchdog:** `feature_halation_cpu` raises it from 10 s to 30 s (`0x6005b241`, `0x6005bcfd`), and the border module depends on it. The border is far below that.
- **Bursts:** the work is done inside the job, so a burst gets slower instead of overrunning. How much needs a camera.
- **Interrupts:** `bus_lock` (`0x6006a932`) masks interrupts through PSW. One lock covers 24,000 pairs (96 KB), an estimated 0.5 to 1 ms. Halation releases after 2,800 pairs of heavier work. R3 brings the border within that range.
- **Cache:** handled. `bd_close` runs `cache_flush` (`0x60066593`) or `bus_modeset`, which calls it, before each unlock and before `E140_SF_OUT` reads the buffer. The map, flush and unlock code matches `halation_cpu`, whose photos work on camera.

## 4. Setting storage

- **Free in stock:** no literal `{0xF5F1, 11}` exists in the firmware. The known readers use idx 5, 21 and 22. Idx 10..18 belong to ART filters this body lacks. A computed index cannot be ruled out statically.
- **sid 878 users:** the sid table, its validator, the menus, and a small class at `0x60925161` / `0x6092516f` that only carries or compares the id. The all-settings lists also contain it (for example `0x604832f0`).
- **Precedent:** Sharpness uses the neighbouring slot the same way (sid 877, idx 10).
- **Kept correctly:** expected, because the key is an existing 25-byte stored array. Power-off persistence needs a camera.
- **Stock restored later:** harmless. Stock maps sid 878 back to `0xF5E1[6]`, which the border never writes, and does not read `0xF5F1[11]`. Not traced: whether Custom Mode saves by sid; if so, a border value could return as Diorama II's Add Effect.
- **Out of range:** values above 10 read as Off in `ux_border_level`; `bd_run` also rejects levels outside 1..5.
- **Validator list:** stock data in Section 2 (`0x604cdf07`, 0..10), so it is loaded early enough.

## 5. Hooks

### Sidebar

All sites match the stock bytes. `fw.py xref` finds no branch into the displaced bytes; the only inner targets come from the displaced branches themselves.

| Site | Bytes | Result |
|---|---|---|
| `0x60de29ae` | 6 | Jumps to `0x60de29c6` with d0 = sid 280, d1 = 6, a2 = model + 88, as stock expects. Bracketing still clamps to 2 rows. |
| `0x60d5e891` | 10 | d2 kept; d0 is dead at both resume points. |
| `0x60d5a5ef` | 5 | a2 = a3 = 0 restored; d0 = 5 for the compare at `0x60d5a613`. |
| `0x60d5a30c` | 6 | Same registers as the displaced code. |
| `0x60d5a0bf` | 10 | Resumes at `0x60d5a332`, which reloads what it uses from the stack. |
| `0x60d5e740` | 5 | d0 and d1 stay extended for the compare at `0x60d5e753`. |

- The calls use the free call slot at `(0,sp)`. The stock functions return with `ret`, which takes the address from the stack, so a changed MDR does no harm.
- `ux_sb_update_border` writes strip slots 1..7 of 9, inside `disp_info`. Its label call matches stock at `0x60d5d0d2`.
- **Off:** without `--border` the hooks are not built. Without `LOOKS.BIN` each hook follows the stock path.

### Phase 2

| Site | Bytes | Result |
|---|---|---|
| `0x60e2755c` | 8 | Whole stock function (a stub that writes 0). One reference, the builder table. The 40-byte frame is balanced. |
| `0x60d9a1b6` | 7 | The function does not save d3. The code handles this with a helper that does. Resume needs d2 and a3; both are kept. |
| `0x60d058a0` | 8 | d0 = `(a1)` on resume, as stock needs. Both returns use the stock 40-byte frame. |

- **How often `0x60d058a0` runs:** once per icon drawn, from four callers (`0x60cfeacc`, `0x60d05b4d`, `0x60d373a7`, `0x60d44043`), on every screen that draws icons. Other icons pay about 7 instructions. That cannot slow a screen noticeably.
- **Other screens:** the paint runs only when a1 equals the module's own pointer, which only widget 29 gets.
- **Conflicts:** none. `osd_icon_hook` (`0x60d05896..0x60d0589f`) resumes at `0x60d058a0` with a1 and a3 intact. The XPan label resolver (`0x60d0c509`) is a different function. rc5 has no hook at the three sites. The SCP tile uses `P+240..248`; the border uses `P+250..251`.
- **Open:** widget 29 covers the full screen and each update redraws it. Draw order against other live-view icons, and flicker, need the emulator and a camera.
- **Off:** the builder writes 0, and stock then hides widget 29.

## 6. Space

| Range | Owner | Border |
|---|---|---|
| `0x61225000..0x61227000` | v2 allocator; rc5 uses it up to `0x61225df3` | Free: 4,621 B. Border needs about 2.4 KB plus 40 B more for `.hlc_entry`. Fits. |
| `0x6122a100..0x6122ad80` | Popup table, 117 entries, ends `0x6122abf8` | 392 B left. The new limit stops at `ir_swap`. |
| `0x6122ad80` | `feature_ir_swap` | No overlap |
| `0x61229600..0x61229e00` | XPan SCP tile | No overlap |
| `0x61225d98..0x61225df3` | Movie rate | Allocator-placed, so it moves; no overlap |
| `0x61228800..0x61229000` | Crash logger | No overlap |
| `0x60210080` | Crash logger, Sec 1 tail | Border adds nothing there. rc5's own gates occupy `0x60210078..0x60210143`; this is a crash-logger merge issue (see `crash_log_review.md`). |

## What only a camera can show

- Photo time and burst rate with Border on and everything else off.
- Border edges in every aspect and in M and S, with the digital teleconverter, and in the preview and rec-view image.
- That movies are smooth with Border on (after R1).
- That the setting survives power-off, and what Custom Mode does with it.
- Sidebar row 6 by buttons, dial and touch. Live-view draw order, flicker and LCD / EVF switching.

## Done / Next steps

- Done: all six questions by static analysis; geometry model; trial patch onto rc5.
- Next: scratch build of `56038e7` and the border emulator test.
