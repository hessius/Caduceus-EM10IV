#!/usr/bin/env node
/**
 * --look-iso display verifier (port/docs/v0.5.4_look_iso_display.md). emulator-only.
 *
 * Builds: iso (target look_iso), base (without it), both (iso + feature_look_wb), wb (both without look_iso),
 * all / allbase (every v0.5.4 option, with / without look_iso). Frames are compared by om-emu's frame hash.
 * usage: verify_look_iso_display_emu.mjs [group ...]     (every group runs by itself; three om-emu at a time)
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
const TMP = path.join(ROOT, 'tmp/look_iso_display');
const f = (x) => path.join(TMP, x);
const ISO_KEY = 0x810a, STEP = 141;
const EXTRA = [6, 112, 172, 1625, 9, 107, 39, 132, 94, 136];
// look slot -> look. The constants are the sid 111 values that select the slot in P/A/S/M
const LOOKS = { 0: { iso: 1600 }, 2: { iso: 100 }, 3: { iso: 250 }, 6: { iso: 3200, wb: { mode: 'sunny', ab: 3, gm: -2 } }, 8: { iso: 25600 } };
const L1600 = 8, LOW = 9, L250 = 10, NONE = 11, WBISO = 12, L25600 = 13, NATURAL = 1;
const HAND = { [L1600]: [[6, 1600]], [LOW]: [[6, 2]], [L250]: [[6, 250]], [L25600]: [[6, 25600]], [WBISO]: [[6, 3200], [9, 6], [94, 3], [136, -2]], [NONE]: [] };
const WB_PLAIN = [[9, 0], [107, 5400], [39, 0], [132, 0], [91, 0], [133, 0], [94, 0], [136, 0]];

function sh(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stderr.slice(-3000) + r.stdout.slice(-1500));
  return r.stdout;
}

function prepare() {
  fs.mkdirSync(TMP, { recursive: true });
  sh('python3', ['-c', `
import sys, json
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness']
import build_em10iv as B, test_sec1_ext2 as T, make_looks_bin as m
out = sys.argv[1]; looks = json.loads(sys.argv[2])
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']
iso = B.TARGETS['look_iso']; base = [x for x in iso if x != 'feature_look_iso']
dev = lambda mods: B.build_dev_modules(cfg, dec, mods, film_entry='both')[0]
full = T.V053 + ['feature_sec1_ext2', 'feature_look_wb', 'feature_play', 'feature_look_curves']
big = lambda mods: B.build_modules(cfg, dec, mods, film_entry='both', layout='v2', version='0.5.3')[0]
specs = {'iso': dev(iso), 'base': dev(base), 'both': dev(iso + ['feature_look_wb']), 'wb': dev(base + ['feature_look_wb']),
         'all': big(full + ['feature_look_iso']), 'allbase': big(full)}
for k, v in specs.items():
    at = [e['addr'] for e in v['edits']]; assert len(at) == len(set(at)), f'{k}: a site has two owners'
    open(f'{out}/{k}.json', 'w').write(json.dumps(v))
open(f'{out}/looks.bin', 'wb').write(m.build_looks_bin([{'name': f'L{i}', 'flags': 3, 'slot_mask': 3, **looks.get(str(i), {})} for i in range(32)]))
`, TMP, JSON.stringify(LOOKS)]);
}

let cardNo = 0;
async function open(group, build, opts = {}, put = []) {
  const card = f(`${group}-${process.pid}-${cardNo++}.card`);
  sh('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, f('looks.bin'), 'EM10MOD/LOOKS.BIN']);
  for (const [dos, file] of put) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, file, dos]);
  const spec = JSON.parse(fs.readFileSync(f(`${build}.json`)));
  const s = await openSession({ model: 'E140', patch: [f(`${build}.json`)], card, say: () => {}, ...opts });
  const c = { s, spec, last: null, look: /iso|both|^all$/.test(build) };
  c.st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${group}: ${t}: ${r.error}`); return r; };
  c.call = (fn, regs, frame) => {
    const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 20000000 });
    assert.ok(r.debug?.ok, `${group}: call 0x${fn.toString(16)} ${JSON.stringify(regs)}: ${JSON.stringify(r.debug ?? r).slice(0, 300)}`);
    return parseInt(r.debug.regs.d0, 16) | 0;
  };
  c.get = (sid) => (c.call(0x602bfa6a, { d0: sid }, [0, 4]) << 16) >> 16;
  c.set = (sid, v) => c.call(0x602bf9fa, { d0: sid, d1: v >>> 0 }, [0xc0, 16]);
  c.ca = (sid, v) => c.call(0x60ccc1f5, { d0: sid, d1: v }, [0xa0, 20]);      // ca_set_setting: btn_fn's route
  c.read = (a, n) => Buffer.from(c.st(`read:0x${a.toString(16)}:${n}`).hex, 'hex');
  c.state = () => c.read(0xa1b00000 + 128 * c.read(0x622ca682, 2).readUInt16LE(0) + 254, 1)[0];
  c.prop = (key, i = 0) => c.call(0x6005e96f, { d0: key, d1: i, a0: 0 }, [0xc0, 12]);
  const hook = spec.edits.map((e) => /^feature_look_iso: ISO read -> (0x[0-9a-f]+)/.exec(e.why)).find(Boolean);
  /** The exposure code's ISO: the look's, or the user's. */
  c.used = () => (hook ? c.call(Number(hook[1]), { d0: ISO_KEY, d1: 0, a0: 0 }, [0xc0, 12]) : c.prop(ISO_KEY)) & 0xffff;
  /** BACK = leave every screen, SCP = put the super control panel up once (menu setting), ISOCELL = open the panel on its ISO cell. */
  c.do = (steps) => {
    for (const t of typeof steps === 'string' ? steps.split(' ') : steps) {
      if (t === 'BACK') { for (let i = 0; i < 7; i++) { c.last = c.st('wait:100'); if (/CA_REQ_DISP/.test(c.last.gui ?? '')) break; c.st('menu'); } }
      else if (t === 'SCP') { c.do('menu left down down down down right down down right ok down right down ok'); c.do('BACK'); }
      else if (t === 'ISOCELL') { c.do('ok up right down left wait:300'); for (const k of 'left left left up left left left left left down left left left'.split(' ')) { if (c.get(294) === 6) break; c.do(`${k} wait:100`); } c.do('wait:200'); assert.equal(c.get(294), 6, 'panel cursor is not on ISO'); }
      else c.last = c.st(t);
    }
    return c.last;
  };
  c.frame = () => c.last.frame;
  c.start = () => { c.st('wait:1500'); firstAppEvent(s); c.st('wait:500'); };
  /** User's ISO `iso` and WB, then select the look; the by-hand bits are cleared. */
  c.arm = (look, iso, own = []) => {
    c.do('BACK'); c.set(111, NATURAL); c.st('wait:100');
    for (const [k, v] of [...WB_PLAIN, [6, iso], ...own]) c.set(k, v);
    c.set(111, look === NATURAL ? NONE : NATURAL); c.do('s1 wait:300'); c.set(111, look); c.do('s1 wait:500');
    if (c.look) assert.equal(c.state() & 0xc0, 0, 'a by-hand bit is set after choosing the look');
  };
  return c;
}

const SCREENS = [['live view', 'wait:500'], ['popup', 'ok wait:300'], ['popup on ISO', 'POPISO'], ['popup INFO', 'info wait:300'], ['popup closed', 'ok wait:500'],
  ['ISO key', 'up wait:300'], ['ISO key OK', 'ok wait:500'], ['ISO key 2', 'up wait:300'], ['ISO key MENU', 'menu wait:500'], ['live view 1', 'BACK wait:300'],
  ['panel', 'SCP ISOCELL'], ['ISO picker', 'ok wait:300'], ['ISO picker INFO', 'info wait:300'], ['panel again', 'info wait:200 ok wait:500'],
  ['live view 2', 'BACK wait:400'], ['viewfinder', 'eye wait:400'], ['VF INFO 1', 'info wait:400'], ['VF INFO 2', 'info wait:400'],
  ['VF INFO 3', 'info wait:300'], ['live view 3', 'eye wait:400'], ['playback', 'play wait:500'], ['playback INFO', 'info wait:300'], ['live view 4', 'play wait:500']];
const MENU = [['menu', 'menu wait:200'], ['Custom Menu', 'left down down down down wait:200'], ['Exp/ISO page', 'right down down down ok wait:200'], ['menu closed', 'BACK wait:400']];
/** Put the popup's cursor on ISO: from WB (sid 9) one down, else search. */
function popIso(c) { for (const t of ['down', 'down', 'down', 'up', 'up', 'up', 'up', 'up', 'up', 'up']) { if (c.get(294) === 6) break; c.do(`${t} wait:80`); } c.do('wait:200'); }
const walk = (c, screens) => Object.fromEntries(screens.map(([name, steps]) => {
  if (steps === 'POPISO') popIso(c); else c.do(steps);
  if (/^live view/.test(name)) return [name, steady(c)];
  return [name, c.frame()];
}));

/** Parts of some live views blink (Comp, AP, the meter in M): the frames seen at least twice in 14 looks at the screen. */
function steady(c, looks = 14, least = 2) { const n = {}; for (let i = 0; i < looks; i++) { c.do('wait:170'); n[c.frame()] = (n[c.frame()] ?? 0) + 1; } return Object.keys(n).filter((k) => n[k] >= least).sort().join('+'); }

async function shown(group, build, handBuild, look, own, screens, pre = '') {
  const run = async (b, iso, wb) => {
    const c = await open(group, b); c.start(); if (pre) c.do(pre); c.arm(look, iso, wb);
    if (b === build) assert.equal(c.get(6), own, 'own ISO');
    const out = walk(c, screens), r = { out, iso: c.get(6), mode: c.get(24) };
    c.s.close(); return r;
  };
  const wb = HAND[look].filter(([k]) => k !== 6);
  const disp = await run(build, own, []), hand = await run(handBuild, HAND[look][0][1], wb), stock = await run(handBuild, own, []);
  const names = screens.map(([n]) => n);
  const bad = names.filter((n) => disp.out[n] !== hand.out[n]), vis = names.filter((n) => hand.out[n] !== stock.out[n]);
  const line = `mode ${disp.mode}, own ${own || 'Auto'}, look ${JSON.stringify(Object.fromEntries(HAND[look]))}: ${names.length} screens; differ from hand-set: ${bad.join(', ') || 'none'}; visible on ${vis.length}: ${vis.join(', ')}`;
  assert.deepEqual(bad, [], line); assert.ok(vis.length, line);
  assert.equal(disp.iso, own, `${line}: sid 6 changed`);
  console.log(`[PASS] ${build} ${line}`);
}

const DIAL_M = 'switch:mode_dial=5 wait:2000 BACK';

/** Keys under a look = the same keys with the look's ISO set by hand; stored once, bit 7 set, the exposure code reads the user's ISO. */
async function edit(group, name, look, own, { build = 'iso', handBuild = 'base', pre, act, step1 = false, scp = false, dial = false }, check) {
  const run = async (b, iso, wb) => {
    const c = await open(group, b); c.start(); c.arm(look, iso, wb);
    if (step1) c.set(STEP, 1);
    if (scp) c.do('SCP');
    if (dial) c.set(535, 1);
    for (const p of pre.split(' ')) p === 'POPISO' ? popIso(c) : c.do(p);
    if (c.look) assert.equal(c.state() & 0xc0, 0, `${name}: a by-hand bit before the change`);
    const before = c.get(6);
    const seq = act.split('|').map((a) => { c.do(a); return [c.get(6), c.frame()]; });
    const r = { before, seq, s1625: c.get(1625), wb: [9, 39, 132].map((x) => c.get(x)) };
    if (c.look) { r.state = c.state(); assert.equal(r.state & 0x80, 0x80, `${name}: bit 7 not set, iso ${seq.map((x) => x[0])}`); assert.equal(c.used(), c.prop(ISO_KEY) & 0xffff, `${name}: the exposure code does not use the user's ISO`); }
    c.do('BACK wait:500'); r.lv = c.frame(); c.s.close(); return r;
  };
  const wb = HAND[look].filter(([k]) => k !== 6);
  const a = await run(build, own, []), h = await run(handBuild, HAND[look][0][1], wb);
  const line = `${name}: own ${own || 'Auto'}, shown ${HAND[look][0][1]} -> ${a.seq.map((x) => x[0]).join(' -> ')} (by hand ${h.seq.map((x) => x[0]).join(' -> ')}), state 0x${a.state.toString(16)}, 1625 ${a.s1625}/${h.s1625}`;
  assert.equal(a.before, own, `${line}: opening the screen wrote the setting`);
  check?.(a.seq.map((x) => x[0]), line);
  assert.deepEqual(a.seq.map((x) => x[0]), h.seq.map((x) => x[0]), line);
  assert.equal(a.s1625, h.s1625, line);
  if (!step1) { assert.deepEqual([a.seq.map((x) => x[1]), a.lv], [h.seq.map((x) => x[1]), h.lv], `${line}: frames`); }
  assert.deepEqual(a.wb, build === 'both' ? [0, 0, 0] : h.wb, `${line}: WB`);
  console.log(`[PASS] ${build} ${line}`);
}

const GROUPS = {
  async builder() {
    console.log(sh('python3', ['-c', `
import sys, importlib.util
sys.path[:0] = ['port/scripts']
import build_em10iv as B
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']; base = int(cfg['stock']['main_base'], 16)
def load(n):
    s = importlib.util.spec_from_file_location(n, f'port/patches/{n}/patch.py'); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
p = load('feature_look_iso')
class A: start = 0x60211000
h = {'selected_modules': {'feature_sec1_ext', 'feature_sd_loader', 'feature_caduceus'}, 'reloc1': A(), 'load_module': load}
n = 0
for at, offs in [(a, (0, 1, 5)) for a in p.MGR_SITES + p.ISAUTO_SITES + p.CASTEP_SITES] + [(p.GUI_ISO_LIST + 16, (0,))]:
    for off in offs:
        d = bytearray(dec); d[at - base + off] ^= 1
        try: p.build(cfg, bytes(d), h)
        except RuntimeError as e: assert f'{at:#x}' in str(e) or 'ISO list' in str(e), e; n += 1
        else: raise SystemExit(f'no refusal for {at:#x}+{off}')
w = load('feature_look_wb')
print(f'[PASS] builder: {len(p.MGR_SITES + p.ISAUTO_SITES + p.CASTEP_SITES)} display sites ({len(set(p.MGR_SITES) & set(w.MGR_SITES))} shared with look WB), {n} changed-byte cases all refused')
`]).trim());
  },
  async 'show-p'() { await shown('show-p', 'iso', 'base', L1600, 0, SCREENS); await shown('show-p', 'iso', 'base', L1600, 200, MENU.concat([['ISO key', 'up wait:300']])); },
  async 'show-low'() { await shown('show-low', 'iso', 'base', LOW, 200, SCREENS); },
  async 'show-m'() { await shown('show-m', 'iso', 'base', L250, 200, SCREENS, DIAL_M); await shown('show-m', 'iso', 'base', L1600, 0, SCREENS, DIAL_M); },
  async 'show-both'() { await shown('show-both', 'both', 'base', WBISO, 0, SCREENS); },

  // no ISO in the look, or a mode where it does not apply: the build without the option
  async none() {
    for (const [build, hb] of [['iso', 'base'], ['both', 'wb']]) for (const iso of [0, 800]) {
      const run = async (b) => { const c = await open('none', b); c.start(); c.arm(NONE, iso); const out = walk(c, SCREENS); c.s.close(); return out; };
      assert.deepEqual(await run(build), await run(hb), `${build}: look without ISO, own ${iso}`);
      console.log(`[PASS] ${build} look without ISO, own ${iso || 'Auto'}: ${SCREENS.length} frames equal the build without --look-iso`);
    }
  },
  async modes() {
    const run = async (b) => {
      const c = await open('modes', b), out = []; c.start(); c.do(DIAL_M); c.arm(L1600, 400);
      const shutter = () => (c.prop(0x80da) << 16) >> 16; let n = 0;
      while (shutter() !== -32768 && n++ < 60) c.do('main_dial:-1 wait:60');
      for (const name of ['Bulb', 'Time', 'Comp']) {
        c.do('wait:500'); out.push([name, shutter(), name === 'Comp' ? steady(c, 45, 1) : steady(c)]);
        if (name === 'Comp') { c.st('trace:0x60e22cd3:stack=30'); out.push(['Comp ISO read', [...new Set((c.do('wait:900').hits ?? []).map((h) => parseInt(h.stack[27], 16)))].join()]); c.st('trace:off'); } c.do('ok wait:300'); out.push([`${name} popup`, c.frame()]);
        c.do('BACK up wait:300'); out.push([`${name} ISO key`, c.frame()]); c.do('BACK'); if (c.look) assert.equal(c.state() & 0x80, 0, name);
        c.do('main_dial:-1 wait:300');
      }
      for (const d of [4, 2, 1, 0]) { c.do(`switch:mode_dial=${d} wait:2000 BACK s1 wait:500`); out.push([`dial ${d}`, c.get(24), steady(c)]); c.do('ok wait:300'); out.push([`dial ${d} popup`, c.frame()]); c.do('BACK'); }
      c.s.close(); return out;
    };
    const a = await run('iso'), b = await run('base');
    // Comp has several blinking parts, so rare frames turn up in one run only: at least three shared frames, and the ISO read is checked by value
    const comp = [a[6][2], b[6][2]].map((x) => x.split('+')), common = comp[0].filter((x) => comp[1].includes(x)).length;
    assert.ok(common >= 3, `Comp: ${comp.map((x) => x.length)} frames, ${common} shared`);
    const diff = a.filter((x, i) => i !== 6 && String(x) !== String(b[i])).map((x) => `${x[0]} ${x.length > 2 ? x[1] : ''}`);
    assert.deepEqual(diff, [], `differ: ${diff.join(', ')}; shutter ${[a[0][1], a[3][1], a[6][1]]} / ${[b[0][1], b[3][1], b[6][1]]}`); assert.deepEqual([a[0][1], a[3][1], a[6][1]], [-32768, 32767, -32767]);
    assert.equal(a[7][1], '400');
    console.log(`[PASS] iso Bulb, Time, Comp and dial 4 (Video), 2, 1, 0 with a look on: ${a.length - 2} frames equal the build without --look-iso (the user's ISO); Comp live view: ${common} shared of ${comp[0].length} / ${comp[1].length} blinking frames, ISO read ${a[7][1]}`);
  },

  async sids() {
    const walks = { 'ISO key (OK, MENU), popup': 'up wait:300 ok wait:300 up wait:300 menu wait:300 BACK ok wait:300 POPISO ok wait:300 BACK', 'panel, ISO cell, picker (OK, MENU)': 'SCP ISOCELL ok wait:300 ok wait:300 BACK ISOCELL ok wait:300 menu wait:300 BACK',
      'menus': ['menu wait:200 left', ...Array(5).fill('down wait:80'), 'BACK menu left down down down down right down down down ok', ...Array(30).fill('down'), 'BACK'].join(' '), 'viewfinder, playback, half press': 'eye wait:300 info wait:300 info wait:300 eye wait:300 play wait:300 play wait:300 s1 wait:300' };
    for (const [name, steps] of Object.entries(walks)) {
      const got = {};
      for (const b of ['base', 'both']) {
        const c = await open('sids', b); c.start(); c.arm(WBISO, 200);
        const sids = readMysetSids(c.s, EXTRA), before = snapshotSettings(c.s, sids);
        for (const s of steps.split(' ')) s === 'POPISO' ? popIso(c) : c.do(s);
        got[b] = { n: sids.length, d: diffSettings(before, snapshotSettings(c.s, sids)).changed.map((x) => x.sid) };
        if (b === 'both') assert.equal(c.state() & 0xc0, 0, `${name}: by-hand bit set`);
        c.s.close();
      }
      const line = `${name}: ${got.both.n} sids, changed ${got.both.d.join(' ') || 'none'} (without the options ${got.base.d.join(' ') || 'none'})`;
      assert.deepEqual(got.both.d, got.base.d, line); assert.deepEqual(got.both.d.filter((s) => EXTRA.includes(s)), [], line);
      console.log(`[PASS] both ${line}`);
    }
  },

  async 'edit-key'() {
    await edit('edit-key', 'ISO key, one right', L1600, 0, { pre: 'up wait:300', act: 'right wait:300|right wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 2000, l));
    await edit('edit-key', 'ISO key, one left', L1600, 200, { pre: 'up wait:300', act: 'left wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 1250, l));
    await edit('edit-key', 'ISO key, right = own', L1600, 2000, { pre: 'up wait:300', act: 'right wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 2000, l));
  },
  async 'edit-popup'() {
    await edit('edit-popup', 'popup, right', L1600, 0, { pre: 'ok wait:300 POPISO', act: 'right wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 2000, l));
    await edit('edit-popup', 'popup dial, left = own', L1600, 1250, { pre: 'ok wait:300 POPISO', act: 'left wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 1250, l));
    await edit('edit-popup', 'panel picker, left', L1600, 0, { scp: true, pre: 'ISOCELL ok wait:300', act: 'left wait:300|ok wait:300' }, (v, l) => assert.equal(v[0], 1250, l));
  },
  async 'edit-dial'() {
    for (const [t, own] of [['sub_dial:+1', 0], ['sub_dial:-1', 0], ['sub_dial:+1', 1250], ['sub_dial:-1', 2000]])
      await edit('edit-dial', `panel dial ${t}`, L1600, own, { scp: true, pre: 'ISOCELL', act: `${t} wait:300|${t} wait:300` }, (v, l) => assert.ok([1250, 2000].includes(v[0]), l));
  },
  // setting 535 = 1: the sub dial changes ISO straight from live view (camera-application step functions)
  async 'edit-lv'() {
    for (const [t, own] of [['sub_dial:+1', 0], ['sub_dial:-1', 0], ['sub_dial:+1', 2000]])
      for (const [build, look] of [['iso', L1600], ['both', WBISO]]) await edit('edit-lv', `live view dial ${t}`, look, own, { build, dial: true, pre: 'wait:300', act: `${t} wait:300|${t} wait:300` }, (v, l) => assert.ok(v[0] !== HAND[look][0][1], l));
  },
  async 'edit-ends'() {
    for (const [look, n] of [[L25600, '25600'], [LOW, 'LOW']]) for (const t of ['sub_dial:+1', 'sub_dial:-1'])
      await edit('edit-ends', `panel dial ${t} from ${n}`, look, 800, { scp: true, pre: 'ISOCELL', act: `${t} wait:300` });
  },
  async 'edit-both'() {
    await edit('edit-both', 'ISO key, right', WBISO, 0, { build: 'both', handBuild: 'base', pre: 'up wait:300', act: 'right wait:300|ok wait:300' });
    await edit('edit-both', 'panel dial', WBISO, 0, { build: 'both', handBuild: 'base', scp: true, pre: 'ISOCELL', act: 'sub_dial:+1 wait:300' });
    const c = await open('edit-both', 'both'); c.start(); c.arm(WBISO, 200); c.do('SCP ok up right down wait:300 sub_dial:+1 wait:300');
    assert.deepEqual([c.state() & 0xc0, c.get(6), c.used()], [0x40, 200, 2560]); console.log(`[PASS] both WB cell dial: WB by hand only, own ISO 200, the look's 3200 still used, wb ${c.get(9)}`); c.s.close();
  },
  // ISO step 1 EV (sid 141 = 1) with a look value that is not in that list
  async step() {
    const c = await open('step', 'iso'); c.start(); c.arm(L250, 800); c.set(STEP, 1); c.do('wait:300 s1 wait:300');
    const r = [c.get(6), c.used(), c.state()]; c.do('up wait:300'); const k = [];
    for (const t of ['right', 'right']) { c.do(`${t} wait:300`); k.push(c.get(6)); }
    c.do('BACK'); c.arm(L250, 800); c.do('SCP ISOCELL'); const p = [];
    for (const t of ['sub_dial:-1', 'sub_dial:-1']) { c.do(`${t} wait:300`); p.push(c.get(6)); }
    c.s.close();
    console.log(`       1 EV steps, look 250, own 800: own/used/state ${r}; ISO key right ${k.join(' -> ')}; panel dial -1 ${p.join(' -> ')}`);
    const full = [0, 2, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
    assert.deepEqual(r.slice(0, 2), [800, 1621]); assert.ok([...k, ...p].every((x) => full.includes(x)), 'a value outside the 1 EV list was stored');
    console.log('[PASS] iso 1 EV steps: only values of the 1 EV list are stored');
  },
  async look() {
    const seq = async (b, hand) => {
      const c = await open('look', b), out = [], reads = []; c.start(); c.do('SCP');
      for (const scr of ['wait:300', 'ISOCELL', 'BACK up wait:300']) {
        c.arm(NONE, 200); c.do(scr);
        for (const l of [L1600, LOW, NONE, L25600]) { if (hand) { c.ca(111, NATURAL); c.set(6, HAND[l][0]?.[1] ?? 200); } c.ca(111, l);
          // before any key: what live view and the panel read (om-emu works the exposure out anew only at a key, so frames come after s1)
          c.st('trace:0x60e22cd3,0x60df8a35:stack=30'); const v = new Set();
          for (const h of c.do('wait:900').hits ?? []) v.add(parseInt(h.stack[(parseInt(h.regs.pc, 16) >>> 0) === 0x60e22cd3 ? 27 : 2], 16));
          c.st('trace:off'); reads.push([...v].join('/')); c.do('s1 wait:500'); out.push(c.frame()); }
      }
      c.s.close(); return { out, reads };
    };
    const x = await seq('iso', false), y = await seq('base', true), a = x.out, h = y.out;
    assert.deepEqual(x.reads, y.reads, 'ISO read by the screen before any key');
    const off = a.map((x, i) => (x === h[i] ? -1 : i)).filter((i) => i >= 0);
    assert.deepEqual(off, [], `frames ${off} of ${a.length} differ`); console.log(`[PASS] iso Next / Prev Look (ca_set_setting) with live view, panel and ISO popup open: ${a.length} frames redraw as hand-set; ISO read by the screen with no key pressed: ${x.reads.join(' ')} (${new Set(a).size} distinct)`);
  },
  async full() {
    fs.writeFileSync(f('empty'), '');
    const drive = async (b, put = []) => {
      const c = await open('full', b, { strict: 'on', secReady: true }, put); c.st('wait:3000'); c.st('s1'); c.st('wait:1000');
      c.arm(WBISO, 0); c.set(1466, 2); c.do('ISOCELL sub_dial:+1 wait:300'); const got = [c.get(6), c.state()];
      c.do('BACK ok wait:300 ok wait:500 s2 wait:2500'); return { c, got };
    };
    const { c, got } = await drive('all', [['EM10MOD/SELFTEST.TXT', f('empty')]]);
    c.st(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
    const res = fs.readFileSync(f('selftest.txt'), 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)', sum = c.s.close();
    assert.match(res, /fail 0+$/, `self-test: ${res}`);
    assert.deepEqual(sum.strict?.findings ?? [], [], `strict findings ${JSON.stringify(sum.strict?.findings).slice(0, 900)}`);
    assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
    assert.ok([2500, 4000].includes(got[0]) && got[1] & 0x80, `panel dial: ${got}`);
    const b = (await drive('allbase')).c.s.close(), id = (x) => `${x.class} ${x.site} ${x.addr ?? ''}`;
    const known = new Set((b.patch_audit?.sec_ready?.findings ?? []).map(id)), extra = (sum.patch_audit?.sec_ready?.findings ?? []).filter((x) => !known.has(id(x)));
    const ours = new Set(c.spec.edits.filter((e) => e.why.startsWith('feature_look_iso:') && e.why.includes(' -> ')).map((e) => Number(e.addr)));
    assert.deepEqual(extra.filter((x) => !(x.class === 'unready-run' && x.section === 2 && ours.has(Number(x.site)))), [], 'new load-order finding');
    console.log(`[PASS] full build (all v0.5.4 options): strict on, no findings; secReady ${known.size} known, added ${extra.map((x) => x.site).join(' ') || 'none'}; panel dial from 3200: ${got[0]}, state 0x${got[1].toString(16)}; self-test ${res}`);
  },
};

const args = process.argv.slice(2);
if (args[0] === '--group') { await GROUPS[args[1]](); process.exit(0); }
prepare();
const todo = args.length ? args : Object.keys(GROUPS), bad = []; let next = 0;
await Promise.all([0, 1, 2].map(async () => {
  while (next < todo.length) {
    const g = todo[next++]; let out = '';
    const code = await new Promise((ok) => {
      const p = spawn('node', [HERE, '--group', g], { cwd: ROOT });
      p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('exit', ok);
    });
    console.log(`== ${g} ==\n${code === 0 ? out : out.slice(-2500)}`); if (code !== 0) bad.push(g);
  }
}));
for (const x of fs.readdirSync(TMP)) if (/\.card(\.lock)?$/.test(x)) fs.rmSync(f(x));
console.log(bad.length ? `verify_look_iso_display_emu: FAIL (${bad.join(' ')})` : 'verify_look_iso_display_emu: PASS (emulator-only)');
process.exit(bad.length ? 1 : 0);
