# 4K 30p film-sim stutter: cause and fix spec (E140 v1.1)

Status: **implemented 2026-12-15, `emulator-only`** (branch `feat/v050-movie-rate`: modules `feature_movie_rate` = fix 1, `feature_movie_still_fx` = fix 2; both on by default for full-ux/full-art releases in layout v2; fix 1 is not included in layout legacy and the release says so; `verify_movie_rate_emu.mjs`). Not built as a release, not flashed. Labels: `camera-tested` / `emulator-only` / `analysis/guess`
(static reading of E140 stock bytes unless stated). Groundwork: `rc3_movielag.md`; this doc corrects it in three places (marked).

## Answer

- **Stock firmware divides the movie frame rate per ART filter, and our film sims sit in ART slots.** A stock table
  (`0x604e0f70`) gives 4K 30p a rate of 10 fps for Soft Focus, Watercolor and Instant Film, 6 for Key Line, 15 for Grainy
  Film and Gentle Sepia, 2 for Pin Hole and Diorama, and 30 for the rest. It looks only at the picture mode, not at the
  effect key, so a look that replaces Soft Focus still runs at the Soft Focus rate.
- With the shipped 4-look `LOOKS.BIN`, **Classic Chrome replaces Soft Focus (10 fps)**. Portra Warm, Velvia Pop (Pop Art I/II) and
  Diag Shift (Pale&Light I) get 30.
- Fix: skip the table for active looks (2 hooks), **and** keep grain/halation/glow passes out of movie (allow-list). Ship both together.
- 150M: files are complete (`camera-tested`). In-camera playback of them stutters; treat that as a known playback limitation.

## Measurements (`camera-tested`, coordinator: ffprobe + mpdecimate; 3840x2160, 29.97 fps, no timestamp gaps)

| Clip | Frames | Unique | Mbit/s |
|---|---|---|---|
| rc4, Muted (Log, 150M) | 360 | 360 | 139.7 |
| test-v2, Muted (150M) | 90 | 90 | 135.7 |
| probe-space, Muted (no 150M) | 120 | 120 | 92.9 |
| probe-space, film sim (no 150M) | 90 | **30** | 114.5 |

Film sim clip: each picture stored exactly three times, steady pattern. Grain and halation on "I think".

**The clip itself points to the Soft Focus slot.** Its `OLYM`/`prms` header (512 B, written at `0x603debd7..`) has ART code **1** at struct +190,
where the Muted clip has 0 (picture tone 2 against 3 = Muted at +192). `0x6031c8d8..0x6031c8f7` fills a struct with the same offsets and types from the
ART code table `0x604e3714`, where code 1 is Soft Focus only. The divider gives Soft Focus 10 fps at 4K 30p, exactly the measured rate.
(`analysis/guess`: the two structs match by offset and type; the copy between them was not traced.)

User test, 2026-12-15 (`camera-tested`, 4K 30p, by eye, build not stated): film sim in an ART slot with effects **off: choppy**; effects on: about equally
choppy; **Color Creator look: smooth**; stock ART filter not tested (every slot holds a look). This matches the divider and largely refutes hypothesis (b).

## Why one picture in three: the three hypotheses

| Hypothesis | Evidence | Verdict |
|---|---|---|
| (a) stock divider per ART filter | Table and two dividers below; emulator returns exactly 10 for three filters; a counter gives a perfectly steady 1 in 3; Muted never reads the table | **Very likely.** Rate shown in the emulator, and the clip header reads as Soft Focus. Not yet shown: a clip that becomes smooth with the divider bypassed |
| (b) our grain/halation/glow passes overrun | Gates do let movie jobs through (below), but an overrun would vary with the scene and would not give a perfect 3:1 | Not the cause: equally choppy with effects off (`camera-tested`). Real risk once the divider is gone |
| (c) cost inherited from the base ART effect | `art_key_hook` turns an active slot into key 2 (Natural), so the stock ART work list is not used | Not the cost, only the rate setting is inherited: that is (a) |

What each means: (a) bypass the divider; (b) gate change; (c) nothing extra. None of them is a hardware limit for our looks: Muted and
Natural-key jobs reach 30 fps.

## The stock divider

1. **Table `0x604e0f70`**: 20 ART rows x 210 B; each row = 10 Art Effects x 21 rate bytes. Picture mode -> row by `0x6031611f`, Art
   Effect by `0x60316bcc`, column by size code and fps in `0x603169b4`. Size codes (name table `0x604e0844`): 9 C4K, **8 4K**,
   5/6 FHD, 3 HD. Columns: FHD 60/50/30/25/24 = 2..6, HD 7..13, SD 14..16, 4K 30/25/24 = 17..19, C4K = 20.

   | Base ART filter (picture mode) | 4K 30/25/24 | FHD 60/50/30/25/24 |
   |---|---|---|
   | Pop Art 100, Pale&Light 102, Light Tone 103, Cross Process 107, Dramatic Tone 109, Vintage 121, Partial Color 122, Bleach Bypass 123 | 30/24/24 | 30/24/30/24/24 |
   | Grainy Film 104, Gentle Sepia 108 | 15/12/12 | 30/24/15/24/24 |
   | **Soft Focus 101, Watercolor 120** | **10/8/8** | 15/12/15/12/12 |
   | **Instant Film 124** | **10/8/8** | 15/24/15/24/24 |
   | Key Line 119 | 6/4/4 | 15/12/10/12/12 |
   | Pin Hole 105, Diorama 106 | 2 | 2 |

   Rows are for Art Effect = Off. A stock Art Effect lowers others too (Pop Art + Soft Focus effect = 10 at 4K 30p).
   FHD 30p is also reduced for the bad slots (15).
2. **Reader A** `0x60315d8b` (sole caller `0x60318753`): `0x60315de6 cmp 100,d3; blt 0x60315e50`. Rate -> `0x626693bc`;
   `0x6031878e..0x603187c2` lets 1 frame in (input rate / rate) through, the rest get skip code 37.
3. **Reader B** `0x60316716` (sole caller `0x6032b78e` in `rec68_movie_fill`, movie only): ratio `0x6203a178`, counter `0x6203a174`, skip code 42
   in A+644 -> rec+584.
4. At `0x603386e2`, rec+176 == 1 (movie) uses B's code and otherwise A's. `0x6033d78e` and `0x6033d9c3` always use A. Which one gates
   the recorded frames is not proven, so **both must be bypassed**.
5. Picture modes < 100 (Natural, Muted, **Color Creator 9**) never read the table (Monotone 12 has its own full-rate row).
6. `emulator-only`: both readers called in om-emu on the stock image at 4K 30p returned 100:30 **101:10** 102:30 103:30 104:15 105:2 106:2
   107:30 108:15 109:30 119:6 **120:10** 121:30 122:30 123:30 **124:10**.

## Per-frame cost of our hooks in movie (question 1)

| Hook | Work | Cost |
|---|---|---|
| `cc_sel`, `cc_hl`, `fs_hook`, `gm_hook` | Per parameter build, not per pixel: 12 sectors, one CCM, one 256-entry tone table; split tone 3 x 256 only when its source changes | Small (estimate, not measured) |
| `art_key_hook`, `lv_mono_hook` | Table lookup | Negligible |
| `hl_wl` (glow, halation, clarity) | Sets job+16 bit 0x80 -> Soft Focus entry for classes 4..8 (`0x6036ae94`/`0x6036b00d`): one reduce + one full-frame blend | **Extra hardware pass** |
| `gr_wl` (grain) | Grainy Film II work list -> grain combiner pass, plus a tile buffer | **Extra hardware pass + allocation** |
| `hlc_sf_final` (CPU halation) | Installed only for classes outside 4..8 (`0x60365d1d..0x60365d9d`) | **Never on movie frames** |

Stock itself rates Soft Focus at 10 fps and Grainy Film at 15 fps in 4K 30p, a strong hint that these passes do not fit 30 fps.

Job types (corrections to `rc3_movielag.md`):
- `job_type_get` `0x60321cc3` yields only 0x2002..0x2005 (`0x62669430 == 1`), 0x32..0x35 (rec+812 == 1), 0x40 (rec+906 == 8), or 0x30,
  the last three +0x100 if rec+276 != 0. The job+881 and 1/2/3/10 values go to a separate output byte, not into the type.
- **rec+812 == 1 is movie mode**: `0x60318386` copies it from rec+176 via `0x6032a17a`. 4K (code 8) -> type **0x35**. So movie jobs pass
  today's deny-list gates. An unknown size code (e.g. 5) falls back to 0x30.
- `job_class_get` `0x603c245f`: 0x200n and 0x3n -> classes 5..8 (live-view class), never the still classes. The "seconds of CPU halation per
  frame" form of H1 is therefore refuted.
- `0x62669430` is set right after the live-view job is deleted (`0x6033a5e1` -> `0x6033a64d`; also `0x6033b304`) and cleared at
  `0x6033b6a8`/`0x6033c695`. Likely "recording", not proven. Both job families are covered by the gate below either way.

## Where ART and Color Creator diverge

- **Decisive test: record picture mode >= 100**, at `0x60315de6` (rec+294) and `0x6031671f` (A+354, before it becomes the record). Color Creator is
  picture mode 9, so it never reads the table.
- It is **not** the effect key, class or work list: `art_key_hook` already gives an active slot key 2 (Natural) in `effect_key_map`, for movie jobs too. It is not +929/b6
  (that is only Log/Flat).
- Other `>= 100` tests on this path, not rate related: `0x60321390` (stock Art Effect flags), `0x60318ebc` (clears rec+895 -> live-view params
  +2138, meaning unknown). Neither explains a steady 1 in 3.

| Possible change point | Result |
|---|---|
| **Divider readers `0x60315de6` + `0x6031671f` (recommended)** | Removes exactly the fault. Picture mode, key, menu and metadata untouched |
| Mapper `0x603570f3` | Useless here: already maps to Natural, and the divider does not read the key |
| Picture mode in the record / message (A+354, rec+294 := 2 in movie) | Would also work and would drop the Art Effect flags too, but touches change detection (`0x603196b2`), clip metadata and every `>= 100` branch. Fallback only |
| Class / work list | No influence on the rate |

What the user gets: choose a film sim in an ART slot, turn the dial to movie, record at the full rate. No setting changes.
- **Kept in movie** (same hooks as on the smooth Color Creator path, all per parameter build): base curve, Blacks/Whites, hue/saturation/lightness, colour
  matrix, split tone; monochrome looks, as they are made from these. The E140 core applies no per-look white-balance shift on either path, so none is lost.
- **Lost in movie with part 2:** grain, halation, glow, clarity. The look file holds no sharpness item on this path; the camera's own setting applies.
- **Unchanged:** stills and stills live view (reader A tests the movie flag, B runs only in movie), slots without a look, ART menu and labels, Muted Log, Color Creator.
- Movie live view and file should match in colour and both lack the effects; stills live view still shows glow. Expected from the shared job types, not proven.

## Fix part 1: skip the divider for active looks

Both sites are in Sec 2. Displace 5 B, `jmp` disp32 (`dc`). Hook code must be in Sec 1/2, or behind a section gate.

| Site | Stock 5 B | Resume (stock) | < 100 | Active look | Live registers |
|---|---|---|---|---|---|
| `0x60315de6` (A) | `af 64 c0 68 8c` | `0x60315deb` with d0 = d3, **a0 = sp+40** | `0x60315e50` | `0x60315e88` | a3 = rec, d3 = picture mode, d2 = 0 must survive |
| `0x6031671f` (B) | `a0 64 c0 30 3c` | `0x60316724` with d0 = (5,a2), a0 = sp | `0x60316751` | `0x603167e2` | a2 = struct, d2 = d3 = 0 must survive |

d0, d1, a0, a1 are free. MDR need not be kept: both functions return with `ret` and make calls on the same paths.

```
rate_a: cmp 100,d3 ; blt 1f
        mov (176,a3),d0 ; cmp 1,d0 ; bne 3f          /* movie only: stills live view keeps the stock rate */
        call E140_RESOLVE_LOOK,[d2,d3,a2,a3],32 ; cmp 0,a0 ; bne 2f
3:      mov sp,a0 ; add 40,a0 ; mov d3,d0 ; jmp 0x60315deb
1:      jmp 0x60315e50
2:      jmp 0x60315e88
rate_b: cmp 100,d0 ; blt 1f
        call E140_RESOLVE_LOOK,[d2,d3,a2,a3],32 ; cmp 0,a0 ; bne 2f
        movbu (5,a2),d0 ; mov sp,a0 ; jmp 0x60316724
1:      jmp 0x60316751
2:      jmp 0x603167e2
```

- `emulator-only` check of exactly this code (40 + 32 B) with a **stub** in place of `resolve_look`: stub inactive = stock rates for all 19 picture modes;
  stub active + movie = the Natural result for all; reader A with the movie flag off = stock. d2/d3/a2/a3/sp preserved.
- **Corrected 2026-12-15:** an earlier version recommended taking the stock path when a stock Art Effect is set (`movbu (296,a3)` in A, `movbu (6,a2)` in B, != 0).
  That was wrong and was removed (`movie_glow_stutter.md`): a left-over stock Add Effect in a film sim slot (Split Glow, Grainy Film I, Add Effect 3) kept the
  stock divider at 10 fps. An active look runs no Add Effect pass in movie, so the test is not needed. No look -> stock path, which still includes the Add Effect.
- Fail-safe: no card or no LOOKS.BIN, or a slot beyond the file -> `resolve_look` returns 0 -> stock rate (Rule 8). A data-only edit of the table
  would break this: untouched stock filters would run unthrottled.
- **Space:** by the committed recipes, the Sec 1 and Sec 2 tails are full in rc4 (legacy); in test-v2 (layout v2) Sec 1 has about 1.7 KB
  free from `0x60210123`. In v2 the hooks fit there, but the core (`resolve_look`) is in the Sec 6 extension, so the call needs the COPIED check.
  Use `section_gate.py` templates for both sites. In legacy, bytes must be freed first.
- Risks: `resolve_look` runs per frame in the movie task (it uses the property getter, which stock calls in the same code area); real load at 30 fps is unknown.

## Fix part 2: still-only gate (question 3): adopt

| Place | Replace the deny-list with | Registers |
|---|---|---|
| `gr_wl` (site `0x6036248a`, grain.s 70-87) | `movhu (16,a3),d0; cmp 0,d0; beq 2f; cmp 0x1000,d0; bne gr_wl_stock; 2:` | d0 only |
| `hl_wl` (site `0x60362471`, halation.s 42-68) | `movhu (16,a3),d0; cmp 0x30,d0; beq hl_wl_lv; cmp 0,d0; beq 2f; cmp 0x1000,d0; bne hl_wl_stock_zero_d1` (keep the 0x30 test under `ENABLE_LV_BLOOM`) | d0; exits already reload d0 = 40642 |
| `hlc_sf_final` (word at `0x60365d97`, halation_cpu.s 52-69) | `movhu (20,a0),d0; cmp 0,d0; beq 2f; cmp 0x1000,d0; bne hlc_bail` | d0; a0 reloaded at 2: path and bail |

- Code gets shorter; no new sites, section changes or gates. `gr_alloc`/`gr_free`/`gr_sel`/`gr_c1` need no change (they act on the list `gr_wl` builds).
- **RAW-edit gap closed.** Job constructor `0x60361647` has 8 direct callers and no pointer references: LV/movie `0x60330195`, six still converters (`0x603f08d3`,
  `0x603f3baf`, `0x603f8b11`, `0x603fdb60`, `0x603fee89`, `0x603ff204`) and playback `0x6060d99c`. The last one writes type **0x0000** (`0x6060d97b`) and
  key 1. 0x0000 is allowed, and our hooks need key 2, so nothing changes there.
- Stills keep grain and halation: the still mapper `0x603f776e` gives 0x1000 or 0x0000 (0x110/0x120 are already rejected today). Burst, bracket and silent
  were not traced one by one: check in om-emu by logging job+20, then on camera.
- Lost in video: grain, glow, halation and clarity, in the movie live view and the file. Colour, tone, base curve and split tone stay.

Order: part 2 alone is safe but does not cure the 10 fps. Part 1 alone risks real overruns when effects are on. Ship both.

## Camera tests (question 5)

**Done by the user:** ART film sim with effects off = choppy, effects on = about equal, Color Creator look = smooth. As predicted.

**Cheapest open check, no flash:** one film sim from a **Pop Art** slot and one from the **Soft Focus** slot, effects off. Predicted 30 and 10. If the Pop Art
one is also choppy, there is a second cause besides the divider, and the fix below will not be enough. The user says every ART slot holds a film sim, while the
shipped file has only 4 looks: ask which `LOOKS.BIN` is on the card, and note the slot used.

Full list: about 5 s each, 4K 30p, panning, one build already on the camera (probe-space, or any with the 4-look file), Art Effect Off:

| # | Clip | (a) predicts unique fps |
|---|---|---|
| 1a | **Classic Chrome**, grain/halation/glow off | **10** |
| 1b | Portra Warm or Velvia Pop, effects off | **30** |
| 2 | The same two with grain + halation + glow on | Classic Chrome 10; the other: 30, or irregular drops = hypothesis (b) |
| 3 | Stock filters Caduceus does not replace: Key Line, Watercolor, Bleach Bypass | 6, 10, 30 |
| 4 | A Color Creator look | 30 |

Read each: `ffmpeg -i X.MOV -vf mpdecimate -an -f null -` (kept frames) against `ffprobe -count_frames -select_streams v:0 -show_entries
stream=r_frame_rate,avg_frame_rate,nb_read_frames,bit_rate X.MOV`. Note the pattern: steady 1 in N = divider, irregular = overrun.
If 1a also gives 30, (a) is wrong.

Workaround today: for 4K use looks in Pop Art, Pale&Light, Light Tone, Cross Process, Dramatic Tone, Vintage, Partial Color or Bleach Bypass slots, with effects off.

**One build:** layout v2 with part 1 + part 2; it is both the fix and the proof. Smallest test: (i) 4K 30p, 5 s, film sim in the Soft Focus slot and, if filled, in the Key Line
slot: smooth, colours as in stills; (ii) the same film sim with grain + halation on: smooth, no effects in the clip; (iii) a still with grain + halation: effects present;
(iv) Muted and Color Creator clips as before. Before that in om-emu: both readers with the real `resolve_look` and a loaded LOOKS.BIN, gate open and
closed, slot inside and beyond the file, and still jobs 0x1000/0x0000 against movie 0x32..0x35 and 0x2002..0x2005 in the three gates. om-emu cannot record a movie.

## Not proven

- That a look in a 30 fps slot is smooth today (the open check above). Which of the two dividers gates the file. Whether `0x62669430 == 1` means recording.
- Whether 4K 30 fps holds for an ART slot once the divider is gone (Color Creator being smooth is a good sign). `resolve_look` itself was not run inside the hooks.
- Older reports ("~6 fps" on rc2, "very laggy" on test-v2) have no clips, so they are not explained.

## Symbols to add

| Address | Name | Kind | Status | Notes |
|---|---|---|---|---|
| 0x604e0f70 | art_movie_rate_table | table | emulator-only | 20 x 10 x 21 B, fps by ART row, Art Effect, size/fps |
| 0x60315d8b | imgpro_rate_calc | func | emulator-only | Reader A; a0 rec, a1 &rate, d0 &rate2; `[d2,d3,a2,a3],64` |
| 0x60315de6 | art_rate_bypass_a | site | emulator-only | 5 B `af64c0688c`, resume 0x60315deb |
| 0x60316716 | movie_rate_query | func | emulator-only | Reader B; a0 struct, out +12; `[d2,d3,a2],72` |
| 0x6031671f | art_rate_bypass_b | site | emulator-only | 5 B `a064c0303c`, resume 0x60316724 |
| 0x603169b4 | art_rate_pick | func | emulator-only | Row + rec -> rate byte |
| 0x6031611f | art_picmode_to_row | func | emulator-only | 100..124 -> 0..19 |
| 0x60316bcc | art_effect_to_index | func | analysis/guess | 0..9 |
| 0x60318674 | frame_skip_decide | func | analysis/guess | Skip code 37 |
| 0x60361647 | job_ctor | func | analysis/guess | 8 direct callers |
| 0x6060d99c | raw_edit_job_ctor_call | site | analysis/guess | Type 0x0000, key 1 |
| 0x604e3714 | art_code_table | table | analysis/guess | 3 B per ART row (variants I/II/III); Soft Focus = 1 |
| 0x604e0844 | mov_pixel_size_names | table | analysis/guess | 9 C4K, 8 4K, 5/6 FHD, 3 HD |

## Implementation notes (2026-12-15, `emulator-only`)

- Fix 1: `port/patches/feature_movie_rate/` (91 B in the v2 Sec 6 extension window + two 29 B gates in the Sec 1 tail, found by `section_gate.py` through the two new `JMP_TEMPLATES`; never Sec 7). Calls the real core `resolve_look` (`call ...,[d2,d3,a2,a3],32`: returns a0/a1/d0/d1, restores d2/d3/a2/a3; MDR is overwritten by the call but dead on every path). Adds the recommended stock-Art-Effect check (rec+296 / struct+6 != 0 keeps stock). Reader A is also movie-only (rec+176 == 1).
- Fix 2: marker module `feature_movie_still_fx` switches `gr_wl`, `hl_wl` and `hlc_sf_final` to "job type 0x1000 / 0x0000 only" (hl_wl keeps 0x0030 for the live-view glow preview). Without the marker the three modules assemble byte-identically to before. `hlc_sf_final` is covered by the build/audit only; om-emu has no movie CPU-halation harness.
- Build options: `--no-movie-rate`, `--no-movie-still-fx` (and explicit `--movie-rate`, `--movie-still-fx`). Legacy layout: `--release` leaves fix 1 out, prints a warning and writes it as a NOTE in README.txt / BUILD_INFO.txt; explicit `--movie-rate` there fails as a fit error.
- Camera test still open (the list above).
