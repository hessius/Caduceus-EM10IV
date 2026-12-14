#!/usr/bin/env node
/**
 * om-emu verifier for feature_movie_log (#124, build flag --movie-log). All results emulator-only.
 *
 *  1. Bytes: hook 0x6031c64e (stock `266001f172`) -> section gate -> ml_e.
 *  2. Stock chain on E140 (no patch needed): effect_key_map 0x603570f3 with b6 = 1/2 -> id 2000/2001,
 *     gamma_select 0x603bb8fd for id 2000/2001 -> 0x604f57a8 / 0x604f59a8 (stock modes -> 0x604ef3a8).
 *  3. Real +929 writer 0x6031c64e called as stock calls it (`call [a2],4`, a0 = message A,
 *     a1 = rec68+13), patched vs an unpatched session, over a case matrix: the result byte differs
 *     only for movie (A+332 == 1) + MovPicModeType 0 + picture mode rec68+32 == 3 (Muted) -> 2;
 *     every other case (stills, other modes, ART, stock type-1 requests) equals stock. With the gate
 *     closed (COPIED bit 8 clear: boot window) the patched image is stock for every case.
 *     a0/a1/d1/d2/d3/a3/sp after return equal the stock run.
 * E140_EDITS: verify a given edits.json (default: build caduceus_both_full_ux_movie_log).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-movielog-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'movie_log.json');
const SITE = 0x6031c64e, MAPPER = 0x603570f3, GAMMA_SELECT = 0x603bb8fd;
const COPIED_HI = 0xa272e475;
const CURVE_STD = 0x604ef3a8, CURVE_FLAT = 0x604f57a8, CURVE_LOG = 0x604f59a8;
const hex = (n) => `0x${n.toString(16)}`;

if (!process.env.E140_EDITS) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_movie_log'], version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(EDITS)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
}
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const code = spec.edits.find((e) => /feature_movie_log ml_e/.test(e.why || ''));
assert.ok(code, 'missing feature_movie_log code edit');
const site = spec.edits.find((e) => Number(e.addr) === SITE);
assert.ok(site && site.expect === '266001f172', 'hook site edit missing or not stock-expecting');
const gate = Number(/section gate (0x[0-9a-f]+)/.exec(site.why)?.[1]);
assert.ok(spec.edits.find((e) => Number(e.addr) === gate)?.new.startsWith('fe0275e472a201'), 'section gate missing');
const codeAt = Number(code.addr);
assert.ok(codeAt >= 0x6122bc00 && codeAt + code.new.length / 2 <= 0x6122c000, 'code outside the #124 window');
console.log(`[PASS] bytes: site ${hex(SITE)} -> gate ${hex(gate)} -> ml_e ${code.addr} (${code.new.length / 2} B)`);

// ---- case matrix for the +929 writer -------------------------------------------------------------
// [label, movie A+332 (u32), type A+352, mode A+353, A+8, picture mode rec68+32]
const CASES = [
  ['movie Muted', 1, 0, 0, 0, 3],
  ['stills Muted', 0, 0, 0, 0, 3],
  ['A+332=2 Muted', 2, 0, 0, 0, 3],
  ['movie Vivid', 1, 0, 0, 0, 1],
  ['movie Natural', 1, 0, 0, 0, 2],
  ['movie Portrait', 1, 0, 0, 0, 4],
  ['movie Monotone', 1, 0, 0, 0, 5],
  ['movie Custom', 1, 0, 0, 0, 6],
  ['movie i-Enhance', 1, 0, 0, 0, 7],
  ['movie e-Portrait', 1, 0, 0, 0, 8],
  ['movie Color Creator', 1, 0, 0, 0, 9],
  ['movie ART 100', 1, 0, 0, 0, 100],
  ['movie ART 103', 1, 0, 0, 0, 103],
  ['movie Muted, A+8=1', 1, 0, 0, 1, 3],
  ['stock type 1/254 Muted', 1, 1, 254, 0, 3],
  ['stock type 1/255 Natural', 1, 1, 255, 0, 2],
  ['stock type 1/255 A+8=1 Muted', 1, 1, 255, 1, 3],
  ['stock type 1/7 Muted', 1, 1, 7, 0, 3],
  ['stock type 2 Muted', 1, 2, 254, 0, 3],
];
const HOOKED = 'movie Muted';
const HOOKED_A8 = 'movie Muted, A+8=1';   // the stock 255 path tests A+8; ours ignores it (as E-P7 vlog_hook)

function runCase(s, c, closed, savedCopied) {
  const [, movie, type, mode, a8, pm] = c;
  const A = Buffer.alloc(0x180);
  A.writeUInt32LE(movie, 332);
  A[352] = type; A[353] = mode; A[8] = a8;
  const rec = Buffer.alloc(0x44, 0x5a);
  rec[13] = 0xaa;                       // result byte (stock always writes it)
  rec[32] = pm;
  const mem = [['scratch', A.toString('hex')], ['scratch+0x200', rec.toString('hex')]];
  if (closed) mem.push([hex(COPIED_HI), (parseInt(savedCopied, 16) & 0xfe).toString(16).padStart(2, '0')]);
  const r = s.input({
    type: 'debug', op: 'call', fn: SITE, frame: [0x20, 4],
    regs: { a0: 'scratch', a1: 'scratch+0x20d', d1: 0x11223344, d2: 0x55667788, d3: 0x99aabbcc, a2: 0x0badf00d, a3: 0x0cafe000 },
    mem, restore: true, read: [['scratch+0x200', 0x44]], scratch: 0x300,
  });
  assert.equal(r.debug?.ok, true, `${c[0]}: ${r.debug?.error?.message || JSON.stringify(r.debug)}`);
  const out = Buffer.from(r.debug.reads[0].hex, 'hex');
  assert.equal(out[32], pm, `${c[0]}: picture mode byte changed`);
  return { v: out[13], regs: r.debug.regs };
}

async function matrix(patch, label) {
  const s = await openSession({ model: 'E140', patch, say: () => {} });
  try {
    assert.equal(s.step('wait:600').ok, true);
    const savedCopied = s.step(`read:${hex(COPIED_HI)}:1`).hex;
    const open = CASES.map((c) => runCase(s, c, false, savedCopied));
    const closed = patch.length ? CASES.map((c) => runCase(s, c, true, savedCopied)) : null;
    assert.equal(s.step(`read:${hex(COPIED_HI)}:1`).hex, savedCopied, `${label}: COPIED not restored`);
    let chain = null;
    if (!patch.length) chain = stockChain(s);
    const sum = s.close();
    assert.equal(sum.ok, true, `${label}: session errors ${JSON.stringify(sum.errors)}`);
    return { open, closed, chain };
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

function stockChain(s) {
  const map = (pm, b6) => {
    const inb = Buffer.alloc(8); inb.writeUInt16LE(pm, 0); inb[6] = b6;
    const r = s.input({
      type: 'debug', op: 'call', fn: MAPPER, frame: [0x30, 8],
      regs: { a0: 'scratch', a1: 'scratch+0x40' },
      mem: [['scratch', '00'.repeat(0x80)], ['scratch+0x40', inb.toString('hex')]],
      read: [['scratch', 4]], scratch: 0x100,
    });
    assert.equal(r.debug?.ok, true, r.debug?.error?.message);
    return Buffer.from(r.debug.reads[0].hex, 'hex').readUInt16LE(2);
  };
  const gamma = (id) => {
    const idh = Buffer.alloc(2); idh.writeUInt16LE(id);
    const r = s.input({
      type: 'debug', op: 'call', fn: GAMMA_SELECT, frame: [0xf0, 28],
      regs: { a0: 'scratch', a1: 'scratch+0x800', d0: 'scratch+0x900', d1: 'scratch+0x904' },
      mem: [['scratch', '00'.repeat(0x1000)], ['scratch+10', idh.toString('hex')]],
      read: [['scratch+0x800', 4], ['scratch+0x900', 4], ['scratch+0x904', 4]], scratch: 0x1200,
    });
    assert.equal(r.debug?.ok, true, r.debug?.error?.message);
    return r.debug.reads.map((x) => Buffer.from(x.hex, 'hex').readUInt32LE(0));
  };
  assert.equal(map(3, 0), 3, 'mapper: Muted b6=0 must stay 3');
  assert.equal(map(3, 1), 2000, 'mapper: b6=1 -> 2000');
  assert.equal(map(3, 2), 2001, 'mapper: b6=2 -> 2001');
  assert.equal(map(103, 2), 2001, 'mapper: b6=2 wins over ART');
  assert.deepEqual(gamma(3), [CURVE_STD, CURVE_STD, CURVE_STD], 'gamma: Muted -> standard curve');
  assert.deepEqual(gamma(2000), [CURVE_FLAT, CURVE_FLAT, CURVE_FLAT], 'gamma: 2000 -> flat curve');
  assert.deepEqual(gamma(2001), [CURVE_LOG, CURVE_LOG, CURVE_LOG], 'gamma: 2001 -> log curve');
  return true;
}

try {
  const stock = await matrix([], 'stock');
  console.log(`[PASS] stock chain: mapper b6=1/2 -> 2000/2001 (b6 wins over ART); gamma_select 2000/2001 -> ${hex(CURVE_FLAT)}/${hex(CURVE_LOG)}, Muted -> ${hex(CURVE_STD)}`);
  const pat = await matrix([EDITS], 'patched');
  const rows = [];
  CASES.forEach((c, i) => {
    const st = stock.open[i], op = pat.open[i], cl = pat.closed[i];
    const want = (c[0] === HOOKED || c[0] === HOOKED_A8) ? 2 : st.v;
    assert.equal(op.v, want, `${c[0]}: patched (gate open) +929 = ${op.v}, want ${want} (stock ${st.v})`);
    assert.equal(cl.v, st.v, `${c[0]}: patched (gate closed) +929 = ${cl.v}, stock ${st.v}`);
    for (const k of ['a0', 'a1', 'a2', 'd1', 'd2', 'd3', 'a3', 'sp']) {
      assert.equal(op.regs[k], st.regs[k], `${c[0]}: ${k} hook ${op.regs[k]} != stock ${st.regs[k]}`);
      assert.equal(cl.regs[k], st.regs[k], `${c[0]}: ${k} gate-closed ${cl.regs[k]} != stock ${st.regs[k]}`);
    }
    rows.push(`${c[0]}=${st.v}/${op.v}`);
  });
  assert.equal(stock.open[0].v, 0, 'stock movie Muted must give +929 = 0');
  console.log(`[PASS] +929 writer matrix (stock/patched): ${rows.join(', ')}`);
  console.log('[PASS] gate closed (boot window): every case stock; a0/a1/a2/d1/d2/d3/a3/sp equal stock in all runs');
  console.log('Movie log verify PASS (emulator-only)');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
