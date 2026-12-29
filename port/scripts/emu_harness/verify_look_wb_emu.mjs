#!/usr/bin/env node
/**
 * --look-wb verifier (port/docs/v0.5.4_look_wb.md section 4, test list 1..7). emulator-only.
 *
 * Builds: lw (target look_wb), base (the same without feature_look_wb), full (v0.5.3 options + sec1_ext2 + look_wb).
 * wb_get and lw_set are also called directly: the lab's call op fails with 'bad return state' unless sp, d2, d3, a2
 * and a3 come back as they went in.
 *
 * om-emu's ART and Color Creator captures stop after 0x602b883b and never reach the WB block (0x60311040), so a look
 * cannot be active in a capture that writes it. The `lwsel` variant changes one byte of lw_state (`cmp 9` -> `cmp 2`):
 * the Natural picture mode then picks its look by the hue setting, like Color Creator. Sites, thunk and state are the
 * production code. The unchanged build is checked on a real ART capture at the reads that do run.
 * LOOK_ISO=1: every build also has feature_look_iso, so the setter site is chained (lw_set -> li_set).
 * usage: verify_look_wb_emu.mjs [group ...]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { omEmu } from './om_emu.mjs';
import { openSession, firstAppEvent } from './e140_session.mjs';
import { readMysetSids, snapshotSettings, diffSettings } from './settings_diff.mjs';

const HERE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(HERE), '../../..');
const TMP = path.join(ROOT, 'tmp/look_wb');
const f = (x) => path.join(TMP, x);

const KIND = 0x8121, PRESET = 0x8131, KELVIN = 0x8f22, AB = 0x84f9, GM = 0x9679;
const KEYS = [KIND, PRESET, KELVIN, AB, GM];
const PRE = { 3: 8, 4: 11, 5: 9, 6: 0, 7: 4, 8: 13 };            // look mode -> preset number
const HAND = { 2: 0, 3: 6, 4: 8, 5: 7, 6: 1, 7: 3, 8: 17, 9: 9 }; // look mode -> menu value (sid 9)
const AB_SID = { 0: 91, 1: 92, 3: 93, 6: 94, 7: 95, 8: 96, 17: 212 };
const GM_SID = { 0: 133, 1: 134, 3: 135, 6: 136, 7: 137, 8: 138, 17: 214 };
const WB_SIDS = [9, 10, 107, 1473, 91, 92, 93, 94, 95, 96, 212, 213, 144, 574, 576, 133, 134, 135, 136, 137, 138, 214, 215, 145, 575, 577];
const ART_SLOT = [0, 2, 3, 5, 6, 8, 11, 13, 15, 16, 18, 20, 22, 25, 28, 30];   // ART filters in P/A/S/M, see ART_V
const ART_V = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 26, 27, 60, 63];   // sid 111 value per ART filter (read back in om-emu)
const artV = (slot) => ART_V[ART_SLOT.indexOf(slot)];

// slot -> WB fields of the look. kelvin is the raw byte * 100
const LOOKS = {
  0: { mode: 'shift', ab: -7, gm: 7 }, 2: { mode: 'auto', ab: 2, gm: -1 }, 3: { mode: 'sunny', ab: -7, gm: 7 },
  5: { mode: 'shade', ab: 3, gm: -2 }, 6: { mode: 'cloudy', ab: 100, gm: -100 }, 8: { mode: 'incandescent', ab: 1, gm: 2 },
  11: { mode: 'fluorescent', ab: -3, gm: -4 }, 13: { mode: 'flash', ab: 0, gm: 0 }, 15: { mode: 'custom', kelvin: 2000, ab: 5, gm: 5 },
  16: { mode: 'custom', kelvin: 14000 }, 18: { mode: 'custom', kelvin: 1900 }, 20: { mode: 'custom', kelvin: 14100 },
  22: { mode: 10, ab: 4, gm: 4 }, 25: { mode: 255, ab: 4, gm: 4 }, 28: { mode: 0, ab: 4, gm: 4, kelvin: 3000 },
  30: { mode: 'custom', kelvin: 3200 },
};
const MODES = ['shift', 'auto', 'sunny', 'shade', 'cloudy', 'incandescent', 'fluorescent', 'flash', 'custom'];
const modeOf = (slot) => { const l = LOOKS[slot]; if (!l) return 0; const m = typeof l.mode === 'string' ? MODES.indexOf(l.mode) + 1 : l.mode; return m >= 1 && m <= 9 ? m : 0; };
const clamp7 = (v) => Math.max(-7, Math.min(7, v));

/** What wb_get must answer for the look in `slot` (null = no look), given the stock value of the same read. */
function want(slot, key, stock) {
  const m = slot === null ? 0 : modeOf(slot);
  if (!m) return stock;
  const l = LOOKS[slot];
  if (key === AB) return m === 9 ? 0 : clamp7(l.ab ?? 0);
  if (key === GM) return m === 9 ? 0 : clamp7(l.gm ?? 0);
  if (m < 2) return stock;
  if (key === KIND) return m === 2 ? 0 : m === 9 ? 3 : 1;
  if (key === PRESET) return PRE[m] ?? stock;
  const k = Math.floor((l.kelvin ?? 0) / 100);
  return m === 9 && k >= 20 && k <= 140 ? 100 * k : stock;
}

function sh(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stderr.slice(-3000) + r.stdout.slice(-1500));
  return r.stdout;
}

const META = () => JSON.parse(fs.readFileSync(f('meta.json')));

function prepare() {
  fs.mkdirSync(TMP, { recursive: true });
  sh('python3', ['-c', `
import sys, json
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness']
import build_em10iv as B, test_sec1_ext2 as T, make_looks_bin as m
out = sys.argv[1]; looks = json.loads(sys.argv[2])
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']
lw = B.TARGETS['look_wb']
iso = ['feature_look_iso'] if sys.argv[3] == '1' else []
lw = lw + iso
specs = {'lw': B.build_dev_modules(cfg, dec, lw, film_entry='both')[0],
         'base': B.build_dev_modules(cfg, dec, [x for x in lw if x != 'feature_look_wb'], film_entry='both')[0],
         'full': B.build_modules(cfg, dec, T.V053 + ['feature_sec1_ext2', 'feature_look_wb'] + iso, film_entry='both', layout='v2', version='0.5.3')[0]}
sel = json.loads(json.dumps(specs['lw']))
hits = 0
for e in sel['edits']:
    b = bytearray.fromhex(e['new']); i = b.find(bytes.fromhex('fcccf1e80000'))     # mov 0xe8f1,d0 (hue key)
    if e['why'].startswith(('feature_look_wb: WB per', 'feature_look_iso: ISO per')) and i >= 4:
        assert b[i-4:i-2] == bytes.fromhex('a009'), b[i-4:i].hex(); b[i-3] = 2; e['new'] = b.hex(); hits += 1
assert hits == 1 + len(iso)                          # with look ISO both resolvers share P+254: patch both
specs['lwsel'] = sel
specs['fullbase'] = B.build_modules(cfg, dec, T.V053 + ['feature_sec1_ext2'] + iso, film_entry='both', layout='v2', version='0.5.3')[0]
for k, v in specs.items(): open(f'{out}/{k}.json', 'w').write(json.dumps(v))
rec = lambda i: {'name': f'L{i}', 'flags': 3, 'slot_mask': 3, **({'wb': looks[str(i)]} if str(i) in looks else {})}
open(f'{out}/wb.bin', 'wb').write(m.build_looks_bin([rec(i) for i in range(32)]))
plain = [{'name': f'L{i}', 'flags': 3, 'slot_mask': 3} for i in range(32)]
open(f'{out}/v3.bin', 'wb').write(m.build_looks_bin(plain))
open(f'{out}/v4zero.bin', 'wb').write(m.build_looks_bin([dict(p, wb={'mode': 0, 'ab': 5, 'gm': -5, 'kelvin': 3000}) for p in plain], force_v4=True))
r = cfg['ram_slots']
json.dump({k: int(str(r[k]), 16) for k in ('p_handle_u16', 'p_base')}, open(f'{out}/meta.json', 'w'))
`, TMP, JSON.stringify(LOOKS), process.env.LOOK_ISO === '1' ? '1' : '0']);
}

let cardNo = 0;
async function open(group, build, looks = 'wb.bin', extra = {}) {
  const card = f(`${group}-${cardNo++}.card`);
  sh('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  if (looks) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, f(looks), 'EM10MOD/LOOKS.BIN']);
  for (const [dos, file] of extra.put ?? []) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, file, dos]);
  const spec = build ? JSON.parse(fs.readFileSync(f(`${build}.json`))) : null;
  const s = await openSession({ model: 'E140', patch: build ? [f(`${build}.json`)] : [], card, say: () => {}, ...extra.opts });
  const c = { s, spec };
  c.step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${group}: ${t}: ${r.error}`); return r; };
  c.raw = (fn, regs, frame) => {
    const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 20000000 });
    assert.ok(r.debug?.ok, `${group}: call 0x${fn.toString(16)} ${JSON.stringify(regs)}: ${JSON.stringify(r.debug ?? r).slice(0, 300)}`);
    return r.debug.regs;
  };
  c.call = (fn, regs, frame) => parseInt(c.raw(fn, regs, frame).d0, 16) | 0;
  c.get = (sid) => c.call(0x602bfa6a, { d0: sid }, [0, 4]) & 0xffff;
  c.set = (sid, v) => c.call(0x602bf9fa, { d0: sid, d1: v >>> 0 }, [0xc0, 16]);
  c.prop = (key, i = 0) => c.call(0x6005e96f, { d0: key, d1: i, a0: 0 }, [0xc0, 12]);
  c.read = (a, n) => Buffer.from(c.step(`read:0x${a.toString(16)}:${n}`).hex, 'hex');
  const sym = (name) => {
    for (const e of spec.edits) { const m = /-> (0x[0-9a-f]+)/.exec(e.why); if (m && e.why.startsWith(`feature_look_wb: ${name}`)) return Number(m[1]); }
    throw new Error(`no ${name} hook`);
  };
  if (build && !build.endsWith('base')) { c.wbGet = sym('WB kind'); c.lwSet = sym('setter'); }
  c.thunk = (key, i = 0) => c.call(c.wbGet, { d0: key, d1: i, a0: 0, d2: 0x12345678, d3: 0x23456789, a2: 0x3456789a, a3: 0x456789ab }, [0xc0, 12]);
  c.P = () => { const m = META(); return m.p_base + 128 * c.read(m.p_handle_u16, 2).readUInt16LE(0); };
  c.state = () => c.read(c.P() + 254, 1)[0];
  /** Compare wb_get with the expectation for every key and index; returns the number of reads. */
  c.check = (slot, tag, indexes = [0, 1, 2, 3, 4, 5, 6, 7]) => {
    let n = 0;
    for (const key of KEYS) for (const i of (key === KIND || key === PRESET ? [0] : indexes)) {
      const stock = c.prop(key, i), got = c.thunk(key, i);
      assert.equal(got, want(slot, key, stock), `${tag}: key 0x${key.toString(16)}[${i}] (stock ${stock})`);
      n++;
    }
    return n;
  };
  /** Half then full press; returns the arrivals at `pcs` as [pc, d0]. */
  c.shoot = (pcs = []) => {
    if (pcs.length) c.step(`trace:${pcs.map((x) => `0x${x.toString(16)}`).join(',')}`);
    const hits = [];
    for (const t of ['s1', 'wait:800', 's2', 'wait:2500']) hits.push(...(c.step(t).hits ?? []));
    if (pcs.length) c.step('trace:off');
    return hits.filter((h) => h.regs).map((h) => [parseInt(h.regs.pc, 16) >>> 0, parseInt(h.regs.d0, 16) | 0]);
  };
  /** One full press -> the WB block of the capture parameters: [light source, Kelvin, A-B, G-M]. */
  c.press = () => {
    c.step('trace:0x60311040,0x60311058,0x603112b9');     // entries of the WB block writer (auto / preset / custom)
    const hits = [];
    for (const t of ['s1', 'wait:500', 's2', 'wait:2500']) hits.push(...(c.step(t).hits ?? []));
    c.step('trace:off');
    const at = hits.filter((h) => h.regs && parseInt(h.regs.a0, 16) !== 0);
    assert.ok(at.length, `${group}: the press did not reach the WB block writer`);
    const b = parseInt(at.at(-1).regs.a0, 16) >>> 0, x = c.read(b + 3020, 4), y = c.read(b + 24090, 4);
    return [x.readUInt16LE(0), x.readUInt16LE(2), y.readInt16LE(0), y.readInt16LE(2)];
  };
  c.start = () => {
    c.step('wait:3000');
    if (spec) { firstAppEvent(s); c.step('wait:1000'); }
    if (spec && looks) assert.equal(c.read(c.P() + 6, 1)[0], 1, `${group}: LOOKS.BIN not loaded`);
  };
  return c;
}

/** The user's WB: menu value, Kelvin, and the shift of that mode. */
function setWb(c, { wb, kelvin, ab = 0, gm = 0 }) {
  c.set(9, wb);
  if (kelvin) c.set(107, kelvin);
  if (AB_SID[wb]) { c.set(AB_SID[wb], ab); c.set(GM_SID[wb], gm); }
}

const GROUPS = {
  // 1: no looks / v3 / v4 with +11 = 0 -> stock reads; 2: every mode, limits, invalid bytes
  async reads() {
    for (const [name, file] of [['no LOOKS.BIN', null], ['v3 file', 'v3.bin'], ['v4, +11 = 0', 'v4zero.bin']]) {
      const out = [];
      for (const build of ['base', 'lw', 'lwsel']) {
        const c = await open('reads', build, file);
        c.start(); setWb(c, { wb: 6, ab: 4, gm: -3 }); c.set(111, 8);
        if (build === 'lwsel') { c.set(111, 1); c.set(617, 5); out.push(c.press()); c.s.close(); continue; }
        if (build === 'lw') {
          const n = c.check(null, name);
          c.set(111, 1); c.check(null, `${name}, no look`, [0]);
          c.set(111, 8);
          out.push(n);
        }
        c.set(111, 1); out.push(c.press());
        c.s.close();
      }
      assert.deepEqual(out[2], out[0], `${name}: WB block differs from the build without the option`);
      assert.deepEqual(out[3], out[0], `${name}: WB block with the slot selected differs`);
      console.log(`[PASS] 1 ${name}: ${out[1]} reads equal prop_getter; full press WB block ${JSON.stringify(out[2])} = base ${JSON.stringify(out[0])}`);
    }
    const c = await open('reads', 'lw');
    c.start(); setWb(c, { wb: 6, ab: 4, gm: -3 });
    let n = 0;
    for (const slot of ART_SLOT) {
      c.set(111, artV(slot));
      n += c.check(slot, `slot ${slot}`);
      assert.equal(c.state(), slot + 1, `slot ${slot}: state byte`);
    }
    c.set(111, 1); n += c.check(null, 'no look'); assert.equal(c.state(), 0, 'no look: state byte');
    console.log(`[PASS] 2 modes 1..9, Kelvin and shift limits, invalid bytes: ${n} direct calls of wb_get (sp, d2 d3 a2 a3 kept on the answer and the stock path)`);
    // lw_set called directly: registers, result and state byte
    c.set(111, artV(5)); c.check(5, 'arm', [0]);
    const cur = c.get(9);
    const note = (sid, v) => {
      const got = c.call(c.lwSet, { d0: sid, d1: v >>> 0, d2: v >>> 0, d3: v >>> 0, a2: sid, a3: 0x456789ab }, [0, 4]);
      assert.equal(got, c.call(0x602c91fb, { d0: sid }, [0, 4]), `lw_set(${sid}): d0 differs from the stock call`);
    };
    note(9, cur); assert.equal(c.state(), 6, 'equal value set the bit');
    note(40, 1); assert.equal(c.state(), 6, 'other sid changed the state');
    note(111, 1); assert.equal(c.state(), 6, 'look sid');
    note(9, cur === 6 ? 8 : 6); assert.equal(c.state(), 6 | 0x40, 'changed WB did not set the bit');
    c.check(null, 'changed by hand', [0]);
    c.s.close();
    console.log('[PASS] lw_set direct: sp, d2 d3 a2 a3 kept on the look, WB-equal, WB-different and other-sid paths');
  },

  // 3: the main proof
  async press() {
    const user = { wb: 0, ab: -1, gm: 1 };
    const cases = [0, 2, 3, 5, 6, 8, 11, 13, 15, 16, 30];
    // the lab holds one machine per process: all hand-set runs first (build without the option), then the look runs
    const handOf = (slot) => {
      const m = modeOf(slot), look = LOOKS[slot];
      return m === 1 ? { wb: user.wb, ab: clamp7(look.ab), gm: clamp7(look.gm) }
        : { wb: HAND[m], kelvin: look.kelvin, ab: clamp7(look.ab ?? 0), gm: clamp7(look.gm ?? 0) };
    };
    const b = await open('press', 'base'); b.start(); setWb(b, user); b.set(111, 1);
    const own = b.press();
    console.log(`       user's WB (Auto, A-B -1, G-M 1), no option: ${JSON.stringify(own)}`);
    const ref = {};
    for (const slot of cases) { setWb(b, handOf(slot)); ref[slot] = b.press(); }
    setWb(b, { wb: 8, ab: -7, gm: 7 }); ref.over = b.press();
    b.s.close();
    const l = await open('press', 'lwsel'); l.start(); setWb(l, user); l.set(111, 1);
    l.set(617, 1); l.thunk(KIND);   // see another look first: the hand-set writes above counted as a change under look 0
    for (const slot of cases) {
      l.set(617, slot); assert.equal(l.get(617), slot);
      const got = l.press(), name = String(LOOKS[slot].mode).padEnd(12);
      assert.deepEqual(got, ref[slot], `slot ${slot} ${name}: WB block differs from the hand-set run`);
      assert.equal(l.state(), slot + 1, `slot ${slot}: state`);
      console.log(`[PASS] 3 ${name} [light, K, A-B, G-M] look ${JSON.stringify(got)} = by hand ${JSON.stringify(ref[slot])}`);
    }
    // shift only over a preset of the user's
    setWb(l, { wb: 8, ab: 2, gm: 2 }); l.set(617, 0);
    const got = l.press();
    assert.deepEqual(got, ref.over, 'shift only over Shade');
    console.log(`[PASS] 3 shift over Shade  look ${JSON.stringify(got)} = by hand ${JSON.stringify(ref.over)}`);
    assert.equal(l.get(9), 8); assert.equal(l.get(96), 2);
    l.s.close();
    // unchanged build, a real ART capture with a look: the answers at the capture's own reads
    const a = await open('press', 'lw'); a.start(); setWb(a, user); a.set(111, artV(30));
    const h = a.shoot([0x602b8512, 0x602b8842]);
    const at = (pc) => h.filter((x) => x[0] === pc).map((x) => x[1]);
    assert.ok(at(0x602b8512).length && at(0x602b8842).length, `ART capture did not reach the reads: ${JSON.stringify(h)}`);
    assert.ok(at(0x602b8512).every((v) => v === 3) && at(0x602b8842).every((v) => v === 3200), JSON.stringify(h));
    console.log(`[PASS] 3 unchanged build, ART look custom 3200 over Auto: capture reads kind ${at(0x602b8512).join(',')} and Kelvin ${at(0x602b8842).join(',')}`);
    a.s.close();
  },

  // 4: no setting changes; 7: P+254
  async settings() {
    const snaps = {};
    for (const build of ['base', 'lw']) {
      const c = await open('settings', build);
      c.start(); setWb(c, { wb: 6, ab: 2, gm: -2 }); c.set(107, 4400);
      const sids = readMysetSids(c.s, WB_SIDS);
      const before = snapshotSettings(c.s, sids);
      for (const v of [artV(5), artV(30), artV(0), artV(2), 1]) { c.set(111, v); c.shoot(); }
      const after = snapshotSettings(c.s, sids);
      const d = diffSettings(before, after);
      assert.deepEqual(d.changed.filter((x) => WB_SIDS.includes(x.sid)), [], `${build}: a WB setting changed`);
      c.set(111, artV(5)); c.shoot();
      c.step('restart'); c.step('wait:3000'); firstAppEvent(c.s); c.step('wait:1000');
      const again = snapshotSettings(c.s, sids);
      snaps[build] = { sids, after, again, d };
      c.s.close();
    }
    for (const k of ['after', 'again']) assert.deepEqual(diffSettings(snaps.base[k], snaps.lw[k]).changed, [], `${k}: differs from the build without the option`);
    console.log(`[PASS] 4 ${snaps.lw.sids.length} sids: 5 looks picked and left: no WB sid changed (changed: ${snaps.lw.d.changed.map((x) => x.sid).join(' ') || 'none'}); every sid equals the build without the option, also after a restart (both reload their stored settings)`);
    if (process.env.LOOK_ISO === '1') return;            // look ISO itself writes P+254: the probe needs a build without both
    // write probe: a build without the option keeps a pattern in P+254
    const c = await open('settings', 'base');
    c.start();
    const at = c.P() + 254;
    for (const pat of [0xa5, 0x5a]) {
      c.step(`write:0x${at.toString(16)}=${pat.toString(16)}`);
      for (const v of [artV(5), artV(30), 1]) { c.set(111, v); c.shoot(); }
      for (const t of ['play', 'wait:600', 'info', 'wait:300', 'play', 'wait:500', 'menu', 'down', 'right', 'wait:300', 'menu', 'menu', 'wait:300',
        'ok', 'main_dial:+2', 'ok', 'rec', 'wait:2000', 'rec', 'wait:1500']) c.step(t);
      for (const d of [3, 4, 0, 8]) { c.step(`switch:mode_dial=${d}`); c.step('wait:1500'); }
      assert.equal(c.read(at, 1)[0], pat, 'P+254 was written by other code');
    }
    c.s.close();
    console.log(`[PASS] 7 P+254 keeps 0xa5 / 0x5a through presses, looks, playback, menu, panel, a movie and dial turns (build without the option)`);
  },

  // 5: a change by hand; 6: dial positions, Next / Prev Look, Color Creator
  async ui() {
    const c = await open('ui', 'lw');
    c.start(); setWb(c, { wb: 6 });
    const reArm = (slot) => { c.set(111, artV(0)); c.check(0, 're-arm: other look', [0]); c.set(111, artV(slot)); c.check(slot, 're-arm: back', [0]); assert.equal(c.state(), slot + 1); };
    const hand = (how, steps) => {
      c.set(111, artV(5)); c.check(5, how, [0]);
      const before = c.get(9);
      for (const t of steps) c.step(t);
      assert.notEqual(c.get(9), before, `${how}: WB did not change (still ${before})`);
      assert.equal(c.state(), 6 | 0x40, `${how}: bit not set`);
      c.check(null, how, [0]);
      for (const t of ['s1', 'wait:500', 's1', 'wait:500']) c.step(t);
      c.check(null, `${how}, two half-presses`, [0]);
      const now = c.get(9);
      reArm(5);
      console.log(`[PASS] 5 ${how}: WB ${before} -> ${now} by hand, reads stock, two half-presses keep it, another look and back re-arms`);
    };
    hand('live control popup', ['ok', 'wait:600', 'right', 'wait:600', 'ok', 'wait:600']);
    setWb(c, { wb: 6 }); reArm(5);
    hand('panel dial', ['ok', 'wait:300', 'main_dial:+1', 'main_dial:-1', 'right', 'main_dial:+1', 'wait:300', 'ok', 'wait:500']);
    setWb(c, { wb: 6 }); reArm(5);
    // a negative shift written twice must not set the bit the second time
    c.set(94, -3); assert.equal(c.state(), 6 | 0x40, 'shift change sets the bit');
    reArm(5); c.set(94, -3); c.set(9, c.get(9)); c.set(107, c.get(107)); assert.equal(c.state(), 6, 'a repeated write set the bit');
    console.log('[PASS] 5 a shift change sets the bit; writing the same WB, Kelvin and negative shift again does not');

    // Next / Prev Look: what feature_btn_fn does (ca_set_setting, variation first, then sid 111)
    const ca = (sid, v) => c.call(0x60ccc1f5, { d0: sid, d1: v }, [0xa0, 20]);
    c.check(5, 'before Next', [0]);
    for (const slot of [6, 8, 6, 5]) { ca(111, artV(slot)); c.step('wait:300'); c.check(slot, `Next/Prev -> ${slot}`, [0]); }
    ca(363, 2); ca(111, artV(0)); c.step('wait:300'); c.check(1, 'variation II', [0]); ca(363, 1); ca(111, artV(0)); c.step('wait:300'); c.check(0, 'variation I', [0]);
    console.log('[PASS] 6 Next / Prev Look and ART variation through ca_set_setting (the route of btn_fn; no button was assigned)');

    c.set(111, 1);
    const rows = [];
    for (const d of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      c.step(`switch:mode_dial=${d}`); c.step('wait:2000'); c.step('s1'); c.step('wait:500');
      const pm = c.prop(0x9481), wb = WB_SIDS.map((x) => c.get(x));
      // ART dial: the variation is the first, so the slot is the one of that filter
      const slot = pm >= 100 && pm <= 109 ? ART_SLOT[pm - 100] : pm >= 119 && pm <= 124 ? ART_SLOT[pm - 109] : null;
      assert.notEqual(pm, 9, 'unexpected Color Creator');
      c.check(slot, `dial ${d} pm ${pm}`, [0]);
      assert.deepEqual(WB_SIDS.map((x) => c.get(x)), wb, `dial ${d}: a WB setting changed by reading`);
      rows.push(`${d}:${pm}${slot === null ? '' : `/s${slot}`}`);
    }
    console.log(`[PASS] 6 dial positions 0..8 (position:picture mode/slot) ${rows.join(' ')}; ART looks in P/A/S/M are checked under 2`);

    for (const t of ['s1', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu']) c.step(t);
    assert.equal(c.prop(0x9481), 9, 'not in Color Creator');
    for (const slot of [5, 30, 1, 16]) { c.set(617, slot); assert.equal(c.get(617), slot); c.check(slot, `Color Creator hue ${slot}`, [0]); }
    console.log('[PASS] 6 Color Creator: the hue picks the look (slots 5, 30, 1, 16)');
    c.s.close();
  },

  // 6: recall a MySet whose WB differs, on the full build (MySet 1 on Delete, the recipe of test_em10iv_emu.mjs part 10)
  async myset() {
    // one session per case (argument): a second recall in the same om-emu session does nothing
    const [how, saved, now] = process.env.MYSET_CASE === '2' ? ['another look', 5, 0] : ['same look', 5, 5];
    const c = await open('myset', 'full');
    c.start();
    const bank = () => [c.get(111), c.get(9)];
    c.call(0x6005ea20, { d0: 0xecc2, d1: 5, a0: 0, a1: 3470 }, [0xf0, 40]); assert.equal(c.get(572), 3470);
    c.step('write:0x60ccb23d=ca');                       // om-emu only: the key-state read it lacks
    const save = () => { for (const slot of [1, 5]) { c.call(0x602c3338, { d0: slot }, [0x40, 8]); c.step('wait:500'); } };
    const recall = () => { for (const t of ['delete:down', 'wait:600', 'delete:up', 'wait:3000']) c.step(t); };
    {
      c.set(111, artV(saved)); setWb(c, { wb: 8 }); save();
      c.set(111, artV(now)); setWb(c, { wb: 6 }); c.set(111, artV(3)); c.check(3, how, [0]); c.set(111, artV(now)); c.check(now, `${how}: armed`, [0]);
      assert.deepEqual(bank(), [artV(now), 6]);
      recall();
      assert.deepEqual(bank(), [artV(saved), 8], `${how}: the recall did not restore look and WB`);
      const st = c.state();
      c.check(st & 0x40 ? null : saved, `after recall, ${how}`, [0]);
      console.log(`[PASS] 6 MySet recall, ${how}: look sid ${artV(now)} -> ${artV(saved)}, WB 6 -> 8, state 0x${st.toString(16)} (${st & 0x40 ? "the MySet's WB is used" : "the look's WB is used"})`);
    }
    c.s.close();
    if (!process.env.MYSET_CASE) {
      const r = spawnSync('node', [HERE, '--group', 'myset'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, MYSET_CASE: '2' } });
      assert.equal(r.status, 0, r.stderr.slice(-2000));
      process.stdout.write(r.stdout);
    }
  },

  // full build: start with strict on and secReady, a press under a look, self-test
  async full() {
    fs.writeFileSync(f('empty'), '');
    const c = await open('full', 'full', 'wb.bin', { put: [['EM10MOD/SELFTEST.TXT', f('empty')]], opts: { strict: 'on', secReady: true } });
    c.step('wait:3000'); c.step('s1'); c.step('wait:1000');
    setWb(c, { wb: 6 }); c.set(111, artV(30));
    const h = c.shoot([0x602b8512, 0x602b8842]);
    const block = [...new Set(h.map((x) => `${x[0].toString(16)}=${x[1]}`))];
    assert.deepEqual(block.sort(), ['602b8512=3', '602b8842=3200'], 'full build: custom 3200 K look at the capture reads');
    c.check(30, 'full build', [0]);
    c.step(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
    const res = fs.readFileSync(f('selftest.txt'), 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
    const sum = c.s.close();
    assert.match(res, /fail 0+$/, `self-test: ${res}`);
    assert.deepEqual(sum.strict?.findings ?? [], [], `strict findings ${JSON.stringify(sum.strict?.findings).slice(0, 900)}`);
    assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
    // om-emu lists code that runs before READY is set at boot; the build without the option has such findings too. The only
    // additions allowed are our own Section 2 hook sites running (their code is in Section 1, copied before Section 2).
    const b = await open('full', 'fullbase', 'wb.bin', { opts: { strict: 'on', secReady: true } });
    b.step('wait:3000'); b.step('s1'); b.step('wait:1000'); setWb(b, { wb: 6 }); b.set(111, artV(30)); b.shoot();
    const id = (x) => `${x.class} ${x.site} ${x.addr ?? ''}`;
    const known = new Set((b.s.close().patch_audit?.sec_ready?.findings ?? []).map(id));
    const ours = new Set(c.spec.edits.filter((e) => e.why.startsWith('feature_look_wb:') && e.why.includes(' -> ')).map((e) => Number(e.addr)));
    const extra = (sum.patch_audit?.sec_ready?.findings ?? []).filter((x) => !known.has(id(x)));
    assert.deepEqual(extra.filter((x) => !(x.class === 'unready-run' && x.section === 2 && ours.has(Number(x.site)))), [], 'new load-order finding');
    console.log(`       secReady: ${known.size} findings without the option; added: ${extra.map((x) => x.site).join(' ') || 'none'} (our sites run at boot)`);
    console.log(`[PASS] full build: strict on + secReady, ART capture reads ${block.join(' ')}, self-test ${res}`);
  },
};

const args = process.argv.slice(2);
if (args[0] === '--group') { await GROUPS[args[1]](); process.exit(0); }
prepare();
const todo = args.length ? args : Object.keys(GROUPS);
const results = [];
let next = 0;
await Promise.all([0, 1, 2].map(async () => {
  while (next < todo.length) {
    const g = todo[next++];
    let out = '';
    const code = await new Promise((ok) => {
      const p = spawn('node', [HERE, '--group', g], { cwd: ROOT });
      p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
      p.on('exit', ok);
    });
    console.log(`== ${g} ==\n${code === 0 ? out : out.slice(-2500)}`);
    results.push([g, code]);
  }
}));
const bad = results.filter(([, c]) => c !== 0).map(([g]) => g);
console.log(bad.length ? `verify_look_wb_emu: FAIL (${bad.join(' ')})` : 'verify_look_wb_emu: PASS (emulator-only)');
process.exit(bad.length ? 1 : 0);
