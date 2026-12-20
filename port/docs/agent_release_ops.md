# Release ops reference (moved from AGENTS.md)

Read this before building, packaging, flashing or touching `dist/`, `port/releases/` or looks files. Rules still binding; only relocated to save per-session tokens.

## Build → installable output (no approval gate)

1. Change patches in `port/patches/<module>/`.
2. Run the emulator regression: `node port/scripts/test_em10iv_emu.mjs` (writes `port/docs/test_logs/phase3_regression.md`) plus the binary audit (`build_em10iv.py --package-all`).
3. If both pass, build the installable tree right away:
   `python3 port/scripts/build_em10iv.py --release <tag> --film-entry <entry> --fw-version <X.Y>`.
   No human gate, and no `--gate-b` (accepted but ignored). Finish sessions at an installable `dist/<tag>/`.
4. **`--fw-version` is only the label on Setup → Firmware** (X.Y). The camera installs any version over any other (`camera-tested` 2026-12-12: 0.1 flashed over 0.5). Use the release's own version (v0.3.x → `0.3`). `--package` ignores `--fw-version`, so camera builds always use `--release`.
5. The user flashes; you never claim a build works on camera until they report it.

## Where firmware files go (only these places)

| What | Location | Git |
|---|---|---|
| Stock input | `firmware/stock/` | ignored, read-only |
| Dev/emulator builds (`--module`, `--package-all`) | `firmware/builds/<target>/` | ignored, disposable — wipe freely |
| Recipe for **every** flashable build (releases *and* camera-test/diagnostic builds) | `port/releases/<tag>/edits.json` | **committed** |
| Flashable SD-card tree (`DCOLYMP/`, `EM10MOD/`, `restore/`, `SHA256SUMS.txt`) | `dist/<tag>/` | ignored |
| Zip for sharing (only when asked) | `dist/<tag>.zip` | ignored |

- Camera-test variants are tagged releases too, e.g. `v0.3.0-bootdiag`, `v0.3.1-test-grain`. Prune superseded RC/diagnostic recipes from `port/releases/` after the release ships (they remain in git history).
- **Nothing flashable** in `camera_test/` (local notes only), `archive/` (old source experiments), `tmp/` (caches: `tmp/fwcache/`), or the repo root.
- Delete `dist/<tag>/` trees that are superseded; the recipe can rebuild them byte-identically (`--from-edits port/releases/<tag>/edits.json --dist dist/<tag>`).
- Bump the tag rather than overwriting a committed recipe (`--force-release` only for an unreleased tag).

## Camera pre-flight (include in any flashing instructions)

Battery 100%. A separate, labelled restore SD card with `dist/<tag>/restore/E1409999.BIN` in `DCOLYMP/`. Never power off / open the battery door / pull the card while the LED is solid — wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Record results in `port/docs/test_logs/phase4_hardware.md`.

## Shared look format

`LOOKS.BIN` (and `BUNDLES.BIN`) stay byte-compatible with the Caduceus Control Panel (`refs/caduceus-ep7/webapp/`: `CONTROL_PANEL.md`, `LOOK_FORMAT_V4.md`). One panel, one format, one set of share codes (`pk1_`): E-M10 IV is a profile + export target, not a fork. Body differences go in the export translation; new look fields get proposed upstream.
