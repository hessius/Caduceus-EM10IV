#!/usr/bin/env node
// feature_play (port/docs/v0.5.4_key_press.md section 5): card-scripted key presses. emulator-only.
// usage: verify_play_emu.mjs [group ...]   groups: script refused checks stop full (default: all, one emulator at a time)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { omEmu } from './emu_harness/om_emu.mjs';
import { openSession } from './emu_harness/e140_session.mjs';
import { recordEmuDebugTrace } from './trace_diff.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TMP = path.join(ROOT, 'tmp/play'), TEST = path.join(TMP, 'test.json'), FULL = path.join(TMP, 'full.json');
fs.mkdirSync(TMP, { recursive: true });
const f = (x) => path.join(TMP, x);
const PL_PTR = 0xa27948ec;
const HEAD = 'CADUCEUS PLAY 1';
const script = (lines, head = HEAD) => [head, ...lines, 'END', ''].join('\r\n');

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `${args[0]}: ${r.stderr.slice(-3000)}${r.stdout.slice(-1000)}`);
}
const card = (...a) => run('node', [omEmu('emu/bin/card.mjs'), ...a]);
function newCard(name, files) {
  const img = f(`${name}.card`);
  card('new', img, '--model', 'E140', '--force');
  for (const [on, text] of Object.entries(files)) { fs.writeFileSync(f('put'), text, 'latin1'); card('put', img, f('put'), on); }
  return img;
}

async function open(name, edits, files) {
  const s = await openSession({ model: 'E140', patch: [edits], card: newCard(name, files), strict: 'on', secReady: true, say: () => {} });
  const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${name}: ${t}: ${r.error}`); return r; };
  const hex = (a, n) => st(`read:0x${a.toString(16)}:${n}`).hex;
  const get = (on) => { const out = f(`${name}.get`); fs.rmSync(out, { force: true }); const r = s.step(`card-get:${on.replace('/', '\\')}=${out}`); return r.ok && fs.existsSync(out) ? fs.readFileSync(out, 'latin1') : null; };
  const q = () => Buffer.from(hex(PL_PTR, 4), 'hex').readUInt32LE(0);
  const done = () => (q() ? parseInt(hex(q(), 1), 16) : 0);
  const close = () => { const sum = s.close(); assert.deepEqual(sum.strict?.findings ?? [], [], `${name}: strict findings`); return sum; };
  return { s, st, hex, get, q, done, close };
}

/** The first app event after READY runs the start step (sd_gate); the player's first press is 3 s later. */
function start(e) { for (const t of ['wait:500', 's1', 'wait:400', 's1:up', 'wait:600']) e.st(t); }

const keys = (entries) => entries.filter((x) => ![0x03010030, 0x03010032].includes(x.raw_ev))
  .map((x) => `${x.kind} ${x.raw_ev.toString(16)} ${x.ca_ev.toString(16)} ${x.ca_before.toString(16)}>${x.ca_after.toString(16)}`);
const pressed = (lines) => lines.filter((l) => /^R 20[0-3]/.test(l));
const released = (e, when) => assert.deepEqual([e.hex(0xa272bd40, 1), e.hex(0xa272bd3c, 2), e.hex(0xa272bd34, 1), e.hex(0xa272bd30, 2)],
  ['0a', 'f707', '00', '0000'], `${when}: a key stayed held`);

/** Player run until Q says it is done (or `ms` passed), recorded. */
function record(e, ms) {
  const out = [];
  for (let t = 0; t < ms; t += 1000) {
    out.push(...recordEmuDebugTrace(e.s, ['wait:1000']));
    if (e.done()) break;
  }
  out.push(...recordEmuDebugTrace(e.s, ['wait:1000']));
  return keys(out);
}

// ---------------------------------------------------------------------------
const hex2 = (v) => v.toString(16).padStart(2, '0'), hex4 = (v) => v.toString(16).padStart(4, '0');
const A = (state, ms) => `A ${hex4(state)} ${hex4(ms)}`, X = (state) => `X ${hex4(state)}`, L = (n) => `L ${hex4(n)}`;
const LIVE = 0x5100, MENUSTATE = 0x5701;
const K = (code, hold = 150, gap = 800) => `K ${[code, hold, gap].map((v) => v.toString(16).padStart(4, '0')).join(' ')}`;
const W = (ms) => `W ${ms.toString(16).padStart(4, '0')}`;
const INFO = 0x1205, MENU = 0x89, UP = 5, DOWN = 6, LEFT = 7, RIGHT = 8, OK = 4;
const FULL_SCRIPT = [K(INFO), K(INFO), K(MENU), K(DOWN), K(UP), K(RIGHT), K(LEFT), K(MENU), 'D 1902 +', W(600), 'D 1902 -', W(600), K(OK), K(OK),
  'S 0100', W(200), 'U 0100', W(600), 'S 0100', W(200), 'S 0101', W(100), 'U 0101', 'U 0100', W(600)];
const tap = (k) => [`${k}:down`, 'wait:150', `${k}:up`, 'wait:800'];
const HOST = [...['info', 'info', 'menu', 'down', 'up', 'right', 'left', 'menu'].flatMap(tap), 'main_dial:+1', 'wait:800', 'main_dial:-1', 'wait:800',
  ...tap('ok'), ...tap('ok'), 's1:down', 'wait:400', 's1:up', 'wait:800', 's1:down', 'wait:400', 's2:down', 'wait:300', 's2:up', 'wait:200', 's1:up', 'wait:1500'];

const GROUPS = {
  async script() {
    let e = await open('host', TEST, {});
    start(e);
    e.s.player.session.camapp.key = () => {};
    const host = keys(recordEmuDebugTrace(e.s, HOST));
    released(e, 'host run');
    assert.equal(e.q(), 0, 'no PLAY.TXT: no player block');
    e.close();
    e = await open('player', TEST, { 'EM10MOD/PLAY.TXT': script(FULL_SCRIPT) });
    start(e);
    const inj = record(e, 40000);
    fs.writeFileSync(f('host.txt'), host.join('\n')); fs.writeFileSync(f('player.txt'), inj.join('\n'));
    const q = Buffer.from(e.hex(e.q(), 14), 'hex');
    console.log(`player: result ${q[0]} step ${q.readUInt16LE(4)}/${q.readUInt16LE(6)}; host ${host.length} entries, player ${inj.length}`);
    released(e, 'player run');
    const n = Math.max(host.length, inj.length);
    let d = 0; while (d < n && host[d] === inj[d]) d++;
    assert.equal(d, n, `traces differ at ${d}: host ${host.slice(d, d + 6).join(' | ')} || player ${inj.slice(d, d + 6).join(' | ')}`);
    assert.equal(q[0], 1, 'result');
    for (const t of ['info', 'wait:800', 'info', 'wait:1500']) e.st(t);
    const n2 = hex2(FULL_SCRIPT.length);
    assert.match(e.get('EM10MOD/RESULT.TXT') ?? '', new RegExp(`^CADUCEUS PLAY RESULT 01 STEP ${n2}\r\n([0-9a-f]{2} [0-9a-f]{4}\r\n){${FULL_SCRIPT.length}}END\r\n$`));
    const play = e.get('EM10MOD/PLAY.TXT');
    assert.equal(play, `#${script(FULL_SCRIPT).slice(1)}`, 'PLAY.TXT must be spoiled');
    e.close();
    console.log(`[PASS] script: ${inj.length} entries identical to the host run, keys released, RESULT.TXT written, PLAY.TXT spoiled`);
  },

  async refused() {
    let base = null;
    const after = (e) => keys(recordEmuDebugTrace(e.s, [...tap('info'), ...tap('info')]));
    const cases = [
      ['nofile', null],
      ['header', script([K(INFO)], 'CADUCEUS PLAY 2')],
      ['steps49', script(Array(49).fill(K(INFO)))],
      ['power', script([K(INFO), K(0x0c)])],
      ['s2alone', script([K(INFO), 'S 0101'])],
      ['noend', `${HEAD}\r\n${K(INFO)}\r\n`],
      ['short', script([K(INFO, 99)])],
      ['nostate', script([K(INFO), 'A 0000 0100'])],
      ['nolimit', script([K(INFO), 'A 5100'])],
    ];
    for (const [name, text] of cases) {
      const e = await open(name, TEST, text ? { 'EM10MOD/PLAY.TXT': text } : {});
      start(e);
      const got = keys(recordEmuDebugTrace(e.s, Array(7).fill('wait:1000')));
      assert.deepEqual(pressed(got), [], `${name}: a key event`);
      assert.equal(e.q(), 0, `${name}: player block`);
      const a = after(e); base ??= a;
      assert.deepEqual(a, base, `${name}: not stock afterwards`);
      released(e, name);
      assert.equal(e.get('EM10MOD/PLAY.TXT'), text, `${name}: PLAY.TXT changed`);
      assert.equal(e.get('EM10MOD/RESULT.TXT'), null, `${name}: RESULT.TXT`);
      const sum = e.close();
      assert.deepEqual(sum.card.map((x) => x.path.toUpperCase()).filter((x) => x.startsWith('EM10MOD/') && x !== 'EM10MOD/PLAY.TXT'), [], `${name}: a file was written`);
      console.log(`[PASS] refused ${name}: no press, nothing written, stock afterwards`);
    }
    // OK in the menu: stops at that step
    const e = await open('okmenu', TEST, { 'EM10MOD/PLAY.TXT': script([K(MENU), K(OK), K(INFO)]) });
    start(e);
    const got = record(e, 15000);
    assert.deepEqual(pressed(got).map((l) => l.split(' ')[1]), ['2000089', '2010089'], `okmenu: ${pressed(got)}`);
    assert.equal(e.hex(e.q(), 1), '03'); assert.equal(e.hex(e.q() + 4, 2), '0100', 'stopped at step 1');
    released(e, 'okmenu');
    e.close();
    console.log('[PASS] refused okmenu: stopped at OK in the menu (result 03 step 1)');
  },

  async checks() {
    const cases = [
      // name, script, result, step, lines
      ['pass', [L(1), X(LIVE), K(MENU), A(MENUSTATE, 3000), X(MENUSTATE), K(MENU), A(LIVE, 3000), L(2)], 1, 8,
        ['00 5100', '01 5100', '02 5100', '03 5701', '04 5701', '05 5701', '06 5100', '07 5100']],
      ['xfail', [K(INFO), X(MENUSTATE), K(MENU)], 7, 1, ['00 5100', '01 5100']],
      ['timeout', [A(MENUSTATE, 1500), K(MENU)], 6, 0, ['00 5100']],
    ];
    for (const [name, lines, result, step, seen] of cases) {
      const e = await open(name, TEST, { 'EM10MOD/PLAY.TXT': script(lines) });
      start(e);
      const got = record(e, 20000);
      released(e, name);
      for (const t of ['info', 'wait:800', 'info', 'wait:1500']) e.st(t);
      const want = [`CADUCEUS PLAY RESULT ${hex2(result)} STEP ${hex2(step)}`, ...seen, 'END', ''].join('\r\n');
      assert.equal(e.get('EM10MOD/RESULT.TXT'), want, name);
      const menus = pressed(got).filter((l) => l.startsWith('R 2000089')).length;
      assert.equal(menus, name === 'pass' ? 2 : 0, `${name}: MENU presses`);
      e.close();
      console.log(`[PASS] checks ${name}: result ${result} at step ${step}`);
    }
  },

  async stop() {
    const text = script([K(INFO, 3000, 800), K(MENU), K(INFO)]);
    const e = await open('stop', TEST, { 'EM10MOD/PLAY.TXT': text });
    start(e);
    for (let i = 0; i < 80 && !(e.q() && e.hex(e.q() + 1, 1) === '04'); i++) e.st('wait:100');
    assert.equal(e.hex(e.q() + 1, 1), '04', 'player holds INFO');
    const got = keys(recordEmuDebugTrace(e.s, ['wait:300', 'ok:down', 'wait:300', 'ok:up', 'wait:5000']));
    assert.equal(e.done(), 2, 'result 02 (interrupted)');
    assert.equal(e.hex(e.q() + 1, 1), '00', 'nothing held');
    assert.ok(!pressed(got).some((l) => l.startsWith('R 2000089')), `went on after the stop: ${pressed(got)}`);
    released(e, 'stop');
    e.st('restart'); e.st('wait:3000');
    e.st(`write:0xa272e470=ff01`);
    start(e);
    const again = keys(recordEmuDebugTrace(e.s, Array(7).fill('wait:1000')));
    assert.deepEqual(pressed(again), [], 'the script played again after a restart');
    assert.equal(e.get('EM10MOD/PLAY.TXT'), `#${text.slice(1)}`);
    released(e, 'after restart');
    e.close();
    console.log('[PASS] stop: a real key stops the player, no key stays held, a restart does not play again');
  },

  async full() {
    run('python3', ['port/scripts/make_starter_looks.py', '--out', f('looks.bin')]);
    const e = await open('full', FULL, {
      'EM10MOD/LOOKS.BIN': fs.readFileSync(f('looks.bin'), 'latin1'), 'EM10MOD/SELFTEST.TXT': '', 'EM10MOD/TRACE.TXT': '',
      'EM10MOD/PLAY.TXT': script([K(INFO), K(INFO)]),
    });
    start(e);
    for (let i = 0; i < 20 && !e.done(); i++) e.st('wait:1000');
    assert.equal(e.done(), 1, 'full build: player result');
    for (const t of ['s1', 's2', 'wait:3000', 'info', 'wait:2000']) e.st(t);
    released(e, 'full');
    const st = e.get('EM10MOD/SELFTEST.TXT') ?? '', res = st.match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
    assert.match(res, /fail 0+$/, `self-test: ${res}\n${st.slice(0, 1500)}`);
    assert.match(e.get('EM10MOD/RESULT.TXT') ?? '', /RESULT 01 STEP 02/);
    const sum = e.close();
    assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
    console.log(`[PASS] full: starts with strict on, script played, self-test ${res}`);
  },
};

fs.writeFileSync(f('build.py'), `
import sys, json
sys.path.insert(0, "port/scripts")
import build_em10iv as B, test_sec1_ext2 as T
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]["dec"]
kw = dict(film_entry="both", layout="v2", version="0.5.3", release_tag="dev")
json.dump(B.build_modules(cfg, dec, ["feature_sec1_ext", "feature_sd_loader", "feature_trace", "feature_play"], **dict(kw, film_entry=None))[0], open(sys.argv[1], "w"))
json.dump(B.build_modules(cfg, dec, T.V053 + ["feature_trace", "feature_sec1_ext2", "feature_play"], **kw)[0], open(sys.argv[2], "w"))
`);
run('python3', [f('build.py'), TEST, FULL]);
console.log('built test (trace + play) and full (v0.5.3 + trace + ext2 + play) images; audits passed');
let failed = 0;
for (const g of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(GROUPS)) {
  try { await GROUPS[g](); } catch (err) { failed++; console.log(`[FAIL] ${g}: ${err.message.slice(0, 1500)}`); }
}
console.log(failed ? `VERIFY PLAY: ${failed} group(s) FAILED` : 'VERIFY PLAY: ALL PASS (emulator-only)');
process.exit(failed ? 1 : 0);
