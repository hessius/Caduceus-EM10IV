#!/usr/bin/env node
/** Direct emulator verifier for feature_ir_swap (#39). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const EDITS = process.env.E140_EDITS || '/tmp/e140_both_ir.json';
if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}`);
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const wrap = (spec.edits || []).find((e) => e.addr === '0x6055b750');
const m = /ir_swap_matrix=(0x[0-9a-f]+)/.exec(wrap?.why || '');
const SWAP = m ? parseInt(m[1], 16) : 0;
assert.ok(SWAP, 'missing ir_swap_matrix address');

const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {} });
try {
  await s.step('wait:600');
  const m = Buffer.alloc(18);
  for (let i = 0; i < 9; i++) m.writeInt16LE(i + 1, i * 2);
  const r = s.input({
    type: 'debug', op: 'call', fn: SWAP, frame: [0xf0, 0],
    regs: { a0: 'scratch' }, mem: [['scratch', m.toString('hex')]], read: [['scratch', 18]], scratch: 0x100,
  });
  assert.equal(r.debug?.ok, true, r.debug?.error?.message);
  const out = Buffer.from(r.debug.reads[0].hex, 'hex');
  const got = Array.from({ length: 9 }, (_, i) => out.readInt16LE(i * 2));
  assert.deepEqual(got, [3, 2, 1, 6, 5, 4, 9, 8, 7]);
  console.log('IR swap verify PASS: 9 s16 columns 0/2 swapped per row');
} finally {
  try { s.close(); } catch {}
}
