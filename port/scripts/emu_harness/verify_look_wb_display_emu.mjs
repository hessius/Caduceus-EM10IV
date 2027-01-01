#!/usr/bin/env node
/**
 * --look-wb display verifier (port/docs/v0.5.4_look_wb_display.md). emulator-only.
 *
 * Builds: lw (target look_wb), base (without feature_look_wb), today (lw minus the display edits), full / fullbase
 * (v0.5.3 options + sec1_ext2, with / without look_wb). Frames are compared by om-emu's frame hash.
 * usage: verify_look_wb_display_emu.mjs [group ...]     (every group runs by itself)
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
const TMP = path.join(ROOT, 'tmp/look_wb_display');
const f = (x) => path.join(TMP, x);
const KEYS = [0x8121, 0x8131, 0x8f22, 0x84f9, 0x9679];
const WB_SIDS = [9, 10, 107, 1473, 39, 132, 91, 92, 93, 94, 95, 96, 212, 213, 144, 574, 576, 133, 134, 135, 136, 137, 138, 214, 215, 145, 575, 577];
// look slot -> look; SEL = the sid 111 value that selects the slot in P/A/S/M
const LOOKS = { 0: { mode: 'sunny', ab: 3, gm: -2 }, 2: { mode: 'custom', kelvin: 3200 }, 3: { mode: 'auto', ab: 2, gm: -1 }, 6: { mode: 'shift', ab: 4, gm: 4 } };
const SUNNY = 8, CUSTOM = 9, AUTOLOOK = 10, SHIFT = 12, NONE = 11, NATURAL = 1;
const PLAIN = [[9, 0], [107, 5400], [39, 0], [132, 0], [91, 0], [133, 0], [94, 0], [136, 0]];   // the user's own WB: Auto
const HAND = { [SUNNY]: [[9, 6], [94, 3], [136, -2]], [CUSTOM]: [[9, 9], [107, 3200]], [SHIFT]: [[91, 4], [133, 4]], [NONE]: [] };

function sh(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stderr.slice(-3000) + r.stdout.slice(-1500));
  return r.stdout;
}
const lock = (name) => f(`${name}.json`);

function prepare() {
  fs.mkdirSync(TMP, { recursive: true });
  sh('python3', ['-c', `
import sys, json
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness']
import build_em10iv as B, test_sec1_ext2 as T, make_looks_bin as m
out = sys.argv[1]; looks = json.loads(sys.argv[2])
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']
lw = B.TARGETS['look_wb']
full = lambda x: B.build_modules(cfg, dec, T.V053 + ['feature_sec1_ext2'] + x, film_entry='both', layout='v2', version='0.5.3')[0]
specs = {'lw': B.build_dev_modules(cfg, dec, lw, film_entry='both')[0],
         'base': B.build_dev_modules(cfg, dec, [x for x in lw if x != 'feature_look_wb'], film_entry='both')[0],
         'full': full(['feature_look_wb']), 'fullbase': full([])}
opt = ['feature_play', 'feature_look_curves', 'feature_look_iso']      # every v0.5.4 option
specs['all'] = full(['feature_look_wb'] + opt); specs['allbase'] = full(opt)
today = json.loads(json.dumps(specs['lw']))
today['edits'] = [e for e in today['edits'] if 'display' not in e['why'].split('->')[0] or 'display object' in e['why']]
today['edits'] = [e for e in today['edits'] if 'One Touch' not in e['why']]
assert len(specs['lw']['edits']) - len(today['edits']) == 37
specs['today'] = today
for k, v in specs.items(): open(f'{out}/{k}.json', 'w').write(json.dumps(v))
rec = lambda i: {'name': f'L{i}', 'flags': 3, 'slot_mask': 3, **({'wb': looks[str(i)]} if str(i) in looks else {})}
open(f'{out}/wb.bin', 'wb').write(m.build_looks_bin([rec(i) for i in range(32)]))
`, TMP, JSON.stringify(LOOKS)]);
}

let cardNo = 0;
async function open(group, build, opts = {}, put = []) {
  const card = f(`${group}-${cardNo++}.card`);
  sh('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, f('wb.bin'), 'EM10MOD/LOOKS.BIN']);
  for (const [dos, file] of put) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, file, dos]);
  const spec = JSON.parse(fs.readFileSync(lock(build)));
  const s = await openSession({ model: 'E140', patch: [lock(build)], card, say: () => {}, ...opts });
  const c = { s, spec, last: null };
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
  c.P = () => 0xa1b00000 + 128 * c.read(0x622ca682, 2).readUInt16LE(0);
  c.state = () => c.read(c.P() + 254, 1)[0];
  const target = (what) => { for (const e of spec.edits) { const m = /-> (0x[0-9a-f]+)/.exec(e.why); if (m && e.why.startsWith(`feature_look_wb: ${what}`)) return Number(m[1]); } throw new Error(`no ${what} hook`); };
  c.sym = target;
  c.prop = (key, i = 0) => c.call(0x6005e96f, { d0: key, d1: i, a0: 0 }, [0xc0, 12]);
  c.wbGet = (key, i = 0) => c.call(target('WB kind'), { d0: key, d1: i, a0: 0, d2: 0x12345678, d3: 0x23456789, a2: 0x3456789a, a3: 0x456789ab }, [0xc0, 12]);
  /** The pipeline reads the user's own settings. */
  c.pipelineStock = (tag) => { for (const k of KEYS) for (let i = 0; i < (k < 0x8400 || k === 0x8f22 ? 1 : 8); i++) assert.equal(c.wbGet(k, i), c.prop(k, i), `${group}: ${tag}: wb_get 0x${k.toString(16)}[${i}]`); };
  /** Run steps; BACK = leave every screen, SCP = put the super control panel up once (menu setting), SHOW = no-op. */
  c.do = (steps) => {
    for (const t of typeof steps === 'string' ? steps.split(' ') : steps) {
      if (t === 'BACK') { for (let i = 0; i < 7; i++) { c.last = c.st('wait:100'); if (/CA_REQ_DISP/.test(c.last.gui ?? '')) break; c.st('menu'); } }
      else if (t === 'SCP') { c.do('menu left down down down down right down down right ok down right down ok'); c.do('BACK'); }
      else c.last = c.st(t);
    }
    return c.last;
  };
  c.frame = () => c.last.frame;
  c.start = () => { c.st('wait:1500'); firstAppEvent(s); c.st('wait:500'); };
  /** User's WB `own`, then select the look; the by-hand bit is cleared (writing `own` is not a change by hand). */
  c.arm = (look, own = []) => {
    c.do('BACK'); c.set(111, NATURAL); c.st('wait:100');
    for (const [k, v] of [...PLAIN, ...own]) c.set(k, v);
    c.set(111, look === NATURAL ? NONE : NATURAL); c.do('s1 wait:300'); c.set(111, look); c.do('s1 wait:500');
  };
  return c;
}

const MENU_ROW = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', ...Array(7).fill('down'), 'wait:200'];
/** One walk over every screen that shows WB; the frame after each entry is recorded. */
const SCREENS = [['live view', 'wait:500'], ['popup', 'ok wait:300'], ['popup INFO', 'info wait:300'], ['popup OK', 'ok wait:500'],
  ['panel', 'SCP ok up right down wait:300'], ['WB picker', 'ok wait:300'], ['panel again', 'ok wait:500'],
  ['A-B/K cell', 'ok wait:200 right wait:200'], ['shift picker', 'ok wait:300'], ['panel 2', 'ok wait:500'],
  ['G-M cell', 'ok wait:200 right wait:200'], ['panel 3', 'menu wait:300'], ['live view 2', 'BACK wait:300'],
  ['menu row', [...MENU_ROW, 'ok', 'down', 'wait:200']], ['menu picker', 'ok wait:300'], ['menu shift page', 'right wait:300'],
  ['menu back', 'menu wait:200'], ['menu OK', 'ok wait:200'], ['live view 3', 'BACK wait:400'],
  ['viewfinder', 'eye wait:400'], ['VF INFO 1', 'info wait:400'], ['VF INFO 2', 'info wait:400'], ['VF INFO 3', 'info wait:300']];
const walk = (c) => Object.fromEntries(SCREENS.map(([name, steps]) => { c.do(steps); return [name, c.frame()]; }));
const NOT_COMPARED = ['menu shift page'];

/** Look on screen with the user's WB on Auto (lw) = the same WB set by hand (base, same look, no --look-wb). */
async function frames(group, look) {
  const run = async (build, own) => {
    const c = await open(group, build); c.start(); c.arm(look, own);
    const sids = readMysetSids(c.s, WB_SIDS), before = snapshotSettings(c.s, sids);
    const out = walk(c), r = { out, state: c.state(), diff: diffSettings(before, snapshotSettings(c.s, sids)).changed.map((x) => x.sid), n: sids.length };
    c.s.close(); return r;
  };
  return { hand: await run('base', HAND[look]), stock: await run('base', []), disp: await run('lw', []), today: await run('today', []) };
}

function compareFrames(group, r, label) {
  const names = SCREENS.map(([n]) => n);
  const bad = names.filter((n) => !NOT_COMPARED.includes(n) && r.disp.out[n] !== r.hand.out[n]);
  const visible = names.filter((n) => r.hand.out[n] !== r.stock.out[n]);
  const gain = names.filter((n) => r.disp.out[n] !== r.today.out[n]);
  console.log(`       ${label}: ${names.length - NOT_COMPARED.length} screens; differ from hand-set: ${bad.join(', ') || 'none'}; WB visible on ${visible.length}: ${visible.join(', ')}; differ from today's build on ${gain.length}`);
  assert.deepEqual(bad, [], `${group}: frames differ from the hand-set run`);
  assert.ok(visible.length && gain.length, `${group}: the look's WB is not visible on any screen`);
  console.log(`[PASS] a ${label}: frames equal the same WB set by hand`);
}

const PANEL = 'SCP ok up right down wait:300';
const CELL = 'ok up right down wait:300';          // open the panel on its WB cell (SCP already set up)

/**
 * A change under a look (lw, own WB Auto) = the same keys on the build without --look-wb with the look's WB set by hand:
 * same frames and same settings in use. And under lw: stored once, bit 6 set, the pipeline reads the user's values.
 */
async function edit(group, name, look, { scp, pre, act }, check) {
  const run = async (build, own) => {
    const c = await open(group, build); c.start(); c.arm(look, own);
    if (scp) c.do('SCP');
    c.do(pre);
    if (build === 'lw') assert.equal(c.state() & 0x40, 0, `${name}: bit 6 set before the change`);
    c.st('trace:0x602c0b58,0x602c13ac:stack=4');
    const writes = [];
    for (const t of act.split(' ')) for (const h of c.do(t).hits ?? []) {
      const set = (parseInt(h.regs.pc, 16) >>> 0) === 0x602c0b58;
      const sid = parseInt(set ? h.regs.a2 : h.regs.d0, 16) & 0xffff;
      if (WB_SIDS.includes(sid)) writes.push(set ? `set ${sid}=${(parseInt(h.regs.d3, 16) << 16) >> 16}` : `step/set entry ${sid}`);
    }
    c.st('trace:off');
    const r = { writes, after: c.frame(), val: Object.fromEntries([9, 107, 39, 132].map((s) => [s, c.get(s)])) };
    if (build === 'lw') {
      r.state = c.state();
      assert.equal(r.state & 0x40, 0x40, `${name}: bit 6 not set (state 0x${r.state.toString(16)}, writes ${writes.join('; ')})`);
      c.pipelineStock(name);
    }
    c.do('BACK wait:500'); r.lv = c.frame();
    c.s.close(); return r;
  };
  const lw = await run('lw', []), hand = await run('base', HAND[look]);
  check(lw.val);
  assert.deepEqual(lw.val, hand.val, `${name}: values differ from the same keys with the WB set by hand`);
  assert.deepEqual([lw.after, lw.lv], [hand.after, hand.lv], `${name}: screen after the change / live view differ from the hand-set run`);
  const v = lw.val;
  console.log(`[PASS] c ${name}: wb ${v[9]}, K ${v[107]}, shift in use ${v[39]}/${v[132]}, state 0x${lw.state.toString(16)}; wb_get = user's; screens and values = same keys by hand; writes: ${lw.writes.join('; ') || '(none traced)'}`);
  return lw.writes;
}

const GROUPS = {
  // builder: wrong stock bytes or call target at any display site refuses
  async builder() {
    console.log(sh('python3', ['-c', `
import sys, importlib.util, struct
sys.path[:0] = ['port/scripts']
import build_em10iv as B
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']; base = int(cfg['stock']['main_base'], 16)
spec = importlib.util.spec_from_file_location('p', 'port/patches/feature_look_wb/patch.py'); p = importlib.util.module_from_spec(spec); spec.loader.exec_module(p)
class A: start = 0x60211000
h = {'selected_modules': {'feature_sec1_ext', 'feature_sd_loader', 'feature_caduceus'}, 'reloc1': A()}
sites = p.MGR_SITES + p.MGRQ_SITES + (p.ONETOUCH_SITE,)
n = 0
for at in sites:
    for off in (0, 1, 5):                       # opcode, call target, frame
        d = bytearray(dec); d[at - base + off] ^= 1
        try: p.build(cfg, bytes(d), h)
        except RuntimeError as e: assert f'{at:#x}' in str(e), e; n += 1
        else: raise SystemExit(f'no refusal for {at:#x}+{off}')
print(f'[PASS] builder: {len(sites)} display sites, {n} changed-byte cases all refused')
`]).trim());
  },

  async 'a-preset'() { const r = await frames('a-preset', SUNNY); compareFrames('a-preset', r, 'Sunny 3/-2'); },
  async 'a-kelvin'() { const r = await frames('a-kelvin', CUSTOM); compareFrames('a-kelvin', r, 'Custom 3200 K'); },
  async 'a-shift'() { const r = await frames('a-shift', SHIFT); compareFrames('a-shift', r, 'shift only 4/4'); },

  // e: a look without WB = the build without --look-wb
  async none() {
    for (const own of [[], [[9, 6], [94, 2]]]) {
      const run = async (build) => { const c = await open('none', build); c.start(); c.arm(NONE, own); const out = walk(c); c.s.close(); return out; };
      const base = await run('base'), lw = await run('lw');
      assert.deepEqual(lw, base, 'look without WB: frames differ from the build without --look-wb');
      console.log(`[PASS] e look without WB, own ${own.length ? 'Sunny 2/0' : 'Auto'}: all ${SCREENS.length} frames equal the build without --look-wb`);
    }
  },

  // b: open and close, OK without a change: no setting changes but those that also change without the option
  async sids() {
    const walks = {
      'panel, popup, pickers (OK)': ['ok wait:300 info wait:300 ok wait:500', PANEL + ' ok wait:300 ok wait:500 ok wait:200 right wait:200 ok wait:300 ok wait:500 BACK wait:300'],
      'Custom Menu picker, OK': [[...MENU_ROW, 'ok', 'down'], 'ok wait:300 ok wait:200 BACK wait:300'],
      'Custom Menu picker, MENU': [[...MENU_ROW, 'ok', 'down'], 'ok wait:300 menu wait:200 BACK wait:300'],
      'menu shift page, MENU': [[...MENU_ROW, 'ok', 'down'], 'ok wait:300 right wait:300 menu wait:200 menu wait:200 BACK wait:300'],
      'menu shift page, OK': [[...MENU_ROW, 'ok', 'down'], 'ok wait:300 right wait:300 ok wait:300 ok wait:300 BACK wait:300'],
    };
    for (const look of [SUNNY, CUSTOM]) for (const [name, steps] of Object.entries(walks)) {
      const got = {};
      for (const build of ['base', 'lw']) {
        const c = await open('sids', build); c.start(); c.arm(look);
        const sids = readMysetSids(c.s, WB_SIDS), before = snapshotSettings(c.s, sids);
        for (const s of steps) c.do(s);
        got[build] = { n: sids.length, d: diffSettings(before, snapshotSettings(c.s, sids)).changed.map((x) => x.sid), state: c.state() };
        c.s.close();
      }
      const line = `${look === SUNNY ? 'Sunny' : 'Custom'} ${name}: ${got.lw.n} sids, changed ${got.lw.d.join(' ') || 'none'} (without the option ${got.base.d.join(' ') || 'none'}), state 0x${got.lw.state.toString(16)}`;
      assert.deepEqual(got.lw.d, got.base.d, line);
      assert.deepEqual(got.lw.d.filter((s) => s !== 28 && s !== 1466), [], line);
      assert.equal(got.lw.state & 0x40, 0, line);
      console.log(`[PASS] b ${line}`);
    }
  },

  // full build with every v0.5.4 option: strict on, secReady, self-test
  async full() {
    fs.writeFileSync(f('empty'), '');
    const strict = { strict: 'on', secReady: true };
    const drive = async (build, put = []) => {
      const c = await open('full', build, strict, put); c.st('wait:3000'); c.st('s1'); c.st('wait:1000');
      c.arm(SUNNY); c.do(PANEL + ' sub_dial:+1 wait:300'); const got = [c.get(9), c.state()];
      c.do('BACK ok wait:300 ok wait:500 s2 wait:2500');
      return { c, got };
    };
    const { c, got } = await drive('all', [['EM10MOD/SELFTEST.TXT', f('empty')]]);
    c.st(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
    const res = fs.readFileSync(f('selftest.txt'), 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
    const sum = c.s.close();
    assert.match(res, /fail 0+$/, `self-test: ${res}`);
    assert.deepEqual(sum.strict?.findings ?? [], [], `strict findings ${JSON.stringify(sum.strict?.findings).slice(0, 900)}`);
    assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
    const b = (await drive('allbase')).c.s.close();
    const id = (x) => `${x.class} ${x.site} ${x.addr ?? ''}`;
    const known = new Set((b.patch_audit?.sec_ready?.findings ?? []).map(id));
    const ours = new Set(c.spec.edits.filter((e) => e.why.startsWith('feature_look_wb:') && e.why.includes(' -> ')).map((e) => Number(e.addr)));
    const extra = (sum.patch_audit?.sec_ready?.findings ?? []).filter((x) => !known.has(id(x)));
    console.log(`       secReady: ${known.size} findings without look WB; added: ${extra.map((x) => `${x.class} sec ${x.section} ${x.site}`).join(', ') || 'none'}`);
    assert.deepEqual(extra.filter((x) => !(x.class === 'unready-run' && x.section === 2 && ours.has(Number(x.site)))), [], 'new load-order finding');
    console.log(`[PASS] full build (all v0.5.4 options): strict on + secReady, panel dial under a look: wb ${got[0]} state 0x${got[1].toString(16)}, self-test ${res}`);
  },

  // c
  async 'c-popup'() {
    await edit('c-popup', 'popup, one step', SUNNY, { pre: 'ok wait:600', act: 'right wait:600 ok wait:600' }, (v) => assert.ok(v[9] !== 6 && v[9] !== 0, `wb ${v[9]}`));
    await edit('c-popup', 'popup, one step left', SUNNY, { pre: 'ok wait:600', act: 'left wait:600 ok wait:600' }, (v) => assert.ok(v[9] !== 6, `wb ${v[9]}`));
  },
  async 'c-dial'() {
    // today's build shows the bug: sid 9 changes, bit 6 stays clear
    const t = await open('c-dial', 'today'); t.start(); t.arm(SUNNY); t.do(PANEL + ' sub_dial:+1 wait:300');
    assert.ok(t.get(9) !== 6 && !(t.state() & 0x40), `today's build: wb ${t.get(9)} state 0x${t.state().toString(16)}`);
    console.log(`       today's build, WB cell dial +1: sid 9 = ${t.get(9)}, state 0x${t.state().toString(16)} (bit 6 clear: the bug)`);
    t.s.close();
    await edit('c-dial', 'panel dial +1 from Sunny', SUNNY, { scp: true, pre: CELL, act: 'sub_dial:+1 wait:300' }, (v) => assert.equal(v[9], 0));     // = the user's own
    await edit('c-dial', 'panel dial -1 from Sunny', SUNNY, { scp: true, pre: CELL, act: 'sub_dial:-1 wait:300' }, (v) => assert.equal(v[9], 8));
  },
  async 'c-kelvin'() {
    await edit('c-kelvin', 'Kelvin cell dial from 3200', CUSTOM, { scp: true, pre: CELL + ' right wait:200', act: 'sub_dial:+1 wait:300' },
      (v) => { assert.equal(v[9], 9); assert.ok([3100, 3300].includes(v[107]), `K ${v[107]}`); });
  },
  async 'c-shift'() {
    await edit('c-shift', 'A-B cell dial from 3', SUNNY, { scp: true, pre: CELL + ' right wait:200', act: 'sub_dial:+1 wait:300' },
      (v) => { assert.equal(v[9], 6); assert.ok([2, 4].includes(v[39]), `A-B ${v[39]}`); assert.equal(v[132], -2, 'G-M keeps the look value'); });
  },
  async 'c-equal'() {
    await edit('c-equal', 'WB picker, one left = own Auto', SUNNY, { scp: true, pre: CELL + ' ok wait:300', act: 'left wait:200 ok wait:300' }, (v) => assert.equal(v[9], 0));
    await edit('c-equal', 'Custom Menu picker, pick own Auto', SUNNY, { pre: [...MENU_ROW, 'ok', 'down', 'ok'].join(' '), act: 'up wait:200 ok wait:300' }, (v) => assert.equal(v[9], 0));
  },

  // d
  async 'd-look'() {
    // Next / Prev Look (ca_set_setting) with live view and with the panel open, then the mode dial
    const seq = async (build, own) => {
      const c = await open('d-look', build); c.start(); const out = []; info = [];
      for (const screen of ['wait:300', PANEL]) {
        c.arm(NONE); c.do(screen);
        for (const look of [SUNNY, CUSTOM, SHIFT, NONE]) {
          if (own) { c.ca(111, NATURAL); for (const [k, v] of [...PLAIN, ...HAND[look]]) c.set(k, v); }
          c.ca(111, look); c.do('wait:600'); out.push(c.frame());
        }
      }
      c.arm(SUNNY, own ? HAND[SUNNY] : []);
      for (const d of [1, 2, 3, 4, 5, 0]) { c.do(`switch:mode_dial=${d} wait:2000 BACK s1 wait:500`);
        if (own && c.prop(0x9481) === 100) { for (const [k, v] of HAND[SUNNY]) c.set(k, v); c.do('wait:600'); }   // each dial position has its own stored WB
        out.push(c.frame()); info.push(`${d}: pm ${c.prop(0x9481)} sid111 ${c.get(111)} wb ${c.get(9)}${own ? '' : ` state 0x${c.state().toString(16)}`}`); }
      c.s.close(); return out;
    };
    let info;
    const lw = await seq('lw', false), li = info, hand = await seq('base', true), hi = info, stock = await seq('base', false), si = info;
    console.log(`       dial lw [${li.join(', ')}]\n       dial hand [${hi.join(', ')}]\n       dial own  [${si.join(', ')}]`);
    const names = ['lv', 'panel'].flatMap((s) => ['Sunny', 'Custom', 'shift', 'none'].map((l) => `${s} ${l}`)).concat([1, 2, 3, 4, 5, 0].map((d) => `dial ${d}`));
    const bad = names.filter((_, i) => lw[i] !== hand[i]);
    console.log(`       equal to the run with own WB and no look WB: ${names.filter((_, i) => lw[i] === stock[i]).join(', ') || 'none'}`);
    console.log(`       ${names.length} frames, differ from hand-set: ${bad.join(', ') || 'none'}; distinct frames ${new Set(lw).size}`);
    assert.deepEqual(bad, [], 'redraw differs');
    console.log(`[PASS] d Next / Prev Look (ca_set_setting; no button assigned) and the mode dial redraw as hand-set`);
  },
  async 'd-cc'() {
    const run = async (build, own) => {
      const c = await open('d-cc', build); c.start(); c.arm(NATURAL);
      c.do('s1 menu ok down ok down down down down down down ok menu BACK wait:500');
      assert.equal(c.prop(0x9481), 9, 'not in Color Creator');
      c.set(617, 1); c.do('s1 wait:300'); for (const [k, v] of [...PLAIN, ...own]) c.set(k, v);
      c.set(617, 0); c.do('s1 wait:500'); const out = [c.frame()];
      c.do(PANEL); out.push(c.frame()); c.s.close(); return out;
    };
    const lw = await run('lw', []), hand = await run('base', HAND[SUNNY]), stock = await run('base', []);
    console.log(`       Color Creator [live view, panel]: lw = hand ${lw.map((x, i) => x === hand[i])}, hand differs from own ${hand.map((x, i) => x !== stock[i])}`);
    assert.deepEqual(lw, hand);
    console.log('[PASS] d Color Creator hue 0 (Sunny look): live view and panel equal the hand-set run');
  },
  async 'd-myset'() {
    // full build; one recall per session (a second one does nothing in om-emu)
    const c = await open('d-myset', 'full'); c.start();
    c.call(0x6005ea20, { d0: 0xecc2, d1: 5, a0: 0, a1: 3470 }, [0xf0, 40]); assert.equal(c.get(572), 3470);
    c.st('write:0x60ccb23d=ca');                       // om-emu only: the key-state read it lacks
    c.arm(SUNNY); c.do(PANEL); const shown = c.frame(); c.do('BACK');
    for (const slot of [1, 5]) { c.call(0x602c3338, { d0: slot }, [0x40, 8]); c.st('wait:500'); }
    c.set(9, 8); c.set(94, 0); assert.equal(c.state() & 0x40, 0x40);
    c.do('delete:down wait:600 delete:up wait:3000 BACK s1 wait:500');
    const got = [c.get(111), c.get(9), c.get(94), c.get(136)];
    assert.deepEqual(got, [SUNNY, 0, 0, 0], 'MySet must hold the user\'s own WB, not the look\'s');
    c.do(PANEL);
    console.log(`[PASS] d MySet saved with a look's WB shown, then recalled: look ${got[0]}, WB ${got[1]}, Sunny shift ${got[2]}/${got[3]} (the user's own); state 0x${c.state().toString(16)}; panel ${c.frame() === shown ? 'equals' : 'differs from'} the frame before the save`);
    c.s.close();
  },
  async 'd-dial2'() {
    // the second branch of the panel's dial function (0x60de97f1, setting 170 != 22)
    const rows = [];
    // with sid 170 = 21 both dials move the cursor (sid 294) through that branch and write no WB: same as without the option
    for (const t of ['sub_dial:-1', 'sub_dial:+1', 'main_dial:-1', 'main_dial:+1']) {
      const got = {};
      for (const build of ['base', 'lw']) {
        const b = await open('d-dial2', build); b.start(); b.arm(SUNNY, build === 'base' ? HAND[SUNNY] : []); b.set(170, 21);
        b.do(PANEL); const sids = readMysetSids(b.s, WB_SIDS), before = snapshotSettings(b.s, sids), from = b.get(294);
        b.st('trace:0x60de97f1:stack=4'); const hits = (b.do(t).hits ?? []).length; b.do('wait:500'); b.st('trace:off');
        got[build] = { from, to: b.get(294), hits, changed: diffSettings(before, snapshotSettings(b.s, sids)).changed.map((x) => x.sid), frame: b.frame() };
        if (build === 'lw') assert.equal(b.state() & 0x40, 0);
        b.s.close();
      }
      assert.deepEqual(got.lw, got.base, `${t}: differs from the hand-set run`);
      assert.deepEqual(got.lw.changed.filter((x) => WB_SIDS.includes(x)), [], `${t}: a WB setting was written`);
      rows.push(`${t}: branch hits ${got.lw.hits}, cursor ${got.lw.from} -> ${got.lw.to}, sids changed ${got.lw.changed.join(' ') || 'none'}`);
    }
    for (const r of rows) console.log('       ' + r);
    console.log('[PASS] d second dial branch (sid 170 = 21): cursor only, no WB write, frames = hand-set (0x60de97f1 seen on the sub dial)');
  },
  async 'd-boot'() {
    // start-up with a look selected: shown, nothing written; and the One Touch store (by debug call only)
    const c = await open('d-boot', 'lw'); c.start(); c.arm(SUNNY);
    const sids = readMysetSids(c.s, WB_SIDS), before = snapshotSettings(c.s, sids);
    c.st('restart'); c.do('wait:3000'); firstAppEvent(c.s); c.do('wait:1000 s1 wait:500');
    const lv = c.frame(), d = diffSettings(before, snapshotSettings(c.s, sids)).changed.map((x) => x.sid);
    const sel = c.get(111), state = c.state();
    c.do(PANEL); const panel = c.frame();
    const h = await (async () => { c.s.close(); const b = await open('d-boot', 'base'); b.start(); b.arm(SUNNY, HAND[SUNNY]); b.st('restart'); b.do('wait:3000'); firstAppEvent(b.s); b.do('wait:1000 s1 wait:500'); const a = b.frame(); b.do(PANEL); const p = b.frame(); b.s.close(); return { lv: a, panel: p }; })();
    console.log(`       after restart: look ${sel}, state 0x${state.toString(16)}, sids changed ${d.join(' ') || 'none'}; frames = hand: live view ${lv === h.lv}, panel ${panel === h.panel}`);
    assert.equal(state & 0x40, 0);
    assert.deepEqual(d.filter((s) => WB_SIDS.includes(s)), []); assert.deepEqual({ lv, panel }, h);
    console.log(sel === SUNNY ? '[PASS] d start-up (om-emu restart) with a look selected: shown as hand-set, no WB setting written'
      : `[NOT REACHED] d start-up with a look selected: om-emu's restart drops the look choice (sid 111 = ${sel}); after it no WB sid changed`);
    const t = await open('d-boot', 'lw'); t.start(); t.arm(SUNNY);
    t.call(t.sym('One Touch'), { d0: 9, d1: 13 }, [0xa0, 20]);
    assert.equal(t.get(9), 13); assert.equal(t.state() & 0x40, 0x40);
    console.log(`[PASS] d lu_onetouch by debug call: sid 9 = 13, state 0x${t.state().toString(16)} (the One Touch screen itself was not run)`);
    t.s.close();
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
for (const x of fs.readdirSync(TMP)) if (x.endsWith('.card')) fs.rmSync(f(x));
const bad = results.filter(([, c]) => c !== 0).map(([g]) => g);
console.log(bad.length ? `verify_look_wb_display_emu: FAIL (${bad.join(' ')})` : 'verify_look_wb_display_emu: PASS (emulator-only)');
process.exit(bad.length ? 1 : 0);
