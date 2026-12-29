# Per-colour hue turned the wrong way (fixed for v0.5.4)

**Fault (every release up to v0.5.3):** a look's 12 hue values turned the camera's colours the opposite way to the look format, the
Control Panel preview and the looks' design. Reported by a user: blue went teal or green, warm light dark orange or pink.
Confirmed by Jesper with the hue test pack (2026-12-29, `camera-tested`).

**Cause:** `cc_hl` wrote `-1000 * hue` into the hue table. A native `-1000 * hue` turns + toward the *next* sector (blue -> blue-cyan). The
format means the *previous* one (red + -> orange, blue + -> violet). The E-P7 had the same fault (its issue #63, fixed in its v0.36, `patches/hue_dir`).

**Fix:** `+1000 * hue` in `feature_caduceus/core.s`, same size, same place, and in the older `art_filter.s` and `film_sims.s` layers. Hue 0 and
cards without `LOOKS.BIN` are unchanged. The fix itself is `emulator-only` until a build with it has been on a camera.

## Starter pack
| Looks | Hue values | Effect |
|---|---|---|
| Portra 400, Ektar 100, Gold 200, Velvia 50, Kodachrome 64, CineStill 800T | replaced by the film-researched ones of the E-P7 pack Standard 1.3 | change, toward the film |
| Golden Hour, Teal & Orange, Neon Night, Nordic Cool, Faded Film, Cross Process, Cyanotype, Sepia, Lomochrome, Sunset Glow, Rose Gold, Duotone Teal, Vintage Chrome, Prism | sign flipped | same as before: no film sets the target, and these were only ever seen this way |
| Aerochrome | sign flipped | same as before: ported from the OM-3, whose hue turns as ours did |
| HSL Shift (Control Panel test look) | unchanged | turns the other way, now as in the panel |
| all others | hue 0 | same |

The old film values (up to 7 steps) were not taken from a film source, so only turning the sign round would have made Gold and Portra too yellow
(preview model, `analysis/guess`). Light, saturation, matrix, tone and split are untouched.

## Existing packs
- **Firmware and `LOOKS.BIN` belong together:** install the new starter `LOOKS.BIN` with the new firmware. An old one shows its hues reversed, and a new one on
  v0.5.3 or older does too. The file format has not changed, and nothing on the camera warns about a mismatch.
- **Looks made or chosen in the Control Panel:** no change needed. They now match the preview. The panel needs no change either.
- **Looks whose hue was tuned by eye on the camera:** flip the sign of every hue value to keep them as they were.
- **Looks copied from the OM-3 project:** flip the sign of every hue value.
- **A pack that contains copies of our old starter looks:** take those looks from the new starter pack.

## Tests (2026-12-29, `emulator-only`)
- `verify_film_sims_emu.mjs` and `verify_art_filter_emu.mjs` check the hue table the hook writes: pass.
- `testEntrypointMatrix`: every look check of `feature_caduceus` passes (art-mode, color-wheel, both). It then stopped because the base-curve build was
  missing (`--package-all` had not been run), not because of a failure.
- The v0.5.4-test2 option set built with and without the fix: only the hue constant (2 bytes) and one place in the Section 1 extension (7 bytes, taken to be
  the self-test's checksum of that code) differ.
- Not run: the full regression and a `--release` build. Both are due with the next combined image.
