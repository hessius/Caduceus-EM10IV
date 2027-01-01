#!/usr/bin/env node
/**
 * Whole uses of the camera that needed a camera test until om-emu v2026.12.28: a MySet is saved and recalled, settings are
 * kept over a power-off, REC makes a movie, and the patch is checked against the order in which the camera loads its
 * sections, the memory it loads and the data cache. Emulator-only. Needs om-emu v2026.12.28 or later.
 *
 *   node port/scripts/emu_harness/verify_flows_emu.mjs [case ...]     E140_EDITS: test a given edits.json
 *
 * Not shown here: starting a movie with the shutter button (om-emu's own release takes a photo), focus, picture quality,
 * speed, heat and battery.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { omEmu } from './om_emu.mjs';
import { openSession } from './e140_session.mjs';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../../..');
const TMP = process.env.FLOWS_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-flows-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'edits.json');
const ASPECT = 270, REC_BUTTON = 48, MYSET1 = 3470, LIVE = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const SAVE_C1 = 'menu wait:300 right wait:300 right wait:300 down right wait:300 right wait:300 ok wait:1500';

async function open(name, opts = {}) {
  const card = path.join(TMP, `${name}.bin`), r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {}, card, ...opts });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.run = (text) => text.split(' ').map((t) => o.ok(t)).at(-1);
  o.get = (sid) => o.ok(`setting:${sid}`).setting.value;
  o.home = () => { for (let i = 0; i < 5; i++) { if (o.ok('wait:400').gui === LIVE) return; o.ok('menu'); } assert.fail(`${name}: the menu does not close`); };
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); return q; };
  o.run('wait:3000 s1 wait:500'); return o;
}

const CASES = {
  /* om-emu's camapp 3 runs the camera's own receiver of the menu's request */
  async myset_menu(n) {
    const recall = async (yes) => {
      const o = await open(`${n}_${yes}`, { camapp: '3' });
      o.run(`SET:${ASPECT}=3 wait:500 ${SAVE_C1}`); assert.deepEqual([o.get(3000), o.get(3004)], [1, 1], 'C1 is saved');
      o.run(`left wait:300 down SET:${ASPECT}=1 right wait:500 right wait:500 ${yes ? 'up wait:200 ' : ''}ok wait:3000`);
      const got = o.get(ASPECT); o.close(); return got;
    };
    assert.deepEqual([await recall(true), await recall(false)], [3, 1], 'Yes brings the saved aspect back, No changes nothing');
    return 'save C1, change the aspect, recall: Yes brings it back, No changes nothing';
  },
  async myset_button(n) {
    const o = await open(n);
    o.run(`SET:${ASPECT}=3 wait:500 ${SAVE_C1}`); o.home(); o.run(`SET:${ASPECT}=1 SET:${REC_BUTTON}=${MYSET1} wait:500`);
    const buttons = () => [47, 48, 49, 572, 573].map(o.get), before = buttons(), seen = [];
    for (let i = 0; i < 3; i++) { o.run('rec wait:3000'); seen.push(o.get(ASPECT)); assert.deepEqual(buttons(), before, 'the button functions stay'); }
    assert.deepEqual(seen, [3, 1, 3], 'on, off, on'); assert.equal(o.run('s1 s2 wait:1500').gui, LIVE); o.close();
    return 'three presses: on, off, on; button functions unchanged; a photo afterwards';
  },
  async power(n) {
    const o = await open(n, { nvram: path.join(TMP, `${n}.json`) });
    o.run(`SET:${ASPECT}=3 wait:500 ${SAVE_C1}`); o.home(); o.run(`SET:${ASPECT}=1 SET:${REC_BUTTON}=${MYSET1} wait:500`);
    o.run('power:off restart wait:3000 s1 wait:500');
    assert.deepEqual([o.get(ASPECT), o.get(REC_BUTTON), o.get(3000)], [1, MYSET1, 1], 'aspect, button and saved MySet are kept');
    o.run('rec wait:3000'); assert.equal(o.get(ASPECT), 3, 'the MySet of before is recalled'); o.close();
    return 'aspect, button function and the saved MySet are there after switching off and on';
  },
  /* with the data-cache model: code that reads what only the cache holds is reported */
  async movie(n) {
    const o = await open(n, { strict: 'cache' }), files = () => (o.ok('card-ls').card ?? []).filter((f) => /\.MOV$/i.test(f.path));
    for (const [i, dial] of [[1, 8], [2, 4]]) {
      o.run(`switch:mode_dial=${dial} wait:2500 s1 wait:500 rec wait:3000 rec wait:2500`);
      const got = files(); assert.equal(got.length, i, `dial ${dial}: one more movie`); assert.ok(got.at(-1).size > 100000, `dial ${dial}: the file is not empty`);
    }
    o.run('s2 wait:2500 play wait:1000 play wait:500 menu wait:300 menu wait:500');
    const { strict } = o.close(); assert.deepEqual(strict.findings, [], 'memory and cache rules');
    return 'REC in P and in Video makes a file each; photo, playback and menu; no memory or cache fault';
  },
  /* Branches into a later section with no gate that om-emu can see. Each of these was read by hand: they run when the user takes
   * a picture or opens a menu, long after the start. A new one must be read too (AGENTS.md rule 5), then listed here. */
  async audit(n) {
    const known = [/^high_res: hooks and merge/, /^menu_a2: setting 430/, /^Dynamic ART Atlas #3 tile drawer/];
    const o = await open(n, { secReady: true }), a = o.close().patch_audit, edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
    const why = (at) => edits.find((e) => Number(e.addr) <= at && at < Number(e.addr) + e.new.length / 2)?.why ?? '?';
    assert.deepEqual(a.hooks, [], 'no patched code under one of om-emu\'s stand-ins'); assert.deepEqual(a.unloaded, [], 'every patched byte is loaded');
    const found = a.sec_ready.findings.filter((f) => f.class === 'ungated-branch').map((f) => ({ ...f, why: why(Number(f.site)) }));
    const fresh = found.filter((f) => !known.some((k) => k.test(f.why))).map((f) => `${f.site} -> ${f.addr} (section ${f.from} -> ${f.to}, from ${f.hook}): ${f.why}`);
    assert.deepEqual(fresh, [], 'branches into a later section without a gate');
    return `every patched byte is loaded; ${a.sec_ready.static.crossings} branches into a later section, ${a.sec_ready.static.gated} gated, ${found.length} reviewed`;
  },
};

if (process.env.FLOWS_CHILD) {
  const c = process.argv[2]; console.log(`[PASS] ${c}: ${await CASES[c](c)}`);
} else {
  if (!process.env.E140_EDITS) {
    const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = list(b.TARGETS['caduceus_both_full_ux'])
mods += [m for m in (b.RELEASE_FLAG_MODULES[f] for f in ('sec1_ext', 'btn_fn', 'myset_recall', 'myset_save')) if m not in mods]
mods += [m for m in b.TARGETS['myset_menu'] if m not in mods]
json.dump(b.build_dev_modules(cfg, bk[0x100]['dec'], mods, version='0.6.0', film_entry='both', layout='v2')[0], open(sys.argv[1], 'w'))`, EDITS], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, `build failed:\n${r.stdout}\n${r.stderr}`);
  }
  const names = process.argv.slice(2), todo = names.length ? names : Object.keys(CASES); let bad = false;
  const worker = async () => {
    for (let c; (c = todo.shift());) await new Promise((done) => {
      const p = spawn(process.execPath, [ME, c], { env: { ...process.env, FLOWS_CHILD: '1', FLOWS_TMP: TMP, E140_EDITS: EDITS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
      for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
      p.on('close', (code) => { bad ||= code !== 0; console.log(code ? `[FAIL] ${c}\n${t.slice(0, 1800)}` : t.trim()); done(); });
    });
  };
  await Promise.all([1, 2, 3].map(worker));
  if (!bad) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'FLOWS: FAIL' : 'FLOWS: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
