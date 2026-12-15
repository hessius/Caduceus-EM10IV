# Issue #144 Phase 1 — Photo Borders (`feature_border`, E140 v1.1)

**Status:** Reverse-engineering specification complete (`analysis/guess` static disassembly + cross-checked against `camera-tested` `feature_halation_cpu` and `emulator-only` `feature_sharp_off` / `feature_art_ux` / `feature_aspect_pano`). Ready for Phase 1 implementation on layout v2 (`feat/v050-v2-default`).

**Scope (Phase 1):**
- White (`+1..+5`) and Black (`-1..-5`) JPEG borders painted on buffer `0x1000` (YCbCr 4:2:2) in `hlc_sf_final` (`0x6036ae23`), after Grain and Halation/Glow, before aspect crop / JPEG output (`E140_SF_OUT` `0x60369b3d`).
- Global on-camera ART Image Menu row (**Picture Mode → ART n → right → Border**) with 11 values: `Off`, `White +1..+5`, `Black -1..-5`.
- RAW (`.ORF`), live view, movie, Color Creator (`pm == 9`), unassigned ART slots, and builds/cards without `LOOKS.BIN` remain 100% stock.
- **Zero new early-section hooks** (Sections 1–5, 7, 9 untouched; 0 new section-load gates).

---

## 1. Buffer `0x1000` Layout, Crop Timing & Grain Order

### 1.1 Verified E140 `0x1000` Buffer Record Layout (`camera-tested`)

Proven by `feature_halation_cpu` (`port/patches/feature_halation_cpu/halation_cpu.s` lines 136–152, 259–322, `camera-tested` on E-M10 IV) and confirmed by disassembly of `sf_blend_intermediate` (`0x6036aca8`) and `sf_blend_final` (`0x6036ae23`):

- Buffer table in job struct: `rec = job + 6592 + 88 * idx`, where `idx = job_bufidx(job, 0x1000)` (`0x6035e7d1`, valid when `idx < 48`).

| Field | E140 offset in `rec` | OM-3 offset (`editor.s`) | E140 Verified Value / Check | Status |
|---|---|---|---|---|
| `phys` (DRAM bus addr) | `(0, a0)` (`u32`) | `(0, a0)` (`u32`) | `[0xa0000000..0xb0000000]`, `[0xb0000000..0xc0000000]`, or `[0xc4000000..0xe0000000]` (end `phys + pitch_bytes * H` in same bank; `0xc0000000..0xc3ffffff` rejected) | `camera-tested` (`hl_run`) |
| `fmt` | `(8, a0)` (`u16`) | `(16, a0)` (`u16`) | **`0x0302`** (`770`, YCbCr 4:2:2) — note OM-3 uses `0x0c02` | `camera-tested` (`hl_run`) |
| `pitch_px` | `(10, a0)` (`u16`) | `(18, a0)` (`u16`) | `pitch_px >= W`, `pitch_bytes = pitch_px * 2` (`(W + 31) & ~31` in `0x6036ad34`) | `camera-tested` (`hl_run`) |
| `W` (width px) | `(12, a0)` (`u16`) | `(20, a0)` (`u16`) | `64 <= W <= 8192`, `W % 4 == 0` (`btst 3, d1 == 0`; `hl_run` checks `% 8`) | `camera-tested` (`hl_run`) |
| `H` (height px) | `(14, a0)` (`u16`) | `(22, a0)` (`u16`) | `64 <= H <= 8192` | `camera-tested` (`hl_run`) |
| `off_x / off_y` | `(20, a0)` / `(22, a0)` (`u16`) | `(4, a0)` (`u32 == 0`) | `((20,a0) | (22,a0)) == 0` | `camera-tested` (`hl_run`) |
| `size` (bytes) | `(72, a0)` (`u32`) | *(not checked in OM-3)* | `(72, a0) >= pitch_bytes * H` | `camera-tested` (`hl_run`) |

**Pixel format (`camera-tested` via `h6_p1` in `halation_cpu.s` lines 785–824):**
- 4 bytes per 2-pixel pair (`Y0, Cb, Y1, Cr`): `(0,a0)=Y0`, `(1,a0)=Cb`, `(2,a0)=Y1`, `(3,a0)=Cr`.
- Little-endian 32-bit border fill words (identical to OM-3):
  - **White (`+1..+5`)**: `BD_WORD = 0x80ff80ff` (`Y0=255, Cb=128, Y1=255, Cr=128`).
  - **Black (`-1..-5`)**: `BD_BLACK = 0x80008000` (`Y0=0, Cb=128, Y1=0, Cr=128`).

### 1.2 Crop Timing at `hlc_sf_final` (`0x6036ae23`) (`analysis/guess`)

**Finding:** On E140, for stills in non-4:3 aspect ratios, buffer `0x1000` at `hlc_sf_final` is **full 4:3** (`5184 × 3888` for L stills) and is cropped to the active aspect ratio **afterwards** inside `sf_final_out` (`0x60369b3d` → `0x60364436` → `0x60364453` → `0x60374fd7`), matching OM-3.

**Static proof chain on E140 (`analysis/guess`):**
1. **Input stage (`0x603649c9` → `0x603642fe`, entry 1 of ART work-list `0x60365198`):**
   - Calls `0x60364950(job, &buf_desc)` (`0x6036432b`), which calls `0x60364190(job+4, &w, &h)` → `0x6036406e`.
   - In `0x6036406e`, still class `0` (`0x6051fb04[0] = 0x60364099`) **hardcodes `aspect = 1` (4:3)**: `mov 1,d0; call aspect_whcode_get (0x6035cc67)` → `5184 × 3888`.
   - `0x60364950` compares that 4:3 `(w, h)` against the job's requested JPEG output `(12/14, job+4756)`. Whenever they differ (any non-4:3 aspect ratio or resized M/S output), it returns `1` and configures the intermediate `0x0302` YCbCr buffer at full 4:3 (`5184 × 3888`).
   - `sf_still_pass1` (`0x6036ac36`) and `sf_blend_intermediate` (`0x6036aca8`, lines `0x6036ad24..0x6036ad61`) copy `(12,a3)=W` and `(14,a3)=H` straight from input `0x1000` to output `0x1000` without cropping.
2. **Output/crop stage (`sf_final_out` `0x60369b3d` → `0x60364436` → `0x60364453`):**
   - Runs **after** `hl_run` and `bd_run` inside `hlc_sf_final`.
   - At `0x60364633..0x603646a9`, `0x60364453` calls `0x603642dc(job+4, &rec[16], &rec[18])` → `job_output_size_by_aspect` (`0x603641ad`).
   - Unlike `0x6036406e`, `0x603641ad` still class `0` (`0x6051fb2c[0] = 0x603641d8`) passes the **actual job aspect ID `job+23`** (`(19, job+4)`) to `aspect_whcode_get` (`0x6035cc67`), obtains the aspect-cropped `(out_w, out_h)`, and feeds that + centered crop box into `0x60374fd7`.

**Therefore E140 NEEDS `cr_bdc` (OM-3 crop-aware border framing + 32 px / 16 pair outward preview margin), AND `cr_bdc` is mathematically safe in BOTH cases (full 4:3 OR pre-cropped buffer):**
- If `0x1000` is full 4:3 (`5184 × 3888`), `cr_bdc` computes `(Wc, Hc)` from the aspect table `cr_bdt`, centers the sub-rectangle inside `0x1000`, sizes border width `B` from `S = min(Wc, Hc)`, and adds `mr = min(32, y0)` rows or `mp = min(16, (W - Wc) >> 2)` pairs outward past the cut edges so the camera's 1600 px embedded preview (cut slightly wider) never shows a sliver of photo outside the border.
- If `0x1000` is **already cropped** (e.g., `H <= Hc` for horizontal aspects or `W <= Wc` for vertical/square aspects), `cr_bdc`'s guard (`cmp H, Hc; bcc 9f` / `cmp W, Wc; bcc 9f`) leaves `(bus, W, H)` completely untouched with `mr = 0, mp = 0`.

**Exact E140 aspect table verification (`aspect_whcode_table` @ `0x604eab8c`, `feature_aspect_pano/tables.json`):**

| Aspect ID (`job+23` / prop `0x3081`) | Ratio | E140 L size (`0x604eab8c` / `--xpan`) | `cr_bdt` `{side, num, den, q, add}` | Formula on `5184×3888` | Match? |
|---|---|---|---|---|---|
| `1` | 4:3 | `5184 × 3888` (`0x1440×0x0f30`) | `{0, 0, 0, 0, 0}` | `5184 × 3888` | Exact |
| `2` | 3:2 | `5184 × 3456` (`0x1440×0x0d80`) | `{1, 2, 3, 3, 23}` | `((5184*2+23)/24)<<3 = 3456` | Exact |
| `3` | 16:9 | `5184 × 2920` (`0x1440×0x0b68`) | `{1, 9, 16, 3, 127}` | `((5184*9+127)/128)<<3 = 2920` | Exact |
| `4` | 1:1 | `3888 × 3888` (`0x0f30×0x0f30`) | `{2, 1, 1, 4, 0}` | `((3888*1+0)/16)<<4 = 3888` | Exact |
| `5` | 5:4 | `4864 × 3888` (`0x1300×0x0f30`) | `{2, 5, 4, 4, 32}` | `((3888*5+32)/64)<<4 = 4864` | Exact |
| `6` | XPan 65:24 (`--xpan`) | `5184 × 1920` (`tables.json`) | `{1, 24, 65, 4, 520}` | `((5184*24+520)/1040)<<4 = 1920` | Exact |
| `7` | 21:9 (`--xpan`) | `5184 × 2224` (`tables.json`) | `{1, 9, 21, 4, 168}` | `((5184*9+168)/336)<<4 = 2224` | Exact |
| `8` | 7:5 *(not selectable)* | — | `{0, 0, 0, 0, 0}` | untouched | Exact |
| `9` | 3:4 | `2912 × 3888` (`0x0b60×0x0f30`) | `{2, 3, 4, 4, 32}` | `((3888*3+32)/64)<<4 = 2912` | Exact |

**Aspect ID source:** Pass `d1 = (23, job)` (`movbu (23, a1), d1`) directly from `hlc_sf_final` to `bd_run` (verified at `0x603642dc` & `0x60363560`: `(19, job+4) == (23, job)` is the per-job aspect ID `1..9`). Fallback: if `d1 == 0` or `d1 > 9`, fall back to `prop_getter(0x3081, 0, 0)` (sid 270). Reading `job+23` is race-free across bursts and avoids an extra call in the common case.

**Critical E140 port fix vs OM-3 `crop.s`:**
- OM-3 stored `cr_mr` and `cr_mp` as mutable `.long` globals inside `.text` (`mov d1, (cr_mr)`).
- On E140, **Rule: ZERO writes into `.text`** (flash/code). `cr_bdc` MUST store `mr` and `mp` in `bd_run`'s **stack frame** (e.g. `(72, a3)` and `(76, a3)`), never in static memory.
- Alignment proof for `side == 2` (horizontal crop): `W % 4 == 0` and `Wc % 16 == 0` (`q = 4`), so `W - Wc` is a multiple of 4 (`x0_px = (W - Wc)/2` is always even), so `x0_bytes = W - Wc` is always 4-byte pair-aligned; `mp <= (W - Wc) >> 2` guarantees `bus` stays strictly inside `[phys, phys + pitch_bytes * H)` and 4-byte aligned.

### 1.3 Grain & Halation Execution Order (`analysis/guess`)

Disassembly of ART work-list builder `0x60365198` proves the exact stage order when Grain + Glow/Halation/Border stack:
1. `0x60365694..0x6036579c`: Dispatches on `job+11308` (`GF_II_KEY = 0x01020068` via `gr_wl`), appending Grainy Film Block-2 (`0x60364771`, `GF_DEV_ENTRY 0x60368bb8` + Combiner 1 `gr_c1`, `0x60368dd3`), then jumps to `0x60365c04`.
2. `0x60365d1d`: Tests `btst 128, (job+16)` (`0x80` = Soft Focus / Bloom flag) **after** `0x60365c04`, appending `sf_still_pass1` (`0x6036ac36`) → `sf_blend_intermediate` (`0x6036aca8`, Combiner 11/12) → `sf_blend_final` (`0x6036ae23`, hooked via `0x60365d97` → `hlc_sf_final`).
3. Inside `hlc_sf_final`: calls `E140_SF_INTERMEDIATE` → `hl_run` (iff `hl_stage != 0`) → **`bd_run` (iff `border_level != 0`)** → `E140_SF_OUT`.

**Result:** Hardware Grain (GF Block-2) and Soft Focus Glow/Clarity (Combiner 11/12) and CPU Halation (`hl_run`) ALL run **before** `bd_run`. The border is painted last onto `0x1000`, yielding a crisp, grain-free, glow-free, halation-free frame.

---

## 2. Route Activation, Stacking & Color Creator (#115) Safety

### 2.1 End-to-End Call Flow (`analysis/guess`)

No new hooks are added anywhere in the image pipeline. Activation rides the existing `feature_art_ux` ↔ `feature_halation` ↔ `feature_halation_cpu` route:

1. **New helper exported by `feature_art_ux` (`ux_border_level`):**
   - ABI: `call ux_border_level,[d2,d3,a2,a3],24`, input `a1 = look_rec` (preserved for future Phase 2 per-look support), output `d0 = signed border level (-5..+5, 0 = Off)`.
   - Reads `PROP_GET 0xF5F1, 11` (sid 878, see §3) and decodes `0..10` → `-5..+5` (invalid `> 10` → `0`).
   - Compiled under `.if ENABLE_BORDER` (gated on `"feature_border" in selected`).

2. **Work-list activation (`ux_hl_should_run` in `art_ux.s`):**
   - Existing logic checks `ux_glow_read` then `ux_halo_read`.
   - Under `.if ENABLE_BORDER`: if both are 0, call `ux_border_level` (preserving `a1`); if `d0 != 0`, branch to `.Lsr_on`.
   - At `.Lsr_on`: if `ENABLE_GRAIN` and `ux_grain_level != 0`, returns `2` (`hl_wl` sets `job+16 |= 0x80` and hands off to `gr_wl` so GF Block-2 + SF `0x80` both run); otherwise returns `1` (`hl_wl` sets `job+16 |= 0x80` and jumps to `E140_WL_ART`).
   - **Live view (`0x0030`):** `hl_wl_lv` (`halation.s:69`) calls `E140_UX_GLOW_LV` (`ux_glow_lv`), NOT `ux_hl_should_run`. Therefore **Border != 0 never enables `0x80` in live view**.
   - **Movie / non-still job types:** Rejected by `hl_wl`'s existing still gate (`job+20` masks `0x100/0x10/0x20/0x40` and `0x0030/0x0031`).
   - **Color Creator (#115) & non-ART modes:** `hl_wl`, `gr_wl`, and `hlc_sf_final` all gate on `job+12 == 0`, `job+11308 == 2` (rejects CC key `11`), AND `E140_RESOLVE_LOOK` (which resolves to `cc_trim.resolve_art_look` in ART+CC builds, returning `a0 = 0` whenever `pm == 9` Color Creator or `LOOKS.BIN` absent or ART slot unassigned).

3. **Zero Soft Focus blur when Border-only (`ux_hl_weight` in `art_ux.s:485`):**
   - When `Border != 0` and `Glow == 0` and `Halation == 0`: `ux_hl_weight` calls `ux_glow_read` (`0`), falls through to `.Lw_halo`, calls `ux_halo_read` (`0`), branches to `.Lw_neutral`, and returns **`1024`** (`0x400`, 100% sharp / 0% blur on Combiner 11 & 12).
   - **Zero code changes needed in `ux_hl_weight` or `feature_halation`!**

4. **Final pass dispatch (`hlc_sf_final` in `halation_cpu.s`):**
   - Stack frame is already 16 bytes (`add -16, sp`): `(0,sp)` call slot, `(4,sp)` `job`, `(8,sp)` `hl_stage`, **`(12,sp)` `border_level`** (previously unused!).
   - Under `.if ENABLE_BORDER` (within `.if ENABLE_ART_UX_SLIDERS`):
     ```asm
     call  E140_UX_HL_STAGE,[d2,d3,a2,a3],24
     mov   d0,(8,sp)                  /* hl_stage */
     call  E140_UX_BORDER_LEVEL,[d2,d3,a2,a3],24
     mov   d0,(12,sp)                 /* border_level (-5..+5) */
     mov   (8,sp),d1
     or    d1,d0
     cmp   0,d0
     beq   hlc_bail
     bra   hlc_run_pass
     ```
   - After `E140_SF_INTERMEDIATE` and `E140_BUFIDX(job, 0x1000)` compute `a0 = rec`:
     ```asm
     mov   a0,a2                      /* preserve rec across hl_run */
     mov   (8,sp),d0
     cmp   0,d0
     beq   1f
     call  hl_run,[d2,d3,a2,a3],96    /* preserves a2 */
     1:
     mov   (12,sp),d0
     cmp   0,d0
     beq   hlc_out
     mov   (4,sp),a1                  /* job */
     movbu (23,a1),d1                 /* aspect_id 1..9 */
     mov   a2,a0                      /* rec */
     call  E140_BD_RUN,[d2,d3,a2,a3],96
     ```
   - Then falls through to `hlc_out` → `E140_SF_OUT`.
   - **Code growth in `.hlc_entry`:** currently `322 / 368 B` (46 B free). The `ENABLE_BORDER` additions take `~37 B` → `~359 B <= 368 B` (still fits the existing `.hlc_entry` budget; in v2 `reloc` it can also be given `384 B` if needed).

### 2.2 Matrix of Stacking Combinations (`analysis/guess`)

| Grain | Glow | Halation | Border | `job+16 \|= 0x80`? | `hl_w` weight | `hlc_sf_final` actions |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | No | stock | stock |
| 0 | 0 | 0 | ±1..5 | Yes (stills only) | `1024` (neutral) | `SF_INTERMEDIATE` → `bd_run` → `SF_OUT` |
| 1..3 | 0 | 0 | ±1..5 | Yes + `gr_wl` handoff | `1024` (neutral) | GF Block-2 → `SF_INTERMEDIATE` → `bd_run` → `SF_OUT` |
| 0 | Bloom/Clar | 0 | ±1..5 | Yes (`0x80` LV if Bloom) | Glow weight | `SF_INTERMEDIATE` (Glow) → `bd_run` → `SF_OUT` |
| 0 | 0 | 1..3 | ±1..5 | Yes (stills only) | `1024` (neutral) | `SF_INTERMEDIATE` → `hl_run` → `bd_run` → `SF_OUT` |
| 1..3 | Bloom/Clar | 1..3 | ±1..5 | Yes + `gr_wl` handoff | Glow weight | GF Block-2 → `SF_INTERMEDIATE` → `hl_run` → `bd_run` → `SF_OUT` |
| any | any | any | any (CC `pm==9`) | **No** | stock | **stock (untouched)** |
| any | any | any | any (LV `0x0030`) | only if Bloom | Bloom / stock | **never runs** (`lv_soft_focus_stage_b`) |

### 2.3 E140 Bus Lock / Window Mapping & Safety in `bd_run` (`analysis/guess`)

**Do NOT copy OM-3's `hl_open` directly** — E140 is TruePic VIII (`bus_lock 0x6006a932`, `bus_unlock 0x6006a97b`, `cache_flush 0x60066593`, `bus_winmap 0x60066719`, `bus_modeget 0x600668c1`, `bus_modeset 0x600668d1`), whereas OM-3 is TruePic X.

Reuse E140's `camera-tested` slice-mapping pattern from `halation_cpu.s` (`gc_open` + `h6_map` + `h6_close`):
- **Self-contained helpers (`bd_open`, `bd_map`, `bd_close`) inside `feature_border`** (~180 B total; avoids circular build-order dependency with `feature_halation_cpu`, see §5):
  - `bd_open(d0 = phys)` → `a0 = uncached_va (0 on fail), d0 = lock_tok, d1 = old_mode (-1 if unchanged)`. Exact logic of `gc_open` (`halation_cpu.s:969-1009`) with `bd_btab = {0xb0,0xb8,0xb0,0xb0,0xb0,0xb8}` and `bd_mtab = {0,0,2,3,4,4}`.
  - `bd_map(d0 = phys, d1 = wanted_pairs, a1 = frame)` → `a0 = cached_va (0 on fail), d0 = n1_pairs`. Reuses active locked 128 MB slice (`open_slice == phys >> 27`), otherwise calls `bd_close` + `bd_open`, computes cached view `va_base = (uncached_va - 0x40000000) & 0xf8000000`, `va = va_base | (phys & 0x07ffffff)`, and clamps `n1 = min(wanted_pairs, (0x08000000 - (phys & 0x07ffffff)) >> 2)`.
  - `bd_close(a1 = frame)`: if `open_slice != -1`, sets `open_slice = -1`, calls `E140_FLUSH` (if `old_mode == -1`) or `E140_MODESET(old_mode)` (if `old_mode != -1`), then `E140_UNLOCK(lock_tok)`.
- **Automatic 128 MB slice-boundary safety:** Because `bd_map` returns the exact remaining pairs `n1` in the current 128 MB slice, any span crossing a 128 MB boundary naturally splits into two tight word-store loops (`mov d2, (a0); add 4, a0`) with an automatic `bd_close` + `bd_open` at the boundary. No separate OM-3 pair-by-pair fallback loop is needed.
- **Lock-duration budget:** Decrement a pair budget (`BD_BUDGET = 6000` pairs per lock (lowered from 24000 after review R3), ~2 full 5184 px rows per lock; matching OM-3's `BD_LOCKN = 120000` / ~4 insns per pair) after each row; when `<= 0`, call `bd_close` to yield the bus lock and reset budget. Always call `bd_close` before returning.
- **Zero heap allocations:** `bd_run` requires **0 bytes of `malloc`** — all state fits in its 96-byte stack frame.
- **Exact border geometry (matching OM-3 `bd_tab`):**
  - Width factors (`1 / 65536` of short side `S = min(Wc, Hc)`): `bd_tab = {983, 1966, 2949, 3932, 4915}` (1.5%, 3.0%, 4.5%, 6.0%, 7.5%).
  - `B = max(1, (S * bd_tab[|level| - 1]) >> 16)` rows top/bottom; `Bp = (B + 1) >> 1` pairs left/right.
  - Apply outward preview margins `mr` (rows) and `mp` (pairs) from `cr_bdc` stack locals:
    - If `mr != 0`: `B += mr; H += 2*mr; bus -= mr * pitch_bytes`.
    - If `mp != 0`: `Bp += mp; P += 2*mp; bus -= 4 * mp`.
  - Defensive clamp: `if B > (H >> 1): B = H >> 1`; `if Bp > (P >> 1): Bp = P >> 1`.
  - 3 bands:
    - Band 0: `y = 0 .. B-1` → fill full row `[0 .. P)` with `d2` (`BD_WORD` or `BD_BLACK`).
    - Band 1: `y = B .. H-B-1` → fill left `[0 .. Bp)` and right `[P-Bp .. P)` with `d2`.
    - Band 2: `y = H-B .. H-1` → fill full row `[0 .. P)` with `d2`.
- **Full record & bus-address bounds check:** Identical to `hl_run` (`halation_cpu.s:263-322`), checked **before** `cr_bdc`: `fmt == 0x0302`, `off_x|off_y == 0`, `64 <= W <= 8192`, `(W & 3) == 0`, `pitch_px >= W`, `64 <= H <= 8192`, `size >= pitch_bytes * H`, and `[phys, phys + pitch_bytes * H]` inside valid DRAM windows.

---

## 3. Storage SID, Validator & 11-Value Encoding (`-5..+5`)

### 3.1 Verified Storage SID & Backing NVRAM Byte (`analysis/guess`)

Following the exact `feature_sharp_off` (#119) pattern (`port/docs/tier0_sharp_shading.md` §5):

- **Chosen SID:** **`sid 878`** (dropped Diorama II Add-Effect SID, already in `ADD_EFFECT_SIDS` in `feature_art_ux/patch.py:86`).
  - Stock SID table entry at `0x604d8814 + 4 * 878 = 0x604d95cc`: **`{0xF5E1, idx 6}`** (`e1 f5 06 00`, verified via `fw.py sid 878` & `fw.py read 0x604d95cc 4 --as u16`).
  - Re-point `0x604d95cc` to **`{0xF5F1, idx 11}`** (`f1 f5 0b 00`).
- **Proof `0xF5F1` idx 11 is 100% unused in stock firmware (`analysis/guess`):**
  - `0xF5F1` is a 25-byte per-ART NVRAM array (`0x6250cc13..0x6250cc2b` in om-emu; `idx 11 = 0x6250cc1e`).
  - E140 only implements ART filters `idx 0..9` and `19..24`; `idx 10..18` correspond to absent ART filters (`idx 10` is used by `feature_sharp_off`).
  - `fw.py find 0b00f1f5` returns **0 hits** in `0x100`.
  - All `fw.py find f1f5` code readers verified by disassembly:
    - Capture builder: `0x602b93f7` (`idx 5`), `0x602b9869` (`idx 21`), `0x602b995b` (`idx 22`).
    - RAW develop: `0x60c6630a` (`idx 5`), `0x60c66450` (`idx 21`), `0x60c6648c` (`idx 22`).
    - SID table: `0x604d95c8` (sid 877, `idx 5` → `idx 10`), `0x604d95e4` (sid 884, `idx 21`), `0x604d95ec` (sid 886, `idx 22`).
  - No stock code reads `0xF5F1` idx 11.
- **Side effect without `LOOKS.BIN`:** Identical to `feature_sharp_off` — Diorama II's stock sidebar Add-Effect row would edit the Border byte instead of Diorama II's Add Effect, while Diorama II's real Add Effect stays at its stored default (`0`). With `LOOKS.BIN` loaded, that sidebar row is Grain on every filter.

### 3.2 Signed vs Unsigned Property & Validator Mechanics (`analysis/guess`)

Disassembly of `prop_read_width` (`0x6005efa7`, callee of `prop_getter` `0x6005e96f`) and `val_step_core` (`0x602c9227`) proves:
- **`prop_getter(key, idx, 0)` signedness is encoded in bit 3 of `key`** (`btst 8, d3` at `0x6005efb1`):
  - `0xF5F1 & 0x08 == 0` and `0xF5F1 & 0x07 == 1` → `prop_getter(0xF5F1, 11, 0)` **ALWAYS reads an UNSIGNED byte (`movbu`, `0..255`)**, NEVER sign-extended!
- **Validator record format (`0x604ceed4 + 20 * rec`):**
  - `{u32 key, u32 list_ptr, u32 alt_ptr, u16 count, u16 elem_size, u8 wrap_flag, u8 val_type, u16 pad}`:
    - `wrap_flag` (`+16`): `0` = wrap around at ends; `1` = clamp at ends (verified at `0x602c9282..0x602c929c`).
    - `val_type` (`+17`): `1` = unsigned byte (`u8`, `movbu`), `2` = signed byte (`s8`, `movbu` + `extb`), `3/4` = `s16`, `5` = `u16`, `6` = struct.
  - **Stock record 550 (sid 878)** at `0x604ceed4 + 550 * 20 = 0x604d19cc`:
    - Verified bytes (`fw.py read 0x604d19cc 20 --as u32`): `{0x0080036e, 0x604ce0b0, 0x00000000, count=2, elem_size=1, flags=0x0100}` (`val_type=1` unsigned byte, `wrap_flag=0` wrap, stock values `[0, 3]`).
  - **`validator_hash_init` (`0x602c95ad`):** Only hashes `sid` and stores `&rec`; does not dereference `list_ptr` during hash init, but early boot settings validation can read `list_ptr` before Section 6 is loaded, so **`list_ptr` MUST live in Section 1 or Section 2** (never Section 6 ext!).

### 3.3 Recommended 11-Value Encoding: Zero-Byte Stock Sec 2 List `0x604CDF07` (`analysis/guess`)

**Stock 11-byte unsigned list already in Section 2 flash:**
- Address **`0x604CDF07..0x604CDF11`** (verified via `fw.py read 0x604cdf07 11 --as hex`):
  `00 01 02 03 04 05 06 07 08 09 0a` = `[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]`.
- Re-pointing record 550 (`0x604d19cc + 4`, 10 bytes) to `{list_ptr = 0x604CDF07, alt_ptr = 0, count = 11}` (leaving `elem_size = 1`, `flags = 0x0100` untouched!) costs **0 bytes of new flash in Sections 1–5** and has **0 section-load-order risk**.

**Verified popup stepping direction (`emulator-only` via `verify_sharp_menu_emu.mjs:117` + stock table `0x604cdd84`):**
- In viewer `0x19` (`0x60e898d4`), **DOWN** advances validator index `+1` (`0 → 1 → 2 → … → 10 → 0`), and **UP** steps validator index `-1` (`0 → 10 → 9 → … → 1 → 0`), wrapping cleanly because `wrap_flag = 0` (`flags = 0x0100`).
- Stock signed Olympus tables (e.g. `0x604cdd84` EV `+8.0..-5.0`) store positive values toward smaller indices so **UP = increase (`+1..+5`)** and **DOWN = decrease (`-1..-5`)**.

**Exact value mapping (fresh NVRAM `0` = `Off`, UP = White `+1..+5`, DOWN = Black `-1..-5`):**

| Stored `u8` (`0xF5F1[11]`) | Validator idx | Navigation from `Off` | Signed `level` to `bd_run` | UI Label | Width (% of short side) |
|---|---|---|---|---|---|
| `0` | 0 | *(default / fresh NVRAM)* | `0` | `Off` (`0x7F11`) | — |
| `10` | 10 | 1× **UP** | `+1` | `White +1` (`0x7F2C`) | 1.5% |
| `9` | 9 | 2× **UP** | `+2` | `White +2` (`0x7F2D`) | 3.0% |
| `8` | 8 | 3× **UP** | `+3` | `White +3` (`0x7F2E`) | 4.5% |
| `7` | 7 | 4× **UP** | `+4` | `White +4` (`0x7F2F`) | 6.0% |
| `6` | 6 | 5× **UP** | `+5` | `White +5` (`0x7F30`) | 7.5% |
| `1` | 1 | 1× **DOWN** | `-1` | `Black -1` (`0x7F31`) | 1.5% |
| `2` | 2 | 2× **DOWN** | `-2` | `Black -2` (`0x7F32`) | 3.0% |
| `3` | 3 | 3× **DOWN** | `-3` | `Black -3` (`0x7F33`) | 4.5% |
| `4` | 4 | 4× **DOWN** | `-4` | `Black -4` (`0x7F34`) | 6.0% |
| `5` | 5 | 5× **DOWN** | `-5` | `Black -5` (`0x7F35`) | 7.5% |

**Decode in `ux_border_level` (10 insns, unsigned-safe):**
```asm
/* d0 = raw u8 from PROP_GET 0xF5F1, 11 -> d0 = signed -5..+5 (0 if invalid) */
    cmp   10, d0
    bhi   .Lbd_off
    cmp   0, d0
    beq   .Lbd_done        /* 0 -> 0 (Off) */
    cmp   5, d0
    bhi   .Lbd_white       /* 6..10 -> +(11 - raw) = +5..+1 */
    not   d0               /* 1..5  -> -raw        = -1..-5 */
    inc   d0
    bra   .Lbd_done
.Lbd_white:
    mov   11, d1
    sub   d0, d1
    mov   d1, d0
    bra   .Lbd_done
.Lbd_off:
    clr   d0
.Lbd_done:
```
- **Why this beats signed `s8` (`val_type=2`):** `0xF5F1` is unconditionally unsigned in `prop_read_width`, so storing `0..10` avoids any signed/unsigned mismatch between `prop_getter`, `validator`, and `label_by_value`'s 32-bit `cmp d2, d0` (`0x60deaedd`).
- **Wrap note:** Pressing UP past `White +5` (`6`) wraps to `Black -5` (`5`), and pressing DOWN past `Black -5` (`5`) wraps to `White +5` (`6`). (Alternative if non-wrapping clamp is ever desired: put 11-byte list `[6,7,8,9,10,0,1,2,3,4,5]` in Sec 1 tail and set `flags = 0x0101` — costs 11 B of Sec 1 tail; not recommended when stock `0x604CDF07` costs 0 B.)

---

## 4. ART Image Menu 11-Value Popup Viewer (`analysis/guess`)

### 4.1 Proof Viewer `0x19` Supports 11 Values With Zero Cap

Disassembly of viewer `0x19` (`0x60e898d4`, vtable `0x611be024`, draw/update methods `0x60e89a07` / `0x60e89a6b`) and all 115 stock descriptors at `0x611bd50c` confirms:
- **Viewer `0x19` is a single-value stepper/popup** (displays the current value in a single 76 B label slot at `obj+1164`, help in `obj+1240`, with up/down arrows `(74,a3)/(75,a3)` — NOT a fixed-N visible row array!).
- `0x60e89a6b` reads `desc->count` as `u16` (`movhu (8,a0), d1`) and passes `(cur_val, count, desc->vals_ptr)` to `label_by_value` (`0x60deaeca`), which linearly scans `0 .. count-1` (`cmp d1, d3; lcs`).
- **Stock descriptor table `0x611bd50c` already contains much larger counts on viewer `0x19`:**
  - Label `0x71` (`0x611bdef4`): **`count = 55` (`0x37`)**
  - Labels `0x57..0x68` (`0x611bdd4c..0x611bdeec`): **`count = 26` (`0x1a`)**
  - Label `0x2d` (`0x611bda64`): **`count = 22` (`0x16`)**
  - Labels `0x31, 0x32, 0x34`: **`count = 10` (`0x0a`)**
- Therefore **`count = 11` works natively with zero changes to viewer `0x19`!**

### 4.2 Exact Group-8 State, Popup Descriptor, Menu Space & String IDs

| Resource | Assignment | Stock Bytes / Verification | Free Headroom |
|---|---|---|---|
| **Group-8 State** | **`0x18c`** (entry `@ 0x6117df9c`, in `FREE_STATES`) | Stock `{0x18c, 4, 0xaa, 54, 0x2a, 0}` (verified `fw.py read 0x6117df9c 24 --as u32`) → rewrite to `{0x18c, 5, 878, 0x19, 0x77, 0}` | 29 spare states remain in `FREE_STATES` |
| **Popup Label ID** | **`0x77`** | Max stock id is `0x75`; Sharpness uses `0x76`; `0x77` unused | `117 / 127` (`cmp imm8` limit at `0x60e89919`) |
| **Relocated Popup Table** | `0x6122A100` (`POPUP_TBL_AT`) | 115 stock + Sharpness (`0x76`) + Border (`0x77`) = 117 × 24 B = `2,808 B` (`0x6122a100..0x6122abf8`) | **392 B free** before `feature_ir_swap` (`0x6122ad80`) — *note: tighten `POPUP_TBL_LIMIT` from `0x6122AE00` to `0x6122AD80` in `feature_art_ux/patch.py`!* |
| **Popup Help Array** | 11-entry blank help array in `UX_MENU_DATA` | `{i, 0, POPUP_EMPTY_STR}` for `i = 0..10` (132 B; note existing `popup_empty_help` only covers `0..4`, so emit a dedicated 11-entry `popup_border_help`!) | `UX_MENU_DATA` (`0x6121f000..0x61225000`): `14,704 / 24,576 B` used → **9,872 B free** (`+~480 B` for Border) |
| **ART Submenu Item Cap** | `MAX_ART_ITEMS = 12` | `kept (<=1) + 8 base + Sharpness (1) + Border (1) = 11 <= 12` | 1 row slot still free |
| **Custom OSD String IDs** | **`0x7F2B..0x7F35`** (in `ux_custom_str_tbl`, `art_ux.s`) | Existing custom IDs end at `0x7F2A` (`Camera`); `0x7F11` (`Off`) reused! | `art_ux` code (`0x6121d000..0x6121f000`): `5,432 / 8,192 B` used → **2,760 B free** (`+~320 B` for Border strings + `ux_border_level`) |

**Custom String Table Additions (`ux_custom_str_tbl` in `art_ux.s`, UTF-16LE in `ux_str_pool`):**
- `0x7F2B`: `"Border"` (row label + popup header)
- `0x7F11`: `"Off"` *(existing `SPLIT_OFF`, value `0`)*
- `0x7F2C..0x7F30`: `"White +1"`, `"White +2"`, `"White +3"`, `"White +4"`, `"White +5"` *(values `10, 9, 8, 7, 6`)*
- `0x7F31..0x7F35`: `"Black -1"`, `"Black -2"`, `"Black -3"`, `"Black -4"`, `"Black -5"` *(values `1, 2, 3, 4, 5`)*

**Note on `pmA`/`pmB` value tables & popup value tables:**
- Each value entry is `{u32 stored_val, u32 (str_id << 16) | 4, u32 empty_str_ptr}` (12 bytes × 11 = 132 B).
- `label_by_value` matches by `stored_val` (`(0, entry)`), NOT by array index, so listing entries in `stored_val` order `0..10` or logical order works identically:
  `BORDER_VAL_ENTRIES = ((0, SPLIT_OFF), (10, 0x7F2C0004), (9, 0x7F2D0004), (8, 0x7F2E0004), (7, 0x7F2F0004), (6, 0x7F300004), (1, 0x7F310004), (2, 0x7F320004), (3, 0x7F330004), (4, 0x7F340004), (5, 0x7F350004))`.
- Row item in `pmA`/`pmB`: `struct.pack("<9I", SID_BORDER, BORDER_STR, empty_str_ptr, border_vals_ptr, 11, 0, empty_str_ptr, 0, 0)` (note `count = 11`!).
- Right-key action: `struct.pack("<6I", 1, SID_BORDER, 0, 8, BORDER_STATE, 0)`.

---

## 5. Layout v2 Placement, Build Order & Module Design

### 5.1 Relocation Window Headroom (Measured on `caduceus_both_full_ux_max`)

Measured with `SectionTailAllocator(0x61225000, 0x61227000, align=4)` on the full stacked v2 build (`--sharp-off --ir-swap --movie-4k-150 --video-rot --xpan --movie-log --rs-probe`):
- Used: `3,524 B` (`0x61225000..0x61225dc4` — `feature_caduceus core`, `feature_halation`, `feature_halation_cpu`).
- **Free in `helpers["reloc"]`: `4,668 B`** (`0x61225dc4..0x61227000`).
- Estimated `feature_border` code + read-only tables (`bd_run` + `cr_bdc` + `bd_open` + `bd_map` + `bd_close` + `bd_tab` + `cr_bdt` + `bd_btab/mtab`): **`~700–850 B`** → leaves **`~3,850 B` free in `reloc`**!
- **Zero hardcoded Sec 6 ext addresses** in layout v2 → **zero collisions** with sibling v0.5.0 branches (`crash-log` `0x61228800..9000`, `xpan-tile` `0x61229600..9e00`, `movie-rate`, `feature_aspect_pano`, `feature_movie_log`).
- **Legacy layout (`--layout legacy`, `reloc is None`):** Refuse cleanly with a clear fit message (`"feature_border requires layout v2 (reloc allocator)"`) — `is_fit_error` catches `"does not fit"` / `"requires layout v2"` (or add `"requires layout v2"` to `FIT_ERRORS` / fail cleanly when `--layout legacy --border`). That avoids claiming any legacy fixed Sec 6 ext window that could collide with sibling branches.

### 5.2 Module Descriptor, Build Flag & Build Order

**Module name:** `feature_border` (`port/patches/feature_border/patch.py` + `border.s`).
- **`modules.json`:**
  - `depends_on`: `["feature_caduceus", "feature_sec6_ext", "feature_art_ux", "feature_halation", "feature_halation_cpu"]`
  - `conflicts`: `[]`
  - `sections`: `[6]`
  - `estimated_bytes`: `900`
  - `hooks`: `[]` (only 2 stock data edits: SID 878 entry `0x604d95cc` [4 B] and validator rec 550 `0x604d19d0` [10 B]!)
  - `reloc_v2`: `"code + tables -> Sec 6 ext #51 window (allocator)"`
- **Build flag in `build_em10iv.py`:**
  - Opt-in `--border` flag (same rollout pattern as `--sharp-off`, `--xpan`, `--movie-log` until `camera-tested`):
    - Add `"border": "feature_border"` to `RELEASE_FLAG_MODULES_ORDER` and `--border` CLI arg.
    - Add `TARGETS["caduceus_both_full_ux_border"]` (and include `feature_border` in `caduceus_both_full_ux_max`) so `--package-all` audits it!
  - **CRITICAL — Build Order (`feature_border` MUST build BEFORE `feature_halation_cpu`):**
    - `hlc_sf_final` (assembled by `feature_halation_cpu`) calls `E140_BD_RUN` (exported by `feature_border`).
    - Because `release_modules()` appends extra flag modules to the end of `mods` (after `feature_halation_cpu`), `feature_border` would otherwise build *after* `feature_halation_cpu` and `syms_in["bd_run"]` would be missing!
    - **Clean fix in `build_em10iv.py` (`release_modules()` / `build_modules()`):** If `"feature_border"` and `"feature_halation_cpu"` are both in `mods`, insert `"feature_border"` immediately **before** `"feature_halation_cpu"` (after `"feature_art_ux"`).
    - Because `feature_border` has its own self-contained `bd_open` / `bd_map` / `bd_close` (calling stock `E140_LOCK/UNLOCK/FLUSH/WINMAP/MODEGET/MODESET`), `feature_border` has **zero symbol dependencies on `feature_halation_cpu`** — the dependency DAG is strictly acyclic:
      `feature_art_ux` (`ux_border_level`) → `feature_halation` → `feature_border` (`bd_run`) → `feature_halation_cpu` (`hlc_sf_final` calls `ux_border_level` + `bd_run`).
- **Config allowlist (`port/config/e140.json` for `--from-edits`):**
  - Add `border_data_sites` under `hooks` with `extra_sites`:
    - `0x604d95cc` (length 4 — sid 878 table entry)
    - `0x604d19d0` (length 10 — validator record 550 `list_ptr + alt_ptr + count`)
    - `0x6117df9c` (length 24 — group-8 state `0x18c`)
  - *(Popup base/count immediates `0x60e89904`/`0x60e89919` are already in `e140.json` from #119 Sharpness — verify during implementation!)*

---

## 6. Verification Plan (Implementer Checklist)

1. **Build & static audit:**
   - `python3 port/scripts/build_em10iv.py --package-all` (verifies 0 gap bytes, 0 `clr aN`, 0 `0xf9/0xfb` forms, section-load reach audit PASS, `--from-edits` allowlist PASS).
   - `python3 port/scripts/module_layout.py --check`.
2. **Emulator tests (`port/scripts/emu_harness/verify_border_emu.mjs`, wired into `test_em10iv_emu.mjs`):**
   - **Byte assertions:** sid 878 → `{0xF5F1, 11}`, rec 550 → `{0x604cdf07, 0, 11}`, state `0x18c` → `{0x18c, 5, 878, 0x19, 0x77, 0}`, relocated popup table has 117 entries ending with `0x77` (`count=11`).
   - **UI walk (with `LOOKS.BIN`, ART 1):**
     - Navigate `Picture Mode → ART 1 → right` → scroll to `Border` row: draws `"Border"` (`0x7F2B`) + `"Off"` (`0x7F11`).
     - Open popup (`right`): press `up` 1..5× → `"White +1"`..`"White +5"` commit `10, 9, 8, 7, 6` to `0xF5F1[11]` (`0x6250cc1e`); press `down` from Off 1..5× → `"Black -1"`..`"Black -5"` commit `1, 2, 3, 4, 5`; `0xF5F1[5]` and `0xF5F1[10]` untouched!
     - `ux_border_level` returns exact signed `0, +1..+5, -1..-5`; `ux_hl_should_run` returns `1` (or `2` with Grain) when Border != 0 and `0` when Border == 0; `ux_hl_weight` returns `1024` when Border != 0 & Glow == 0; `ux_glow_lv` returns `0` (live view untouched).
   - **Direct `bd_run` pixel verification in `om-emu`:**
     - Allocate synthetic `0x0302` YCbCr buffers in valid DRAM (`0xa...`), call `bd_run(rec, level, aspect_id)` across:
       - White `+1`, `+5` and Black `-1`, `-5` on 4:3 (`512×384`): exact border thickness `B`, `Bp`, `0x80ff80ff` / `0x80008000` on outer ring, interior pixels 100% untouched.
       - Full 4:3 buffer with `aspect_id = 3` (16:9), `4` (1:1), `6` (XPan 65:24), `7` (21:9), `9` (3:4): verify `cr_bdc` centers crop + applies `mr`/`mp` outward margin; verify pre-cropped buffer (`W == Wc, H == Hc`) is untouched (`mr=0, mp=0`).
       - Invalid `fmt != 0x0302`, `level == 0`, out-of-range bus address: silent no-op, registers/stack preserved.
   - **CC safety:** Verify `pm == 9` (Color Creator) keeps `hl_wl`/`hlc_sf_final` 100% stock even with `Border != 0`.
   - **Regression:** Full `node port/scripts/test_em10iv_emu.mjs` PASS.
3. **Camera test plan (user flashes `--border` test build):**
   - ART look + `Border: Off` → identical to stock.
   - ART look + `White +1/+3/+5` and `Black -1/-3/-5` in 4:3, 16:9, 3:2, 1:1, 3:4 (and XPan if `--xpan`): check crisp even border on all 4 sides, zero photo sliver on playback preview, RAW `.ORF` unbordered, live view clean.
   - Stack `Border +3` + `Grain High` + `Halation Med` + `Glow Bloom`: border remains pure crisp white (no grain/glow/halo bleed).
   - Color Creator (`pm == 9`) + `Border +5` + RAW+JPEG: no crash/hang, no border.
   - Power-cycle persistence of `Border` value.

---

## Done / Next Steps Handoff

- **Done:** All 5 RE questions verified on E140 v1.1 (`0x6036ae23`, `0x603642fe`, `0x60364453`, `0x60365198`, `0x6005efa7`, `0x602c9227`, `0x602c95ad`, `0x60e898e0`, `0x60e89a6b`, `0x604cdf07`, `0x604d95cc`, `0x604d19cc`, `0x6117df9c`, v2 `reloc` budget measured).
- **Next steps (Implementation phase on `.worktrees/photo-borders`):**
  1. Create `port/patches/feature_border/border.s` and `port/patches/feature_border/patch.py`.
  2. Update `port/patches/feature_art_ux/art_ux.s` & `patch.py` (`ux_border_level`, `ux_hl_should_run` hookup, strings `0x7F2B..0x7F35`, row + state `0x18c` + popup `0x77`, tighten `POPUP_TBL_LIMIT = 0x6122AD80`).
  3. Update `port/patches/feature_halation_cpu/halation_cpu.s` & `patch.py` (`ENABLE_BORDER` call to `ux_border_level` + `bd_run`).
  4. Wire `feature_border` into `port/config/modules.json`, `port/config/e140.json`, and `port/scripts/build_em10iv.py` (`--border`, build-order placement before `feature_halation_cpu`).
  5. Add `port/scripts/emu_harness/verify_border_emu.mjs` and run `build_em10iv.py --package-all` + `node port/scripts/test_em10iv_emu.mjs`.

## 7. Camera checklist (#144; nothing here is `camera-tested` yet)

Pre-flight as in `AGENTS.md` (battery 100%, labelled restore SD with `restore/E1409999.BIN`, wait for steady LED blinking). Build with `--border` on top of rc5 (still-only job gate is required). Record results in a new section of `phase4_hardware.md` when the section number is chosen. Report each line as pass/fail plus a remark.

1. **Setting and menu:** Picture Mode -> ART -> Border shows Off / White +1..+5 / Black -1..-5; the 6th Border row appears in the ART quick-menu sidebar (buttons, dial and touch); scrolling top / middle / bottom of the sidebar is stable.
2. **Aspects:** take a JPEG at 4:3, 3:2, 16:9, 1:1, 3:4 and, with `--xpan`, XPan 65:24 and 21:9. The border hugs the crop edge, is the same width on all sides, thickness grows with level, White is white and Black is black.
3. **RAW+JPEG:** RAW is untouched (opens normally, no border), JPEG has the border.
4. **Bursts:** sequential high / low burst with Border on: no crash, no skipped or corrupt frames; note burst rate against Border Off.
5. **Stacking:** Border together with Grain, Halation and Glow in one ART slot: border drawn over the effects, no crash, no stripes; also with Art Bracketing off.
6. **Persistence:** set a Border, power off and on: the setting is kept (and what Custom Mode does with it).
7. **Color Creator stays stock:** with Color Creator selected no border is added to captures and no Border row shows in its menu.
8. **No LOOKS.BIN / non-ART picture mode:** no border, no preview.
9. **Video unaffected:** record 4K 30p and FHD movies with Border set: no border in video frames, movie live view has no border preview, frame rate and smoothness unchanged (job types 0x2002..0x2005 and 0x32..0x3f are not painted).
10. **Live-view preview:** White and Black bands match the captured JPEG edge in 4:3 and XPan; displayed grids (thirds, golden, scale, diagonal) draw together with the preview; LCD <-> EVF eye-sensor switching updates without flicker or ghosting; Menu, SCP, Info and Playback hide it and live view restores it.
11. **What only a camera can show (review):** photo time and burst rate with Border on and everything else off; border edges in M and S and with the digital teleconverter, in the preview and in rec-view; sidebar row 6 by buttons, dial and touch; live-view draw order.
12. **Safety:** S1/S2 and the OK + Power recovery path behave as stock.
