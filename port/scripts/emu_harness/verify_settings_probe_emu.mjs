#!/usr/bin/env node
/**
 * Settings memory camera probe (#198, --settings-probe). Emulator-only.
 * Usage: OM_EMU_DIR=<om-emu> node verify_settings_probe_emu.mjs PROBE_edits.json PLAIN_edits.json
 * PLAIN is the same build without the probe: both runs must leave the same camera settings.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const OM = process.env.OM_EMU_DIR;
assert.ok(OM, 'set OM_EMU_DIR');
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const [PROBE, PLAIN] = process.argv.slice(2).map((p) => path.resolve(p));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-setp-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const f = (n) => path.join(TMP, n);
fs.writeFileSync(f('empty'), '');
const M = 0x624ea400, BLK = 0x30000, LEN = 4096, ITEMS = 0x24400;

/* A new session on the same card and settings file is a new power-on: after om-emu's own restart our looks loader does not run. */
async function open(edits, name) {
  const card = f(`${name}.card`), nvram = f(`${name}.nv`), fresh = !fs.existsSync(card);
  if (fresh) execFileSync('node', [path.join(OM, 'emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  if (fresh) execFileSync('node', [path.join(OM, 'emu/bin/card.mjs'), 'put', card, f('empty'), 'EM10MOD/DEBUG.TXT']);
  const s = await openSession({ model: 'E140', patch: [edits], card, nvram, say: () => {} });
  const c = { s, nvram };
  c.step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  c.read = (a, n) => Buffer.from(c.step(`read:0x${(a >>> 0).toString(16)}:${n}`).hex, 'hex');
  c.word = (a) => c.read(a, 4).readUInt32LE(0);
  c.DL = () => c.word(0xa1b00000 + (c.read(0x622ca682, 2).readUInt16LE(0) << 7) + 32);
  c.events = () => {
    const dl = c.DL(), out = [];
    for (let i = 0, n = c.word(dl + 4); i < n; i++) {
      const b = c.read(dl + 256 + 16 * (i & 255), 16);
      if ([12, 13].includes(b[8] & 15)) out.push([b[8] & 15, b.readUInt16LE(10), b.readUInt32LE(12)]);
    }
    return out;
  };
  c.use = (extra = []) => {
    c.step('wait:3000'); c.step('s1'); c.step('wait:1000');
    c.step('write:0x6005fc14=df0004');        // emulator RAM only: stock divides by an ADC channel om-emu lacks
    c.step('write:0xa2715d1e=01');            // stock keeps 1 outside an exposure, om-emu leaves it 0
    for (const t of extra) c.step(t);
    for (let i = 0; i < 4; i++) c.step('wait:5000');
  };
  c.off = () => { c.step('power:off'); return Buffer.from(JSON.parse(fs.readFileSync(nvram, 'utf8')).M, 'base64'); };
  return c;
}
const sum = (m) => { let s = 0; for (let i = 0; i < m.length; i += 2) s = (s + m.readUInt16LE(i)) & 0xffff; return s; };
const good = (m, n) => {
  if (m.readUInt32LE(BLK) !== 0x42505343 || m.readUInt32LE(BLK + 4) !== n) return false;
  let v = n; for (let i = 8; i < LEN; i += 4) { v = (v + 0x9e3779b1) >>> 0; if (m.readUInt32LE(BLK + i) !== v) return false; }
  return true;
};
const CHANGES = ['main_dial:+3', 'menu', 'wait:500', 'menu', 'wait:500'];

let c = await open(PROBE, 'probe'); const images = [];
for (let run = 1; run <= 3; run++) {
  c.use(run === 2 ? CHANGES : []);
  const ev = c.events();
  assert.equal(ev.length, 2, JSON.stringify(ev));
  assert.deepEqual(ev[0], [12, run > 1 ? 1 : 0, run - 1], `start ${run}: ${JSON.stringify(ev)}`);
  assert.deepEqual(ev[1].slice(0, 2), [13, 0]);
  const m = c.off(); images.push(m);
  assert.equal(sum(m), 0); assert.ok(good(m, run), `start ${run}: block in the saved image`);
  console.log(`[PASS] start ${run}: status ${ev[0][1]}, counted ${ev[0][2]}, saved whole, image sum 0`);
  c.s.close(); c = await open(PROBE, 'probe');
}
// one wrong word: reported as damaged, counting starts again
c.step(`write:0x${(M + BLK + 0x800).toString(16)}=5a5a5a5a`);
c.use();
assert.deepEqual(c.events()[0], [12, 2, 3]);
const out = f('log.txt'); c.step(`card-get:EM10MOD\\CADLOG.TXT=${out}`);
const txt = fs.readFileSync(out, 'latin1');
assert.match(txt, /SETMEM  a 0002 b 00000003/); assert.match(txt, /SETROOM a 0000 b [0-9a-f]{8}/);
assert.ok(good(c.off(), 1));
console.log('[PASS] damaged block reported and written anew; log text:\n' + txt.split('\r\n').filter((l) => /SETMEM  a|SETROOM a/.test(l)).join('\n'));
c.s.close();

// a save that started since the last tick holds the write back
const h = await open(PROBE, 'busy');
const state = () => (h.read(0x622ca682, 2).readUInt16LE(0) && h.DL() > 1 ? h.read(h.DL() + 56, 1)[0] : 0);
for (let i = 0; i < 100 && state() === 0; i++) { if (i === 30) h.step('s1'); h.step('wait:100'); }
assert.equal(state(), 1);
const n = h.word(M + 4), hex = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b.toString('hex'); };
h.step(`write:0x${(M + 4).toString(16)}=${hex(n + 1)}`); h.step('wait:1000');
assert.equal(state(), 1); assert.equal(h.word(M + BLK), 0);
h.step('wait:2500'); assert.equal(h.word(M + BLK), 0x42505343);
console.log('[PASS] no write in the tick after a save started, written later');
h.s.close();

let p = await open(PLAIN, 'plain');
for (let run = 1; run <= 3; run++) {
  p.use(run === 2 ? CHANGES : []);
  const m = p.off(), diff = [];
  for (let i = 8; i < ITEMS; i++) if (m[i] !== images[run - 1][i]) diff.push(i.toString(16));
  assert.deepEqual(diff, [], `start ${run}: camera settings differ`);
  p.s.close(); p = await open(PLAIN, 'plain');
}
p.s.close();
console.log('[PASS] the camera\'s own settings are the same with and without the probe, 3 starts');
