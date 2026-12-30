#!/usr/bin/env node
// Run CARDDIR/EM10MOD/PLAY.TXT in om-emu with a --play build and copy PLAY.TXT / RESULT.TXT back (camtest.py emu).
// emulator-only. usage: camtest_emu.mjs EDITS.json CARDDIR
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { omEmu } from './emu_harness/om_emu.mjs';
import { openSession } from './emu_harness/e140_session.mjs';

const [edits, dir] = process.argv.slice(2);
const mod = path.join(dir, 'EM10MOD'), img = path.join(dir, 'emu.card');
const card = (...a) => {
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), ...a], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`card ${a[0]}: ${r.stderr.slice(-500)}`);
};
card('new', img, '--model', 'E140', '--force');
card('put', img, path.join(mod, 'PLAY.TXT'), 'EM10MOD/PLAY.TXT');
const s = await openSession({ model: 'E140', patch: [edits], card: img, say: () => {} });
const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
const done = () => {
  const q = Buffer.from(step('read:0xa27948ec:4').hex, 'hex').readUInt32LE(0);
  return q ? parseInt(step(`read:0x${q.toString(16)}:1`).hex, 16) : 0;
};
for (const t of ['wait:500', 's1', 'wait:400', 's1:up', 'wait:600']) step(t);   // the first event starts the player
for (let i = 0; i < 180 && !done(); i++) step('wait:1000');
for (const t of ['wait:500', 'info', 'wait:1500']) step(t);                     // the next event writes RESULT.TXT
for (const name of ['PLAY.TXT', 'RESULT.TXT']) {
  const out = path.join(mod, name);
  fs.rmSync(out, { force: true });
  s.step(`card-get:EM10MOD\\${name}=${out}`);
}
s.close();
