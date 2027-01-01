#!/usr/bin/env node
/**
 * --mix-scale verifier (port/docs/v0.5.2_mix_range.md), emulator-only: direct fs_apply calls in om-emu.
 *
 * Builds (dev): base (no option), mix (--mix-scale), mix2 (--mix-scale --mix-scale2), st (mix + selftest).
 *   - scale 0 is bit-identical to the build without the option while every packed |x| <= 511
 *   - scale 1 / 2 match the JS reference (N = M + ((la*dA + lb*dB + (64>>s)) >> (7-s)), then ccm_pack)
 *   - unknown / too large scale, zero matrix, packed |x| beyond +-511 (black on the camera) -> the mix is weakened in 1/8 steps until it fits
 *   - d2/d3/a2/a3: the call op fails with 'bad return state' if fs_apply changes them
 *   - selftest INFO line reports the loaded looks' max matrixScale and the build's
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const PY = `
import sys, json, struct, zlib
from pathlib import Path
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness']
import build_em10iv as b, make_looks_bin as m
out = Path(sys.argv[1])
cfg = b.load_cfg(); stock, comps, bk = b.check_stock_and_decode(cfg)
builds = {'mix': b.TARGETS['mix_scale'], 'mix2': b.TARGETS['mix_scale2']}
builds['base'] = [x for x in builds['mix'] if x != 'feature_mix_scale']
builds['st'] = ['feature_sec1_ext', 'feature_sd_loader', 'feature_sec6_ext', 'feature_caduceus', 'feature_mix_scale', 'feature_selftest']
for name, mods in builds.items():
    spec = b.build_dev_modules(cfg, bk[0x100]['dec'], mods, film_entry='both')[0]
    (out / f'mix_{name}.json').write_text(json.dumps(spec))
mats = [[6,-10,4,-6,-8,4], [0,128,0,0,128,0], [-90,20,44,-100,10,127], [-256,100,-200,-100,60,-90],
        [6,-10,4,-6,-8,4], [6,-10,4,-6,-8,4], [0]*6, [-128]*6]
looks = [{'name': f'mix {i}', 'matrix': v, 'flags': 3, 'slot_mask': 3} for i, v in enumerate(mats)]
looks[6]['matrix_scale'] = 1
buf = bytearray(m.build_looks_bin(looks, force_v4=True))
ext = 64 + 64 * len(looks)
buf[ext + 16 * 4 + 10] = 3
buf[ext + 16 * 5 + 10] = 255
struct.pack_into('<I', buf, 32, zlib.crc32(bytes(buf[ext:])) & 0xffffffff)
struct.pack_into('<I', buf, 16, zlib.crc32(bytes(buf[:16] + buf[20:ext])) & 0xffffffff)
(out / 'mix_looks.bin').write_bytes(bytes(buf))
`;
const DIR = tp('mix');
fs.mkdirSync(DIR, { recursive: true });
const py = spawnSync('python3', ['-c', PY, DIR], { cwd: ROOT, encoding: 'utf8' });
assert.equal(py.status, 0, py.stderr);
const LOOKS = path.join(DIR, 'mix_looks.bin');
const looksBytes = fs.readFileSync(LOOKS);
const N_LOOKS = looksBytes.readUInt16LE(24);
const ext = Array.from({ length: N_LOOKS }, (_, i) => {
  const e = looksBytes.subarray(64 + 64 * N_LOOKS + 16 * i, 64 + 64 * N_LOOKS + 16 * (i + 1));
  return { scale: e[10], l: Array.from({ length: 6 }, (_, k) => e.readInt8(1 + k)) };
});
assert.deepEqual(ext.map((e) => e.scale), [0, 1, 1, 2, 3, 255, 1, 1], 'writer matrixScale');
assert.deepEqual(ext[1].l, [0, 64, 0, 0, 64, 0], 'swap bytes');

const s16 = (x) => (x << 16) >> 16;
const u16 = (a) => a.map((v) => v & 0xffff);
function ref(M0, { scale, l }, build) {
  const M = M0.map(s16);
  const s = build.max ? scale : 0;
  if (s > build.max || l.some((v) => v < -64 || v > 64) || l.every((v) => v === 0)) return u16(M);
  const [l01, l02, l10, l12, l20, l21] = l;
  for (let fit = 8; fit > 0; fit--) {
  const n = (ij, aj, bj, la, lb) => M[ij] + (((la * (M[aj] - M[ij]) + lb * (M[bj] - M[ij]) + (64 >> s)) >> (7 - s)) * fit >> 3);
  const N = [0, n(1, 4, 7, l01, l02), n(2, 5, 8, l01, l02), n(3, 0, 6, l10, l12), 0, n(5, 2, 8, l10, l12), n(6, 0, 3, l20, l21), n(7, 1, 4, l20, l21), 0];
  const P = new Array(9).fill(0);
  P[1] = N[1] & ~1; P[2] = N[2]; P[0] = 128 - (s16(P[1]) + s16(P[2]));
  let p3 = N[3], p5 = N[5];
  if ((s16(p3) + s16(p5)) & 1) { p3 &= ~1; p5 &= ~1; }
  P[3] = p3; P[5] = p5; P[4] = 128 - (s16(p3) + s16(p5));
  P[6] = N[6]; P[7] = N[7] & ~1; P[8] = 128 - (s16(P[6]) + s16(P[7]));
  if (!P.some((v) => Math.abs(s16(v)) > build.limit)) return u16(P);
  }
  return u16(M);
}

const STOCK_M = [150, -16, -6, -10, 148, -10, -4, -20, 152];
const WB_M = [332, -115, -89, -40, 210, -42, 10, -130, 248];
const BIG_M = [1528, -700, -700, -700, 1528, -700, -700, -700, 1528];
// swap moves row R into row B: N6 = M0, so these sit exactly on / just beyond the 511 limit
const EDGE = [511, 512, -511, -512].map((v) => [v, v > 0 ? -200 : 400, 128 - v - (v > 0 ? -200 : 400), ...STOCK_M.slice(3)]);

const hex = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => b.writeUInt16LE(v & 0xffff, 2 * i)); return b.toString('hex'); };
const unhex = (h) => { const b = Buffer.from(h, 'hex'); return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16LE(2 * i)); };

function fsApplyAddr(edits) {
  for (const e of JSON.parse(fs.readFileSync(edits, 'utf8')).edits) {
    const m = /fs_apply=(0x[0-9a-fA-F]+)/.exec(e.why || '');
    if (m) return Number(m[1]);
  }
  throw new Error('no fs_apply in edits');
}

const card = path.join(DIR, 'card.bin');
const made = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140'], { cwd: ROOT, encoding: 'utf8' });
assert.equal(made.status, 0, made.stderr);

async function session(name, cardPut, cardGet, fn) {
  const c = path.join(DIR, `card_${name}.bin`);
  fs.copyFileSync(card, c);
  const s = await openSession({ model: 'E140', patch: [path.join(DIR, `mix_${name}.json`)], card: c, cardPut, cardGet, say: () => {} });
  let ok = false;
  try {
    await fn(s);
    ok = true;
  } finally {
    const sum = s.close();
    if (ok) assert.equal(sum.ok, true, JSON.stringify(sum.errors));
  }
}
const step = (s, x) => { const r = s.step(x); assert.equal(r.ok, true, `step ${x} failed`); return r; };

const results = {};
let checks = 0;
for (const [name, build] of [['base', { max: 0, limit: Infinity }], ['mix', { max: 1, limit: 511 }], ['mix2', { max: 2, limit: 511 }]]) {
  const fn = fsApplyAddr(path.join(DIR, `mix_${name}.json`));
  results[name] = {};
  await session(name, [`EM10MOD\\LOOKS.BIN=${LOOKS}`], [], async (s) => {
    for (const t of ['wait:1500', 's1', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu']) step(s, t);
    for (let slot = 0; slot < N_LOOKS; slot++) {
      step(s, `SET:617=${slot}`);
      const ms = [STOCK_M, WB_M, BIG_M, ...(slot === 1 ? EDGE : [])];
      ms.forEach((M, mi) => {
        const r = s.input({
          type: 'debug', op: 'call', fn, frame: [0xf0, 128], scratch: 0x4000,
          regs: { a0: 'scratch', d2: 0x12345678, d3: 0x23456789, a2: 0x3456789a, a3: 0x456789ab },
          mem: [['scratch+0x000c', '=scratch+0x1000'], ['scratch+0x1050', hex(M)]],
          read: [['scratch+0x1050', 18]],
        });
        assert.equal(r.debug?.ok, true, `${name} slot ${slot}: ${JSON.stringify(r)}`);
        const got = unhex(r.debug.reads[0].hex);
        assert.deepEqual(got, ref(M, ext[slot], build), `${name} slot ${slot} (scale ${ext[slot].scale}) M#${mi}`);
        results[name][`${slot}/${mi}`] = got;
        checks++;
      });
    }
  });
  console.log(`  [PASS] ${name}: fs_apply matches the reference on ${N_LOOKS} looks (emulator-only)`);
}

// Scale 0 = today exactly; spot checks that the cases really are what their names say (not vacuous).
for (const mi of [0, 1]) {
  for (const b of ['mix', 'mix2']) assert.deepEqual(results[b][`0/${mi}`], results.base[`0/${mi}`], `scale 0 ${b} != base`);
}
const stock = u16(STOCK_M);
assert.notDeepEqual(results.mix['1/0'], stock, 'scale 1 swap applied');
assert.deepEqual(results.mix['3/0'], stock, 'scale 2 look is stock on a scale-1 build');
assert.notDeepEqual(results.mix2['3/0'], stock, 'scale 2 applied on the probe build');
for (const k of ['4/0', '5/0', '6/0']) for (const b of ['mix', 'mix2']) assert.deepEqual(results[b][k], stock, `${b} ${k} stock`);
const peak = (a) => Math.max(...a.map((v) => Math.abs(s16(v))));
for (const b of ['mix', 'mix2']) {
  assert.deepEqual(results[b]['7/2'], u16(BIG_M), `${b}: stock matrix itself over the limit -> stock`);
  // probe look 5 (-128 on all six) at full strength exceeds +-511: weakened, still applied, every coefficient inside
  assert.ok(peak(ref(WB_M, ext[7], { max: 1, limit: Infinity })) > 511, 'look 7 must exceed the limit at full strength');
  assert.notDeepEqual(results[b]['7/1'], u16(WB_M), `${b}: weakened mix still applied`);
  assert.ok(peak(results[b]['7/1']) <= 511, `${b}: weakened mix fits`);
  const full = [3, 4, 5, 6].map((i) => results[b][`1/${i}`].join() === ref(EDGE[i - 3], ext[1], { max: 1, limit: Infinity }).join());
  assert.deepEqual(full, [true, false, true, false], `${b}: limit edge 511/512`);
}
console.log(`  [PASS] scale 0 bit-identical to base; unknown -> stock; over-limit -> weakened; limit edge +-511 (${checks} calls)`);

const txt = path.join(DIR, 'selftest.txt');
fs.writeFileSync(path.join(DIR, 'empty.txt'), '');
await session('st', [`EM10MOD\\LOOKS.BIN=${LOOKS}`, `EM10MOD\\SELFTEST.TXT=${path.join(DIR, 'empty.txt')}`], [`EM10MOD\\SELFTEST.TXT=${txt}`],
  async (s) => { step(s, 'wait:3000'); });
const report = fs.readFileSync(txt, 'latin1');
assert.match(report, /INFO mix scale looks 000000ff build 00000001/i, report);
assert.match(report, /RESULT pass \S+ fail 0+\r?\n/i, report);
console.log('  [PASS] selftest INFO mix scale line, RESULT fail 0 (emulator-only)');
console.log('verify_mix_scale_emu: PASS');
