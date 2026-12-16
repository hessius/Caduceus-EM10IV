# "Split Glow" stutters in 4K on rc5, and recording aborts with the dial on ART (E140 v1.1)

Status: research complete for part A, part B open (2026-12-15). Fix not built. Labels: `camera-tested` / `emulator-only` / `analysis/guess`
(static reading unless stated). Groundwork: `movie_4k_stutter.md`.

## Answer

- **Part A, very likely cause:** the Grainy Film I slot holds a left-over **stock Add Effect (value 3)**. `movie_rate.s` deliberately keeps the stock
  divider when that byte is not 0, so the slot runs at the stock 10 fps. The look's own glow (`effect_id` 1) is not involved.
  Not read directly: the setting's value on the user's camera. It is inferred from the frame rate.
- **Fix:** delete the Add Effect test in both hooks. An active look runs no Add Effect pass in movie, so nothing else has to be switched off.
- **Part B:** cause of the abort **not shown**. No Caduceus hook that depends on the dial was found, and no stock ART block either.

## Part A: evidence

1. **Slot.** `resolve_look` uses look n for slot n and ignores `slot_mask`. Split Glow is look 7 = slot 6 = Grainy Film I; Ektar 100 is slot 1 (Pop Art II),
   Faded Film slot 14 (Cross Process II). The clips agree (`camera-tested`): the ART code in the `prms` header (struct +190) is 0x10 / **0x06** / 0x1f, which
   table `0x604e3714` (3 B per ART row) gives for Pop Art II / **Grainy Film I** / Cross Process II.
2. **Pattern** (`camera-tested`). PC150076: a new frame every 3rd frame through the whole clip. My count gives about 90 of 270 unique, so the
   coordinator's 101 is most likely a threshold effect, not a faster part.
3. **Rate table** `0x604e0f70`, 4K 30p, by Add Effect index (0 in the table = combination not offered):

   | Row | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
   |---|---|---|---|---|---|---|---|---|
   | Grainy Film | 15 | - | 15 | **10** | 15 | - | - | - |
   | Pop Art | 30 | 10 | 30 | 10 | 30 | 30 | 10 | 10 |
   | Cross Process | 30 | - | 30 | 10 | 30 | - | 10 | 10 |

   For Grainy Film only Add Effect 3 gives 10 fps. Without an Add Effect the stock path would give 15 (1 in 2).
4. **Source of the byte.** Grainy Film I Add Effect = sid 371 = prop `0x44D1` idx 4, allowed values [0, 2, 4, 3]. The settings snapshot reads it at
   `0x60c662a7`. The movie path copies A+356 to struct+6 at `0x6032b74d` (reader B); reader A takes rec+296 (`0x60315db2`). The copy from the
   setting to A+356 was not traced. No Caduceus patch writes `0x44D1`, and nothing connects it to the look's `effect_id`.
5. **`emulator-only`:** reader B `0x60316716`, 4K 30p, committed rc5 recipe + starter LOOKS.BIN, rate for Add Effect 0 / 2 / 3 / 4 (0 = no divider):

   | Image | Grainy Film I | Pop Art I |
   |---|---|---|
   | stock | 15 / 15 / **10** / 15 | 30 / 30 / 10 / 30 |
   | rc5 | 0 / 15 / **10** / 15 | 0 / 30 / 10 / 30 |
   | rc5, Add Effect test overwritten with `nop` | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |

   Reader A returned 60 in every case, stock included, so my test record did not reach its divider. The fix in A rests on code reading.

How the value got there is unknown. #137 was the same kind of left-over (a Frame effect on Pop Art I). With a look active the Add Effect row is replaced
by Grain, so it can be neither seen nor cleared.

| Hypothesis | Expected pattern | Verdict |
|---|---|---|
| 1. Glow preview pass overruns | irregular | Refuted by the clip. Also by code: 4K movie jobs are type 0x35, not 0x30 |
| 2a. The look's `effect_id` sets the byte | 1 in 3 | Refuted: no path found, and index 1 is not offered for Grainy Film |
| **2b. Left-over stock Add Effect 3** | **steady 1 in 3** | **Very likely** |
| 3. Hook not taken for this slot | steady 1 in 2 (15 fps) | Refuted by the clip |

**Other looks.** Glow does not trigger the fault, neither in the look nor through the Glow slider (sid 890 = `0xDD71` idx 3, another setting). Any look in a
slot with a stored Add Effect gets that slot's stock rate.

**rc5 result, narrower than noted:** Ektar (Pop Art II) and Faded (Cross Process II) sit in slots with a stock rate of 30, so smooth clips there do **not** show
that the rate fix works on camera. Good proof slots with the starter pack: Gold 200 (look 3, Soft Focus, stock 10) and HP5 Plus (look 9, Pin Hole I, stock 2).

## Is 30 fps safe without the test? Yes for this reason, by static reading

- Add Effect 3 sets bit 9 of the live-view flags (`0x603213d3`), which becomes job+16 bit 15 (`0x60330109..0x60330119`).
- `art_key_hook` gives an active slot key {0,0,2}, so job+12 = 0. The job constructor then skips its effect handling (`0x60361817`) and the dispatcher
  uses the Natural builder `0x60377119`: at most a few fixed steps, chosen without reading job+16. The five 0x8000 tests found in
  `0x60360000..0x603b0000` (`0x6036479d`, `0x60364840`, `0x60366061`, `0x60366421`, `0x60369695`) appear to belong to the ART builder; not every caller was traced.
- Glow: `hl_wl` leaves at the still-only gate for type 0x35, and already earlier when job+16 is not 0. No glow preview in 4K movie live view, as in the file.
- So Split Glow gets the same work list as Ektar 100, which ran at full rate. Not tested on camera.
- Side effect found: in stills the same left-over sets job+16 = 0x8000 (`0x603f799e`), and then `hl_wl` (glow) and `gr_wl` (grain) do nothing for that
  slot. Not part of this fix. (Fixed in `v0.5.0-rc8`, `known_issues.md` §3b.)

## Fix spec

`port/patches/feature_movie_rate/movie_rate.s`, source change only:

| Hook | Delete | Registers |
|---|---|---|
| `mr_a` (site `0x60315de6`) | `movbu (296,a3),d0 ; cmp 0,d0 ; bne a_stock` (lines 27-29) | d0 only |
| `mr_b` (site `0x6031671f`) | `movbu (6,a2),d0 ; cmp 0,d0 ; bne b_stock` (lines 46-48) | d0 only; `b_stock` reloads d0 from (5,a2) |

- Also correct the header comment (line 12). Displaced bytes, resume addresses and gates stay; the code gets shorter.
- Stills unchanged: `mr_a` still requires rec+176 == 1, and reader B runs only for movie.
- No look, no card or a slot beyond the file: `resolve_look` = 0, stock rate including the Add Effect.
- `verify_movie_rate_emu.mjs`: change the `active` rule (drop `eff === '0'`), and add Add Effect 3 and size 8 / 30 fps to the cases.

**Workaround without flashing** (as in #137): take `EM10MOD/LOOKS.BIN` off the card, boot in ART on Grainy Film I, set Art Effect to Off in the sidebar, put the
file back. If Split Glow is then smooth in 4K, the cause is proven.

## Part B: dial on ART, recording starts and aborts at once

Reports: one attempt on rc5 (`camera-tested`, user); look, resolution and quality unknown. Row G12 in `phase4_hardware.md` (movie in ART mode) was never filled in.

| Candidate | Finding (`analysis/guess`) |
|---|---|
| Stock refusal | `0x60cc519e` ("isEnableRecMovie") can drop the button silently, before any start. Does not fit "started, then aborted" |
| Movie-rate hooks | Do not read the dial; test the picture mode and the movie flag. The same looks record in Movie mode. A difference between readers A and B was not excluded |
| 4K 150M | Data in bitrate tables per resolution and fps, no dial. Same load in Movie mode, where it works |
| Movie Log edit `0x6031c64e` | Acts only on picture mode 3 (Muted) |
| Video rotation | Hooks the recorder's command dispatch; same commands regardless of dial |
| XPan / 21:9 as still aspect | Only relevant on the stills dial. `rc3_xpan.md` found no link to movie, but not all readers were checked. Open |
| Live-view glow (type 0x30) | Runs on the ART dial before the start, not in Movie mode. An effect on the switch to movie was not examined. Open |
| Stock stop, "buffer full in movie recording!" (`0x608992fd`) | Exists in the recorder; no link to the dial found, and whether it shows a message is unknown |

Verdict: **not shown**, neither stock behaviour nor caused by us. om-emu cannot record a movie. No fix is specified.

## Camera checks

1. Workaround above, then 4K 30p with Split Glow. Smooth = cause proven. Still 1 in 3 = wrong. 1 in 2 = the hook is not taken.
2. Dial on ART, still aspect 4:3, about 5 s each, noting look and resolution: (a) the same look in 4K, (b) in FHD, (c) dial on P with Natural in 4K, (d) ART
   without `LOOKS.BIN`. Only (d) working points to our look code; (d) failing too leaves stock or our fixed edits (150M, XPan, rotation), and the stock firmware on
   the restore card separates those. (c) failing means all stills dials, not ART.
3. Rate fix itself: 4K 30p with Gold 200 or HP5 Plus.

## Symbols (not added to the atlas)

| Address | Name | Kind | Status | Notes |
|---|---|---|---|---|
| 0x6032b74d | movie_struct_art_effect_copy | site | analysis/guess | A+356 -> struct+6 |
| 0x60321395 | lv_art_effect_flags | site | analysis/guess | Add Effect 1..9 -> live-view flag bits, jump table 0x604e3204 |
| 0x60330088 | lv_flags_to_job16 | site | analysis/guess | bit remap: 1 -> 7, 9 -> 15, ... |
| 0x603f799e | still_art_effect_flags | func | analysis/guess | +24777 -> job+16 bits, jump table 0x6053b63c |
| 0x60377119 | natural_worklist_builder | func | analysis/guess | keys other than ART; does not read job+16 |
| 0x60c662a7 | snapshot_art_effect_pm104 | site | analysis/guess | reads 0x44D1 / 0xF5E1 idx 4 |
| 0x60cc519e | is_enable_rec_movie | func | analysis/guess | string "isEnableRecMovie result" |
| 0x608992fd | mov_rec_buffer_full | site | analysis/guess | string "buffer full in movie recording!" |

## Done / Next steps

- Done: part A cause, fix spec, emulator check of reader B.
- Next: implement the fix and extend the verifier (both readers); camera checks 1 and 2; part B only after check 2 narrows it down.
- Scratch: `/private/tmp/claude-501/s/022656198035/scratchpad/glow/` (`rate.mjs`, `fix.py`; disposable).
