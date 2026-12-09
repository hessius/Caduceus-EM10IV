# Agent Execution Rules for Caduceus OM-D E-M10 Mark IV Port

> **AUDIENCE:** Autonomous Engineering Agent (`agy`)  
> **TARGET HARDWARE:** Olympus OM-D E-M10 Mark IV (`E140`, TruePic VIII, MN10300 AM33, firmware v1.1)  
> **PRIMARY GOAL:** Safe, reversible, Control-Panel-compatible port of Caduceus film simulations verified end-to-end in `om-emu` before any real-camera flashing.

---

## 0. Absolute Prohibitions (Hard Guards)

1. **NEVER modify `refs/`** — all reference repos are read-only.
2. **NEVER modify `PROJECT_PLAN.md`** (read-only execution plan). Never weaken `.gitignore` guards excluding `refs/`, `firmware/`, or `*.BIN` firmware binaries.
3. **Git & GitHub Workflow:** Never push directly to `main` or force-push — the user controls `main`. Agents may create feature branches, commit scoped changes on feature branches, and open Pull Requests or Issues with explicit user approval. Never commit Olympus firmware blobs (`*.BIN`, `firmware/stock/`, `firmware/builds/`, `refs/`).
4. **NEVER flash or instruct flashing** until **HUMAN GATE B** (Phase 4) with explicit user approval.
5. **NEVER copy raw addresses from E-P7 (`E142`), OM-3 (`E147`), E-M1 II (`E125`), OM-5 (`E144`), or any other body.** Every address must be verified on `E140` v1.1 stock firmware.
6. **NEVER place code or data in inter-section gaps** — only in proven *loaded section tails* (Rule 3 below).
7. **NEVER present emulator-only or analysis/guess results as camera-tested.** Label every finding: `camera-tested`, `emulator-only`, or `analysis/guess`.

---

## 1. Immutable Stock Firmware

Files in `firmware/stock/` are **strictly read-only**. Builders must:
- Verify model ID `E140` (0x1400) and exact SHA-256 of the stock input binary before any work.
- Refuse to run on mismatch.
- Stock `E140` v1.1: `OLY_E_140_1100_0000_0000.BIN`, 111,017,984 bytes, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd` (matches `refs/om-emu/BLOBS.sha256` line 28).

---

## 2. Never Touch Bootloader / Updater

No patch may modify:
- Bootloader regions
- Flash update routines  
- Early reset vectors
- The `OK + Power` SD recovery path must remain **100% stock**.

---

## 3. Section Tails Only — NEVER Inter-Section Gaps (Critical Hardware Rule)

> **From `refs/caduceus-om3/CLAUDE.md` and `research/README.md` — verified on OM-3 hardware.**

Empty gaps between firmware sections **may appear writable and executable inside `om-emu`** but are **NOT copied into RAM by the real camera's loader**, causing immediate crashes on real hardware.

**Every byte of injected code or static data MUST reside strictly inside a proven *free section tail* within the loader's verified copy range.**

- Audit via `refs/caduceus-om3/research/tools/sections.py` and `oe_decode.py` on `E140`.
- Explicitly mark all inter-section gaps as **FORBIDDEN** in `port/docs/space_audit.md`.
- 100% of injected code/data must lie inside proven loaded section tails (0 bytes in inter-section gaps).

---

## 4. Never Flash Foreign Binaries

All generated binaries must be built **exclusively from verified `E140` v1.1 stock firmware**. Never copy raw addresses from `E142`, `E147`, `E125`, `E144`, or any other body.

---

## 5. Emulator-First & Deterministic Verification

Every single patch must:
1. First be loaded in `om-emu` (`--patch`) and pass automated boot, menu navigation, and S1/S2 shutter tests.
2. Generate a flashable `.BIN` only after emulator regression passes.
3. Every build must emit deterministic output verified via `SHA256SUMS` and a region/diff audit.

---

## 6. Verify Every Signature/Shape Match & RAM Workspace

- A `port_sigmatch.py` or instruction-shape hit is a **lead, never proof**.
- Confirm surrounding MN10300 disassembly, xrefs, stack frame, and register clobbering on `E140` before hooking.
- Any RAM workspace must be empirically verified as untouched via `gapprobe.mjs`-style write probing in `om-emu`.

---

## 7. Preserve Shared Look Formats

Keep `LOOKS.BIN` (and `BUNDLES.BIN` if used) **strictly compatible with Caduceus Control Panel** (`refs/caduceus-ep7/webapp/README.md`, `CONTROL_PANEL.md`, `LOOK_FORMAT_V4.md`).

- One Control Panel, one look format, one set of share codes (`pk1_` / look links).
- Add E-M10 IV as a profile + export target in the shared panel — **don't fork the panel**.
- Camera differences belong in the profile and export translation, not in a new look format.

---

## 8. Graceful SD Fallback

Any SD card loader must:
- Validate file existence, magic bytes, version, bounds, and checksums.
- Missing or corrupt files must **silently fall back to 100% stock behavior** without crashing or stalling boot.

---

## 9. Attribution & Licensing

Retain upstream `NOTICE` and credit:
- `cakelesscoder/caduceus-ep7` (Apache-2.0)
- `flatpanda/om-emu` (own licence)
- `emudojo/caduceus` (E-M1 II port, Apache-2.0)
- `androidfanman/caduceus-om3` (Apache-2.0)
- `tadejs/caduceus-om5` (Apache-2.0)

Include near the top of README and About text:  
"Based on Caduceus for the Olympus PEN E-P7 by cakelesscoder (github.com/cakelesscoder/caduceus-ep7)"

---

## 10. Hardware Safety Gate (5-Step Ladder)

Never instruct the user to skip any step of the 5-step hardware safety ladder in Phase 4:

| Step | Description |
|------|-------------|
| 1 | Official Stock Update (verify camera on v1.1) |
| 2 | Stock Restore Round-Trip (`OK + Power` with untouched stock) |
| 3 | Harmless Version String + Restore (e.g., append `C0.1` / `Caduceus`) |
| 4 | Harmless Data Edit (reversible, non-critical config/UI table) |
| 5 | Verified Section-Tail Code Cave + No-Op Hook (prove section tail loads on real hardware) |
| 6 | MVP Film Simulations (`feature_sd_loader` + `feature_film_sims`) |

**Mandatory Pre-Flight Checklist (before EVERY step):**
- Battery charged to **100%**.
- Dedicated **Stock Restore SD card** prepared and labeled separately with untouched official `E140` v1.1 in `DCOLYMP/`.
- Never power off, open battery door, or remove SD card while status LED is **solid/steady**. Wait until LED **blinks steadily**.
- Always delete `DCOLYMP/*.BIN` from the active shooting SD card after a flash completes.

---

## 11. MN10300 (AM33) Calling Convention & Register Rules

From `refs/caduceus-om3/CLAUDE.md` and `research/NOTES.md`:

- `call f,[regs],N` writes the return address at `(0,sp)` and **overwrites MDR**.
- Register preservation: trampolines must save/restore all clobbered registers per the callee's frame size.
- `clr aN` assembles to an AM33-2 extended opcode (`f9 68 bb`) the stock code never uses — **the emulator rejects it**; use `mov 0,aN` instead.
- Opcode audit must refuse `clr aN`.

---

## 12. Status Labeling (From `refs/caduceus-om3/CLAUDE.md`)

**Every finding, address, and claim must be labeled with its verification status:**

| Label | Meaning |
|-------|---------|
| `camera-tested` | Seen on a real OM-D E-M10 Mark IV body |
| `emulator-only` | Verified in `om-emu` only |
| `analysis/guess` | Static analysis, signature match, or inference — not yet run |

**Never present emulator results or guesses as camera results.**

---

## 13. Reference Repository Rules (Upstream AGENTS.md)

From `refs/caduceus-ep7/AGENTS.md` and `refs/caduceus-em1ii/AGENTS.md`:

- **Ports: keep to the shared formats** — don't build a separate look editor, pack format, or share-code scheme.
- **One Control Panel for every camera** — add E-M10 IV as a profile + export target in the shared panel.
- **Don't invent a parallel format** — need a new look field? Propose it upstream first.
- **Don't fork the Control Panel** — contact `@cakelesscoder` to merge your export target.
- **Keep field meanings identical** — translate only in the export target for what a body can't do.
- **Firmware stays in your own repo** — only the look format, share codes, and panel are shared.
- **Test in the emulator before every camera build** — static reading has repeatedly produced builds that failed on camera.

---

## 14. Build & Test Protocol

- **Phase 0–3**: Autonomous inside workspace and emulator only.
- **HUMAN GATE A** (end of Phase 2): Present UI/profile home recommendation (Color Creator vs. dormant COLOR engine vs. Art Filter/Picture Mode slots) — wait for explicit approval.
- **HUMAN GATE B** (before Phase 4): Present Phase 3 regression report, binary/section-tail audit, and `SHA256SUMS` — wait for explicit approval before any flashing.
- All Phase 3 patches built as isolated, composable modules under `port/patches/`.
- Single deterministic regression command: `port/scripts/test_em10iv_emu.mjs` (or `.py`) outputting pass/fail to `port/docs/test_logs/phase3_regression.md`.

---

## 15. Directory Layout (Enforced)

```
.
├── README.md                 # Project overview, safety status, and attribution
├── LICENSE                   # Apache License 2.0
├── NOTICE                    # Upstream attributions and firmware disclaimer
├── AGENTS.md                 # This file (hard safety guardrails)
├── PROJECT_PLAN.md           # Execution plan (read-only for agents)
├── refs/                     # Read-only reference repos
│   ├── caduceus-ep7/
│   ├── caduceus-em1ii/
│   ├── caduceus-om3/
│   ├── caduceus-om5/
│   └── om-emu/
├── firmware/
│   ├── stock/                # Untouched official E140 v1.1 .BIN + SHA-256 (chmod 0444)
│   └── builds/               # Emulator overlay patches, built .BIN outputs, SHA256SUMS
├── port/
│   ├── config/               # E140 target definitions (modeled after PR #44)
│   ├── patches/              # Modular MN10300 assembly/C/binary patch definitions
│   ├── scripts/              # Signature/shape matching, section audit, builder, emu harness
│   └── docs/                 # baseline_notes.md, address_map.md, architecture.md, test_logs/
└── camera_test/             # Local camera-test SD card files (DCOLYMP/ + EM10MOD/ + restore/), never committed
```