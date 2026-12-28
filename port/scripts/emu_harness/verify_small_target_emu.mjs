#!/usr/bin/env node
/**
 * om-emu verifier for feature_small_target (--small-target, port/docs/small_target_af.md). All results emulator-only.
 *   node port/scripts/emu_harness/verify_small_target_emu.mjs [case ...]      E140_EDITS: test a given edits.json
 *   SMALL_TARGET_SHOTS=<folder>: keep the screenshots there
 * Builds once, then runs every case in its own process, four at a time.
 *
 * The emulator has no autofocus: the camera's own routines are called to follow the setting to the size of the focus area.
 * Whether the camera focuses well with that size needs a camera.
 */
import './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { openSession } = await import('./e140_session.mjs'); // section 9 READY, or every gate stays closed
const TMP = process.env.SMALL_TARGET_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-smalltarget-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
const BASE = path.join(TMP, 'base.json');       // the same build without this module
const SHOTS = process.env.SMALL_TARGET_SHOTS || TMP;
const AREA = 163, SMALL_FLAG = 1557, ASPECT = 270, ALL = 0, SINGLE = 1, SMALL = 2, GROUP = 3;
const h = (x) => `0x${(x >>> 0).toString(16)}`;
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');

async function open(name, patch, opts = {}) {
  const s = await openSession({ model: 'E140', patch, say: () => {}, ...opts });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.do = (...ts) => { for (const t of ts) o.ok(t); };
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.write = (a, hex) => o.ok(`write:${h(a)}=${hex}`);
  o.get = (sid) => o.ok(`setting:${sid}`).setting.value;
  o.call = (fn, regs = {}, x = {}) => {
    const q = s.input({ type: 'debug', op: 'call', fn, regs, ...x });
    assert.ok(q.debug?.ok, `${name}: call ${h(fn)}: ${JSON.stringify(q).slice(0, 500)}`); return q.debug.regs;
  };
  o.shot = (t) => { const f = path.join(SHOTS, `${name}_${t}.png`); o.do('wait:500', `shot:${f}`); return f; };
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:2500');
  return o;
}
/* AF target screen, INFO, then down until the area is chosen, INFO again */
function choose(o, area) {
  o.do('left', 'info');
  for (let i = 0; i < 4 && o.get(AREA) !== area; i++) o.do('down');
  assert.equal(o.get(AREA), area, 'the area can be chosen');
}

/* pixels of a picture that look like the yellow of the AF target screen, as a rectangle inside the grid */
async function yellowBox(file) {
  const { execFileSync } = await import('node:child_process');
  const py = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nw,hh=im.size\np=im.load()\n'
    + 'P=[(x,y) for y in range(hh) for x in range(w//7,w) if p[x,y][0]>200 and p[x,y][1]>200 and p[x,y][2]<80]\n'
    + 'print(min(x for x,_ in P),min(y for _,y in P),max(x for x,_ in P),max(y for _,y in P),w,hh)';
  const [x0, y0, x1, y1, w] = execFileSync(process.env.PYTHON || 'python3', ['-c', py, file], { encoding: 'utf8' }).trim().split(' ').map(Number);
  const k = 720 / w;
  return [Math.round((x1 - x0 + 1) * k), Math.round((y1 - y0 + 1) * k)];
}

/* the dashed squares of the grid: columns and rows of white pixels (only the chosen one is yellow) */
async function squares(file) {
  const { execFileSync } = await import('node:child_process');
  const py = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nw,h=im.size\np=im.load()\n'
    + 'P=[(x,y) for y in range(h*9//10) for x in range(w//10,w) if min(p[x,y])>170]\n'
    + 'def bands(v,n):\n    s=sorted(set(v)); return 1+sum(b-a>n for a,b in zip(s,s[1:]))\n'
    + 'print(bands([x for x,_ in P],w//72),bands([y for _,y in P],h/87))';
  return execFileSync(process.env.PYTHON || 'python3', ['-c', py, file], { encoding: 'utf8' }).trim().split(' ').map(Number);
}

async function gridCase(n, device, shapes) {
  const b = await open(`${n}_without`, [BASE], { device }); choose(b, SINGLE);
  const lines = [sha(b.shot('single'))]; b.do('down'); lines.push(sha(b.shot('group'))); b.close();
  const o = await open(n, [EDITS], { device }); choose(o, SINGLE);
  o.do('down'); assert.deepEqual(await squares(o.shot('list')), [11, 11], 'squares as soon as Small is chosen');
  o.do('up'); assert.equal(o.get(AREA), SINGLE); assert.equal(sha(o.shot('single')), lines[0], 'Small to Single: lines again');
  o.do('down', 'down'); assert.equal(o.get(AREA), GROUP); assert.equal(sha(o.shot('group')), lines[1], 'Small to Group: lines again');
  o.do('up', 'info', 'ok');
  for (const [a, want] of Object.entries(shapes)) {
    o.do(`SET:${ASPECT}=${a}`, 'wait:600', 'left'); assert.deepEqual(await squares(o.shot(`a${a}`)), want, `shape ${a}`); o.do('ok');
  }
  o.close();
  return `${device}: one square for every AF point with Small (${Object.values(shapes).map((x) => x.join(' x ')).join(', ')}); the stock lines with Single and Group, right after a change too`;
}

const CASES = {
  /* the list, both ways, with the pad and with the dial; the flag of the AF driver follows */
  async list(n) {
    const o = await open(n, [EDITS]); o.do('left', 'info');
    const seen = []; const note = () => { assert.equal(o.get(SMALL_FLAG), o.get(AREA) === SMALL ? 1 : 0, 'small flag'); return o.get(AREA); };
    for (let i = 0; i < 4; i++) { seen.push(note()); o.do('down'); }
    assert.deepEqual(seen, [ALL, SINGLE, SMALL, GROUP], 'down');
    while (o.get(AREA) !== GROUP) o.do('down');
    o.do('up'); assert.equal(note(), SMALL); o.do('up'); assert.equal(note(), SINGLE);
    o.do('info'); const dial = new Set(); for (let i = 0; i < 4; i++) { o.do('sub_dial:+1'); dial.add(note()); }
    assert.deepEqual([...dial].sort(), [ALL, SINGLE, SMALL, GROUP], 'dial'); o.close();
    return 'All, Single, Small, Group with the arrow pad and with the dial; the small flag is on with Small only';
  },
  /* everything but Small looks as without this module */
  async others(n) {
    for (const area of [ALL, SINGLE, GROUP]) {
      const pics = [];
      /* feature_menu_a2 and feature_high_res need this module's pictures, so a build with them cannot lose it: the stock firmware instead */
      const own = JSON.parse(fs.readFileSync(EDITS)).modules.includes('feature_menu_a2');
      for (const [k, p] of [['without', own ? [] : [BASE]], ['with', [EDITS]]]) {
        const o = await open(`${n}_${area}_${k}`, p); choose(o, area); const L = [o.shot('info')];
        o.do('info', 'right', 'up'); L.push(o.shot('screen')); o.do('ok'); L.push(o.shot('live')); o.do('shortcut'); L.push(o.shot('scp'));
        pics.push(L.map(sha)); o.close();
      }
      assert.deepEqual(pics[1], pics[0], `area ${area} draws as before`);
    }
    return 'All, Single and Group: AF target screen, live view and Super Control Panel are the same pictures as without this module';
  },
  /* the grid: one dashed square for every AF point with Small, the stock lines with the others, also when the area changes on the screen */
  grid: (n) => gridCase(n, 'tft', { 1: [11, 11], 2: [11, 11], 3: [11, 9], 4: [9, 11], 9: [7, 11] }),
  grid_viewfinder: (n) => gridCase(n, 'evf', { 1: [11, 11], 2: [11, 11], 3: [11, 9], 4: [9, 11], 9: [7, 11] }),
  /* every picture shape: the box is small and nothing stops (feature_aspect_pano hooks the same picture routine) */
  async shapes(n) {
    const o = await open(n, [EDITS]), out = [], xpan = JSON.parse(fs.readFileSync(EDITS)).edits.some((e) => /aspect_pano/.test(e.why) || Number(e.addr) === 0x60d0c509);
    o.do('left', 'info'); while (o.get(AREA) !== SMALL) o.do('down'); o.do('info', 'ok');
    for (const a of [1, 2, 3, 4, 9, ...(xpan ? [6, 7] : [])]) {
      o.do(`SET:${ASPECT}=${a}`, 'wait:800', 'left'); const box = await yellowBox(o.shot(`a${a}`)); assert.deepEqual(box, [29, 29], `shape ${a}: box`);
      o.do('ok', 'wait:600'); o.shot(`live${a}`); out.push(a);
    }
    assert.equal(o.get(AREA), SMALL); o.close();
    return `box 29 x 29 of the 720 x 480 screen (Single: 51 x 37 in 4:3) in shapes ${out.join(', ')}; live view goes on`;
  },
  async viewfinder(n) {
    const o = await open(n, [EDITS], { device: 'evf' }); choose(o, SMALL); o.do('info');
    const f = o.shot('screen'); assert.ok(fs.statSync(f).size > 1000); o.do('ok'); o.shot('live'); o.do('s1', 's2', 'wait:1500'); assert.equal(o.get(AREA), SMALL); o.close();
    return 'viewfinder: AF target screen, live view, half and full press';
  },
  async movie(n) {
    const o = await open(n, [EDITS]); choose(o, SMALL); o.do('info', 'ok', 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500'); o.shot('standby');
    o.do('left', 'wait:500'); o.shot('screen'); o.do('ok', 'switch:mode_dial=0', 'wait:3000'); o.close();
    return 'video mode and back with Small chosen: nothing stops';
  },
  /* switching off and on keeps Small; the stock firmware then falls back to an area of its own */
  async power(n) {
    const nvram = path.join(TMP, `${n}.nv`), o = await open(n, [EDITS], { nvram }); choose(o, SMALL); o.do('info', 'ok', 'wait:800', 'power:off', 'restart', 'wait:2500');
    assert.deepEqual([o.get(AREA), o.get(SMALL_FLAG)], [SMALL, 1]); o.do('power:off'); o.close();
    const s = await open(`${n}_stock`, [], { nvram }), v = s.get(AREA); assert.ok([ALL, SINGLE, GROUP].includes(v), 'stock firmware: an area it knows');
    s.do('left', 'info'); for (let i = 0; i < 3; i++) s.do('down'); assert.equal(s.get(SMALL_FLAG), 0, 'stock firmware: choosing an area clears the flag'); s.close();
    return `kept after power-off; the stock firmware starts with area ${v} and choosing an area there clears the small flag`;
  },
  /* setting -> property 0x9a41 -> driver record -> size of the focus area, with the camera's own routines */
  async area(n) {
    const FLAG = 0xa2785dcb, DONE = 0xa2785fb8, res = {};
    for (const [k, p, area] of [['single', EDITS, SINGLE], ['small', EDITS, SMALL], ['group', EDITS, GROUP]]) {
      const o = await open(`${n}_${k}`, [p]); choose(o, area); o.do('info', 'ok', 'wait:500');
      const small = area === SMALL ? 1 : 0;
      assert.equal(Number(o.call(0x6005e96f, { d0: 0x9a41, d1: 0 }).d0), small, 'property 0x9a41');
      o.write(0x622bd444, '01'); o.call(0x60692dda);                        // the driver reads its settings (only while it runs)
      const rec = parseInt(o.call(0x60692eae).a0, 16); assert.equal(o.read(rec + 3, 1)[0], small, 'driver record');
      o.write(FLAG, `0${small}`);                                             // 0x606632fd copies the record to 0xa2785dc8
      const r = o.call(0x60662795, { d2: 1 }, { stops: [0x606627a9], frame: [0xf0, 44] });      // 0x60662698: size of the window
      o.write(DONE, `0000000000${small ? '01' : '00'}`);                     // 0x606627f2 / 0x606628bd: mode 0 (a chosen point), flag at +5
      assert.equal(parseInt(o.call(0x606631f0).a0, 16) >>> 0, DONE, 'the driver works on this record');
      o.write(0x622bdc64, `0000000000${small ? '01' : '00'}`);               // 0x606702b6 copies the record here
      const e = o.call(0x60685cf3, {}, { stops: [0x60685d0c], frame: [0xf0, 28] });      // size of the evaluation window
      res[k] = { window: [Number(r.a3), Number(r.d3)], evaluated: [Number(e.d3), Number(e.d2)] }; o.close();
    }
    assert.deepEqual(res, { single: { window: [47, 33], evaluated: [46, 30] }, small: { window: [26, 26], evaluated: [26, 26] }, group: { window: [47, 33], evaluated: [46, 30] } });
    return 'focus area (640 x 480 units): Single and Group 47 x 33, evaluated 46 x 30; Small 26 x 26, evaluated 26 x 26 (44% / 49% of the area)';
  },
};

if (process.env.SMALL_TARGET_CASE) {
  const c = process.env.SMALL_TARGET_CASE; console.log(`[PASS] ${c}: ${await CASES[c](c)}`); process.exit(0);
}
if (!process.env.E140_EDITS) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_small_target'], version='0.5.1', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  assert.equal(r.status, 0, `build:\n${r.stdout}\n${r.stderr}`);
}
const rel = JSON.parse(fs.readFileSync(EDITS)), mine = rel.edits.filter((e) => /^small_target:/.test(e.why));
assert.ok(mine.length, 'the edits have feature_small_target');
fs.writeFileSync(BASE, JSON.stringify({ ...rel, edits: rel.edits.filter((e) => !/^small_target:/.test(e.why)) }));
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES); let bad = 0; const todo = [...names];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let c; (c = todo.shift());) await new Promise((res) => {
    const p = spawn(process.execPath, [ME], { env: { ...process.env, SMALL_TARGET_CASE: c, SMALL_TARGET_TMP: TMP, E140_EDITS: EDITS } }); let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => { if (code) { bad++; console.log(`[FAIL] ${c}\n${out}`); } else console.log(out.trim().split('\n').at(-1)); res(); });
  });
}));
if (bad) process.exit(1);
if (!process.env.SMALL_TARGET_TMP) fs.rmSync(TMP, { recursive: true, force: true });
console.log(`[PASS] feature_small_target: ${names.length} cases (emulator-only)`);
