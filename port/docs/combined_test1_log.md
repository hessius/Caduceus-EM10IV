# Combined Test 1 Log (`agy/combined-test1`)

Branch `agy/combined-test1` combines `agy/usb-charging` (`--usb-charge-log`, `v0.5.2-test16` base) and `origin/agy/camera-test-automation` (`--trace`).

## Done
- [x] Step 1: Merged `origin/agy/camera-test-automation` (`76cb668`) into `agy/combined-test1` (`77b904f`). Resolved the single conflict in `port/scripts/build_em10iv.py` keeping `--usb-charge-log` and `--trace` independent and off by default.
- [x] Step 2: Moved `feature_usb_charge_log` `USBCHG_STP` from `0xa2682ce0` to `0xa2682ce8` (4 B in main `.bss` alignment slack `0xa2682cc8..0xa2682cff` below `0xa2682d00`, right after `feature_trace` `0xa2682ce0..0xa2682ce5`; 0 stock u32 literals across all aliases `0x?2682ce8..0x?2682ceb` (`analysis/guess`); zeroed at boot by `hw_fill_zero` from `0x60020074`, unused by all other modules; verified 0 at boot and untouched in `om-emu` stock write probe, `emulator-only`). Added `check_fixed_ram()` in `port/scripts/module_layout.py` (with cached/uncached alias normalization + selftest), wired it into `build_em10iv.py` across all 9 fixed-RAM modules, and added build-time negative test + combined audit case in `check_release_audit.py` (`30635b3`).
- [x] Step 3a: Byte-identical OFF build vs `v0.5.2-test16`: PASS (`edits=848`, `0x100` SHA-256 `62f3bca31af9eff26d555fbc4b0d7fc195173eae35869211f1fc39f4da5ca4f2`).
- [x] Step 3b: `verify_usb_charge_log_emu.mjs` PASS (all 4 tests, including `0xa2682ce8`/`0x62682ce8` write probe); `verify_trace_emu.mjs` PASS (all 6 tests) (`emulator-only`).
- [x] Step 3c: New `port/scripts/verify_combined_test1_emu.mjs` PASS (`TR_PTR=0xa1e39340`, `USBCHG_STP=0xa1e69640`, `USBCHG.TXT=4 rows (wr_ok=4)`, `TRACE.TXT=15 raw + 22 ca (END ok)`, 0 strict/loaded/ungated findings, `emulator-only`).
- [x] Step 3d: `test_section_gate.py`, `test_image_store_audit.py`, `check_frozen_layout.py`, `check_repo_guard.py`, `check_release_audit.py` (incl. `v2 v0.5.2 defaults + usb_charge_log + trace` + negative fixed-RAM build refusal), `module_layout.py --selftest` all PASS.

- [x] Step 3e: One full regression (`test_em10iv_emu.mjs --jobs`, 43 min) with `E140_MYSET_MENU_EDITS`, `E140_ST_EDITS`, `E140_BTN_EDITS`, `E140_MS2_EDITS` and `E140_BL_EDITS`
  on the combined build. Three of four groups exit 0; the fourth stopped in `testSelftest`: `SCP: one run, press swallowed` counted 3 writes instead of 2.
  Cause: the test assumed only the self-test calls `fwrite`; the third call came from the charge logger's 10 s row (return address `0x60215917`, inside its blob).
  The test now tells the callers apart. Rerun, all exit 0: `testSelftest`, and the six tests the stop had skipped (`testSafetyStep5`, `testSdLoader`, `testBootLook`,
  `testFilmSims`, `testArtFilter`, `testSec1Probe`). The full suite was not run again. Firmware code did not change after the regression. All `emulator-only`.
- [x] Step 4: Built `v0.0.0-autotest1` into `dist/v0.0.0-autotest1/` (not in git). `DCOLYMP/E1409999.BIN` SHA-256
  `dd5999e27f622dad6e806f60477001366363f8c6525e00046246916d09174579`; a rebuild from the edit set used in the regression gives the same hash.
  The local recipe is in `port/releases/v0.0.0-autotest1/`: do not commit it.
- [x] Step 5: `combined_test1_camera.md`.

## Next
- [ ] Camera test by Jesper, following the sheet.
