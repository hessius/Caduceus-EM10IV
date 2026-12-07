# Grain gain table experiment

**Status:** `emulator-only` data edit; camera test pending. Not in default/release targets.

## What it changes

E140 grain gain tables:

- `0x604ed5fe`: `110/300/600` → `55/150/300`
- `0x604ed604`: `50/75/100` → `25/38/50`

Data-only; no code hooks. Target `caduceus_both_grain_host`; installer opt-in `--features grain-low`.

## Why

The stock Grainy Film JPEG has very heavy fixed grain. If the look-host route keeps that stage, halving the
gain tables should make it usable. If the JPEG grain is unchanged, Grainy Film uses a different gain path.

## Test build

`camera_test/SD card files (grain-low)` with `LOOKS_grain_host.bin`:

- ART2 Glow Test
- ART5 Grain Warm
- ART6 Grain Cool

## Interpretation

- ART5/6 colour + lighter grain → host route works and these tables control it.
- ART5/6 colour + same heavy grain → host route works, different grain path.
- ART5/6 monochrome → effect-key path suppresses the stock stage.

No camera action was taken by the agent.

## Camera result — 2026-12-07

Reported after the halved-gain host build (`a0773b1c…`):

- ART5/6 show **colour** (host route works for colour).
- Grain is **very subtle or absent**; hard to see even on a large monitor, with only a slight texture difference between ORF and JPEG.
- ART2 Glow Test shows **no glow**.

Interpretation: halving the tables may be too much, **or** the look/effect-key path suppresses the stock grain stage. The next discriminator is the same host pack with **stock gain tables** (`02ac3a21…`, no `feature_grain_gain`). If that is heavy like `PC060070`, the tables control the grain and can be tuned; if it is still subtle, the host pipeline is suppressing the stage.
