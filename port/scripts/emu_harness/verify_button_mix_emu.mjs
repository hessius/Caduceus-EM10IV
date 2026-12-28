#!/usr/bin/env node
/**
 * om-emu verifier for feature_btn_fn, feature_lens_corr and feature_screenshot in one build. All results emulator-only.
 *   node port/scripts/emu_harness/verify_button_mix_emu.mjs [case ...]     E140_EDITS: test a given edits.json
 *   BUTTON_MIX_SHOTS=<folder>: keep the menu screenshots there
 * Each module has its own verifier; this one is about what they share: the button lists, their names, and the buttons.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const { openSession } = await import('./e140_session.mjs');
const TMP = process.env.BUTTON_MIX_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-btnmix-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json'), SHOTS = process.env.BUTTON_MIX_SHOTS || TMP;
const LENS = 285, SHOT = 3265, OFF = 3200, IR = 0x7c05, LENS_OFF = 0xa2682cd8, SHOT_WRITTEN = 0x61229e10 + 24, PRIM = 0xa269cbd0;
const DEL = ['delete:down', 'wait:250', 'delete:up', 'wait:400'], SCP = ['shortcut:down', 'wait:250', 'shortcut:up', 'wait:400'];
const h = (x) => `0x${(x >>> 0).toString(16)}`;

const run = (cmd, ...a) => { const r = spawnSync(cmd, a, { cwd: ROOT, encoding: 'utf8', timeout: 600000 }); assert.equal(r.status, 0, `${a.join(' ')}\n${r.stdout}\n${r.stderr}`); };
/* always with a card (the addresses below are of a session with one), with looks on it, and an empty self-test request if asked */
async function open(name, { patch = [EDITS], selftest = false, ...opts } = {}) {
  const card = path.join(TMP, `${name}.bin`), put = (f, to) => run('node', omEmu('emu/bin/card.mjs'), 'put', card, f, to);
  run('node', omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force'); put(path.join(TMP, 'looks/valid_v4.bin'), 'EM10MOD\\LOOKS.BIN');
  if (selftest) { fs.writeFileSync(path.join(TMP, 'empty.txt'), ''); put(path.join(TMP, 'empty.txt'), 'EM10MOD\\SELFTEST.TXT'); }
  opts.card = card;
  const s = await openSession({ model: 'E140', patch, say: () => {}, ...opts });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.do = (...ts) => ts.map((t) => o.ok(t)).at(-1);
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.u32 = (a) => o.read(a, 4).readUInt32LE(0);
  o.get = (sid) => o.ok(`setting:${sid}`).setting.value;
  o.off = () => o.read(LENS_OFF, 1)[0];
  /* the shooting state, at +172 of the object that gets every shooting event (0x60cf1535: a0); its place differs from build to build */
  let ca; const find = () => { o.ok('trace:0x60cf1535'); const q = o.ok('s1'), t = q.hits?.[0]; assert.ok(t, 'no shooting event seen'); ca = parseInt(t.regs.a0, 16); o.do('trace:off', 'wait:500'); };
  o.state = () => { if (!ca) find(); return o.read(ca + 172, 2).readUInt16LE(0); };
  o.busy = () => { const d = o.u32(0x60537b94 + 8 * 4 + 4); assert.equal(o.u32(d + 8), 0xb0000000); o.ok(`write:${h(d + 0x14)}=0000`); };     // pool 4 lies over it
  o.shot = (t) => o.ok(`shot:${path.join(SHOTS, `${name}_${t}.png`)}`);
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:3000'); o.state();
  return o;
}

const CASES = {
  async delete_scp(n) {
    const o = await open(n); o.do(`SET:572=${LENS}`, `SET:573=${LENS}`); assert.deepEqual([o.get(572), o.get(573), o.off()], [LENS, LENS, 0]);
    let want = 0; for (const keys of [DEL, SCP, SCP, DEL, DEL]) { o.do(...keys); want ^= 1; assert.equal(o.off(), want, 'one press, one change'); assert.equal(o.state(), 0x5100, 'stays in live view'); }
    o.do('menu', 'wait:500', ...DEL); assert.equal(o.off(), 1, 'nothing in the menu'); o.do('menu', 'wait:500');
    o.do(`SET:572=${OFF}`, ...DEL); assert.equal(o.off(), 1, 'Off: nothing');
    o.do(`SET:572=${LENS}`, 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500'); assert.equal(o.state(), 0x5300, 'movie standby');
    o.do(`SET:572=${LENS}`, ...DEL); assert.equal(o.off(), 1, 'nothing in movie mode'); o.close();
    return 'Lens Corr. on Delete and SCP: each press changes it once in live view; not in the menu, not in movie mode, not when Off';
  },
  /* the button must keep deleting pictures in playback */
  async playback(n) {
    const run = async (tag, opts, sets) => {
      const o = await open(`${n}_${tag}`, opts); o.do(...sets, 's1', 's2', 'wait:2500', 'play', 'wait:1500');
      const out = [...DEL, 'wait:800', 'menu', 'wait:500', ...SCP].map((k) => `${k} ${o.ok(k).gui} ${o.state()}`); const off = sets.length ? o.off() : 0; o.close(); assert.equal(off, 0, 'corrections stay on'); return out;
    };
    const [a, b] = [await run('stock', { patch: [] }, []), await run('build', {}, [`SET:572=${LENS}`, `SET:573=${LENS}`])];
    assert.deepEqual(b, a); assert.ok(new Set(a).size > 4, 'something happened');
    return 'with Lens Corr. chosen, Delete and SCP do in playback what the stock camera does';
  },
  async mix(n) {
    const o = await open(n); o.do(`SET:572=${IR}`, `SET:573=${LENS}`, `SET:48=${LENS}`, `SET:49=${IR}`, 'wait:300');
    const see = () => [o.get(880), o.off()];
    o.do(...DEL); assert.deepEqual(see(), [1, 0], 'IR Swap on Delete'); o.do(...SCP); assert.deepEqual(see(), [1, 1], 'Lens Corr. on SCP');
    o.do('rec', 'wait:400'); assert.deepEqual(see(), [1, 0], 'Lens Corr. on the movie button'); o.do('exp', 'wait:400'); assert.deepEqual(see(), [0, 0], 'IR Swap on the magnifier');
    /* Screenshot next to them: the emulator has no picture memory, so that counts as in use and the file goes straight from the display */
    o.busy(); o.do(`SET:48=${SHOT}`, 'rec'); for (let i = 0; i < 40 && !o.u32(SHOT_WRITTEN); i++) o.do('wait:250');
    assert.equal(o.u32(SHOT_WRITTEN), 1, 'Screenshot on the movie button'); assert.deepEqual(see(), [0, 0], 'and nothing else');
    o.do(...DEL); assert.deepEqual(see(), [1, 0], 'Delete still works after it'); o.close();
    return 'IR Swap, Lens Corr. and Screenshot on four buttons at the same time: every press does only its own job';
  },
  /* the names and help lines: every table that a button page or picker reads, then chosen by key presses */
  async names(n) {
    const o = await open(n), str = (a) => { const b = o.read(a, 40); return b.toString('latin1', 0, b.indexOf(0)); };
    const row = (table, count, value) => { const b = o.read(table, 12 * count); for (let i = 0; i < count; i++) if (b.readUInt32LE(12 * i) === value) { assert.equal(b.readUInt16LE(12 * i + 4), 5, 'plain text'); return str(b.readUInt32LE(12 * i + 8)); } return assert.fail(`no row for ${value}`); };
    const PICKERS = { 47: 0x611b8b5c, 49: 0x611b8b78, 48: 0x611b8b40, 572: 0x611b8bb0, 573: 0x611b8bcc };
    const ROWS = { 47: [0x611a13e4, 0x611ae01c], 49: [0x611a1408, 0x611ae040], 48: [0x611a142c, 0x611ae064], 572: [0x611a1474, 0x611ae0ac], 573: [0x611a1498, 0x611ae0d0] };
    const TEXTS = { [LENS]: ['Lens Corr.', 'Turn lens correction on or off.'], [SHOT]: ['Screenshot', 'Save this screen to the card.'] };
    for (const [sid, pg] of Object.entries(PICKERS)) for (const [v, [label, help]] of Object.entries(TEXTS)) {
      const b = o.read(pg, 28);
      assert.deepEqual([row(b.readUInt32LE(12), b.readUInt16LE(2), +v), row(b.readUInt32LE(20), b.readUInt16LE(6), +v)], [label, help], `picker of ${sid}`);
      for (const r of ROWS[sid]) { const q = o.read(r + 12, 8); assert.equal(row(q.readUInt32LE(0), q.readUInt32LE(4), +v), label, `page row of ${sid}`); }
    }
    o.do('menu', 'left', 'down', 'down', 'down', 'down', 'right', ...(JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_menu_a2') ? ['down'] : []), 'down', 'right', 'wait:300', 'right', 'wait:500', 'down', 'down', 'down'); o.shot('page');
    o.do('right', 'wait:500', 'up', 'wait:200', 'up', 'wait:1500'); o.shot('delete_picker'); o.do('ok', 'wait:500'); assert.equal(o.get(572), LENS, 'Delete: Lens Corr., Screenshot, Off');
    o.do('down', 'right', 'wait:500', 'up', 'wait:200', 'up', 'wait:1500'); o.do('ok', 'wait:500'); assert.equal(o.get(573), LENS, 'SCP button: Lens Corr., Screenshot, SCP, Off'); o.shot('page_after');
    o.do('up', 'up', 'right', 'wait:500'); o.shot('real_button_picker'); o.close();
    return 'Lens Corr. and Screenshot have their names and help lines in all five pickers and the page; chosen by key presses for Delete and SCP';
  },
  async selftest(n) {
    const out = path.join(TMP, `${n}.txt`);
    const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8')); if (!spec.modules.includes('feature_selftest')) return 'not in this build';
    const lo = 0x61229e10, hi = lo + 0xb0;
    for (const [a, len] of spec.selftest.ranges) assert.ok(parseInt(a, 16) >= hi || parseInt(a, 16) + len <= lo, 'the variables of the Screenshot button are not checked');
    const o = await open(n, { selftest: true }), slots = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8')).ram_slots;
    const P = (Number(slots.p_base) + (o.read(Number(slots.p_handle_u16), 2).readUInt16LE(0) << 7)) >>> 0;
    const report = () => { o.ok(`card-get:EM10MOD/SELFTEST.TXT=${out}`); return fs.readFileSync(out, 'latin1'); };
    assert.match(report(), /RUN 00000001 [\s\S]*fail 00000000\r\n$/, 'at the start');
    /* again after a screenshot and with our choices stored: its variables have changed by then */
    o.do(`SET:572=${LENS}`, `SET:573=${LENS}`, `SET:48=${SHOT}`); o.busy(); o.do('rec'); for (let i = 0; i < 40 && !o.u32(SHOT_WRITTEN); i++) o.do('wait:250'); assert.equal(o.u32(SHOT_WRITTEN), 1);
    o.do(`write:${h(P + 255)}=00`, `write:${h(P + 28)}=00`, 's1', 'wait:2000'); const t = report();
    assert.match(t, /RUN 00000002 [\s\S]*fail 00000000\r\n$/, t); assert.match(t, /PASS sid 0000023c = 0000011d/, t); o.close();
    return 'the on-camera self-test has no failures at the start, nor after a screenshot with Lens Corr. on Delete and SCP';
  },
};

const names = process.argv.slice(2);
if (process.env.BUTTON_MIX_CHILD) {
  console.log(`[PASS] ${names[0]}: ${await CASES[names[0]](names[0])}`);
} else {
  if (!process.env.E140_EDITS) {
    const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_screenshot'], version='0.6.0', film_entry='both')
json.dump(spec, open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, `build failed:\n${r.stdout}\n${r.stderr}`);
  }
  run('python3', 'port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', path.join(TMP, 'looks'));
  const has = JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules;
  for (const m of ['feature_btn_fn', 'feature_lens_corr', 'feature_screenshot']) assert.ok(has.includes(m), `the build has ${m}`);
  const todo = names.length ? [...names] : Object.keys(CASES); let bad = false;
  const worker = async () => {
    for (let c; (c = todo.shift());) await new Promise((done) => {
      const p = spawn(process.execPath, [ME, c], { env: { ...process.env, BUTTON_MIX_CHILD: '1', BUTTON_MIX_TMP: TMP, BUTTON_MIX_SHOTS: SHOTS, E140_EDITS: EDITS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
      for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
      p.on('close', (code) => { bad ||= code !== 0; console.log(code ? `[FAIL] ${c}\n${t.slice(0, 1800)}` : t.trim()); done(); });
    });
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  if (!bad && !process.env.BUTTON_MIX_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'BUTTON MIX: FAIL' : 'BUTTON MIX: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
