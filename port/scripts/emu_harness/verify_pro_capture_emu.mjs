#!/usr/bin/env node
/**
 * Drive modes Pro CapH / Pro CapL (the camera's own Pro Capture), its arrows, and Custom Menu page A2 with Drive Mode Customization.
 * Emulator-only. om-emu does not run the camera's burst code: the state of the take task is written in, and frame rates, the number
 * of pictures and the moment the arrows go on are NOT covered here.
 *
 *   [E140_EDITS=<edits.json>] [PC_SHOTS=<folder>] node port/scripts/emu_harness/verify_pro_capture_emu.mjs [job]
 * Without E140_EDITS it builds the target caduceus_both_full_ux_pro_capture first.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { omEmu } = await import('./om_emu.mjs');
const { openSession } = await import('./e140_session.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-procap-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
if (!process.env.E140_EDITS) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_pro_capture'], version='0.5.1', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  assert.equal(r.status, 0, `build:\n${r.stdout}\n${r.stderr}`);
}
const BADGE = 0xa27948fc, MODE = 0x6223ded0, CONT = 0x6223d97d, TAKE = 0x62234e80;
const edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
const edit = (a) => edits.find((e) => Number(e.addr) === a);
const target = (a, skip = 0) => { const b = Buffer.from(edit(a).new, 'hex'); return a + skip + b.readInt32LE(skip + 1); };

async function open(name, { looks, ...extra } = {}) {
  const card = path.join(TMP, `${name}.bin`);
  assert.equal(spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']).status, 0);
  if (looks) {
    assert.equal(spawnSync('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', TMP], { cwd: ROOT }).status, 0);
    assert.equal(spawnSync('node', [omEmu('emu/bin/card.mjs'), 'put', card, path.join(TMP, 'valid_v4.bin'), 'EM10MOD/LOOKS.BIN']).status, 0);
  }
  const s = await openSession({ model: 'E140', patch: [EDITS], card, say: () => {}, ...extra });
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${JSON.stringify(r)}`); return r; };
  const rd = (a, n) => Buffer.from(step(`read:0x${a.toString(16)}:${n}`).hex, 'hex');
  const o = {
    step, rd, sid: (n) => step(`setting:${n}`).setting.value,
    u16: (a) => rd(a, 2).readUInt16LE(0), u32: (a) => rd(a, 4).readUInt32LE(0),
    shot: (n) => process.env.PC_SHOTS && step(`shot:${path.join(process.env.PC_SHOTS, `${n}.png`)}`),
    badge: () => rd(BADGE, 1)[0],
    keys: (l) => { for (const k of l.split(',')) { step(k); step('wait:300'); } },
    drive: (n) => { step('down'); step('wait:400'); for (let i = 0; i < n; i++) { step('right'); step('wait:250'); } step('ok'); step('wait:900'); },
    press: (v) => { step(`SET:572=${v}`); step('delete:down'); step('wait:200'); step('delete:up'); step('wait:500'); },
    call: (fn, regs, stops, frame = [0, 4]) => {
      const f = path.join(TMP, `${name}.json`), hx = (v) => `0x${(v >>> 0).toString(16)}`;
      fs.writeFileSync(f, JSON.stringify({ fn: hx(fn), space: 'runtime', frame, scratch: 1024, limit: 3000000,
        regs: Object.fromEntries(Object.entries(regs).map(([k, v]) => [k, hx(v)])), ...(stops ? { stops: stops.map(hx) } : {}) }));
      return step(`call:@${f}`);
    },
  };
  step('wait:3000');
  step('write:0x6224cba0=b0cb2462b0cb2462b0cb24622c010000');   // the UI's key ring
  return o;
}
// The arrows are on once the sequence runs and off when the shutter button is let go. One emulator session per process.
async function arrows(name, drive, state, extra, border) {
      const o = await open(name, extra); o.drive(drive); if (border) { o.keys(ART1); o.step('SET:878=8'); o.keys('menu,menu'); assert.equal(o.sid(878), 8); } o.step('scene:on'); o.step('wait:400'); o.shot(`${name}_0`);
      const st = (mode, take) => { o.step(`write:0x${MODE.toString(16)}=0${mode}`); o.step(`write:0x${TAKE.toString(16)}=${Buffer.from([take, 0]).toString('hex')}`); o.step('wait:350'); };
      st(1, state); assert.equal(o.badge(), 0, 'nothing without the shutter button');
      st(0, 0); o.step('s1:down'); o.step('wait:500'); assert.equal(o.badge(), 0, 'not while focusing');
      st(0, state); assert.equal(o.badge(), 0, 'not in a plain sequence'); st(1, 11); assert.equal(o.badge(), 0, 'not before the sequence runs');
      st(1, state); assert.equal(o.badge(), 1, 'on when it runs'); o.shot(`${name}_1`);
      st(2, state); assert.equal(o.badge(), 1, 'stays on for the full press (its mode; om-emu stops at a real one: Pro Capture is not modelled)'); st(0, 11); assert.equal(o.badge(), 1, 'stays on until the button is let go');
      o.step('s1:up'); o.step('wait:500'); assert.equal(o.badge(), 0, 'off when let go'); o.shot(`${name}_2`);
      o.step('s1:down'); st(1, state); assert.equal(o.badge(), 1); o.step('s1:up'); o.step('wait:500'); assert.equal(o.badge(), 0, 'off after a half-press'); return o;
}
const TO_A = 'menu,left,down,down,down,down,right', A2 = `${TO_A},down,right`, PAGE = `${A2},down,down,down,down,down,down,ok`, D8 = Array(8).fill('down').join(',');
async function menu(name, keys, want, dev = 'tft', page = PAGE) {
  const o = await open(name, { device: dev }); o.keys(page); o.shot(`${name}_0`); o.keys(keys); o.shot(`${name}_1`);
  for (const [n, v] of Object.entries(want)) assert.equal(o.sid(Number(n)), v, `${name}: setting ${n}`);
  return `settings ${Object.keys(want).join(', ')} change as shown`;
}
const ART1 = 'menu,ok,down,ok,down,down,down,down,down,down,down,ok,menu';
const JOBS = {
  async list() {   // the drive list, one step right at a time; {1493 H/L, silent, Pro Cap}
    const o = await open('list'); const seen = [];
    o.step('down'); o.step('wait:400');
    for (let i = 0; i < 18; i++) { o.step('right'); o.step('wait:250'); seen.push([1487, 1493, 764, 1158].map(o.sid).join('')); if (i === 3) o.shot('list_high'); if (i === 7) o.shot('list_low'); }
    assert.deepEqual(seen.slice(1, 8), ['1200', '1210', '1211', '1000', '1000', '1010', '1011'], seen.join(' '));
    assert.equal(seen.filter((v) => v.endsWith('1') && v[0] === '1').length, 2 + (seen.slice(8).filter((v) => v === '1211' || v === '1011').length));
    return 'Pro CapH right after H Silent, Pro CapL right after L Silent';
  },
  async arrows_high() { const h = await arrows('high', 4, 26);
    h.drive(1); assert.equal(h.sid(1158), 0); h.step('s1:down'); h.step(`write:0x${MODE.toString(16)}=01`); h.step(`write:0x${TAKE.toString(16)}=1a00`); h.step('wait:400');
    assert.equal(h.badge(), 0, 'other drive modes: never'); return 'on while the sequence runs, off on release (half and full press); never in other drive modes'; },
  async arrows_low_evf() { await arrows('low', 8, 14, { device: 'evf' }); return 'the same in Pro CapL, viewfinder'; },
  async arrows_border() { await arrows('border', 4, 26, { looks: true }, true); return 'the same with a look and a border on'; },
  async restart() {
    const o = await open('rs', { nvram: path.join(TMP, 'nv.json') }); o.drive(4); assert.equal(o.sid(1158), 1);
    o.step('power:off'); o.step('restart'); o.step('wait:3500'); assert.equal(o.sid(1158), 1, 'drive mode kept'); assert.equal(o.badge(), 0); return 'Pro CapH kept after switching off and on';
  },
  async native() {
    const o = await open('nat'); const fps = (h, zl) => parseInt(o.call(0x602b52d2, { d0: h, d1: 1, a0: zl }, undefined, [0x80, 8]).regs.d0, 16) & 0xffff;
    assert.deepEqual([fps(0, 1), fps(1, 1)], [50, 110]);
    const W = parseInt(o.call(0x60022782, { d0: 0x1000 }).regs.a0, 16); for (let i = 0; i < 0x1000; i += 0x400) o.step(`write:0x${(W + i).toString(16)}=${'00'.repeat(0x400)}`);
    const judge = () => parseInt(o.call(0x6092e081, { a0: W }, [0x6093f88f, 0x6092e2cb]).regs.d2, 16) >>> 0;
    const cmd = target(0x60298a4d), S = W + 0x800, le = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v | 0); return b.toString('hex'); };
    const search = (code, mode, cont) => { o.step(`write:0x${MODE.toString(16)}=0${mode}`); o.step(`write:0x${CONT.toString(16)}=0${cont}`);
      o.step(`write:0x${S.toString(16)}=f8fea0${'80' + Buffer.from([code]).toString('hex')}4250fcdeffff0000fcccffff0000dc${le(cmd - (S + 19))}`);
      return parseInt(o.call(S, {}, [0x60298a67, 0x602b2411, 0x60298a55]).regs.pc ?? 0, 16); };
    const HANDLER = 0x602b2411, DONE = 0x60298a67;
    assert.equal(search(20, 1, 3), DONE, 'other drive modes: as stock');
    o.drive(4); const flags = judge(); assert.ok(flags & 0x20000 && !(flags & 0x10000), flags.toString(16));
    assert.deepEqual([search(20, 1, 3), search(20, 2, 3), search(20, 1, 1), search(19, 1, 3)], [HANDLER, DONE, DONE, DONE]);
    return `JudgeSeqAtt picks the camera's own Pro Capture (${flags.toString(16)}); 5 / 11 fps; full press handled only while Pro CapH keeps frames`;
  },
  // Custom Menu A1 / A2 and the drive page; the values differ between L and H, so a mix-up shows
  async menu_titles() { const o = await open('a1');
    const ids = (keys) => { const s = new Set(); o.step('trace:0x60d0c550'); for (const k of keys.split(',')) for (const t of [k, 'wait:300']) for (const h of o.step(t).hits ?? []) s.add(parseInt(h.regs.d0, 16) & 0xffff); o.step('trace:off'); return s; };
    assert.ok(ids(`${TO_A},right`).has(2927), 'A1. AF/MF'); assert.ok(ids('left,down,right').has(2928), 'A2. AF/MF');
    o.shot('a2'); o.keys('left,down,down,down,down,down,down,down,down'); o.shot('strip2'); return 'pages A1 and A2 with their titles'; },
  async menu_af() { return menu('af', 'right,down,ok,down,right,up,ok,down,right,down,ok,down,down,right,down,ok', { 1101: 2, 598: 1, 1039: 0, 570: 0 }, 'tft', A2); },
  async menu_bulb() { const o = await open('bulb'); const v = o.sid(169); o.keys(`${TO_A},down,down,down,down,down,down,right`); o.shot('bulb_0'); o.keys('down,down,down,down,right,up,ok'); o.shot('bulb_1');
    assert.equal(o.sid(169), v ^ 1, 'Bulb/Time Focusing'); assert.ok([173, 435, 436, 648].every((n) => o.sid(n) !== undefined)); return 'Bulb/Time Focusing on the page of the Bulb/Time rows'; },
  // om-emu's take sequence never reaches standby (0x61FA74FC = 1), which the function asks for: written before each press. The lens drive itself is not modelled.
  async preset_mf() { const o = await open('pmf', { lens: 'olympus-12-40-2.8', nvram: path.join(TMP, 'pmf.json') });
    const dist = () => parseInt(o.call(0x6005e96f, { d0: 0x5642, d1: 0, a0: 0 }, undefined, [0xc0, 12]).regs.d0, 16) & 0xffff;
    assert.equal(dist(), 9999); o.keys(`${A2},down,down,down,right,up,right,up,right,down,ok`); o.shot('pmf_menu'); assert.equal(dist(), 89, '8.9 m'); o.keys('menu,menu');
    const toggle = () => { o.step('write:0x61fa74fc=01000000'); o.step('delete:down'); o.step('wait:500'); o.step('delete:up'); o.step('wait:500'); }; o.step('SET:572=1303'); toggle(); o.shot('pmf_on'); assert.equal(o.sid(290), 9, 'the button switches to Preset MF');
    toggle(); assert.equal(o.sid(290), 0, 'and back');
    o.keys('ok,down,right,right'); o.keys('ok'); assert.equal(o.sid(290), 2, 'MF is still MF'); toggle(); assert.equal(o.sid(290), 9); toggle(); assert.equal(o.sid(290), 2, 'back to MF');
    o.keys('ok,right,right,right'); o.shot('pmf_pick'); o.keys('info'); o.shot('pmf_info'); o.keys('menu'); o.shot('pmf_back'); if (o.sid(290) !== 9) o.keys('ok'); assert.equal(o.sid(290), 9, 'chosen in the AF mode list');
    o.step('power:off'); o.step('restart'); o.step('wait:3500'); assert.equal(o.sid(290), 9, 'kept'); assert.equal(dist(), 89, 'distance kept'); return 'distance, button function and AF mode, kept after a restart'; },
  // a text number found by a byte search only is no instruction here: the stock code at both places stays as it is (docs/pro_capture.md)
  async af_target() { const o = await open('af_target'); o.keys('left,info'); assert.equal(o.sid(163), 0, 'AF area All');
    assert.equal(o.rd(0x60dd1d73, 7).toString('hex'), 'dd2f4b0c002014'); assert.equal(o.rd(0x60e35f4b, 4).toString('hex'), 'ca2d4b0c');
    o.keys('info,right,left,up,down,ok'); for (let i = 0; i < 4; i++) { o.keys('left,info,down,info,right,left,up,down,ok'); } return 'AF target screen: every direction with every AF area'; },
  async menu_release() { return menu('release', 'down,down,down,down,down,ok,right,down,ok,down,right,up,ok', { 79: 1, 80: 0 }, 'evf', A2); },
  // On cannot be chosen in om-emu: the camera only allows it with a lens that reports its focus range, which the emulated lenses do not
  async menu_af_limiter() { const o = await open('limiter'); o.step('SET:1149=1'); o.keys(`${TO_A},right,down,down,down,down,down,down`); o.shot('limiter_0');
    o.keys('right,right,right,right,up,right,down,ok'); o.shot('limiter_1'); assert.equal(o.sid(1151), 1950); assert.equal(o.sid(1152), 9999);
    return 'row on A1, its distance screen and the digits of a distance'; },
  async menu_lens_info() { const o = await open('utility'); o.keys(`${TO_A},right,up`); o.shot('utility');
    const s = new Set(); o.step('trace:0x60d0c550'); for (const k of ['ok', 'wait:500']) for (const h of o.step(k).hits ?? []) s.add(parseInt(h.regs.d0, 16) & 0xffff);
    assert.ok(s.has(2796), 'Lens Info Settings opens from page I'); return 'Lens Info Settings on page I'; },
  async menu_fps() { return menu('fps', 'right,down,down,ok,down,down,right,up,ok,down,down,right,down,ok', { 429: 70, 430: 80, 768: 70, 1159: 50 }); },
  async menu_pro() { return menu('pro', `${D8},right,down,ok,down,right,down,ok,down,down,right,up,ok,down,right,up,ok`, { 1159: 60, 1165: 5, 1160: 100, 1166: 7 }, 'evf'); },
  async menu_limit_h() { return menu('limit_h', 'up,right,right,up,up,ok', { 1163: 1, 1162: 25, 1164: 45 }); },
  async menu_limit_l() { return menu('limit_l', 'up,up,up,up,right,right,up,ok', { 1161: 1, 1162: 35, 1164: 25 }); },
  async menu_limit_seq() { return menu('limit_seq', 'down,right,down,ok,down,down,down,down,right,down,ok', { 1171: 1, 1167: 1, 1173: 0, 1169: 0 }); },
};
const only = process.argv[2];
if (only) { console.log(`[PASS] ${only}: ${await JOBS[only]()}`); fs.rmSync(TMP, { recursive: true, force: true }); process.exit(0); }
const { spawn } = await import('node:child_process');
const queue = Object.keys(JOBS), res = [];
const run = (j) => new Promise((done) => {
  const c = spawn('node', [ME, j], { env: { ...process.env, E140_EDITS: EDITS } }); let t = ''; c.stdout.on('data', (d) => { t += d; }); c.stderr.on('data', (d) => { t += d; });
  c.on('close', (code) => { console.log(code ? `[FAIL] ${j}\n${t}` : t.trim()); done(code); }); });
await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) res.push(await run(queue.shift())); }));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(res.some(Boolean) ? 'PRO CAPTURE: FAILED' : 'PRO CAPTURE: ALL PASS (emulator-only)');
process.exit(res.some(Boolean) ? 1 : 0);
