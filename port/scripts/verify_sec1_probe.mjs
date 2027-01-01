#!/usr/bin/env node
/**
 * om-emu check of the DIAGNOSTIC Section 1 extension probe (feature_sec1_probe). emulator-only.
 *
 * om-emu pre-loads the whole image and does not run the section loader, so it can NOT show that the camera copies the
 * extension, nor when. It checks the probe's own logic and that the hooked stock functions behave as stock:
 *   A  good image, early call simulated by COPIED = 0x003  -> 'X:Y E:Y2'; then one changed word -> 'X:N', box 'B09'
 *   B  first call only with every section loaded (0x1ff)   -> 'X:Y E:L9'
 *   C  extension never loaded (range filled with garbage)  -> 'X:X E:N-', capture still works, no jump into it
 *   D  is_lv_mono / effect_key_map results equal stock, registers and MDR path intact
 *
 * Usage: node port/scripts/verify_sec1_probe.mjs EDITS.json [SHOT.png]
 */
import { omEmu } from './emu_harness/om_emu.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = path.resolve(process.argv[2]);
const SHOT = process.argv[3];
const CARD = path.join(ROOT, 'tmp/e140_sec1_probe_card.bin');
const NAV = ['menu', 'down', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'down', 'down', 'ok'];
const COPIED = 0xa272e474, STATE = 0x60210200, EXT = 0x60210800, EXT_END = 0x60220800;
const hex = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };

function run(s, toks) { for (const t of toks) assert.equal(s.step(t).ok, true, t); }
function rd(s, a, n) { return Buffer.from(s.step(`read:0x${a.toString(16)}:${n}`).hex, 'hex'); }
function wr(s, a, h) { assert.equal(s.step(`write:0x${a.toString(16)}=${h}`).ok, true, `write ${a.toString(16)}`); }
function fw(s) {
  return { lbl: rd(s, 0x6121bfb0, 9).toString('latin1').replace(/\0.*$/, ''),
           ver: rd(s, 0x6121bfc0, 8).toString('utf16le').replace(/\0.*$/, '') };
}
function state(s) { const b = rd(s, STATE, 16); return [0, 4, 8, 12].map((o) => b.readUInt32LE(o)); }
function call(s, req) { const q = s.input({ type: 'debug', op: 'call', ...req }); assert.equal(q.debug?.ok, true, JSON.stringify(q.debug)); return q.debug; }
const mono = (s, d0, d1) => call(s, { fn: 0x6031968f, regs: { d0, d1 } });

async function session(name, patch, fn) {
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', CARD, '--model', 'E140', '--force'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const s = await openSession({ model: 'E140', patch, card: CARD, say: () => {} });
  try { run(s, ['wait:2500']); await fn(s); } finally {
    const sum = s.close();
    assert.equal(sum.ok, true, `${name}: ${JSON.stringify(sum.errors)}`);
  }
}

// stock reference for D
const ref = new Map();
const D0S = [0, 1, 4, 5, 6, 11, 12, 13, 100, 103, 104, 105, 108, 109, 110, 0x105, 0x168];
await session('stock', undefined, async (s) => {
  for (const d0 of D0S) for (const d1 of [0, 1, 2, 3]) ref.set(`${d0},${d1}`, mono(s, d0, d1).regs);
});

await session('A', [EDITS], async (s) => {
  assert.equal(rd(s, COPIED, 4).readUInt32LE(0) & 0x1ff, 0x1ff);
  wr(s, COPIED, hex(3));
  mono(s, 1, 0);
  wr(s, COPIED, hex(0x1ff));
  const st = state(s);
  assert.deepEqual([st[1], st[2], st[3]], [0x80000003, 0, 0], `early state ${st}`);
  assert.ok(st[0] >= 1);
  run(s, ['s1', 's2', 'wait:2000', 'play', 'wait:800', 'play', 'wait:800']);
  const st2 = state(s);
  assert.ok(st2[0] > st[0], 'effect_key_map hook did not run on capture');
  assert.equal(st2[1], 0x80000003, 'first-call value must stay');
  run(s, NAV);
  let f = fw(s);
  assert.equal(f.lbl, 'X:Y E:Y2', JSON.stringify(f));
  assert.match(f.ver, /^00[1-9]$/);                // the screen may be built more than once per open
  if (SHOT) console.log('shot', JSON.stringify(s.step(`shot:${SHOT}`)).slice(0, 200));
  // D
  let n = 0;
  for (const [k, want] of ref) {
    const [d0, d1] = k.split(',').map(Number);
    const got = mono(s, d0, d1).regs;
    for (const r of ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'sp']) assert.equal(got[r], want[r], `is_lv_mono(${k}) ${r}`);
    n++;
  }
  for (const [v, pc] of [[0, 0x6035713a], [99, 0x6035713a], [100, 0x60357130], [115, 0x60357130], [0x8001, 0x60357130]]) {
    const b = Buffer.alloc(16); b.writeUInt16LE(v, 0);
    const q = call(s, { fn: 0x6035712a, frame: [0, 32], regs: { a1: 'scratch' }, mem: [['scratch', b.toString('hex')]], scratch: 0x40, stops: [0x60357130, 0x6035713a] });
    assert.equal(q.end, 'stop'); assert.equal(parseInt(q.regs.pc, 16) >>> 0, pc, `effect_key_map ${v}: ${q.regs.pc}`);
  }
  console.log(`  [PASS] A/D: ${f.lbl} ${f.ver}; is_lv_mono ${n} inputs and effect_key_map 5 inputs equal stock`);
  run(s, ['menu', 'wait:800']);
  wr(s, 0x60219f00, '12345678');
  run(s, ['ok', 'wait:800']);
  f = fw(s);
  assert.deepEqual([f.lbl, f.ver], ['X:N E:Y2', 'B09'], JSON.stringify(f));
  run(s, ['menu', 'wait:800']);
  wr(s, 0x60219f00, hex(0x60219f00 ^ 0x35c93a5a));
  run(s, ['ok', 'wait:800']);
  assert.equal(fw(s).lbl, 'X:N E:Y2', 'N must be sticky');
  console.log('  [PASS] A: one changed word -> X:N B09, sticky');
});
await session('last word', [EDITS], async (s) => {
  wr(s, EXT_END - 4, 'ffffffff');                 // copy cut short / 0xFFFFFFFF writer (blind spot of the old probe)
  run(s, NAV);
  const f = fw(s);
  assert.deepEqual([f.lbl, f.ver], ['X:N E:L9', 'B15'], JSON.stringify(f));
  console.log(`  [PASS] last word erased -> ${f.lbl} ${f.ver}`);
});
await session('B', [EDITS], async (s) => {
  run(s, ['s1', 's2', 'wait:2000', ...NAV]);
  const f = fw(s);
  assert.equal(f.lbl, 'X:Y E:L9', JSON.stringify(f));
  console.log(`  [PASS] B: late first call -> ${f.lbl}`);
});
await session('C', [EDITS], async (s) => {
  for (let a = EXT; a < EXT_END; a += 0x800) wr(s, a, 'a5'.repeat(0x800));
  for (const [k, want] of ref) { const [d0, d1] = k.split(',').map(Number); assert.equal(mono(s, d0, d1).regs.d0, want.d0, `C ${k}`); }
  run(s, ['s1', 's2', 'wait:2000', 'play', 'wait:800', 'play', 'wait:800', ...NAV]);
  const st = state(s), f = fw(s);
  assert.deepEqual([st[0], st[1], st[3]], [0, 0, 0]); assert.ok(st[2] > 0);
  assert.equal(f.lbl, 'X:X E:N-', JSON.stringify(f));
  console.log(`  [PASS] C: extension not loaded -> ${f.lbl}, stock path only, capture and playback work`);
});
console.log('sec1 probe: PASS (emulator-only)');
