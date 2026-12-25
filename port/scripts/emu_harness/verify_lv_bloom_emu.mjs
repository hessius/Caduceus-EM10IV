#!/usr/bin/env node
/**
 * om-emu verifier for feature_lv_bloom (#166, port/docs/lv_bloom_jitter.md): live-view Bloom preview at the stock Soft
 * Focus rate, and the option that turns the preview off. All results emulator-only: om-emu has no image pipeline, so
 * this proves the frame-rate decision, not the look of the live view.
 *
 * Runs the whole stock per-frame function frame_skip_decide (0x60318674) on a prepared record, frame after frame, and reads the
 * rate it stores (0x626693bc). Slot 0/1/4 = Pop Art I / Pop Art II / Pale & Light II (stock 60 fps), looks: plain / Bloom / plain.
 *   1. stock image: Pop Art 60, Soft Focus 30, Pop Art + Add Effect Soft Focus 30.
 *   2. option on: Bloom look 30, Glow Off 60, Bloom 30, Clarity 60; each change is picked up on the next frame and then
 *      the rate is NOT recomputed again; everything else (plain look, rec+276 mode, no LOOKS.BIN) equals stock.
 *   3. option off: rate always as stock, and hl_wl does not add the Soft Focus pass in live view (photo jobs keep it).
 *   4. the state byte 0x62669395 is not written by the stock image while the camera UI is used.
 * E140_EDITS / E140_EDITS_OFF: use given edits.json instead of building.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-lvbloom-'));
const tp = (n) => path.join(TMP, n);
const CARD_MJS = omEmu('emu/bin/card.mjs');
const DECIDE = 0x60318674, RATE = 0x626693bc, LAST = 0x62669395, PREV = 0x62668f58, REC_IDX = 0xa27310a0, RECS = 0xa27310ec;
const WORKLIST = 0x60362441, PROP_HAL = 0xdd71;
const LV_SF = [0x6036b00d, 0x6036ae94];

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  assert.equal(r.status, 0, `${cmd}: ${r.stdout}\n${r.stderr}`);
}
function build(name, extra) {
  const out = tp(name);
  run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux'] + ${JSON.stringify(extra)}, version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(out)}, 'w'))`]);
  return out;
}
const ON = process.env.E140_EDITS || build('on.json', ['feature_movie_rate', 'feature_movie_still_fx', 'feature_lv_bloom']);
const OFF = process.env.E140_EDITS_OFF || build('off.json', ['feature_movie_rate', 'feature_movie_still_fx']);

const base = tp('base.bin'), card = tp('card.bin'), looks = tp('looks.bin');
run('node', [CARD_MJS, 'new', base, '--model', 'E140', '--force']);
fs.copyFileSync(base, card);
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = [dict(DIAGNOSTIC_LOOKS[0], grain=0, effect_id=0, effect_strength=0, bloom_tint=0) for _ in range(6)]
looks[1].update(effect_id=1, effect_strength=4)
open(${JSON.stringify(looks)}, 'wb').write(build_looks_bin(looks, force_v4=True))`]);
run('node', [CARD_MJS, 'put', card, looks, 'EM10MOD/LOOKS.BIN']);

function helpers(s) {
  const rd = (a, n) => { const r = s.input({ type: 'debug', op: 'read', addr: a, size: n }); assert.equal(r.debug?.ok, true); return Buffer.from(r.debug.hex, 'hex'); };
  let prev = null;   // PREV holds the record of the last frame, as on the camera (stock change check 0x6031a666)
  const h = {
    rd,
    poke(a, v) {
      const r = s.input({ type: 'debug', op: 'call', fn: 0x60328c17, frame: [0, 0], regs: { a0: 'scratch' }, scratch: 64, mem: [[a, Buffer.from([v & 255, v >> 8]).toString('hex')]] });
      assert.equal(r.debug?.ok, true, JSON.stringify(r.debug)); assert.equal(rd(a, 2).readUInt16LE(0), v);
    },
    glow(v) {
      const r = s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: PROP_HAL, d1: 3, a0: 0, a1: v } });
      assert.equal(r.debug?.end, 'return');
    },
    // n frames of the stock decision function on the same record; returns the stored rate after the last one
    frames(n, { pm = 100, eff = 0, mode = 0, movie = 0, mark = null } = {}) {
      const rec = Buffer.alloc(984);
      rec[294] = pm; rec[296] = eff; rec[276] = mode; rec.writeUInt32LE(movie, 176); rec.writeUInt32LE(movie, 812); rec[882] = 8; rec[826] = 30;
      rec.writeUInt16LE(60, 184);
      const at = (RECS + rd(REC_IDX, 2).readUInt16LE(0) * 984) >>> 0;
      for (let i = 0; i < n; i++) {
        const mem = [[at, rec.toString('hex')], [PREV, (prev || rec).toString('hex')]];
        prev = rec;
        if (mark !== null && i === n - 1) mem.push([RATE, Buffer.from([mark & 255, mark >> 8]).toString('hex')]);
        const r = s.input({ type: 'debug', op: 'call', fn: DECIDE, frame: [0xf0, 52], limit: 2000000, scratch: 0x100,
          regs: { a0: 'scratch', d0: 0, d1: 1, d2: 0x22222222, d3: 0x33333333, a2: 0x44444444, a3: 0x55555555 }, mem });
        assert.equal(r.debug?.end, 'return', `frame_skip_decide: ${JSON.stringify(r.debug)}`);
        assert.deepEqual(['d2', 'd3', 'a2', 'a3'].map((k) => parseInt(r.debug.regs[k], 16) >>> 0), [0x22222222, 0x33333333, 0x44444444, 0x55555555]);
      }
      return rd(RATE, 2).readUInt16LE(0);
    },
    worklist(jobType, jobClass) {
      const job = Buffer.alloc(15520);
      job.writeUInt16LE(jobType, 20); job.writeUInt32LE(2, 11308); job[11341] = jobClass;
      const r = s.input({ type: 'debug', op: 'call', fn: WORKLIST, frame: [0xb0, 16], limit: 400000, regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', job.toString('hex')]], read: [['scratch+16', 4], ['scratch+10984', 120]], scratch: 16384 });
      assert.equal(r.debug?.end, 'return');
      const e = Buffer.from(r.debug.reads[1].hex, 'hex');
      return { flags: Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0), sf: Array.from({ length: 10 }, (_, i) => e.readUInt32LE(i * 12)).some((x) => LV_SF.includes(x)) };
    },
    toSlot(n) {
      for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(t).ok, true);
      for (let i = 0; i <= n; i++) for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true);
    },
  };
  return h;
}
async function session(patch, cardFile, fn) {
  const s = await openSession({ model: 'E140', patch, card: cardFile, say: () => {} });
  try { await fn(helpers(s), s); } finally { s.close(); }
}
const MATRIX = [{ pm: 100 }, { pm: 101 }, { pm: 102 }, { pm: 104 }, { pm: 120 }, { pm: 100, eff: 1 }, { pm: 100, mode: 1 }, { pm: 101, mode: 1 }, { pm: 2 }, { pm: 9 }, { pm: 100, movie: 1 }];

// 1 + 4. stock
const stock = {};
await session([], base, async (h, s) => {
  const b0 = h.rd(LAST, 1)[0];
  const probe = s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: PROP_HAL, d1: 3, a0: 0, a1: 0 }, mem: [[LAST, 'a5']] });
  assert.equal(probe.debug?.ok, true);
  h.toSlot(1);
  h.frames(3, { pm: 100 }); h.frames(3, { pm: 101 });
  assert.equal(h.rd(LAST, 1)[0], 0xa5, 'stock code wrote the state byte');
  for (const m of MATRIX) stock[JSON.stringify(m)] = h.frames(2, m);
  assert.equal(stock['{"pm":100}'], 60); assert.equal(stock['{"pm":101}'], 30); assert.equal(stock['{"pm":100,"eff":1}'], 30);
  console.log(`[PASS] stock: Pop Art 60 fps, Soft Focus 30, Pop Art + Add Effect Soft Focus 30; state byte untouched (was ${b0})`);
});

// 2. option on
await session([ON], card, async (h) => {
  h.toSlot(1);   // slot 1: Bloom look
  h.glow(0);
  assert.equal(h.frames(2, { pm: 100 }), 30, 'Bloom look must run at the Soft Focus rate');
  assert.ok(h.worklist(0x30, 8).sf, 'preview pass present');
  for (const [glow, want, name] of [[1, 60, 'Off'], [2, 30, 'Bloom'], [4, 60, 'Clarity'], [3, 30, 'Bloom+'], [0, 30, 'Look (Bloom)']]) {
    h.glow(glow);
    assert.equal(h.frames(1), want, `Glow ${name}: rate not updated on the next frame`);
    assert.equal(h.frames(1, { mark: 77 }), 77, `Glow ${name}: rate recomputed again although nothing changed`);
    h.poke(RATE, want);
    assert.equal(h.worklist(0x30, 8).sf, want === 30, `Glow ${name}: pass and rate disagree`);
  }
  // a changed stock Add Effect or slot rate must not matter for the pass, which always costs the same
  assert.equal(h.frames(2, { pm: 100, eff: 1 }), 30);
  // other modes: as stock
  for (const m of [{ pm: 100, mode: 1 }, { pm: 101, mode: 1 }, { pm: 2 }, { pm: 9 }]) assert.equal(h.frames(2, m), stock[JSON.stringify(m)], JSON.stringify(m));
  h.glow(1);
  for (const m of MATRIX) if (!m.movie) assert.equal(h.frames(2, m), stock[JSON.stringify(m)], `Glow Off ${JSON.stringify(m)}`);
  console.log('[PASS] option on: Bloom 30 fps, Glow Off / Clarity stock 60; follows the Glow row on the next frame, no repeated recompute');
});
await session([ON], base, async (h) => {
  h.toSlot(1); h.glow(2);
  for (const m of MATRIX) assert.equal(h.frames(2, m), stock[JSON.stringify(m)], `no LOOKS.BIN ${JSON.stringify(m)}`);
  console.log('[PASS] option on, no LOOKS.BIN: every rate as stock');
});

// 3. option off
await session([OFF], card, async (h) => {
  h.toSlot(1);
  for (const glow of [0, 2, 3]) {
    h.glow(glow);
    for (const m of MATRIX) if (!m.movie) assert.equal(h.frames(2, m), stock[JSON.stringify(m)], `off, Glow ${glow} ${JSON.stringify(m)}`);
    assert.deepEqual(h.worklist(0x30, 8), { flags: 0, sf: false }, 'option off: live view must not run the Soft Focus pass');
    assert.equal(h.worklist(0x1000, 0).flags, 0x80, 'option off: photos keep Bloom');
  }
  console.log('[PASS] option off: no Bloom pass in live view, stock rates, photos keep Bloom');
});
console.log('verify_lv_bloom_emu: PASS (emulator-only)');
