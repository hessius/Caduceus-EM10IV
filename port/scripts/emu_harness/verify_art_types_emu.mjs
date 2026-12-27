#!/usr/bin/env node
/**
 * feature_art_types verifier (port/docs/v0.5.2_probe_looks.md), emulator-only.
 * Stock: the movie list has one row per ART filter. Patched: the same 40 rows as P/A/S/M, a type II row is selected and
 * stored (sid 111 + type sid) and is the current row when the list opens again. P mode is unchanged.
 * With type switches off (Jesper's camera hides 1.2, 3.2, 5.2, 6.1) stock drops the rows in the Picture Mode list and the
 * ART dial list; patched, all types stay listed in P, movie and the ART dial list.
 * ART dial position (sid 26 = 69): same with its own table. Second strip (sid 3544): stock lists one row per filter with the
 * type used last; patched it lists every type in P, movie and ART, opens on the current one, and OK stores filter + type.
 */
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = tp('art_types.json');
const py = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
json.dump(b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['art_types'])[0], open(sys.argv[1], 'w'))
`, EDITS], { cwd: ROOT, encoding: 'utf8' });
assert.equal(py.status, 0, py.stderr);

const MODEL_NEW = 0x60dced16;   // (d0 = 0, a0 = &sid) -> a0 = list model: +88 count, +90 current, +100 values
const STRIP_OK = 0x60ddf358;     // (a0 = model, d0 = 36876 OK, d1 = 0)
const MOVIE = 76, P_MODE = 3;
const V = (pm, type) => (pm << 8) | type;

async function run(patch, mode, fn) {
  const s = await openSession({ model: 'E140', patch, say: () => {} });
  const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  const rd = (a, n) => Buffer.from(st(`read:0x${a.toString(16)}:${n}`).hex, 'hex');
  const list = (sid = 111) => {
    const id = Buffer.alloc(4); id.writeUInt32LE(sid);
    const r = s.input({ type: 'debug', op: 'call', fn: MODEL_NEW, frame: [0xe0, 16], limit: 3000000, regs: { d0: 0, a0: 'scratch' },
      mem: [['scratch', id.toString('hex')]], scratch: 64 });
    assert.equal(r.debug?.end, 'return', JSON.stringify(r).slice(0, 300));
    const m = parseInt(r.debug.regs.a0, 16) >>> 0, n = rd(m + 88, 2).readUInt16LE(0);
    const b = rd(rd(m + 100, 4).readUInt32LE(0), 4 * n);
    return { m, rows: Array.from({ length: n }, (_, i) => b.readUInt32LE(4 * i)), cur: rd(m + 90, 2).readUInt16LE(0) };
  };
  st('wait:1500');
  st(`SET:26=${mode}`);
  st('wait:300');
  // OK on row idx of a strip model
  const ok = (m, idx) => {
    st(`write:0x${(m + 90).toString(16)}=${Buffer.from([idx & 255, idx >> 8]).toString('hex')}`);
    const r = s.input({ type: 'debug', op: 'call', fn: STRIP_OK, frame: [0xf0, 16], limit: 3000000, regs: { d0: 36876, d1: 0, a0: m } });
    assert.equal(r.debug?.end, 'return', JSON.stringify(r).slice(0, 300));
  };
  const out = await fn(st, list, (id) => st(`setting:${id}`).setting.value, ok);
  s.close();
  return out;
}

const pStock = await run([], P_MODE, (st, list) => list());
const mStock = await run([], MOVIE, (st, list) => list());
assert.equal(pStock.rows.length, 40);
assert.equal(mStock.rows.length, 25);
assert.ok(!mStock.rows.includes(V(8, 2)) && pStock.rows.includes(V(8, 2)), 'stock: Pop Art II only in P/A/S/M');
const noPtr = ({ rows, cur }) => ({ rows, cur });
assert.deepEqual(noPtr(await run([EDITS], P_MODE, (st, list) => list())), noPtr(pStock), 'P mode unchanged');
await run([EDITS], MOVIE, (st, list, val) => {
  const l0 = list();
  assert.deepEqual(noPtr(l0), noPtr(pStock), 'movie rows and current row = P mode');
  const open = ['menu', 'right', 'down', 'ok'];
  for (const t of open) st(t);
  for (let i = l0.cur; i < l0.rows.indexOf(V(8, 2)); i++) st('down');
  st('ok');
  st('wait:300');
  assert.deepEqual([val(111), val(363)], [8, 2], 'Pop Art II stored');
  assert.equal(list().rows[list().cur], V(8, 2), 'current row = Pop Art II');
  st('ok');
  for (let i = l0.rows.indexOf(V(8, 2)); i < l0.rows.indexOf(V(10, 2)); i++) st('down');
  st('ok');
  st('wait:300');
  assert.deepEqual([val(111), val(366)], [10, 2], 'Pale&Light II stored');
  assert.equal(list().rows[list().cur], V(10, 2));
  st('ok');
  for (let i = l0.rows.indexOf(V(10, 2)); i > 2; i--) st('up');
  st('ok');
  st('wait:300');
  assert.equal(val(111), 1, 'back to Natural');
  assert.equal(list().cur, 2);
});
const OFF = [[1051, V(8, 2), 363002], [1053, V(10, 2), 366002], [1055, V(12, 2), 364002], [1056, V(13, 1), 365001]];
const hide = (st) => { for (const [sid] of OFF) st(`SET:${sid}=0`); };
const ART_DIAL = 5095;
const artAll = await run([], P_MODE, (st, list) => list(ART_DIAL).rows);
assert.equal(artAll.length, 31);
await run([], P_MODE, (st, list) => {
  hide(st);
  assert.deepEqual(list().rows, pStock.rows.filter((v) => !OFF.some((o) => o[1] === v)), 'stock Picture Mode list drops switched-off types');
  assert.deepEqual(list(ART_DIAL).rows, artAll.filter((v) => !OFF.some((o) => o[2] === v)), 'stock ART dial list drops switched-off types');
});
for (const mode of [P_MODE, MOVIE]) {
  await run([EDITS], mode, (st, list) => {
    assert.deepEqual(list(ART_DIAL).rows, artAll, 'ART dial list unchanged with all switches on');
    hide(st);
    assert.deepEqual(list().rows, pStock.rows, 'every type listed with switches off');
    assert.deepEqual(list(ART_DIAL).rows, artAll, 'every type in the ART dial list with switches off');
  });
}
const ART_MODE = 69, STRIP = 3544;
const artTwo = [V(8, 1), V(8, 2)];
await run([], ART_MODE, (st, list) => {
  assert.deepEqual(list().rows, artTwo);
  hide(st);
  assert.deepEqual(list().rows, [V(8, 1)], 'stock ART dial position drops switched-off types');
});
await run([EDITS], ART_MODE, (st, list) => {
  hide(st);
  assert.deepEqual(list().rows, artTwo, 'ART dial position lists every type with switches off');
});
// strip values are type << 16 | filter
const strip = (v) => (v >= 0x100 && v !== 0x13fb ? ((v & 0xff) << 16) | (v >> 8) : v);
const stripAll = pStock.rows.filter((v) => v !== 20).map(strip);
const stripStock = await run([], P_MODE, (st, list) => list(STRIP).rows);
assert.equal(stripStock.length, 23);
assert.ok(!stripStock.includes(0x20008), 'stock strip: one row per filter');
for (const mode of [P_MODE, MOVIE, ART_MODE]) {
  await run([EDITS], mode, (st, list, val, call) => {
    hide(st);
    assert.deepEqual(list(STRIP).rows, stripAll, `strip lists every type (sid 26 = ${mode})`);
    if (mode === ART_MODE) return;
    for (const [pm, type, sid] of [[8, 2, 363], [10, 2, 366], [12, 2, 364], [13, 1, 365], [13, 2, 365], [27, 3, 663], [60, 2, 1454], [9, 0, 0], [1, 0, 0]]) {
      const l = list(STRIP), v = type << 16 | pm;
      call(l.m, l.rows.indexOf(v));
      st('wait:300');
      assert.equal(val(111), pm, `strip OK stores filter ${pm}`);
      if (sid) assert.equal(val(sid), type, `strip OK stores type ${pm}/${type}`);
      const l2 = list(STRIP);
      assert.equal(l2.rows[l2.cur], v, `strip opens on ${pm}/${type}`);
    }
  });
}
console.log('verify_art_types_emu: PASS (all 31 ART types listed in P, movie, ART dial and the second strip with type switches off; types selectable in movie) (emulator-only)');
