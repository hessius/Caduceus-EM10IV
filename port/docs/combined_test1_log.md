# Combined Test 1 Log (`agy/combined-test1`)

Branch `agy/combined-test1` combines `agy/usb-charging` (`--usb-charge-log`, `v0.5.2-test16` base) and `origin/agy/camera-test-automation` (`--trace`).

## Done
- [x] Step 1: Merged `origin/agy/camera-test-automation` (`76cb668`) into `agy/combined-test1` (`77b904f`). Resolved the single conflict in `port/scripts/build_em10iv.py` keeping `--usb-charge-log` and `--trace` independent and off by default.
- [x] Step 2: Moved `feature_usb_charge_log` `USBCHG_STP` from `0xa2682ce0` to `0xa2682ce8` (4 B in main `.bss` alignment slack `0xa2682cc8..0xa2682cff` below `0xa2682d00`, right after `feature_trace` `0xa2682ce0..0xa2682ce5`; 0 stock u32 literals across all aliases `0x?2682ce8..0x?2682ceb` (`analysis/guess`); zeroed at boot by `hw_fill_zero` from `0x60020074`, unused by all other modules). Added `check_fixed_ram()` in `port/scripts/module_layout.py` (with cached/uncached alias normalization + selftest), wired it into `build_em10iv.py` across all 9 fixed-RAM modules, and added build-time negative test + combined audit case in `check_release_audit.py`.

## Next
- [ ] Step 3: Run all required verification tests on final code (byte-identical off build, individual emu tests, combined emu test, audits, and one full regression covering the combined build).
- [ ] Step 4: Build `v0.0.0-autotest1` into `dist/v0.0.0-autotest1/` (exact `v0.5.2-test16` recipe + `--usb-charge-log` + `--trace`) with binary audit; ensure no `v0.0.0-autotest1` recipe under `port/releases/`.
- [ ] Step 5: Write `port/docs/combined_test1_camera.md` and verify all button/menu names exist in this build.
- [ ] Step 6: Commit and report.
