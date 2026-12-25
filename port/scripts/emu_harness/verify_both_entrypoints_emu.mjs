#!/usr/bin/env node
/**
 * #36 combined-entry verifier: proves the ART path still works when the Color
 * Wheel entry point is also enabled in the same firmware.
 *
 * The full CC matrix is covered by verify_film_sims_emu.mjs against the same
 * build; this script covers the ART key-map / LV-mono hooks in `both` mode.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));
const EDITS = process.env.E140_EDITS || tp('e140_both.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_both_entry_card.bin');
const STOCK_LOOKS = tp('e140_looks_fixtures/valid_v4_12.bin');
const SPLIT_LOOKS = tp('e140_both_entry_split_looks.bin');

assert.ok(fs.existsSync(EDITS), `missing edits: ${EDITS}`);
const EDITS_SPEC = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
// Tier -1: when the build carries feature_gamma (full-ux `both`), also prove the
// split-tone stage renders in this combined entry-point build.
const HAS_GAMMA = (EDITS_SPEC.edits || []).some(
  (e) => String(e.addr || '').toLowerCase() === '0x61228000'
);
const LOOKS = HAS_GAMMA ? SPLIT_LOOKS : STOCK_LOOKS;
if (HAS_GAMMA) {
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(12):
    l = dict(DIAGNOSTIC_LOOKS[i % 4]); l['name'] = f'B{i}'
    if i == 0:
        l['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 1, 'hl': 5}
        l['curve'] = 'standard'
    looks.append(l)
open(${JSON.stringify(SPLIT_LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  assert.equal(spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' }).status, 0);
} else {
  assert.ok(fs.existsSync(LOOKS), `missing fixture: ${LOOKS}`);
}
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

  if (HAS_GAMMA) {
    // Tier -1 split tone must render in this combined (both) entry-point build.
    const readBuf = (addr, len) => {
      const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
      assert.equal(r.debug?.ok, true, `read 0x${addr.toString(16)} failed`);
      return Buffer.from(r.debug.hex, 'hex');
    };
    for (const t of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(t).ok, true, `split nav ${t}`);
    }
    const callG = () => {
      const CTX = 0x62291b20;
      const ctx = Buffer.alloc(0x100);
      ctx.writeUInt32LE(CTX, 4);
      return s.input({
        type: 'debug',
        op: 'call',
        fn: 0x603bbdb6,
        frame: [0xf0, 80],
        stops: [0x603bbdd5],
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', ctx.toString('hex')]],
        scratch: 0x200,
      });
    };
    const g = callG();
    assert.equal(g.debug?.end, 'stop', `gamma stage failed: ${JSON.stringify(g.debug)}`);
    const hdr = readBuf(0x61227000, 8);
    assert.equal(hdr.readUInt16LE(4), 0x5158, 'split word (Cyan+5 / Orange+5) in both-entry build');
    console.log('[PASS] both: split tone stage renders (0x5158) with Colour Wheel enabled');
  }

  const sum = s.close();
  assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
  console.log('[PASS] both: ART key map + LV mono hooks active while Color Wheel is also enabled');
} catch (e) {
  try { s.close(); } catch {}
  throw e;
} finally {
  try { fs.unlinkSync(CARD); } catch {}
}
