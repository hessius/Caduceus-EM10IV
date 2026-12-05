# Base-curve analysis (`E140` v1.1)

**Status:** `analysis/guess` — read-only static analysis; no firmware hook yet.
**Parent:** #37 (Tier -1). **Related:** `LOOK_FORMAT_V4.md` (curve byte at v4 extension +0).

## 1. Why this is the next Tier -1 slice

The v4 `LOOKS.BIN` extension already carries a per-look `curve` byte (`make_looks_bin.py` +0, values 0..7).
The E140 firmware reads the v4 matrix (`ext[1..6]`) but ignores the curve; the current pipeline uses the
camera's stock tone curve. Base curve is therefore a self-contained missing field, unlike split tone which
needs new look-record storage/`BUNDLES.BIN`.

## 2. Live gamma call site

- `gamma_select` function: **`0x603bb8fd`**.
- Live call site: **`0x603bbdd0`** — `call 0x603bb8fd,[d2,d3,a2,a3],28`, followed by
  `movbu d0,(60,sp)`.
- This is the same call/return shape as upstream `look_hw`'s gamma hook (E-P7 `0x603ae82b`), so a
  post-call wrapper is the preferred hook shape:
  1. perform the stock `call gamma_select`;
  2. inspect the returned R/G/B curve pointers in the caller's frame;
  3. if a Caduceus look is active and its v4 curve byte is 1..7, replace those pointers with the chosen
     stock curve and re-run/allow the stage's own change test.

A second call at `0x603a88a1` is in a different path and is not the look/store gamma stage.

## 3. Gamma row table

The selector uses a table at **`0x6052ea10`** and a row-picker helper at **`0x603bb8a6`**. The helper
reads a high-nibble type from `(14,a2)`/variant and chooses an offset within a row block.

Observed via `python3 port/scripts/e140_gamma_table.py --rows 4 --cols 4`:

| Row | First pointers | Notes |
|---|---|---|
| 0 | `0x604f4fa8` (0..2866), `0x604f51a8` (0..4095), repeating | Looks like raw 256×u16 gamma curves |
| 1 | `0x6050d4d8`, `0x6050d4dc`, `0x6050d4e0` … | These do **not** look like raw 512-byte curves; likely descriptor/record pointers or a different stride |
| 2 | `0x6050d4f8`, `0x6050d4fc`, `0x6050d500`, `0x60510c08` … | Same caveat |

The table shape is therefore **not yet proven** to be a simple 97 × 8 pointer array. Do not assume the
upstream E-P7 row indices (`standard=0`, `auto=2`, `pale=3`, `light=4`, `pop=8`, flat/log curves 51/52)
apply to E140 without a runtime trace.

## 4. Next step: runtime trace (no camera needed)

Use `om-emu` to call `gamma_select` at `0x603bb8fd` with a controlled context and inspect:

- the `a0` context fields read at `(14,a2)` and `(1838,a2)`;
- the `a1`/`d0`/`d1` pointers passed at the call site;
- the returned `d0` (stored at `(60,sp)`);
- the R/G/B pointers the caller keeps at `(68,sp)`, `(72,sp)`, `(76,sp)`.

Once a known stock call is traced, repeat with each curve byte 1..7 and record the resulting curve
pointer/hash. Only then can the table rows be mapped and a hook be written.

## 5. Hook design (provisional)

- Hook the 5-byte call at `0x603bbdd0` with `jmp gm_e`.
- `gm_e` performs the same `call gamma_select` and returns the stock `d0`/leftovers.
- Gate: heap P valid + active look has v4 curve byte 1..7 + look is in COLOR mode (same guards as
  `feature_caduceus`); otherwise jump back to `0x603bbdd5` (stock continuation).
- For a mapped curve, replace the R/G/B pointers at caller `(68/72/76,sp)` with the chosen stock curve
  (all three equal unless the selected curve is per-channel), then jump back.
- No new RAM is required for a pointer-only implementation; if the chosen curve must be copied/bent, use a
  section-tail allocator block and a heap buffer.

## 6. Space / risk

- Current `both` build has **12 B** of Section 1 slack; a base-curve wrapper needs a new tail. Section 2
  (368 B), Section 5 (448 B), or Section 7 (920 B, if thumbnails are excluded) are candidates, subject to
  call-range checks.
- Risks: table semantics, gamma stage change detection, live-view vs still paths, and whether the stock
  selector already collapses R=G=B (upstream checks this explicitly). A hardware gate is required before
  claiming behavior.

## 7. Tool

`port/scripts/e140_gamma_table.py` dumps the pointer table and basic curve statistics. It is read-only and
takes `--table/--rows/--stride/--cols/--json` for mapping experiments.


---

## 8. Update (2026-12-05): ABI, tables and curve indices resolved

The earlier table-shape uncertainty is resolved.

**Debug-call ABI**
- `gamma_select 0x603bb8fd` — frame `[d2,d3,a2,a3]`,28 → debug mask **`0xf0`**.
- row picker `0x603bb8a6` — frame `[d2,d3]`,8 → debug mask **`0xc0`**.

**Gamma tables**
- `0x6052e710`, `0x6052e730`, `0x6052e750`, `0x6052e770` are 16-pointer blocks (64 B each), selected by context byte `+1879` and the helpers `0x603c258f` / `0x603c2548`.
- `0x6052ea10` is the table used by the `(1838)=257` path.
- Row picker `0x603bb8a6` returns one of the 16 pointers from the selected block.

**Curve indices (same as upstream `look_hw`)**
- Base curve table starts at **`0x604ef1a8`**, 512 B per curve:
  - index 1 → `0x604ef3a8` = standard
  - index 2 → `0x604ef5a8` = auto (Gradation Auto)
  - index 49 → `0x604f53a8` = pale
  - index 3 → `0x604ef7a8` = light
  - index 4 → `0x604ef9a8` = pop
  - index 51 → `0x604f57a8` = flat
  - index 52 → `0x604f59a8` = log
- All seven are valid 256×u16 curves starting at 0 and ending at 4095.

**Implementation plan**
1. Hook `0x603bbdd0` (`call gamma_select`) with a 5-B jump to `gm_e` in Section 2.
2. `gm_e` makes the same call, then calls `caduceus_core.resolve_look` to get `P`, `rec`, `idx`, `meta`.
3. Compute `ext = P->looks_buf + 64 + 64*n + 16*idx`; read `ext[0]` (v4 curve byte).
4. For `1..7`, map to the table above and write the chosen pointer to the caller's R/G/B slots at `(68/72/76,sp)`, force `d0=1`, and jump back to `0x603bbdd5`.
5. For `0`/invalid/missing look, return the stock `d0` and jump back unchanged.

**Space:** Section 2 has 368 B; the wrapper + 7-pointer table should fit (~250–300 B). The hook site is within jump range (~1.9 MB). No new RAM.

---

## 9. Implementation status (2026-12-05)

`feature_base_curve` is implemented as an experimental module (not in the `v0.1.0` release and not part of
the default entry-point targets):

- `port/patches/feature_base_curve/base_curve.s` — 160-B wrapper in the proven Section 2 tail
  (`0x6055b6b0..<0x6055b7f0`).
- Hook `0x603bbdd0` (`call gamma_select`) → 5-B `jmp gm_e`.
- `gm_e` makes the stock call, calls `caduceus_core.resolve_look`, reads the v4 curve byte, rewrites the
  caller's R/G/B pointers, and forces `d0=1` so the gamma stage's change path runs.
- Build target: `caduceus_both_base_curve` (`--package-all` includes it; binary audit: 0 gap bytes,
  0 `clr aN`).
- Regression: build + boot/S1/S2 PASS.
- Direct rewrite verification: `verify_base_curve_emu.mjs` calls the real gamma-stage function, stops after the
  hook, and asserts the R/G/B pointers. `pop` (curve 5) → `0x604ef9a8`; `pale` (curve 3) → `0x604f53a8`.

**Status:** `camera-tested` (user-reported, 2026-12-05) for the controlled C1..C7 pack in Color Creator and ART slots 0..3; see `port/docs/test_logs/phase4_hardware.md` §6. IR swap is separate and remains emulator-only.
