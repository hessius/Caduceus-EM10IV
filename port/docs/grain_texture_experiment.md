# E140 Hardware Colour Grain (`0x8001` Texture + Combiner 1) — `#98`

**Status:** `camera-tested` (`529790aca522cc77988c2abe5031bdac35b7ed522e511a7353bffde8ac94f8e2`, calibrated `160/352/640` passed on real E140 with balanced Low/Med/High levels; v1 `98028379…` also passed pipeline checks). Also verified in `om-emu` (`verify_grain_emu.mjs` + 16-target `test_em10iv_emu.mjs` PASS). Enabled **by default** in `caduceus_art`, `caduceus_cc`, `caduceus_both`, and `caduceus_install.py` (also available isolated as `caduceus_both_grain`).

---

## 1. Disassembly Audit: Why the Host / Table / Selector Routes Failed (`analysis/guess` + `camera-tested` synthesis)

Stock E140 disassembly (`firmware/stock/OLY_E_140_1100_0000_0000.BIN`) resolved why prior ART5/6 host tests showed subtle/absent grain and disproved both intermediate hypotheses:

1. **Why ART5/6 host tests showed no strong Grainy Film grain (`analysis/guess`, verified in `port/patches/feature_caduceus/core.s` + `camera-tested`):**
   `art_key_hook` (`0x6035712a`) rewrites every active ART slot (`slot < n`) to Natural `{0, 0, 2}` (`job+11308 = 0x00000002`), and ART2 Soft Focus was likewise rewritten to Natural. Neither Grainy Film (`0x01010068`/`0x01020068`) nor Soft Focus (`0x01010065`, flag `0x80`) ever entered the ART job constructor (`0x60361815`), tile allocator (`0x603664dc`), work-list builder (`0x60365198`), or combiner selector (`0x603c21a2`). Look colour worked; stock grain/glow stages were never constructed.

2. **Disproof of `feature_grain_gain` (`0x604ed5fe`, `0x604ed604`):**
   Static xref scan across the entire `0x100` image (`26,214,336` B) shows **0 code xrefs** to `0x604ed5fe` or `0x604ed604` (leftover E-P7 combiner 31/32 gain tables; E140 omits combiners 31/32). Tuning these bytes (`a0773b1c…` vs `02ac3a21…`, or 1.25×/1.5×) has zero effect on E140 still rendering.

3. **Disproof of `feature_grain_select` (`0x603c2290`):**
   At `0x603c21d8`, the `0x603c227d` branch (`2561 -> 34`, `2562 -> 35`, `2817/2818/2820 -> 36/37/38`) executes **only** for `0x0102007b` (`hw_pm=123 var=2`, **Bleach Bypass II**), not Grainy Film (`0x01010068` / `0x01020068` jumps to `0x603c21f1` -> Combiner 1). Furthermore `select.s` writes saved registers into `.text` globals (`gs_a2`/`gs_d2`/`gs_d3`), which is unsafe on real ROM-mapped flash/read-only code.

4. **Corrected E140 Combiner Dispatch Table (`0x605221ac`, `{id, handler}` pairs):**
   *(Prior docs read `0x60522200` off by 4 bytes as `{handler, id}`.)*

| Combiner ID | Handler | Role (`analysis/guess` from E140 disassembly) |
|---:|---|---|
| `0` | `0x603ae175` | Default passthrough (`A=(1024,1024,1024)`, `B=(1024,1024,1024)`, `+4=0x00200000`, `+8=0`) |
| `1` | `0x603ad9a2` | **Grainy Film I/II**: sets `+4=0x00200001`, `+8=3822`, `A_Y=1024, A_Cb=0, A_Cr=0` (monochrome), `B_Y=1024, B_Cb=0, B_Cr=0` |
| `11` | `0x603adcb8` | Soft Focus / Bloom pass A (uses weight function `0x603ad6db`) |
| `12` | `0x603add06` | Soft Focus / Bloom pass B (uses weight function `0x603ad6db`) |
| `21` | `0x603addeb` | LFSR (`0xa2737734`) — part of the Bleach Bypass / Effect family, not Grainy Film |
| `34`..`38` | `0x603adef9`..`0x603ae0d1` | Bleach Bypass / ART-effect combiners |

---

## 2. `feature_grain` Architecture (`emulator-only`)

Ported cleanly from OM-3's camera-proven fast colour-grain route (`refs/caduceus-om3/firmware/src/xblock.s`, `research/NOTES.md`) onto verified E140 v1.1 addresses:

- **Placement:** `394` B in proven loaded **Section 5 tail** `0x60b8ee50..0x60b8efda` (inside `0x60b8ee40..0x60b8f000`, `448` B; boot `COPIED = 0x000001ff`; `0` gap bytes; `0` `clr aN`; zero `.text` writes).
- **Per-look storage:** `LOOKS.BIN` v4 byte `+24` (`grain` `0..3`: `0`=Off, `1`=Low, `2`=Med, `3`=High). Missing/corrupt `LOOKS.BIN` or `grain == 0` falls back 100% to stock work-list/selector paths.
- **5 verified hooks:**
  1. `gr_wl` @ `0x6036248a` (`8` B): when `job+12 == 0`, `job+16 == 0` (no ART effect flag conflict), `(job+25) != 2` (not split), `job+11308` in `{2, 11}` (Natural/ART remapped or Color Creator), non-gated still `job+20` (rejects live view `0x0030`/`0x0130`, `0x10`/`0x20`/`0x40`/`0x100` modes), and active `grain in 1..3`, temporarily sets `job+11308 = 0x01020068` (`Grainy Film II`), calls ART work-list builder `0x60363f99` (`0x60365198`), and restores the original `job+11308` (`2` or `11`). On normal still `0x1000`, entry 2 (`job+11008`) = `0x60368bb8` (mod `0x60368b3f`, stage `0x0100`), entry 3 (`job+11020`) = `0x60368f31` (kind 3, stage `0x0101`).
  2. `gr_alloc` @ `0x603624f0` (`6` B): when `job+12 == 0` and either entry 2 (`job+11008`) or entry 3 (`job+11020`) equals `0x60368bb8`, temporarily sets `job+11308 = 0x01020068`, calls `0x60363fab` (`0x60366506`) to allocate the `0x8001` grain tile into `job+14224`, and restores `job+11308`. Preserves `d0=40642` when `job+12 != 0`.
  3. `gr_free` @ `0x60362502` (`7` B): whenever `job+14224 != 0` even with `job+12 == 0`, calls `0x60363fb4` (`0x60366777` -> `0x60379f3b`) to free the `0x8001` tile back to the 4-slot cache (`0xa2736190`).
  4. `gr_sel` @ `0x603c21a2` (`9` B): leaf hook returning combiner `1` for `key in {2, 11}`, `kind == 0`, `stage == 0x0100` (never kind 3, avoiding output-pass corruption).
  5. `gr_c1` @ `0x603ad9b2` (`6` B): inside Combiner 1 (`0x603ad9a2`), keeps stock `0x01010068`/`0x01020068` untouched monochrome (`+92=1024, +96=0, +136=1024`), while for `key in {2, 11}` restores full colour chroma (`(92,a2)=0x04000400`, `(96,a2)=1024`) and sets Y-only grain gain `(136,a2)` from the 3-entry `gr_gains` LUT (`160` / `352` / `640` for Low/Med/High in v2, recalibrated from v1 `512` / `768` / `1024`, with `B_Cb=0, B_Cr=0`).

---

## 3. Verification (`camera-tested` v1 & v2 + `emulator-only` regression)

- **v1 Real-camera test (`camera-tested`, `980283794ee29f7b…`, `512 / 768 / 1024`):**
  1. Colour preservation: **PASS** (Slots 1–3 keep full warm colour, not monochrome).
  2. Monotonic scaling: **PASS** (`Off < Low < Med < High`), though subjectively heavy (`512` ≈ mid-high, `768` ≈ high, `1024` ≈ xx-high).
  3. 4-slot tile cache & control: **PASS** (`>= 6` consecutive shots + stock Grainy Film control clean).
- **v2 Calibrated real-camera test (`camera-tested`, `529790aca522cc77…`, `160 / 352 / 640`):**
  - **PASS** (`2026-12-07`, user report): Low/Med/High grain levels confirmed good & well-calibrated with clean colour preservation.
- Direct MN10300 execution verifier (`port/scripts/emu_harness/verify_grain_emu.mjs`, `emulator-only` v2): **PASS** across all 6 test groups:
  - Work-list dispatch positive (`key=11` and `key=2`, `grain=2` -> `0x60368bb8`/`0x60368b3f`/`0x60368f31`, original `job+11308` restored)
  - Work-list negative controls (`grain=0`, `flags=0x80`, `split=2`, `job+12=2`, gated types `0x10`/`0x20`/`0x40`/`0x100`, LV `0x0030`/`0x0130` -> stock `0x6037494c`)
  - Tile alloc dispatch (both entry 2 `job+11008` and entry 3 `job+11020` -> `0x60363fab` with `GF_II_KEY`; plain -> `0`; `job+12=5` -> `40642`)
  - Tile free dispatch (`job+14224 != 0` -> `0x60363fb4`; `job+14224 == 0` -> skip)
  - Combiner selector (`key=2/11 kind=0 stage=0x0100 -> 1`; `kind=3`/`stage=0 -> 0`; stock `0x01010068 -> 1`)
  - Combiner 1 setup (`grain=1/2/3 -> B_Y=160/352/640` + full colour chroma; stock Grainy Film monochrome & plain Combiner 0 preserved)
  - Missing `LOOKS.BIN` -> 100% stock fallback
- Full Phase 3 regression (`node port/scripts/test_em10iv_emu.mjs`, `emulator-only` v2): **ALL 16 TARGETS PASS**, deterministic `SHA256SUMS` hash `a3c6d9d73186cdc7c1281d6068581d27d6e8b9433a772c0dc4ece121b91f8200`, `0` gap bytes, `0` `clr aN`, OE re-parse PASS, and `caduceus_both_grain` (`529790aca522cc77…`) boot/S1/S2 PASS.

---

## 4. Separate Halation Route (`#99`, `analysis/guess`)

Halation is intentionally **not** mixed into `feature_grain` and remains tracked separately under `#99`. Verified E140 addresses (do **not** use ART2 Soft Focus host, which `art_key_hook` remaps to Natural):
- Job ctor sets flag `0x80` (`job+16 |= 0x80`) around `0x60361880` via hash table `0x6051f99c`.
- ART work-list builder checks `btst 128, (job+16)` at `0x60365d1d` and pushes Soft Focus reduce/upscale/blend passes.
- Soft Focus combiners `11` (`0x603adcb8`) and `12` (`0x603add06`) invoke weight function `0x603ad6db` and write combiner tint gains (`+136`, `+140`) suitable for per-look halation/bloom strength & tint.
