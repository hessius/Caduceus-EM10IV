# Camera Test Automation — Progress Log

Branch: `agy/camera-test-automation` (worktree `.worktrees/camera-test`)
Work order: `port/docs/camera_test_automation.md`

## Phase 0 questions for Jesper (no new firmware needed)

Already known (`camera-tested`, 2026-12-26): switching on with the USB cable in shows "Spara, MTP, Sluta"; choosing Sluta shows "USB-Kabel Bort"; pulling the cable at that text returns to live view without a restart and shooting works.

1. Plug the USB cable in while the camera is already on in live view: does the same "Spara, MTP, Sluta" menu appear?
2. In the camera menu, find `USB Mode`: what options are listed, and can it be set permanently to Storage (Spara)?
3. Choose Spara (Storage): does the SD card mount in Finder? Eject it in Finder, then unplug the cable — does the camera return to live view by itself, or restart?
4. Plug the USB cable back in without switching the camera off: does the card mount again?
5. Set Sleep to Off, start with a full battery in live view, and time how long the camera stays on (sets the safe run budget).
6. Switch the camera off with the USB cable still plugged into the Mac: does the charge lamp come on?

---

## Log

### 2026-12-26 — Setup & Phase 1 complete (`emulator-only`)
- Worktree verified on `agy/camera-test-automation`, `firmware/stock` and `refs` symlinks present.
- Baseline `E140_PART_LOG=/tmp/selftest.md node port/scripts/test_em10iv_emu.mjs --only=testSelftest`: **PASS** (`feature_selftest: PASS`). (Note: `--only=` requires `E140_PART_LOG` to be set.)
- Authored `port/docs/emulator_gaps.md` documenting 12 real camera misses from `phase4_hardware.md`, `known_issues.md`, and `v0.5.2_*.md` plus an audit of om-emu's built-in checks (Issue #170).
- Added patched om-emu helper (`port/scripts/prepare_om_emu.py` + `port/scripts/emu_patches/om_emu_e140.patch`, builds into gitignored `tmp/om-emu-e140/` without touching `refs/`) and made `e140_session.mjs` / `e140_emu.mjs` honor `OM_EMU_DIR`.
- Added 5 Phase 1 checks + `port/scripts/emu_harness/settings_diff.mjs` + `port/scripts/verify_emu_gaps.mjs`:
  1. `STRICT_ALLOW.E140` (`--strict on`): catches `cave-store` (`v0.5.2-test1` Sec 1 ext crash) & `image-store`; 0 findings on current 51-module v0.5.2 stack.
  2. E140 `--loaded on` (`S-STALERAM`): poisons unloaded inter-section gaps with `0xA5`, fetch-guards them, and flags `unloaded-read`; 0 unloaded ranges on current 51-module v0.5.2 stack.
  3. E140 `--sec-ready`: catches ungated Sec 2→6 branches statically (`ungated-branch`) and at runtime (`unready-run`, `READY=0x00000001`); 0 ungated branches (36/36 gated) on current stack.
  4. `OM_POISON_RAM=1`: poisons non-`.bss` RAM `0x62795000..0x62fe0000` (covering `0xa2aea600`) with `0xA5`; catches `v0.5.2-test11-exp` Screenshot S1 fault; current build clean (`STP=0`).
  5. `settings_diff` (all 1,198 MySet sids via `0x602dae6e` in ~32 ms): catches MySet recall clobbering button sids 48/49 without `feature_myset_keep_btn`; 0 unexpected changes across 1,198 sids with `keep_btn`.
- Verified (`emulator-only`): `node port/scripts/verify_emu_gaps.mjs` PASS (all 5 negative + positive), `test_section_gate.py` PASS, `test_image_store_audit.py` PASS, `verify_section_gate_emu.mjs` PASS, `check_repo_guard.py` PASS.

### 2026-12-26 — Phase 2 complete up to flash gate (`feature_trace` + `trace_diff.mjs`, `emulator-only`)

#### Architecture, hook sites, section & space used
- **Module:** `port/patches/feature_trace/` (`--trace`, OFF by default; `--trace OFF` produces 100% byte-identical edits: 837 edits).
- **Mac tool & suite:** `port/scripts/trace_diff.mjs`, `port/scripts/verify_trace_emu.mjs`.
- **Section & space used (full 52-module v0.5.2 + `--trace` stack):**
  - `feature_trace` blob in **Section 1 extension** (`reloc1`, read-only at runtime): `0x60211040..0x60211520` (**1,248 B**).
  - Total Section 1 extension (`0x60210800..0x60220800`, 65,536 B): `17,982 B` used, `45,848 B` free (vs `16,726 B` used / `47,128 B` free with `--trace` OFF; delta `+1,256 B`, zero Button Function picker/UI changes because `VAL_TRACE` was removed and flush uses the existing `Self-test now` action `0x7C0C`).
  - **Mutable state (zero writes into the firmware image):**
    - 6 B in main `.bss` alignment padding `0xa2682ce0..0xa2682ce5` (`TR_PTR` u32, `TR_STATE` u8, `TR_REQ` u8; zeroed at every boot by stock `hw_fill_zero`, 0 ROM xrefs, verified 0 stock writes in `om-emu`).
    - 8,192 B heap block `TR` (`malloc` Class 2, allocated **only** if `C:\EM10MOD\TRACE.TXT` already exists on the card): lock-free dual single-producer buffers — `raw_entries[128]` (HLS task, `+64`) and `ca_entries[380]` (CA task, `+2112`), 16 B/entry `{u32 time_us, u32 raw_ev, u32 ca_ev, u32 (ca_before<<16)|ca_after}`, with `raw_drops` / `ca_drops` counters when full. Timestamp from stock E140 free-running microsecond down-counter `0x3fffffff - *(u32*)0x9890014c` (`0x60022321`).
    - Transient 2,048 B format buffer allocated and freed inside `tr_flush` (flushed in chunks at `>= 1920 B`, terminated with `END\r\n`).
- **Hook sites:**
  1. `0x602d70a6` (`appevent_any`, Section 2) → section gate `0x6055b690` (Section 2 tail, 27 B) → `sd_hook` (Section 6 tail `0x605b1900`) → `sd_hook_out` tail-jumps to `tr_raw` (Section 1 ext `0x60211040`) → `appevent_any` resume `0x602d70ae`.
  2. `0x60f57978` (`ca_dispatch` vtable slot, Section 6, 4 B; caller `0x60cc4322`, Section 6) → `bf_dispatch` (Section 1 ext `0x602138c0`) → `tr_ca` (Section 1 ext) → stock `ca_dispatch` (`0x60cf1535`, Section 6). When `feature_btn_fn` is absent, `0x60f57978` points directly to `tr_ca`.
  3. Card write (`tr_flush_stub` / `tr_flush`, Section 1 ext): chained from `feature_selftest` `st_run` (`E140_NEXT`) or `sd_loader` `do_debug` when `feature_selftest` is absent; runs exclusively in the HLS task (`sd_gate`) context, never from a hook. On-demand flush via existing Button Function action `Self-test now` (`0x7C0C`, sets `TR_REQ=1`, `P_LGON=0`, `P_ST_DONE=0` — flushes `TRACE.TXT` even when `SELFTEST.TXT` is absent, and flushes both if present).

#### Load-order argument (`AGENTS.md` Hard Rule 5)
- E140 copies sections sequentially `1,2,3,4,5,6,7,8,9` (`analysis/guess`, `port/docs/load_order_check.md`).
- **Sec 2 site (`0x602d70a6`) → Sec 6 (`sd_hook`) → Sec 1 ext (`tr_raw`, `tr_flush_stub`) → Sec 7 (`cl_first`):** routed through `section_gate.py` gate at `0x6055b690` in **Section 2 tail** (copy order `2 <= 2`). The gate tests `btst 1,(0xa272e471)` (`READY` bit 8 = section 9 copied and constructed, which implies sections 1..9 are all ready). While the gate is closed, stock instructions execute directly and neither `sd_hook` nor `feature_trace` can be reached.
- **Sec 6 vtable slot (`0x60f57978`) → Sec 1 ext (`bf_dispatch` → `tr_ca`) → Sec 6 (`ca_dispatch` `0x60cf1535`):** the vtable slot and its caller (`0x60cc4322`) are in Section 6 (copy order 6), while `bf_dispatch` and `tr_ca` are in Section 1 extension (copy order `1 <= 6`). Section 1 extension is already loaded before Section 6 exists, so no gate is required.
- Verified statically and dynamically by `--sec-ready` (`0` ungated branches, `36/36` gated), `--loaded on` (`0` unloaded ranges), `--strict on` (`0` findings), and `audit_no_image_stores`.

#### What is `emulator-only` (and not yet `camera-tested`)
- **All of Phase 1 and Phase 2 is `emulator-only`:** `feature_trace` ring buffer, `tr_raw`, `tr_ca`, `tr_flush`, microsecond timer `0x9890014c` deltas on real hardware, `0xa2682ce0..0xa2682ce5` `.bss` silence on real hardware, `Self-test now` (`0x7C0C`) flushing `TRACE.TXT` on real hardware, and `trace_diff.mjs` comparison against a real camera trace.
- **Phase 2 acceptance items still needing the real camera:**
  1. One real camera trace recorded from an E-M10 IV (`EM10MOD/TRACE.TXT`) — specifically the Toggle SCP first-use capture in ART mode.
  2. Reading and comparing that real camera `TRACE.TXT` against `om-emu` with `port/scripts/trace_diff.mjs`.
- **Note / discovery (`emulator-only`):** E140's stock FAT `fopen("wb")` (`0x60040b98`) overwrites from offset 0 without truncating when a newer run is shorter than the previous `TRACE.TXT`. `parseTraceText` in `trace_diff.mjs` treats `END` as logical EOF so we never unlink the opt-in file.
- **Failed / reverted idea:** Initially added a separate `VAL_TRACE = 0x7C0D` ("Save trace") picker entry in `feature_btn_fn`; `testBtnFn` caught the picker list delta (`+31757`). Removed `0x7C0D` so tracing on vs off leaves the Button Function picker and entire test suite 100% identical (flushing via existing `Self-test now` `0x7C0C` instead).
- **Phase 1 harness fix:** Restored all named re-exports from `om-emu/emu/host/session.mjs` in `port/scripts/emu_harness/e140_session.mjs` (preserving `OM_EMU_DIR` and `READY` word `0xa272e470=ff01`).

#### Test results (exact printed output, all `emulator-only`)
- **Byte-identity & Python audits:**
  - `BYTE_IDENTICAL_OFF: PASS (837 edits; TRACE_ON=838 edits, sec1_ext used=17982 B, free=45848 B)`
  - `test_section_gate.py`: `[PASS] 36 gate templates` / negative checks PASS
  - `test_image_store_audit.py`: `PASS`
  - `check_release_audit.py`: all legacy / v2 / v0.5.2 matrices PASS
  - `check_repo_guard.py`: `repository guard: PASS (418 tracked files)`
- **Focused suites on the `--trace`-enabled build (`9ec5c32`):**
  - `E140_ST_EDITS=.../trace_full.json node port/scripts/test_em10iv_emu.mjs --only=testSelftest`: `RC_SELFTEST=0` (`feature_selftest: PASS`)
  - `E140_BTN_EDITS=.../trace_full.json node port/scripts/test_em10iv_emu.mjs --only=testBtnFn`: `RC_BTNFN=0`
  - `OM_EMU_DIR=.../tmp/om-emu-e140 OM_POISON_RAM=1 E140_EDITS=.../trace_full.json node port/scripts/emu_harness/verify_screenshot_emu.mjs`: `SCREENSHOT: ALL PASS (emulator-only)` (`RC_SHOT=0`)
  - `node port/scripts/verify_trace_emu.mjs` (`RC_TRACE=0`):
    ```
    [PASS] Test 1 (RAM write-probe): 0xa2682ce0..0xa2682ce7 starts 0 and has 0 stock writes
    [PASS] Test 2 (opt-in absent): TR_PTR=0, TR_STATE=2, no TRACE.TXT created, 0 strict findings
    [PASS] Test 3 (debug-trace parity + Self-test now flush without SELFTEST.TXT): 26/26 entries match om-emu debug trace identically (Delete=Toggle SCP 0x02000084->0x0100008a, MENU, INFO; 0 strict/unloaded/ungated findings)
    [PASS] Test 4 (RUN increment + Self-test now): RUN 1->2, Self-test now flushed both SELFTEST.TXT (0 fail) and TRACE.TXT
    [PASS] Test 5 (drop counters + 508-entry chunked flush, minimal build): raw=128 raw_drop=3 ca=380 ca_drop=4 END ok
    [PASS] Test 6 (trace_diff CLI, Toggle SCP dial-2 rehearsal): MATCH on identical trace (exit 0), exact FIRST DIFFERENCE #1 on simulated bug (exit 1)
    ALL PHASE 2 TRACE TESTS PASSED (emulator-only)
    ```
- **Full emulator regression (`node port/scripts/test_em10iv_emu.mjs`, 52m51s, exit 0, covering `e140_session.mjs` changes):**
  - `ALL PHASE 3 TESTS PASSED (emulator-only). Detail: /Users/jesperhessius/Dev/Caduceus-EM10IV/.worktrees/camera-test/port/docs/test_logs/phase3_regression.md`

#### Short camera test sheet — First Trace (Toggle SCP in ART, ~3 minutes)
*Do not flash yet — awaiting Jesper's go-ahead to build the flashable v0.5.2 + `--trace` image (`v0.0.0-autotest1`) into `dist/` after binary audit.*
- **Pre-flight:** Full battery, stock/restore `.BIN` ready on a spare card (or `OK + Power` recovery path intact — untouched).
- **Card prep:** Create an empty file `EM10MOD/TRACE.TXT` on the SD card (keep existing `EM10MOD/LOOKS.BIN`; optionally keep `EM10MOD/SELFTEST.TXT` to verify both at once).
- **Steps (~2–3 min):**
  1. Power on in **ART** mode (mode dial on `ART`). Wait ~3 seconds for live view.
  2. In `Custom Menu B -> Button Function`, verify **Delete** = `Toggle SCP` and assign **REC** (or **Fn**) = `Self-test now`, then return to ART live view.
  3. Open the ART filter menu / live view where Toggle SCP previously failed to close the ART menu.
  4. Press **Delete** twice (pause ~1 s between presses).
  5. Press the real **SCP** button twice (pause ~1 s between presses).
  6. Press **REC** (`Self-test now`) once, then half-press shutter (`S1`) once and wait ~2 s so `sd_gate` flushes `EM10MOD/TRACE.TXT` (if `SELFTEST.TXT` is present it refreshes too).
  7. Power off, pull card, copy `EM10MOD/TRACE.TXT` to Mac, and run:
     `node port/scripts/trace_diff.mjs <path/to/TRACE.TXT> --patch <edits.json> --dial 2 --prop 0xecc2:5=0x7c0a`
- **Send back:** `EM10MOD/TRACE.TXT` (and `EM10MOD/SELFTEST.TXT` if present) plus a 1-line note on what happened on screen at steps 4 and 5.
- **What could go wrong:** If `EM10MOD/TRACE.TXT` is absent, tracer does nothing (0 allocation, 0 card writes). If the camera hangs/crashes, pull battery and restore stock firmware via `OK + Power`.

#### Handoff / Stop Point
- **Stopped at the flash gate:** No flashable image exists under `dist/` or `port/releases/`; Phase 3 has not started.
- **Next (only after Jesper approves):** build `v0.0.0-autotest1` (current v0.5.2 flags + `--trace`) into `dist/v0.0.0-autotest1/` with binary audit, hand over hash + steps for the first camera trace, then run `trace_diff.mjs` on the returned `EM10MOD/TRACE.TXT`.
