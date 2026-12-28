# Prepared for upstream: wide colour mix and per-look Noise Filter

**Do not open anything upstream before v0.5.2 is released.** Jesper reads the text first.

- `0002-wide-mix-noise-filter.patch`: against `cakelesscoder/caduceus-ep7` @ `50d4fb6` (v0.38.1). Checked there with
  `npm test` (204 passed, 4 skipped) and `npm run build`. Not checked on a camera.
- `issue.md`, `pull_request.md`: the texts.

The older `../0001-add-em10iv-target.patch` is superseded: upstream merged the E-M10 IV target (#96, #111).

Before opening: re-apply on current upstream, confirm the v0.5.2 release is built with `--mix-scale`, and replace
"v0.5.2" if the release number changes.
