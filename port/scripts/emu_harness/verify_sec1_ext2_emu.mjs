#!/usr/bin/env node
// feature_sec1_ext2 (port/docs/v0.5.4_space.md): every free word of 0x60220800..0x6023f800 is filled with a pattern, in a build with all
// v0.5.3 options + trace + battery number, whose last modules lie in that part. After use, nothing may have changed there, by either
// address alias, and the self-test must pass. The groups run side by side, each in its own process. emulator-only.
// usage: verify_sec1_ext2_emu.mjs            (run by hand; about a minute)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { omEmu } from './om_emu.mjs';
import { openSession } from './e140_session.mjs';

const HERE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(HERE), '../../..');
const TMP = path.join(ROOT, 'tmp/sec1_ext2'), EDITS = path.join(TMP, 'pattern.json');
const LO = 0x60220800, HI = 0x6023f800, UNCACHED = 0x40000000;
const down = (n) => Array(n).fill('down');
const GROUPS = {
  menus: ['s1', 'wait:400', 's2', 'wait:1500', 'play', 'wait:600', 'info', 'wait:400', 'play', 'wait:500', 'menu', ...down(6), 'ok', 'wait:400',
    'menu', 'wait:300', 'menu', ...down(5), 'right', 'wait:300', ...down(6), 'ok', 'wait:500', 'menu', 'menu', 'wait:400', 'main_dial:+3', 'sub_dial:-2',
    's1', 's2', 'wait:1500'],
  art_movie: ['switch:mode_dial=4', 'wait:2000', 'ok', 'wait:400', 'right', 'wait:400', 'ok', 's1', 'wait:400', 'rec', 'wait:2500', 'rec', 'wait:2000',
    'switch:mode_dial=8', 'wait:2000', 'wait:3000'],
  power: ['s1', 's2', 'wait:1500', 'restart', 'wait:3000', 's1', 's2', 'wait:1500'],
};

async function group(name) {
  const f = (x) => path.join(TMP, `${name}.${x}`);
  const card = (...a) => { const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  fs.writeFileSync(f('empty'), '');
  card('new', f('card'), '--model', 'E140', '--force');
  card('put', f('card'), path.join(TMP, 'looks.bin'), 'EM10MOD/LOOKS.BIN');
  card('put', f('card'), f('empty'), 'EM10MOD/SELFTEST.TXT');
  card('put', f('card'), f('empty'), 'EM10MOD/TRACE.TXT');
  const want = fs.readFileSync(path.join(TMP, 'want.bin'));
  const s = await openSession({ model: 'E140', patch: [EDITS], card: f('card'), strict: 'on', secReady: true, say: () => {} });
  const step = (t) => { const q = s.step(t); assert.equal(q.ok, true, `${name}: ${t}: ${q.error}`); return q; };
  const check = (when) => {
    for (const base of [LO, LO + UNCACHED]) for (let o = 0; o < HI - LO; o += 0x4000) {
      const n = Math.min(0x4000, HI - LO - o), got = Buffer.from(step(`read:0x${(base + o).toString(16)}:${n}`).hex, 'hex');
      assert.ok(got.equals(want.subarray(o, o + n)), `${name}, ${when}: bytes changed in ${(base + o).toString(16)}+${n}`);
    }
  };
  step('wait:3000'); check('after start');
  for (const t of GROUPS[name]) step(t);
  check('after use');
  step(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
  const st = fs.readFileSync(f('selftest.txt'), 'latin1'), res = st.match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
  const sum = s.close();
  assert.match(res, /fail 0+$/, `self-test: ${res}\n${st.slice(0, 1500)}`);
  assert.deepEqual(sum.strict?.findings ?? [], [], 'strict findings');
  assert.deepEqual(sum.patch_audit?.unloaded ?? [], [], 'patched bytes that no section loads');
  const out = (sum.patch_audit?.sec_ready?.findings ?? []).filter((x) => parseInt(x.addr) >= LO && parseInt(x.addr) < HI);
  assert.deepEqual(out, [], 'load order');
  console.log(`[PASS] ${name}: part 2 unchanged after start and use, both aliases; self-test ${res}`);
}

if (process.argv[2]) { await group(process.argv[2]); process.exit(0); }
fs.mkdirSync(TMP, { recursive: true });
const py = (...a) => { const r = spawnSync('python3', a, { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr.slice(-3000) + r.stdout.slice(-1000)); };
py('port/scripts/test_sec1_ext2.py', '--emit', path.join(TMP, 'full.json'));
py('port/scripts/make_starter_looks.py', '--out', path.join(TMP, 'looks.bin'));
const spec = JSON.parse(fs.readFileSync(path.join(TMP, 'full.json'))), want = Buffer.alloc(HI - LO), used = new Uint8Array(HI - LO);
for (let o = 0; o < want.length; o += 4) want.writeUInt32LE((0x35c93a5a ^ (LO + o)) >>> 0, o);
let code = 0;
for (const e of spec.edits) {
  const a = parseInt(e.addr) - LO, b = Buffer.from(e.new, 'hex');
  if (a < 0 || a >= want.length) continue;
  b.copy(want, a); used.fill(1, a, a + b.length); code += b.length;
}
// the self-test sums also cover the 0xff bytes in small gaps between modules: leave those as they are
for (const [at, n] of spec.selftest.ranges) {
  const x = Math.max(0, parseInt(at) - LO), y = Math.min(want.length, parseInt(at) - LO + n);
  for (let o = x; o < y; o++) if (!used[o]) { want[o] = 0xff; used[o] = 1; }
}
assert.ok(code > 32, 'no module code in part 2');
for (let a = 0; a < want.length;) {
  let b = a; while (b < want.length && !used[b]) b++;
  if (b > a) spec.edits.push({ kind: '0x100', addr: `0x${(LO + a).toString(16)}`, expect: 'ff'.repeat(b - a), new: want.subarray(a, b).toString('hex'), why: 'test pattern' });
  a = b; while (a < want.length && used[a]) a++;
}
fs.writeFileSync(EDITS, JSON.stringify(spec)); fs.writeFileSync(path.join(TMP, 'want.bin'), want);
const rc = await Promise.all(Object.keys(GROUPS).map((g) => new Promise((ok) => spawn('node', [HERE, g], { cwd: ROOT, stdio: 'inherit' }).on('exit', ok))));
console.log(rc.every((x) => x === 0) ? `SEC1 EXT PART 2: ALL PASS (emulator-only), ${code} B in part 2` : 'FAIL');
process.exit(rc.every((x) => x === 0) ? 0 : 1);
