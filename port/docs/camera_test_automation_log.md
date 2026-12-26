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
- Next: Phase 2 — on-camera event/CA-state ring buffer (`feature_trace` -> `EM10MOD/TRACE.TXT`) and Mac `trace_diff` tool.
