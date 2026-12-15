# `feature_movie_log` boot loop (rc3): cause and redesign

Labels per AGENTS.md rule 9. Disassembly findings are `analysis/guess`; only user reports are `camera-tested`.
Status: investigation finished (2026-12-15). **Cause: strong static explanation that fits every camera result, not yet
proven on camera** (one discriminator build in section 6 would prove it).

## 1. Verdict
**Section 7 is copied after section 6 on E140, not second.** The movie-log gate sits in the Sec 7 tail (`0x61378e30`), but
its hook site `0x6031c64e` (Sec 2) runs on live-view settings messages during boot. Until Sec 7 is copied, the hook
jumps into DRAM that does not hold the gate yet. `ml_e`, the Muted trigger and effect id 2001 are not needed for this.
The same mistake (Sec 7 tail used as an "early" gate pool) is in rc2 and explains the old D3/D5 loops.

## 2. Camera facts (`camera-tested`)
- `v0.5.0-rc3`: loops on cold boot in **P, picture mode = a film sim (Caduceus look), not Muted**. ART / stock modes not
  reported. `v0.5.0-rc3-nolog`: boots; 4K 30p smooth (it has movie_4k_150). `v0.5.0-test-xpan2`: boots.
- `v0.5.0-rc2` (layout v2): loops in P/A/S/M, boots in ART, ART -> PASM by dial is fine.
- `v0.4.1-diag-cc-noartux` (D3) and `-hlcpu` (D5): loop in P, boot in ART (phase4 §17, "still unexplained" there).

## 3. Question 1: rc3 vs rc3-nolog
Exactly 69 bytes in 3 spans differ; no other gate or code moved.

| Span | Len | rc3 | nolog |
|---|---|---|---|
| `0x6031c64e` | 5 | `dce2c70501` (jmp `0x61378e30`) | stock `266001f172` |
| `0x61378e30` | 24 | section gate (**Sec 7 tail**) | erased `ff` |
| `0x6122bc00` | 40 | `ml_e` (Sec 6 ext) | erased `ff` |

The gate's bytes, displacements and fallback are correct. Its **location** is not.

## 4. The load order (`analysis/guess`, disassembly)
Two loader tasks, synchronised by bits in `0xa272e43c`:
- **Task A** `0x60044ef0` (entry word `0x6003c49c`, record starting id 0x1016): load 1 (`0x60044f0c`); set 0x2; spin until bit
  **0x40** (`0x60044f20..34`); load **7** (`0x60044f45`); set 0x80.
- **Task B** `0x60044f76` (entry word `0x6003d554`, id 0x2015): wait 0x2; load 2 (`0x60044fe6`), 3, 4, 5, 6 (`0x60045145`);
  **set 0x40 (`0x60045150`)**; wait 0x80; load 8, 9.
- All 42 literal references to `0xa272e43c` were read. Nothing else sets bit 0x40 (the others set 0x4000, 0x8000, 0x10000).
- Order: **1, 2, 3, 4, 5, 6, 7, 8, 9**. The documented `1,7,2,3,4,5,6,8,9` is the E-P7 order (one task there).
- Live-view side code starts early: USRSTART3 calls `0x603ff96b` (capture/AE start) right after `wait(4)` (`0x601911a6`,
  `0x601911c1`), with no wait for 5, 6 or 7. So Sec 2 pipeline sites can run before Sec 7 is copied.

### Why P loops and ART does not
Not traced. Existing reading (#114): ART live view waits for later sections, P live view does not. Consistent, unproven.

### Fit against every flashed build
Recipes were scanned for jumps from a Sec 2 site into Sec 7:

| Builds | Sec 2 -> Sec 7 jumps | Camera |
|---|---|---|
| rc3 | `0x6031c64e` (movie log), `0x603e0f40` (video rot) | loops in P |
| rc2 | halation `0x60362471`/`0x603ad6db`/`0x603adcfd`, ir_swap `0x603be3fb`, sharp, rot, movie log, rs | loops in PASM |
| D3, D5 | the three halation hooks, ungated | loop in P |
| E2, E3 (same halation, gates in Sec 2 tail) | none | boot |
| v0.4.1, rc3-nolog, test-xpan2 | only `0x603e0f40` (AVM command dispatch) | boot |
| rc1, test-flat, test-all-cc, test-all-cc2 | yes | never flashed: expect a P loop, **do not flash** |

v0.2.0 / v0.3.0-split-tone / -bootdiag also had such jumps and looped, but had other late targets too. No counterexample.
Layout v2 itself is therefore neither proven nor refuted; rc2's loop no longer needs v2 as an explanation.

## 5. Questions 2 and 3: the trigger path (refuted as the rc3 cause)
- Path: handler (`0x6054a530`) -> `0x605510b8` -> `0x6031231d` (A = msg+60) -> `0x603346b4` -> hook. Every class 0/1 message runs
  it, in any dial mode. ABI sound: a2 saved by `[a2],4`, MDR untouched, d0/flags dead at resume.
- **A+332** = S+81 = R+1 = D+62, where D = `0x6229e610` + 124 * u8[`0x6229e60c`]. Written on every message (0 if S is null),
  initialised to 0 (`0x60400575`, `0x60401ad9`), changed only through `0x604267e2`. 1 = movie (stock's own test `0x6031c015`).
  It is a carried copy, so it can lag a mode change by a message. Whether it is ever 1 at a PASM boot: not proven.
- **A+352 / A+353** = S+82 / S+83; 0 / 254 in the default builder `0x604143bd`.
- **rec68+32** = prop `0x9481` (or its snapshot `0xa27354d1`, 0 after boot). A film sim gives 9 (Color Creator) or >= 100 (ART),
  never 3. So `ml_e` should not have fired in the reported rc3 loop. 3 = Muted is still only inferred (E-P7 camera log).
- Consumers of +929 (`0x60316960`, `0x6031a69e`, `0x603212fb`, `0x60321bd9`, `0x6032314c`, `0x60324c95`, `0x60324f75`) and of ids
  2000/2001 (`0x603570f3`, `0x603589ea`, `0x60361cfa`, `0x603b095c..0x603b0a4c`, `0x603b1190`, `0x603b7bde`, `0x603b87fc`, `0x603b9677`,
  `0x603ba5b5`, `0x603bb983`, `0x603bc630`, `0x603bd750/7de`, `0x603bddb2`): if/else or hashed switches with valid defaults; no
  assert or null row found; the 2001 pointer tables (`0x60523434` ..) are populated like Natural's (`0x60522bac`).
  False matches: `0x60316c15`, `0x604041e5`, `0x6040bbd3`, `0x603c522b`, `0x603bfa0e`.
- `gm_hook` at id 2001 + Muted: `resolve_look` finds no look and leaves the stock pointers alone.
- om-emu does not reach the settings-message path (`0x62039f1c`, `0xa2735508` stay 0) and preloads all sections, so it cannot
  show this bug (`emulator-only`).

## 6. Redesign (question 4)
**Recommended: (c) rewrite the +929 writer in place. No hook, gate, tail code or other section.**
The stock function `0x6031c64e..0x6031c67c` (47 B) only serves hidden properties that no E140 menu sets.

| Item | Value |
|---|---|
| Edit | `0x6031c64e`, 19 B (`0x6031c64e..0x6031c661`), Sec 2 |
| Stock | `266001f172f042a001c92049f042fac8fe00c9` |
| New | `fa004c01a001c923f84113a003c91c8002ca19` |
| Code | `mov (332,a0),d0; cmp 1,d0; bne 0x6031c677; movbu (19,a1),d0; cmp 3,d0; bne 0x6031c677; mov 2,d0; bra 0x6031c678` |
| Exit | stock `0x6031c677` `clr d0` / `0x6031c678` `movbu d0,(a1); retf [a2],4` |
| Clobbers | d0, flags (stock: d0, a2, flags). No MDR, no stack, no RAM |
| Section / gate | same section as the site: always loaded with it, gate not needed |
| Predicate | A+332 == 1 (movie) and picture mode == 3 (Muted) |

- `0x6031c661..0x6031c676` become unreachable stock bytes. Sole caller `0x6033471f`; no branch into the span was found.
- Behaviour change: a stock type-1 (hidden Flat/Log) request is ignored. No E140 menu can create one.
- `emulator-only`: 13 cases x gate bit open/closed against stock: only movie + 3 gives 2; the other non-type-1 cases
  are equal to stock; a0-a3, d1-d3, sp and the rest of rec68 unchanged; the patched image boots in om-emu.
- `patch.py` changes: drop the Sec 6 blob and the gate template, one 19 B edit, allowlist `(0x6031c64e, 0x6031c661)`; update
  `verify_movie_log_emu.mjs` (no gate; type-1 cases now 0, or 2 with movie + Muted).

Rejected: (a) sid 44 getter + "live view running": solves a trigger problem that did not cause this, needs more code and
so a hook and gate again. (b) swapping gamma pointers in `gm_hook`: keeps Muted's tone curve, contrast, saturation and
sharpening, so it is not a log picture; it also runs per frame. Keep as fallback if id 2001 itself misbehaves.

### Builder fixes needed whatever happens to movie log
1. `section_gate.py`: `LOAD_ORDER = (1, 2, 3, 4, 5, 6, 7, 8, 9)`. The Sec 7 pool may then serve only Sec 7..9 sites.
2. `0x603e0f40` (video rot) has the same unsound gate in **every** build including v0.4.1 (`0x61378c68`). It only works
   because no AVM command is dispatched that early. Move its 19 B gate to the Sec 1 tail: `0x60210078` has exactly 24 B
   free in the legacy layout. The Sec 2 tail is full. With the in-place movie log this one slot is enough.
3. v2 layout: the Sec 1 tail is empty there (1928 B at `0x60210078`), enough for every gate. rc2 can be rebuilt with them there.
4. Wrong load order to correct in: AGENTS.md rule 5, FACTS.md, architecture.md, known_issues.md, rc3_bootloop.md 1.1,
   space_budget.md, space_sources.md (the Sec 7 extension is **not** an early area), v0.3.0_bootloop_analysis.md,
   `fw.py space`, `space_budget.py`.

## 7. Camera discriminators (cold boot in P with a film sim, x3, battery out between)
1. **`rc3-gate1`** = rc3 with one change: the movie-log gate at `0x60210078` instead of `0x61378e30`.
   Boots: placement proven as the cause. Loops: the cause is in the hook or `ml_e`, and this document is wrong.
2. **`rc4`** = rc3-nolog + in-place movie log + rot gate at `0x60210078`. Boots: ship candidate, then test movie + Muted.
   Loops: the +929 site itself is sensitive; drop movie log. A pass alone does not prove the cause.
3. **rc2 rebuilt with all Sec 7 gates moved to Sec 1**: boots = layout v2 is usable; loops = v2/XPan has its own problem.

If only one flash is possible, use rc4. Use 1 when proof matters. None of them tests id 2001, which has never run on an
E140: after booting, check movie + Muted live view and a short clip with the restore card at hand.

## 8. Open unknowns
- What exactly faults (garbage in uncopied DRAM, or the bus monitor `0x99700000`, which still covers Sec 7 then).
- When the first settings message and the first AVM command run relative to the Sec 7 copy; why ART escapes.
- Muted == 3 on E140 and how id 2001 looks, records or fails on this body.

## 9. Symbols to add

| Addr | Name | Kind | Status | Notes |
|---|---|---|---|---|
| `0x60044ef0` | section_loader_task_a | func | analysis/guess | loads 1, waits `0xa272e43c` & 0x40, loads 7, sets 0x80 |
| `0x60044f76` | section_loader_task_b | func | analysis/guess | loads 2..6, sets 0x40, waits 0x80, loads 8, 9 |
| `0xa272e43c` | section_load_handshake | data | analysis/guess | 0x2 = sec 1 done, 0x40 = sec 6 done, 0x80 = sec 7 done |
| `0x6031231d` | lv_settings_msg_entry | func | analysis/guess | a0 = message A; sole caller `0x605510c9` |
| `0x603346b4` | rec68_build | func | analysis/guess | a0 = A, a1 = rec68; calls the +929 writer |
| `0x62039f1c` | lv_movie_flag_prev | data | analysis/guess | last A+332 |
| `0x60414229` | capture_req_s_build | func | analysis/guess | S+81 = movie flag, S+82/83 = hidden MovPicMode |
| `0x604143bd` | capture_req_s_build_default | func | analysis/guess | same, S+82 = 0, S+83 = 254 |
| `0x60426b93` | capture_ctx_get | func | analysis/guess | -> a0 = `0x6229e610` + 124 * index; +62 = movie flag |
| `0x604267e2` | capture_ctx_set_movie | func | analysis/guess | d0 = flag, a0 = callback |
| `0x6032b71b` | rec68_movie_fill | func | analysis/guess | acts only when A+332 == 1 |

## Next steps
1. Fix `LOAD_ORDER` and the pools; rebuild and let the audit list every unsound gate.
2. Implement the in-place edit; build `rc3-gate1` and `rc4` (section 7).
3. Add section 9 symbols to the atlas; correct the documents listed in section 6.

## 10. Implementation (branch `feat/v050-load-order`; `analysis/guess`, nothing here is camera-tested)
Load order 1..9 is also confirmed in `load_order_check.md`. The rule is therefore **both orders**: a gate or an ungated jump
may only target a section loaded no later than the site's section in 1..9 AND in the old E-P7 order 1,7,2,3,4,5,6,8,9
(kept as margin). In practice Sec 2..6 sites may use gates only in Sec 1 .. their own section; Sec 7 is never allowed for them.
- `section_gate.loads_later(target, site, frozen=False)` implements it; the pools, `audit` and `reach_audit` use it.
- Layout names: `legacy` (default, new placement), `v2` (experimental), **`legacy-frozen`** (old pools and old order rule,
  reachable only from `check_frozen_layout.py` and `--package-all` as an audit-only last resort for stacks without a Sec 6
  extension; not an argparse choice, `build_release()` raises on it). It exists solely so the committed recipes (rc3
  included, which still uses the hooked movie-log form under it) rebuild byte-identically.
- Video rotation: `0x603e0f40` was not a bug at v0.4.1 (its task starts only after waits for 7, 8 and 9); its gate now sits in
  the Sec 1 tail (`0x60210078`, 24 B free in legacy) for rule consistency only. The second rotation gate
  (`0x61378e14`, site `0x61308ad0`) is in Sec 7 itself and stays in the Sec 7 tail.
- Placement (`python3 port/scripts/gate_placement.py [--layout ..] --film-entry full-ux --sharp-off <flags>`): for
  `--movie-log --movie-4k-150` (legacy) and `--xpan` (legacy) all 15 gates are in the Sec 2 tail (Sec 2 sites) or the Sec 6
  extension (Sec 6 sites); no Sec 7 gate; movie-log has no gate. With `--video-rot` added, the `0x603e0f40` gate goes to
  `0x60210078` (Sec 1) and `0x61308ad0` -> `0x61378e14` (Sec 7 -> Sec 7). For v2 `--xpan --movie-4k-150 --rs-probe`: 21 gates,
  Sec 2 sites in the Sec 2 tail up to `0x6055b7e2`, the remaining seven Sec 2 sites (hl_*, SF final, sharp getter, rs probe) in
  Sec 1 (`0x60210078..0x602100f6+`), the two Sec 6 sites in the Sec 6 extension.
- No longer fit in legacy (full-ux, --sharp-off): **every combination containing `--ir-swap` or `--rs-probe`** (48 of the 64
  combinations of ir-swap, movie-4k-150, video-rot, xpan, movie-log, rs-probe); the other 16 fit. `--package-all` builds
  such stacks in v2 (or legacy-frozen when no Sec 6 extension) for the audit only.
