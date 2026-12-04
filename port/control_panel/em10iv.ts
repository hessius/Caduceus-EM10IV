// Olympus OM-D E-M10 Mark IV (E140 v1.1) with Caduceus for EM10IV.
// Exports the shared EP7B v3/v4 container as EM10MOD/LOOKS.BIN; the E-M10 IV firmware
// reads it from the card root. One format, one panel, one set of pk1_ share codes.
//
// Drop-in target for upstream caduceus-ep7/webapp/src/targets/em10iv.ts (see README.md).
// Applied by the firmware (v0.1.0): 12-sector HSL, v4 colour matrix, Blacks/Whites tone.
// Ignored by the firmware (kept in the file for other bodies): base curve, H/M/S, glow,
// halation, clarity, vignette, grain, art effect, monochrome, lens correction.
import { encodeLooksBin, validateLook } from '../format';
import type { Look } from '../pack';
import type { Target } from './types';

export const EM10IV = {
  short: 'E-M10 IV',
  hl: 7,               // canonical hue/light range (-7..7); firmware accepts the file's wider -15..15
  sat: 5,
  wb: 7,
  mono: false,         // monochrome looks are not applied by the v0.1.0 firmware
  tints: false,
  lensCorrection: false,
  arts: ['off'] as Look['art_effect'][],
  settings: false,
  lookNr: false,
  lookHw: true,        // v4 matrix / curve fields travel in the file
  halo: false,
};

export const em10iv: Target = {
  id: 'em10iv-caduceus',
  label: 'Olympus OM-D E-M10 IV (Caduceus)',
  status: 'ready',
  doc: 'https://github.com/hessius/Caduceus-EM10IV/blob/main/docs/LOOKS.md',
  note:
    'EM10MOD/LOOKS.BIN for the ART Filter (31 slots) or Color Creator (30 slots) UX, shared Caduceus v3/v4 format. ' +
    'The current firmware applies 12-sector HSL, the v4 colour matrix and Blacks/Whites tone; base curve, H/M/S, ' +
    'glow/halation, clarity, vignette, grain, art effects and monochrome are kept in the file but not applied.',
  supports(look) {
    if (look.kind === 'mono') return 'Monochrome looks are not applied by the E-M10 IV v0.1.0 firmware';
    const problems = validateLook(look);
    return problems.length ? problems[0].message : true;
  },
  export: (pack) => [{ name: 'EM10MOD/LOOKS.BIN', data: encodeLooksBin(pack) }],
};
