#!/usr/bin/env node
/**
 * om-emu verifier for feature_battery_pct (port/docs/battery_percent.md). All results emulator-only.
 *   OM_EMU_DIR=... node port/scripts/emu_harness/verify_battery_pct_emu.mjs <pct.edits.json> <raw.edits.json> [shots dir]
 * om-emu runs no battery task, so bp_sample is called with chosen counts, and the tap (A2) by calling the stock battery
 * check 0x6005f5af with the A/D call replaced.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { omEmu } from './om_emu.mjs';

const { openSession } = await import(omEmu('emu/host/session.mjs'));
const [PCT, RAW, SHOTS = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-battery-'))] = process.argv.slice(2);
assert.ok(PCT && RAW, 'usage: <pct.edits.json> <raw.edits.json> [shots dir]');
fs.mkdirSync(SHOTS, { recursive: true });
const ST = 0xa2682cec, CHARGER = 0xa2715d00;
const h = (x) => `0x${(x >>> 0).toString(16)}`;

async function open(edits) {
  const s = await openSession({ model: 'E140', patch: edits ? [edits] : [], say: () => {} });
  const o = { do: (...ts) => { for (const t of ts) { const q = s.step(t); assert.ok(q.ok, `${t}: ${q.error}`); } } };
  o.call = (req) => s.input({ type: 'debug', op: 'call', ...req }).debug;
  o.read = (a, n) => { const q = s.step(`read:${h(a)}:${n}`); assert.ok(q.ok, q.error); return Buffer.from(q.hex, 'hex'); };
  o.write = (a, hex) => o.do(`write:${h(a)}=${hex}`);
  if (edits) {
    const fn = parseInt(JSON.parse(fs.readFileSync(edits, 'utf8')).battery_pct.bp_sample, 16);
    o.sample = (counts, event = 0) => {
      const q = s.input({ type: 'debug', op: 'call', fn, regs: { d0: counts, d1: event }, frame: [0, 0] });
      assert.ok(q.debug?.ok, `call bp_sample: ${JSON.stringify(q).slice(0, 400)}`);
    };
  }
  o.state = () => { const b = o.read(ST, 0x12); return { magic: b[0], idx: b[1], pct: b[2], count: b.readUInt16LE(4), avg: b.readUInt16LE(6) }; };
  o.close = () => { const q = s.close(); assert.ok(q.ok, JSON.stringify(q.errors)); };
  o.do('write:0xa272e471=01', 'wait:2500');          // section 9 READY; section 6 data is loaded late
  /* leaving playback runs the stock battery panel update */
  o.shot = (name) => { const f = path.join(SHOTS, `${name}.png`); o.do('play', 'wait:1500', 'play', 'wait:1500', `shot:${f}`); return png(f); };
  return o;
}

function png(file) {
  const f = fs.readFileSync(file), idat = []; let w, hgt, ch;
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o), type = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n);
    if (type === 'IHDR') { w = d.readUInt32BE(0); hgt = d.readUInt32BE(4); ch = { 0: 1, 2: 3, 6: 4 }[d[9]]; }
    if (type === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * hgt);
  for (let y = 0; y < hgt; y++) {
    const kind = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= ch ? px[y * row + i - ch] : 0, b = y ? px[(y - 1) * row + i] : 0, c = i >= ch && y ? px[(y - 1) * row + i - ch] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      px[y * row + i] = raw[y * (row + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind];
    }
  }
  return { w, h: hgt, ch, px };
}
/* bounding box of the pixels that differ, or null */
function diff(a, b) {
  let box = null;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const i = (y * a.w + x) * a.ch;
    if (a.px.compare(b.px, i, i + a.ch, i, i + a.ch) === 0) continue;
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return box;
}
const inDigits = (box) => box && box[0] >= 2 && box[1] >= 20 && box[2] <= 41 && box[3] <= 42;
const pass = (t) => console.log(`[PASS] ${t}`);

/* 1. the state bytes are zero at boot and stock code leaves them alone */
let stock;
{
  const o = await open(null);
  assert.equal(o.read(ST, 0x14).toString('hex'), '00'.repeat(0x14), 'state is zero at boot');
  o.write(ST, '5a'.repeat(0x14));
  o.do('info', 'wait:500', 'menu', 'wait:500', 'menu', 'wait:500', 's1', 'wait:400', 's2', 'wait:1500', 'play', 'wait:800', 'play', 'wait:800');
  assert.equal(o.read(ST, 0x14).toString('hex'), '5a'.repeat(0x14), 'state untouched');
  o.close();
  const c = await open(null);
  stock = c.shot('stock');
  c.close();
  pass('1. RAM 0xa2682cec..0xa2682cff: zero at boot, untouched by stock (menu, INFO, shutter, playback)');
}

/* 2. sample routine */
{
  const o = await open(PCT);
  o.sample(800, 1); assert.equal(o.state().magic, 0, 'event byte != 0 is ignored');
  o.sample(100); o.sample(1500); assert.equal(o.state().magic, 0, 'out of range is ignored');
  o.write(CHARGER, '01'); o.sample(800); assert.equal(o.state().magic, 0, 'charging: no first sample'); o.write(CHARGER, '00');
  o.sample(778);
  let q = o.state(); assert.deepEqual([q.magic, q.count, q.avg], [0xb5, 778, 778 * 16], 'seed'); const first = q.pct;
  assert.equal(first, 87, `778 counts -> ${first} %`);
  o.sample(860); o.sample(700); q = o.state(); assert.deepEqual([q.count, q.pct], [778, first], 'median drops single outliers');
  o.write(CHARGER, '01'); for (let i = 0; i < 6; i++) o.sample(850); assert.deepEqual(o.state(), q, 'charging does not feed the state'); o.write(CHARGER, '00');
  let last = q.pct;
  for (let i = 0; i < 25; i++) { o.sample(740); const p = o.state().pct; assert.ok(p === last || p === 1 || p <= last - 2, `hysteresis ${last} -> ${p}`); last = p; }
  q = o.state(); assert.equal(q.count, 740); assert.ok(Math.abs(q.avg - 740 * 16) <= 3, `average ${q.avg}`); assert.ok(last < first - 20);
  for (let i = 0; i < 30; i++) o.sample(880); assert.equal(o.state().pct, 100, 'top');
  for (let i = 0; i < 40; i++) o.sample(500); assert.equal(o.state().pct, 1, 'bottom');
  /* the curve itself: a cleared magic makes the next sample seed ring and average, so pct is the table value */
  const seeded = (c) => { o.write(ST, '00'); o.sample(c); return o.state().pct; };
  for (const [c, p] of [[560, 1], [644, 5], [716, 30], [748, 60], [792, 100], [558, 1], [400, 1], [1023, 100]]) {
    assert.equal(seeded(c), p, `${c} counts`);
  }
  let prev = 0;
  for (let c = 556; c <= 800; c += 2) { const p = seeded(c); assert.ok(p >= prev, `curve falls at ${c}: ${prev} -> ${p}`); prev = p; }
  o.close();
  pass(`2. bp_sample: filters, seed, median, average, hysteresis, ends, anchors, curve never falls (778 -> ${first} %, 740 -> ${last} %)`);
}

/* 3. display */
{
  let o = await open(PCT);
  const none = o.shot('pct_nosample');
  assert.equal(o.state().magic, 0);
  const n = diff(stock, none);
  assert.equal(n, null, `no sample: same picture as stock, differs in ${n}`);
  o.sample(778);
  const some = o.shot('pct_778'), d = diff(none, some);
  assert.ok(inDigits(d), `digits drawn under the icon, box ${d}`);
  o.close();
  o = await open(RAW);
  o.sample(854);
  const raw = o.shot('raw_854'), r = diff(stock, raw);
  assert.ok(inDigits(r), `raw count drawn under the icon, box ${r}`);
  o.close();
  pass(`3. display: no sample = stock picture; percent box ${d}; raw box ${r}; pictures in ${SHOTS}`);
}
/* 4. tap A2 (section 9, test 2): the stock battery check with the A/D call replaced by `mov 854,d0` */
for (const edits of [PCT, RAW]) {
  const o = await open(edits);
  o.write(0x6005f67b, '2c5603cbcb');
  o.write(0xa2715cc2, '64');
  const check = (event) => {
    const q = o.call({ fn: 0x6005f5af, frame: [0, 0], scratch: 8, mem: [['scratch', `02${event}`]], regs: { a0: 'scratch' } });
    /* the isolated call ends in a fault inside the stock event code, also on stock */
    assert.ok(q?.ok || q?.error?.type === 'CallFault', JSON.stringify(q).slice(0, 600));
  };
  check('01');
  assert.equal(o.state().magic, 0, 'tap: event byte 1 leaves the state alone');
  check('00');
  const q = o.state();
  assert.deepEqual([q.magic, q.count], [0xb5, 852], 'tap: 854 >> 2 << 2 = 852');
  const before = o.read(ST, 0x14).toString('hex');
  check('01');
  assert.equal(o.read(ST, 0x14).toString('hex'), before, 'tap: event 1 leaves a filled state alone');
  o.close();
}
pass('4. tap A2: stock check with event 0 stores 852, event 1 changes nothing (percent and raw builds)');

/* 5. section 9, test 3: event 259 from any other caller */
{
  const o = await open(PCT);
  const regs = { d0: 259, d1: 0x11, a0: 0x22, a1: 0x33 };
  for (const d0 of [259, 258]) {
    const q = o.call({ fn: 0x6017430c, frame: [0, 4], stops: [0x60161299], regs: { ...regs, d0 } });
    assert.ok(q?.ok && q.end === 'stop', JSON.stringify(q).slice(0, 600));
    for (const [r, v] of Object.entries({ ...regs, d0 })) assert.equal(Number(q.regs[r]), v, `${r} at 0x60161299`);
    assert.equal(o.state().magic, 0, `event ${d0} from another caller is ignored`);
  }
  o.close();
  pass('5. tap A2: other callers keep d0, d1, a0, a1 at 0x60161299 and leave the state alone');
}
console.log('all battery_pct checks passed (emulator-only)');
