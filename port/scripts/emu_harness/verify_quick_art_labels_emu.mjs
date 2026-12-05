#!/usr/bin/env node
/** Verify quick-menu kind-1/2 ART labels in the new feature_caduceus build. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const EDITS = process.env.E140_EDITS || '/tmp/e140_quick_labels.json';
const CARD = '/tmp/e140_quick_card.bin';
const BASE = '/tmp/e140_test_card.bin';
const LOOKS = '/tmp/e140_looks_fixtures/valid_v4.bin';
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));

if (!fs.existsSync(EDITS)) {
  const b = spawnSync('python3', ['port/scripts/build_em10iv.py', '--film-entry', 'both', '--emit-edits', EDITS], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(b.status, 0, `build failed: ${b.stderr}`);
}
assert.ok(fs.existsSync(BASE) && fs.existsSync(LOOKS), 'missing test card or LOOKS fixture');
fs.copyFileSync(BASE, CARD);
const put = spawnSync('node', [path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs'), 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
assert.equal(put.status, 0, put.stderr);

function decode(buf) {
  const kind = buf.readUInt16LE(0);
  let text = '';
  for (let o = 8; o < 40; o += 2) { const c = buf.readUInt16LE(o); if (!c) break; text += String.fromCharCode(c); }
  return { kind, text };
}

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
try {
  await s.step('wait:1400');
  const call = (kind, id) => {
    const src = Buffer.alloc(8);
    src.writeUInt16LE(kind, 0); src.writeUInt16LE(id, 2); src.writeUInt32LE(0x61148f04, 4);
    const r = s.input({
      type: 'debug', op: 'call', fn: Number(CFG.services.label_from_src), frame: [0xb0, 20],
      regs: { d0: 'scratch+0x200', a0: 'scratch+0x100', a1: 'scratch+0x180' },
      mem: [['scratch+0x180', src.toString('hex')], ['scratch+0x200', '00'.repeat(76)]],
      read: [['scratch+0x200', 76]], scratch: 0x400,
    });
    assert.equal(r.debug?.ok, true, r.debug?.error?.message);
    return decode(Buffer.from(r.debug.reads[0].hex, 'hex'));
  };
  const k1 = call(1, 0x0a75);
  assert.equal(k1.kind, 5, `kind=1 kind got ${k1.kind}`);
  assert.equal(k1.text, 'Portra Warm', `kind=1 text got ${JSON.stringify(k1.text)}`);
  const k2 = call(2, 0x0a76);
  assert.equal(k2.kind, 5, `kind=2 kind got ${k2.kind}`);
  const other = call(1, 0x1234);
  assert.equal(other.kind, 1, `unknown kind=1 id got kind ${other.kind}`);
  console.log('QUICK ART LABELS PASS: kind1/kind2 rewrite, unknown id stock');
} finally { try { s.close(); } catch {} }
