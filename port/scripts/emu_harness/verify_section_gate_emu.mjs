#!/usr/bin/env node
/**
 * Verify the section-load gates (#114, port/scripts/section_gate.py) in om-emu (emulator-only).
 *
 * The camera copies sections 1..9 one by one at boot and marks each READY (0xa272e470) only after its
 * constructors ran. om-emu reports COPIED (0xa272e474) = 0x1ff but READY = 1 (e140_session.mjs sets bit 8).
 * We simulate the boot window by clearing READY bit 8 with COPIED still 0x1ff and check that a hooked
 * stock path then runs stock code only:
 *  - all ready:   split look -> gamma stage picks the split RAM buffers (feature active)
 *  - bit 8 clear:  same look  -> stock curve (gate took the stock path), no crash; S1/S2 pass
 *  - bit 8 again:  feature active again
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = process.env.E140_EDITS;
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_gate_card.bin');
const LOOKS = tp('e140_gate_looks.bin');
const COPIED = 0xa272e474;
const READY = 0xa272e470;
const RAM = [0x61227010, 0x61227210, 0x61227410];
const STD = 0x604ef3a8;

if (!EDITS || !fs.existsSync(EDITS)) throw new Error(`set E140_EDITS to a gated full-ux edits.json (got ${EDITS})`);
if (!fs.existsSync(BASE_CARD)) {
  const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
}
fs.copyFileSync(BASE_CARD, CARD);
const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(4):
    l = dict(DIAGNOSTIC_LOOKS[i]); l['name'] = f'G{i}'
    if i == 0:
        l['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 1, 'hl': 5}; l['curve'] = 'standard'
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
let r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
assert.equal(r.status, 0, r.stderr);
r = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
assert.equal(r.status, 0, r.stderr);

function read(s, addr, len) {
  const q = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(q.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)}`);
  return Buffer.from(q.debug.hex, 'hex');
}
function gammaPtrs(s) {
  const ctx = Buffer.alloc(0x100);
  ctx.writeUInt32LE(0x62291b20, 4);
  const q = s.input({
    type: 'debug', op: 'call', fn: 0x603bbdb6, frame: [0xf0, 80], stops: [0x603bbdd5],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', ctx.toString('hex')]], scratch: 0x200,
  });
  assert.equal(q.debug?.end, 'stop', `gamma stage did not stop: ${JSON.stringify(q.debug?.error)}`);
  const p = read(s, parseInt(q.debug.regs.sp, 16) + 68, 12);
  return [0, 4, 8].map((o) => p.readUInt32LE(o));
}

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
try {
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `nav ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21, 'Color Creator selected');
  assert.equal(read(s, COPIED, 4).readUInt32LE(0) & 0x1ff, 0x1ff, 'om-emu reports every section copied');

  assert.deepEqual(gammaPtrs(s), RAM, 'all sections copied: split look uses the split buffers');
  console.log('  [PASS] READY bit 8 set: gate passes through to gm_hook (split active)');

  assert.equal(s.step('write:0xa272e471=00').ok, true);
  assert.equal(read(s, READY, 4).readUInt32LE(0) & 0x100, 0, 'READY bit 8 clear');
  assert.equal(read(s, COPIED, 4).readUInt32LE(0) & 0x1ff, 0x1ff, 'COPIED still complete');
  assert.deepEqual(gammaPtrs(s), [STD, STD, STD], 'section 9 not ready: gate must take the stock path');
  console.log('  [PASS] READY bit 8 clear: gate runs the displaced stock call (stock curve), no crash');
  for (const t of ['s1', 'wait:500', 's2', 'wait:1500']) assert.equal(s.step(t).ok, true, `gated capture ${t}`);
  console.log('  [PASS] READY bit 8 clear: S1/S2 capture through the gated grain/halation/gamma stock paths');

  assert.equal(s.step('write:0xa272e471=01').ok, true);
  assert.deepEqual(gammaPtrs(s), RAM, 'section 9 ready again: feature active');
  console.log('  [PASS] READY bit 8 set again: feature active');
} finally {
  try { s.close(); } catch {}
}
console.log('verify_section_gate_emu: PASS');
