# Movie recording crash in ART mode with Neon Night (rc8, E140 v1.1)

Status: research complete 2026-12-16, no patches changed. Labels: `camera-tested` / `emulator-only` / `analysis/guess`.
**The cause of the crash is not proven.** A real fault in our movie code was found that hits only the two Diorama slots, and Neon Night sits in one of them.
That this fault is what crashes the camera is `analysis/guess` (strong candidate). om-emu cannot record a movie.

## Report (`camera-tested`, rc8, user)
Recording crashes in ART mode with Neon Night, Grain Low, Halation High, Halo Blue, Glow Bloom, Shadow Tint Blue/Med, Highlight Tint Orange/High,
Sharpness Med, Border White +2. Not known: freeze, reboot or abort; when; movie size; other looks or default settings; whether a `CRASH.BIN` exists.

## Finding: film sims in a Diorama slot record in stock time-lapse mode, at our full frame rate
1. **Slot.** In the shipped `LOOKS.BIN` Neon Night is look 13 = slot 12 (0-based) = **Diorama II**; Teal & Orange is look 12 = slot 11 = Diorama I
   (picture mode 106). With another file this does not hold. No film sim in a Diorama slot has a recorded movie result before this report
   (named in the logs: Grainy Film I, Soft Focus, Pin Hole I, Pop Art II, Cross Process II; the looks used for the ART-dial tests were not noted).
2. **Stock recorder mode.** At record start `0x60327f09` calls `0x60314c10`; pm 106 at speed 100 and without Log gives movie kind `0xa2730f5c` = **3**
   (otherwise 1, or 2 when prop `0x8b91` != 1). It tests the picture mode, not the effect key, so an active look does not change it (`0x60314c3a`).
3. **Repeat count.** For kind 3 and pm 106 `0x60327271` (branch `0x603272a7`) gives every captured frame a repeat count from `0x604e3458 + 28*fps_idx + 22`
   (2 at 24/25/30p, 3 at 50p, 4 at 60p). It goes to frame struct +44 (`0x60338814`); output frame number and GOP position advance by it
   (`0x6033f6c4`, `0x6033aa3b`, `0x6033aa79`). Stock pairs this with 2 captured fps (rate table), i.e. a fast-motion clip.
4. **Our part.** `feature_movie_rate` (`mr_a` / `mr_b`) removes the 2 fps divider for every active look, also here. Nothing lowers the repeat count.

| `emulator-only`, 4K 30p and FHD 30p alike | reader B fps | kind | repeat | output frames per captured second |
|---|---|---|---|---|
| stock, Diorama I/II | 2 | 3 | 2 | 4 |
| **rc8, slots 11/12 (Teal & Orange, Neon Night)** | **30** | **3** | **2** | **60 in a 30p recording** |
| rc8, the other 14 slots | 30 | 1 | 1 | 30 |
| rc6-test2 | same as rc8 in all 16 slots | | | |
| rc8 + kind test disabled for pm 106 (2 B experiment) | 30 | 2 | 1 | 30 |

The last column is reader B fps x repeat, computed, not observed. Calls used the real stock functions, real hooks and the shipped `LOOKS.BIN`, but hand-made records.

**Missing link (`analysis/guess`):** twice the frame rate the mode is meant for should overrun the encoder or its 9-entry stream ring (`0xa2734aa0`); a full ring
returns error 40198 (`0x60326fd0`), which `0x6033f645` logs and passes on. Whether the camera then freezes, reboots or aborts was not traced.
If the encoder keeps up (more likely in FHD), the clip should play at half speed and without sound.

## Scope
- Slots 11 and 12 only, with any look and **any** slider setting; the reported sliders and the border are not part of this mechanism.
- **Not new in rc8.** Present in every build with `feature_movie_rate`: rc5 and later, also the `v0.5.0` release image. rc6-test2 gives the same values as rc8.
- The unexplained rc5 abort on the ART dial would fit only if that look was in a Diorama slot; the look was not recorded.

## Leads
| Lead | Verdict |
|---|---|
| 1. Our sliders reach a stock movie reader | No support. The known copies of `0xDD61`/`0xDD71` are for Grainy Film and Dramatic Tone, not pm 106. Not every reader was searched |
| 1b. Border value read as Diorama II Add Effect (sid 878) | Refuted for the settings snapshot: it reads key `0xF5E1` idx 6 directly (`0x60c66317..0x60c66346`), not the redirected sid |
| 2. Our effect passes run on movie frames | No support. `hl_wl` leaves at the still-only gate for movie types (source read). Grain, CPU halation and border gates: existing docs/verifiers, not rerun here. Time overrun cannot be tested in om-emu |
| 3. Regression from 6a07b04 / fbe609a | No support. The new clear runs only for types 0x0000, 0x1000 and 0x0030. 0x0030 is also the live view before recording on the ART dial; not examined at the switch to movie |

## Fix spec
**Recommended: record a film sim in a Diorama slot as a normal movie** (new hook, e.g. `mr_k` in `feature_movie_rate`).

| Item | Value |
|---|---|
| Site | `0x60314c39` (Sec 2), 5 B `16 aa 6a c9 06` = `extbu d2; cmp 106,d2; bne 0x60314c42` -> `jmp` |
| Not 106 | `jmp 0x60314c42` |
| 106, no look (`a0 == 0`) | `jmp 0x60314c3e` (stock, kind 3) |
| 106, active look | `jmp 0x60314c42` (kind 1 or 2) |
| Registers | d0, d1, a0, a1 free; d3/a3 must survive (`ret [d2,a2],16`), `resolve_look` restores them; MDR is dead, `(0,sp)` is a call slot |
| Gate | Yes: Sec 2 site, code in the Sec 6 extension. Gate in the Sec 1 or Sec 2 tail, template in `section_gate.py`; closed gate = stock bytes |

```
mr_k: extbu d2 ; cmp 106,d2 ; bne 1f
      call E140_RESOLVE_LOOK,[d2,d3,a2,a3],32 ; cmp 0,a0 ; bne 1f
      jmp 0x60314c3e
1:    jmp 0x60314c42
```

- No branch into `0x60314c3a..0x60314c3d` was seen in the function; `0x60314c37` goes to `0x60314c42`, `0x60314c29`/`0x60314c30` to `0x60314c3e`.
- **Expected limit: no sound in these two slots.** Stock sets prop `0x8b91` (sid 102) to 0 for pm 106 and 1 for the others (`emulator-only`, stock image), so the kind becomes 2.
  That the prop is movie sound is `analysis/guess`. Do not force kind 1: other readers of the prop were not checked.
- Not covered: speed (+8 of `0xa2734e52`) != 100 also gives kind 3, and then `0x603272a7` and `0x60327090` still take the pm 106 branch. Whether the camera offers that in ART
  is unknown. Same look test there if so: `0x603272a4` `f84202a06ac92e` (106 -> `0x603272ab`, else `0x603272d7`), `0x6032708d` `f84302a06ac906` (-> `0x60327094` / `0x60327098`).
- `0x603270fe` and `0x6032723b` also test pm 106 without the kind (wait loops at `0x6029b74d` / `0x6029b923`). By reading they end normally with kind 1/2; not run.
- `0x60404cf5` (caller `0x60402eed`) also tests 106; purpose not traced.

**Fallback without a new hook:** in `mr_a` add `cmp 106,d3; beq a_stock`, in `mr_b` `cmp 106,d0; beq b_stock`, after the `< 100` test. These slots then record as the stock
Diorama mode does: 2 fps capture, fast motion, silent, in the film sim's colours. Covers every speed.

**Test that must fail on rc8:** for all 16 slots with a look, reader B fps x repeat count must not exceed the movie fps. rc8 gives 60 for 30p in slots 11/12. Calls:
kind `0x60314c10` `frame [0xa0,16]`, d0 = pm, reads `0xa2730f5c`; repeat `0x60327271` `frame [0xf0,44]`, d0 = 1, a0 = out (u32 mode, u8 count);
config at `0xa2734e52` (+0 size, +2 pm, +5 fps, +8 u16 speed 100, +12 = 0) and `0xa2734ea2` = 0. Also run without `LOOKS.BIN` and with the gate closed: equal to stock.

## Camera checks that separate the candidates
1. On rc8, same movie size, ART dial: **Teal & Orange** (Diorama I) with all sliders on Look and Border Off, then **Nordic Cool** (next slot) with the reported sliders.
   First crashes and second records = this finding. The reverse points to the sliders or our effect passes.
2. Is there an `EM10MOD/CRASH.BIN`? And was it a freeze, a reboot or an abort, and in 4K or FHD?
Until fixed: do not record video with Teal & Orange or Neon Night.

## Implemented (rc9 branch feat/v050-rc9-movie-crash, `emulator-only`)
- `feature_movie_rate` gets a third hook `mr_k` at `0x60314c39` (5 B `16aa6ac906` -> jmp, config `hooks.movie_rate_k`), as in the fix spec: pm 106 without active look -> `0x60314c3e` (stock kind 3), active look or any other pm -> `0x60314c42`. Same look test as mr_a/mr_b (`resolve_look`, a0 != 0). `extbu d2` is kept in the hook; d3/a2/a3 survive (checked on the kind function); MDR dead. Optional speed sites and sound: not touched.
- Gate: `section_gate.py` template for `0x60314c39`; the gate is placed in the Sec 1 tail (`0x60210116` in a dev build, `0x6021039b` in the rc8-flag build), code in the Sec 6 extension. Gate-closed = stock bytes.
- Test `port/scripts/emu_harness/verify_movie_diorama_emu.mjs`: 16 slots x {4K, FHD} 30p with the shipped starter LOOKS.BIN, reader B fps x repeat <= 30; pm 106 / all pm without a look and gate closed equal stock; d3/a2/a3 preserved; hook bytes and gate section. On the rc8 recipe (`E140_EDITS=port/releases/v0.5.0-rc8/edits.json`): FAIL, slots 11/12 give 30 x 2 = 60 (no hook present). After the fix: PASS, kind 2, repeat 1, 30.
- `camera-tested`: no crash and a normal frame rate (rc9, 2026-12-16). Video from slots 11/12 has no sound, as expected (2026-12-17); the same look in Color Creator records fine.

## Done / Next steps / commands
- Done: slot, recorder mode, repeat count, emulator comparison stock / rc6-test2 / rc8 / 2 B experiment, fix spec, hook + test (above).
- Next: merge with the sidebar branch, release rc9; camera checks (Teal & Orange / Neon Night clip: speed, sound, crash); optional speed sites if the camera offers them in ART.
- Run: `node port/scripts/emu_harness/verify_movie_diorama_emu.mjs` (builds a dev spec; `E140_EDITS=<recipe>` to test a recipe).
- Reproduction (disposable, not committed): `LOOKS=<dist>/EM10MOD/LOOKS.BIN EDITS=$PWD/port/releases/v0.5.0-rc8/edits.json node tmp/repro_diorama_movie.mjs`; `node tmp/sound_probe.mjs`.
