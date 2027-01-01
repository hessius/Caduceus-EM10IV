#!/usr/bin/env node
/**
 * om-emu verifier: stock per-filter settings must not switch off the film-sim still passes (rc7 camera report, #144).
 * All results emulator-only.
 *
 * Stock path, executed here: ART settings snapshot 0x60c661b1 -> capture params +24046/+24047/+24777 ->
 * flag converter 0x603f799e -> job+16 -> work-list dispatch 0x60362441. Two ways to a non-zero job+16 with a look active:
 *   A. a left-over stock Add Effect of the slot (+24777 = 1..9), which the ART rows hide;
 *   B. our own sliders: stock copies 0xDD61[i]/0xDD71[i] (Grain / Halation / Halo Color / Glow rows) into
 *      +24046/+24047 on Grainy Film and Dramatic Tone -> bit 0x200000.
 * With a look active, the still work list must be the same as with job+16 == 0.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_border/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const CARD = tp('e140_stockfx_card.bin');
const LOOKS = tp('e140_stockfx_looks.bin');

const SNAPSHOT = 0x60c661b1;
const FLAGS = 0x603f799e;
const DISPATCH = 0x60362441;
const SLOT = 6; // Grainy Film I (hw_pm 104, variation 1) = look 7 = Split Glow in the starter pack
const PM = 104;

const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const SF_WORD = Buffer.from(spec.edits.find((e) => (e.why || '').includes('hook SF final work-list word')).new, 'hex').readUInt32LE(0);

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
}
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
neutral = dict(DIAGNOSTIC_LOOKS[0], name='Neutral', effect_id=0, effect_strength=0, bloom_tint=0, grain=0)
glow = dict(neutral, name='SplitGlow', effect_id=1, effect_strength=4)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin([neutral] * 6 + [glow] + [neutral] * 4, force_v4=True))
`]);
run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN']);

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
let failed = 0;
const check = (label, fn) => {
  try { fn(); console.log(`[PASS] ${label}`); } catch (e) { failed++; console.log(`[FAIL] ${label}: ${e.message.split('\n')[0]}`); }
};
try {
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  const set = (sid, v) => step(`SET:${sid}=${v}`);
  const call = (o) => { const r = s.input({ type: 'debug', op: 'call', ...o }); assert.equal(r.debug?.end, 'return', JSON.stringify(r).slice(0, 300)); return r.debug; };
  const u32 = (h) => Buffer.from(h, 'hex').readUInt32LE(0);

  step('wait:1500');
  for (const t of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) step(t);
  for (let i = 0; i < SLOT; i++) for (const t of ['ok', 'down', 'ok']) step(t);
  step('menu');
  console.log(`slot ${SLOT}: sid 111 = ${step('setting:111').setting.value}`);

  // 0xF8A1 = current ART variation (runtime, the camera keeps 1..3 there; om-emu leaves 0). Grainy Film I = 1.
  const rd32 = (addr) => u32(s.input({ type: 'debug', op: 'read', addr, size: 4 }).debug.hex);
  const varPtr = rd32(0xa26ffa88 + (0xf8a1 >> 4) * 8 + 4);
  assert.equal(rd32(0xa26ffa88 + (0xf8a1 >> 4) * 8) & 0xffff, 0xf8a1, 'prop registry entry 0xF8A1');
  for (const i of [0, 1]) s.input({ type: 'debug', op: 'write', addr: varPtr + i, hex: '01' });
  const snapshot = (addEffect) => {
    const p = Buffer.alloc(24832);
    p[24045] = PM;
    const r = call({ fn: SNAPSHOT, frame: [0xf0, 40], regs: { a0: 'scratch', d0: 1, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', p.toString('hex')]], read: [['scratch+24046', 2], ['scratch+24776', 2]], scratch: 32768 });
    const [tone, fx] = r.reads.map((x) => Buffer.from(x.hex, 'hex'));
    p[24046] = tone[0]; p[24047] = tone[1]; p[24776] = fx[0]; p[24777] = addEffect ?? fx[1];
    return p;
  };
  const flagsOf = (p) => {
    // a0 -> object with the params pointer at +28; params follow at scratch+64
    const obj = Buffer.alloc(64);
    const r = call({ fn: FLAGS, frame: [0x30, 20], regs: { a0: 'scratch', a1: 'scratch+48', a2: 0, a3: 0 },
      mem: [['scratch', obj.toString('hex')], ['scratch+28', '=scratch+64'], ['scratch+64', p.toString('hex')]],
      read: [['scratch+48', 4]], scratch: 32768 });
    return u32(r.reads[0].hex);
  };
  const worklist = (flags, jobType = 0x1000) => {
    const job = Buffer.alloc(15520);
    job.writeUInt32LE(flags >>> 0, 16); job.writeUInt16LE(jobType, 20); job[23] = 1; job.writeUInt32LE(2, 11308);
    const r = call({ fn: DISPATCH, frame: [0xb0, 16], regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], read: [['scratch+16', 4], ['scratch+10984', 120], ['scratch+11314', 2]], scratch: 16384 });
    const b = Buffer.from(r.reads[1].hex, 'hex');
    const n = Buffer.from(r.reads[2].hex, 'hex').readUInt16LE(0);
    return { flags: u32(r.reads[0].hex), list: b.subarray(0, 12 * Math.min(n, 10)).toString('hex'),
      entries: Array.from({ length: Math.min(n, 10) }, (_, i) => b.readUInt32LE(i * 12)) };
  };

  set(878, 8); // Border White +3
  const clean = worklist(0);
  assert.ok(clean.entries.includes(SF_WORD), 'baseline: border/glow pass present with clean flags');
  console.log(`clean flags: job+16 -> 0x${clean.flags.toString(16)}, ${clean.entries.length} entries`);

  // B. Halation slider High on Grainy Film I, the reported steps
  check('Halation High on Grainy Film I keeps the border / glow pass', () => {
    set(463, 4);
    const p = snapshot();
    const f = flagsOf(p);
    console.log(`  variation +24776 = ${p[24776]}, Add Effect +24777 = ${p[24777]}`);
    console.log(`  snapshot +24046/+24047 = ${p[24046]}/${p[24047]}, job+16 = 0x${f.toString(16)}`);
    const base = worklist(0);
    const got = worklist(f);
    assert.ok(got.entries.includes(SF_WORD), `final pass missing (job+16 0x${f.toString(16)})`);
    assert.deepEqual(got, base);
  });
  check('Grain High on Grainy Film I keeps grain and the border / glow pass', () => {
    set(463, 0); set(461, 4);
    const f = flagsOf(snapshot());
    const base = worklist(0);
    const got = worklist(f);
    assert.ok(got.entries.includes(SF_WORD), `final pass missing (job+16 0x${f.toString(16)})`);
    assert.deepEqual(got, base);
    set(461, 0);
  });
  // A. left-over stock Add Effect
  for (let fx = 1; fx <= 9; fx++) {
    check(`left-over Add Effect ${fx} keeps the border / glow pass`, () => {
      const f = flagsOf(snapshot(fx));
      const got = worklist(f);
      assert.ok(got.entries.includes(SF_WORD), `final pass missing (job+16 0x${f.toString(16)})`);
      assert.deepEqual(got, clean);
    });
  }
  // Grain only (no glow / halation / border): gr_wl alone must see clean flags too
  check('grain only, left-over Add Effect 3 and 1', () => {
    set(878, 0); set(890, 1); set(463, 1); set(461, 3);
    const base = worklist(0);
    assert.notEqual(base.entries.length, 0);
    for (const fx of [1, 3]) assert.deepEqual(worklist(flagsOf(snapshot(fx))), base, `Add Effect ${fx}`);
  });
  // Nothing on: same list as clean, no pass added
  check('all rows off: no pass added', () => {
    set(461, 1);
    const base = worklist(0);
    assert.ok(!base.entries.includes(SF_WORD));
    assert.deepEqual(worklist(flagsOf(snapshot(3))).list, base.list);
  });
  // Live view: Bloom preview
  check('live-view Bloom preview with left-over Add Effect 3', () => {
    set(890, 0);
    const base = worklist(0, 0x30);
    assert.equal(base.flags, 0x80);
    assert.deepEqual(worklist(0x8000, 0x30), base);
  });
  // Unknown / unrelated flag bits still keep the job stock; movie jobs are never touched
  check('unrelated flags and movie jobs untouched', () => {
    set(878, 8);
    for (const f of [0x4000, 0x10000, 0x20000, 0x40000, 0x1]) assert.equal(worklist(f).flags, f, `0x${f.toString(16)}`);
    for (const jt of [0x2002, 0x35, 0x40, 0x100]) assert.equal(worklist(0x8000, jt).flags, 0x8000, `type 0x${jt.toString(16)}`);
  });
} finally {
  s.close?.();
}
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log('[PASS] stock per-filter flags do not switch off the film-sim still passes');
