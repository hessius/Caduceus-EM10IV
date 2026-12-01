# Phase 0 Baseline Synthesis Notes (`E140` v1.1)

**Target:** Olympus OM-D E-M10 Mark IV (`E140`, firmware `v1.1`, TruePic VIII / Panasonic MN10300 AM33-2)

---

## 1. Local Environment, Toolchain & Stock Firmware Verification

- **Host OS & Runtimes:** macOS (Apple Silicon), `/opt/homebrew/bin/python3` (`Python 3.14.2`, with `PIL` and `numpy`; `capstone` and `elftools` not installed), `/opt/homebrew/bin/node` (`v26.0.0`), `npm` (`12.0.1`), `git` (`2.54.0`), `/opt/homebrew/bin/xz`, `/usr/bin/make`, `/usr/bin/clang`, `/usr/bin/curl`.
- **`om-emu` Verification:** Zero npm dependencies required (`node >= 22`). `node refs/om-emu/emu/bin/test-pure.mjs --no-facts` passed all pure unit tests (`purity: 275/275`, `all passed`).
- **MN10300 (AM33) Toolchain (Installed & Verified):**
  - Built GNU Binutils `2.42` (`mn10300-elf-as`, `mn10300-elf-ld`, `mn10300-elf-objcopy`, `mn10300-elf-objdump`, `mn10300-elf-nm`) at `$HOME/ep7fw-toolchains/mn10300/bin/` from `binutils_2.42.orig.tar.xz` (SHA-256 `f6e4d41fd5fc778b06b7891457b3620da5ecea1006c6a4a41ae998109f85a800`, per `refs/caduceus-om3/research/setup.sh`, with `--with-system-zlib` for macOS SDK compatibility).
  - Verified assembling `.am33_2` (`mov 0,d0; rets` -> `80 00 f0 fc`), linking, stripping, and disassembling with `mn10300-elf-objdump -b binary -m am33-2 -D`.
- **Stock `E140` v1.1 Firmware (Verified):**
  - File: `firmware/stock/OLY_E_140_1100_0000_0000.BIN` (`chmod 0444`, read-only)
  - Size: `111,017,984` bytes (`106 MiB`)
  - SHA-256: `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd` (matches `refs/om-emu/BLOBS.sha256` line 28; note that `refs/caduceus-ep7/docs/PORT_EM10IV.md` and `refs/caduceus-em1ii/tools/cameras.py` cited `4f9ea315...9aac`, which in `BLOBS.sha256` is actually `E139`)
  - Header: `b'OE\x14\x00...'` (model `0x1400`, build `0x1100` = v1.1)
  - Unpacked in `refs/om-emu/unpacked/E140/`: `0x100` main (`26,214,336 B`, SHA-256 `5f2bfb367a7d65278fae1338bb10181ca8de8ebbd9a83f9e89bec4db9ade1fa5`) and `0x101` OSD resource (`21,919,200 B` unpacked extract / `26,214,336 B` full component).

---

## 2. Upstream `caduceus-ep7` (`E142`) & `PORT_EM10IV.md`

From `refs/caduceus-ep7/docs/PORT_EM10IV.md`, `AGENTS.md`, `CONTROL_PANEL.md`, `caduceus.py`, and `patches/`:
- **Container Format (`OE`):** Identical 5-component scrambled `OE` format (`0x100` main `26,214,336 B`, `0x101` OSD `26,214,336 B`, `0x106` `45,219,776 B`, `0x10e` `262,080 B`, `0x102` `13,107,136 B`), byte-inversion + 16-byte lane permutation `LANES = (1, 3, 0, 2, 6, 4, 7, 5, 11, 10, 9, 8, 13, 14, 12, 15)` and additive u32 checksum `== 0 mod 2^32`.
- **`E140` vs `E142` Similarity:** Same TruePic VIII MCU, same `0x100` payload length (`26,214,336 B`) and CPU analysis base (`0x60020020`). `PORT_EM10IV.md` reported ~48% automatic byte-context match across 294 `v0.20` edits; OSD component `0x101` differs substantially (`16.6 MB`), so UI/menu IDs and screen descriptors must be mapped independently on `E140`.
- **Dormant `COLOR` Engine:** `PORT_EM10IV.md` noted that `E140` lacks `E142`'s `COLOR 1–4` profile settings (`sids 1645–1707`) and physical Color/Mono dial, **but retains `E142`'s `COLOR` builder (`0x603b0068`) shifted by `+53,337` bytes and its saturation table (`-8,376` bytes)**.
- **Control Panel & Shared Formats (`AGENTS.md`, `CONTROL_PANEL.md`):**
  - Strictly one shared Control Panel (`caduceus-ep7/webapp/`), one pack format (`caduceus-pack/1`), and one set of share codes (`1`–`8`, `pk1_`).
  - `E-M10 IV` must be added via `webapp/src/cameras.ts` + `webapp/src/targets/em10iv.ts` rather than forking the panel or inventing a new `LOOKS.BIN` schema.

---

## 3. PR #44 + `caduceus-em1ii` (`E125`) Architecture

`refs/caduceus-ep7` (`pr-44`) and `refs/caduceus-em1ii` (`omdem12-implement-colors-more`) point to the same commit `8bed0ae55d4e9bd4e737a23d272726b711be60c0`:
- **Multi-Target Config (`tools/cameras.py`, `tools/build_package.py`):** Central `Camera` dataclass (`model_id`, `model_code`, `main_base`, `card_name`, `mod_dir`, `stock_sha`, `stock_size`). Includes a preliminary `'em10iv'` stub (`mod_dir='EM10MOD'`, `card_name='E1409999.BIN'`, `main_base=0x60020020`) whose `stock_sha` needs correction to `73b42ea5...`.
- **Safety & Audit Tooling:** `omdem1mk2_audit_opcodes.py` (rejects `clr aN`, which assembles to AM33-2 extended opcode `f9 68 bb` that `om-emu` rejects), `omdem1mk2_check_loaded.py` (verifies every edit lies within loaded section bounds), `omdem1mk2_verify_trampolines.py`, `omdem1mk2_emu_sdload.py`.
- **SD Loader (`patches/omdem1mk2/sd_loader/`):**
  - Hooks the **HLS event loop** (`appevent_get` counterpart) on half-press (`0x02000100`/`0x02010100`) once all sections are loaded (`COPIED` bitmask check). Earlier attempts hooking an unrelated command-256 loop never executed on half-press!
  - Drops unverified card-ready memory gates; instead retries `fopen` on half-press (up to 8 attempts) and falls back cleanly on missing/corrupt `LOOKS.BIN`.
  - Uses `EP7B` v3 format (`LOOKS.BIN`, `64 + 64` bytes per look, up to 32 looks) for full Control Panel compatibility.
- **Color Creator Wheel Hook (`patches/omdem1mk2/color_creator_wheel/`):**
  - Hooks the Live View Color Creator `0x13a9` 56-byte controller vtable (Create, Up, Down, Left, Right, Dial1, Dial2, Event, INFO) and Guide Label view part, turning Color Creator into a multi-page Look Selector + Chroma + Tone + Strength interface while triggering the dormant `COLOR` engine (`color_selector` + `color_builder`) + stock Highlights/Shadows settings.
  - Key lesson: never store patch state at unverified RAM addresses (`v0.1`/`v0.2b1` collided with a callback ring); instead store state in a dynamic heap block (`P`) referenced by a verified 16-bit handle slot.

---

## 4. `caduceus-om3` (`E147`) Tooling, Safety & Harness Lessons

From `refs/caduceus-om3/CLAUDE.md`, `research/README.md`, `research/tools/`, `research/porting/`, `research/emulator/`, and `debug-log/README.md`:
- **Section Tails Only (Critical Hardware Rule):** `om-emu` maps the full `0x100` image, so inter-section gaps appear usable in emulation, **but real camera hardware only copies `[start .. loaded_end)` per section**. Every byte of injected code/data must sit inside proven loaded *section tails* audited with `oe_decode.py` + `sections.py`.
- **Instruction-Shape Porting (`research/porting/xmatch.py`):** Disassemble E-P7 windows with `mn10300-elf-objdump`, wildcard instruction operands (keeping opcode prefixes), regex-search the target binary, and rank by exact byte matches — yields high-precision leads even across shifted builds.
- **Empirical RAM Probing (`research/emulator/gapprobe.mjs`):** Fill candidate ranges with `0xA5` sentinels before boot, run full UI + shutter scripts in `om-emu`, and confirm zero runtime overwrites.
- **MN10300 Calling Convention & Status Rules (`CLAUDE.md`):**
  - `call f,[regs],N` writes return address at `(0,sp)` and overwrites `MDR`.
  - Always label claims `camera-tested`, `emulator-only`, or `analysis/guess`.
- **Opt-In SD Logging (`debug-log/README.md`):** If `DEBUG.TXT` is present in the mod folder on SD, write concise state/load diagnostics to `CADLOG.TXT`; if absent, perform zero SD writes.
- **Film Grading (`research/film-grading/`):** ColorChecker profiling methodology for Phase 5 calibration.

---

## 5. `caduceus-om5` (`E144`) 5-Step Safety Ladder Scaffolding

From `refs/caduceus-om5/docs/PORT_OM5.md`, `releases/step0-kit/README.md`, and `patches/om5_*`:
- **Step 0 Kit:** First verify the SD update trigger (`OK + Power` or alternate key combo) using a harmlessly corrupted checksum `.BIN` (fast-blink rejection with 0 flash writes), followed by a full untouched stock restore round-trip (`slow blink` = success).
- **Incremental Ladder:**
  - `om5_fw_version`: Harmless Setup → Firmware text edit + immediate restore round-trip.
  - `om5_color_core`: Small data-only edit.
  - `om5_noop_hook`: Register-preserving trampoline in a proven loaded section tail (`om5_common` enforces loaded-end bounds).
  - `om5_sd_probe`: Post-boot SD read probe gated on `(COPIED & all_sections_mask) == all_sections_mask`.

---

## 6. `caduceus-epl9` (`E133`) Dormant `COLOR` Engine & SD-Updater Caveat

From `refs/caduceus-epl9/docs/EPL9_SUMMARY.md` and `EPL9_LOOK_HOOK.md`:
- **Dormant `COLOR` Engine Verified:** On TruePic VIII (`E133`), making a picture mode (e.g., `Custom`) report mode `11` (`COLOR`) lights up the full dormant `color_selector` / `color_builder` pipeline for both stills (`capture+22955`, slot table) and live view (`A+353` record builder).
- **Critical Hardware Caveat:** On `E-PL9`, the SD-card updater (`hold OK at power-on` with `DCOLYMP/*.BIN`) **refused even official stock 1.1 firmware** at the pre-boot/sub-CPU layer despite valid firmware update code. Therefore, **Phase 4 Step 2 (untouched stock restore round-trip on real `E140` hardware) is essential** before investing in hardware flashing steps.

---

## 7. `om-emu` CLI & Testing Harness Reference

From `refs/om-emu/README.md`, `emu/bin/fetch-fw.mjs`, `modelcheck.mjs`, `session.mjs`, `nav.mjs`, `card.mjs`, `debug.mjs`:
- **Fetch/Verify Firmware:** `node refs/om-emu/emu/bin/fetch-fw.mjs --model E140 [--check]`
- **Automated Smoke Test:** `node refs/om-emu/emu/bin/modelcheck.mjs --no-port E140`
- **Headless Scripted Sessions:** `node refs/om-emu/emu/bin/session.mjs --model E140 [--patch FILE... | --main FILE] [--card FILE] [--card-put DOS/PATH=LOCAL] [--out DIR] [TOKENS...]`
  - Tokens include `s1`, `s2`, `ok`, `menu`, `play`, `info`, `up/down/left/right`, `main_dial:+N`, `sub_dial:+N`, `shot:FILE.png`, `expect:gui=...`, `expect:mem:ADDR=HEX`, `trace:...`, `break:...`, `call:...`, `card-ls`, `card-get:...`.
- **Host Programmatic API:** `import { openSession } from './refs/om-emu/emu/host/session.mjs'` for deterministic automated regression suites.
