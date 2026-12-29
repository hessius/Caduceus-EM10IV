#!/usr/bin/env node
/**
 * High Res Shot (feature_high_res): menu, drive mode, hooks, notices on the screen, and the merge's arithmetic against a reference written
 * from the frames' geometry; for the ND modes (2, 4 or 8 frames averaged) the requests to the image processor and the 20 MP file.
 * Emulator-only. om-emu runs neither the burst, the sensor shift, the record layer, the image processor's averaging nor the raw compressor, and has no memory at the frames' addresses (bus 0xB0000000 on): the frames are put elsewhere here, and whether the camera
 * takes, merges and saves a picture is NOT covered.
 *
 *   [E140_EDITS=<edits.json>] [HR_SHOTS=<folder>] node port/scripts/emu_harness/verify_high_res_emu.mjs [job]
 * Without E140_EDITS it builds the target caduceus_both_full_ux_high_res first.
 */
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { omEmu } = await import('./om_emu.mjs');
const { openSession } = await import('./e140_session.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-highres-')), EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
if (!process.env.E140_EDITS) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_high_res'], version='0.5.1', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  assert.equal(r.status, 0, `build:\n${r.stdout}\n${r.stderr}`);
}
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8')), edits = spec.edits;
const sy = Object.fromEntries(Object.entries(spec.high_res.symbols).map(([k, v]) => [k, Number(v)])), HR_B = Number(spec.high_res.block);
const hx = (v) => `0x${(v >>> 0).toString(16)}`;
const SID_GET = 0x602da97c, GETTER = 0x6005e96f, SEQATT = 0x61facd98, HR_MODE = 0xa27948f3, TK_CMODE = 0x6223d97d;

async function open(name, extra = {}) {
  const card = path.join(TMP, `${name}.bin`);
  assert.equal(spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']).status, 0);
  const s = await openSession({ model: 'E140', patch: [EDITS], card, say: () => {}, ...extra });
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t.slice(0, 100)}: ${JSON.stringify(r).slice(0, 600)}`); return r; };
  const rd = (a, n) => { const l = []; for (let i = 0; i < n; i += 4096) l.push(Buffer.from(step(`read:${hx(a + i)}:${Math.min(4096, n - i)}`).hex, 'hex')); return Buffer.concat(l); };
  const o = {
    step, rd, sid: (n) => step(`setting:${n}`).setting.value, u16: (a) => rd(a, 2).readUInt16LE(0), u32: (a) => rd(a, 4).readUInt32LE(0),
    wr: (a, b) => { for (let i = 0; i < b.length; i += 4096) step(`write:${hx(a + i)}=${b.subarray(i, i + 4096).toString('hex')}`); },
    w32: (a, ...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, 4 * i)); step(`write:${hx(a)}=${b.toString('hex')}`); },
    shot: (n) => process.env.HR_SHOTS && step(`shot:${path.join(process.env.HR_SHOTS, `${n}.png`)}`),
    keys: (l) => { for (const k of l.split(',')) { step(k); step('wait:300'); } },
    call: (fn, regs = {}, more = {}) => {
      const f = path.join(TMP, `${name}.json`), { frame = [0, 4], limit = 3000000, stops, entry, mem } = more;
      fs.writeFileSync(f, JSON.stringify({ fn: hx(fn), space: 'runtime', frame, limit, regs: Object.fromEntries(Object.entries(regs).map(([k, v]) => [k, hx(v)])),
        ...(entry ? { entry: hx(entry) } : {}), ...(stops ? { stops: stops.map(hx) } : {}), ...(mem ? { mem } : {}) }));
      const r = step(`call:@${f}`); return { ...r, d0: parseInt(r.regs.d0, 16) >>> 0, a0: parseInt(r.regs.a0, 16) >>> 0 };
    },
    prop: (id) => o.call(GETTER, { d0: id, d1: 0, a0: 0 }, { frame: [0xc0, 12] }).d0 & 0xffff,
// Shooting Menu 1, row High Res Shot (or, `nd`, Live ND Shooting, in S): pop-up, On, OK
    highRes: (nd = false) => { if (nd) { step('switch:mode_dial=6'); step('wait:2500'); o.keys('menu'); o.keys('right,down,down,down,down,down,down'); } else o.keys('menu,right,down,down,down,down,down'); o.keys('ok,up,ok'); assert.deepEqual([775, 875].map(o.sid), nd ? [0, 1] : [1, 0]); o.keys('menu,menu,menu'); step('wait:500'); assert.equal(o.sid(3281), 36); },
    drives: (n) => { const l = []; step('down'); step('wait:400'); for (let i = 0; i < n; i++) { step('right'); step('wait:200'); l.push(o.sid(3281)); } return l; },
    dial: (n) => { step(`switch:mode_dial=${n}`); step('wait:1200'); },
  };
  step('wait:3000');
  step('write:0x6224cba0=b0cb2462b0cb2462b0cb24622c010000');   // the UI's key ring, see verify_pro_capture_emu.mjs
  return o;
}

// ---- the merge's reference: frames 5200 px wide, 12 bit, 10 pixels in 16 B, rows of 8320 B ----
const GEO = [[0, 0], [1, -3], [-2, -4], [-3, -1], [-2, 2], [-4, 2], [-5, -1], [-5, -3]];   // where frame k sits, in half pixels (rows, columns): the stock shift table
const FRAME = 0x1efa000, ROW = 8320;
let seed = 12345; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed >>> 8; };
class Frames {   // the frames in one piece of memory, `step` bytes apart (they may overlap: then the reference sees the same)
  constructor(at, apart, size) { this.at = at; this.apart = apart; this.m = Buffer.alloc(size); }
  off(k, y, x) { return k * this.apart + y * ROW + 16 * Math.floor(x / 10); }
  get(k, y, x) { const g = this.off(k, y, x), n = x % 10, b = g + n + (n >> 1); const v = this.m[b] | this.m[b + 1] << 8; return n & 1 ? v >> 4 : v & 4095; }
  set(k, y, x, v) { const g = this.off(k, y, x), n = x % 10, b = g + n + (n >> 1); if (n & 1) { this.m[b] = this.m[b] & 15 | (v & 15) << 4; this.m[b + 1] = v >> 4; } else { this.m[b] = v & 255; this.m[b + 1] = this.m[b + 1] & 240 | v >> 8; } }
  send(o, k, y, x0, x1) { const a = this.off(k, y, x0), b = this.off(k, y, x1 - 1) + 16; o.wr(this.at + a, this.m.subarray(a, b)); }
  place(o) { for (let i = 0; i < 8; i++) { const k = (o.u32(sy.q_tab + 8 * i) - 0xb0000000) / FRAME; assert.ok(Number.isInteger(k) && k >= 0 && k < 8); o.w32(sy.q_tab + 8 * i, this.at + k * this.apart); } }
}
const B = 0xa7000000, OUT = 0xa7100000, STRIPS = 0x67200000;                                // free memory in om-emu
const HOME = 0xa8000000;
const packet = (o, job, { y = 0, n = 0, out = 0, s0 = 0, s1 = 0 } = {}, limit) => {
  const P = B + 14880; o.w32(P, y, n, out, STRIPS, job, 0, s0, s1, B); o.call(sy.wch, { a0: P }, { frame: [0, 0], limit });
  assert.equal(o.u32(P + 20), 1, 'the packet is marked as done');
};
// green sites (Y + X odd) hold one frame's green sample; the red (even row) and blue (odd row) ones the mean of the four samples of that colour beside them
function refPixel(F, Y, X, raise) {
  const cell = (r, c, site) => { const l = []; for (let k = 0; k < 8; k++) { const [ey, ex] = GEO[k], y = (r + ey) / 2, x = (c - 1 + ex) / 2; if (Number.isInteger(y) && Number.isInteger(x) && (y & 1) * 2 + (x & 1) === site) l.push([k, F.get(k, y, x)]); } assert.equal(l.length, 1, `one frame gives site ${site} of ${r},${c}`); return l[0]; };
  if ((Y + X) & 1) { const [k, v] = cell(Y, X, Y & 1 ? 2 : 1); return raise ? raise([k], v) : v; }
  const l = [[Y, X - 1], [Y, X + 1], [Y - 1, X], [Y + 1, X]].map(([r, c]) => cell(r, c, Y & 1 ? 3 : 0));
  const v = l.some(([, s]) => s >= 4000) ? 4095 : (l.reduce((a, [, s]) => a + s, 0) + 2) >> 2;
  return raise ? raise(l.map(([k]) => k), v) : v;
}
const outPixel = (b, row, X) => { const g = row * 16640 + 16 * Math.floor(X / 10), n = X % 10, i = g + n + (n >> 1), v = b[i] | b[i + 1] << 8; return n & 1 ? v >> 4 : v & 4095; };

const JOBS = {
  // the camera's own setting rules: with High Res Shot or Live ND Shooting on only drive modes 36 and 37 and the quality RAW, everything back afterwards
  async drive() {
    const o = await open('drive'), was = [3281, 10].map(o.sid), now = () => [3281, 1487, 87, 764, 1158, 758, 10].map(o.sid); assert.deepEqual(was, [12, 11]);
    const all = o.drives(19); assert.deepEqual([...new Set(all)].sort((a, b) => a - b), [0, 1, 11, 12, 16, 17, 23, 24, 25, 30, 31, 32, 35, 38, 39], 'Off: the stock ones and Pro Capture'); while (o.sid(3281) !== 12) { o.step('right'); o.step('wait:200'); } o.step('ok'); o.step('wait:600');
    o.highRes(); assert.deepEqual(now(), [36, 1, 12, 1, 0, 0, 0]); o.shot('live_36'); assert.deepEqual(o.drives(4), [37, 36, 37, 36], 'two to choose from'); o.shot('drive_36'); o.step('right'); o.step('wait:200'); assert.deepEqual(now(), [37, 1, 13, 1, 0, 0, 0]); o.shot('drive_37'); o.keys('info,left,up,up'); o.shot('timer_37'); o.keys('ok'); assert.equal(o.sid(471), 3, 'INFO: the seconds of the timer'); o.step('wait:600'); o.shot('live_37');
    o.keys('shortcut:down,shortcut:up'); o.shot('scp_37'); o.keys('shortcut:down,shortcut:up,menu,ok,down,ok'); assert.equal(o.sid(775), 0); assert.deepEqual([3281, 10].map(o.sid), [35, 11], 'Off: the drive mode it looked like, the old quality');
    return 'High Res Shot On: Silent Single (36) or Silent Custom Timer (37) and RAW alone; Off: all drive modes, the quality is back';
  },
  // feature_grain's level for a save job: the look's own (here a stand-in that returns 3), but 0 in our two drive modes (camera-tested 2026-12-29: the grain's noise table destroyed the 20 MP file)
  async grain() {
    const o = await open('grain'), level = () => o.call(sy.hr_grain, {}, { frame: [0, 4] }).d0; o.step('write:0x60b8ee50=8003df0004');
    assert.equal(level(), 3, 'Off'); o.highRes(); assert.deepEqual([o.sid(3281), level()], [36, 0]); assert.deepEqual(o.drives(1), [37]); assert.equal(level(), 0, 'Custom Timer'); o.step('ok'); o.step('wait:600');
    o.keys('menu,ok,down,ok'); assert.deepEqual([o.sid(775), level()], [0, 3], 'Off again');
    return 'no grain while High Res Shot or Live ND is on, the look\'s own level otherwise';
  },
  async modes() {
    const o = await open('modes'), now = () => [3281, 10].map(o.sid); o.step('SET:775=1');
    for (const [d, want] of [[7, 36], [6, 36], [5, 36], [4, 12], [3, 12], [2, 12], [1, 12], [0, 12], [8, 36]]) { o.dial(d); assert.deepEqual(now(), want === 36 ? [36, 0] : [12, 11], `High Res Shot, dial ${d}`); }
    o.step('SET:605=1'); o.dial(7); assert.deepEqual(now(), [12, 11], 'not with Bracketing'); o.step('SET:605=0'); o.step('SET:775=0'); o.step('SET:875=1');
    for (const [d, want] of [[8, 12], [7, 12], [6, 36], [5, 36], [1, 12]]) { o.dial(d); assert.deepEqual(now(), want === 36 ? [36, 0] : [12, 11], `Live ND Shooting, dial ${d}`); }
    return 'High Res in P, A, S, M; Live ND in S, M only; not with Bracketing; the drive mode and quality of before in the other modes';
  },
  async menu() {
    const o = await open('menu'); o.keys('menu,right,down,down,down,down,down'); o.shot('menu_0'); o.keys('ok,up'); o.shot('menu_1'); o.keys('right'); o.shot('menu_2'); assert.equal(o.sid(775), 0, 'the right key looks at the page'); o.keys('menu,ok'); assert.equal(o.sid(775), 1, 'OK switches it on'); o.keys('right'); o.shot('menu_3');
    const delays = []; for (let i = 0; i < 10; i++) { o.keys('up,ok'); delays.push(o.sid(759)); o.keys('right'); } assert.deepEqual(delays, [4000, 8000, 15000, 30000, 1, 125, 250, 500, 1000, 0], 'Shutter Delay: 2 s (0) between 1 s and 4 s');
    o.keys('menu,down,right,up'); o.shot('menu_charge'); o.keys('ok'); assert.equal(o.sid(760), 1000, 'Charge Time'); o.shot('menu_4'); o.keys('menu,menu'); o.shot('menu_5');
    return 'Shooting Menu 1, High Res Shot: On opens its page with Shutter Delay (every value) and Charge Time';
  },
  async menu_nd() {
    const o = await open('menu_nd'), grey = () => o.call(sy.hr_gr, {}, { frame: [0, 0] }).d0; o.keys('menu,right,down,down,down,down,down'); o.shot('nd_grey'); assert.equal(grey(), 1, 'grey in P'); o.keys('menu,menu,menu');
    for (const [d, g] of [[7, 1], [5, 0], [6, 0]]) { o.dial(d); assert.equal(grey(), g, `dial ${d}`); } o.step('wait:1500');
    o.keys('menu,down'); o.shot('nd_0');   // the menu opens on the row of before
    o.keys('ok,up'); o.shot('nd_1'); o.keys('ok'); assert.deepEqual([775, 875, 3281, 10].map(o.sid), [0, 1, 36, 0]); o.shot('nd_2'); const seen = [];
    for (let i = 0; i < 3; i++) { o.keys('right,up'); o.shot(`nd_number_${i}`); o.keys('ok'); seen.push(o.sid(876)); } assert.deepEqual(seen, [2, 4, 0], 'ND2, ND4, ND8');
    o.keys('menu,menu,up,ok,up,ok'); assert.deepEqual([775, 875].map(o.sid), [1, 0], 'High Res Shot On: Live ND Shooting goes Off'); o.keys('menu,menu,down,ok,up,ok'); assert.deepEqual([775, 875].map(o.sid), [0, 1], 'and the other way round');
    o.keys('menu,down,ok'); assert.deepEqual([775, 875, 3281, 10].map(o.sid), [0, 0, 12, 11], 'Off: as before'); o.shot('nd_3');
    return 'Live ND Shooting: grey outside S and M, On opens its page with ND Number (ND2, ND4, ND8), one of the two is On at a time';
  },
  // what other modules change in the tables that our menu has copies of
  async neighbours() {
    const o = await open('neighbours'), has = (m) => spec.modules.includes(m), out = [];
    if (has('feature_myset_menu')) { o.keys('menu,right'); o.shot('nb_menu'); o.keys('right'); o.shot('nb_myset');
      const strings = (keys) => { o.step('trace:0x60d0c550'); const l = keys.flatMap((k) => o.step(k).hits ?? []).map((t) => parseInt(t.regs.d0, 16) & 0xffff); o.step('trace:off'); return l; };
      o.keys('menu'); const page = strings(['right', 'wait:300']); for (const id of [223, 3149, 3150]) assert.ok(page.includes(id), `Reset / Custom Modes opens: string ${id} (${page})`); out.push('Reset / Custom Modes opens its page'); }
    const n = o.u32(0x6115fd9c), at = o.u32(0x6115fda0), aspect = [...Array(n).keys()].map((i) => o.rd(at + 8 * i, 8)).find((b) => b.readUInt16LE(0) === 270);
    assert.equal(aspect.readUInt16LE(2), has('feature_aspect_pano') ? 8 : 6, 'names of Image Aspect'); out.push('Image Aspect has all its names');
    return out.join('; ');
  },
  // Live ND Shooting and ND Number next to the Log button's own byte, and after a restart
  async settings() {
    const o = await open('settings', { nvram: path.join(TMP, 'nv.json') }), slot = (i) => o.call(GETTER, { d0: 0xf5f1, d1: i, a0: 0 }, { frame: [0xc0, 12] }).d0 & 0xff;
    const other = () => [10, 11, 12, 13, 14, 15].map(slot), was = other(); o.dial(6);
    o.step('SET:875=1'); o.step('SET:876=4'); assert.deepEqual([slot(17), slot(16)], [1, 4]); assert.deepEqual(other(), was, 'the other settings of this property stay');
    o.call(0x6005ea20, { d0: 0xf5f1, d1: 15, a0: 0, a1: 9 }, { frame: [0xf0, 40] }); assert.equal(slot(15), 9, "the Log button's byte"); assert.deepEqual([875, 876].map(o.sid), [1, 4], 'Live ND does not see it');
    o.step('SET:875=0'); assert.equal(slot(15), 9, 'nor the other way round'); o.step('SET:875=1');
    o.step('power:off'); o.step('restart'); o.step('wait:3500'); assert.deepEqual([875, 876].map(o.sid), [1, 4], 'kept'); assert.equal(slot(15), 9);
    return 'Live ND Shooting and ND Number do not share a byte with the Log button and are kept after switching off and on';
  },
  async tab_title() { const o = await open('title'); o.keys('menu,down,down,down,down,right'); o.shot('title_a1'); o.keys('down'); o.shot('title_a2'); assert.deepEqual([o.rd(0x60e08187, 3).toString('hex')], ['af0cd4']); return 'Custom Menu: the title search takes in A2 (picture title_a2)'; },
  async evf() { const o = await open('evf', { device: 'evf' }); o.highRes(); o.shot('evf_live'); o.step('down'); o.step('wait:400'); o.shot('evf_drive'); return 'the same in the viewfinder'; },
  // High Res only for its own drive row, only with the menu item, and gone afterwards
  async sequence() {
    const o = await open('seq'); const ask = () => { const r = o.call(sy.hr_sid, { d0: 758 }); return [r.d0, o.prop(0xf0c1)]; };
    assert.deepEqual(ask(), [0, 0]); assert.equal(o.u32(HR_B), 0, 'no memory taken'); o.highRes(); assert.deepEqual(ask(), [1, 1], 'a High Res sequence');
    const b = o.u32(HR_B); assert.ok(b >= 0xa1dd8d40 && b < 0xa1e85800, `the block ${hx(b)} is from the heap`); assert.deepEqual(ask(), [1, 1]); assert.equal(o.u32(HR_B), b, 'taken once');
    o.step('SET:605=1'); assert.deepEqual(ask(), [0, 0], 'not with Bracketing'); o.step('SET:605=0'); assert.deepEqual(ask(), [1, 1]); assert.ok(o.drives(3).includes(37)); while (o.sid(3281) !== 37) { o.step('right'); o.step('wait:200'); } o.step('ok'); o.step('wait:600'); assert.deepEqual(ask(), [1, 1], 'also with the timer');
    o.keys('menu,ok,down,ok,menu,menu'); o.step('wait:1000'); assert.equal(o.sid(775), 0); assert.equal(o.prop(0xf0c1), 0, 'the property reads as stock after another drive mode'); assert.deepEqual(ask(), [0, 0]);
    return 'High Res sequence only with High Res Shot On, its drive modes and Bracketing Off; stock property otherwise';
  },
  // the High Res attribute still set when the pictures are taken, and no combined-shot controller (a second shot during saving on the E-P7): port/docs/v0.5.4_high_res_guard.md.
  // om-emu does not take the High Res burst: the attribute is added to the stock silent burst (drive 31), which the application handles the same way (0x10001 / 0x14001)
  async guard() {
    const SITES = [0x60929a84, 0x60955a99], bare = path.join(TMP, 'bare.json'), kept = edits.filter((e) => !SITES.includes(Number(e.addr)));
    assert.equal(kept.length, edits.length - 2); fs.writeFileSync(bare, JSON.stringify({ ...spec, edits: kept }));
    const drive = async (name, n, want, extra = {}) => { const o = await open(name, { camapp: '3', ...extra }); o.drives(n); o.step('ok'); o.step('wait:600'); assert.equal(o.sid(3281), want); return o; };
    const half = (o, att, add) => { o.step('s1:down'); o.step('wait:500'); assert.equal(o.u32(SEQATT), att); o.w32(SEQATT, att | add); o.step('s2:down'); };
    const rest = (o, late = 0) => { o.step('wait:600'); if (late) o.w32(SEQATT, o.u32(SEQATT) | late); for (const t of ['s2:up', 's1:up', 'wait:2500']) o.step(t); };   // late: after the last "recording done", where hr_cl takes it off
    let o = await drive('g_bare', 3, 31, { patch: [bare] }); half(o, 0x10001, 0); assert.throws(() => rest(o, 0x4000), /trap reason/, 'without the guard the camera stops');
    o = await drive('g_on', 3, 31); for (let k = 0; k < 2; k++) { half(o, 0x10001, k ? 0 : 0x4000); rest(o, k ? 0x4000 : 0); assert.equal(o.u32(SEQATT), 0x10001, 'ended as a normal sequence'); }
    half(o, 0x10001, 0); rest(o); assert.equal(o.u32(SEQATT), 0x10001, 'a normal burst');
    o = await drive('g_ctl', 2, 1); half(o, 1, 0x4000); assert.throws(() => rest(o), /Focus Stacking merge/, 'with a controller the stock combine starts');
    // the two hooks on their own: the object at m, its controller at +716
    o = await open('g_call'); const m = 0x62a00000, was = o.rd(m, 1024), ST = 0x622c9b30, st = o.u32(ST);
    const pb = (state, att, ctl) => { o.w32(ST, state); o.w32(SEQATT, att); o.w32(m + 716, ctl); const r = o.call(sy.hr_pb, { d0: 1, a3: m }, { frame: [0x80, 20] }); assert.equal(r.d0, state & 0xfffffff); return o.u32(SEQATT); };
    for (const s of [4, 0x10000006]) { assert.equal(pb(s, 0x14001, 0), 0x10001); assert.equal(pb(s, 0x14001, m), 0x14001); assert.equal(pb(s, 0x10201, 0), 0x10201); }
    assert.equal(pb(0, 0x14001, 0), 0x14001, 'not at the end yet'); assert.equal(pb(0x10000003, 0x14001, 0), 0x14001); o.w32(ST, st);
    const low = o.rd(0, 512); o.call(sy.hr_rl, { a0: 0 }, { frame: [0xa0, 12] }); assert.deepEqual(o.rd(0, 512), low, 'nothing written through 0');
    const full = Buffer.alloc(512, 0x55); full.fill(0, 256, 260); o.wr(m, full); o.call(sy.hr_rl, { a0: m }, { frame: [0xa0, 12] }); const a = o.rd(m, 512);
    o.wr(m, full); o.call(0x6090f8c5, { a0: m }, { frame: [0xa0, 12] }); assert.deepEqual(a, o.rd(m, 512)); assert.notDeepEqual(a, full); o.wr(m, was);
    return 'High Res attribute left at the end without a controller: a trap without the guard, a normal end with it, shot after shot; controller there, other attributes and normal bursts as stock';
  },
  // with High Res off every hook leaves what the stock instructions leave (d0, d1, a0, a1 and mdr where the code after the site sets them anew)
  // One Touch WB held (REC = 84) with Live ND or High Res on: one normal shot for the white balance reading, not the burst (camera-tested fault, 2026-12-29)
  async onetouch() {
    const o = await open('onetouch'), ov = () => o.prop(0xf0c1), ask = () => [o.call(sy.hr_sid, { d0: 758 }).d0, ov()], type = () => o.u32(0x61fa7504);
    for (const [nd, name] of [[true, 'Live ND'], [false, 'High Res']]) {
      if (nd) o.highRes(true); else { o.step('SET:875=0'); o.step('SET:775=1'); o.step('wait:800'); }
      o.call(0x6005ea20, { d0: 0xecc2, d1: 1, a0: 0, a1: 84 }, { frame: [0xf0, 40] }); assert.equal(o.sid(48), 84);   // after the dial, which loads the mode's own settings
      assert.deepEqual([ask(), type()], [[1, 1], 0], `${name}: a burst`);
      o.step('rec:down'); o.step('wait:800'); assert.equal(type(), 2, 'One Touch WB is active');
      assert.equal(ov(), 0, `${name}: the burst is off from the moment the button is held`); assert.deepEqual(ask(), [0, 0], `${name}: no burst for the reading`);
      o.step('rec:up'); o.step('wait:800'); assert.equal(type(), 0); assert.deepEqual(ask(), [1, 1], `${name}: a burst again`);
    }
    return 'One Touch WB held: no burst with Live ND or High Res on, and a burst again after it';
  },
  async stock_paths() {
    const o = await open('stock'), M = 0xa7000000, sp0 = parseInt(o.call(SID_GET, { d0: 775 }).regs.sp, 16) >>> 0;
    const T = [['hr_h', 0x603f3698, [0x603f369f], { d3: M }, [], 'd1 mdr'], ['hr_j', 0x603ee40f, [0x603ee414], { a2: M, a3: M + 0x8000 }, [], 'd1 a0 a1 mdr'],
      ['hr_r', 0x603f8f8c, [0x603f8f92], {}, [0, 0, M + 0x8000, 0, 0, M], 'd0 d1 a0 a1 mdr'], ['hr_fo', 0x6062fa30, [0x6062fa38], {}, [0, 0, 0, 0x200032, M], 'd1 a0 mdr'],
      ['hr_ga', 0x602aa5f9, [0x602aa5ff, 0x602aa658], { d0: 0, d2: 3 }, [], ''], ['hr_gb', 0x602aaa85, [0x602aaa8f, 0x602aaa9f], { d0: 0 }, [], ''], ['hr_c', 0x602b4015, [0x602b401b], {}, [], ''],
      ...[5, 7, 17].map((n) => ['hr_e17', 0x602b2490, [0x602b249a, 0x602b24a6, 0x602b24bf, 0x602b2534], { d0: n, a2: M }, [], 'd1']),
      ['hr_dl', 0x602b38a1, [0x602b38a8], { d0: 0x5642, d1: 0, a0: 0 }, [], ''], ['hr_tk', 0x602ac937, [0x602ac93d], {}, [], ''],
      ['hr_fc', 0x602b01ba, [0x602b01c2], {}, [], 'd1'], ['hr_is', 0x602b0113, [0x602b0119], {}, [], ''], ...[0, 6, 42].map((n) => ['hr_sr', 0x6011596a, [0x60115970], { a1: n }, [], 'd0']),
      ...[1, 24, 25, 35].map((n) => ['hr_ct', 0x60df2bef, [0x60df2bfe, 0x60df2e6e], { d0: n }, [], '']), ...[[0, 12], [1, 12], [0, 30], [1, 30], [0, 35]].map(([hide, v]) => ['hr_ls', 0x60dde9b0, [0x60dde9b6, 0x60dde9c7], {}, [0, hide, v], 'd0 d1 a0 a1 mdr'])];
    for (const [name, site, stops, regs, stack, dead] of T) {
      const e = edits.find((x) => Number(x.addr) === site); assert.ok(e, name);
      const go = () => o.call(site, { d0: 16, d1: 17, d2: 18, d3: 19, a0: M + 0x4000, a1: M + 0x5000, a2: M + 0x6000, a3: M + 0x7000, ...regs }, { frame: [0xf0, 64], entry: site, stops, limit: 200000, mem: stack.map((v, i) => [hx(sp0 - 64 + 4 * (i - 1)), `=${hx(v)}`]).slice(1) });
      const a = go(); o.step(`write:${hx(site)}=${e.expect}`); const b = go(); o.step(`write:${hx(site)}=${e.new}`);
      assert.equal(a.end, 'stop'); for (const r of Object.keys(b.regs)) if (r !== 'psw' && !dead.split(' ').includes(r)) assert.equal(a.regs[r], b.regs[r], `${name}: ${r}`);
    }
    return `${T.length} hooks leave the stock result with High Res off`;
  },
  // the notices, drawn by the code itself into the shown layer
  async notices() {
    const o = await open('notice'); o.highRes(); o.call(sy.hr_sid, { d0: 758 }); const b = o.u32(HR_B), point = (p, v = 0) => o.call(sy.hook, { d0: b, d1: 0x54520000 | p << 12 | v, a0: 0 }, { frame: [0, 0], limit: 100000000 });
    o.w32(SEQATT, 0x4000); point(6); for (const n of [12, 11, 2]) { point(4, n); o.shot(`count_${n}`); } point(4, 0);
    for (let n = 1; n <= 8; n++) { point(5); assert.equal(o.u32(b + 15624), n); assert.equal(o.u32(SEQATT), n < 8 ? 0x4000 : 0, 'the High Res attribute goes at the 8th frame'); if (n === 1 || n === 8) o.shot(`busy_${n}`); }
    // the two buffers of the layer (800 x 600, rows of 896 B); om-emu does not show this layer in live view
    const bufs = [0, 4].map((i) => o.u32(o.u32(0x62469160 + i))), box = (a) => Buffer.concat([...Array(132)].map((_, y) => o.rd(a + 896 * (164 + y) + 134, 428)));
    const n = (b, v) => b.reduce((s, x) => s + (x === v), 0); for (const a of bufs) { const b = box(a); assert.ok(n(b, 2) > 3000 && n(b, 6) > 25000, 'white text on a dark box'); }
    o.call(sy.bsy, { d0: 200, a3: b }, { frame: [0xf0, 20], limit: 200000000 }); const bar = box(bufs[0]); assert.ok(n(bar, 2) > n(box(bufs[1]), 6) / 10 && n(bar, 2) > 5000, 'the merge notice and its bar');
    o.call(sy.bsy, { d0: 0, a3: b }, { frame: [0xf0, 20], limit: 200000000 }); for (const a of bufs) { const c = box(a); assert.equal(n(c, 2) + n(c, 6), 0, 'cleared'); }
    return 'start delay, frames and merge drawn in both buffers and cleared; attribute taken off at the 8th frame';
  },
  // ND: the mode is taken from its setting for the burst, the sensor stays still, the burst ends after 2, 4 or 8 frames, these are averaged in pairs
  async nd() {
    const o = await open('nd'), M = 0xa7000000; o.highRes(true); const latch = () => { o.call(sy.hr_sid, { d0: 758 }); return o.rd(HR_MODE, 1)[0]; }, byte = (a, v) => o.step(`write:${hx(a)}=${v.toString(16).padStart(2, '0')}`);
    for (const n of [2, 4, 0]) { o.step(`SET:876=${n}`); assert.equal(latch(), n || 8, `ND Number ${n}`); } o.step('SET:875=0'); o.step('SET:775=1'); assert.equal(latch(), 0, 'High Res'); const b = o.u32(HR_B), FCNT = 0x6223d958, NREQ = 0x6223ce38;
    const at = (site, stops, regs) => o.call(site, regs, { frame: [0xf0, 64], entry: site, stops, limit: 100000000 }), pc = (r) => parseInt(r.regs.pc, 16) >>> 0, flags = (r) => parseInt(r.regs.psw, 16) & 5;
    byte(TK_CMODE, 4);
    for (const n of [0, 2, 4, 8]) {
      const frames = n || 8; byte(HR_MODE, n);
      for (let c = 1; c <= 8; c++) { o.wr(FCNT, Buffer.from([c, 0])); assert.equal(flags(at(0x602b01ba, [0x602b01c2], {})), c === frames ? 1 : c < frames ? 4 : 0, `mode ${n}: the burst's end at frame ${c}`); }
      assert.equal(pc(at(0x602b0113, [0x602b0119, 0x602b0125], {})), n ? 0x602b0125 : 0x602b0119, 'the wait for the sensor only with High Res');
      for (let k = 0; k < 8; k++) { const a = parseInt(at(0x6011596a, [0x60115970], { a1: 6 * k }).regs.a1, 16) >>> 0; if (n) assert.ok(o.rd(a, 6).every((x) => x === 0), 'the sensor stays at 0, 0, 0'); else assert.equal(a, 0x601a9a7c + 6 * k); }
      for (const [q, want] of [[frames - 1, 0x602b249a], [frames, 0x602b2534]]) { o.w32(NREQ, q); assert.equal(pc(at(0x602b2490, [0x602b249a, 0x602b24a6, 0x602b24bf, 0x602b2534], { d0: 17, a2: M })), want, `mode ${n}: shutter let go with ${q} frames asked for`); }
      const point = (p) => o.call(sy.hook, { d0: b, d1: 0x54520000 | p << 12, a0: 0 }, { frame: [0, 0], limit: 100000000 }); o.w32(SEQATT, 0x4000); point(6); assert.equal(o.u32(b + 15628), frames);
      for (let k = 1; k <= frames; k++) { point(5); assert.equal(o.u32(SEQATT), k < frames ? 0x4000 : 0, `mode ${n}: the attribute at frame ${k}`); }
    }
    byte(TK_CMODE, 3); byte(HR_MODE, 2); assert.equal(pc(at(0x602b0113, [0x602b0119, 0x602b0125], {})), 0x602b0119, 'other bursts keep their own way'); byte(TK_CMODE, 4);
    // the start delay
    const DLY = 0x600313ef, ISRS = 0x6029d411, real = [DLY, ISRS].map((a) => o.rd(a, 3)), unstub = () => [DLY, ISRS].forEach((a, i) => o.wr(a, real[i])), stub = () => { o.wr(DLY, Buffer.from([0xdf, 0xb0, 16])); o.wr(ISRS, Buffer.from([0xdf, 0xa0, 28])); };
    const ours = (from) => from >= 0x60210800 && from < 0x60240000;   // Sec 1 extension: the camera's own tasks wait too
    const waits = (why, want) => {
      o.step(`trace:${hx(DLY)}`); stub(); const r = at(0x602ac937, [0x602ac93d], {}); unstub(); /* the camera's own tasks need the real wait */ const hits = [...(r.hits ?? []), ...(o.step('wait:1').hits ?? [])]; o.step('trace:off');
      assert.deepEqual(hits.filter((x) => (parseInt(x.regs.pc, 16) >>> 0) === DLY && ours(parseInt(x.regs.mdr, 16))).map((x) => parseInt(x.regs.d0, 16)), want, why); assert.equal(parseInt(r.regs.d0, 16) & 255, 4);
    };
    for (const [set, want] of [[0, [1000, 1000, 50]], [1, []], [125, [125, 50]], [1000, [1000, 50]], [4000, [1000, 1000, 1000, 1000, 50]]]) { o.step(`SET:759=${set}`); assert.equal(o.sid(759), set); waits(`start delay ${set}`, want); }
    byte(TK_CMODE, 0); while (o.sid(3281) !== 37) o.drives(1); o.step('ok'); o.step('wait:600'); assert.equal(o.sid(87), 13); byte(TK_CMODE, 4);
    for (const n of [1, 3, 12]) { o.step(`SET:471=${n}`); waits(`Silent Custom Timer, ${n} s`, [...Array(n).fill(1000), 50]); }
    // the averaging: the requests, with the image processor's function replaced by a return
    const COMB = 0x60360237, F0 = 0xb0000000; o.wr(COMB, Buffer.from([0xfc, 0xcc, 0, 0, 0, 0, 0xdf, 0xf0, 16]));
    for (const n of [2, 4, 8]) {
      byte(HR_MODE, n); o.step(`trace:${hx(COMB)}`); const r = o.call(sy.ndh, { a3: b }, { frame: [0xf0, 20], limit: 1000000 }), hits = [...(r.hits ?? []), ...(o.step('wait:1').hits ?? [])]; o.step('trace:off'); assert.equal(r.d0, 0);
      const got = hits.filter((x) => (parseInt(x.regs.pc, 16) >>> 0) === COMB).map((x) => [((parseInt(x.regs.d3, 16) >>> 0) - F0) / FRAME, parseInt(x.regs.d2, 16) / FRAME]);
      const want = []; for (let d = 1; d < n; d *= 2) for (let k = 0; k < n; k += 2 * d) want.push([k, d]); assert.deepEqual(got, want, `ND${n}: pairs`);
      const last = hits.at(-1).regs, q = o.rd(parseInt(last.a0, 16) >>> 0, 244), one = (at) => { assert.equal(q.readUInt16LE(at + 8), 263); assert.deepEqual([10, 12, 14].map((i) => q.readUInt16LE(at + i)), [5200, 5200, 3904]); };
      one(0); one(88); one(176); assert.deepEqual([0, 88, 176].map((i) => q.readUInt32LE(i)), [F0, F0 + n / 2 * FRAME, F0], 'inputs and output'); assert.deepEqual([82, 170].map((i) => q.readUInt16LE(i)), [1024, 1024], 'half each');
    }
    { const r = o.call(sy.ndh, { a3: b }, { frame: [0xf0, 20], limit: 1000000, stops: [COMB] }); assert.equal(r.end, 'stop'); assert.equal(o.u32(parseInt(r.regs.a1, 16) >>> 0), sy.ncb, 'the callback'); }
    for (const [a, want] of [[M, 0xc8000000], [M + 4, 0xca000000]]) { assert.equal(o.call(sy.ncb, { d0: 19, a0: a }, { frame: [0, 0] }).d0, 1); assert.equal(o.u32(a + 64), want); }
    o.wr(COMB, Buffer.from([0xfc, 0xcc, 7, 0, 0, 0, 0xdf, 0xf0, 16])); assert.equal(o.call(sy.ndh, { a3: b }, { frame: [0xf0, 20], limit: 1000000 }).d0, 7, 'an error is passed on');
    return 'modes 2, 4, 8: burst length, sensor still, shutter let go early, requests in pairs; High Res unchanged; start delay 0 = 2 s, 1 = none; the custom timer waits its seconds';
  },
  async merge() {
    const o = await open('merge'), F = new Frames(HOME, 0x100000, 0x800000); F.place(o); const rows = 6; let checked = 0;
    const go = (Y, s0, s1, raise) => {
      const x0 = Math.max(0, 200 * s0 - 20), x1 = Math.min(5200, 200 * s1 + 20), y0 = Math.max(0, (Y >> 1) - 5);
      for (let k = 0; k < 8; k++) for (let y = y0; y < (Y >> 1) + rows / 2 + 4; y++) { for (let x = x0; x < x1; x++) F.set(k, y, x, rnd() % 40 ? rnd() % 4000 : 3990 + rnd() % 106); F.send(o, k, y, x0, x1); }
      packet(o, 0, { y: Y, n: rows, out: OUT, s0, s1 }, 50000000); const m = o.rd(OUT, rows * 16640);
      for (let r = 0; r < rows; r++) for (let X = Math.max(400 * s0, 8); X < Math.min(400 * s1, 10390); X++) { assert.equal(outPixel(m, r, X), refPixel(F, Y + r, X, raise), `pixel ${Y + r},${X}`); checked++; }
    };
    o.w32(B + 14924, 0); go(100, 3, 5); go(101 + 1, 0, 1); go(64, 25, 26);
    // with the light evened out: `gan` from given sums, then the same merge with each value raised
    const lv = [1000, 1010, 990, 1005, 1000, 1020, 1015, 995].map((v) => v * 4); lv.forEach((v, k) => o.w32(B + 15056 + 8 * k, (v / 4 + 254) * 1000, 1000)); o.call(sy.gan, { a3: B }, { frame: [0xf0, 32] });
    const order = [...Array(8)].map((_, i) => (o.u32(sy.q_tab + 8 * i) - HOME) / 0x100000), level = {}; order.forEach((k, i) => { level[k] = lv[i] * 64; }); const top = Math.max(...Object.values(level));
    assert.equal(o.u32(B + 14924), 1, 'light differs by 3 %: levels are raised'); let worst = 0;
    const near = (Y, s0, s1) => { packet(o, 0, { y: Y, n: rows, out: OUT, s0, s1 }, 50000000); const m = o.rd(OUT, rows * 16640);
      for (let r = 0; r < rows; r++) for (let X = 400 * s0; X < 400 * s1; X++) refPixel(F, Y + r, X, (ks, v) => { const g = ks.reduce((a, k) => a + top / level[k], 0) / ks.length, mid = (v & ~31) + 16, want = Math.min(v + Math.max(0, (mid - 254) * (g - 1)), v + 4095 - (v | 31)); worst = Math.max(worst, Math.abs(outPixel(m, r, X) - want)); return 0; }); };
    near(100, 3, 5); assert.ok(worst < 1.6, `raised values differ from the reference by ${worst}`);
    return `${checked} merged pixels equal to the reference (first, middle, last strip); with light evened out within ${worst.toFixed(2)} of it`;
  },
  // brightness: sums on the grid of rows 8, 9, 24, 25 .. 3881, six runs of 220 pixels
  async light() {
    const o = await open('light'), F = new Frames(HOME, 0x8000, 0x2000000); F.place(o);
    for (let y = 0; y < 90; y++) { for (let x = 0; x < 5200; x++) F.set(0, y, x, rnd() % 4096); F.send(o, 0, y, 0, 5200); }
    const first = (o.u32(sy.q_tab) - HOME) / 0x8000; packet(o, 3, { y: 0, n: 1 }, 100000000); let sum = 0, n = 0;
    for (let y = 8; y < 3882; y += y & 1 ? 15 : 1) for (let r = 0; r < 6; r++) for (let x = 0; x < 220; x++) { const v = F.get(first, y, 880 * r + x); if (v < 3600) { sum += v; n++; } }
    assert.deepEqual([o.u32(B + 15056), o.u32(B + 15060)], [sum, n]); o.w32(B + 14924, 1);
    const flat = (v) => { for (let k = 0; k < 8; k++) o.w32(B + 15056 + 8 * k, v(k), 1000); o.call(sy.gan, { a3: B }, { frame: [0xf0, 32] }); return o.u32(B + 14924); };
    assert.deepEqual([flat(() => 1254000), flat((k) => 254000 + (k ? 1000000 : 600000)), flat((k) => 254000 + (k ? 1000000 : 900000)), flat(() => 254000)], [0, 0, 1, 0]);
    return `sum ${sum} of ${n} samples; levels raised only for differences from 0.1 % to a factor 1.5`;
  },
  async hot_pixels() {
    const o = await open('hot'), F = new Frames(HOME, 0x100000, 0x800000); F.place(o);
    const patch = (from, to) => { const a = Buffer.alloc(4), b = Buffer.alloc(4); a.writeInt32LE(from | 0); b.writeInt32LE(to | 0); const code = o.rd(sy.hot, 700), at = code.indexOf(a); assert.ok(at > 0, hx(from)); assert.equal(code.indexOf(a, at + 1), -1); o.wr(sy.hot + at, b); };
    patch(1879048176, HOME - 0x40000000 - 16); patch(1342177280, -HOME); patch(-1082327040, -0x40000000); patch(1309696000, 0x40000000 + 7 * 0x100000);   // the frames' new home
    for (let k = 0; k < 8; k++) for (let y = 0; y < 12; y++) for (let x = 0; x < 5200; x++) F.set(k, y, x, 300 + rnd() % 60);
    const hot = [[4, 1000], [5, 2007], [6, 3199], [7, 3200], [4, 4999]], only0 = [[6, 777]]; for (const [y, x] of hot) for (let k = 0; k < 8; k++) F.set(k, y, x, 2000 + k); for (const [y, x] of only0) F.set(0, y, x, 3000);
    for (let k = 0; k < 8; k++) for (let y = 0; y < 12; y++) F.send(o, k, y, 0, 5200);
    const P = B + 14880; o.w32(P, 4, 8, B, STRIPS, 1, 0, 0, 0, B); o.call(sy.wch, { a0: P }, { frame: [0, 0], limit: 100000000 }); assert.equal(o.u32(B + 13760), hot.length, 'pixels found');
    for (const [y, x] of hot) for (let k = 0; k < 8; k++) F.set(k, y, x, (F.get(k, y, x - 2) + F.get(k, y, x + 2) + 1) >> 1);
    for (let k = 0; k < 8; k++) assert.ok(o.rd(HOME + k * 0x100000, 12 * ROW).equals(F.m.subarray(k * 0x100000, k * 0x100000 + 12 * ROW)), `frame ${k}`);
    return `${hot.length} hot pixels replaced in all 8 frames, a bright spot in one frame left alone, nothing else changed`;
  },
  // the merged file's header and name; the stock calls (memory, waits, compressor, files) and the merge are replaced by plain returns
  async file() {
    const o = await open('file'); o.highRes(); o.call(sy.hr_sid, { d0: 758 }); const b = o.u32(HR_B), ORF = 0xa7000000, POOL = 0xa7400000, PATH = 'A:\\DCIM\\100OLYMP\\PC270012.ORF', NEXT = 0xa2785392;
    const ret = (a, mask, size, val, reg = 'd0') => { const c = [0xdf, mask, size]; if (val !== undefined) { const v = Buffer.alloc(4); v.writeUInt32LE(val >>> 0); c.unshift(0xfc, reg === 'd0' ? 0xcc : 0xdc, ...v); } o.wr(a, Buffer.from(c)); };
    const F = { palloc: 0x603f9954, pfree: 0x603f99f3, fopen: 0x60634d6b, fclose: 0x60634d74, fwrite: 0x60634df0, rcomp: 0x60bb33f8, rwto: 0x60bb34df, mbx: 0x6003483e, dly: 0x600313ef, comb: 0x60360237 };
    ret(F.palloc, 0xf0, 52, POOL); ret(F.pfree, 0xf0, 32); ret(F.fopen, 0, 4, 0x1234, 'a0'); ret(F.fclose, 0xb0, 16); ret(F.fwrite, 0xf0, 24); ret(F.rcomp, 0xe0, 16); ret(F.rwto, 0xa0, 20); ret(F.mbx, 0xf0, 24); const wait = o.rd(F.dly, 16);
    ret(sy.hsp, 0xf0, 20); ret(sy.flk, 0xf0, 20); ret(sy.mrg, 0xf0, 88, 0); ret(F.comb, 0xf0, 16, 0);
    const h = Buffer.alloc(0x6000); h.write('IIRO', 0, 'latin1'); h.writeUInt32LE(8, 4); const tags = [[256, 4, 5240], [257, 4, 3912], [273, 4, 0x5800], [278, 4, 3912], [279, 4, 19000000], [271, 2, 77]]; h.writeUInt16LE(tags.length, 8);
    tags.forEach(([t, ty, v], i) => { h.writeUInt16LE(t, 10 + 12 * i); h.writeUInt16LE(ty, 12 + 12 * i); h.writeUInt32LE(1, 14 + 12 * i); h.writeUInt32LE(v, 18 + 12 * i); });
    [[0x612, 8], [0x613, 8], [0x614, 5184], [0x615, 3888]].forEach(([t, v], i) => { h.writeUInt16LE(t, 0x5002 + 12 * i); h.writeUInt16LE(3, 0x5004 + 12 * i); h.writeUInt32LE(1, 0x5006 + 12 * i); h.writeUInt32LE(v, 0x500a + 12 * i); });
    const go = (pathText, next) => {
      o.wr(ORF, h); o.w32(b + 15740, ORF); o.w32(b + 15768, 0); o.w32(b + 15876, 6); o.w32(b + 15964, 1); o.w32(b + 15640, 0, 0, 0, 0, 0, 0, 0); o.wr(b + 16000, Buffer.from(`${pathText}\0`.padEnd(64, '\0'), 'latin1'));
      o.step(`write:${hx(NEXT)}=${(next & 255).toString(16).padStart(2, '0')}${(next >> 8).toString(16).padStart(2, '0')}`);
      o.step(`trace:${[F.fopen, F.fwrite, F.pfree].map(hx).join(',')}`); ret(F.dly, 0xb0, 16); const r = o.call(sy.orf, { a3: b }, { frame: [0xf0, 28], limit: 100000000 }); o.wr(F.dly, wait); /* the camera's own tasks need the real wait */ const hits = [...(r.hits ?? []), ...(o.step('wait:1').hits ?? [])]; o.step('trace:off');
      const at = (f) => hits.filter((x) => (parseInt(x.regs.pc, 16) >>> 0) === f).map((x) => x.regs); return { opened: at(F.fopen), wrote: at(F.fwrite).map((x) => [parseInt(x.a0, 16) >>> 0, parseInt(x.d0, 16)]), freed: at(F.pfree).length };
    };
    const text = (a) => { const c = o.rd(a, 64); return c.toString('latin1', 0, c.indexOf(0)); };
    let r = go(PATH, 13); assert.equal(r.opened.length, 1); assert.equal(text(parseInt(r.opened[0].a0, 16) >>> 0), 'A:\\DCIM\\100OLYMP\\HC270013.ORF', 'the next number with H in front'); assert.equal(o.u16(NEXT), 14); assert.equal(r.freed, 1);
    const len = o.u32(b + 15748); assert.deepEqual(r.wrote, [[POOL + 3194880, 0x5800], [0xb1efa000, len]]); const w = o.rd(POOL + 3194880, 0x5800);
    const got = Object.fromEntries(tags.map(([t], i) => [t, w.readUInt32LE(18 + 12 * i)])); assert.deepEqual(got, { 256: 10400, 257: 7792, 273: 0x5800, 278: 7792, 279: len, 271: 77 });
    assert.deepEqual([0, 1, 2, 3].map((i) => w.readUInt16LE(0x500a + 12 * i)), [16, 16, 10368, 7776], 'crop'); const rest = Buffer.from(w); h.copy(rest, 18, 18, 18 + 12 * tags.length); for (let i = 0; i < 4; i++) h.copy(rest, 0x500a + 12 * i, 0x500a + 12 * i, 0x500c + 12 * i); assert.ok(rest.equals(h.subarray(0, 0x5800)), 'nothing else changed');
    r = go(PATH, 40); assert.equal(text(parseInt(r.opened[0].a0, 16) >>> 0), 'A:\\DCIM\\100OLYMP\\HC270012.ORF', 'the number is kept when it is not the last one'); assert.equal(o.u16(NEXT), 40); ret(F.fopen, 0, 4, 0, 'a0');
    // ND: a frame's size, its own crop, N in front
    ret(F.fopen, 0, 4, 0x1234, 'a0');
    for (const n of [2, 4, 8]) {
      o.step(`write:${hx(HR_MODE)}=0${n}`); r = go(PATH, 13); assert.equal(text(parseInt(r.opened[0].a0, 16) >>> 0), 'A:\\DCIM\\100OLYMP\\NC270013.ORF'); assert.equal(r.freed, 1);
      const D = o.rd(b + 15800, 18), v = o.rd(POOL + 3194880, 0x5800), len = o.u32(b + 15748); assert.deepEqual([0, 4].map((i) => D.readUInt32LE(i)), [0xb0000000, 0xb1efa000]); assert.deepEqual([12, 14, 16].map((i) => D.readUInt16LE(i)), [5200, 3904, 12]);
      assert.deepEqual(Object.fromEntries(tags.map(([t], i) => [t, v.readUInt32LE(18 + 12 * i)])), { 256: 5200, 257: 3904, 273: 0x5800, 278: 3904, 279: len, 271: 77 }); assert.deepEqual([0, 1, 2, 3].map((i) => v.readUInt16LE(0x500a + 12 * i)), [8, 8, 5184, 3888], 'crop as in a frame');
    }
    ret(F.comb, 0xf0, 16, 7); r = go(PATH, 13); assert.deepEqual([r.opened.length, r.wrote.length, r.freed], [0, 0, 1], 'averaging failed: no file, memory given back'); o.step(`write:${hx(HR_MODE)}=00`); ret(F.fopen, 0, 4, 0, 'a0');
    r = go('', 40); assert.ok(r.opened.length >= 2 && text(parseInt(r.opened[0].a0, 16) >>> 0).startsWith('C:\\EM10MOD\\HR0000'), 'without the stock path: EM10MOD'); assert.equal(r.wrote.length, 0); assert.equal(r.freed, 1, 'memory given back when no file can be made');
    o.wr(ORF, Buffer.from('XXXX')); return 'size, crop and length in the header, the name H... (ND: N..., 20 MP) with the next number, fallback name, memory given back';
  },
};
const only = process.argv[2];
if (only) { console.log(`[PASS] ${only}: ${await JOBS[only]()}`); fs.rmSync(TMP, { recursive: true, force: true }); process.exit(0); }
const queue = Object.keys(JOBS), res = [];
const run = (j) => new Promise((done) => {
  const c = spawn('node', [ME, j], { env: { ...process.env, E140_EDITS: EDITS } }); let t = ''; c.stdout.on('data', (d) => { t += d; }); c.stderr.on('data', (d) => { t += d; });
  c.on('close', (code) => { console.log(code ? `[FAIL] ${j}\n${t}` : t.trim()); done(code); }); });
await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) res.push(await run(queue.shift())); }));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(res.some(Boolean) ? 'HIGH RES: FAILED' : 'HIGH RES: ALL PASS (emulator-only)');
process.exit(res.some(Boolean) ? 1 : 0);
