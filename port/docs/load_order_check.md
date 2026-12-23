# Independent check: boot-time section load order (E140 v1.1)

Labels per AGENTS.md rule 9. All disassembly findings are `analysis/guess`; only user reports are `camera-tested`.
Checks `movie_log_bootloop.md` against `rc3_bootloop.md` section 1.1. Status: finished (2026-12-15).

| Question | Verdict |
|---|---|
| 1. Load order is 1, 2, 3, 4, 5, 6, 7, 8, 9 | **proven by disassembly**; `rc3_bootloop.md` 1.1 is wrong |
| 2. A Sec 2 live-view site can run before Sec 7 is copied | start of live view before the Sec 7 wait, P/A/S/M only: **proven by disassembly**; that the movie-log site itself runs in that window: **likely** |
| 3. Sec 2 live-view site -> Sec 7 separates looping from booting builds | **likely** (fits every recorded build, no counterexample) |
| 4. In-place movie-log rewrite is correct | **proven by disassembly** (code only; the Muted picture itself is untested) |

## 1. Load order
Two tasks run the loader, each from its own static record; id bits 12..14 select the CPU, so one runs per core:
- **A** `0x60044ef0` (record `0x6003c490`, id 0x1016, started at `0x60045255`): load 1; set 0x2; spin on **0x40**; load **7** (`0x60044f45`); set 0x80.
- **B** `0x60044f76` (record `0x6003d548`, id 0x2015, started at `0x60045270`): spin on 0x2; load 2; set 4; spin on 0x4000; load 3; load 4;
  spin on 0x10000; load 5; load 6; **set 0x40 (`0x60045150`)**; spin on 0x80; load 8; load 9.

A's load of 7 is behind B's load of 6, and B's load of 8 is behind A's load of 7, so the order is total: no two sections overlap.

Every reference to the handshake word `0xa272e43c` (42 literals; none to a cached or physical alias or a nearby byte):

| Bit | Set by | Waited on by |
|---|---|---|
| 0x40 | B `0x60045150` only | A `0x60044f20` |
| 0x80 | A `0x60044f50` only | B `0x60045166` |
| 0x4000 | USRSTART_LOAD `0x60044dc2`, after wait_section_ready(2) | B `0x60044ffa` |
| 0x8000 | USRSTART_LOAD `0x60044dfa`, after wait_section_ready(4) | USRSTART3 `0x601917c3` |
| 0x10000 | USRSTART_LOAD `0x60044e2b` | B `0x600450fa`, USRSTART3 `0x60191255` |

- `load_section` `0x600457f5` has exactly 9 callers, all in A and B, and no pointer to it. It copies, runs the Sec 7 constructors for n = 7, then sets the
  COPIED bit (`0x6004586f`, the only writer).
- Sec 7's flash source `0x41947000` and the section table are referenced by the loader only. The other `prm_flash_op` callers pass run-time
  arguments and were not all traced.

## 2. Can live view start before Sec 7 is copied?
`wait_section_loaded` callers: 1 `0x60045286`; 2 USRSTART2 `0x60190c61`; 3, 4 USRSTART3 `0x60191190`, `0x601911a6`; 5, 6 USRSTART4 `0x601918f4`, `0x60191944`;
7, 8, 9 USRSTART5 `0x601919eb`, `0x60191a01`, `0x60191a17`. (`rc3_bootloop.md` 5.2 gives the 5 and 6 waits to USRSTART2: wrong task.)

The power-on sequencer task (`0x6018e779`, id 0x5e, flag loop `0x6018e7d1`) names its own steps in log strings:
- Flag 2 'Flg-ThroughStart' -> `0x6018ed75` -> `0x6018f3c4` ('WaitPer2LvView', 'ThroughComp!!'; through image = live view). Its sender is USRSTART2
  `0x60190de8`, after wait(2) only.
- Flag 0x80 'Flg-RhpTake', a separate later event, is the one that calls wait_section_ready(9) (`0x6018e990`). Stock does **not** wait for Sec 7 first.
- The step waits inside the early path (`0x6018ea95`, word `0xa272e430`) are released by USRSTART2 and USRSTART3 (`0x60191816`), so at the latest after
  wait(4). No wait for Sec 5..9 was found in the early path's own code; its callees were not all read.

**Why P loops and ART boots (untraced in `movie_log_bootloop.md`).** `0x6018f3f7..0x6018f431` reads the shooting mode and refuses the early start for
51 'ErrThArt', 61 'ErrThAp', 42 'ErrThScn' and 10 'ErrThMovie'. P/A/S/M continue (unless `0x603070da` returns non-zero, 'ErrThInidsp').
This predicts loops in P/A/S/M only, which is what rc2 did (`camera-tested`).

Link to the movie-log site: `0x6031c64e` <- `0x603346b4` <- `0x6031231d` <- `0x605510b8` <- callback `0x6054a1f6` (contains `0x6054a530`), registered by
`0x60549a26`. That registration is statically reachable from capture task 0x6f (`0x6042daff`), started by USRSTART2 (`0x60190e52`) after wait(2).
Not shown: who calls the callback, and that the first call falls before the Sec 7 copy ends.

## 3. Correlation
Script over every committed `edits.json`, listing Sec 2..6 sites that jump into the Sec 7 tail. Boot results are `camera-tested`.

| Build | Sites -> Sec 7 | Boot |
|---|---|---|
| v0.2.0, v0.3.0-split-tone | halation `0x60362471`, `0x603ad6db`, `0x603adcfd`, ungated | P loop (#114); confounded: also ungated Sec 2 -> 3/5/6/9 hooks |
| v0.3.0-bootdiag | the same three, ungated | loops in every mode; confounded: Sec 1 -> Sec 2 hooks |
| v0.4.1-diag-cc-noartux (D3), -hlcpu (D5) | the same three, ungated; no other ungated later-section hook | P loop; D5 boots in ART |
| v0.4.1-diag-cc-hal (E2), -halcpu (E3) | none (gates in Sec 2) | boot in P |
| E1 grain, E4 min_ss, D1, D2, D4, test-cc, test-cc2, v0.3.0, v0.4.0 | none | no loop reported |
| v0.4.1-test-all, v0.4.1, rc3-nolog, test-xpan2 | `0x603e0f40` only | boot |
| v0.5.0-rc2 | `0x60362471`, `0x603ad6db`, `0x603adcfd`, `0x603be3fb`, `0x602b6f86`, `0x602ac1c2`, `0x6031c64e`, `0x603e0f40`, pointer at `0x60365d97` | P/A/S/M loop, ART boots |
| v0.5.0-rc3 | `0x6031c64e`, `0x603e0f40` | P loop |

No boot result recorded: v0.4.1-test-all-cc, -test-all-cc2, v0.5.0-rc1, -test-flat (each has a live-view-path site into Sec 7: do not flash), -test-rot, -probe-*, -test-xpan.

- **Cleanest evidence: D3/D5 against E1..E4.** E2/E3 run the same halation code in the same Sec 7 tail; the difference that matters is the gate in Sec 2.
  In the old order `1,7,2,..` the ungated hooks of D3/D5 would have been safe, and their loops stay unexplained.
- **Video rotation `0x603e0f40` is not a counterexample.** Its function `0x603e0eec` has one caller, `0x603e0ed6`, in the entry of task 0x1009
  (`0x603e0eb5`), which is started only at `0x60191ed7`, in USRSTART5 after wait(7), wait(8) and wait(9). It cannot run before Sec 7 is there.
  `movie_log_bootloop.md` 6.2 calls this gate unsound; by this trace it is safe, and moving it is optional.
- It is a race, not a certain failure: D3 looped on its first P boot, but a later power cycle into P booted. One good cold boot proves little.
- Confounders: D3 and D5 also share `feature_grain`; rc2 also has layout v2 and XPan.

## 4. In-place movie-log rewrite (`0x6031c64e`, 19 B)
- Stock bytes match. The repo's disassembler decodes the new bytes as `mov (332,a0),d0; cmp 1,d0; bne 0x6031c677; movbu (19,a1),d0; cmp 3,d0;
  bne 0x6031c677; mov 2,d0; bra 0x6031c678`. The edit ends at `0x6031c661`; the function ends at `0x6031c67d`.
- Exit: `0x6031c677` `clr d0`, `0x6031c678` `movbu d0,(a1)`, `retf [a2],4`. It stores 2 (movie and picture mode 3) or 0.
- Sole caller `0x6033471f` is `call ..,[a2],4`, so a2 is saved and restored; the new code leaves a2, MDR and the stack alone. d0 is dead at return.
- Inputs are valid: a0 = message A, and `0x6031235b` already reads (332,A) as a word and compares it with 1. a1 = rec68+13, so (19,a1) = rec68+32,
  written earlier in the same caller (`0x603346c2`, rec68_picmode_writer).
- No outside branch or pointer lands in the function except its entry. The two raw scan hits (`0x602ec5c6`, `0x602fc5cd`) are mid-instruction.
- `0x6031c661..0x6031c676` becomes unreachable. Behaviour change: a stock request with (352,A) == 1 is now ignored.

## 5. Unknown
- Timing: when the first settings message arrives relative to the end of the Sec 7 copy, and what exactly faults.
- Whether the handshake word is cleared on a warm restart (no explicit clear among its references; .bss clearing not traced).
- Whether Muted is picture mode 3 on E140, and how effect id 2001 behaves.
- The E-P7 load order was not checked.

## Next steps
1. `section_gate.py`: `LOAD_ORDER = (1, 2, 3, 4, 5, 6, 7, 8, 9)`; the Sec 7 pool may serve only Sec 7..9 sites (or sites proven to start after wait(7)).
   A gate in the Sec 1 or Sec 2 tail is safe for a Sec 2 site.
2. Correct AGENTS.md rule 5 and the other documents listed in `movie_log_bootloop.md` 6.
3. Camera proof of the cause: rc3 with only the movie-log gate moved to Sec 1, several cold boots in P (race).

## Camera status (2026-12-15, `camera-tested`)
Both fixed builds boot (`v0.5.0-rc4`, in-place movie Log; `v0.5.0-test-v2`, layout v2 without a late-section gate). This is consistent with the load-order explanation but does not prove it: no gate-only build isolated the cause. Number of cold boots was not reported.

## 6. Gates test READY, not COPIED (v0.5.2, 2026-12-23)

Labels: finding `analysis/guess` (static, two passes), tests `emulator-only`. Not camera-tested.

- **Why.** The loader copies Sec 8/9 before `wait(5..9)` finishes. `wait_section_loaded` `0x6004587a` polls COPIED,
  then narrows the access monitor, runs the constructors and only then ORs bit n-1 into READY `0xa272e470`. A gate on
  COPIED (`0xa272e475` bit 0) could open while its target was still monitored or unconstructed.
- **Change.** New gates are `btst 1,(0xa272e471)` (READY bit 8). Same size (7-byte test), same placement.
- **Legacy compatibility.** `section_gate.gate_word(layout)`: `v2` uses `0xa272e471`; `legacy` and `legacy-frozen`
  keep `0xa272e475`. `--from-edits` replays the recipe bytes, so published recipes are unaffected either way.
  A new build with an explicit `--layout legacy` also keeps the old test.
- **Who sets READY bit 8 on the camera.** USRSTART5 calls wait(7), wait(8), wait(9) at boot (`0x601919eb..0x60191a17`);
  `Flg-RhpTake` (`0x6018e990`) also calls wait(9). Gates therefore open later than before. The `sd_hook` site is the
  repeating app-event hook, so it should only load looks later, not miss them. Needs the cold-boot camera row.
- **om-emu.** After boot COPIED = `0x1ff` but READY = `0x00000001` (only wait(1) takes effect), so every gate
  would stay closed. `port/scripts/emu_harness/e140_session.mjs` wraps `openSession` and writes `0xa272e471 = 01`;
  all harness scripts import it. Code that runs inside `openSession`'s own boot sees the gates closed.
- **TODO (later work).** `sd_loader.s` (`sd_hook`, `E140_COPIED` == `0x1ff` test) and the crash-log hook
  (`feature_crash_log/hk.s.in`) still test COPIED.
- **Boot-time looks load (emulator observation, 2026-12-23).** In om-emu every boot app event runs before READY is
  set, so `sd_gate` has not loaded LOOKS.BIN (P not allocated) until the first later app event. `verify_art_atlas_emu`
  `verify_art_ux_emu` and `verify_crash_log_emu` raise one with `firstAppEvent()`; lens corr and screenshot verifiers now use
  `e140_session.mjs`. Whether the camera raises an app event after wait(9)
  without user input is unknown (`analysis/guess`): cold boot row to check is "persisted look shows in live view
  before any button is pressed".
