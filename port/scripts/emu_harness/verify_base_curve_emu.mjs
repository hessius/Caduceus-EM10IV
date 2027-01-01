#!/usr/bin/env node
/**
 * Direct emulator verifier for feature_base_curve (#37).
 *
 * Calls the real gamma-stage function that contains the 0x603bbdd0 hook,
 * stops immediately after the hook at 0x603bbdd5, and reads the caller's
 * R/G/B pointer slots. With an active Color Creator look whose v4 curve byte
 * is 5 (pop), all three pointers must become 0x604ef9a8.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_base_curve/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_bc_card.bin');
const LOOKS = tp('e140_bc_looks.bin');
const CTX = 0x62291b20;

function makeLooks(curve) {
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(4):
    l = dict(DIAGNOSTIC_LOOKS[i])
    l['name'] = f'BC{i}'
    l['curve'] = ${JSON.stringify(curve)} if i == 0 else 'standard'
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `fixture generation failed: ${r.stderr}`);
}

if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}; run build_em10iv.py --package-all first`);
assert.ok(fs.existsSync(BASE_CARD), `missing ${BASE_CARD}`);
fs.copyFileSync(BASE_CARD, CARD);

async function caseCurve(name, curve, expected) {
  makeLooks(curve);
  const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
  assert.equal(put.status, 0, put.stderr);
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok',
      'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(t).ok, true, `${name}: nav step ${t}`);
    }
    assert.equal(s.step('setting:111').setting.value, 21, `${name}: expected Color Creator`);
    const ctx = Buffer.alloc(0x100);
    ctx.writeUInt32LE(CTX, 4);
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603bbdb6, frame: [0xf0, 80], stops: [0x603bbdd5],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', ctx.toString('hex')]], scratch: 0x200,
    });
    assert.equal(r.debug?.end, 'stop', `${name}: did not stop after the gamma hook`);
    const sp = parseInt(r.debug.regs.sp, 16);
    const rd = s.step(`read:${sp + 68}:12`);
    assert.equal(rd.ok, true, `${name}: stack read failed`);
    const vals = [0, 4, 8].map((o) => Buffer.from(rd.hex, 'hex').readUInt32LE(o));
    assert.deepEqual(vals, [expected, expected, expected], `${name}: R/G/B pointers`);
    console.log(`  [PASS] ${name}: curve ${curve} -> ${expected.toString(16)} on all three pointers`);
  } finally {
    try { s.close(); } catch {}
  }
}

await caseCurve('pop', 'pop', 0x604ef9a8);
await caseCurve('pale', 'pale', 0x604f53a8);
console.log('BASE_CURVE VERIFY PASS (emulator-only)');
