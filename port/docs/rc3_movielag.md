# rc3: 4K movie lag on v0.5.0-rc2 (~6 fps), triage

Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Static work only. No builds, no patch edits.
The analysis was cut short by the turn limit. The open items are listed at the end.

## Symptom (`camera-tested`, phase4 §25)

On `dist/v0.5.0-rc2/`, 4K 30p recording was "very laggy (~6 fps)". It is not known whether the live view, the
saved file, or both were affected. IR swap was built in. The test came just after XPan (Panorama/Wide may still
have been selected). A Caduceus look may have been active (unknown which, or whether it used Bloom/Halation/grain).
Reference: `v0.4.1-test-all` (full-art + IR + 4K 150M + video_rot, layout v1) passed §15 4K. fps was not
reported, and it is not known whether a look with effects was active then.

## What rc2 changed on the per-frame paths (diff of recipes v0.4.1-test-all → v0.5.0-rc2)

- Every image-pipeline hook site has the same displaced bytes. Only the gate address or target moved. The core
  (`cc_sel`, `cc_hl`, `fs_hook`, `art_key_hook`, `lv_mono_hook`) went from direct jumps into the Sec 1 tail to
  section gates (Sec 2 tail) into `0x61225000..`. Halation `hl_wl/hl_w/hl_c11` moved from the Sec 7 tail to
  `0x61225744..`. The halation_cpu pieces moved into `0x612258d4..0x61225dbd`.
- New in rc2, compared with test-all: full-ux CC entry (`cc_wb` hook in `wb_gain_calc` 0x603c2862, gated),
  `feature_aspect_pano` (about 150 table edits, including LV/CapThr output switches S7/S8/S9 for ids 6/7, AF and
  overlay hooks `af_sel/ag1/ag2/mt/sv` in Sec 6), `movie_log` (+929 writer, 0x6031c64e) and `rs_probe`
  (rs decider, capture only). Note: full-ux itself was camera-tested in v0.4.1 (§20), but only an FHD movie was
  checked there.

## Proven (static, on rc2 bytes = stock blob + rc2 `edits.json`, disassembled)

1. **Gates do not wait, poll or flush.** Every gate is
   `btst 1,(0xa272e475); beq stock; jmp target` + displaced stock + `jmp back` (checked: 0x61378d19 rot_disp,
   0x61378cff ir_swap, 0x6055b701 fs_hook; all gates share the same 7-byte prefix `fe0275e472a201`). The cost is one
   uncached byte load and two branches per call. No cache maintenance and no loop. "wait for all sections" in the
   recipe text is misleading: the gate is a single test. `analysis/guess` for timing, proven for shape.
2. **The 0x6122xxxx code is in the same cached DRAM view as all stock code.** `0x6…` is the cached view.
   `0xa…` = `0x6…` + 0x40000000 is the uncached alias (stock uses it explicitly, e.g. COPIED `0xa272e474`;
   `space_sources.md` §3; om-emu `dcache.mjs` CACHED 0x60000000..0x80000000). The Sec 6 extension is copied by the
   stock loader as part of Sec 6 (end word 0x600457cc). No literal for the CHCTR/MMU registers (0xc0000070/0x90) was
   found as code. The per-frame `gm_hook` (0x61228000), `ir_e` (0x6122ad80) and `rot_disp` (0x6122b400) already
   ran from that window in camera-tested v0.4.1-test-all and v0.4.1. Nothing supports "the window is uncached
   or slower". `analysis/guess` (strong).
3. **The job-type gate does not exclude movie-recording job types.** `job_type_get` 0x60321cc3 builds
   `type = (d1&0xF000)|(d0&0xF00)|(d2&0xF0)|(d3&0xF)`. When global `0x62669430 == 1` (getter 0x603218d1, setter
   0x603218c8, called from 0x6033a64d/0x6033b304/0x6033b6a8/0x6033c695) it returns **0x2000 | n** (n = 2..5 from
   the size code at job+882: 6→4, 3→3, 4/7→2, 8/9→5). Other branches: 0x30|n (LV/record), 0x40|… (recording),
   and the default 0x30|(job+881). Our gates in `gr_wl` (grain.s), `hl_wl` (halation.s) and `hlc_sf_final`
   (halation_cpu.s) reject only `(t&0xF00)==0x100`, `(t&0xF0)∈{0x10,0x20,0x40}` and 0x30/0x31. **A 0x200n job
   therefore passes as a "still" job.** In it, a look with grain / Bloom / Halation gets the Grainy-Film work list,
   SF passes (job+16 |= 0x80) and the **CPU halation** pass (seconds per still; WDT raised to 30 s for it).
   Also: 0x32..0x3f (record-path classes) pass by design.
   The meaning of `0x62669430 == 1` (movie? 4K?) is **not proven**: `analysis/guess`.

## Most likely causes (ranked)

| # | Hypothesis | Fits | Confidence |
|---|---|---|---|
| H1 | **Still-only effect passes (grain work list, SF bloom/halation, CPU halation) run on movie frames** because the job-type gate lets 0x200n (and 0x32..0x3f) through. It needs an ART look with grain/Bloom/Halation active in movie. Not layout-v2 specific: v0.4.1 had the same gate. test-all may simply not have had such a look active. | 6 fps = heavy per-frame passes; "look may have been active" | medium, `analysis/guess` |
| H2 | **XPan state leaks into movie LV.** `aspect_pano` retargets ids 6/7 in the LV CapThr output switches (S7/S8/S9), S1..S4/S10 640-class switches, LV/AF ratio pair (.data) and AF hooks. rc2 LV in Panorama was already camera-proven broken ("squished into 4:3"). If movie LV/record still consults the still aspect, a mis-sized LV chain could drop frames. | Test came right after XPan; the only rc2 module that touches LV geometry | medium-low, `analysis/guess` |
| H3 | Stock behaviour: an ART-slot look in movie (ART filters in movie are "not 4K" / "frame rate may drop" on Olympus). | Same trigger as H1 | low-medium |
| H4 | Layout v2 / gates / Sec 6 ext slower (cache, polling, flush) | Contradicted by findings 1-2 | **low** |
| H5 | movie_log (+929 writer per settings message, 40 B; only Muted changes anything), rs_probe (capture only), video_rot (one jump-table step per AVM command) | Tiny code, not per pixel | low |

## Cheapest discriminating test (no flash first)

**Step 0, zero flashes, on rc2 (IR swap irrelevant to fps):** shoot 10 s 4K 30p clips and read
`ffprobe -show_streams` (r_frame_rate, nb_frames) plus visual smoothness, live view vs file:
- (a) still aspect 4:3, picture mode Natural (no Caduceus look), not Muted;
- (b) same, ART slot with a plain look (no grain/bloom/halation);
- (c) ART slot with a grain or Bloom/Halation look;
- (d) aspect Panorama, Natural.
Reading: lag only in (c) → H1 (or H3 if a stock ART filter in 4K lags too; check one stock ART filter). Lag only in
(d) → H2. Lag in (a) → a global rc2 regression: go to builds.

**Only if (a) lags, 2 builds (IR swap off):**
- A = rc2 minus `--xpan` minus `--movie-log` minus `--rs-probe` (layout v2 kept);
- B = A with `--layout legacy`.
A lags and B not → layout v2. A fine → bisect xpan vs movie_log in one more build.

## Recommended for rc3

- Tighten the shared job-type gate in `gr_wl`, `hl_wl`, `hlc_sf_final` (and the grain alloc/free/sel paths)
  to an **allow-list of still capture types** instead of a deny-list. At minimum, reject `t & 0xF000` (0x200n) and
  cap CPU halation to non-0x3x types. The exact still types must be confirmed in om-emu (S2 still job types)
  before the change. Implementation is patch-implementer work, then an om-emu job-type matrix check.
- Ship rc3 movie tests with a look that has grain + Bloom/Halation in ART, 4K and FHD, and report the fps of the file.
- Keep XPan out of rc3 until its LV bug (§25) is fixed. That also removes H2.

## Unresolved

- Meaning of `0x62669430` (writers 0x6033a64d..0x6033c695 not traced). Whether movie frames reach the work-list
  dispatch 0x60362471 / SF final 0x60365d97 at all (om-emu cannot record movies).
- Which job type 4K recording frames carry. Whether movie LV/record reads the still aspect (H2).
- The user's exact settings during the lag (look, aspect, picture mode).

## Follow-up on H1 (job types), 2026-12-14

All static analysis on E140 stock bytes. Labels per item.

### 1. What `0x62669430 == 1` means (the 0x200n branch): NOT decided

- Setter `0x603218c8` (`mov d0,(0x62669430)`) and getter `0x603218d1`. No other literal reference
  (`0xa…` alias: 0 hits). Set to 1 at `0x6033a64d` and `0x6033b304`, cleared at `0x6033b6a8` (after
  `call 0x6006d892`) and `0x6033c695` (after `movbu 1,(12,a2)`). `analysis/guess`, but the bytes are verified.
- Both setters allocate a 156-B message and post codes `0x20020002` / `0x20020007` (mailbox 0x2002 = MVR_MAIN on
  E-P7, events 13/17 per `refs/caduceus-ep7/docs/RE_LIVEVIEW.md` §2; event names are untraced there too), then use
  mailbox 0x2003 (`mov 8195,a0`; E-P7 0x2003 = MVR_MOVIE). The 0x2000 branch is E-P7's `0x6031353f == 1` branch,
  whose meaning upstream also never traced. Getter has 24 call sites (LV/MVR code `0x60312933..0x6033dc2d`).
  **Reading: a special LV/MVR job mode, possibly movie-related; NOT proven to be 4K recording.** `analysis/guess`
- The movie-mode branch is proven by shape: in `job_type_get`, job+906 == 8 → **0x4n** (n from job+900:
  1/2/3/10). Every Caduceus gate rejects `&0xF0 == 0x40`, so if 4K recording frames are 0x4n (E-P7 FIRMWARE_GUIDE:
  "0x40 recording"), grain / halation / CPU halation **do not run on recorded frames**. `analysis/guess` (E-P7 [V]
  meaning, E140 shape matches).
- **Weakens H1** for the recorded file. It stays open for 0x200n jobs and for the 0x3n record-path LV types
  (0x32..0x35, low nibble from the size code), which pass every gate by design. That mirrors stock Grainy Film
  (`0x60366506`).

### 2. Do LV/movie jobs reach the hook sites?

- LV jobs reach the work-list dispatch `0x60362471`/`0x6036248a`: om-emu runs the LV 0x0030 bloom path through
  `hl_wl` (address_map.md §2.5, `verify_glow_emu` case 4). `emulator-only`. The movie-mode frame path was not
  traced. om-emu does not record movies. Not decided.

### 3. Still job types (for an allow-list)

- Still mapper `0x603f776e` (verified E140 disassembly; promote the `~job_type_map` lead): request kind (req+194)
  0x2001/0x2006 → **0x110 / 0x120** (when `0x603fa261() != 1`; kind+206 == 2 → 0x120), kinds 0x1008/0x1006 →
  **0x0000**, everything else → **0x1000**. Its 8 callers `0x603f0b0f..0x603fe82f` are all in the still-converter
  block. Burst, bracketing, anti-shock and silent go through this mapper (stock E-P7 proof in GRAIN_PORT T6). On
  E140 the drive modes were not traced individually: `analysis/guess`.
- `job_type_get` `0x60321cc3` (IPCR/LV side) can only produce 0x200n, 0x3n(+0x100) or 0x4n(+0x100). **Never 0x0000
  or 0x1000.** Proven by the final `or` of d1&0xF000 | d0&0xF00 | d2&0xF0 | d3&0xF: d2 ∈ {0, 48, 64}, d1 = 8192
  only with d2 = 0, d3 low nibble 2..5 on that branch.
- 0x110 / 0x120 are already rejected today (`&0xF00 == 0x100`), so no still that has effects today carries them.
- **In-camera RAW edit: job type not traced on E140** (E-P7 RAW edit is a separate constructor caller,
  `0x6060dbe3`). This is the gap for an allow-list.

### 4. The user's LOOKS.BIN (`camera_test/EM10MOD/LOOKS.BIN`, 384 B, v4)

- 4 looks: Portra Warm, Velvia Pop, Classic Chrome, Diag Shift. All have grain (+24), effect_id (+28) and strength
  (+29) = 0: **no grain, bloom or halation in the file.** With ART-UX the Grain/Halation/Glow sliders are per-slot
  camera settings (`UX_HL_SHOULD_RUN`/`ux_glow_lv`), so effects can still be active without LOOKS.BIN. This file
  does not rule H1 out. Ask the user whether any ART slot had Grain/Halation/Glow set.

### Recommended gate for rc3

Replace the deny-list in the still passes (`gr_wl` + grain sel/C1 paths, `hl_wl` non-LV branch, `hlc_sf_final`)
with: **`t = job+20 (u16); run only if t == 0x1000 || t == 0x0000`**. Keep the separate `hl_wl` LV-bloom case
`t == 0x0030` unchanged.
- Proof level: the still mapper's output set and the IPCR mapper's disjoint output set are **static, verified on
  E140**. That no other still/RAW-edit builder writes job+20 is **analysis/guess**. Risk: RAW edit may lose
  grain/halation (fail-safe, cosmetic).
- Cheaper alternative, if the allow-list feels too strict: only add `(t & 0xF000) == 0x2000 → stock` and make
  `hlc_sf_final` (CPU halation) allow only 0x1000/0x0000. 0x3n keeps stock-like grain/bloom; CPU halation can never
  run per frame.
- Required checks before shipping: om-emu S2 still (single, burst, bracket, silent) plus RAW edit with a
  grain+halation slot. Log the job+20 value seen at `0x60362471` and `0x60365d97` to confirm 0x1000/0x0000 on real
  paths (`emulator-only`). Camera: 4K and FHD clips with a grain+halation ART slot, file fps via ffprobe.
- 2026-12-15 camera: rc3-nolog 4K 30p smooth in legacy layout (no fps measured); --movie-4k-150 did not reproduce the rc2 lag, cause still unknown.

- 2026-12-15 camera: rc4 and test-v2 (150M) in Muted are much smoother but still drop frames at 4K 30p; with a film sim 4K is very laggy (test-v2) or stutters slightly less (probe-space, no 150M). See `movie_4k_stutter.md` (research in progress).
