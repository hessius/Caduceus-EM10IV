#!/usr/bin/env node
/**
 * Verify --look-curves (port/docs/v0.5.4_look_curves.md section 9, tests 2..4) in om-emu (emulator-only).
 *
 * Calls the real gamma stage (0x603bbdb6), stops after gm_hook at 0x603bbdd5 and reads the three table pointers.
 *   tables: 3 x 256 entries against look_curves_ref.py (spec vectors, 7 base curves, 60 random curves with split);
 *   change: same look twice leaves the tables alone, A -> B, split only, none, back; cached R pointer cleared;
 *   loader: real card files (LOOKS.BIN v3 / v4, CURVES.BIN with 1 / 4 / 32 looks, missing, short, long, bad magic,
 *           version, size, CRC, reserved word or nibble); bad CURVES.BIN = no curves, looks still load.
 * Builds its own edits unless E140_EDITS is set. Run from the repository root.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('lc_base_card.bin');
const CARD = tp('lc_card.bin');
const LOOKS = tp('lc_looks.bin');
const CURVES = tp('lc_curves.bin');
const STD = 0x604ef3a8;
const BASES = [STD, 0x604ef5a8, 0x604f53a8, 0x604ef7a8, 0x604ef9a8, 0x604f57a8, 0x604f59a8];  // ext[0] 1..7
const META = { handle: 0x622ca682, base: 0xa1b00000 };

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 600000, maxBuffer: 64 << 20, ...opts });
  assert.equal(r.status, 0, `${cmd} ${args[0]}: ${(r.stderr || r.stdout).slice(-2000)}`);
  return r.stdout;
}

let EDITS = process.env.E140_EDITS;
if (!EDITS) {
  EDITS = tp('lc_edits.json');
  run('python3', ['port/scripts/build_em10iv.py', '--module', 'feature_sec1_ext', 'feature_sd_loader', 'feature_sec6_ext',
    'feature_caduceus', 'feature_gamma', 'feature_look_curves', '--film-entry', 'both', '--emit-edits', EDITS]);
}
run('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force']);

/* n copies of a diagnostic look without curve or split, `extra` merged in -> { looks: LOOKS.BIN, curves: CURVES.BIN } */
function files(n, extra = {}, { v3 = false } = {}) {
  const py = `
import json, sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin, build_curves_bin
base = {k: v for k, v in DIAGNOSTIC_LOOKS[0].items() if k not in ('curve', 'matrix', 'split')}
extra, n, v3 = json.load(sys.stdin)
looks = [dict(base, name=f'C{i}', **extra) for i in range(n)]
blob = build_looks_bin(looks, force_v4=not v3)
assert blob == build_looks_bin([{k: v for k, v in l.items() if k != 'rgb'} for l in looks], force_v4=not v3)
print(blob.hex()); print(build_curves_bin(looks).hex())
`;
  const [looks, curves] = run('python3', ['-c', py], { input: JSON.stringify([extra, n, v3]) }).split('\n');
  return { looks: Buffer.from(looks, 'hex'), curves: curves ? Buffer.from(curves, 'hex') : null };
}

const read = (s, addr, size) => {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size });
  assert.equal(r.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)}`);
  return Buffer.from(r.debug.hex, 'hex');
};
const write = (s, addr, buf) => assert.equal(s.step(`write:0x${(addr >>> 0).toString(16)}=${buf.toString('hex')}`).ok, true);
const u32 = (s, a) => read(s, a, 4).readUInt32LE(0);

function open({ looks, curves }) {
  fs.writeFileSync(LOOKS, looks);
  fs.copyFileSync(BASE_CARD, CARD);
  run('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN']);
  if (curves) {
    fs.writeFileSync(CURVES, curves);
    run('node', [CARD_MJS, 'put', CARD, CURVES, 'EM10MOD/CURVES.BIN']);
  }
  return openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
}

async function toColorCreator(blob) {
  const s = await open(blob);
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `nav ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21, 'Color Creator');
  return s;
}

function callGamma(s) {
  const ctx = Buffer.alloc(0x100);
  ctx.writeUInt32LE(0x62291b20, 4);
  const r = s.input({
    type: 'debug', op: 'call', fn: 0x603bbdb6, frame: [0xf0, 80], stops: [0x603bbdd5],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 }, mem: [['scratch', ctx.toString('hex')]], scratch: 0x200,
  });
  assert.equal(r.debug?.end, 'stop', `gamma stage did not stop: ${JSON.stringify(r.debug?.error)}`);
  const sp = parseInt(r.debug.regs.sp, 16);
  return { ptrs: [68, 72, 76].map((o) => u32(s, sp + o)), obj: u32(s, sp + 40) };
}

const P = (s) => META.base + 128 * read(s, META.handle, 2).readUInt16LE(0);
const tablesAt = (s, ptrs) => Buffer.concat(ptrs.map((p) => read(s, p, 512)));
const sha16 = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);

function reference(cases) {
  return JSON.parse(run('python3', ['port/scripts/emu_harness/look_curves_ref.py'], { input: JSON.stringify(cases) }))
    .map((h) => Buffer.from(h, 'hex'));
}

const nibbles = (hex) => Array.from({ length: 15 }, (_, i) => {
  const v = (Buffer.from(hex, 'hex')[i >> 1] >> (4 * (i & 1))) & 15;
  return v >= 8 ? v - 16 : v;
});
const record = (values) => {
  let w = 0n;
  values.forEach((v, i) => { w |= BigInt(v & 15) << BigInt(4 * i); });
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(w);
  return b;
};

/* ---- 2 + 4: tables and change detection, one session, look bytes rewritten in the loaded buffer ---- */
{
  const N = 4;
  const s = await toColorCreator(files(N, { rgb: { b: [3, 1, 0, 0, 0] } }));
  const first = callGamma(s);
  const p = P(s);
  const buf = u32(s, p + 8);
  const X = buf + 64 + 80 * N;                     // curve data behind the file (lc_load)
  const T = X + 288;
  const mine = [T + 16, T + 528, T + 1040];
  assert.deepEqual(first.ptrs, mine, 'table pointers');
  const set = (curveId, split, rec) => {
    for (let i = 0; i < N; i++) {
      const ext = buf + 64 + 64 * N + 16 * i;
      write(s, ext, Buffer.from([curveId]));
      write(s, ext + 7, Buffer.from([split & 255, split >> 8]));
      write(s, X + 24 + 8 * i, rec);
    }
  };
  const bases = BASES.map((a) => { const b = read(s, a, 512); return Array.from({ length: 256 }, (_, i) => b.readUInt16LE(2 * i)); });

  /* [curve id, split, record hex, expected sha or null] */
  const cases = [
    [1, 0, '0000000000130000', 'f1c9a5b27d10c7e3'],
    [1, 0, 'e03002000024d00c', '3e69e3e756984d88'],
    [1, 0, '9797979797777707', 'a1175f5e73222480'],
    [1, 0x5158, 'e03002000024d00c', '4ea8c6a23ea880aa'],
    [5, 0, '9999999999999909', '18e398a4de29de35'],
  ];
  for (let id = 1; id <= 7; id++) cases.push([id, 0, 'e03002000024d00c', null]);
  let seed = 193;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 60; k++) {
    const values = Array.from({ length: 15 }, () => rnd(15) - 7);
    const half = () => (rnd(12) | ((rnd(11) - 5) & 15) << 4);
    cases.push([1 + rnd(7), rnd(3) ? half() | half() << 8 : 0, record(values).toString('hex'), null]);
  }
  const want = reference(cases.map(([id, split, hex]) => [bases[id - 1], nibbles(hex), split]));
  cases.forEach(([id, split, hex, sha], k) => {
    set(id, split, Buffer.from(hex, 'hex'));
    const { ptrs } = callGamma(s);
    assert.deepEqual(ptrs, mine, `case ${k}: pointers`);
    const got = tablesAt(s, ptrs);
    assert.ok(got.equals(want[k]), `case ${k} (curve ${id}, split 0x${split.toString(16)}, ${hex}): tables differ from the reference`);
    if (sha) assert.equal(sha16(got), sha, `case ${k}: spec vector hash`);
  });
  console.log(`  [PASS] tables: ${cases.length} cases bit-exact vs look_curves_ref.py (5 spec hashes)`);

  /* same look twice: a marker in the table survives, so the second call did not write it */
  const [id, split, hex] = cases[1];
  set(id, split, Buffer.from(hex, 'hex'));
  callGamma(s);
  write(s, T + 16 + 200, Buffer.from('adde', 'hex'));
  callGamma(s);
  assert.equal(read(s, T + 16 + 200, 2).toString('hex'), 'adde', 'unchanged look: tables written again');
  set(1, 0, Buffer.from(cases[0][2], 'hex'));                       // A -> B
  callGamma(s);
  assert.ok(tablesAt(s, mine).equals(want[0]), 'A -> B');
  set(1, 0x58, Buffer.alloc(8));                                    // split only: the split-tone buffers
  assert.deepEqual(callGamma(s).ptrs, [0x61227010, 0x61227210, 0x61227410], 'curves -> split only');
  set(1, 0, Buffer.alloc(8));
  assert.deepEqual(callGamma(s).ptrs, [STD, STD, STD], 'curves -> none');
  set(1, 0, Buffer.from(cases[0][2], 'hex'));
  assert.deepEqual(callGamma(s).ptrs, mine, 'back to curves');
  assert.ok(tablesAt(s, mine).equals(want[0]), 'back to curves: tables');
  console.log('  [PASS] change: same look keeps the tables; A -> B, split only, none and back');

  /* cached R pointer of the upload test, *(obj + 1484) + 5736 */
  /* obj + 1484 is 0 in this call: point it at a spare word behind the work area for the test */
  const { obj } = callGamma(s);
  const link = read(s, obj + 1484, 4);
  const spare = T + 1608;
  const fake = Buffer.alloc(4);
  fake.writeUInt32LE((spare - 5736) >>> 0);
  write(s, obj + 1484, fake);
  write(s, spare, Buffer.from('78563412', 'hex'));
  callGamma(s);
  assert.equal(u32(s, spare), 0, 'cached R pointer not cleared');
  write(s, obj + 1484, link);
  console.log('  [PASS] cache: the cached R pointer *(*(obj + 1484) + 5736) is 0 after a call with curves');
  s.close();
}

/* ---- 3: real card files ---- */
{
  const rgb = { r: [0, -2, 0, 3, 2], b: [4, 2, 0, -3, -4] };
  const good = files(4, { rgb });
  const zcrc = (b) => Number(run('python3', ['-c', 'import sys,zlib; sys.stdout.write(str(zlib.crc32(bytes.fromhex(sys.stdin.read()))))'], { input: b.toString('hex') }));
  const bad = (change) => { const c = Buffer.from(good.curves); return { looks: good.looks, curves: change(c) ?? c }; };
  const reserved = bad((c) => {
    for (let i = 0; i < 4; i++) c[16 + 8 * i + 7] |= 0x10;
    c.writeUInt32LE(zcrc(c.subarray(16)), 8);
  });
  const badLooks = Buffer.from(good.looks); badLooks[16] ^= 1;
  /* [name, card files, looks loaded (version, n) or null = refused, curves applied (null: depends on the slot)] */
  const list = [
    ['v3, no CURVES.BIN', files(4, {}, { v3: true }), [3, 4], false],
    ['v3 with curves', files(4, { rgb }, { v3: true }), [3, 4], true],
    ['v4, no CURVES.BIN', files(4), [4, 4], false],
    ['curves, 1 look', files(1, { rgb }), [4, 1], null],
    ['curves, 4 looks', good, [4, 4], true],
    ['curves, 32 looks', files(32, { rgb }), [4, 32], true],
    ['wrong CRC', bad((c) => { c[c.length - 1] ^= 1; }), [4, 4], false],
    ['bad magic', bad((c) => { c[0] ^= 1; }), [4, 4], false],
    ['version 2', bad((c) => { c[4] = 2; }), [4, 4], false],
    ['count 3 of 4', bad((c) => { c[6] = 3; }), [4, 4], false],
    ['reserved word', bad((c) => { c[12] = 1; }), [4, 4], false],
    ['cut by 8 B', bad((c) => c.subarray(0, c.length - 8)), [4, 4], false],
    ['header only, 10 B', bad((c) => c.subarray(0, 10)), [4, 4], false],
    ['1 B too long', bad((c) => Buffer.concat([c, Buffer.alloc(1)])), [4, 4], false],
    ['reserved nibble', reserved, [4, 4], false],
    ['bad LOOKS.BIN, good CURVES.BIN', { looks: badLooks, curves: good.curves }, null, false],
  ];
  for (const [name, card, meta, curves] of list) {
    const s = await toColorCreator(card);
    const { ptrs } = callGamma(s);
    const p = P(s);
    assert.equal(u32(s, p + 12), meta ? ((meta[0] << 16) | meta[1]) >>> 0 : 0, `${name}: looks meta`);
    const T = meta ? u32(s, p + 8) + card.looks.length + 288 : 0;
    const applied = meta !== null && ptrs[0] === T + 16;
    if (curves !== null) assert.equal(applied, curves, `${name}: curves applied`);
    if (!applied) assert.deepEqual(ptrs, [STD, STD, STD], `${name}: stock pointers`);
    console.log(`  [PASS] loader: ${name} (${card.curves?.length ?? 0} B): looks ${meta ? 'loaded' : 'refused'}, ${applied ? 'curve tables' : 'stock tables'}`);
    s.close();
  }
}

console.log('LOOK CURVES VERIFY PASS (emulator-only)');
