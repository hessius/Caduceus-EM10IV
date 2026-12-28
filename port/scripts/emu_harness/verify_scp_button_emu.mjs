#!/usr/bin/env node
/**
 * om-emu verifier for the button function "SCP" (feature_btn_fn) and Screenshot on Delete / SCP. All results emulator-only.
 *   E140_EDITS=<edits.json> node port/scripts/emu_harness/verify_scp_button_emu.mjs [case ...]     SCP_SHOTS=<folder>: keep the menu pictures
 * Each case runs in its own process, five at a time.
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
const TMP = process.env.SCP_TMP || fs.mkdtempSync(path.join(os.tmpdir(), 'e140-scp-')), SHOTS = process.env.SCP_SHOTS || TMP;
const EDITS = process.env.E140_EDITS; assert.ok(EDITS, 'E140_EDITS: the build to test');
const SCP = 0x7c0a, NONE = 0x7c0b, OFF = 3200, SHOT = 3265, WRITTEN = 0x61229e10 + 24, SUPER = 0x61fb1df1;
const PANEL = 'SS_MENU_LV/ID_ST_MENU_DTL_SCP', LIVE = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const h = (x) => `0x${(x >>> 0).toString(16)}`;
const hold = (k) => [`${k}:down`, 'wait:250', `${k}:up`, 'wait:500'];

async function open(name, patch = [EDITS]) {
  const card = path.join(TMP, `${name}.bin`), r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const s = await openSession({ model: 'E140', patch, say: () => {}, card });
  const o = { ok: (t) => { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; } };
  o.do = (...ts) => ts.map((t) => o.ok(t)).at(-1);
  o.read = (a, n) => Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex');
  o.u32 = (a) => o.read(a, 4).readUInt32LE(0);
  o.get = (sid) => o.ok(`setting:${sid}`).setting.value;
  o.gui = () => o.ok('wait:20').gui;
  o.shot = (t) => o.ok(`shot:${path.join(SHOTS, `${name}_${t}.png`)}`);
  o.close = () => { const q = s.close(); assert.ok(q.ok, `${name}: ${JSON.stringify(q.errors)}`); };
  o.do('wait:3000', 'trace:0x60cf1535'); const t = o.ok('s1').hits?.[0]; assert.ok(t, 'no shooting event seen'); const ca = parseInt(t.regs.a0, 16);
  o.do('trace:off', 'wait:500'); o.state = () => o.read(ca + 172, 2).readUInt16LE(0);
  /* the emulator has no picture memory: counts as in use, so the file goes straight from the display (as verify_button_mix) */
  o.busy = () => { const d = o.u32(0x60537b94 + 8 * 4 + 4); assert.equal(o.u32(d + 8), 0xb0000000); o.ok(`write:${h(d + 0x14)}=0000`); };
  o.files = () => o.u32(WRITTEN);
  o.done = (n) => { for (let i = 0; i < 40 && o.files() < n; i++) o.do('wait:250'); return o.files(); };
  return o;
}
const PAGE = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', ...(JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules.includes('feature_menu_a2') ? ['down'] : []), 'down', 'right', 'wait:300', 'right', 'wait:500'];   // page B is one further down with A2
/* open and close with one button; what the SCP button does on the stock camera */
function toggles(o, key, why, n = 3) {
  for (let i = 0; i < n; i++) {
    o.do(...hold(key)); assert.deepEqual([o.gui(), o.state()], [PANEL, 0x5704], `${why}: opens (${i})`);
    o.do(...hold(key)); assert.deepEqual([o.gui(), o.state()], [LIVE, 0x5100], `${why}: closes (${i})`);
  }
}

const CASES = {
  async scp_button(n) {
    const o = await open(n); assert.equal(o.get(573), OFF, 'default');
    toggles(o, 'shortcut', 'SCP button, never changed');
    o.do(`SET:573=${NONE}`); assert.equal(o.get(573), NONE);
    for (let i = 0; i < 3; i++) { o.do(...hold('shortcut')); assert.deepEqual([o.gui(), o.state()], [LIVE, 0x5100], 'Off: nothing'); }
    o.do(`SET:572=${SCP}`); toggles(o, 'delete', 'Delete while the SCP button is Off');
    o.do(...hold('delete'), ...hold('shortcut')); assert.equal(o.gui(), LIVE, 'the SCP button closes the panel, also when it is Off');
    o.close(); return 'as delivered it opens and closes the panel; Off does nothing; it always closes an open panel';
  },
  async others(n) {
    const o = await open(n); o.do(`SET:572=${SCP}`, `SET:48=${SCP}`, `SET:49=${SCP}`, `SET:47=${SCP}`);
    assert.deepEqual([572, 48, 49, 47].map(o.get), [SCP, SCP, SCP, SCP]);
    toggles(o, 'delete', 'Delete'); toggles(o, 'rec', 'movie button'); toggles(o, 'exp', 'magnifier');
    o.do('delete', 'wait:400', 'down', 'right', 'wait:200'); assert.equal(o.gui(), PANEL, 'the arrows move in the panel'); o.do('rec', 'wait:500'); assert.equal(o.gui(), LIVE, 'another SCP button closes it');
    o.do('delete', 'wait:400', 's1', 'wait:900'); assert.equal(o.state(), 0x5100, 'half-press closes it'); toggles(o, 'delete', 'after that', 1);
    o.do('s1', 's2', 'wait:2000'); toggles(o, 'delete', 'after a picture', 1);
    o.close(); return 'Delete, movie button, magnifier: press opens, press closes, one after the other, after a half-press and a picture';
  },
  async arrows_lens(n) {
    const o = await open(n), seen = []; o.do('SET:158=2');                    // arrow buttons: direct functions
    for (const [sid, key] of [[53, 'right'], [51, 'down']]) {
      o.do(`SET:${sid}=${SCP}`); assert.equal(o.get(sid), SCP, `setting ${sid} takes it`);
      o.do('trace:0x60cec66f'); const hits = hold(key).flatMap((t) => o.ok(t).hits ?? []); o.do('trace:off');
      seen.push(`${key}: ${o.gui()} ${hits.length}`); o.do('shortcut', 'wait:500'); assert.equal(o.gui(), LIVE, seen.join());
    }
    o.do(`SET:56=${SCP}`); assert.equal(o.get(56), SCP, 'L-Fn takes it');
    assert.deepEqual(seen, [`right: ${PANEL} 1`, `down: ${PANEL} 1`]);
    o.close(); return 'the right and down arrows open it; the lens button stores it';
  },
  async movie(n) {
    const o = await open(n); o.do('switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500'); assert.equal(o.state(), 0x5300);
    const one = (key) => { o.do(...hold(key)); const q = `${o.gui()} ${h(o.state())}`; for (let i = 0; i < 3 && o.state() !== 0x5300; i++) o.do('s1', 'wait:1200'); assert.equal(o.state(), 0x5300, `${key}: back in standby`); return q; };
    const want = one('shortcut'); assert.notEqual(want, `${LIVE} 0x5300`);
    o.do(`SET:572=${SCP}`, `SET:48=${SCP}`); assert.equal(one('delete'), want, 'Delete'); assert.equal(one('rec'), want, 'movie button');
    o.do(`SET:573=${NONE}`, ...hold('shortcut')); assert.equal(o.state(), 0x5300, 'Off');
    /* Screenshot: the word that says movie mode is not set by the emulator, and with it set the panel does not open there. So: the press arrives at the stock handler */
    o.do(`SET:573=${SHOT}`, `SET:572=${SHOT}`, 'write:0x61fa74fc=0f000000', 'trace:0x60cec66f,0x60ce8c83');
    const at = ['shortcut', 'delete'].map((k) => hold(k).flatMap((t) => o.ok(t).hits ?? []).length); o.do('trace:off'); assert.deepEqual([at, o.files()], [[1, 1], 0], 'Screenshot: both buttons keep their job in movie mode');
    o.close(); return `in movie standby the same screen as the SCP button (${want})`;
  },
  /* Delete and SCP in playback, the erase question, and the menu: against the stock camera */
  async playback(n) {
    const walk = async (tag, patch, sets) => {
      const o = await open(`${n}_${tag}`, patch); o.do(...sets, 's1', 's2', 'wait:2500', 's2', 'wait:2500', 'play', 'wait:1500');
      const jpg = () => (o.ok('card-ls').card ?? []).filter((f) => /\.(JPG|ORF)$/i.test(f.path)).length;
      const out = [`pictures ${jpg()}`];
      for (const k of [...hold('delete'), 'wait:700', ...hold('delete'), 'wait:700', 'menu', 'wait:500', ...hold('shortcut'), 'play', 'wait:700', 'play', 'wait:1200']) out.push(`${k} ${o.ok(k).gui} ${h(o.state())}`);
      o.do('delete', 'wait:800', ...(patch.length ? [] : ['up', 'wait:300']), 'ok', 'wait:3000');  /* feature_del_yes: the question opens on Yes */ out.push(`pictures ${jpg()}`, o.gui());
      const files = sets.length ? o.files() : 0; o.close(); assert.equal(files, 0, 'no screenshot in playback'); return out;
    };
    const [stock, build, scp] = [await walk('stock', [], []), await walk('build', [EDITS], [`SET:572=${SHOT}`, `SET:573=${SHOT}`]), await walk('scp', [EDITS], [`SET:572=${SCP}`, `SET:573=${NONE}`])];   // one camera at a time
    if (process.env.SCP_VERBOSE) console.log(stock.join('\n'));
    assert.deepEqual(scp, build, 'SCP / Off'); assert.deepEqual(build, stock, 'every step as stock'); assert.deepEqual([stock[0], stock.at(-2)], ['pictures 2', 'pictures 1'], 'one picture erased');
    assert.ok(new Set(stock).size > 4);
    return `Delete and SCP do in playback what the stock camera does; ${build[0]}, after erasing ${build.at(-2)}`;
  },
  async screenshot(n) {
    const o = await open(n); o.busy(); o.do(`SET:572=${SHOT}`, `SET:573=${SHOT}`); assert.deepEqual([o.get(572), o.get(573)], [SHOT, SHOT]); let k = 0;
    const take = (key, why) => { const g = o.gui(), st = o.state(); o.do(...hold(key)); assert.equal(o.done(++k), k, `${why}: a file`); o.do('wait:300'); assert.deepEqual([o.gui(), o.state()], [g, st], `${why}: nothing else happens`); };
    take('delete', 'live view, Delete'); take('shortcut', 'live view, SCP');
    o.do('menu', 'wait:800'); take('delete', 'menu, Delete'); take('shortcut', 'menu, SCP'); o.do('menu', 'wait:600');
    o.do(`SET:573=${OFF}`, ...hold('shortcut')); assert.equal(o.gui(), PANEL); take('delete', 'panel, Delete'); o.do('shortcut', 'wait:500'); assert.equal(o.gui(), LIVE);
    o.do(`SET:572=${OFF}`, ...hold('delete'), 'wait:800'); assert.equal(o.files(), k, 'Off: no more files'); o.close();
    return `${k} files from Delete and SCP in live view, the menu and the open panel`;
  },
  /* chosen by key presses; the pictures are looked at by eye */
  async menu(n) {
    const o = await open(n); o.do(...PAGE); o.shot('page');
    /* AEL/AFL (first row): from its default up to the last choices */
    o.do('right', 'wait:400', 'up', 'wait:200', 'up', 'wait:200', 'up', 'wait:200', 'up', 'wait:1500'); o.shot('ael_scp'); o.do('ok', 'wait:500'); assert.equal(o.get(47), SCP, 'AEL/AFL: SCP before Lens Corr., Screenshot and Off');
    o.do('down', 'down', 'down', 'right', 'wait:400', 'up', 'wait:1500'); o.shot('delete_shot'); o.do('ok', 'wait:500'); assert.equal(o.get(572), SHOT, 'Delete: Screenshot before Off');
    o.do('down', 'right', 'wait:1500'); o.shot('scp_scp'); o.do('down', 'wait:1500'); o.shot('scp_off'); o.do('ok', 'wait:500'); assert.equal(o.get(573), NONE, 'SCP: Off after SCP'); o.shot('page_off');
    o.do('right', 'wait:400', 'up', 'ok', 'wait:500'); assert.equal(o.get(573), OFF, 'SCP: back to SCP'); o.shot('page_scp');
    o.close(); return 'chosen by key presses on AEL/AFL, Delete and SCP';
  },
};

const names = process.argv.slice(2);
if (process.env.SCP_CHILD) {
  console.log(`[PASS] ${names[0]}: ${await CASES[names[0]](names[0])}`);
} else {
  const todo = names.length ? [...names] : Object.keys(CASES); let bad = false;
  const worker = async () => {
    for (let c; (c = todo.shift());) await new Promise((done) => {
      const p = spawn(process.execPath, [ME, c], { env: { ...process.env, SCP_CHILD: '1', SCP_TMP: TMP, SCP_SHOTS: SHOTS }, stdio: ['ignore', 'pipe', 'pipe'] }); let t = '';
      for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { t += d; });
      p.on('close', (code) => { bad ||= code !== 0; console.log(code ? `[FAIL] ${c}\n${t.slice(0, 2200)}` : t.trim()); done(); });
    });
  };
  await Promise.all([1, 2, 3, 4, 5].map(worker));
  if (!process.env.SCP_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(bad ? 'SCP BUTTON: FAIL' : 'SCP BUTTON: ALL PASS (emulator-only)');
  process.exitCode = bad ? 1 : 0;
}
