#!/usr/bin/env node
/**
 * om-emu verifier for feature_live_info (--live-info, port/docs/live_info.md). All results emulator-only.
 *   node port/scripts/emu_harness/verify_live_info_emu.mjs [case ...]      E140_EDITS: test a given edits.json
 *   LIVE_INFO_SHOTS=<folder>: keep the screenshots
 * Builds once, then runs each case in its own process. The emulator has no autofocus: the focus distance is written into the lens
 * record, and the meter's code for each autofocus picture is called with a made-up record. What the camera measures needs a camera.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { openSession } = await import('./e140_session.mjs');
const TMP = process.env.LIVE_INFO_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-liveinfo-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json'), SHOTS = process.env.LIVE_INFO_SHOTS || TMP;
/* the hooks in the autofocus: where each jumps, and the calls it makes before it jumps back: [target, ...] */
const hook = (site) => {
  const e = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits, at = site + Buffer.from(e.find((x) => +x.addr === site).new, 'hex').readInt32LE(1);
  const c = e.find((x) => +x.addr <= at && at < +x.addr + x.new.length / 2), b = Buffer.from(c.new, 'hex').subarray(at - c.addr), to = [];
  for (let i = 0; i < 48;) {
    if (b[i] === 0xdd) { to.push(at + i + b.readInt32LE(i + 1)); i += 7; } else if (b[i] === 0xcd) { to.push(at + i + b.readInt16LE(i + 1)); i += 5; }
    else if (b[i] === 0xdc) { to.push(at + i + b.readInt32LE(i + 1)); break; } else i += b[i] === 0xf8 ? 3 : 2;     /* add sp; cmp 0,d0; mov (n,sp) and beq */
  }
  return to;
};
const STOCK_START = '93f1e21cfac80017c923fca0', STOCK_STOP = 'fca1c06f78a29018f17482f060';
const FUNC = 0x7c0f, LI = 0xa2794890, AF = 0x622c3ecc, H3 = 44 + 2 * 544, INF = 0xffffffff;
const h = (x) => `0x${(x >>> 0).toString(16)}`;
const le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };

async function open(name, device = 'tft', x = {}, used = false) {
  const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {}, device, strict: 'on', ...x }), o = {};
  o.ok = (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; };
  o.do = (...ts) => { for (const t of ts) o.ok(t); };
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.w = (a, v) => o.ok(`write:${h(a)}=${le(v)}`);
  o.call = (fn, regs) => { const q = s.input({ type: 'debug', op: 'call', fn, regs }); assert.ok(q.debug?.ok, `${name}: call ${h(fn)}`); return q.debug.regs; };
  o.on = () => parseInt(o.call(0x6005e96f, { d0: 0xf5f1, d1: 18, a0: 0 }).d0, 16) & 0xff;
  o.now = () => { const b = o.read(LI, 48); return { dist: b.readUInt32LE(0), depth: b.readUInt32LE(4), bar: b[13], lit: b[14], peak: b[15] }; };
  o.shot = (t) => { const f = path.join(SHOTS, `${name}_${t}.png`); o.ok(`shot:${f}`); return f; };
  o.lens = () => parseInt(o.call(0x601f23d8, { d0: 0 }).a0, 16);
  o.dist = (mm) => { o.w(o.lens() + 12, mm); o.do('wait:900'); };
  /* the autofocus's record, in memory from the camera's own pool */
  o.record = () => { const r = parseInt(o.call(0x60022782, { d0: 4096 }).a0, 16); for (let i = 0; i < 4096; i += 256) o.ok(`write:${h(r + i)}=${'00'.repeat(256)}`); o.w(r, 0xdeadbeef); o.w(AF, r); return r; };
  /* one evaluated picture: order 0x1100 = S-AF after a half-press; numbers {index: value}, all others 0 */
  const [first, fn, back] = hook(0x606884a6), put = {};
  assert.deepEqual([first, back], [0x60688f56, 0x606884ab], 'the stock evaluation runs first');
  o.picture = (r, numbers, { order = 0x1700, grid = 11, size = [189, 132] } = {}) => {
    const at = r + 3000, mode = r + 3100;
    o.w(r + 4, at); o.ok(`write:${h(at)}=${le(order)}`); o.w(0xa2786d78, grid << 16 | grid); o.w(0x622bffc8, mode);
    for (const [i, v] of [[6, grid], [7, grid], [9, size[0]], [10, size[1]]]) o.ok(`write:${h(mode + 2 * i)}=${le(v).slice(0, 4)}`);
    for (const i of Object.keys(put)) { o.w(r + H3 + 4 * i, 0); delete put[i]; }
    for (const [i, v] of Object.entries(numbers)) { o.w(r + H3 + 4 * i, v); put[i] = v; }
    o.call(fn, {});
  };
  o.press = () => o.do('rec', 'wait:600');
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); assert.deepEqual(q.strict.findings, [], 'memory rules'); };
  o.do('wait:1500', ...(used ? [] : [`SET:48=${FUNC}`]), 'wait:300');
  if (!used) assert.equal(o.on(), 0, 'off in a new camera');
  return o;
}

/* ---- screenshots ---- */
function png(file) {
  const f = fs.readFileSync(file), idat = []; let w, hgt, ch;
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o), type = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n);
    if (type === 'IHDR') { w = d.readUInt32BE(0); hgt = d.readUInt32BE(4); ch = { 0: 1, 2: 3, 6: 4 }[d[9]]; }
    if (type === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * hgt);
  for (let y = 0; y < hgt; y++) for (let i = 0; i < row; i++) {
    const a = i >= ch ? px[y * row + i - ch] : 0, b = y ? px[(y - 1) * row + i] : 0, c = i >= ch && y ? px[(y - 1) * row + i - ch] : 0;
    const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
    px[y * row + i] = raw[y * (row + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][raw[y * (row + 1)]];
  }
  return { w, h: hgt, ch, px };
}
/* the box around every different point in units of the camera's screen, or null; the ISO value at the right edge blinks */
function differ(a, b, wide) {
  const [p, q] = [png(a), png(b)]; let box = null;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w * 0.88; x++) for (let c = 0; c < p.ch; c++) {
    const i = (y * p.w + x) * p.ch + c;
    if (p.px[i] !== q.px[i]) box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return box && box.map((v, i) => Math.round(v * [wide, 480][i % 2] / [p.w, p.h][i % 2]));
}

const CASES = {
  async numbers(n) {
    const o = await open(n); o.press(); assert.equal(o.on(), 1); assert.equal(o.now().dist, 8000, 'the emulator\'s lens');
    /* f 25 mm, F5.6 (APEX 1276), 0.015 mm: the same formula in floating point */
    const f = parseInt(o.call(0x600f94d9, {}).d0, 16) & 0xffff, av = parseInt(o.call(0x6005e96f, { d0: 0xa03a, d1: 0, a0: 0 }).d0, 16) & 0xffff;
    const H = f * f / (2 ** (av / 512) * 0.015), dof = (s) => s - f >= H ? INF : Math.max(1, s * H / (H - s + f) - s * H / (H + s - f));
    for (const s of [325, 77, 1234, 5000, 1000000, INF]) {
      o.dist(s); const r = o.now(), want = s === INF ? INF : dof(s); assert.equal(r.dist, s);
      if (want === INF) assert.equal(r.depth, INF, `${s}`); else assert.ok(Math.abs(r.depth - want) <= 1 + want / 200, `depth at ${s}: ${r.depth}, not ${want}`);
    }
    /* the lens code stores a fifth of the distance for a moment: seen once, it is not shown */
    o.dist(2000); o.w(o.lens() + 12, 0); o.do('wait:900'); assert.equal(o.now().dist, 0, 'no distance: nothing');
    o.close(); return 'focus distances from 77 mm to infinity, depth of field as calculated, nothing without a distance';
  },
  async meter(n) {
    const o = await open(n); o.press(); const r = o.record(); o.do('wait:500'); assert.equal(o.now().bar, 0, 'no numbers yet');
    for (const [v, lit, peak] of [[1000, 0, 0], [20000, 5, 0], [60000, 8, 0], [200000, 10, 0], [30000, 6, 10]]) {
      o.picture(r, { 60: v }); o.do('wait:400'); const q = o.now(); assert.deepEqual([q.bar, q.lit, q.peak], [1, lit, peak], `${v}: ${q.lit} ${q.peak}`);
    }
    o.do('wait:4500'); assert.equal(o.now().bar, 0, 'gone 3 s after the last picture');
    /* one point: only its own number counts */
    o.do('left', 'info', 'up', 'up', 'info', 'left', 'down', 'ok', 'wait:500');
    const [area, point] = [0x84d1, 0x88b2].map((p) => parseInt(o.call(0x6005e96f, { d0: p, d1: 0, a0: 0 }).d0, 16)); assert.notEqual(area & 0xff, 2); assert.equal(point & 0xffff, 70);
    const lit = (...x) => { o.picture(r, ...x); o.do('wait:400'); return o.now().lit; };
    assert.equal(lit({ 60: 900000, 70: 20000 }), 5, 'the chosen point');
    /* point 70 is row 6, column 4: in a 12 x 12 picture areas 76, 77, 88, 89; areas 53 lines high instead of 132 count 2.5 times */
    for (const i of [76, 77, 88, 89]) assert.equal(lit({ 70: 900000, 75: 900000, 78: 900000, 87: 900000, 90: 900000, [i]: 8000 }, { grid: 12, size: [189, 53] }), 5, `12 x 12: ${i}`);
    assert.equal(lit({ 0: 20000, 70: 900000 }, { grid: 1 }), 5, 'a single area');
    /* an S-AF run past the sharpest place: afterwards the bar shows that place, still without a new picture, until the next one */
    const saf = { order: 0x1100, grid: 12 }; lit({ 70: 5000 });
    for (const v of [300, 1000, 9000, 1000]) o.picture(r, { 76: v }, saf);
    o.do('wait:600'); assert.equal(o.now().lit, 10, 'focus reached'); o.do('wait:6000'); assert.deepEqual([o.now().bar, o.now().lit], [1, 10], 'stays while half-pressed');
    assert.equal(lit({ 70: 20000 }), 5, 'after the release'); o.do('wait:1500');
    for (const v of [200, 300, 200]) o.picture(r, { 76: v }, saf);
    o.do('wait:600'); assert.equal(o.now().lit, 3, 'the next run starts anew');
    /* C-AF half-pressed: the same correction, but always the last picture */
    for (const order of [0x1200, 0x1202]) {
      const caf = { order, grid: 12 }; assert.equal(lit({ 76: 9000 }, caf), 10, 'C-AF, sharp'); assert.equal(lit({ 76: 300 }, caf), 3, 'C-AF, blurred');
    }
    o.w(r, 0); o.picture(r, { 70: 800000 }); o.do('wait:500'); assert.equal(o.now().lit, 3, 'a record that is not alive is not read');
    o.w(AF, 0); o.call(hook(0x606884a6)[1], {}); o.do('wait:500'); o.close(); return 'cells, yellow cell, points, 11 x 11, 12 x 12 and single areas, the best of an S-AF run, gone without new pictures, no record';
  },
  async mf(n) {
    /* the autofocus's state block, made up, and its start and stop of an order replaced by ones that only set the order */
    const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8')), file = path.join(TMP, 'mf.json'), put = (a, expect, code) => spec.edits.push({ kind: '0x100', addr: h(a), expect, new: code, why: 'test' });
    put(0x606d2dfa, STOCK_START, 'fca0c06f78a2' + 'f87018' + 'dff088');
    put(0x606d3890, STOCK_STOP, '00' + 'fca0c06f78a2' + 'f87018' + 'dff01c'); fs.writeFileSync(file, JSON.stringify(spec));
    const o = await open(n, 'tft', { patch: [file] }); o.press(); const r = o.record(), st = r + 2048, b = (at, v) => o.ok(`write:${h(st + at)}=${le(v).slice(0, 2)}`);
    const [before, resume] = hook(0x606bba69), [after, answer] = hook(0x606bbf3f); assert.deepEqual([resume, answer], [0x606bba72, 0x606bbf45]);
    const order = () => o.read(st + 24, 2).readUInt16LE(0), message = () => { const m = o.read(LI + 48, 16); o.ok(`write:${h(LI + 48)}=${'00'.repeat(16)}`); return [m.readUInt32LE(8), m.readUInt32LE(12)]; };
    const run = (id, param = 0) => { o.call(before, { d0: id }); const mid = order(); o.call(after, { d0: id, d1: param }); return [mid, order()]; };
    o.do('wait:500'); assert.deepEqual(message(), [0, 0], 'no autofocus state: nothing');
    o.w(0xa2786fc0, st); for (const [at, v] of [[6, 0], [13, 1], [17, 1]]) b(at, v);
    o.do('wait:900'); assert.deepEqual(message(), [0, 0], 'S-AF: the camera measures itself'); assert.deepEqual(run(0x903, 1), [0, 0], 'no start in S-AF');
    b(6, 1); o.do('wait:900'); assert.deepEqual(message(), [0x903, 1], 'MF: asks'); assert.deepEqual(run(0x903, 1), [0, 0x1700], 'starts');
    o.picture(r, { 60: 50000 }, { order: 0x1700 }); o.do('wait:400'); assert.deepEqual([o.now().bar, o.now().lit], [1, 7]);
    assert.deepEqual(run(0x802), [0x1700, 0x1700], 'goes on while the ring turns'); assert.deepEqual(run(0x300), [0, 0], 'a half-press finds nothing running');
    b(13, 2); o.do('wait:2500'); assert.deepEqual(message(), [0, 0], 'not while half-pressed'); assert.deepEqual(run(0x903, 1), [0, 0]); b(13, 1); o.do('wait:2500');
    assert.deepEqual(message(), [0x903, 1], 'again after the release'); run(0x903, 1);
    o.press(); o.do('wait:2500'); assert.equal(o.on(), 0); assert.deepEqual(message(), [0x903, 0], 'switched off: asks for the end'); assert.deepEqual(run(0x903, 0), [0, 0]);
    o.do('wait:900'); o.press(); let k = 0; for (let i = 0; i < 24; i++) { o.do('wait:700'); if (message()[0]) k++; } assert.equal(k, 4, 'without an answer it stops asking');
    o.w(0xa2786fc0, 0); o.w(AF, 0); o.close(); return 'asks for the order in MF only, ended before every other message, again after a half-press, off with the switch, at most 4 tries';
  },
  async power(n) {
    const nvram = path.join(TMP, `${n}.json`), o = await open(n, 'tft', { nvram }); o.press(); assert.equal(o.on(), 1); o.ok('power:off'); o.close();
    const q = await open(n, 'tft', { nvram }, true); assert.equal(q.on(), 1, 'kept'); assert.equal(q.now().dist, 8000, 'shown without a press');
    q.press(); assert.equal(q.on(), 0); assert.equal(q.now().dist, 0); q.close(); return 'the choice and the button are kept over a power-off';
  },
  async screen_tft(n) { return screens(n, 'tft', 720); },
  async screen_evf(n) { return screens(n, 'evf', 640); },
};
/* on and off are compared within one visit of each screen: the stock level gauge draws differently on a second visit (also with Live Info
 * off), so two separate rounds are not comparable */
async function screens(n, device, wide) {
  const o = await open(n, device), r = o.record(), names = ['info0', 'info1', 'info2', 'info3', 'menu', 'after', 'play', 'again'];
  const enter = { menu: 'menu', after: 'menu', play: 'play', again: 'play' };
  o.press(); if (o.on()) o.press();
  const shot = (t) => { o.picture(r, { 60: 50000 }); o.do('wait:1200'); return o.shot(t); };
  let seen = 0;
  for (const t of names) {
    if (enter[t]) o.do(enter[t], 'wait:600', 'wait:5000');
    const off = shot(`${t}_off`);
    /* the button does nothing in the menu and in playback: switch there by writing the setting */
    const inside = t === 'menu' || t === 'play', toggle = () => { if (inside) { o.do(t, 'wait:600'); o.press(); o.do(t, 'wait:600'); } else o.press(); };
    toggle(); assert.equal(o.on(), 1, t); const on = shot(`${t}_on`); toggle(); assert.equal(o.on(), 0, t);
    const box = differ(off, on, wide);
    if (inside) assert.equal(box, null, `${t}: nothing (${box})`);
    else if (box) { seen++; assert.ok(box[0] >= 98 && box[1] >= 232 && box[2] <= 220 && box[3] <= 291, `${t}: only its own place: ${box}`); }
    if (['info0', 'after', 'again'].includes(t)) assert.ok(box, `${t}: shown`);
    if (t.startsWith('info')) o.do('info', 'wait:700');
  }
  o.w(AF, 0); o.close(); return `${device}: at its place on ${seen} of 6 live view screens, not in menus or playback, nothing else changes`;
}

const names = process.argv.slice(2);
if (process.env.LIVE_INFO_CHILD) {
  console.log(`[PASS] ${names[0]}: ${await CASES[names[0]](names[0])}`);
} else {
  if (!process.env.E140_EDITS) {
    const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_live_info'], version='0.6.0', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, `build failed:\n${r.stdout}\n${r.stderr}`);
  }
  assert.ok(JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_live_info'), 'the build has feature_live_info');
  let bad = false;
  await Promise.all((names.length ? names : Object.keys(CASES)).map((c) => new Promise((done) => {
    const p = spawn(process.execPath, [ME, c], { env: { ...process.env, LIVE_INFO_CHILD: '1', LIVE_INFO_TMP: TMP, E140_EDITS: EDITS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
    for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
    p.on('close', (code) => { bad ||= code !== 0; console.log(code ? `[FAIL] ${c}\n${t.slice(0, 2200)}` : t.trim()); done(); });
  })));
  if (!process.env.LIVE_INFO_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'LIVE INFO: FAIL' : 'LIVE INFO: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
