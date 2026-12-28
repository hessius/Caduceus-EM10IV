// Where om-emu is: $OM_EMU_DIR, else refs/om-emu, else a checkout next to this repo (../om-emu or ../om-emu-main).
// Read-only for the tests: nothing is written into the emulator's folder.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const PLACES = process.env.OM_EMU_DIR
  ? [path.resolve(process.env.OM_EMU_DIR)]
  : ['refs/om-emu', '../om-emu', '../om-emu-main'].map((p) => path.resolve(ROOT, p));

export const OM_EMU_DIR = PLACES.find((p) => fs.existsSync(path.join(p, 'emu/host/session.mjs')));
if (!OM_EMU_DIR) throw new Error(`om-emu not found in: ${PLACES.join(', ')} (set OM_EMU_DIR)`);

/** Path of a file in the om-emu checkout. */
export const omEmu = (rel) => path.join(OM_EMU_DIR, rel);
