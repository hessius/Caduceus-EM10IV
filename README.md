# Caduceus — Olympus OM-D E-M10 Mark IV (`E140` v1.1)

Based on Caduceus for the Olympus PEN E-P7 by `cakelesscoder` ([github.com/cakelesscoder/caduceus-ep7](https://github.com/cakelesscoder/caduceus-ep7)).

> **STATUS WARNING (`AGENTS.md` Rule 12): `emulator-only` / `analysis/guess` (Pre-Gate B — NOT `camera-tested`)**  
> **DO NOT FLASH** any build from this repository onto real hardware yet. Phase 3 is at a pre-Gate B baseline with open code-review blockers that must be resolved and re-verified before hardware testing.

## Target Hardware

- **Camera:** Olympus OM-D E-M10 Mark IV (`E140`, model code `0x1400`)
- **Processor / SoC:** TruePic VIII / Panasonic MN10300 AM33-2
- **Stock Firmware Base:** `OLY_E_140_1100_0000_0000.BIN` (v1.1)

## Firmware Disclaimer

This repository contains **no Olympus / OM Digital Solutions firmware binaries**. `firmware/stock/`, `firmware/builds/`, `refs/`, and all `*.BIN` / `*.bin` files are excluded via `.gitignore`. Stock firmware is fetched locally on the developer's machine using `refs/om-emu` and verified by exact SHA-256 before building.

## Directory Overview

- [`port/config/`](port/config/e140.json) — `E140` v1.1 target configuration (section tails, services, RAM slots, hook sites, UI SIDs)
- [`port/patches/`](port/patches/) — Modular MN10300 assembly and Python patch builders (`safety_step3_text`, `safety_step4_data`, `safety_step5_noop`, `feature_sd_loader`, `feature_film_sims`)
- [`port/scripts/`](port/scripts/) — Section/signature/RAM probes, deterministic OE `.pkg.bin` builder (`build_em10iv.py`), and `om-emu` harness/regression suite (`test_em10iv_emu.mjs`)
- [`port/docs/`](port/docs/) — Space audit, address map, architecture decision (Option A: Color Creator integration), progress log, and emulator test logs
- [`AGENTS.md`](AGENTS.md) & [`PROJECT_PLAN.md`](PROJECT_PLAN.md) — Hard safety rules and phased execution plan

## Safety & Compatibility Rules

1. **Section Tails Only (`AGENTS.md` Rule 3):** 100% of injected code and static data must reside inside proven loaded section tails (`7,796 B` total across 8 sections). Inter-section gaps are **FORBIDDEN** (0 bytes allowed).
2. **5-Step Hardware Safety Ladder (`AGENTS.md` Rule 10):** Real-camera testing proceeds strictly step by step (v1.1 verification -> `OK + Power` stock restore round-trip -> harmless version string -> harmless data edit -> section-tail no-op trampoline -> MVP film simulations) with a dedicated Stock Restore SD card on hand.
3. **Control Panel Compatibility (`AGENTS.md` Rule 7):** Uses the shared Caduceus `LOOKS.BIN` v3/v4 format and `pk1_` share codes without forking the Control Panel.

## Attribution & License

Licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) for full upstream attributions (`cakelesscoder/caduceus-ep7`, `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3`, and `tadejs/caduceus-om5`).
