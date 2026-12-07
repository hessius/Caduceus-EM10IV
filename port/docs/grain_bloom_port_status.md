# Grain/bloom high-risk port — E140 status

**Status:** `analysis/guess`; no behavior change. User approved the higher-risk route.
**Issues:** #37.

## Matched

- E140 **bloom/Soft-Focus weight function** `0x603ad6db` is an exact shape match for E-P7
  `0x6039fee8`; stock bytes `f824342c5802`.
- E140 grain gain tables `0x604ed5fe` (`110/300/600`) and `0x604ed604` (`50/75/100`).
- E140 bloom weight table `0x604ed57a`.
- E-P7 grain code placement `0x60210ce0` and bloom code placement `0x60210e10` are **not usable**:
  E140 section 1 loads only to `0x60210800`, so those addresses are outside the loaded tail.

## Missing

- E140 **Art Effect → job flag 0x80** site (E-P7 `0x603eabd7`; E140 stock bytes differ).
- E140 **work-list builder key branch** (E-P7 `0x6035749f`; E140 `cmp 12` sites found so far are
  unrelated UI/lens code).
- E140 **combiner selector** (E-P7 `0x603b5249`).
- E140 **combiner 11/12 weight callers**; the weight function is matched, but no bloom pass is pushed
  because the flag/work-list side is unknown.

## Why this blocks code

Bloom needs both the flag (push the Soft Focus passes) and the weight. Grain needs the work-list stage
plus the selector rule. With only the weight function, a hook does nothing.

## Viable next steps

1. Shape-match the E-P7 work-list/selector functions across E140 by instruction sequence (not just
   fixed bytes), then verify each candidate against the stock job/request layout.
2. Obtain a real-camera trace of Grainy Film/Soft Focus to identify the flag/work-list path.
3. Test whether stock **Grainy Film** adds fixed grain to JPEG. If it does, evaluate reusing its grain
   stage for looks instead of porting the E-P7 hooks.

Until one of these lands, no grain/bloom module should be built; a guessed hook is a brick risk.

## 2026-12-06: bloom flag hook is conditional

The E140 Art Effect converter shape-matches E-P7 `0x603eab39` at `0x603f799e`; the bloom flag
site is `0x603f7a3c` (`fa43ee5da000`). A scaffold with that flag hook plus the matched weight hook
(`0x603ad6db`) built and survived boot/S1/S2, but:

- `bf_e` was **never executed** on a Color Creator S1 or a default ART1 S1 (trace PC zero hits).
- `bloom_strength` stayed 0; `bw_e` was never called.
- The Art Effect converter is therefore conditional on an Art Effect being present; it is not a
  per-still hook for a default look.

The scaffold was removed. Bloom needs a **job/work-list hook** that runs for every still, not this
converter. The matched weight site remains useful once the flag is set elsewhere.

## 2026-12-06: combiner table lacks the grain handlers

E140's combiner handler table at `0x60522200` (`{handler,id}` pairs) lists ids 11–39, including:

- 11 → `0x603adc8d`
- 12 → `0x603adcb8`
- 13 → `0x603add06`
- 34–38, 27, 29, 30, 39

It has **no entries for 31 or 32**, the two E-P7 grain combiners. The E140 grain gain tables exist, but the
E-P7 grain route cannot be ported by hooking the selector: there is no 31/32 handler to select.

Bloom 11/12 handlers exist, but the flag side is conditional and not reached on Color Creator/default
ART1 S1. A high-risk port would need a **new combiner handler** plus a work-list hook, not just a
relocation of E-P7 code.

**Conclusion:** stop the inference-only port. Further work needs either a real-camera trace of a path
that sets grain/bloom flags, or a deliberate new ISP-combiner design. No behavior change shipped.

## 2026-12-06: grain combiner found under ID 34

The E140 combiner table entry **34** is `0x603addeb`, which calls `0x603ad7ce`. That handler:

- keeps a random state at `0xa2737734` (`xorshift` sequence),
- sets pixel gain/mask fields (80/84/104/108/112/124/128/148/152/156),
- is the only E140 handler examined so far with grain-like randomisation.

So E-P7's grain combiner IDs 31/32 are absent, but E140 has a **grain combiner under ID 34**. The earlier
"no grain combiner" conclusion is corrected.

Remaining: find which stage/work-list entry selects combiner 34, and whether it can be selected for a
COLOR/look job. The handler itself is mapped; the selector is the missing piece.

## 2026-12-06: E140 grain selector found

The E140 combiner selector at `0x603c227d` maps effect descriptor IDs to combiners:

| effect ID | combiner |
|---:|---:|
| 2561 | **34** |
| 2562 | **35** |
| 2817 | 36 |
| 2818 | 37 |
| 2820 | 38 |

This is the missing selector that E-P7's 31/32 route could not provide. The 34/35 pair is the likely
Fine/Film grain pair; 36/37/38 select a different effect family. The selector reads the ID from
`(12,a0)` and returns via `ret [a2],8`.

Still needed for non-Grainy slots: the job-ctor tile allocation and work-list entries that make the
grain passes exist. For a look already mapped to a Grainy Film slot, the stock job may supply them —
which is exactly what the pending camera host test checks.

Related: #98.

## 2026-12-07 disassembly correction & `#98` resolution (`analysis/guess` + `emulator-only`)

Full E140 v1.1 disassembly resolved both dead ends above:

- **Table layout correction:** The combiner handler table starts at `0x605221ac` in `{id, handler}` pairs (prior notes read `0x60522200` off by 4 bytes as `{handler, id}`): `0 -> 0x603ae175`, **`1 -> 0x603ad9a2` (Grainy Film)**, **`11 -> 0x603adcb8`**, **`12 -> 0x603add06`** (Soft Focus/Bloom; weight fn `0x603ad6db`), `21 -> 0x603addeb` (LFSR `0xa2737734`), `34..38 -> 0x603adef9..0x603ae0d1`.
- **Why host tests showed no grain/glow (`camera-tested` + `analysis/guess`):** `art_key_hook` (`0x6035712a`) rewrites every active ART slot to Natural `{0, 0, 2}`, so Grainy Film and Soft Focus hosts never constructed grain/bloom work lists.
- **`0x604ed5fe`/`0x604ed604` & `0x603c2290`:** `0x604ed5fe`/`0x604ed604` have **0 code xrefs** in E140 `0x100`, and `0x603c227d`/`0x603c2290` (`34/35`) runs only for `0x0102007b` (**Bleach Bypass II**), not Grainy Film.
- **Working `#98` colour grain route (`camera-tested` v1 `98028379…` & calibrated v2 `529790ac…`; default ON):** `feature_grain` in Section 5 tail (`0x60b8ee50`, `400` B) drives Grainy Film's real `0x8001` texture + Combiner 1 (`0x603ad9a2`) while restoring colour chroma and scaling Y-only grain (`160/352/640` in v2, `camera-tested` PASS; allows `0x80` Soft Focus flag for halation composition). See [grain_texture_experiment.md](grain_texture_experiment.md).
- **Working `#99` Bloom / Halation / Clarity route (`camera-tested`, `125f900b…`; opt-in `--features halation`):** `feature_halation` in Section 7 tail (`0x61378c80`, `460` B) sets `job+16 |= 0x80` on active looks (`effect_id` `1..3`, `strength` `1..5`, `bloom_tint` `0..4`) cleanly before `gr_wl`, hooks `0x603ad6db` for Bloom / Clarity / tinted Combiner-11 weights, and hooks `0x603adcfd` for Combiner-11 chroma spread. Hardware test (`2026-12-07`): Bloom **PASS**, Clarity **PASS**, Grain+Bloom composition **PASS**; Combiner-11 red tint subtly different/similar (confirms E-P7 `HALATION_RED.md` §8–9 source-chroma limit vs white/clipped lights). See [halation_bloom_experiment.md](halation_bloom_experiment.md).
- **Opt-in `#99` Option B CPU Highlight-Threshold Halation (v1 `camera-tested` `284dce91…`, v2 `camera-tested` `38f1694b…`, v3 `camera-tested` `b1522ea6…`; `--features halation-cpu`):**
  - **v1 (`camera-tested`, `284dce91…`, `LOOKS.BIN` `a58631fe…`):** `feature_halation_cpu` (`1,548` B across proven tails in Sections 3/4/6/7/9; `0` gap bytes) layers on `feature_halation`, replaces `SF_FINAL_WORD` (`0x60365d97` -> `hlc_sf_final` `0x6143a68c`, stock `0x6036ae23`), runs `0x6036aca8` (`E140_SF_INTERMEDIATE`) + CPU `Y > 224` bilinear glow pass (`hl_run` `0x6121bd8c`, `gc_open` `0x6121bf18`) + `0x60369b3d` (`E140_SF_OUT`), with WDT timeout bumped `10s -> 30s` at `0x6005b241` / `0x6005bcfd`. Hardware test (`2026-12-07`): red halo & cool tint polarity **PASS** (`swap=False`), brighter scenes skip Pass C & save fast, zero stalls/reboots, active saves up to ~6 s, `Halo Red H` (`str=5`, `w=666`) similar to `Halo Red M` (`str=4`, `w=748`) due to SF pre-blur before Pass A.
  - **v2 (`camera-tested`, `38f1694b…`, `2026-12-07`, `LOOKS.BIN` `a58631fe…`):** Compact `h6` baseline (`1,737` B across Sections 1/3/4/6/7/9) with single `malloc(cells)`, in-place `h6_box`, Pass A `>=248` + 4-sample OR skips, Pass C band/strip skips, batched bus locks (`4` rows Pass A, `1800` pairs Pass C), and `ENABLE_HALATION_CPU=1` returning neutral `1024` for `effect_id=2` in `feature_halation`. Hardware test (`2026-12-07`): `Halo Red H > Halo Red M` **PASS**, active save time slightly faster (~5 s vs v1 ~6 s) with zero stalls/reboots, and `Halo Off` / `Halo Cool M` / `Halo + Grain` **PASS**.
  - **v3 (`camera-tested`, `b1522ea6…`, `2026-12-07`, `LOOKS.BIN` `a58631fe…`):** Full E-P7 `h6` speed pass (`1,961` B across 10 proven tails in Sections 1/2/3/4/5/6/7/9; conflicts `feature_ir_swap`; `0` gap bytes, `0` `clr aN`, `0` `0xf9`/`0xfb`): Pass A 8-sample OR + `T_THR+3` (`227`), `h6_band` `[c0..c1]` column bounds + `h6_z[33]` zero-pair clipping, row-level `h6_map`, shared `g*dY` + 1-compare chroma clamp (`cmp 256` / `asr 31` / `not`) in `h6_p1`, and `budget = 2800` Pass C lock batching. Verified bit-exact in `om-emu` (`verify_halation_cpu_emu.mjs`: `512x512` `Red Med` `2,651,142` steps / `58` flushes vs v2 `3,385,196` / `77`; `2048x256` `2,205,148` steps / `36` flushes vs v2 `3,078,951` / `48`; `W=336 H=200` `558,911` steps / `19` flushes + `verify_halation_emu.mjs` + 18-target `test_em10iv_emu.mjs`). Hardware test (`2026-12-07`): both active save-time improvement and visual parity/regressions (`Halo Off`, `Halo Red H > Halo Red M`, `Halo Cool M`, `Halo + Grain`) **PASS** with zero stalls/reboots.
