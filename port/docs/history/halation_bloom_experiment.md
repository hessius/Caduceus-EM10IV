# E140 Hardware Bloom / Halation Tint / Clarity (`feature_halation`) — `#99`

**Status:** `camera-tested` (`125f900b93c8f6b61fd1fec4b2775b7ba0fdb5fb31e9c2550fc73f1864503ada`, `2026-12-07`: hardware Bloom `PASS`, Clarity `PASS`, Grain+Bloom composition `PASS`; Combiner-11 red tint subtly different/similar to neutral Bloom as expected from source-chroma scaling). Opt-in module `feature_halation` (target `caduceus_both_halation`, installer `--features halation`).

---

## 1. Architecture (`emulator-only`)

Ported from E-P7's Bloom / Clarity / Halation Tint design (`refs/caduceus-ep7/patches/bloom/build.py`, `HALATION_RED.md`) onto verified E140 v1.1 addresses:

- **Placement:** `460` B in proven loaded **Section 7 tail** `0x61378c80..0x61378e4c` (inside `0x61378c68..0x61379000`, `920` B; conflicts with `feature_art_thumbnails` on Section 7). Zero gap bytes, zero `clr aN`, zero `.text` writes, and `code_ranges` in `patch.py` scoped cleanly up to `hl_data`.
- **Shared `LOOKS.BIN` v4 fields:**
  - `+28` `effect_id`: `0` Off, `1` Bloom, `2` Halation (`tint 0` defaults to red `1`), `3` Clarity.
  - `+29` `effect_strength`: `1..5` (otherwise Off / passthrough `1024`).
  - `+47` `bloom_tint`: `0` neutral, `1` red, `2` amber, `3` warm, `4` cool.
- **3 verified hooks (`port/config/e140.json`):**
  1. `hl_wl` @ `0x60362471` (`7` B -> `jmp hl_wl; nop*2`): fires on still jobs (`job+12 == 0`, `job+16 == 0`, `job+25 != 2`, `job+11308` in `{2, 11}`, non-gated `job+20` still type, missing-card / out-of-range fallback preserves `d0 = 40642`). When `effect_id in 1..3` and `effect_strength in 1..5`, sets `job+16 |= 0x80`. If `feature_grain` is also active (`grain in 1..3`), resumes cleanly into `gr_wl` (which accepts `job+16 & -129 == 0`) to build **Grainy Film Block-2** (`0x60368bb8` + `0x60368b3f` + `0x60368dd3`) followed by stock **Soft Focus** passes (`0x6036ac36`, `0x6036ae23`). Otherwise jumps to `0x60362482` (`E140_WL_ART`), building plain development (`0x60364af9`) + Soft Focus passes (`0x6036ac36`, `0x6036ae23`).
  2. `hl_w` @ `0x603ad6db` (`6` B -> `jmp hl_w; nop`): leaf trampoline at stock Soft Focus weight function. Preserves stock weight `600` (`0x604ed57a` LUT) when `key` is not `2` or `11` (stock Soft Focus `0x01010065` untouched). For active looks:
     - **Clarity (`3`):** Combiner 11 (`0x603adcc7`) returns `1100, 1180, 1260, 1340, 1420` (`A > 1024`, signed negative `B = 1024 - w` unsharp mask); Combiner 12 returns neutral `1024`.
     - **Bloom / Halation (`1` / `2`):** returns `W[strength - 1] = 942, 881, 819, 748, 666` (`8/14/20/27/35%` blur share). On Combiner 11 only, adds `tint` (`1..4`; `0` for `effect_id=2` becomes `1` red) so Combiner 12 always receives neutral `W`.
  3. `hl_c11` @ `0x603adcfd` (`9` B -> `jmp hl_c11; nop*4`): inside Combiner 11 tail, detects `w = W[s] + tint` (`tint in 1..4`), restores clean `A_Y = W[s]`, `B_Y = b = 1024 - W[s]`, and computes tinted chroma spread `B_c = min((b * k_c) >> 3, 1024)`, `A_c = 1024 - B_c` using `(k_Cb, k_Cr)`:
     - Red (`1`): `(4, 28)` (`0.5× / 3.5×`)
     - Amber (`2`): `(16, 24)` (`2.0× / 3.0×`)
     - Warm (`3`): `(10, 16)` (`1.25× / 2.0×`)
     - Cool (`4`): `(24, 6)` (`3.0× / 0.75×`)

---

## 2. Honest Hardware Limit (`analysis/guess`, from E-P7 `HALATION_RED.md`)

Combiner 11 multiplies the blurred image's own `Cb`/`Cr` by `B_Cb`/`B_Cr`. Warm/tungsten/amber lights spread stronger red halation fringes, whereas pure neutral white LEDs / hard-clipped neutral cores (`Cb ≈ 0, Cr ≈ 0` after development) have zero source chroma to amplify. Generating a synthetic red halo around neutral white lights would require a highlight-threshold mask (`halation h1`), not Combiner 11 gains alone.

---

## 3. Verification (`camera-tested` + `emulator-only`)

- **Real-camera test (`camera-tested`, `125f900b93c8f6b6…`, `LOOKS_halation_test.bin` `90f2b97e…`, `2026-12-07`):**
  1. `Bloom 4` vs `Bloom Off`: **PASS** (clean hardware optical bloom glow).
  2. `Halo Red 4` vs `Bloom 4`: subtly different / very similar — confirms E-P7 `HALATION_RED.md` §8–9 on TruePic VIII that Combiner-11 chroma scaling alone only amplifies existing source chroma and cannot produce a strong red halo around neutral/clipped white lights without a highlight-threshold mask pass.
  3. `Clarity 4` vs `Bloom Off`: **PASS** (clean hardware unsharp-mask edge contrast).
  4. `Halo+Grain` composition: **PASS** (Grainy Film Block-2 + Soft Focus `0x80` compose cleanly on hardware).

- **Direct verifier (`port/scripts/emu_harness/verify_halation_emu.mjs`, `emulator-only`):** **PASS** across all test groups:
  - Bloom-only (`effect_id=1 str=4 grain=0`): sets `job+16 == 0x80`, pushes `[0x60364af9, 0x6036ac36, 0x6036ae23]`, `gr_alloc` returns `0`.
  - Halation + Grain composition (`effect_id=2 str=4 tint=1 grain=2`): sets `job+16 == 0x80`, builds GF Block-2 (`0x60368bb8`/`0x60368b3f`/`0x60368dd3`) + Soft Focus passes (`0x6036ac36`, `0x6036ae23`), restores `job+11308`, `gr_alloc` routes to `0x60363fab`.
  - Negative controls (`effect_id=0`, `strength=0`, `flags=0x40`, `split=2`, `job+12=2/5`, gated `jobType`s, LV `0x0030`/`0x0130`, Natural `sid 111=1`, missing `LOOKS.BIN`).
  - Combiner 11/12 banks: Plain Bloom `1..5`, Tinted Halation (red/amber/warm/cool + `eff=2` default red, C12 stays plain), Clarity `1..5` (C11 unsharp negative `B`, C12 neutral `1024`), stock Soft Focus (`0x01010065` -> `w=600`) & real ART Picture Mode selection (`Pop Art II`, `Soft Focus`).
- Full 17-target regression (`node port/scripts/test_em10iv_emu.mjs`): **ALL 17 TARGETS PASS**, deterministic `SHA256SUMS` hash `fc70c49330220d5518056a27480f0250ba2153494f261ab7a16410b78223f2fc`, `0` gap bytes, `0` `clr aN`, OE re-parse PASS, `caduceus_both_halation` (`125f900b93c8f6b6…`) boot/S1/S2 PASS.
