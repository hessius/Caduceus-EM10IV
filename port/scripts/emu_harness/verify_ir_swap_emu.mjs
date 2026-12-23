#!/usr/bin/env node
/**
 * om-emu verifier for feature_ir_swap (#39, build flag --ir-swap). All results emulator-only.
 *
 *  1. ir_swap_matrix direct call: columns 0/2 swapped in every row of a 9 x s16 matrix.
 *  2. Real hook path after a full boot: mid-function call of 0x603be3c2 entering at the patched site
 *     0x603be3fb, stop at the resume 0x603be400. The stock CCM stage 0x603ba57e is replaced (for the
 *     call only, restored after) by `ret [d2,d3,a2,a3],84`, so the matrix at (12,d3)+80 is the
 *     test's own. Path: site -> section gate -> ir_e -> stock call -> swap -> resume.
 *       A. gate open (COPIED bit 8 set, normal after boot)  -> swapped
 *       B. gate closed (bit 8 cleared: boot window)         -> stock path, matrix untouched
 *     Both must reach 0x603be400 with d2/d3/a2/a3 and sp as the stock path leaves them.
 *  3. Toggle builds (with feature_btn_fn + feature_art_ux): sid 880 = 1 -> cases A/B as above; sid 880 = 0 (the
 *     default) -> stock matrix, same registers. Legacy builds always swap.
 * E140_EDITS: verify a given edits.json (default: caduceus_art_ux_tier1 (legacy) and tier1 + btn_fn (toggle)).
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-irswap-'));
const SITE = 0x603be3fb, FN = 0x603be3c2, RESUME = 0x603be400, CCM = 0x603ba57e;
const COPIED_HI = 0xa272e475;
const hex = (n) => `0x${n.toString(16)}`;

const build = (file, extra) => {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = list(b.TARGETS['caduceus_art_ux_tier1'])
mods += [m for m in ${JSON.stringify(extra)} if m not in mods]
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], mods, version='0.4', film_entry='art-mode')
json.dump(spec, open(${JSON.stringify(file)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
  return file;
};

async function verify(EDITS) {
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const wrap = spec.edits.find((e) => /feature_ir_swap wrapper/.test(e.why || ''));
const SWAP = parseInt(/ir_swap_matrix=(0x[0-9a-f]+)/.exec(wrap?.why || '')?.[1] || '0', 16);
assert.ok(SWAP, 'missing ir_swap_matrix address');
const site = spec.edits.find((e) => Number(e.addr) === SITE);
assert.ok(site && site.expect === 'cd83c1f054', 'hook site edit missing or not stock-expecting');
const gate = Number(/section gate (0x[0-9a-f]+)/.exec(site.why)?.[1]);
assert.ok(spec.edits.find((e) => Number(e.addr) === gate)?.new.startsWith('fe0275e472a201'), 'section gate missing');
const toggle = / B, toggle,/.test(wrap.why);
console.log(`--- ${toggle ? 'toggle' : 'always-on'} build ---`);
console.log(`[PASS] bytes: site ${hex(SITE)} -> gate ${hex(gate)} -> ir_e ${wrap.addr}`);

const M = Buffer.alloc(18);
for (let i = 0; i < 9; i++) M.writeInt16LE(i + 1, i * 2);
const SWAPPED = [3, 2, 1, 6, 5, 4, 9, 8, 7];
const s16 = (h) => Array.from({ length: 9 }, (_, i) => Buffer.from(h, 'hex').readInt16LE(i * 2));

const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {} });
try {
  assert.equal(s.step('wait:600').ok, true);
  const d = s.input({
    type: 'debug', op: 'call', fn: SWAP, frame: [0xf0, 0],
    regs: { a0: 'scratch' }, mem: [['scratch', M.toString('hex')]], read: [['scratch', 18]], scratch: 0x100,
  });
  assert.equal(d.debug?.ok, true, d.debug?.error?.message);
  assert.deepEqual(s16(d.debug.reads[0].hex), SWAPPED);
  console.log('[PASS] ir_swap_matrix: columns 0/2 swapped per row');

  const setIr = (v) => {   // the menu / button path's setter (play SET: token)
    assert.equal(s.step(`SET:880=${v}`).ok, true);
    assert.equal(s.step('wait:100').ok, true);
    assert.equal(s.step('setting:880').setting.value, v, `sid 880 = ${v} not stored`);
  };
  if (toggle) {
    assert.equal(s.step('setting:880').setting.value, 0, 'sid 880 must default to 0');
    setIr(1);
  }
  const savedCopied = s.step(`read:${hex(COPIED_HI)}:1`).hex;
  const hookRun = (gateOpen) => {
    const mem = [[hex(CCM), 'dff054'], ['scratch+12', '=scratch+0x40'], ['scratch+0x90', M.toString('hex')]];
    if (!gateOpen) mem.push([hex(COPIED_HI), (parseInt(savedCopied, 16) & 0xfe).toString(16).padStart(2, '0')]);
    const r = s.input({
      type: 'debug', op: 'call', fn: FN, entry: SITE, stops: [RESUME],
      regs: { d3: 'scratch', a0: 'scratch+0x90' }, mem, restore: true,
      read: [['scratch+0x90', 18]], scratch: 0x100,
    });
    assert.equal(r.debug?.ok, true, r.debug?.error?.message || JSON.stringify(r.debug));
    assert.equal(r.debug.end, 'stop', `did not stop at the resume (${r.debug.end})`);
    return r.debug;
  };
  const a = hookRun(true);
  assert.deepEqual(s16(a.reads[0].hex), SWAPPED, 'A: gate open, matrix not swapped');
  const b = hookRun(false);
  assert.deepEqual(s16(b.reads[0].hex), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'B: gate closed, matrix changed');
  assert.equal(s.step(`read:${hex(COPIED_HI)}:1`).hex, savedCopied, 'COPIED not restored');
  for (const k of ['d2', 'd3', 'a2', 'a3', 'sp']) assert.equal(a.regs[k], b.regs[k], `${k}: hook path ${a.regs[k]} != stock path ${b.regs[k]}`);
  console.log(`[PASS] A gate open: site -> gate -> ir_e -> swap -> ${hex(RESUME)}; B gate closed: stock path, matrix untouched; d2/d3/a2/a3/sp equal`);
  if (toggle) {
    setIr(0);
    const c = hookRun(true);
    assert.deepEqual(s16(c.reads[0].hex), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'C: sid 880 = 0, matrix changed');
    for (const k of ['d2', 'd3', 'a2', 'a3', 'sp']) assert.equal(c.regs[k], a.regs[k], `C ${k}: ${c.regs[k]} != ${a.regs[k]}`);
    console.log('[PASS] C sid 880 = 0: stock matrix, d2/d3/a2/a3/sp equal');
    // stale stock Add-Effect value from the mode / MySet bank apply: raw property write, past the [0, 1] validator
    s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xf5f1, d1: 13, a0: 0, a1: 3 } });
    assert.equal(s.step('wait:100').ok, true);
    assert.equal(s.step('setting:880').setting.value, 3, 'stale value not stored');
    const d = hookRun(true);
    assert.deepEqual(s16(d.reads[0].hex), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'D: sid 880 = 3, matrix changed');
    console.log('[PASS] D stale sid 880 = 3: stock matrix');
  }
  const sum = s.close();
  assert.equal(sum.ok, true, `session errors ${JSON.stringify(sum.errors)}`);
} catch (e) {
  try { s.close(); } catch {}
  throw e;
}
}

try {
  if (process.env.E140_EDITS) await verify(process.env.E140_EDITS);
  else {
    await verify(build(path.join(TMP, 'tier1.json'), []));
    await verify(build(path.join(TMP, 'toggle.json'), ['feature_sec1_ext', 'feature_sd_loader', 'feature_btn_fn']));
  }
  console.log('IR swap verify PASS (emulator-only)');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
