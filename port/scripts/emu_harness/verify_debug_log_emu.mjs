#!/usr/bin/env node
/**
 * Debug log on the card (#197, port/docs/v0.5.4_debug_log.md section 9). Emulator-only.
 * Usage: node verify_debug_log_emu.mjs [test names...]   (build dev log full; default all)
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const BASE_COMMIT = '3d225ed';   // last commit before feature_debug_log
const OM = execFileSync('python3', [path.join(ROOT, 'port/scripts/prepare_om_emu.py')], { cwd: ROOT, encoding: 'utf8' }).trim();
process.env.OM_EMU_DIR = OM;
process.env.OM_POISON_RAM = '1';
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-dlog-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const f = (n) => path.join(TMP, n);
const sh = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_POISON_RAM: '0' }, maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, `${cmd} failed:\n${r.stdout.slice(-3000)}\n${r.stderr.slice(-3000)}`);
  return r.stdout;
};
const want = (n) => process.argv.length <= 2 || process.argv.slice(2).includes(n);

// Edit sets: flag off (this tree and the commit before) and flag on.
const BUILD_PY = `
import sys, json
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness']
import build_em10iv as B, test_sec1_ext2 as T, make_looks_bin as m
out, which = sys.argv[1], sys.argv[2]
cfg = B.load_cfg(); dec = B.check_stock_and_decode(cfg)[2][0x100]['dec']
full = T.V053 + ['feature_sec1_ext2', 'feature_look_wb', 'feature_play', 'feature_look_curves', 'feature_look_iso']
big = lambda mods: B.build_modules(cfg, dec, mods, film_entry='both', layout='v2', version='0.5.3', release_tag='dlog-test')[0]
dev = lambda mods: B.build_dev_modules(cfg, dec, mods, release_tag='dlog-test')[0]
specs = {'v053': big(T.V053), 'full': big(full)}
if which == 'new':
    specs['dlog'] = dev(B.TARGETS['debug_log'])
    specs['fulllog'] = big(full + ['feature_debug_log'])
    plain = [{'name': f'L{i}', 'flags': 3, 'slot_mask': 3} for i in range(32)]
    open(f'{out}/looks.bin', 'wb').write(m.build_looks_bin(plain))
for k, v in specs.items(): open(f'{out}/{k}.json', 'w').write(json.dumps(v))
`;

console.log('building...');
sh('python3', ['-c', BUILD_PY, TMP, 'new']);
fs.writeFileSync(f('empty'), '');
fs.writeFileSync(f('bad.bin'), Buffer.alloc(200, 0x5a));
const spec = (n) => JSON.parse(fs.readFileSync(f(`${n}.json`)));

if (want('build')) {
  const base = f('basetree');
  fs.mkdirSync(base);
  fs.mkdirSync(f('baseout'));
  sh('sh', ['-c', 'git archive "$1" port NOTICE | tar -x -C "$2"', 'sh', BASE_COMMIT, base]);
  // gitignored inputs the builder needs
  for (const d of ['firmware', 'refs', 'tools']) {
    if (fs.existsSync(path.join(ROOT, d)) && !fs.existsSync(path.join(base, d))) fs.symlinkSync(fs.realpathSync(path.join(ROOT, d)), path.join(base, d));
  }
  const r = spawnSync('python3', ['-c', BUILD_PY, f('baseout'), 'base'], { cwd: base, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, `base build:\n${r.stderr.slice(-3000)}`);
  for (const k of ['v053', 'full']) {
    assert.deepEqual(spec(k).edits, JSON.parse(fs.readFileSync(f(`baseout/${k}.json`))).edits, `${k}: edits differ without the flag`);
    console.log(`[PASS] 1 flag off: ${k} edits equal ${BASE_COMMIT} (${spec(k).edits.length})`);
  }
  console.log('[PASS] 1 flag on: dev and full build pass audits (reach_audit on final edits)');
}

// ---- emulator sessions ----
let cardNo = 0;
async function open(build, { looks = 'looks.bin', put = [], debug = true, opts = {} } = {}) {
  const card = f(`${cardNo++}.card`);
  sh('node', [path.join(OM, 'emu/bin/card.mjs'), 'new', card, '--model', 'E140', '--force']);
  const files = [...put];
  if (debug) files.push(['EM10MOD/DEBUG.TXT', f('empty')]);
  if (looks) files.push(['EM10MOD/LOOKS.BIN', f(looks)]);
  for (const [dos, file] of files) sh('node', [path.join(OM, 'emu/bin/card.mjs'), 'put', card, file, dos]);
  const s = await openSession({ model: 'E140', patch: [f(`${build}.json`)], card, say: () => {}, ...opts });
  const c = { s, spec: spec(build), card };
  c.step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  c.read = (a, n) => Buffer.from(c.step(`read:0x${(a >>> 0).toString(16)}:${n}`).hex, 'hex');
  c.word = (a) => c.read(a, 4).readUInt32LE(0);
  c.poke = (a, v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); c.step(`write:0x${(a >>> 0).toString(16)}=${b.toString('hex')}`); };
  c.P = () => 0xa1b00000 + (c.read(0x622ca682, 2).readUInt16LE(0) << 7);
  c.DL = () => c.word(c.P() + 44);
  c.call = (fn, regs, frame = [0xf0, 24]) => {
    const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 2000000 });
    assert.ok(r.debug?.ok, `call 0x${fn.toString(16)}: ${JSON.stringify(r.debug ?? r).slice(0, 300)}`);
    return r.debug;
  };
  c.sym = (n) => parseInt(c.spec.debug_log?.[n] ?? c.spec.metadata?.debug_log?.[n], 16);
  c.entries = () => {
    const dl = c.DL(), total = c.word(dl + 4);
    const out = [];
    for (let i = Math.max(0, total - 256); i < total; i++) {
      const b = c.read(dl + 256 + 16 * (i & 255), 16);
      out.push({ t: b.readUInt32LE(0), us: b.readUInt32LE(4), code: b[8] & 15, warn: !!(b[8] & 0x80), a: b.readUInt16LE(10), b: b.readUInt32LE(12) });
    }
    return out;
  };
  c.boot = () => { c.step('wait:3000'); c.step('s1'); c.step('wait:1000'); return c; };
  return c;
}

if (want('dev')) {
  // 3: no DEBUG.TXT
  let c = (await open('dlog', { debug: false })).boot();
  assert.equal(c.word(c.P() + 44), 1, 'P+44 without DEBUG.TXT');
  c.s.close();
  console.log('[PASS] 3 no DEBUG.TXT: P+44 = 1, no block');

  c = (await open('dlog', { opts: { strict: 'on', secReady: true } })).boot();
  const dl = c.DL();
  assert.ok(dl >>> 0 > 0xa0000000 && c.read(dl, 4).toString() === 'DLG1', `block ${dl.toString(16)}`);
  let e = c.entries().filter((x) => x.code === 1);
  assert.equal(e.length, 1, `LOOKS entries ${JSON.stringify(e)}`);
  assert.equal(e[0].a, 0x0101);
  assert.ok(!e[0].warn && e[0].us > 0);
  console.log(`[PASS] 3 LOOKS entry a=0101 b=${e[0].b.toString(16)} us=${e[0].us}`);
  const sum = c.s.close();
  assert.deepEqual(sum.strict?.findings ?? [], [], `strict ${JSON.stringify(sum.strict?.findings).slice(0, 600)}`);

  for (const [looks, name] of [['bad.bin', 'damaged'], [null, 'missing']]) {
    c = (await open('dlog', { looks })).boot();
    for (let i = 0; i < 9 && c.word(c.DL() + 24) === 0; i++) { c.step('s1'); c.step('wait:600'); }
    const w = c.read(c.DL() + 4352, 16);
    assert.ok((w[8] & 15) === 1 && (w[8] & 0x80) && (w.readUInt16LE(10) & 0xff) === 0xff, `warning ${w.toString('hex')}`);
    c.s.close();
    console.log(`[PASS] 3 LOOKS.BIN ${name}: LOOKS warning first`);
  }
}

// 7: the writer. Only the battery task's own ticks call dl_tick.
if (want('tick')) {
  const c = (await open('dlog', { put: [['EM10MOD/CADLOG.TXT', f('bad.bin')]], opts: { strict: 'on', secReady: true } })).boot();
  const dl = c.DL();
  const st = () => ({ total: c.word(dl + 4), conv: c.word(dl + 8), written: c.word(dl + 12), quiet: c.word(dl + 20), since: c.word(dl + 48), fails: c.read(dl + 33, 1)[0] });
  const get = (name) => {
    const out = f(`${name}.out`);
    fs.rmSync(out, { force: true });
    const r = c.s.step(`card-get:EM10MOD\\${name}=${out}`);
    return r.ok && fs.existsSync(out) ? fs.readFileSync(out, 'latin1') : null;
  };
  for (let i = 0; i < 4; i++) c.step('wait:5000');
  assert.equal(st().written, 0, 'written although the exposure byte 0xa2715d1e is 0');
  c.step('write:0x6005fc14=df0004');        // emulator RAM only: stock divides by an ADC channel om-emu lacks
  c.step('write:0xa2715d1e=01');          // om-emu leaves it 0; stock keeps 1 outside an exposure
  c.step('wait:5000');
  console.log('state', JSON.stringify(st()));
  const txt = get('CADLOG.TXT');
  console.log(String(txt).slice(0, 700));
  assert.match(txt, /^CADUCEUS LOG BUILD dlog-test E140 1\.1 RUN MS \d{8}\r\n/);
  assert.match(txt, /  \d{8} LOOKS   a 0101 b [0-9a-f]{8} us \d{8}\r\n/);
  assert.ok(txt.endsWith('END\r\n'));
  assert.equal(get('CADLOG1.TXT'), fs.readFileSync(f('bad.bin'), 'latin1'), 'CADLOG1.TXT is the old log');
  const a = st();
  assert.equal(a.written, a.total);
  for (let i = 0; i < 4; i++) c.step('wait:5000');
  assert.equal(st().total, a.total, 'no endless writing');
  const sum = c.s.close();
  assert.deepEqual(sum.strict?.findings ?? [], [], `strict ${JSON.stringify(sum.strict?.findings).slice(0, 600)}`);
  console.log('[PASS] 7 writer: one write per quiet period, CADLOG1.TXT is the old log, strict on');
}

// Full build with --debug-log: strict on, secReady, self-test, LOOKS entry.
if (want('full')) {
  const c = await open('fulllog', { put: [['EM10MOD/SELFTEST.TXT', f('empty')]], opts: { strict: 'on', secReady: true } });
  c.boot();
  c.step('wait:2000');
  c.step(`card-get:EM10MOD\\SELFTEST.TXT=${f('selftest.txt')}`);
  const res = fs.readFileSync(f('selftest.txt'), 'latin1').match(/RESULT[^\r\n]*/)?.[0] ?? '(no RESULT line)';
  const looks = c.entries().filter((x) => x.code === 1);
  const sum = c.s.close();
  assert.match(res, /fail 0+$/, `self-test: ${res}`);
  assert.equal(looks[0]?.a, 0x0101, JSON.stringify(looks));
  assert.deepEqual(sum.strict?.findings ?? [], [], `strict ${JSON.stringify(sum.strict?.findings).slice(0, 600)}`);
  console.log(`[PASS] full build: strict on + secReady, LOOKS entry, self-test ${res}`);
}
