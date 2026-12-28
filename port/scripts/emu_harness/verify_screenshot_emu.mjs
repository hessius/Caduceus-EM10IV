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
const ST = 0x61229e10, FIELDS = ['task', 'busy', 'usb', 'buf', 'next', 'scanned', 'written', 'result', 'lent'];
const PRIM = 0xa269cbd0, POOLS = 0x60537b94, BLOCK = 0xa7000000, SMALL = 0xa269d6fc, SMALL_AT = 0xa4ea06c0, ST_LEN = 0xb0, REG = 0xa6f00000, MOVIE = 0x61fa74fc;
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
  o.st = () => { const b = o.read(ST, 80); return Object.fromEntries(FIELDS.map((f, i) => [f, b.readUInt32LE(4 * i)])); };
  o.free = () => o.read(PRIM + 0x14, 2).readUInt16LE(0);
  o.files = () => (o.ok('card-ls').card ?? []).map((f) => f.path).filter((f) => /^SHOT/.test(f));
  o.file = (i) => { const f = path.join(SHOTS, `${name}_SHOT${i}.png`); o.ok(`card-get:SHOT${String(i).padStart(4, '0')}.PNG=${f}`); return png(f); };
  o.shot = (t) => { const f = path.join(SHOTS, `${name}_${t}.png`); o.ok(`shot:${f}`); return png(f); };
  /* one press: wait for the end, then what came of it */
  o.press = (key = 'rec', why = key) => { o.do(key); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250'); const q = o.st(); assert.equal(q.busy, 0, `${why}: finished`); assert.deepEqual([o.free(), o.read(SMALL + 0x14, 2).readUInt16LE(0)], [20, 3], `${why}: the borrowed block is given back`); return q; };
  o.takes = (n, lent, why, key) => { const q = o.press(key, why); assert.deepEqual([q.written, q.result, q.lent], [n, 0, lent], why); return q; };
  o.none = (n, result, why, key) => { const q = o.press(key, why), f = o.files().length; assert.deepEqual([q.written, q.result], [n, result], why); return f; };
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:1500', 'info', 'wait:500');                          // the first press closes the start screen
  if (patch.length) {
    assert.equal(o.u32(PRIM + 8), 0xb0000000); o.write(PRIM + 8, le(BLOCK));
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
function same(a, b, why) {
  assert.deepEqual([a.w, a.h], [b.w, b.h], why); let worst = 0, bright = 0, lit = 0;
  for (let k = 0; k < a.w * a.h; k++) {
    for (let c = 0; c < 3; c++) {
      const x = a.px[a.ch * k + c], d = Math.abs(x - b.px[b.ch * k + c]);
      if (d > worst) worst = d;
      if (x > 128) { lit++; if (d > bright) bright = d; }
    }
  }
  assert.ok(worst <= 12 && bright <= 7 && lit > 2000, `${why}: differs by ${worst}, bright values by ${bright}, ${lit} of them`);
}

/* every kind of screen. The screen is taken before and after the press; it must not have changed on its own (blinking) */
async function screens(n, device, size) {
  const o = await open(n, { device }), seen = []; let count = 0;
  o.do(`SET:48=${FUNC}`);
  const check = (t, lent) => {
    for (let i = 0; ; i++) {
      const a = o.shot(t); o.takes(++count, lent, t); const b = o.shot(t), f = o.file(count - 1);
      assert.deepEqual([f.w, f.h], size);
      if (a.px.equals(b.px)) { same(f, a, t); break; }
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
  assert.ok(swap(o, (v) => (v >= 0x9c000000 && v < 0x9c000800 ? v - 0x9c000000 + REG : v >= 0x27000000 && v < 0x27000200 ? v - 0x27000000 + REG / 4 : undefined)) >= 15);     // the compiler also makes addresses / 4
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
    const lens = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_lens_corr'), SIDS = [47, 48, 49, 51, 53, 54, 55, 56, 571, 572, 573, 1266];
    const lists = async (tag, opts) => {                       // one camera at a time
      const q = await open(`${n}_${tag}`, opts), all = SIDS.map((sid) => { const b = q.read(parseInt(q.call(0x602c9604, { d0: sid }).regs.a0, 16), 16), len = b.readUInt16LE(12) / 2, v = q.read(b.readUInt32LE(4), 2 * len); return Array.from({ length: len }, (_, i) => v.readUInt16LE(2 * i)); });
      q.close(); return all;
    };
    const stock = await lists('stock', { patch: [] }), build = await lists('build');
    /* feature_btn_fn owns 47, 48, 49, 572, 573: Caduceus actions (0x7c01..) and MySet recall (3470..3473) before ours; Delete and SCP
     * (572, 573) have the movie button's choices without Preview (106). SCP (0x7c0a) comes before ours; on the SCP button (573) it is
     * the stock value 3200, and 0x7c0b is Off */
    const btn = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_btn_fn'), rec = stock[SIDS.indexOf(48)];
    const SCP = 0x7c0a, scp = (sid) => (btn && [47, 48, 49, 51, 53, 56, 572].includes(sid) ? [SCP] : []);
    const own = (v) => (v >= 0x7c00 && v < SCP) || (v >= 3470 && v <= 3473) || v === 1303;   // 1303: Preset MF, with feature_menu_a2
    SIDS.forEach((sid, i) => {
      const virtual = btn && [572, 573].includes(sid), first = virtual ? rec.filter((v) => v !== 106) : stock[i];
      const extra = btn && [47, 48, 49, 572, 573].includes(sid) ? build[i].filter(own) : [];
      if (extra.length || virtual) assert.ok(extra.length >= 4, `setting ${sid}: the Caduceus actions stay`);
      assert.deepEqual(build[i], [...first.slice(0, -1), ...extra, ...scp(sid), ...(lens ? [LENS] : []), ...([47, 48, 49, 56, ...(btn ? [572, 573] : [])].includes(sid) ? [FUNC] : []), OFF, ...(btn && sid === 573 ? [0x7c0b] : [])], `setting ${sid}`);
    });
    return `the buttons keep all their stock choices${lens ? ' and Lens Corr.' : ''}, plus Screenshot before Off (Delete and SCP too with feature_btn_fn); the arrow buttons do not get it`;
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
    /* the picture memory is in use: straight from the display's memory, the same picture */
    const other = o.u32(POOLS + 8 * 4 + 4), was = o.read(other + 8, 0x12); assert.equal(o.u32(other + 8), 0xb0000000);
    o.write(other + 8, le(BLOCK)); o.write(other + 0x14, Buffer.from([0, 0]));
    colors(take('large block in use: a small one', 2), rgb); assert.equal(o.u32(ST + 80), 5, 'the pool that is in the way is noted');
    o.write(SMALL + 0x14, Buffer.from([2, 0])); { o.do('rec'); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250'); assert.equal(o.st().lent, 0, 'no memory at all'); assert.equal(o.st().written, ++k); colors(o.file(k - 1), rgb); }
    o.write(SMALL + 0x14, Buffer.from([3, 0])); o.write(other + 8, was);
    { const p = o.read(PRIM + 0x14, 2); o.write(PRIM + 0x14, Buffer.from([19, 0])); o.do('rec'); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250'); assert.deepEqual([o.st().written, o.st().lent], [++k, 1], 'another block of the same pool in use is no obstacle'); colors(o.file(k - 1), rgb); o.write(PRIM + 0x14, p); }
    colors(take('memory free again'), rgb);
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
    return 'a menu with the addresses as the camera reports them, colors of a made-up live picture on both displays, scaling, the black edge of live view, a second layer with and without transparency, straight from the display when the memory is in use, memory behind the window; nothing on an unknown display';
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
    /* the memory is taken by someone else in the middle: no half file */
    const other = o.u32(POOLS + 8 * 4 + 4), was = o.read(other + 8, 0x12), taken = () => { o.write(other + 8, le(BLOCK)); o.write(other + 0x14, Buffer.from([0, 0])); };
    const half = (why, lent, act) => { let seen = false; o.do('rec:down'); for (let i = 0; i < 4000 && o.st().busy !== 0 || i < 3; i++) { if (!seen && o.st().busy && o.st().lent === lent) { seen = true; act(); } if (i === 4) o.do('rec:up'); o.do('wait:5'); }
      o.do('rec:up', 'wait:200'); assert.ok(seen, `${why}: caught in the middle`); const q = o.st(); assert.deepEqual([q.written, q.result, q.busy], [k, 2, 0], why); assert.equal(o.files().length, 7 + k, `${why}: removed`); assert.deepEqual([o.free(), o.read(SMALL + 0x14, 2)[0]], [20, 3], `${why}: given back`); };
    half('taken in the middle', 1, taken); half('a key while a small block is borrowed', 2, () => o.do('info:down', 'info:up')); o.write(other + 8, was);
    o.takes(++k, 1, 'after that');
    o.do('card:out', 'wait:1500'); { const q = o.press('rec', 'no card'); assert.deepEqual([q.written, q.result], [k, 10], 'no card'); }
    o.do('card:in', 'wait:3000'); o.takes(++k, 1, 'the card is back'); assert.equal(o.files().length, 7 + k);
    /* the file is made on the card only when the picture is finished in memory: switched off before that, nothing is left behind */
    { const size = 0x200000, name = `SHOT${String(7 + k).padStart(4, '0')}.PNG`; let before = 0, made; o.do('rec:down');
      for (let i = 0; i < 4000 && !made; i++) { if (i === 4) o.do('rec:up'); if (o.files().includes(name)) made = Buffer.concat(Array.from({ length: size / 65536 }, (_, j) => o.read(BLOCK + 0x1000000 + j * 65536, 65536))); else { before += o.st().busy ? 1 : 0; o.do('wait:5'); } }
      assert.ok(made && before > 3, `the file comes last (${before})`); for (let i = 0; i < 40 && o.st().busy; i++) o.do('wait:250');
      k++; assert.equal(o.st().written, k); const f = path.join(TMP, 'last.png'); o.ok(`card-get:${name}=${f}`); const all = fs.readFileSync(f); assert.ok(all.length > 100000 && all.equals(made.subarray(0, all.length)), 'finished before the file is made'); }
    o.write(ST + 8, le(1)); assert.equal(o.none(k, 0, 'a USB cable was seen'), 7 + k); o.close();
    return 'numbers go on after files that are there; AEL/AFL, magnifier, REC and L-Fn; other keys, movie mode and other functions stay the camera\'s; no half files, no file before the picture is finished, nothing without a card or after a USB cable';
  },
  async stack(n) {
    const o = await open(n); o.do(`SET:48=${FUNC}`); o.takes(1, 1, 'first');
    const mem = o.u32(ST + 76) + 0x40000000 - 1536 - 3072 - 4096 - 0x1800; // the line buffer is at the end of the stack, rounded up
    o.write(mem, Buffer.alloc(3072, 0xa5)); o.takes(2, 1, 'second'); o.do('menu', 'wait:500'); o.takes(3, 1, 'menu');
    const b = o.read(mem, 3072); let i = 0; while (i < 3072 && b[i] === 0xa5) i++;
    assert.equal(i, 3072, `half of the task's stack is never used (${i})`); o.close(); return 'less than half of the 6 KB stack is used';
  },
  async sign(n) {
    const seen = [];
    for (const device of ['tft', 'evf']) {
      const o = await open(`${n}_${device}`, { device }); o.do(`SET:48=${FUNC}`);
      for (const where of ['live view', 'menu', 'playback']) {
        if (where === 'menu') o.do('menu', 'wait:2500'); else if (where === 'playback') o.do('menu', 'wait:300', 'menu', 'wait:300', 'menu', 'wait:500', 's1', 's2', 'wait:1500', 'play', 'wait:1500');
        else for (let i = 0; i < 6; i++) { let c = 0; for (const v of o.shot('look').px) c += v > 128; if (c > 3000) break; o.do('info', 'wait:600'); }   // one that draws something
        /* the emulator's picture of the screen is only made anew when the camera's own menus draw: the layer's memory is read instead */
        const big = (at, n) => Buffer.concat(Array.from({ length: Math.ceil(n / 65536) }, (_, i) => o.read(at + i * 65536, Math.min(65536, n - i * 65536))));
        const layer = (as) => [0, 1, 2].map((k) => { const at = as ? as[k].at : (o.u32(0x9c000444 + 4 * k) | 0x80000000) >>> 0; return { at, b: big(at, 0x83400) }; });
        for (let t = 0; ; t++) {
          const before = layer(), a = o.shot('before'); let mid; o.do('rec:down');
          for (let i = 0; i < 4000 && (o.st().busy || i < 6); i++) { if (i === 4) o.do('rec:up'); if (!mid && o.u32(ST + 144)) mid = { k: o.u32(ST + 120) - 3, pitch: o.u32(ST + 124), pos: o.u32(ST + 132) * o.u32(ST + 124) + o.u32(ST + 128), was: o.u32(ST + 136) & 255, ink: o.u32(ST + 140), layer: layer() }; o.do('wait:5'); }
          const after = layer(before), now = layer(), same3 = (x, y) => x.every((l, k) => l.at === y[k].at && l.b.equals(y[k].b)); assert.ok(mid, `${where}: the sign was drawn`);
          if (!same3(before, after) && t < 5) continue;                      // the camera drew something itself (blinking)
          assert.ok(same3(before, after), `${where}: nothing of the sign is left`); { const l = now[mid.k].b; for (let y = 4; y < 18; y++) assert.ok(!l.subarray(mid.pos + y * mid.pitch, mid.pos + y * mid.pitch + 84).equals(mid.layer[mid.k].b.subarray(mid.pos + y * mid.pitch, mid.pos + y * mid.pitch + 84)), `${where}: not in the other buffer either`); } same(o.file(o.st().written - 1), a, `${where}: the sign is not in the file`);
          const m = mid.layer[mid.k], b0 = before[mid.k].b, x0 = mid.pos % mid.pitch, y0 = Math.floor(mid.pos / mid.pitch); let text = '';
          if (m.at !== before[mid.k].at && t < 5) continue; assert.equal(m.at, before[mid.k].at);
          for (let i = 0; i < m.b.length; i++) { const x = i % mid.pitch - x0, y = Math.floor(i / mid.pitch) - y0, inside = x >= 0 && x < 84 && y >= 0 && y < 22;
            if (!inside) { if (m.b[i] !== b0[i]) assert.fail(`${where}: something else changed`); } else { assert.equal(b0[i], mid.was); assert.ok([mid.ink & 255, mid.ink >> 8].includes(m.b[i])); if (y >= 4 && y < 18 && !(y & 1) && x >= 6 && x < 78 && !(x & 1)) text += (m.b[i] === mid.ink >> 8 ? '#' : '.') + (x === 76 ? '\n' : ''); } }
          assert.equal(text, ['.###...###..#...#..###..#...#..###..', '#...#.#...#.#...#...#...##..#.#...#.', '#.....#...#.#...#...#...##..#.#.....', '.###..#####.#...#...#...#.#.#.#.###.', '....#.#...#.#...#...#...#..##.#...#.', '#...#.#...#..#.#....#...#..##.#...#.', '.###..#...#...#....###..#...#..####.', ''].join('\n'), 'the letters');
          const pal = o.read(o.u32(0x60ed2ee8 + 4 * mid.k), 128), col = (c) => [...pal.subarray(4 * c, 4 * c + 4)]; assert.ok(col(mid.ink >> 8).every((v, i) => (i < 3 ? v > 200 : v === 31)) && col(mid.ink & 255).every((v, i) => (i < 3 ? v < 40 : v === 31)), 'white on black'); break;
        }
        seen.push(`${device} ${where}`);
      }
      o.close();
    }
    return `SAVING stands on the display while a file is made, not in the file, and nothing of it is left (${seen.join(', ')})`;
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
    /* the state is part of the image, 0 from the load; nothing else of ours in the image is ever written */
    const p = await open(n); assert.ok(p.read(ST, ST_LEN).equals(Buffer.alloc(ST_LEN)), 'the state is 0 after a start'); p.do(`SET:48=${FUNC}`);
    const img = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.filter((e) => /^screenshot: \.(sh_|rodata)/.test(e.why)).map((e) => [parseInt(e.addr, 16), e.new.length / 2]), all = () => img.map(([a, l]) => p.read(a, l).toString('hex')).join();
    const before = all(); p.takes(1, 1, 'first'); p.takes(2, 1, 'once more'); assert.equal(all(), before, 'our code and constants are never written');
    assert.ok(p.read(ST + 160, ST_LEN - 160).equals(Buffer.alloc(ST_LEN - 160)), 'nothing behind the state'); p.close();
    return 'the state is 0 after a start; our code and constants are never written';
  },
  async delete_scp(n) {
    const m = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules; if (!m.includes('feature_btn_fn') || !m.includes('feature_lens_corr')) return 'skipped: no btn_fn or lens_corr in this build';
    const o = await open(n), off = () => o.read(LENS_OFF, 1)[0], DEL = ['delete:down', 'wait:250', 'delete:up', 'wait:400'], SCP = ['shortcut:down', 'wait:250', 'shortcut:up', 'wait:400'];
    o.do(`SET:572=${LENS}`, `SET:573=${LENS}`); let want = 0;
    for (const k of [DEL, SCP, DEL, DEL, SCP]) { o.do(...k); want ^= 1; assert.equal(off(), want, `${k[0]} flips it once`); }
    o.do('SET:572=3200', ...DEL); assert.equal(off(), want, 'Off'); assert.equal(o.files().length, 0);
    o.do('switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500', `SET:572=${LENS}`, `SET:573=${LENS}`, ...DEL, ...SCP); assert.equal(off(), want, 'Video mode: stays stock'); o.close();
    return 'Lens Corr. on Delete and SCP flips once per press, and does nothing in Video mode';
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
