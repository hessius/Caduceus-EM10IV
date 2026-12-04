#!/usr/bin/env node
/**
 * #36 combined-entry verifier: proves the ART path still works when the Color
 * Wheel entry point is also enabled in the same firmware.
 *
 * The full CC matrix is covered by verify_film_sims_emu.mjs against the same
 * build; this script covers the ART key-map / LV-mono hooks in `both` mode.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));
const EDITS = process.env.E140_EDITS || '/tmp/e140_both.json';
const BASE_CARD = '/tmp/e140_test_card.bin';
const CARD = '/tmp/e140_both_entry_card.bin';
const LOOKS = '/tmp/e140_looks_fixtures/valid_v4_12.bin';

assert.ok(fs.existsSync(EDITS), `missing edits: ${EDITS}`);
assert.ok(fs.existsSync(LOOKS), `missing fixture: ${LOOKS}`);
if (!fs.existsSync(BASE_CARD)) {
  const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}
fs.copyFileSync(BASE_CARD, CARD);
const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
assert.equal(put.status, 0, put.stderr);

function runEffectKeyMap(s, hwPm, variant = 1) {
  const inBuf = Buffer.alloc(8);
  inBuf.writeUInt16LE(hwPm, 0);
  inBuf[4] = variant;
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.effect_key_map),
    frame: [0x30, 8],
    regs: { a0: 'scratch', a1: 'scratch+0x10' },
    mem: [
      ['scratch', '00000000'],
      ['scratch+0x10', inBuf.toString('hex')],
    ],
    read: [['scratch', 4]],
    scratch: 64,
  });
  assert.equal(r.debug?.ok, true, `effect_key_map failed: ${JSON.stringify(r)}`);
  const out = Buffer.from(r.debug.reads[0].hex, 'hex');
  return { artFlag: out[0], sub: out[1], key: out.readUInt16LE(2) };
}

function runIsLvMono(s, hwPm, variant = 1) {
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.hooks.art_lv_mono.site),
    frame: [0x00, 0],
    regs: { d0: hwPm, d1: variant },
  });
  assert.equal(r.debug?.ok, true, `is_lv_mono failed: ${JSON.stringify(r)}`);
  return r.debug.regs.d0 & 0xff;
}

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
try {
  assert.equal(s.step('wait:1500').ok, true);
  assert.equal(s.step('s1').ok, true);

  // 12-look pack: Pop Art I (slot 0) and Grainy Film I (slot 6) are active.
  assert.deepEqual(runEffectKeyMap(s, 100, 1), { artFlag: 0, sub: 0, key: 2 });
  assert.deepEqual(runEffectKeyMap(s, 104, 1), { artFlag: 0, sub: 0, key: 2 });
  assert.equal(runIsLvMono(s, 104, 1), 0, 'Grainy Film I must clear the LV B&W flag');
  assert.equal(runIsLvMono(s, 104, 2), 0, 'Grainy Film II must clear the LV B&W flag');

  // A non-ART picture mode must stay on the stock effect-key-map path.
  assert.deepEqual(runEffectKeyMap(s, 2, 1), { artFlag: 0, sub: 0, key: 2 });
  assert.deepEqual(runEffectKeyMap(s, 9, 1), { artFlag: 0, sub: 0, key: 9 });

  const sum = s.close();
  assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
  console.log('[PASS] both: ART key map + LV mono hooks active while Color Wheel is also enabled');
} catch (e) {
  try { s.close(); } catch {}
  throw e;
} finally {
  try { fs.unlinkSync(CARD); } catch {}
}
