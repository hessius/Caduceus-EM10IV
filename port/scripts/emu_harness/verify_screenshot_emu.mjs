#!/usr/bin/env node
/**
 * om-emu verifier for feature_screenshot (--screenshot, port/docs/screenshot.md). All results emulator-only.
 *   node port/scripts/emu_harness/verify_screenshot_emu.mjs [case ...]     E140_EDITS: test a given edits.json
 *   SCREENSHOT_SHOTS=<folder>: keep the pictures there
 * Builds once (with every other option), then runs every case in its own process, four at a time.
 *
 * Two things the emulator does not have are replaced: the camera's picture memory (above the emulator's 256 MB; a free part
 * below stands in for it) and live view (made-up picture layers, shown through a copy of the display's registers).
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { openSession } = await import('./e140_session.mjs'); // section 9 READY, or every gate stays closed
const TMP = process.env.SCREENSHOT_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-screenshot-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
const SHOTS = process.env.SCREENSHOT_SHOTS || TMP;
const FUNC = 3265, OFF = 3200, LENS = 285, LENS_OFF = 0xa2682cd8;
const STP = 0xa2682cdc, ST_LEN = 0x94, FIELDS = ['task', 'busy', 'usb', 'buf', 'next', 'scanned', 'written', 'result', 'lent'];
const R_MOVIE = 1, R_BUSY = 2, R_USB = 3;
const PRIM = 0xa269cbd0, POOLS = 0x60537b94, BLOCK = 0xa7000000, BSIZE = 0x1efa000, R_NOMEM = 15, REG = 0xa6f00000, MOVIE = 0x61fa74fc;
const h = (x) => `0x${(x >>> 0).toString(16)}`;
const le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };

/* our code with some of its constants replaced, for things the emulator does not have */
function swap(o, change) {
  let n = 0;
  for (const e of JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits) {
    if (!/^screenshot: \.(sh_|rodata)/.test(e.why)) continue;
    const at = parseInt(e.addr, 16), b = o.read(at, e.new.length / 2); let hit = 0;
    for (let i = 2; i + 4 <= b.length; i++) { if (b[i - 2] !== 0xfc) continue;               // the instructions with a 32-bit constant
      const v = change(b.readUInt32LE(i)); if (v !== undefined) { b.writeUInt32LE(v >>> 0, i); hit++; i += 3; } }
    if (hit) o.write(at, b);
    n += hit;
  }
  return n;
}

async function open(name, { patch = [EDITS], ...opts } = {}) {
  const s = await openSession({ model: 'E140', patch, say: () => {}, ...opts });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.do = (...ts) => { for (const t of ts) o.ok(t); };
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.u32 = (a) => o.read(a, 4).readUInt32LE(0);
  o.write = (a, b) => { for (let i = 0; i < b.length; i += 32768) o.ok(`write:${h(a + i)}=${b.subarray(i, i + 32768).toString('hex')}`); };
  o.call = (fn, regs, x = {}) => {
    const q = s.input({ type: 'debug', op: 'call', fn, regs, ...x });
    assert.ok(q.debug?.ok, `${name}: call ${h(fn)}: ${JSON.stringify(q).slice(0, 500)}`); return q.debug;
  };
  o.at = () => o.u32(STP);                                   // the state, 0 = no key event yet
  o.st = () => { const a = o.at(), b = a ? o.read(a, ST_LEN) : Buffer.alloc(ST_LEN);
    return { ...Object.fromEntries(FIELDS.map((f, i) => [f, b.readUInt32LE(4 * i)])), presses: b.readUInt32LE(80), refused: b.readUInt32LE(84), base: b.readUInt32LE(88),
      sign: { layer: b.readUInt32LE(92), pitch: b.readUInt32LE(96), x: b.readUInt32LE(100), y: b.readUInt32LE(104), was: b.readUInt32LE(108), ink: b.readUInt32LE(112), n: b.readUInt32LE(116), at: [120, 124, 128].map((k) => b.readUInt32LE(k)) },
      nack: b.readUInt32LE(132), nackAt: b.readUInt32LE(136), inv: b.readUInt32LE(140), crcs: b.readUInt32LE(144) }; };
  o.free = () => o.read(PRIM + 0x14, 2).readUInt16LE(0);
  o.files = () => (o.ok('card-ls').card ?? []).map((f) => f.path).filter((f) => /^SHOT/.test(f));
  o.file = (i) => { const f = path.join(SHOTS, `${name}_SHOT${i}.png`); o.ok(`card-get:SHOT${String(i).padStart(4, '0')}.PNG=${f}`); return png(f); };
  o.shot = (t) => { const f = path.join(SHOTS, `${name}_${t}.png`); o.ok(`shot:${f}`); return png(f); };
  /* one press: wait for the end, then what came of it */
  o.press = (key = 'rec', why = key) => { o.do(key); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250'); const q = o.st(); assert.equal(q.busy, 0, `${why}: finished`); assert.equal(o.free(), 20, `${why}: the borrowed block is given back`); return q; };
  o.takes = (n, lent, why, key) => { const q = o.press(key, why); assert.deepEqual([q.written, q.result, q.lent], [n, 0, lent], why); return q; };
  o.none = (n, result, why, key) => { const q = o.press(key, why), f = o.files().length; assert.deepEqual([q.written, q.result], [n, result], why); return f; };
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:1500', 'info', 'wait:500');                          // the first press closes the start screen
  if (patch.length) {
    /* our code has no fixed block address any more (the block is whatever pool 0 hands out): only the pool is moved into RAM */
    assert.equal(swap(o, (v) => (v >= 0xb0000000 && v <= 0xb1efa000 ? v - 0xb0000000 + BLOCK : undefined)), 0);
    assert.equal(o.u32(PRIM + 8), 0xb0000000); assert.equal(o.u32(POOLS + 4), PRIM); assert.equal(o.u32(PRIM + 12), BSIZE); o.write(PRIM + 8, le(BLOCK));
  }
  return o;
}

function png(file) {
  const f = fs.readFileSync(file), idat = []; let w, hgt, ch, text = '';
  assert.equal(f.toString('hex', 0, 8), '89504e470d0a1a0a');
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o), type = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n);
    assert.equal(zlib.crc32(f.subarray(o + 4, o + 8 + n)) >>> 0, f.readUInt32BE(o + 8 + n), `${type}: checksum`);
    if (type === 'IHDR') { w = d.readUInt32BE(0); hgt = d.readUInt32BE(4); assert.equal(d[8], 8); ch = { 0: 1, 2: 3, 6: 4 }[d[9]]; assert.ok(ch, 'png kind'); }
    if (type === 'IDAT') idat.push(d);
    if (type === 'tEXt') text = d.toString('latin1');
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * hgt);
  assert.equal(raw.length, (row + 1) * hgt);
  for (let y = 0; y < hgt; y++) {
    const kind = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= ch ? px[y * row + i - ch] : 0, b = y ? px[(y - 1) * row + i] : 0, c = i >= ch && y ? px[(y - 1) * row + i - ch] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      px[y * row + i] = raw[y * (row + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind];
    }
  }
  return { w, h: hgt, ch, px, text };
}
/* our file against the emulator's screen. Where nothing is drawn the emulator shows 11 of 255, its stand-in for "black";
 * its colors go through YCbCr and back, ours do not */
/* `level` (of 256): how bright the emulator shows the menu layers. `menus`: only what our file has bright, for a picture that is not in the emulator's memory */
function same(a, b, why, { level = 256, menus = false } = {}) {
  assert.deepEqual([a.w, a.h], [b.w, b.h], why); let worst = 0, bright = 0, lit = 0;
  for (let k = 0; k < a.w * a.h; k++) {
    for (let c = 0; c < 3; c++) {
      if (menus && Math.max(a.px[a.ch * k], a.px[a.ch * k + 1], a.px[a.ch * k + 2]) <= 128) continue;
      const x = a.px[a.ch * k + c] * level / 256, d = Math.abs(x - b.px[b.ch * k + c]);
      if (d > worst) worst = d;
      if (x > 128) { lit++; if (d > bright) bright = d; }
    }
  }
  assert.ok(worst <= 12 && bright <= 7 && lit > 2000, `${why}: differs by ${worst}, bright values by ${bright}, ${lit} of them`);
}

/* the viewfinder's brightness: om-emu shows its menu layers darker by it since 2026-12-24, our file has the full colors */
const level = (o, device) => (device === 'evf' ? o.u32(0x9c0002e0) & 0x1ff || 256 : 256);
/* the newer om-emu keeps the picture of playback at a made-up address that code can't read: give our code a copy of the
 * registers with a black picture in memory instead. Case `picture` tests pictures. True if it did so */
function black(o) {
  if (o.u32(0x9c000438) < 0xd0000000) return false;
  const p = Buffer.alloc(o.u32(0x9c000450) * 64 * 768); for (let i = 1; i < p.length; i += 2) p[i] = 128;
  o.write(IMG, p); display(o)(0x438, IMG); return true;
}

/* every kind of screen. The screen is taken before and after the press; it must not have changed on its own (blinking) */
async function screens(n, device, size) {
  const o = await open(n, { device }), seen = []; let count = 0;
  o.do(`SET:48=${FUNC}`);
  const check = (t, lent) => {
    for (let i = 0; ; i++) {
      const a = o.shot(t), menus = lent === 0 && black(o); o.takes(++count, lent, t); const b = o.shot(t), f = o.file(count - 1);
      /* newer om-emu: the menu and playback opened from the viewfinder come up on the monitor */
      if (t.startsWith('live_view')) assert.deepEqual([f.w, f.h], size);
      if (a.px.equals(b.px)) { same(f, a, t, { level: level(o, a.w === 1024 ? 'evf' : 'tft'), menus }); break; }
      assert.ok(i < 5, `${t}: the screen keeps changing`);
    }
    seen.push(t);
  };
  let lit = 0;
  for (let i = 0; i < 6 && lit < 2; i++) {                       // the information screens of live view that draw something
    o.do('info', 'wait:600'); const p = o.shot('look'); let c = 0; for (const v of p.px) c += v > 128;
    if (c > 3000) { check(`live_view_${++lit}`, 1); }
  }
  assert.ok(lit, 'a live view screen with icons');
  const gui = o.ok('wait:10').gui; o.takes(++count, 1, 'again'); assert.equal(o.ok('wait:10').gui, gui, 'the button does nothing else');
  o.do('menu', 'wait:2500'); check('menu', 1); o.do('down', 'right', 'wait:2500'); check('submenu', 1);
  o.do('menu', 'wait:300', 'menu', 'wait:300', 'menu', 'wait:500', 's1', 's2', 'wait:1500', 'play', 'wait:1500'); check('playback', 0); o.do('info', 'wait:800'); check('playback_information', 0);
  assert.equal(o.files().length, count); o.close();
  return `${size.join(' x ')}: ${seen.join(', ')} are saved as shown (${count} files)`;
}

/* a display of our own making: registers copied to memory, our code reads those */
function display(o) {
  const regs = [0x430, ...Array.from({ length: 12 }, (_, i) => 0x438 + 4 * i), ...Array.from({ length: 18 }, (_, i) => 0xa4 + 4 * i), 0xf8, 0xfc, 0x100, 0x104, 0x118, 0x130, 0x148, 0x14c, 0x154, 0x160, 0x164, 0x16c, 0x178, 0x17c, 0x184, 0x194, 0x198, 0x19c, 0x2e0, 0x2e4, 0x2e8];
  o.write(REG, Buffer.alloc(0x800)); for (const r of regs) o.write(REG + r, le(o.u32(0x9c000000 + r)));
  if (!o.copied) assert.ok(swap(o, (v) => (v >= 0x9c000000 && v < 0x9c000800 ? v - 0x9c000000 + REG : v >= 0x27000000 && v < 0x27000200 ? v - 0x27000000 + REG / 4 : undefined)) >= 15);     // the compiler also makes addresses / 4
  o.copied = true;
  /* the camera's latched addresses come without the top bit (SHOT0000.PNG of the first camera test, 2026-12-23) */
  const put = (r, v) => o.write(REG + r, le(r >= 0x438 && r < 0x450 ? v & 0x7fffffff : v));
  for (let r = 0x438; r < 0x450; r += 4) put(r, o.u32(0x9c000000 + r));
  return put;
}
const IMG = 0xa6000000, PITCH = 1024 * 2 + 128, clamp = (v) => Math.max(0, Math.min(255, v));
const yc = (x, y) => [(x * 3 + y) & 255, 64 + (x >> 4) % 128, 64 + (y >> 2) % 128];
const rgb = (x, y) => { const Y = yc(x, y)[0], [, u, v] = yc(x & ~1, y); return [Y + 1.402 * (v - 128), Y - 0.344136 * (u - 128) - 0.714136 * (v - 128), Y + 1.772 * (u - 128)].map(clamp); };
function picture(o, at, w, hh) {
  const all = Buffer.alloc(PITCH * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x += 2) { const [l, u, v] = yc(x, y); all.set([l, u, yc(x + 1, y)[0], v], PITCH * y + 2 * x); }
  o.write(at, all);
}
function colors(p, want, x0 = 0, y0 = 0, x1 = p.w, y1 = p.h) {
  let worst = 0;
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x++) { const w = want(x, y); for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(p.px[3 * (y * p.w + x) + c] - w[c])); }
  assert.ok(worst <= 1.6, `colors differ by ${worst}`);
}

const CASES = {
  async menu(n) {
    const o = await open(n), get = (sid) => o.ok(`setting:${sid}`).setting.value;
    o.do('rec', 'wait:1500', 'rec', 'wait:1000'); assert.deepEqual([o.files(), o.st().task], [[], 0], 'nothing before it is chosen');
    /* the button's list as the menu shows it: open the page, walk to the entry before the last */
    o.do('menu', 'wait:300'); const S = 'down', a2 = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_menu_a2');   // page A2 comes before page B
    o.do(S, S, S, S, 'right', 'wait:300', 'down', ...(a2 ? ['down'] : []), 'right', 'wait:300', 'right', 'wait:400'); o.shot('buttons');
    assert.equal(get(47), 3453); o.do('right', 'wait:400'); o.shot('list'); o.do('up', 'wait:200'); o.shot('off'); o.do('up', 'wait:1500'); o.shot('screenshot');
    o.do('ok', 'wait:400'); assert.equal(get(47), FUNC); o.shot('chosen'); o.do('down', 'down', 'right', 'wait:300', 'up', 'up', 'up', 'ok', 'wait:400'); assert.equal(get(48), FUNC, 'the movie button too');
    o.takes(1, 1, 'REC in the menu'); same(o.file(0), o.shot('after'), 'the button page'); o.close();
    return 'chosen by key presses for AEL/AFL and the movie button, just before Off; the first press saves the button page';
  },
  async lists(n) {
    const modules = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules, lens = modules.includes('feature_lens_corr'), SIDS = [47, 48, 49, 51, 53, 54, 55, 56, 571, 572, 573, 1266];
    const lists = async (tag, opts) => {                       // one camera at a time
      const q = await open(`${n}_${tag}`, opts), all = SIDS.map((sid) => { const b = q.read(parseInt(q.call(0x602c9604, { d0: sid }).regs.a0, 16), 16), len = b.readUInt16LE(12) / 2, v = q.read(b.readUInt32LE(4), 2 * len); return Array.from({ length: len }, (_, i) => v.readUInt16LE(2 * i)); });
      q.close(); return all;
    };
    const stock = await lists('stock', { patch: [] }), build = await lists('build');
    /* feature_btn_fn owns 47, 48, 49, 572, 573: Caduceus actions (0x7c01..) and MySet recall (3470..3473) before ours; Delete and SCP
     * (572, 573) have the movie button's choices without Preview (106) and without Screenshot. With feature_scp_button they have it, the
     * SCP button has its own Off (0x7c0e) and no Toggle SCP (3200 is that there), and 51, 53, 56 have Toggle SCP */
    const btn = modules.includes('feature_btn_fn'), rec = stock[SIDS.indexOf(48)];
    const own = (v) => (v >= 0x7c00 && v < 0x7d00) || (v >= 3470 && v <= 3473) || v === 1303;   // 1303: Preset MF, with feature_menu_a2
    SIDS.forEach((sid, i) => {
      const scpb = modules.includes('feature_scp_button'), virtual = btn && [572, 573].includes(sid), first = virtual ? rec.filter((v) => v !== 106) : stock[i];
      const extra = btn && [47, 48, 49, 572, 573].includes(sid) ? build[i].filter((v) => own(v) && !(scpb && sid === 573 && v === 0x7c0e)) : scpb && [51, 53, 56].includes(sid) ? [0x7c0a] : [];
      if (extra.length > 1 || virtual) assert.ok(extra.length >= 4, `setting ${sid}: the Caduceus actions stay`);
      assert.deepEqual(build[i], [...first.slice(0, -1), ...extra, ...(lens ? [LENS] : []), ...([47, 48, 49, 56, ...(scpb ? [572, 573] : [])].includes(sid) ? [FUNC] : []), OFF, ...(scpb && sid === 573 ? [0x7c0e] : [])], `setting ${sid}`);
    });
    return `the four buttons keep all their stock choices${lens ? ' and Lens Corr.' : ''}, plus Screenshot before Off; the arrow buttons do not get it`;
  },
  screens_monitor: (n) => screens(n, 'tft', [720, 480]),
  screens_viewfinder: (n) => screens(n, 'evf', [1024, 768]),
  async picture(n) {
    const o = await open(n), put = display(o); let k = 0;
    const take = (why, lent = 1) => { if (process.env.SCREENSHOT_VERBOSE) console.log(why); o.takes(++k, lent, why); return o.file(k - 1); };
    o.do(`SET:48=${FUNC}`); picture(o, IMG, 1024, 768);
    { o.do('menu', 'wait:2500'); const a = o.shot('menu'); same(take('menu, addresses as the camera has them'), a, 'menu'); o.do('menu', 'wait:800'); }
    const area = (at, x, y, w, hh) => { put(at, x << 16 | w); put(at + 4, y << 16 | y); put(at + 8, hh); };
    const lcd = () => { area(0xf8, 8, 8, 720, 480); area(0xa4, 8, 8, 720, 480); }, evf = () => { area(0xf8, 8, 8, 1024, 768); area(0xa4, 8, 8, 1024, 768); };
    lcd(); put(0x430, 0x20); put(0x438, IMG); put(0x450, PITCH / 64); put(0x194, 0x100);
    colors(take('picture on the monitor'), rgb); evf(); colors(take('picture in the viewfinder'), rgb); lcd();
    /* the hardware's own scaling: half as many lines and columns, shown twice as large */
    put(0x104, 0x11); put(0x108, 2048); put(0x110, 2048);
    { const p = take('scaled picture'); let worst = 0; for (let y = 0; y < 480; y += 5) for (let x = 0; x < 720; x++) { const w = rgb((x * 2048 + 2048) >> 12, y >> 1); for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(p.px[3 * (y * 720 + x) + c] - w[c])); } assert.ok(worst <= 1.6, `scaled: ${worst}`); }
    put(0x104, 0);
    /* live view as the camera has it on the monitor: a window of 640 that starts 8 columns before the picture. Those are old memory and stay black */
    { const live = (cut, dx) => (x, y) => (x < 40 + cut || x >= 680 ? [0, 0, 0] : rgb(x - 40 + dx, y));
      area(0xf8, 0x1e, 8, 720, 480); area(0xa4, 0x46, 8, 640, 480); put(0x438, IMG + 0x40); colors(take('live view: the edge stays black'), live(8, 32));
      put(0x438, IMG); colors(take('a picture without that edge'), live(0, 0));
      put(0x438, IMG + 0x40); area(0xf8, 0x1e, 8, 1024, 768); area(0xa4, 0x46, 8, 640, 480); colors(take('the viewfinder has no such edge'), (x, y) => (y < 480 ? live(0, 32)(x, y) : [0, 0, 0]));
      put(0x438, IMG); lcd(); }
    /* a second layer in a window of its own, 32 bits a pixel with its own transparency (color wheel) */
    const WHEEL = 0xa6400000, b = Buffer.alloc(1024 * 200), alpha = (x) => [0, 64, 128, 255][x >> 6 & 3], tint = [200, 100, 50];
    for (let y = 0; y < 200; y++) for (let x = 0; x < 256; x++) b.set([alpha(x), tint[2], tint[1], tint[0]], 1024 * y + 4 * x);
    o.write(WHEEL, b); area(0xb0, 8 + 100, 8 + 60, 256, 200); put(0x43c, WHEEL); put(0x454, 16); put(0x198, 0x301100); put(0x430, 0x30);
    const mixed = (x, y) => { const u = rgb(x, y); if (x < 100 || x >= 356 || y < 60 || y >= 260) return u; const a = alpha(x - 100) / 255; return u.map((v, c) => v * (1 - a) + tint[c] * a); };
    colors(take('second layer'), mixed); put(0x198, 0x300100); colors(take('second layer without transparency'), (x, y) => (x < 100 || x >= 356 || y < 60 || y >= 260 ? rgb(x, y) : tint));
    put(0x430, 0x20);
    /* the picture memory is in use: in live view nothing is written (15) rather than a torn picture straight from the display */
    const other = o.u32(POOLS + 8 * 4 + 4), was = o.read(other + 8, 0x12); assert.equal(o.u32(other + 8), 0xb0000000);
    o.write(other + 8, le(BLOCK)); o.write(other + 0x14, Buffer.from([0, 0]));
    { const f = o.files().length; o.none(k, R_NOMEM, 'memory in use'); assert.equal(o.files().length, f, 'memory in use: no file'); assert.deepEqual([o.st().lent, o.st().base], [0, BLOCK], 'memory in use: the block was got and given back'); }
    o.write(other + 8, was);
    colors(take('memory free again'), rgb); assert.equal(o.st().base, BLOCK, 'the first block');
    /* the first block is someone else's: the next one of the pool is used */
    { const ID = 0xa6e00000; o.write(ID, Buffer.alloc(4)); const g = o.call(0x603e86d4, { d0: 0, a0: ID }, { frame: [0xf0, 48] }); assert.equal(parseInt(g.regs.d0, 16), 0, 'stand-in user gets a block');
      const id = o.read(ID, 2).readUInt16LE(0); assert.equal(o.free(), 19);
      o.do('rec'); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250');
      const q = o.st(); assert.deepEqual([q.busy, q.written, q.result, q.lent, q.base], [0, ++k, 0, 1, BLOCK + BSIZE], 'second block'); assert.equal(o.free(), 19, 'second block given back');
      { const f = o.file(k - 1); colors(f, rgb); assert.match(f.text, new RegExp(` 00000000 00000001 ${(BLOCK + BSIZE).toString(16)} $`), 'comment: result before, lent, block'); }
      o.call(0x603e87e0, { d0: id }, { frame: [0, 4] }); assert.equal(o.free(), 20); }
    /* no block at all: refused (15) */
    { o.write(POOLS + 4, le(0)); const f = o.files().length;                 // fw_block_get answers "no pool" (stock branch at 0x603e872e)
      o.do('rec'); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250'); o.write(POOLS + 4, le(PRIM));
      const q = o.st(); assert.deepEqual([q.written, q.result, q.lent, q.base], [k, R_NOMEM, 0, 0], 'no block'); assert.equal(o.files().length, f, 'no block: no file'); }
    /* memory that the CPU sees through a window only: our code asks for it, and puts it back. The emulator has neither the memory
     * nor the two stock routines' cache flush, so both are stood in for here */
    const SET = 0x600668d1, set = o.read(SET, 9), NOTE = REG + 0x7f0; o.write(SET, Buffer.concat([Buffer.from([0xfc, 0x81]), le(NOTE), Buffer.from([0xdf, 0xe0, 0x14])])); o.write(NOTE, le(0xffffffff));
    const map = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.find((e) => /\.sh_glue/.test(e.why)), at = parseInt(map.addr, 16), code = o.read(at, map.new.length / 2);
    const call = Array.from({ length: code.length - 7 }, (_, i) => i).find((i) => code[i] === 0xdd && ((at + i + code.readInt32LE(i + 1)) >>> 0) === 0x60066719);
    const stub = Buffer.concat([Buffer.from([0xfc, 0xdc]), le(0xa0000000), Buffer.from([0xcb])]);         // a0 = the window's address
    const old = code.subarray(call, call + 7); assert.equal(old.length, stub.length); o.write(at + call, stub);
    put(0x438, 0xc8000000 + (IMG & 0x07ffffff)); colors(take('through the window'), rgb); assert.equal(o.u32(NOTE), 0, 'the window is put back'); o.write(at + call, old); o.write(SET, set); put(0x438, IMG);
    /* a display we do not know */
    area(0xf8, 0, 0, 1920, 1080); assert.equal(o.none(k, 12, 'HDMI'), k); lcd();
    colors(take('and on'), rgb); o.close();
    return 'a menu with the addresses as the camera reports them, colors of a made-up live picture on both displays, scaling, the black edge of live view, a second layer with and without transparency, nothing (15) when the memory is in use or there is no block, the next block of the pool when the first is taken, memory behind the window; nothing on an unknown display';
  },
  async rules(n) {
    const card = path.join(TMP, 'rules.bin'), one = path.join(TMP, 'one'); fs.writeFileSync(one, 'x');
    const run = (...a) => { const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    run('new', card, '--model', 'E140', '--force'); for (let i = 0; i < 7; i++) run('put', card, one, `SHOT000${i}.PNG`);
    const o = await open(n, { card }); let k = 0; o.do(...[47, 48, 49, 56].map((x) => `SET:${x}=${FUNC}`));
    o.takes(++k, 1, 'first'); assert.deepEqual(o.files().sort(), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `SHOT000${i}.PNG`));
    o.takes(++k, 1, 'magnifier', 'exp'); o.takes(++k, 1, 'L-Fn', 'fw_2202');
    /* AEL/AFL has no key in the emulator: the magnifier key sends its code instead */
    assert.equal(o.u32(0x601a9fac), 0x1209); o.write(0x601a9fac, le(0x1208)); o.takes(++k, 1, 'AEL/AFL', 'exp'); o.write(0x601a9fac, le(0x1209)); assert.equal(o.files().length, 7 + k);
    /* which events are taken out */
    const EV = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.find((e) => /\.sh_shot_key/.test(e.why)), key = (e) => parseInt(o.call(parseInt(EV.addr, 16), { d0: e }, { frame: [0, 0] }).regs.d0, 16);
    for (const c of [0x1208, 0x120a, 0x1209, 0x2202]) assert.equal(key(0x02010000 + c), 1, `release of ${h(c)}`);
    for (const c of [0x87, 0x89, 0x84, 4, 5, 6, 7, 8, 0x1205, 0x100, 0x101, 0x1224]) assert.equal(key(0x02000000 + c), 0, `${h(c)} stays the camera's`);
    o.do('SET:49=44'); assert.equal(key(0x02001209), 0, 'another function'); assert.equal(key(0x0300120a), 0, 'another kind of event');
    /* movie mode: the button stays the camera's in live view */
    const movie = o.read(MOVIE, 4); o.write(MOVIE, le(15)); assert.equal(key(0x0201120a), 0, 'movie mode'); o.write(MOVIE, movie); assert.equal(key(0x0201120a), 1);
    /* the memory is taken by someone else in the middle: no half file. (Pool 4 becomes a second name of the one we borrow from,
     * so it is free before and in use after we have taken our block.) */
    const slot = POOLS + 8 * 4 + 4, was = o.read(slot, 4); o.do('rec:down', 'wait:5'); o.write(slot, le(PRIM)); o.do('rec:up'); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250');
    assert.deepEqual([o.st().written, o.st().result], [k, 2], 'taken in the middle'); assert.equal(o.files().length, 7 + k, 'given up and removed'); o.write(slot, was);
    o.takes(++k, 1, 'after that');
    o.do('card:out', 'wait:1500'); { const q = o.press('rec', 'no card'); assert.deepEqual([q.written, q.result], [k, 10], 'no card'); }
    o.do('card:in', 'wait:3000'); o.takes(++k, 1, 'the card is back'); assert.equal(o.files().length, 7 + k);
    /* the file is made on the card only when the picture is finished in memory: switched off before that, nothing is left behind */
    { const size = 0x200000, name = `SHOT${String(7 + k).padStart(4, '0')}.PNG`; let before = 0, made; o.do('rec:down');
      for (let i = 0; i < 4000 && !made; i++) { if (i === 4) o.do('rec:up'); if (o.files().includes(name)) made = Buffer.concat(Array.from({ length: size / 65536 }, (_, j) => o.read(BLOCK + 0x1000000 + j * 65536, 65536))); else { before += o.st().busy ? 1 : 0; o.do('wait:5'); } }
      assert.ok(made && before > 3, `the file comes last (${before})`); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250');
      k++; assert.equal(o.st().written, k); const f = path.join(TMP, 'last.png'); o.ok(`card-get:${name}=${f}`); const all = fs.readFileSync(f); assert.ok(all.length > 100000 && all.equals(made.subarray(0, all.length)), 'finished before the file is made'); }
    /* USB is asked at each press: the stock key routine is stood in for, as the emulator has no cable */
    { const before = o.st(); assert.equal(before.refused, 0);
      const KEY_FN = 0x60116927, was = o.read(KEY_FN, 8); o.write(KEY_FN, Buffer.from('00dff018', 'hex'));      // clr d0; ret [d2,d3,a2,a3],24
      assert.equal(o.none(k, 0, 'a USB cable is in'), 7 + k);
      assert.deepEqual([o.st().refused, o.st().presses, o.st().usb], [R_USB, before.presses + 1, 0], 'refused: USB, not latched');
      o.write(KEY_FN, was); o.takes(++k, 1, 'the cable is out again'); assert.equal(o.st().refused, 0); }
    /* the other refusals are recorded too */
    { const m = o.read(MOVIE, 4); o.write(MOVIE, le(15)); o.do('rec', 'wait:300'); assert.equal(o.st().refused, R_MOVIE); o.write(MOVIE, m);
      o.write(o.at() + 4, le(1)); assert.equal(key(0x0200120a), 1); assert.equal(o.st().refused, R_BUSY); o.write(o.at() + 4, le(0)); }
    o.close();
    return 'numbers go on after files that are there; AEL/AFL, magnifier, REC and L-Fn; other keys, movie mode and other functions stay the camera\'s; no half files, no file before the picture is finished, nothing without a card or after a USB cable';
  },
  async stack(n) {
    const o = await open(n); o.do(`SET:48=${FUNC}`); o.takes(1, 1, 'first');
    const mem = o.u32(o.at() + 76) + 0x40000000 - 1536 - 3072 - 4096 - 0x1800; // the line buffer is at the end of the stack, rounded up
    o.write(mem, Buffer.alloc(3072, 0xa5)); o.takes(2, 1, 'second'); o.do('menu', 'wait:500'); o.takes(3, 1, 'menu');
    const b = o.read(mem, 3072); let i = 0; while (i < 3072 && b[i] === 0xa5) i++;
    assert.equal(i, 3072, `half of the task's stack is never used (${i})`); o.close(); return 'less than half of the 6 KB stack is used';
  },
  async together(n) {
    const o = await open(n); if (!JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_lens_corr')) return 'skipped: no lens_corr in this build';
    o.do(`SET:48=${FUNC}`, `SET:49=${LENS}`); const off = () => o.read(LENS_OFF, 1)[0];
    o.takes(1, 1, 'screenshot'); assert.equal(off(), 0); o.do('exp', 'wait:400'); assert.equal(off(), 1, 'Lens Corr. works'); assert.equal(o.st().written, 1);
    o.takes(2, 1, 'with the sign'); assert.equal(off(), 1); o.do('exp', 'wait:400'); assert.equal(off(), 0);
    o.do(`SET:48=${LENS}`, `SET:49=${FUNC}`, 'rec', 'wait:400'); assert.equal(off(), 1); o.takes(3, 1, 'the other way round', 'exp'); assert.equal(off(), 1);
    o.do('s1', 's2', 'wait:1500'); o.takes(4, 1, 'after a photo', 'exp'); o.close(); return 'Lens Corr. on one button and Screenshot on the other, both ways round';
  },
  async memory(n) {
    /* AGENTS.md rule 7: the stock firmware never writes the state pointer's word (its three aliases), and clears it at a start */
    const o = await open(n, { patch: [] });
    assert.equal(o.u32(STP), 0, 'the pointer is 0 after a start'); o.write(STP, le(0xa5a5a5a5));
    const hits = [];
    o.do(...[STP, STP - 0x40000000, STP - 0x80000000].map((a) => `trace:mem:${h(a)}:4:w`));
    for (const t of ['s1', 's2', 'wait:800', 'info', 'wait:300', 'menu', 'wait:300', 'down', 'menu', 'wait:300', 'play', 'wait:500', 'play', 'wait:300', 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:800']) hits.push(...(o.ok(t).hits || []));
    assert.deepEqual(hits, [], 'no write to the pointer');
    assert.equal(o.u32(STP), 0xa5a5a5a5); o.close();
    const p = await open(`${n}_ours`);
    p.do(`SET:48=${FUNC}`); p.takes(1, 1, 'first'); const at = p.at(); assert.ok(at, 'state allocated');
    assert.deepEqual([p.st().presses, p.st().refused, p.st().written, p.st().result], [1, 0, 1, 0]);
    const img = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.filter((e) => /^screenshot: \.(sh_|rodata)/.test(e.why)).map((e) => [parseInt(e.addr, 16), e.new.length / 2]), all = () => img.map(([a, l]) => p.read(a, l).toString('hex')).join();
    const before = all(); p.takes(2, 1, 'once more'); assert.equal(all(), before, 'our part of the image is never written'); assert.equal(p.at(), at, 'allocated once');
    assert.equal(p.st().presses, 2); p.close();
    return `the pointer word is 0 after a start and never written by the stock firmware; state allocated at the first key event (${h(at)}); nothing is written into the image`;
  },
  async delete_scp(n) {
    const m = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules; if (!m.includes('feature_btn_fn') || !m.includes('feature_lens_corr')) return 'skipped: no btn_fn or lens_corr in this build';
    const o = await open(n), off = () => o.read(LENS_OFF, 1)[0], DEL = ['delete:down', 'wait:250', 'delete:up', 'wait:400'], SCP = ['shortcut:down', 'wait:250', 'shortcut:up', 'wait:400'];
    o.do(`SET:572=${LENS}`, `SET:573=${LENS}`); let want = 0;
    for (const k of [DEL, SCP, DEL, DEL, SCP]) { o.do(...k); want ^= 1; assert.equal(off(), want, `${k[0]} flips it once`); }
    o.do('SET:572=3200', ...DEL); assert.equal(off(), want, 'Off'); assert.equal(o.files().length, 0);
    o.do('switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500', `SET:572=${LENS}`, `SET:573=${LENS}`);
    for (const k of [DEL, SCP]) { o.do(...k); want ^= 1; assert.equal(off(), want, `Video mode: ${k[0]} flips it too`); }
    o.close();
    return 'Lens Corr. on Delete and SCP flips once per press, in Video mode too';
  },
  async sign(n) {
    /* "SAVING" while a live view / menu picture is saved: in the shown menu layer's memory during the save, not in the file, the
     * one color back afterwards; a press refused meanwhile turns it black on white. The emulator makes its picture of the screen
     * anew only when the camera's own menus draw (then with the sign in it, some versions), so the sign and its removal are
     * checked in the memory of the menu layers, and the file against the screen before. */
    const o = await open(n); o.do(`SET:48=${FUNC}`); o.takes(1, 1, 'first');      // the task and its buffers are made
    const big = (at) => Buffer.concat(Array.from({ length: 9 }, (_, i) => o.read(at + i * 65536, i < 8 ? 65536 : 0x3400)));
    /* the three menu layers as they are shown now, or the same memory as before */
    const layers = (as) => [0, 1, 2].map((k) => { const at = as ? as[k].at : (o.u32(0x9c000444 + 4 * k) | 0x80000000) >>> 0; return { at, b: big(at) }; });
    const diff = (a, b) => a.reduce((c, l, k) => { for (let i = 0; i < l.b.length; i++) c += l.b[i] !== b[k].b[i]; return c; }, 0);
    const area = (q, at) => Array.from({ length: 22 }, (_, y) => o.read(at + (q.sign.y + y) * q.sign.pitch + q.sign.x, 84));
    const run = (t, k, refuse) => {
      const before = o.shot(`${t}_before`), mem = layers(); let during, inverted, place, refused = false;
      o.do('rec:down', 'wait:5', 'rec:up');
      for (let i = 0; i < 4000 && o.st().busy; i++) {
        const q = o.st();
        if (q.sign.n && !during) { place = q; during = area(q, q.sign.at[0]); }
        if (refuse && during && !refused) { o.do('rec:down', 'wait:5', 'rec:up'); refused = true; }
        if (refused && q.inv && q.sign.n && !inverted) inverted = area(q, q.sign.at[0]);
        o.do('wait:5');
      }
      const q = o.st(); assert.deepEqual([q.busy, q.written, q.result, q.lent], [0, k, 0, 1], `${t}: saved`);
      assert.ok(place, `${t}: the sign was drawn`); assert.ok(q.sign.layer >= 3 && q.sign.layer <= 5, `${t}: a menu layer (${q.sign.layer})`);
      const ink = place.sign.ink >> 8, ground = place.sign.ink & 255, was = place.sign.was & 255;
      const count = (rows, v) => rows.reduce((c, r) => c + r.filter((b) => b === v).length, 0);
      assert.ok(count(during, ink) > 150 && count(during, ground) > 1000, `${t}: letters and ground in the layer (${count(during, ink)}, ${count(during, ground)})`);
      assert.equal(count(area(q, place.sign.at[0]), was), 84 * 22, `${t}: the one color is back`);
      assert.equal(q.sign.n, 0, `${t}: no buffer left with the sign`);
      assert.equal(diff(mem, layers(mem)), 0, `${t}: the menu layers are as before afterwards`);
      same(o.file(k - 1), before, `${t}: the file has no sign`);
      if (refuse) {
        assert.deepEqual([q.refused, q.nack - q.nackAt > 0, q.inv], [R_BUSY, true, 1], `${t}: refused, counted, shown`);
        assert.ok(inverted && count(inverted, ink) === count(during, ground) && count(inverted, ground) === count(during, ink), `${t}: black on white`);
      }
      return `${['', '', '', 'OSD1', 'OSD2', 'OSD3'][q.sign.layer]} at ${q.sign.x},${q.sign.y}`;
    };
    for (let i = 0; i < 6; i++) { o.do('info', 'wait:600'); let c = 0; for (const v of o.shot('look').px) c += v > 128; if (c > 3000) break; }   // a live view screen with icons
    const lv = run('live_view', 2, false); o.do('menu', 'wait:2500'); const menu = run('menu', 3, true);
    assert.equal(o.files().length, 3, 'the refused press made no file');
    o.do('menu', 'wait:300', 'menu', 'wait:300', 'menu', 'wait:500', 's1', 's2', 'wait:1500', 'play', 'wait:1500');
    /* playback: drawn into the shown layer, taken out of each line of the file as it is read (straight from the display) */
    let pb;
    { const before = o.shot('playback_before'), menus = black(o), mem = layers(); let place, during; o.do('rec:down', 'wait:5', 'rec:up');
      for (let i = 0; i < 4000 && o.st().busy; i++) { const q = o.st(); if (q.sign.n && !during) { place = q; during = area(q, q.sign.at[0]); } o.do('wait:5'); }
      const q = o.st(); assert.deepEqual([q.busy, q.written, q.result, q.lent, q.sign.n], [0, 4, 0, 0, 0], 'playback: saved, no buffer left with the sign');
      assert.ok(place && place.sign.layer >= 3, 'playback: the sign was drawn in a menu layer');
      const ink = place.sign.ink >> 8, ground = place.sign.ink & 255, was = place.sign.was & 255;
      const count = (rows, v) => rows.reduce((c, r) => c + r.filter((b) => b === v).length, 0);
      assert.ok(count(during, ink) > 150 && count(during, ground) > 1000, `playback: letters and ground in the layer`);
      assert.equal(count(area(q, place.sign.at[0]), was), 84 * 22, 'playback: the one color is back');
      assert.equal(diff(mem, layers(mem)), 0, 'playback: the menu layers are as before afterwards');
      same(o.file(3), before, 'playback: the file has no sign', { menus });
      pb = `${['', '', '', 'OSD1', 'OSD2', 'OSD3'][place.sign.layer]} at ${place.sign.x},${place.sign.y}`; }
    o.close();
    return `the sign is in the shown menu layer while saving (live view: ${lv}; menu: ${menu}; playback: ${pb}), the color is back afterwards, not in the files; a refused press inverts it`;
  },
  async calls() {
    /* AGENTS.md rule 7: each stock routine is called exactly as stock code calls it (address, saved registers, frame) */
    const r = spawnSync('python3', ['-c', `
import sys, re, struct, collections
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); d = b.check_stock_and_decode(cfg)[2][0x100]['dec']; B = int(cfg['stock']['main_base'], 16)
m = b.load_patch_module('feature_screenshot'); src = m.source(); R = {'d2': 128, 'd3': 64, 'a2': 32, 'a3': 16}
syms = {**{f'E140_{k}': v[0] for k, v in m.CALLS.items()}, **m.stock_symbols(cfg)}
calls = collections.Counter()
for i in range(len(d) - 7):
    if d[i] == 0xdd: calls[i + B + struct.unpack_from('<i', d, i + 1)[0], d[i + 5], d[i + 6]] += 1
    elif d[i] == 0xcd: calls[i + B + struct.unpack_from('<h', d, i + 1)[0], d[i + 3], d[i + 4]] += 1
seen = set(re.findall(r'call\\s+(E140_\\w+),\\[([\\w,]*)\\],(\\d+)', src))
for name, regs, frame in sorted(seen):
    a = syms[name]; a = int(a, 16) if isinstance(a, str) else a
    if not calls[a, sum(R[r] for r in regs.split(',') if r), int(frame)]: sys.exit(f'{name}: no stock call like that')
print(len(seen))`], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.ok(+r.stdout >= 20, r.stdout); return `all ${r.stdout.trim()} stock routines are called as stock code does it`;
  },
};

const names = process.argv.slice(2);
if (process.env.SCREENSHOT_CHILD) {
  console.log(`[PASS] ${names[0]}: ${await CASES[names[0]](names[0])}`);
} else {
  if (!process.env.E140_EDITS) {
    const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_screenshot'], version='0.6.0', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, `build failed:\n${r.stdout}\n${r.stderr}`);
  }
  assert.ok(JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_screenshot'), 'the build has feature_screenshot');
  const todo = names.length ? [...names] : Object.keys(CASES); let bad = false;
  const worker = async () => {
    for (let c; (c = todo.shift());) await new Promise((done) => {
      const p = spawn(process.execPath, [ME, c], { env: { ...process.env, SCREENSHOT_CHILD: '1', SCREENSHOT_TMP: TMP, SCREENSHOT_SHOTS: SHOTS, E140_EDITS: EDITS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
      for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
      p.on('close', (code) => { bad ||= code !== 0; console.log(code ? `[FAIL] ${c}\n${t.slice(0, 1800)}` : t.trim()); done(); });
    });
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  if (!bad && !process.env.SCREENSHOT_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'SCREENSHOT: FAIL' : 'SCREENSHOT: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
