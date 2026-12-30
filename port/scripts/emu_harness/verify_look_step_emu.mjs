#!/usr/bin/env node
/**
 * Next Look / Prev Look on a button: what the screens show afterwards (port/docs/v0.5.4_look_step_display.md), emulator-only.
 * On ART, live view and the quick menu follow sid 280 / 24 and not sid 111, and the types of one filter share an icon number.
 *
 *   node port/scripts/emu_harness/verify_look_step_emu.mjs [case ...]     E140_EDITS: test a given edits.json
 *
 *   art    every look with Next, then back with Prev: the settings agree and live view shows no old picture
 *   menu   four looks: live view, quick menu and viewfinder are the same pictures as after choosing the look in the quick menu
 *   other  P and Video: the same check for old pictures; sid 280 is left alone
 *   keep   the look is still there after a photo and after turning the dial away and back
 *   byte   P+31 is written by the button code (1) and the live view code (0) only
 *   stock  without LOOKS.BIN a press changes nothing
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { omEmu } from './om_emu.mjs';
import { openSession } from './e140_session.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-look-step-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json'), LOOKS = path.join(TMP, 'looks.bin');
const REC = 48, NEXT = 0x7c03, PREV = 0x7c04, LIVE = /ID_ST_CA_REQ_DISP/, P_ASK = 31;
const DIAL = { art: 3, video: 4, p: 8 };
// slot -> [sid 111, ART code, variation sid or 0, type], same order as LOOK_SLOTS in feature_btn_fn/patch.py
const SLOTS = [[8, 70, 363, 2], [9, 69, 0, 1], [10, 71, 366, 2], [11, 72, 0, 1], [12, 74, 364, 2], [13, 73, 365, 3], [14, 86, 595, 2], [15, 85, 367, 2],
  [16, 91, 0, 1], [17, 96, 368, 2], [18, 163, 369, 2], [19, 181, 468, 2], [26, 194, 661, 3], [27, 196, 663, 3], [60, 217, 1454, 2], [63, 219, 0, 1]]
  .flatMap(([ui, code, sid, n]) => Array.from({ length: n }, (_, k) => [ui, code, sid, k + 1]));
assert.equal(SLOTS.length, 31);

const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 600000 }); assert.equal(r.status, 0, r.stderr.slice(-2000)); };
if (!process.env.E140_EDITS) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
rel = json.load(open('port/releases/v0.5.4-test3/edits.json'))
json.dump(b.build_modules(cfg, bk[0x100]['dec'], rel['modules'], version='0.5.4', film_entry='both', layout='v2')[0], open(sys.argv[1], 'w'))`, EDITS]);
// some looks bring their own WB or ISO, so an old WB or ISO number on the screen is seen too
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import build_looks_bin
x = {1: {'wb': {'mode': 'sunny', 'ab': 3, 'gm': -2}}, 2: {'iso': 1600}, 4: {'wb': {'mode': 'custom', 'kelvin': 3200}, 'iso': 800}, 9: {'iso': 3200}}
open(sys.argv[1], 'wb').write(build_looks_bin([{'name': f'{chr(65 + i % 26)}{i % 10} Look', 'flags': 3, 'slot_mask': 3, **x.get(i, {})} for i in range(31)]))`, LOOKS]);

async function open(name, dial, looks = true) {
  const card = path.join(TMP, `${name}.bin`);
  run('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  if (looks) run('node', [omEmu('emu/bin/card.mjs'), 'put', card, LOOKS, 'EM10MOD/LOOKS.BIN']);
  const s = await openSession({ model: 'E140', patch: [EDITS], card, say: () => {} });
  const o = { s, st: (t) => { const r = s.step(t); assert.ok(r.ok, `${name}: ${t}: ${r.error}`); return r; } };
  o.run = (text) => text.split(' ').map(o.st).at(-1);
  o.get = (sid) => o.st(`setting:${sid}`).setting.value;
  o.frame = () => o.st('wait:100').frame;
  o.home = () => { for (let i = 0; i < 6; i++) { if (LIVE.test(o.st('wait:300').gui)) return; o.st('menu'); } assert.fail(`${name}: the menu does not close`); };
  /** Leave live view and come back: everything is drawn new. */
  o.redraw = () => { o.run('menu wait:500 menu'); o.home(); o.st('wait:3500'); };
  o.settled = () => { o.st('wait:3000'); return o.frame(); };
  o.press = (value) => o.run(`SET:${REC}=${value} wait:200 rec wait:900`);
  o.P = () => 0xa1b00000 + 128 * Buffer.from(o.st('read:0x622ca682:2').hex, 'hex').readUInt16LE(0);
  o.slot = () => { const ui = o.get(111); return SLOTS.findIndex(([u, , sid, v]) => u === ui && (!sid || o.get(sid) === v)); };
  o.run(`wait:3000 s1 wait:300 switch:mode_dial=${dial} wait:2500 s1 wait:500`); o.redraw();
  const [a, b] = [o.frame(), (o.redraw(), o.frame())]; assert.equal(a, b, `${name}: the picture is steady`);
  return o;
}
const agree = (o, slot, tag) => {
  const [ui, code] = SLOTS[slot];
  assert.equal(o.slot(), slot, `${tag}: look`); assert.deepEqual([o.get(111), o.get(280), o.get(24)], [ui, code, code], `${tag}: sid 111, 280, 24`);
};

const CASES = {
  async art() {
    const o = await open('art', DIAL.art); agree(o, 0, 'start');
    const walk = (value, slots, tag) => { for (const k of slots) { o.press(value); agree(o, k, `${tag} ${k}`); const a = o.settled(); o.redraw(); assert.equal(a, o.frame(), `${tag} ${k}: live view shows an old picture`); } };
    walk(NEXT, [...Array(30).keys()].map((k) => k + 1).concat(0), 'Next'); walk(PREV, [30, 29, 28, 27], 'Prev');
    o.s.close(); return '31 looks forwards, 4 back: settings agree, no old picture';
  },
  async menu() {
    const PICK = [1, 2, 4, 9], seen = [];
    for (const how of ['quick menu', 'button']) {
      const o = await open(how.replace(' ', ''), DIAL.art), out = {};
      o.run('ok wait:900 up wait:200 up wait:500 ok'); o.home(); o.redraw();   // puts the quick menu's cursor on the look row
      for (let at = 0; at < Math.max(...PICK);) {
        const to = PICK.find((k) => k > at);
        if (how === 'button') for (; at < to; at++) o.press(NEXT);
        else { o.run('ok wait:900'); for (; at < to; at++) o.run('right wait:900'); o.st('ok'); o.home(); }
        agree(o, at, `${how} ${at}`);
        if (how !== 'button') o.redraw();
        const lv = o.settled(); o.run('ok wait:900'); const quick = o.frame(); o.st('ok'); o.home(); o.redraw();
        o.run('eye wait:900'); const finder = o.frame(); o.run('eye wait:900'); o.redraw(); out[at] = { lv, quick, finder };
      }
      o.s.close(); seen.push(out);
    }
    for (const v of ['lv', 'quick']) assert.equal(new Set(PICK.map((k) => seen[0][k][v])).size, PICK.length, `the looks look different: ${v}`);
    assert.deepEqual(seen[1], seen[0], 'button = quick menu');   // also the ISO of looks 2, 4 and 9: the camera's mode number differs per filter
    return `${PICK.length} looks: live view, quick menu and viewfinder are as after choosing the look in the quick menu`;
  },
  async other() {
    for (const [name, dial] of [['p', DIAL.p], ['video', DIAL.video]]) {
      const o = await open(name, dial), art = [o.get(280), o.get(24)];
      for (const k of [0, 1, 2, 3, 4]) {
        o.press(NEXT); assert.equal(o.slot(), k, `${name}: look`); assert.deepEqual([o.get(280), o.get(24)], art, `${name}: sid 280 and 24 stay`);
        const a = o.settled(); o.redraw(); assert.equal(a, o.frame(), `${name} ${k}: live view shows an old picture`);
      }
      o.s.close();
    }
    return 'P and Video: 5 looks each, no old picture, ART filter setting untouched';
  },
  async keep() {
    const o = await open('keep', DIAL.art); o.press(NEXT); o.press(NEXT); o.press(NEXT); o.press(NEXT); agree(o, 4, 'start');
    o.run('s1 s2 wait:2500'); agree(o, 4, 'after a photo'); assert.ok(o.st('card-ls').card.some((f) => /P\d+\.JPG$/i.test(f.path)), 'photo on the card');
    o.run(`switch:mode_dial=${DIAL.p} wait:2500 s1 wait:300 switch:mode_dial=${DIAL.art} wait:2500 s1 wait:300`); agree(o, 4, 'after the dial'); o.s.close();
    return 'look kept after a photo and after turning the dial to P and back';
  },
  async byte() {
    const o = await open('byte', DIAL.art), at = `0x${(o.P() + P_ASK).toString(16)}`, w = [];
    assert.equal(o.st(`read:${at}:1`).hex, '00');
    o.st(`trace:mem:${at}:1:w`); o.st(`SET:${REC}=${NEXT}`);
    for (const t of 'rec wait:900 rec wait:900 menu wait:500 menu wait:900 ok wait:900 ok wait:900 play wait:900 play wait:900 s1 s2 wait:2500'.split(' ')) for (const h of o.st(t).hits ?? []) w.push([parseInt(h.value, 16), parseInt(h.regs.pc, 16) >>> 0]);
    o.st('trace:off'); o.s.close();
    assert.deepEqual(w.map((x) => x[0]), [1, 0, 1, 0], `writes of P+31: ${JSON.stringify(w)}`);
    assert.equal(new Set(w.map((x) => x[1])).size, 2, 'two places write it');
    return 'P+31: set by each press, cleared by the next drawing, no other writer in menu, quick menu, playback and a photo';
  },
  async stock() {
    const o = await open('stock', DIAL.art, false), a = [o.get(111), o.get(280), o.get(24), o.get(363)]; o.press(NEXT); o.home();
    assert.deepEqual([o.get(111), o.get(280), o.get(24), o.get(363)], a); o.s.close(); return 'no LOOKS.BIN: nothing changes';
  },
};
const names = process.argv.slice(2);
for (const n of names.length ? names : Object.keys(CASES)) console.log(`[PASS] ${n}: ${await CASES[n]()}`);
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* some mounts forbid deleting */ }
console.log('LOOK STEP: PASS (emulator-only)');
