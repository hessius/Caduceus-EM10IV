> **Superseded (2026-12):** this target was merged upstream as cakelesscoder/caduceus-ep7#96 and #111. Kept for history; use the upstream panel.

# Control Panel integration — E-M10 IV (`E140`)

> **Validated** against upstream `1bda928` (v0.36.1): patch applies cleanly, E-M10 IV target tests 3/3,
> registry tests 7/7, `npm run build` PASS. See [`VALIDATION.md`](VALIDATION.md).

The shared [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/) already writes the canonical
`EP7B` v3/v4 `LOOKS.BIN` that this port reads. Upstream has a placeholder for the E-M10 IV:

```ts
// refs/caduceus-ep7/webapp/src/targets/index.ts
soon('em10iv-caduceus', 'Olympus E-M10 IV (Caduceus port)', 'PORT_EM10IV.md'),
```

This directory holds a **drop-in target + test** to turn that placeholder into a real export target. It does
not fork the panel or the format.

- `em10iv.ts` → `webapp/src/targets/em10iv.ts`
- `em10iv.test.ts` → `webapp/tests/em10iv-target.test.ts`
- `0001-add-em10iv-target.patch` → applies the above at the upstream repo root (`webapp/...`)

> Until the upstream PR lands, use the existing **E-P7** export and rename the folder:
> `EP7MOD/LOOKS.BIN` → `EM10MOD/LOOKS.BIN`. The file bytes are identical; the E-M10 IV firmware only reads
> `EM10MOD/`.

## 1. Add the camera profile

`webapp/src/cameras.ts`:

```diff
-import { OM3, OM3_ARTS } from './om3';
+import { OM3, OM3_ARTS } from './om3';
+import { EM10IV } from './targets/em10iv';
 import type { Look } from './pack';

-export type Cam = 'ep7' | 'om3';
+export type Cam = 'ep7' | 'om3' | 'em10iv';
```

Add one entry to `CAMERAS`:

```ts
em10iv: { ...EM10IV },
```

## 2. Register the target

`webapp/src/targets/index.ts`:

```diff
 import { ep7 } from './ep7';
+import { em10iv } from './em10iv';
 import { om3 } from './om3';
 import { recipe } from './recipe';
@@
   ep7,
   om3,
+  em10iv,
   recipe,
-  soon('em10iv-caduceus', 'Olympus E-M10 IV (Caduceus port)', 'PORT_EM10IV.md'),
   soon('canon-pf2', 'Canon (Picture Style .PF2)', 'PORT_CANON_1100D.md'),
 ];
```

## 3. Update the registry test

`webapp/tests/targets.test.ts` currently expects E-M10 IV to be a `soon` target:

```diff
-    expect(TARGETS.filter((t) => t.status === 'ready').map((t) => t.id)).toEqual(['ep7-caduceus', 'om3-caduceus', 'recipe-card']);
+    expect(TARGETS.filter((t) => t.status === 'ready').map((t) => t.id)).toEqual(['ep7-caduceus', 'om3-caduceus', 'em10iv-caduceus', 'recipe-card']);
     const soon = TARGETS.filter((t) => t.status === 'soon');
-    expect(soon.map((t) => t.doc!.split('/').pop())).toEqual(['PORT_EM10IV.md', 'PORT_CANON_1100D.md']);
+    expect(soon.map((t) => t.doc!.split('/').pop())).toEqual(['PORT_CANON_1100D.md']);
```

## 4. Verify

```bash
cd webapp
npm ci
npm test          # incl. em10iv-target.test.ts
npm run build
```

The test checks that the target is selectable, exports exactly `EM10MOD/LOOKS.BIN`, matches
`encodeLooksBin(pack)` byte-for-byte, round-trips through `decodeLooksBin`, and reports invalid looks.

## 5. Upstream PR

Open a PR against [`cakelesscoder/caduceus-ep7`](https://github.com/cakelesscoder/caduceus-ep7) with:

- the new `src/targets/em10iv.ts`,
- the `cameras.ts` / `targets/index.ts` edits,
- `tests/em10iv-target.test.ts`,
- a one-line `docs/BODIES.md` update linking to `hessius/Caduceus-EM10IV`.

Keep the E-P7 profile and format untouched; the E-M10 IV differences live only in this profile/target.

## What the firmware applies

| Field | E-M10 IV `v0.1.0` |
|---|---|
| 12-sector Hue / Lightness / Saturation | yes |
| Blacks / Whites tone | yes |
| v4 colour matrix | yes |
| Base curve | no (stock curve) |
| Highlights / Midtones / Shadows | no (camera-native controls still work) |
| Glow / halation / clarity / vignette | no |
| Grain / art effect | no |
| Monochrome | no |
| Lens correction | no |

The target keeps unsupported fields in the shared file so the same look still exports correctly for other
bodies; the firmware ignores them.
