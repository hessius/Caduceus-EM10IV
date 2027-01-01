#!/usr/bin/env node
/* om-emu verifier for feature_grid_cross (Cross, Ticks) and feature_level_line (port/docs/v0.5.4_lines.md). emulator-only.
 *   E140_EDITS=<build with both> E140_BASE=<the same build without them> node port/scripts/emu_harness/verify_lines_emu.mjs [case ...]
 * Without a case it runs all, two at a time, each in its own process. LINES_SHOTS=<folder> keeps screenshots. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname), SELF = new URL(import.meta.url).pathname;
const { E140_EDITS: EDITS, E140_BASE: BASE, LINES_SHOTS: SHOTS } = process.env;
assert.ok(EDITS && fs.existsSync(EDITS), 'E140_EDITS: a build with feature_grid_cross and feature_level_line');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const KEYRING = 'write:0x6224cba0=b0cb2462b0cb2462b0cb24622c010000';      // the UI's key ring, see verify_pro_capture_emu.mjs
const MODULES = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules ?? [];
const TO_PAGE = `menu,left,down,down,down,down,right,${MODULES.includes('feature_menu_a2') ? 'down,' : ''}down,down,right`; // custom menu, the page with Displayed Grid
const ART1 = 'menu,ok,down,ok,down,down,down,down,down,down,down,ok,menu';
const name = process.argv[2];

function png(file) {
  const f = fs.readFileSync(file), id = []; let w, h, ch;
  for (let o = 8; o < f.length;) { const n = f.readUInt32BE(o), t = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; } if (t === 'IDAT') id.push(d); o += 12 + n; }
  const r = zlib.inflateSync(Buffer.concat(id)), st = w * ch, px = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) { const ft = r[y * (st + 1)]; for (let x = 0; x < st; x++) { const a = x >= ch ? px[y * st + x - ch] : 0, b = y ? px[(y - 1) * st + x] : 0, c = x >= ch && y ? px[(y - 1) * st + x - ch] : 0; let v = r[y * (st + 1) + 1 + x]; if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1; else if (ft === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } px[y * st + x] = v & 255; } }
  return { w, h, at: (x, y) => { const o = (y * w + x) * ch; return [px[o], px[o + 1], px[o + 2]]; } };
}
const far = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
function changed(a, b, t = 4) { const s = []; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (far(a.at(x, y), b.at(x, y)) >= t) s.push([x, y]); return s; }
const box = (s) => s.length ? [Math.min(...s.map((p) => p[0])), Math.min(...s.map((p) => p[1])), Math.max(...s.map((p) => p[0])), Math.max(...s.map((p) => p[1]))] : null;

async function open(extra = {}, edits = EDITS) {
  const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
  const s = await openSession({ model: 'E140', patch: [edits], say: () => {}, strict: 'on', ...extra });
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${JSON.stringify(r).slice(0, 500)}`); return r; };
  const o = {
    s, step, sid: (n) => step(`setting:${n}`).setting.value,
    keys: (l) => { for (const k of l.split(',')) { step(k); step('wait:300'); } },
    shot: (n) => { const f = SHOTS ? path.join(SHOTS, `${n}.png`) : tp(`lines_${name}.png`); step(`shot:${f}`); return png(f); },
    grid: (v) => { step(`SET:155=${v}`); o.keys('menu,menu'); step('wait:500'); },      // a visit to the menu makes live view read it
    level: () => { for (let i = 0; i < 3; i++) { step('info'); step('wait:500'); } },     // INFO three times: the display with the gauge
    tilt: (r, p = 0) => { step(`tilt:roll=${r},pitch=${p}`); step('wait:500'); },
    count: (pcs, toks) => { step(`trace:${pcs.map((p) => `0x${p.toString(16)}`)}`); const c = pcs.map(() => 0); for (const t of [...toks, 'trace:off']) for (const [k, v] of Object.entries(step(t).hit_counts ?? {})) pcs.forEach((p, i) => { if ((Number(k) & 0xffffff) === ((p - 0x20020) & 0xffffff) || Number(k) === p) c[i] += v; }); return c; },
  };
  step('wait:2500'); step(KEYRING);
  return o;
}

const LCD = { 1: [40, 0, 679, 479], 2: [0, 0, 719, 479], 3: [0, 37, 719, 441], 4: [120, 0, 599, 479], 9: [180, 0, 539, 479], 6: [0, 105, 719, 374], 7: [0, 87, 719, 392] };
const mid = ([x0, y0, x1, y1]) => [x0 + ((x1 - x0 + 1) >> 1), y0 + ((y1 - y0 + 1) >> 1)];
function checkCross(off, img, r, what) {
  const s = changed(off, img), [cx, cy] = mid(r), free = s.filter(([x, y]) => (x === cx || x === cx - 1) && y >= r[1] && y <= r[3] || (y === cy || y === cy - 1) && x >= r[0] && x <= r[2]);
  assert.equal(free.length, s.length, `${what}: pixels outside the cross: ${JSON.stringify(s.filter((p) => !free.includes(p)).slice(0, 5))}`);
  const all = 2 * (r[3] - r[1] + 1) + 2 * (r[2] - r[0] + 1) - 4;
  assert.ok(s.length > 0.7 * all, `${what}: ${s.length} of ${all} pixels`);        // the rest lies under other signs
  return s.length;
}
// The line's height at a column, from pixels: the rows of white or green there
const rowsAt = (img, x) => { const l = []; for (let y = 145; y < 335; y++) { const [r, g, b] = img.at(x, y); if (Math.min(r, g, b) > 240 || g > 230 && r < 40 && b < 100) l.push(y); } return l; };
function checkLine(img, roll, cx, what) {
  const step = Math.max(-100, Math.min(100, roll * 5)), out = [];
  for (const u of [-230, -140, -60, 60, 140, 230]) {
    const l = rowsAt(img, cx + u), want = 239.5 + Math.tan(step / 5 * Math.PI / 180) * u, got = l.reduce((a, b) => a + b, 0) / l.length;
    assert.ok(l.length >= 2 && l.length <= 3 && Math.abs(got - want) <= 1.6, `${what}: roll ${roll}, column ${u}: rows ${l}, expected about ${want.toFixed(1)}`); out.push(Math.abs(got - want));
  }
  const green = img.at(cx - 253, 239)[0] < 40; assert.equal(green, Math.abs(step) <= 1.01, `${what}: colour at roll ${roll}`);
  return Math.max(...out);
}
const cases = {
  async menu() {
    const nv = tp('lines_nv.json'); if (fs.existsSync(nv)) fs.unlinkSync(nv);
    let o = await open({ nvram: nv }); o.keys(TO_PAGE); o.shot('menu_page');
    o.keys('down,down,down,down,right,up,up'); o.shot('menu_cross'); o.keys('ok'); assert.equal(o.sid(155), 10, 'Cross chosen');
    const cross = o.shot('menu_after'); o.keys('right,down'); o.keys('ok'); assert.equal(o.sid(155), 11, 'Ticks chosen'); assert.ok(changed(cross, o.shot('menu_ticks'), 40).length > 40, 'the row names Cross and Ticks');
    o.keys('right,up,ok'); assert.equal(o.sid(155), 10); o.keys('down'); const std = o.shot('menu_standard');
    o.keys('right,down'); o.shot('menu_line'); o.keys('ok'); assert.equal(o.sid(874), 1, 'Line chosen'); assert.ok(changed(std, o.shot('menu_line_after'), 40).length > 40, 'the row names Standard and Line');
    o.keys('down'); o.shot('menu_next_row'); o.keys('menu,menu,menu'); o.step('wait:500'); assert.deepEqual([155, 874].map(o.sid), [10, 1]);
    o.step('power:off'); o.step('restart'); o.step('wait:2500'); assert.deepEqual([155, 874].map(o.sid), [10, 1], 'kept after power-off');
    return 'chosen with the keys, kept after power-off and on';
  },
  async grid() {
    const o = await open(), out = []; o.grid(0);
    for (const [asp, r] of Object.entries(LCD)) {
      o.step(`SET:270=${asp}`); o.grid(0); const off = o.shot(`grid_off_${asp}`); o.grid(10); const n = checkCross(off, o.shot(`cross_lcd_${asp}`), r, `LCD aspect ${asp}`);
      o.grid(11); const t = changed(off, o.shot(`ticks_lcd_${asp}`)), b = box(t); assert.ok(b[0] >= r[0] && b[1] >= r[1] && b[2] <= r[2] && b[3] <= r[3] && t.length > 100, `ticks ${asp}: ${b}`);
      o.grid(0); assert.equal(changed(off, o.shot('grid_back')).length, 0, `aspect ${asp}: nothing left behind`); out.push(`${asp}:${n}`);
    }
    return `LCD, 7 aspects: Cross in the middle and inside the picture (${out.join(' ')}), Ticks inside, Off leaves nothing`;
  },
  async stock() {      // the seven stock choices and the stock gauge look as in the build without the options
    const run = async (edits) => { const o = await open({}, edits), l = []; for (const v of [0, 5, 6, 1, 7, 8, 9]) { o.grid(v); l.push(o.shot('stock_grid')); } o.grid(0); o.level(); for (const r of [0, 3, -7, 30, 88, -88, 178, 2]) { o.tilt(r); l.push(o.shot('stock_gauge')); } return l; };
    assert.ok(BASE && fs.existsSync(BASE), 'E140_BASE'); const a = await run(EDITS), b = await run(BASE);
    a.forEach((x, i) => assert.equal(changed(x, b[i], 1).length, 0, `picture ${i} differs`)); return `${a.length} pictures equal to the build without the options (7 grids, gauge at 8 tilts)`;
  },
  async evf() {
    const o = await open({ device: 'evf' }), k = 1.6, off0 = (o.grid(0), o.shot('evf_off')); assert.equal(off0.w, 1024);
    o.grid(10); const s = changed(off0, o.shot('cross_evf'), 8), on = s.filter(([x, y]) => Math.abs(x / k - 319.7) < 2.2 || Math.abs(y / k - 239.7) < 2.2); assert.ok(on.length === s.length && s.length > 2000, `EVF cross ${s.length} ${on.length}`);
    o.grid(0); o.step('SET:874=1'); o.level(); const l = [];
    for (const r of [0, 5, -12]) { o.tilt(r); const i = o.shot(`line_evf_${r}`); for (const u of [-200, -100, 100, 200]) { const x = Math.round((320 + u) * k), rows = []; for (let y = 230; y < 540; y++) { const p = i.at(x, y); if (Math.min(...p) > 195 || p[1] > 190 && p[0] < 70 && p[2] < 120) rows.push(y); } const got = rows.reduce((a, b) => a + b, 0) / rows.length / k, want = 239.7 + Math.tan(r * Math.PI / 180) * u; assert.ok(Math.abs(got - want) < 2.2, `EVF line ${r} ${u}: ${got} / ${want}`); l.push(Math.abs(got - want)); } }
    return `viewfinder: Cross in the middle, line at 0 / 5 / -12 degrees within ${Math.max(...l).toFixed(1)} px`;
  },
  async movie() {
    const o = await open(); o.step('switch:mode_dial=4'); o.step('wait:2000'); const mode = o.sid(44); assert.equal(mode, 1, 'movie mode'); o.grid(0); const off = o.shot('movie_off'); o.grid(1); const th = box(changed(off, o.shot('movie_thirds')));
    o.grid(10); const s = changed(off, o.shot('cross_movie')), b = box(s); assert.ok(s.length > 1000, `movie: cross ${s.length}, thirds ${th}, mode ${mode}`); const [cx, cy] = mid(LCD[3]), c = s.filter(([x, y]) => x === cx || x === cx - 1 || y === cy || y === cy - 1); assert.equal(c.length, s.length, 'movie: cross in the middle');
    assert.ok(b[1] >= 37 && b[3] <= 441, `movie: inside 16:9, ${b}`); o.grid(0); o.step('SET:874=1'); const seen = []; for (let i = 0; i < 6; i++) { o.step('info'); o.step('wait:500'); o.tilt(5); const im = o.shot('line_movie'); if (rowsAt(im, 500).length === 2 && rowsAt(im, 220).length === 2) { checkLine(im, 5, 360, 'movie'); seen.push(i); } }
    return `movie mode (${mode}): Cross ${b} (thirds ${th}); line on INFO displays ${seen.length ? seen.join() : 'none (no gauge there)'}`;
  },
  async line() {
    const o = await open(), out = []; o.step('SET:874=1'); o.tilt(0); const plain = (o.keys('info'), o.shot('line_other_display')); assert.equal(rowsAt(plain, 220).length, 0, 'no line on another display'); o.keys('info,info'); o.step('wait:300');
    for (const r of [0, 0.4, 1, -1, 3, -3, 7, -12, 19, 20, 35, -40]) { o.tilt(r); out.push(checkLine(o.shot(`line_${r}`), r, 360, 'LCD')); }
    o.tilt(3); const a = o.shot('line_a'); for (const r of [88, -88, 178]) { o.tilt(r); assert.equal(rowsAt(o.shot(`gauge_${r}`), 500).length, 0, `roll ${r}: no line in portrait`); o.tilt(3); assert.equal(changed(a, o.shot('line_b')).length, 0, `back from ${r}: the same picture`); }
    for (const p of [30, 70, 85, -70]) { o.tilt(3, p); o.shot(`line_pitch_${p}`); } o.tilt(3); assert.equal(changed(a, o.shot('line_b')).length, 0, 'back from pitch');
    o.step('info'); o.step('wait:500'); assert.equal(rowsAt(o.shot('line_gone'), 220).length, 0, 'the next display has no line');
    return `LCD: 12 tilts within ${Math.max(...out).toFixed(1)} px, stops at 20 degrees, portrait and upside down fall back, other displays clean`;
  },
  async toggle() {     // Line -> Standard -> Line in one session: the stock gauge comes back whole
    const o = await open(); o.level(); o.tilt(4); const st = o.shot('gauge_std'); o.step('SET:874=1'); o.step('wait:600'); o.tilt(4.4); o.tilt(4); checkLine(o.shot('line_on'), 4, 360, 'on');
    o.step('SET:874=0'); o.step('wait:600'); o.tilt(9); o.tilt(4); assert.equal(changed(st, o.shot('gauge_std2')).length, 0, 'the stock gauge as before'); o.step('SET:874=1'); o.step('wait:600'); o.tilt(9); checkLine(o.shot('line_on2'), 9, 360, 'on again'); return 'Standard and Line change both ways in live view without a trace';
  },
  async border() {     // border preview on, with Cross and with the line
    const card = tp('lines_card.bin'), fix = tp('lines_fix'), sh = (c, a) => { const r = spawnSync(c, a, { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    sh('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', fix]); sh('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']); sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, path.join(fix, 'valid_v4.bin'), 'EM10MOD/LOOKS.BIN']);
    const o = await open({ card }); o.keys(ART1); const bdr = (v) => { o.step(`SET:878=${v}`); o.step('wait:400'); o.keys('menu,menu'); o.step('wait:400'); };
    o.grid(0); bdr(0); const off = o.shot('bdr_off'); bdr(8); const w = o.shot('bdr_white'); assert.ok(changed(off, w).length > 20000, 'the border preview shows');
    o.grid(10); const both = o.shot('bdr_cross'), d = changed(w, both); const [cx, cy] = [360, 240]; assert.ok(d.length > 1500 && d.every(([x, y]) => x === cx || x === cx - 1 || y === cy || y === cy - 1), 'the cross alone comes on top of the border');
    o.grid(0); assert.equal(changed(w, o.shot('bdr_back')).length, 0, 'the border alone again'); o.step('SET:874=1'); o.level(); o.tilt(6); const l = o.shot('bdr_line'); checkLine(l, 6, 360, 'with border'); assert.ok(far(l.at(50, 240), off.at(50, 240)) > 60, 'the border stays with the line');
    return 'with the border preview: Cross and line on top, border unchanged after';
  },
  async xpan() {
    const o = await open(); o.step('SET:270=6'); o.grid(10); o.step('SET:874=1'); o.level(); o.tilt(5); const i = o.shot('xpan_cross_line'); const l = rowsAt(i, 500); assert.ok(l.length >= 2, 'line in XPan'); o.tilt(0.2); return 'XPan with Cross and line together';
  },
  async selftest() {   // the camera's own self-test after use of both, and no memory, load-order or unloaded-code finding
    if (!MODULES.includes('feature_selftest')) return 'skipped: no feature_selftest in this build';
    const card = tp('lines_st.bin'), empty = tp('lines_st_empty'), got = tp('lines_st.txt'), c = (...a) => { const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    fs.writeFileSync(empty, ''); c('new', card, '--model', 'E140', '--force'); c('put', card, empty, 'EM10MOD/SELFTEST.TXT');
    const o = await open({ card, secReady: true }); o.step('SET:874=1'); o.grid(10); o.level(); for (const r of [3, -9, 88, 0]) o.tilt(r); o.step('switch:mode_dial=4'); o.step('wait:1500'); o.keys('menu,menu'); o.step('switch:mode_dial=0'); o.step('wait:1500'); o.step('s1'); o.step('s2'); o.step('wait:1500');
    o.step(`card-get:EM10MOD\\SELFTEST.TXT=${got}`); const res = fs.readFileSync(got, 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)', sum = o.s.close();
    assert.match(res, /fail 0+$/, res); assert.deepEqual(sum.strict?.findings ?? [], [], 'strict findings'); assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'unloaded');
    return res;
  },
  async stress() {     // 400 tilts, some fast after one another, and what a new angle costs
    const o = await open(); o.step('SET:874=1'); o.level(); let seed = 7; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32; let worst = 0, r = 0;
    const still = (o.tilt(5), o.count([0x60d083f8, 0x60d05896], ['wait:2000'])); const one = o.count([0x60d083f8, 0x60d05896], ['tilt:roll=5.4', 'wait:500']), big = o.count([0x60d083f8, 0x60d05896], ['tilt:roll=20', 'wait:500']);
    assert.equal(still[0], 0, 'held still: nothing is drawn');
    for (let i = 0; i < 400; i++) { r = i % 10 === 9 ? (rnd() - 0.5) * 360 : i % 3 ? r + (rnd() - 0.5) * 2 : (rnd() - 0.5) * 44; r = Math.round(r * 10) / 10; o.step(`tilt:roll=${r}`); if (i % 4 === 0) o.step(`wait:${Math.floor(rnd() * 200)}`); if (i % 20 === 19) { r = Math.round((rnd() - 0.5) * 200) / 5; o.tilt(r > 0 ? 25 : -25); o.tilt(r); worst = Math.max(worst, checkLine(o.shot('stress'), r, 360, `after ${i + 1} tilts`)); } }
    return `400 tilts, 20 checks within ${worst.toFixed(1)} px; held still 0 fills, 0.4 degree at 5: ${one[0]} fills / ${one[1]} pictures, to 20 degrees: ${big[0]} / ${big[1]}`;
  },
};
if (name && process.argv.length === 3) {
  assert.ok(cases[name], `no case ${name}: ${Object.keys(cases).join(', ')}`);
  console.log(`  [PASS] ${name}: ${await cases[name]()}`); process.exit(0);
}
const list = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(cases); let bad = 0;
const work = async () => { for (let c; (c = list.shift());) await new Promise((done) => { const p = spawn('node', [SELF, c], { cwd: ROOT, env: process.env }); let t = ''; p.stdout.on('data', (d) => { t += d; }); p.stderr.on('data', (d) => { t += d; }); p.on('close', (s) => { if (s) { bad++; console.log(`  [FAIL] ${c}: ${t.split('\n').filter((x) => /Error|error/.test(x)).slice(0, 2).join(' | ').slice(0, 600)}`); } else process.stdout.write(t); done(); }); }); };
await Promise.all([work(), work()]);
console.log(bad ? `verify_lines_emu: ${bad} FAILED` : 'verify_lines_emu: all PASS (emulator-only)'); process.exit(bad ? 1 : 0);
