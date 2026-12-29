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
    open(f'{out}/grain.bin', 'wb').write(m.build_looks_bin([dict(l, grain=2) for l in plain], force_v4=True))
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
  c.DL = () => c.word(c.P() + 32);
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
  assert.equal(c.word(c.P() + 32), 1, 'P+32 without DEBUG.TXT');
  c.s.close();
  console.log('[PASS] 3 no DEBUG.TXT: P+32 = 1, no block');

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

// 4 + 6: dl_emit by direct call, then the tick's time conversion across a counter wrap.
if (want('emit')) {
  const c = (await open('dlog')).boot();
  const dl = c.DL();
  const emit = (d0, d1, a0) => c.call(c.sym('dl_emit'), { d0, d1, a0, d2: 0x11, d3: 0x22, a2: 0x33, a3: 0x44 }, [0xf0, 24]);
  const n0 = c.word(dl + 4), w0 = c.word(dl + 24);
  const r = emit(0x12340002, 7, 0xabcd);
  assert.deepEqual(['d2', 'd3', 'a2', 'a3'].map((k) => r.regs[k] >>> 0), [0x11, 0x22, 0x33, 0x44], JSON.stringify(r.regs));
  let e = c.entries().at(-1);
  assert.deepEqual([e.code, e.warn, e.a, e.b, e.us], [2, false, 0x1234, 0xabcd, 7]);
  for (let i = 0; i < 17; i++) emit((i << 16) | 0x87, i + 100, 0);
  assert.equal(c.word(dl + 24), w0 + 17, 'warnings counted');
  assert.equal(c.word(dl + 64 + 7 * 8), 17);
  assert.equal(c.word(dl + 64 + 7 * 8 + 4), 116, 'longest');
  assert.equal(c.read(dl + 4352 + 15 * 16, 16).readUInt16LE(10), 15 - w0, 'only the first 16 warnings are kept');
  for (let i = 0; i < 260; i++) emit((i << 16) | 2, 1, i);
  assert.equal(c.word(dl + 4), n0 + 1 + 17 + 260);
  assert.equal(c.entries().length, 256);
  assert.equal(c.entries().at(-1).b, 259, 'wrap at 256');
  assert.equal(c.read(dl + 4352, 16).readUInt16LE(10) !== 259, true, 'warning copy survives the wrap');
  console.log(`[PASS] 4 dl_emit: entry, registers, 17 warnings, wrap at 256 (psw in result: ${r.regs.psw ?? 'not reported'})`);

  // 6: an entry 5 s old whose raw value lies on the other side of the wrap
  for (let i = 0; i < 3; i++) c.step('wait:1500');
  const total = c.word(dl + 4);
  assert.equal(c.word(dl + 8), total, 'converted');
  const slot = dl + 256 + 16 * ((total - 1) & 255);
  const now = () => (0x3fffffff - c.word(0x9890014c)) >>> 0;
  const convert = (raw) => {
    c.poke(slot, raw);
    c.poke(dl + 8, total - 1);
    c.step('wait:2000');
    assert.equal(c.word(dl + 8), total);
    return c.word(slot);
  };
  const before = (now() - 5000000) >>> 0;           // 5 s old, same counter period
  const ms1 = convert(before);
  const after = 0x40000000 - 1000000;               // 1 s before the last wrap: raw value larger than now
  assert.ok(after > now());
  const ms2 = convert(after);
  const expect = ms1 - Math.round(before / 1000) - 1000;
  assert.ok(Math.abs((ms2 | 0) - expect) <= 100, `converted ${ms2} ms, expected ${expect} (ms1 ${ms1}, raw ${before})`);
  console.log(`[PASS] 6 raw time across the wrap -> ${ms2 | 0} ms (expected ${expect}; negative only because the faked entry is older than the OS clock)`);
  c.s.close();
}

// 5: every wrapper against the function it stands in for, in the full build.
if (want('wrap')) {
  const c = (await open('fulllog', { looks: 'grain.bin' })).boot();
  const codes = () => c.entries().map((x) => x.code);
  console.log('after start', JSON.stringify(c.entries().map((x) => [x.code, x.a, x.b, x.us])));
  assert.ok(codes().includes(2), 'CURVES entry from the v4 LOOKS.BIN');
  const same = (label, direct, viaName, regs, frame, out) => {
    const addr = c.sym(viaName);
    assert.ok(addr, `${viaName} missing`);
    const run = (fn) => c.call(fn, { d2: 0x11, d3: 0x22, a2: 0, a3: 0x44, ...regs }, frame);
    const x = run(direct), y = run(addr);
    for (const k of ['d2', 'd3', 'a2', 'a3', 'sp', ...out]) assert.equal(y.regs[k], x.regs[k], `${label} ${k}`);
    console.log(`[PASS] 5 ${label}: ${['d2', 'd3', 'a2', 'a3', 'sp', ...out].join(' ')} equal`);
    return y;
  };
  const head = c.read(c.sym('dl_halo'), 24);
  const at = head.indexOf(0xdd);                    // the call d32 to hl_run inside dl_halo
  const hlRun = (c.sym('dl_halo') + at + head.readInt32LE(at + 1)) >>> 0;
  same('HALO (guard exit)', hlRun, 'dl_halo', { a0: 0, d0: 0x21 }, [0xf0, 96], ['d0']);
  assert.ok(codes().includes(6), 'HALO entry');

  const raw = (fn, regs, frame, size, mem) => {
    const r = c.s.input({ type: 'debug', op: 'call', fn, regs, frame, mem, scratch: size, limit: 2000000 });
    assert.ok(r.debug?.ok, `call 0x${fn.toString(16)}: ${JSON.stringify(r.debug ?? r).slice(0, 300)}`);
    return r.debug;
  };
  const at32 = c.sym('dl_tables'), th = c.read(at32, 96);
  const ci = th.indexOf(Buffer.from('4c019098', 'hex')) + 4;
  assert.equal(th[ci], 0xdd, 'call lc_tables');
  const lcTables = (at32 + ci + th.readInt32LE(ci + 1)) >>> 0;
  const SIZE = 16384;
  const scratch = raw(0x603624fd, { a0: 'scratch' }, [0x20, 8], SIZE, []).regs.a0 >>> 0;
  const zero = [['scratch', '00'.repeat(SIZE)]];
  const tab = (fn) => raw(fn, { a0: scratch + 0x1000, a1: scratch + 0x2000, d0: 0, d1: scratch + 0x3000, a2: scratch, d2: 0x11, d3: 0x22, a3: 0x44 }, [0xf0, 76], SIZE, zero);
  const x = tab(lcTables), n = codes().length, y = tab(c.sym('dl_tables'));
  for (const k of ['a0', 'd2', 'd3', 'a2', 'a3', 'sp']) assert.equal(y.regs[k], x.regs[k], `TABLES ${k}`);
  assert.deepEqual(codes().slice(n), [3], 'TABLES entry on a rebuild');
  console.log('[PASS] 5 TABLES: a0 d2 d3 a2 a3 sp equal, one entry');

  // grain through the stock work-list and release sites
  for (const t of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'ok', 'down', 'ok']) c.step(t);
  const sid = c.step('setting:111').setting.value;
  const job = Buffer.alloc(15520);
  job.writeUInt16LE(0x1000, 20);
  job.writeUInt32LE(2, 11308);
  const jobMem = () => [['scratch', job.toString('hex')]];
  const n1 = codes().length;
  raw(0x60362441, { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 }, [0xb0, 16], SIZE, jobMem());
  const g = c.entries().slice(n1);
  assert.deepEqual(g.map((e) => e.code), [4], `GRAIN entry (sid 111 = ${sid}): ${JSON.stringify(g)}`);
  const jobAt = g[0].b;
  assert.equal(c.word(c.DL() + 36), jobAt, 'job noted');
  c.step(`write:0x${(jobAt + 12).toString(16)}=01`);
  c.call(0x60362502, { a0: jobAt }, [0, 4]);
  const d = c.entries().at(-1);
  assert.deepEqual([d.code, d.b], [5, jobAt], 'GRNJOB entry');
  assert.equal(c.word(c.DL() + 36), 0);
  console.log(`[PASS] 5 GRAIN and GRNJOB through the hooked stock sites (us=${d.us})`);

  const m = (fn) => raw(fn, { a0: 'scratch', d2: 0x11, d3: 0x22, a2: 0, a3: 0x44 }, [0, 4], SIZE, zero);
  const n2 = codes().length, u = m(0x60363fab), v = m(c.sym('dl_galloc'));
  for (const k of ['d0', 'd2', 'd3', 'a2', 'a3', 'sp']) assert.equal(v.regs[k], u.regs[k], `GRNMEM ${k}`);
  const failed = (u.regs.d0 & 0xffff) !== 0;
  assert.deepEqual(codes().slice(n2), failed ? [7] : [], 'GRNMEM entry only on refusal');
  console.log(`[PASS] 5 GRNMEM: registers equal, d0=${u.regs.d0}, ${failed ? 'warning logged' : 'no entry (not refused)'}`);
  c.s.close();
}

// 2: nothing else writes P+32..35 (build without the flag, two fill patterns).
if (want('probe')) {
  const nav = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'ok', 'down', 'ok'];
  const use = ['s1', 's2', 'wait:3000', 'play', 'wait:800', 'info', 'right', 'play', ...nav, 's1', 's2', 'wait:3000',
    'ok', 'down', 'ok', 's2', 'wait:3000', 'menu', 'menu', 'rec', 'wait:3000', 'rec', 'wait:2000', 'play', 'wait:800', 'play'];
  for (const fill of [0xa5a5a5a5, 0x5a5a5a5a]) {
    const c = (await open('full', { looks: 'grain.bin', debug: false })).boot();
    const at = c.P() + 32;
    assert.equal(c.word(at), 0, 'P+32 is zeroed at start');
    c.poke(at, fill);
    for (const t2 of use) {
      c.step(t2);
      assert.equal(c.word(at), fill >>> 0, `P+32 written after ${t2} (fill ${(fill >>> 0).toString(16)})`);
      assert.equal(c.P() + 32, at, 'P moved');
    }
    const sum = c.s.close();
    assert.ok(sum.ok, JSON.stringify(sum.errors));
    console.log(`[PASS] 2 P+32..35 (0x${at.toString(16)}) kept 0x${(fill >>> 0).toString(16)} through ${use.length} steps`);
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
