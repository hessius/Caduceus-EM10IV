#!/usr/bin/env node
/**
 * om-emu verifier for feature_lens_corr (--lens-corr, port/docs/lens_correction.md). All results emulator-only.
 *   node port/scripts/emu_harness/verify_lens_corr_emu.mjs [case ...]      E140_EDITS: test a given edits.json
 *   LENS_CORR_SHOTS=<folder>: keep the menu screenshots there
 * Builds once, then runs every case in its own process, side by side.
 *
 * The emulator has no lens corrections and develops no pictures: the camera's own routines are called with made-up lens data
 * and shot records, and their answers are compared with the stock firmware's. What the pictures look like needs a camera.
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
const TMP = process.env.LENS_CORR_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-lenscorr-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
const MYSET_MENU = () => fs.existsSync(EDITS) && JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules?.includes('feature_myset_menu');
const HIGH_RES = () => fs.existsSync(EDITS) && JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules?.includes('feature_high_res');
const SHOTS = process.env.LENS_CORR_SHOTS || TMP;
const OFF = 0xa2682cd8, FUNC = 285, NONE = 3200, SIDS = [47, 48, 49, 571, 572, 573, 56, 51, 53];
const h = (x) => `0x${(x >>> 0).toString(16)}`;

async function open(name, patch = [EDITS], opts = {}) {
  const s = await openSession({ model: 'E140', patch, say: () => {}, ...opts });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.do = (...ts) => { for (const t of ts) o.ok(t); };
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.write = (a, hex) => o.ok(`write:${h(a)}=${hex}`);
  o.call = (fn, regs, x = {}) => {
    const q = s.input({ type: 'debug', op: 'call', fn, regs, ...x });
    assert.ok(q.debug?.ok, `${name}: call ${h(fn)}: ${JSON.stringify(q).slice(0, 500)}`); return q.debug;
  };
  o.off = (v) => o.write(OFF, v ? '01' : '00');
  o.isOff = () => o.read(OFF, 1)[0];
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:1500');
  return o;
}
const floats = (v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeFloatLE(x, 4 * i)); return b.toString('hex'); };

/* ---- photo and raw development: 0x603f8015(a0 = job, a1 = what the developer is told); job +28 = shot record ---- */
const FLAGS = 0x23, DIST = [1.5, 0.25, -0.125, 1.0], FRINGE = [2, 3, 4, 5, 6, 7], REC = 0x400;
const photo = (o) => {
  const q = o.call(0x603f8015, { a0: 'scratch', a1: 'scratch+0x200' }, {
    scratch: REC + 0x6200, frame: [0xf0, 72],
    mem: [['scratch+0x200', '00'.repeat(128)], ['scratch+28', `=scratch+${h(REC)}`], [`scratch+${REC + 6294}`, FLAGS.toString(16)], [`scratch+${REC + 6368}`, floats(DIST)],
      [`scratch+${REC + 6388}`, floats(FRINGE)], [`scratch+${REC + 6440}`, '0100']],
    read: [['scratch+0x200', 128], [`scratch+${REC + 6294}`, 1], [`scratch+${REC + 6368}`, 16], [`scratch+${REC + 6388}`, 24]] });
  assert.deepEqual(q.reads.slice(1).map((r) => r.hex), [FLAGS.toString(16), floats(DIST), floats(FRINGE)], 'the shot record stays as it was');
  const b = Buffer.from(q.reads[0].hex, 'hex');
  return { dist: b[104], fringe: b[105], sharp: b[106], d: b.toString('hex', 0, 16), f: b.toString('hex', 28, 52) };
};
const ON = { dist: 1, fringe: 1, sharp: 1, d: floats(DIST), f: floats(FRINGE) };
const GONE = { dist: 0, fringe: 0, sharp: 1, d: '00'.repeat(16), f: '00'.repeat(24) };

/* ---- live view: 0x601f8ac1(d0 = what, a0 = request, a1 = answer: 6 coefficients, scale) -> d0 = valid ---- */
const LENS_KIND = 0xa271cac8, LIVE = 0x601f8ac1, SAME = '00'.repeat(24) + '0000803f';
function lensData(o, valid) {        // Micro Four Thirds lens that sends its own data (LensProperties 0x4180, as the DJI 15mm)
  const lens = parseInt(o.call(0x601f23d8, { d0: 0 }).regs.a0, 16); assert.ok(lens, 'the lens record is there');
  o.write(LENS_KIND, '0200');         // what 0x601f3f86 reads: a lens with contacts (the emulator's lens has no driver)
  o.write(lens + 4, valid ? '00800000' : '00000000'); o.write(lens + 1088, '80410000'); o.write(lens + 1088 + 47, '00');
  o.write(lens + 4312 + 20, floats(Array.from({ length: 1200 }, (_, i) => 1.25 + i / 1024)));
}
const live = (o, what) => {
  const q = o.call(LIVE, { d0: what, d1: 0, a0: 'scratch', a1: 'scratch+0x40' }, { scratch: 0x80, frame: [0xf0, 48], mem: [['scratch', '00'.repeat(64)], ['scratch+0x40', 'aa'.repeat(28)]], read: [['scratch+0x40', 28]] });
  return { valid: parseInt(q.regs.d0, 16) & 0xff, data: q.reads[0].hex };
};

/* ---- screenshots ---- */
function png(file) {
  const f = fs.readFileSync(file), idat = []; let w, hgt, ch;
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o), type = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n);
    if (type === 'IHDR') { w = d.readUInt32BE(0); hgt = d.readUInt32BE(4); assert.equal(d[8], 8); ch = { 0: 1, 2: 3, 6: 4 }[d[9]]; assert.ok(ch, 'png kind'); }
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
/* the box around every different pixel, or null; the ISO value (right edge) is left out, it blinks in the stock firmware too */
function differ(a, b) {
  const [p, q] = [png(a), png(b)]; let box = null; assert.deepEqual([p.w, p.h, p.ch], [q.w, q.h, q.ch]);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w * 0.88; x++) for (let c = 0; c < p.ch; c++) {
    const i = (y * p.w + x) * p.ch + c;
    if (p.px[i] !== q.px[i]) box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return box && box.map((v, i) => Math.round(v * [720, 480][i % 2] / [p.w, p.h][i % 2]));
}
async function sign(n, device) {
  const run = async (tag, patch, press) => {
    const o = await open(`${n}_${tag}`, patch, { device }), f = {};
    const shot = (t) => { f[t] = path.join(SHOTS, `${n}_${tag}_${t}.png`); o.ok(`shot:${f[t]}`); };
    if (patch.length) o.do(`SET:48=${FUNC}`); else o.do(`SET:48=${NONE}`);
    o.do('wait:300');
    for (let i = 0; i < 2 + press; i++) o.do('rec', 'wait:600');       // the first press also closes the start screen
    if (patch.length) assert.equal(o.isOff(), press);
    for (let i = 0; i < 4; i++) { shot(`info${i}`); o.do('info', 'wait:500'); }
    o.do('menu', 'wait:500'); shot('menu'); o.do('menu', 'wait:600'); shot('after_menu');
    o.do('play', 'wait:500'); shot('play'); o.do('play', 'wait:600'); shot('after_play');
    if (press) { o.do('rec', 'wait:600'); assert.equal(o.isOff(), 0); }
    shot('last'); o.close(); return f;
  };
  const stock = await run('stock', [], 0), on = await run('on', [EDITS], 0), off = await run('off', [EDITS], 1);   // one camera at a time
  const seen = {};
  for (const t of Object.keys(stock)) {
    seen[t] = differ(on[t], off[t]);
    if (process.env.LENS_CORR_VERBOSE) console.log(device, t, 'stock/on', differ(stock[t], on[t]), 'on/off', seen[t]);
    // feature_myset_menu renames Shooting Menu 1's first row ("Reset" -> "Reset / Custom Modes"): that row, and only it, may differ
    const vsStock = differ(stock[t], on[t]);
    // feature_high_res adds two rows to that page: only on = off is checked there
    if (t === 'menu' && HIGH_RES()) assert.ok(vsStock, 'menu: the two new rows');
    else if (t === 'menu' && vsStock && MYSET_MENU()) assert.ok(vsStock[0] >= 160 && vsStock[1] >= 70 && vsStock[2] <= 560 && vsStock[3] <= 108,
      `${t}: only the renamed MySet menu row differs from stock: ${vsStock}`);
    else assert.equal(vsStock, null, `${t}: the same as the stock firmware while on`);
    if (['menu', 'play', 'last'].includes(t)) assert.equal(seen[t], null, `${t}: no sign (${seen[t]})`);
    else if (seen[t]) assert.ok(seen[t][0] >= 95 && seen[t][1] >= 48 && seen[t][2] <= 300 && seen[t][3] <= 76, `${t}: only the sign differs: ${seen[t]}`);
  }
  for (const t of ['info0', 'after_menu', 'after_play']) assert.ok(seen[t], `${t}: the sign is there`);
  const with_ = Object.keys(seen).filter((t) => t.startsWith('info') && seen[t]).length;
  return `${device}: shown while off (${with_} of 4 information screens, also after menu and playback), not in menus or playback, gone when on again; nothing else changes`;
}

const CASES = {
  async buttons(n) {
    const o = await open(n);
    assert.equal(o.isOff(), 0, 'corrections are on at the start');
    o.do('SET:158=2');                                            // arrow buttons: direct functions
    for (const sid of SIDS) { o.do(`SET:${sid}=${FUNC}`); assert.equal(o.ok(`setting:${sid}`).setting.value, FUNC); }
    let want = 0;
    for (const key of ['rec', 'exp', 'right', 'down', 'rec', 'rec']) {
      o.ok(key); const q = o.ok('wait:300'); want ^= 1;
      assert.equal(q.gui, 'SS_COMMON/ID_ST_CA_REQ_DISP', `${key}: stays in live view`);
      assert.equal(o.isOff(), want, `${key} flips it once`);
    }
    o.do('rec', 'wait:300'); assert.equal(o.isOff(), 1);
    o.do('s1', 's2', 'wait:1000'); assert.equal(o.isOff(), 1, 'a photo leaves it alone');
    o.do('menu', 'wait:300', 'rec', 'wait:300'); assert.equal(o.isOff(), 1, 'does nothing in the menu');
    o.do('menu', 'wait:500', `SET:48=${NONE}`, 'rec', 'wait:300'); assert.equal(o.isOff(), 1, 'Off does nothing');
    o.close();
    return `accepted by all ${SIDS.length} button settings; movie button, magnifier, right and down flip it once per press`;
  },
  async values(n) {
    /* feature_btn_fn owns these lists in a combined build; verify_screenshot_emu.mjs checks them there */
    if (JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_btn_fn')) return 'skipped: feature_btn_fn build, lists checked by verify_screenshot_emu.mjs';
    const seen = {};
    for (const [tag, patch] of [['stock', []], ['build', [EDITS]]]) {
      const o = await open(`${n}_${tag}`, patch);
      for (const sid of [...SIDS, 1266, 54, 55]) {
        const rec = parseInt(o.call(0x602c9604, { d0: sid }).regs.a0, 16), b = o.read(rec, 16), len = b.readUInt16LE(12) / 2, v = o.read(b.readUInt32LE(4), 2 * len);
        (seen[sid] ??= []).push(Array.from({ length: len }, (_, i) => v.readUInt16LE(2 * i)));
      }
      o.close();
    }
    /* feature_screenshot adds its function to four of the same lists (docs/screenshot.md) */
    const shot = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_screenshot') ? ['47', '48', '49', '56'] : [];
    assert.ok(!JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_btn_fn'), 'a build with feature_btn_fn: see lists in verify_screenshot_emu.mjs');
    for (const [sid, [stock, build]] of Object.entries(seen)) assert.deepEqual(build, [...stock.slice(0, -1), FUNC, ...(shot.includes(sid) ? [3265] : []), NONE], `setting ${sid}`);
    return `every button keeps all its stock choices, plus the new one${shot.length ? ' (and Screenshot on four of them)' : ''} before Off`;
  },
  async memory(n) {
    /* AGENTS.md rule 7: the switch's byte is in a gap the stock firmware never writes to */
    const o = await open(n, []);
    assert.equal(o.read(OFF & ~3, 4).toString('hex'), '00000000', 'cleared at the start');
    o.write(OFF & ~3, 'a5c35a3c');
    o.do('s1', 's2', 'wait:800', 'info', 'wait:300', 'menu', 'wait:300', 'down', 'menu', 'wait:300', 'play', 'wait:500', 'play', 'wait:300', 's1', 's2', 'wait:800');
    assert.equal(o.read(OFF & ~3, 4).toString('hex'), 'a5c35a3c', 'untouched'); o.close();
    return 'the byte is 0 after the start and the stock firmware leaves it alone (photo, information screens, menu, playback)';
  },
  async photos(n) {
    const o = await open(n);
    o.off(0); assert.deepEqual(photo(o), ON, 'on'); o.off(1); assert.deepEqual(photo(o), GONE, 'off'); o.off(0); assert.deepEqual(photo(o), ON, 'on again');
    o.close();
    const s = await open(`${n}_stock`, []); assert.deepEqual(photo(s), ON, 'stock'); s.close();
    return 'on = the same as the stock firmware; off = no distortion or fringe data, sharpness data and the shot record untouched';
  },
  async live(n) {
    const run = async (tag, patch) => {
      const o = await open(`${n}_${tag}`, patch), out = [];
      for (const valid of [1, 0]) {
        lensData(o, valid);
        for (const what of [1, 2, 3]) {
          const on = live(o, what); out.push(on);
          assert.equal(on.valid, valid, `${tag}: valid as set up`);
          if (!patch.length) continue;
          o.off(1); const off = live(o, what); o.off(0);
          assert.deepEqual(off, { valid, data: SAME }, 'off: valid as before, changes nothing');
          assert.deepEqual(live(o, what), on, 'on again');
        }
      }
      assert.notEqual(out[2].data, SAME, `${tag}: on, the lens's data is used`);
      o.close(); return out;
    };
    assert.deepEqual(await run('build', [EDITS]), await run('stock', []), 'on = the same as the stock firmware');
    return 'valid lens data becomes "no change" and stays valid, so live view is not blanked; on = the same as the stock firmware';
  },
  async points(n) {
    /* the coordinate maths (AF frames, touch): 0x601f8648(d0, d1 = centre, a0 = point, a1 = answer) must not move a point when off */
    const o = await open(n); lensData(o, 1);
    const map = (x, y) => {
      const b = Buffer.alloc(4); b.writeInt16LE(x, 0); b.writeInt16LE(y, 2);
      const q = o.call(0x601f8648, { d0: 320, d1: 240, a0: 'scratch', a1: 'scratch+0x10' }, { scratch: 0x40, frame: [0xf0, 88], mem: [['scratch', b.toString('hex')]], read: [['scratch+0x10', 4]] });
      const r = Buffer.from(q.reads[0].hex, 'hex'); return [r.readInt16LE(0), r.readInt16LE(2)];
    };
    const pts = [[320, 240], [10, 10], [630, 20], [100, 400], [600, 470]];
    o.off(0); const on = pts.map((p) => map(...p)); o.off(1);
    pts.forEach((p) => { const r = map(...p); assert.ok(Math.abs(r[0] - p[0]) <= 1 && Math.abs(r[1] - p[1]) <= 1, `${p} -> ${r}`); });
    assert.ok(on.some((r, i) => Math.abs(r[0] - pts[i][0]) > 1), `on: points do move (${JSON.stringify(on)})`);
    o.close(); return 'off: focus point positions are not shifted';
  },
  sign_monitor: (n) => sign(n, 'tft'),
  sign_viewfinder: (n) => sign(n, 'evf'),
  async sign_tag(n) {
    /* with a border preview the two share widget 29: tag 0xb000 + bits, 0x80 = sign, level 7 = no border */
    const fix = path.join(TMP, 'fix'), card = path.join(TMP, 'card.bin');
    for (const [c, a] of [['python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', fix]], ['node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']],
      ['node', [omEmu('emu/bin/card.mjs'), 'put', card, path.join(fix, 'valid_v4.bin'), 'EM10MOD/LOOKS.BIN']]]) { const r = spawnSync(c, a, { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
    const o = await open(n, [EDITS], { card }), tags = [];
    const tag = (want, why) => { const q = o.ok('trace:off') && o.read(0x6246d3a4 + 260, 2).readUInt16LE(0); tags.push(h(q)); assert.equal(h(q), h(want), why); };
    o.do(`SET:48=${FUNC}`);
    for (const t of ['menu', 'ok', 'down', 'ok', ...Array(7).fill('down'), 'ok', 'menu']) o.ok(t);
    o.do('wait:600'); tag(0, 'no border, on');
    o.do('rec', 'wait:600'); tag(0xb087, 'no border, off');
    o.do('SET:878=8', 'wait:600'); tag(0xb082, 'white border 3, off'); o.ok(`shot:${path.join(SHOTS, `${n}_border_and_sign.png`)}`);
    o.do('rec', 'wait:600'); tag(0xb002, 'white border 3, on');
    o.do('SET:878=0', 'rec', 'wait:600'); tag(0xb087, 'no border, off');
    o.do('write:0x61fa74fc=0f000000', 'SET:155=1', 'wait:600'); tag(0, 'movie mode');
    o.close(); return `sign and border preview together and apart; no sign in movie mode (${tags.join(' ')})`;
  },
};

const names = process.argv.slice(2);
if (process.env.LENS_CORR_CHILD) {
  console.log(`[PASS] ${names[0]}: ${await CASES[names[0]](names[0])}`);
} else {
  if (!process.env.E140_EDITS) {
    const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_lens_corr'], version='0.5.1', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, `build failed:\n${r.stdout}\n${r.stderr}`);
  }
  assert.ok(JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_lens_corr'), 'the build has feature_lens_corr');
  const runs = (names.length ? names : Object.keys(CASES)).map((c) => new Promise((done) => {
    const p = spawn(process.execPath, [ME, c], { env: { ...process.env, LENS_CORR_CHILD: '1', LENS_CORR_TMP: TMP, LENS_CORR_SHOTS: SHOTS, E140_EDITS: EDITS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
    for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
    p.on('close', (code) => { console.log(code ? `[FAIL] ${c}\n${t.slice(0, 1800)}` : t.trim()); done(code); });
  }));
  const bad = (await Promise.all(runs)).some(Boolean);
  if (!bad && !process.env.LENS_CORR_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'LENS CORR: FAIL' : 'LENS CORR: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
