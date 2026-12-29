#!/usr/bin/env node
/**
 * --look-iso verifier (port/docs/v0.5.4_look_iso.md section 6). emulator-only.
 *
 * Builds: iso (target look_iso), base (the same without feature_look_iso), isowb (iso + feature_look_wb),
 * full (v0.5.3 options + sec1_ext2 + look_wb + play + look_curves + look_iso), fullbase (full without look_iso).
 * The `sel` variant of iso changes one byte of li_state (`cmp 9` -> `cmp 2`): the Natural picture mode then picks its
 * look by the hue setting, like Color Creator (as `lwsel` in verify_look_wb_emu). Sites, thunk and state are production.
 * One om-emu run at a time. usage: verify_look_iso_emu.mjs [group ...]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { omEmu } from './om_emu.mjs';
import { openSession, firstAppEvent } from './e140_session.mjs';
import { readMysetSids, snapshotSettings, diffSettings } from './settings_diff.mjs';

const HERE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(HERE), '../../..');
const TMP = path.join(ROOT, 'tmp/look_iso_verify');
const f = (x) => path.join(TMP, x);

const ISO_KEY = 0x810a, SHUTTER_KEY = 0x80da;
const LIST = [0, 1280, 1536, 1621, 1706, 1792, 1877, 1962, 2048, 2133, 2218, 2304, 2389, 2474, 2560, 2645, 2730, 2816, 2901, 2986, 3072, 3157, 3242, 3328];
const SETTER_ISO = { 1: 2, 14: 3200, 23: 25600 };                       // byte -> what a hand writes to sid 6
const EXIF_ISO = { 1: 100, 14: 3200, 23: 25600 };
const ART_SLOT = [0, 2, 3, 5, 6, 8, 11, 13, 15, 16, 18, 20, 22, 25, 28, 30];
const ART_V = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 26, 27, 60, 63];
const artV = (slot) => ART_V[ART_SLOT.indexOf(slot)];
/** byte +15 of the look in a slot: slots 0..22 hold 1..23, slot 23 holds 24, slot 24 holds 255, the rest 0. */
const byteOf = (slot) => (slot <= 22 ? slot + 1 : slot === 23 ? 24 : slot === 24 ? 255 : 0);
const want = (slot, stock) => { const b = slot === null ? 0 : byteOf(slot); return b >= 1 && b <= 23 ? LIST[b] : stock; };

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
out = sys.argv[1]
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']
iso = B.TARGETS['look_iso']
full = T.V053 + ['feature_sec1_ext2', 'feature_look_wb', 'feature_play', 'feature_look_curves']
dev = lambda mods: B.build_dev_modules(cfg, dec, mods, film_entry='both')[0]
big = lambda mods: B.build_modules(cfg, dec, mods, film_entry='both', layout='v2', version='0.5.3')[0]
specs = {'iso': dev(iso), 'base': dev([x for x in iso if x != 'feature_look_iso']), 'isowb': dev(iso + ['feature_look_wb']),
         'full': big(full + ['feature_look_iso']), 'fullbase': big(full)}
sel = json.loads(json.dumps(specs['iso'])); hits = 0
for e in sel['edits']:
    b = bytearray.fromhex(e['new']); i = b.find(bytes.fromhex('fcccf1e80000'))     # mov 0xe8f1,d0 (hue key)
    if e['why'].startswith('feature_look_iso: ISO per') and i >= 4:
        assert b[i-4:i-2] == bytes.fromhex('a009'), b[i-4:i].hex(); b[i-3] = 2; e['new'] = b.hex(); hits += 1
assert hits == 1
specs['sel'] = sel
for k, v in specs.items(): open(f'{out}/{k}.json', 'w').write(json.dumps(v))
plain = [{'name': f'L{i}', 'flags': 3, 'slot_mask': 3} for i in range(32)]
open(f'{out}/v3.bin', 'wb').write(m.build_looks_bin(plain))
open(f'{out}/v4zero.bin', 'wb').write(m.build_looks_bin(plain, force_v4=True))
for bad in (99, 0, '100'):
    try: m.pack_ext_record({'iso': bad}); raise SystemExit(f'make_looks_bin accepted iso {bad!r}')
    except ValueError: pass
vals = m.ISO_VALUES
m.ISO_VALUES = vals + tuple(range(-1, -240, -1))                                       # test only: bytes above 23
value = lambda b: vals[b - 1] if b <= 23 else -(b - 23)
byte = lambda s: s + 1 if s <= 22 else 24 if s == 23 else 255 if s == 24 else 0
looks = [dict(p, iso=value(byte(s))) if byte(s) else p for s, p in enumerate(plain)]
open(f'{out}/iso.bin', 'wb').write(m.build_looks_bin(looks))
open(f'{out}/curves.bin', 'wb').write(m.build_curves_bin([dict(l, rgb={'b': [3, 1, 0, 0, 0]}) for l in looks]))
r = cfg['ram_slots']
json.dump({k: int(str(r[k]), 16) for k in ('p_handle_u16', 'p_base')}, open(f'{out}/meta.json', 'w'))
`, TMP]);
}

let cardNo = 0;
async function open(group, build, looks = 'iso.bin', extra = {}) {
  const card = f(`${group}-${cardNo++}.card`);
  sh('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  if (looks) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, f(looks), 'EM10MOD/LOOKS.BIN']);
  for (const [dos, file] of extra.put ?? []) sh('node', [omEmu('emu/bin/card.mjs'), 'put', card, file, dos]);
  const spec = JSON.parse(fs.readFileSync(f(`${build}.json`)));
  const s = await openSession({ model: 'E140', patch: [f(`${build}.json`)], card, say: () => {}, ...extra.opts });
  const c = { s, spec };
  c.step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${group}: ${t}: ${r.error}`); return r; };
  c.call = (fn, regs, frame) => {
    const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 20000000 });
    assert.ok(r.debug?.ok, `${group}: call 0x${fn.toString(16)} ${JSON.stringify(regs)}: ${JSON.stringify(r.debug ?? r).slice(0, 300)}`);
    return parseInt(r.debug.regs.d0, 16) | 0;
  };
  c.get = (sid) => c.call(0x602bfa6a, { d0: sid }, [0, 4]) & 0xffff;
  c.set = (sid, v) => c.call(0x602bf9fa, { d0: sid, d1: v >>> 0 }, [0xc0, 16]);
  c.prop = (key, i = 0) => c.call(0x6005e96f, { d0: key, d1: i, a0: 0 }, [0xc0, 12]);
  c.stock = () => c.prop(ISO_KEY) & 0xffff;
  c.ae = () => c.call(0x60435ab4, {}, [0, 4]) & 0xffff;
  c.read = (a, n) => Buffer.from(c.step(`read:0x${a.toString(16)}:${n}`).hex, 'hex');
  const sym = (mod, name) => {
    for (const e of spec.edits) { const m = /-> (0x[0-9a-f]+)/.exec(e.why); if (m && e.why.startsWith(`${mod}: ${name}`)) return Number(m[1]); }
    return null;
  };
  c.isoGet = sym('feature_look_iso', 'ISO read');
  /* iso_get itself: the lab's call fails unless sp, d2, d3, a2 and a3 come back as they went in */
  c.thunk = () => c.call(c.isoGet, { d0: ISO_KEY, d1: 0, a0: 0, d2: 0x12345678, d3: 0x23456789, a2: 0x3456789a, a3: 0x456789ab }, [0xc0, 12]) & 0xffff;
  c.P = () => { const m = META(); return m.p_base + 128 * c.read(m.p_handle_u16, 2).readUInt16LE(0); };
  c.state = () => c.read(c.P() + 254, 1)[0];
  c.exif = () => {
    const x = c.step('card-ls').card.filter((y) => /JPG/.test(y.path)).at(-1);
    assert.ok(x, `${group}: no JPEG on the card`);
    c.step(`card-get:${x.path.replaceAll('/', '\\')}=${f(`${group}.JPG`)}`);
    const b = fs.readFileSync(f(`${group}.JPG`)), j = b.indexOf(Buffer.from('27880300', 'hex'));
    assert.ok(j >= 0, 'no EXIF ISO tag');
    return b.readUInt16LE(j + 8);
  };
  /** Full press -> [EXIF ISO, capture parameter +24000]. */
  c.shoot = () => {
    c.step('trace:0x602b6f6c');
    const hits = [];
    for (const t of ['s1', 'wait:600', 's2', 'wait:2500']) hits.push(...(c.step(t).hits ?? []));
    c.step('trace:off');
    const h = hits.filter((x) => x.regs).at(-1);
    assert.ok(h, `${group}: the press did not reach the capture parameters`);
    return [c.exif(), c.read((parseInt(h.regs.d3, 16) >>> 0) + 24000, 2).readUInt16LE(0)];
  };
  c.start = () => {
    c.step('wait:3000'); firstAppEvent(s); c.step('wait:1000');
    if (looks) assert.equal(c.read(c.P() + 6, 1)[0], 1, `${group}: LOOKS.BIN not loaded`);
  };
  c.restart = () => { c.step('restart'); c.step('wait:3000'); firstAppEvent(s); c.step('wait:1000'); };
  return c;
}

const pmSlot = (pm) => (pm >= 100 && pm <= 109 ? ART_SLOT[pm - 100] : pm >= 119 && pm <= 124 ? ART_SLOT[pm - 109] : null);
const same = (c, slot, tag) => { const s = c.stock(); assert.equal(c.thunk(), want(slot, s), `${tag}: iso_get (stock ${s})`); };

const GROUPS = {
  // 3: full press equals the same ISO set by hand
  async press() {
    const ref = {};
    const b = await open('press', 'base'); b.start();
    for (const byte of [1, 14, 23]) { b.set(6, SETTER_ISO[byte]); ref[byte] = b.shoot(); assert.deepEqual(ref[byte], [EXIF_ISO[byte], LIST[byte]], `by hand ${byte}`); }
    b.s.close();
    const c = await open('press', 'sel'); c.start();
    c.set(6, 200); c.set(617, 25);                       // user's ISO first: with the test copy a look is already active
    assert.equal(c.thunk(), LIST[2], 'no look: user ISO');
    for (const byte of [1, 14, 23]) {
      c.set(617, byte - 1);
      const got = c.shoot();
      assert.deepEqual(got, ref[byte], `byte ${byte}: differs from the hand-set run`);
      assert.equal(c.get(6), 200, 'sid 6 changed');
      console.log(`[PASS] 3 byte ${byte}: [EXIF, +24000] look ${JSON.stringify(got)} = by hand ${JSON.stringify(ref[byte])}, sid 6 still 200`);
    }
    c.set(617, 25);
    const none = c.shoot(); assert.deepEqual(none, [200, 1536], 'look without ISO');
    console.log(`[PASS] 3 look without ISO: ${JSON.stringify(none)}, the user's`);
    c.s.close();
  },

  // 8: chained with look WB, one bit each
  async chain() {
    const c = await open('chain', 'isowb'); c.start();
    c.set(9, 6); c.set(6, 1600); c.set(111, artV(0)); c.thunk(); c.set(111, artV(5)); same(c, 5, 'armed');
    assert.equal(c.state(), 6);
    c.set(6, 400); assert.equal(c.state(), 6 | 0x80, 'ISO change: only bit 7'); same(c, null, 'ISO by hand');
    c.set(111, artV(0)); c.thunk(); c.set(111, artV(5)); same(c, 5, 're-armed'); assert.equal(c.state(), 6);
    c.set(9, 8); assert.equal(c.state(), 6 | 0x40, 'WB change: only bit 6'); same(c, 5, 'WB by hand keeps the ISO');
    c.set(6, 800); assert.equal(c.state(), 6 | 0xc0, 'both'); same(c, null, 'both');
    c.s.close();
    console.log('[PASS] 8 look WB + look ISO: ISO change sets only bit 7, WB change only bit 6, both make 0xc0');
  },

  // 4: no setting changes, also after restart
  async settings() {
    const snaps = {};
    for (const build of ['base', 'iso']) {
      const c = await open('settings', build); c.start(); c.set(6, 800);
      const sids = readMysetSids(c.s, [6, 112, 172, 1625]);
      for (const s of [6, 112, 172, 1625]) assert.ok(sids.includes(s), `sid ${s} not in the snapshot list`);
      const before = snapshotSettings(c.s, sids);
      for (const v of [artV(5), artV(22), artV(0), 1]) { c.set(111, v); c.shoot(); }
      const after = snapshotSettings(c.s, sids), d = diffSettings(before, after);
      c.set(111, artV(5)); c.shoot(); c.restart();
      snaps[build] = { sids, after, again: snapshotSettings(c.s, sids), d };
      c.s.close();
    }
    for (const k of ['after', 'again']) assert.deepEqual(diffSettings(snaps.base[k], snaps.iso[k]).changed, [], `${k}: differs from the build without the option`);
    console.log(`[PASS] 4 ${snaps.iso.sids.length} sids (with 6 112 172 1625): picking, shooting and leaving looks changes none against the build without the option, also after a restart (changed in both: ${snaps.iso.d.changed.map((x) => x.sid).join(' ') || 'none'})`);
  },

  // 1: no file / v3 / v4 with +15 = 0; 2: every byte
  async reads() {
    for (const [name, file] of [['no LOOKS.BIN', null], ['v3 file', 'v3.bin'], ['v4, +15 = 0', 'v4zero.bin']]) {
      const out = [];
      for (const build of ['base', 'iso']) {
        const c = await open('reads', build, file); c.start(); c.set(6, 800); c.set(111, artV(5));
        if (build === 'iso') { same(c, null, name); assert.equal(c.ae(), c.stock(), `${name}: 0x60435ab4`); }
        out.push(c.shoot());
        c.s.close();
      }
      assert.deepEqual(out[1], out[0], `${name}: differs from the build without the option`);
      console.log(`[PASS] 1 ${name}: iso_get = prop_getter, press ${JSON.stringify(out[1])} = base`);
    }
    const c = await open('reads', 'sel'); c.start(); c.set(6, 800);
    c.set(617, 25); c.thunk();                             // the write above counted as a change under the start look
    for (let slot = 0; slot <= 25; slot++) {
      c.set(617, slot); assert.equal(c.get(617), slot);
      same(c, slot, `byte ${byteOf(slot)}`);
      assert.equal(c.ae(), want(slot, c.stock()), `byte ${byteOf(slot)}: 0x60435ab4`);
      assert.equal(c.state(), slot + 1);
    }
    c.s.close();
    console.log('[PASS] 2 bytes 1..23 answer the list value at iso_get and 0x60435ab4; 0, 24 and 255 stock; sp d2 d3 a2 a3 kept');
  },

  // 5: by hand; 6: dial positions; 7: Bulb / Time / Comp
  async ui() {
    const c = await open('ui', 'iso'); c.start(); c.set(6, 1600); c.set(111, artV(5)); same(c, 5, 'armed');
    const before = c.get(6);
    for (const t of ['up', 'wait:600', 'right', 'wait:300', 'ok', 'wait:600']) c.step(t);
    const now = c.get(6);
    assert.notEqual(now, before, 'quick control did not change ISO');
    assert.equal(c.state(), 6 | 0x80, 'bit 7 not set'); same(c, null, 'by hand');
    for (const t of ['s1', 'wait:300', 's1', 'wait:300']) c.step(t);
    same(c, null, 'two half presses'); assert.equal(c.state(), 6 | 0x80);
    c.set(111, artV(0)); same(c, 0, 'other look'); c.set(111, artV(5)); same(c, 5, 'back'); assert.equal(c.state(), 6);
    c.set(6, c.get(6)); assert.equal(c.state(), 6, 'equal write set the bit');
    console.log(`[PASS] 5 quick control ISO ${before} -> ${now}: bit 7, user's ISO, two half presses keep it, another look re-arms, equal write does nothing`);

    c.set(6, 3200); c.set(111, artV(0)); c.thunk(); c.set(111, artV(5)); same(c, 5, 're-armed for the dial'); const rows = [];
    for (const d of [7, 6, 5, 4, 3, 2, 1, 0, 8]) {
      c.step(`switch:mode_dial=${d}`); c.step('wait:2000'); c.step('s1'); c.step('wait:500');
      const mode = c.get(108), slot = pmSlot(c.prop(0x9481)), on = [3, 4, 5, 6, 70].includes(mode);
      assert.equal(on, [8, 7, 6, 5, 3].includes(d), `dial ${d}: mode ${mode}`);
      if (on) assert.notEqual(slot, null, `dial ${d}: no look active`);
      const user = c.get(6), stock = c.stock();
      assert.equal(c.thunk(), on ? want(slot, stock) : stock, `dial ${d} mode ${mode}`);
      assert.equal(c.get(6), user, 'reading changed sid 6');
      rows.push(`${d}:m${mode}/${on ? 'look' : 'user'}`);
    }
    console.log(`[PASS] 6 dial ${rows.join(' ')}`);

    c.step('switch:mode_dial=5'); c.step('wait:1500'); assert.equal(c.get(108), 6, 'not in M');
    const shutter = () => (c.prop(SHUTTER_KEY) << 16) >> 16;
    for (const user of [3200, 0]) {
      c.set(111, artV(5)); c.set(6, user); c.set(111, artV(0)); c.thunk(); c.set(111, artV(5)); same(c, 5, `M, user ${user}`);
      let n = 0;
      while (shutter() !== -32768 && n < 60) { c.step('main_dial:-1'); c.step('wait:60'); n++; }
      const seen = [];
      for (let i = 0; i < 3; i++) {
        seen.push(shutter()); same(c, null, `M shutter ${shutter()}, user ${user}`); assert.equal(c.ae(), c.stock(), '0x60435ab4 at Bulb/Time/Comp');
        assert.equal(c.state() & 0x80, 0, 'the stock rules set bit 7');
        if (i < 2) { c.step('main_dial:-1'); c.step('wait:200'); }
      }
      assert.deepEqual(seen, [-32768, 32767, -32767], 'Bulb, Time, Comp');
      for (let i = 0; i < n + 2; i++) { c.step('main_dial:+1'); c.step('wait:60'); }
      same(c, 5, `back from Comp, user ${user}`); assert.equal(c.state(), 6);
      console.log(`[PASS] 7 M, user ${user || 'Auto'}: Bulb / Time / Comp stock, bit 7 stays 0, look ISO back afterwards`);
    }
    c.s.close();
  },

  // 6 (table): MySet recall; 9: the save / restore pair; 12: Auto ISO floor; 13: full build
  async myset() {
    // the mode sid after a recall, without and with the option; the look must be used in every mode iso_get answers in
    const modes = {};
    for (const build of ['fullbase', 'full']) {
      const c = await open('myset', build); c.start();
      c.call(0x6005ea20, { d0: 0xecc2, d1: 5, a0: 0, a1: 3470 }, [0xf0, 40]); assert.equal(c.get(572), 3470);
      c.step('write:0x60ccb23d=ca');                       // om-emu only: the key-state read it lacks
      c.set(111, artV(5)); c.set(6, 800);
      for (const slot of [1, 5]) { c.call(0x602c3338, { d0: slot }, [0x40, 8]); c.step('wait:500'); }
      const saved = c.get(108);
      c.set(111, artV(0)); c.set(6, 400); c.set(111, artV(3)); c.set(111, artV(0));
      for (const t of ['delete:down', 'wait:600', 'delete:up', 'wait:3000']) c.step(t);
      assert.deepEqual([c.get(111), c.get(6)], [artV(5), 800], `${build}: recall did not restore look and ISO`);
      modes[build] = [saved, c.get(108)];
      if (build === 'full') {
        const answered = [3, 4, 5, 6, 70].includes(c.get(108));
        same(c, answered && !(c.state() & 0x80) ? 5 : null, 'after recall');
        assert.deepEqual(modes.full, modes.fullbase, 'sid 108 differs from the build without the option');
        console.log(`       sid108 saved -> recalled ${JSON.stringify(modes)}, state 0x${c.state().toString(16)}`);
        assert.equal(c.get(108), 34, 'sid 108 after a recall changed: revisit the open point');
      }
      c.s.close();
    }
    console.log('[OPEN] 10 MySet recall: user ISO restored, but sid 108 = 34 afterwards (also without the option), so the look ISO is NOT used; spec row not met');
  },

  async full() {
    fs.writeFileSync(f('empty'), '');
    const curves = [['EM10MOD/CURVES.BIN', f('curves.bin')]];       // --look-curves is in both full builds
    const c = await open('full', 'full', 'iso.bin', { put: [['EM10MOD/SELFTEST.TXT', f('empty')], ...curves], opts: { strict: 'on', secReady: true } });
    c.step('wait:3000'); c.step('s1'); c.step('wait:1000');
    const slots = () => c.read(c.read(c.P() + 8, 4).readUInt32LE(0) + 64 + 80 * 32, 4).readUInt32LE(0);
    c.set(6, 200); c.set(111, artV(0)); c.thunk(); c.set(111, artV(13));
    c.step('trace:0x602a9a71,0x602a9b27');
    const pair = [];
    const run = (steps) => { for (const t of steps) pair.push(...(c.step(t).hits ?? []).filter((h) => h.regs)); };
    run(['s1', 'wait:600', 's2', 'wait:2500']);
    c.step('trace:off');
    assert.equal(c.exif(), 3200, 'full build: EXIF under a look (byte 14 of slot 13)');
    assert.equal(slots(), 32, 'CURVES.BIN not loaded');
    c.step('trace:0x602a9a71,0x602a9b27');
    run(['rec', 'wait:2000', 'rec', 'wait:1500', 'play', 'wait:800', 'info', 'wait:300', 'play', 'wait:500']);
    c.step('trace:off');
    assert.equal(pair.length, 0, `save / restore pair ran: ${JSON.stringify(pair.slice(0, 3))}`);
    console.log('[PASS] 9 0x602a9a71 / 0x602a9b27 not reached: full press, movie, playback (RAW edit, bracketing, burst, High Res not run)');
    c.step(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
    const res = fs.readFileSync(f('selftest.txt'), 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
    // 12: a look without ISO leaves the user's Auto to the Auto ISO rules (--iso-floor is in the build)
    c.set(6, 0); c.set(111, artV(25)); c.step('s1'); c.step('wait:800');
    const auto = [c.stock(), c.thunk(), c.ae()];
    const sum = c.s.close();
    assert.match(res, /fail 0+$/, `self-test: ${res}`);
    assert.deepEqual(sum.strict?.findings ?? [], [], `strict findings ${JSON.stringify(sum.strict?.findings).slice(0, 900)}`);
    assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
    const b = await open('full', 'fullbase', 'iso.bin', { put: curves, opts: { strict: 'on', secReady: true } });
    b.step('wait:3000'); b.step('s1'); b.step('wait:1000'); b.set(6, 200); b.set(111, artV(13));
    for (const t of ['s1', 'wait:600', 's2', 'wait:2500']) b.step(t);
    b.set(6, 0); b.set(111, artV(25)); b.step('s1'); b.step('wait:800');
    assert.deepEqual(auto, [b.stock(), b.stock(), b.ae()], 'Auto with a look without ISO differs from the build without the option');
    console.log(`[PASS] 12 --iso-floor, user Auto, look without ISO: key, iso_get, 0x60435ab4 ${JSON.stringify(auto)} as without the option`);
    const id = (x) => `${x.class} ${x.site} ${x.addr ?? ''}`;
    const known = new Set((b.s.close().patch_audit?.sec_ready?.findings ?? []).map(id));
    const ours = new Set(c.spec.edits.filter((e) => e.why.startsWith('feature_look_iso:') && e.why.includes(' -> ')).map((e) => Number(e.addr)));
    const extra = (sum.patch_audit?.sec_ready?.findings ?? []).filter((x) => !known.has(id(x)));
    assert.deepEqual(extra.filter((x) => !(x.class === 'unready-run' && x.section === 2 && ours.has(Number(x.site)))), [], 'new load-order finding');
    console.log(`       secReady: ${known.size} findings without the option; added: ${extra.map((x) => x.site).join(' ') || 'none'}`);
    console.log(`[PASS] 13 full build: strict on + secReady, EXIF 3200 under the look, self-test ${res}`);
  },
};

const args = process.argv.slice(2);
if (args[0] === '--group') { await GROUPS[args[1]](); process.exit(0); }
prepare();
const bad = [];
for (const g of args.length ? args : Object.keys(GROUPS)) {          // one om-emu run at a time
  const r = spawnSync('node', [HERE, '--group', g], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  console.log(`== ${g} ==\n${r.status === 0 ? r.stdout : (r.stdout + r.stderr).slice(-1500)}`);
  if (r.status !== 0) bad.push(g);
  for (const x of fs.readdirSync(TMP)) if (/\.(card|JPG)(\.lock)?$/.test(x)) fs.rmSync(f(x));
}
console.log(bad.length ? `verify_look_iso_emu: FAIL (${bad.join(' ')})` : 'verify_look_iso_emu: PASS (emulator-only; open: MySet recall leaves mode 34, see spec section 8)');
process.exit(bad.length ? 1 : 0);
