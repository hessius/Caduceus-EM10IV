# Release hardware gate checklist (`v0.1.0`)

> **Status: COMPLETED — `camera-tested` PASS (2026-12-04).** Gate A (ART), Gate B (Color Creator >4) and
> Gate C (edge/stress, Color Creator build) passed; no crashes, freezes, or corruption. Results are recorded
> in `port/docs/test_logs/phase4_hardware.md`. This file remains as the reproducible gate runbook.

## Candidate artifacts

| Build | UX | Package SHA-256 | Staged at |
|---|---|---|---|
| `v0.1.0` release | ART Filter (31 slots) | `4342ea577cc57bfba641d390b65f2760f0a93c6a8e0179e122906aa10a75a90a` | `dist/v0.1.0/` |
| `v0.1.0-cc-hw` | Color Creator (12-look pack) | `9929af2bc79786ec55ab44f293fa6a376f400778d47f75be2eb5b106056335f2` | `sdcard_staging/mvp_builds/v0.1.0_cc_12looks/` |
| Stock restore | — | `9de6891f5c54ea81acb697be3dca709596d9c62a65a8029f76ff0b0d8bdbb579` | both `restore/` folders |
| 12-look pack | — | `13bec34a0e04e7d87197c1ec917b1ffeab30d59e155bb5d4fec5cb7a737d27f1` | CC staging `EM10MOD/LOOKS.BIN` |

The ART candidate is **0x100-only** (no `0x102` thumbnails). The CC candidate is a test build of the same
patch set with `--ux color_creator`; it is not the default release artifact.

## Pre-flight (every flash)

- [ ] Battery **100%**.
- [ ] Dedicated, labelled **Stock Restore** SD card with untouched official v1.1 in `DCOLYMP/`.
- [ ] Camera on stock v1.1 (`Setup → Firmware` = `1.1`).
- [ ] `SHA256SUMS.txt` verified on the computer.
- [ ] Never power off / open the battery door / remove the card while the LED is **solid**.
- [ ] Delete `DCOLYMP/*.BIN` from the shooting card after each flash.

## Gate A — ART release artifact

- [ ] Flash `dist/v0.1.0/DCOLYMP/E1409999.BIN` with `dist/v0.1.0/EM10MOD/LOOKS.BIN`.
- [ ] `Setup → Firmware` shows `Caduceus 0.1`; clean boot.
- [ ] ART1 (slot 0), ART1 II (slot 1), Soft Focus (slot 2), Pale I (slot 3) show the four names and apply.
- [ ] A higher slot applies the expected look or stock fallback when the pack has only 4 looks: ART8/slot 13
      (Cross Process I), ART9/slot 15 (Gentle Sepia), ART16/slot 30 (Instant Film).
- [ ] Remove `EM10MOD/` → stock ART names/effects, stock JPEGs.
- [ ] P/A/S/M, S1/S2, burst, video, playback, sleep/wake.
- [ ] RAW + JPEG pair for 2 looks; `.ORF` remains clean.
- [ ] Flash `restore/E1409999.BIN` → `Body: 1.1`.

## Gate B — Color Creator >4 looks

- [ ] Flash `v0.1.0_cc_12looks/DCOLYMP/E1409999.BIN` with its 12-look `EM10MOD/LOOKS.BIN`.
- [ ] Color Creator Hue 0, 3, 4, 9, 11 select looks 0, 3, 4, 9, 11 respectively (this is the >4 proof).
- [ ] Hue 12+ keeps stock Color Creator (fallback).
- [ ] No colour-wheel tint stacking on active looks (the #18 fix); manual WB shift still works.
- [ ] Remove `EM10MOD/` → 100% stock Color Creator.
- [ ] RAW + JPEG pair for 3 looks; `.ORF` clean.
- [ ] Flash `restore/E1409999.BIN` → `Body: 1.1`.

## Gate C — stress / edge cases (ART build)

- [ ] 0-byte / truncated / corrupt `LOOKS.BIN` → clean boot, stock behaviour.
- [ ] `DEBUG.TXT` present → `CADLOG.TXT` line; absent → no `CADLOG.TXT` writes.
- [ ] Card swap and in-camera format; re-copy `EM10MOD/`.
- [ ] Battery-pull test only if necessary; prefer normal power-off.

## Sign-off

- [ ] No crash, freeze, boot loop, or RAW corruption observed.
- [ ] Results recorded in `port/docs/test_logs/phase4_hardware.md` with `camera-tested` labels and hashes.
- [ ] User approves promoting the tested hash to the tagged release (issue #28).
