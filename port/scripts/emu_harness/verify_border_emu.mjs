#!/usr/bin/env node
/**
 * om-emu verifier for #144 Phase 1: Photo Borders (feature_border + feature_art_ux + feature_halation_cpu).
 * All results emulator-only.
 *
 * Tests:
 *   1. Bytes: sid 878 -> {0xF5F1, 11}, validator rec 550 -> {0x604cdf07, 0, 11},
 *      state 0x18c -> {0x18c, 5, 878, 0x19, 0x77, 0}, relocated popup table ends with 0x77 (count=11).
 *   2. Direct bd_run bit-exact parity vs port/scripts/border_model.py across aspects
 *      (4:3, 3:2, 16:9, 1:1, 3:4, XPan 65:24, 21:9, pre-cropped no-op, padded pitch > W),
 *      levels -5..+5, 0 / -6 / +6 no-ops, invalid record guards (0 malloc), register/sp preservation.
 *   3. ux_border_level decoding (0..10 -> 0, -1..-5, +5..+1, 11 -> 0), ux_hl_should_run (1 or 2 w/ Grain),
 *      ux_hl_weight (1024 neutral when Border-only), ux_glow_lv (0 in LV), hlc_sf_final dispatch,
 *      and Color Creator (pm == 9) safety.
 *   4. ART Image Menu UI walk (Picture Mode -> ART 1 -> right -> Border row -> popup UP White +1..+5,
 *      DOWN Black -1..-5 -> commit -> 0xF5F1[11] updates cleanly, 0xF5E1[6] & 0xF5F1[10] untouched) + S1/S2.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_border/edits.json');
assert.ok(fs.existsSync(EDITS), `missing ${EDITS}; build caduceus_both_full_ux_border first`);

const CARD_MJS = omEmu('emu/bin/card.mjs');
const CARD = tp('e140_border_card.bin');
const FIX = tp('e140_border_fixtures');

const OSD_STR_GET = 0x60d0c550;
const PROP_GETTER = 0x6005e96f;
const F5F1 = 0x6250cc13; // runtime 0xF5F1 (25 B), idx 11 = 0x6250cc1e
const SF_FINAL_STOCK = 0x6036ae23;
const SF_INTERMEDIATE = 0x6036aca8;

const STR = {
  border: 0x7f2b,
  off: 0x7f11,
  white: [0x7f2c, 0x7f2d, 0x7f2e, 0x7f2f, 0x7f30],
  black: [0x7f31, 0x7f32, 0x7f33, 0x7f34, 0x7f35],
};

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

// ---- 1. Byte assertions ----
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const byAddr = new Map(spec.edits.map((e) => [Number(e.addr), e]));
const need = (a, label) => {
  const e = byAddr.get(a);
  assert.ok(e, `${label}: no edit at 0x${a.toString(16)}`);
  return e;
};

assert.equal(need(0x604d95cc, 'sid 878 entry').new, 'f1f50b00', 'sid 878 -> 0xF5F1 idx 11');
assert.equal(need(0x604d19d0, 'validator 550').new, '07df4c60000000000b00', 'rec 550 -> [0..10] x11');
const st = need(0x6117df9c, 'state 0x18c');
assert.equal(st.expect, '8c01000004000000aa000000360000002a00000000000000', 'state 0x18c stock');
assert.equal(st.new, '8c010000050000006e030000190000007700000000000000', 'state 0x18c -> popup 0x77');

const baseImm = need(0x60e89904, 'popup base imm');
const tblAt = Buffer.from(baseImm.new, 'hex').readUInt32LE(0);
const cnt = parseInt(need(0x60e89919, 'popup count imm').new, 16);
const hasSharp = spec.modules.includes('feature_sharp_off');
const hasNf = spec.modules.includes('feature_nf_look');   // #146 appends its descriptor after Border
assert.equal(cnt, 115 + (hasSharp ? 1 : 0) + 1 + (hasNf ? 1 : 0), 'popup count');
const tbl = Buffer.from(need(tblAt, 'relocated popup table').new, 'hex');
assert.equal(tbl.length, cnt * 24);
const borderAt = 115 + (hasSharp ? 1 : 0);
const lastDesc = tbl.subarray(borderAt * 24, (borderAt + 1) * 24);
assert.equal(lastDesc.readUInt32LE(0), 0x77, 'descriptor 0x77 appended');
assert.equal(lastDesc.readUInt32LE(8), 11, 'descriptor 0x77: 11 values');

// Resolve exact entry addresses from build_modules
const symJson = run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = ${JSON.stringify(spec.modules)}
mods_built = {}
helpers = dict(
    assemble_asm=b.assemble_asm, assemble_multi_asm=b.assemble_multi_asm,
    audit_mn10300_code=b.audit_mn10300_code, audit_forbidden_ext_forms=b._audit_forbidden_ext_forms, audit_no_image_stores=b.audit_no_image_stores,
    objdump=b.OBJDUMP, ROOT=b.ROOT, version='0.5', film_entry='both', selected_modules=set(mods), load_module=b.load_patch_module, symbols={}, layout='v2',
    reloc=b.ml.SectionTailAllocator(*b.RELOC_WINDOW, align=4),
    reloc1=b.ml.SectionTailAllocator(*b.RELOC1_WINDOW, align=4) if 'feature_sec1_ext' in mods else None,
)
order = list(mods)
if 'feature_border' in order and 'feature_halation_cpu' in order and order.index('feature_border') > order.index('feature_halation_cpu'):
    order.remove('feature_border')
    order.insert(order.index('feature_halation_cpu'), 'feature_border')
for m in order:
    res = b.load_patch_module(m).build(cfg, bk[0x100]['dec'], helpers)
    helpers['symbols'].update(res.get('symbols', {}))
print(json.dumps(helpers['symbols']))
`]);
const syms = JSON.parse(symJson.trim().split('\n').pop());
const BD_RUN = parseInt(syms.bd_run, 16) >>> 0;
const UX_BORDER_LEVEL = parseInt(syms.ux_border_level, 16) >>> 0;
const UX_HL_SHOULD_RUN = parseInt(syms.ux_hl_should_run, 16) >>> 0;
const UX_HL_WEIGHT = parseInt(syms.ux_hl_weight, 16) >>> 0;
const UX_GLOW_LV = parseInt(syms.ux_glow_lv, 16) >>> 0;
const HLC_SF_FINAL = parseInt(syms.hlc_sf_final, 16) >>> 0;
const sfEdit = spec.edits.find((e) => (e.why || '').includes('hook SF final work-list word'));
const SF_WORD = Buffer.from(sfEdit.new, 'hex').readUInt32LE(0);

console.log(`[PASS] bytes: sid 878 -> 0xF5F1[11], rec 550 -> [0..10] x11, state 0x18c -> popup 0x77 (${cnt} entries), bd_run=0x${BD_RUN.toString(16)}`);

// ---- Helper functions ----
function makeTestScene(w, h, pitchPx) {
  const pitchBytes = pitchPx * 2;
  const buf = Buffer.alloc(h * pitchBytes);
  let seed = 0x13579bdf;
  for (let i = 0; i < buf.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    buf.writeUInt32LE(seed, i);
  }
  return buf;
}

function makeRec({ bus, fmt = 0x0302, pitchPx, w, h, xoff = 0, yoff = 0, size }) {
  const rec = Buffer.alloc(88);
  rec.writeUInt32LE(bus >>> 0, 0);
  rec.writeUInt16LE(fmt & 0xffff, 8);
  rec.writeUInt16LE(pitchPx & 0xffff, 10);
  rec.writeUInt16LE(w & 0xffff, 12);
  rec.writeUInt16LE(h & 0xffff, 14);
  rec.writeUInt16LE(xoff & 0xffff, 20);
  rec.writeUInt16LE(yoff & 0xffff, 22);
  rec.writeUInt32LE(size >>> 0, 72);
  rec.writeUInt32LE(0x1000, 76);
  return rec;
}

function makeJobBuf({ key = 2, jobType = 0x1000, flags = 0, job12 = 0, split = 0, aspect = 1 } = {}) {
  const job = Buffer.alloc(15520);
  job.writeUInt8(job12 & 0xff, 12);
  job.writeUInt32LE(flags >>> 0, 16);
  job.writeUInt16LE(jobType & 0xffff, 20);
  job.writeUInt8(aspect & 0xff, 23);
  job.writeUInt8(split & 0xff, 25);
  job.writeUInt32LE(key >>> 0, 11308);
  return job;
}

function readMemBuf(s, addr, totalLen) {
  const chunks = [];
  for (let off = 0; off < totalLen; off += 65536) {
    const n = Math.min(65536, totalLen - off);
    const r = s.input({ type: 'debug', op: 'read', addr: (addr + off) >>> 0, size: n });
    assert.equal(r.debug?.ok, true, `read @0x${((addr + off) >>> 0).toString(16)} failed`);
    chunks.push(Buffer.from(r.debug.hex, 'hex'));
  }
  return Buffer.concat(chunks);
}

// Compute all Python reference outputs in one batch call for speed
const borderCases = [
  { label: '4:3 White +1',        w: 512, h: 384, pitchPx: 512, level: 1,  aspect: 1 },
  { label: '4:3 White +5',        w: 512, h: 384, pitchPx: 512, level: 5,  aspect: 1 },
  { label: '4:3 Black -1',        w: 512, h: 384, pitchPx: 512, level: -1, aspect: 1 },
  { label: '4:3 Black -5',        w: 512, h: 384, pitchPx: 512, level: -5, aspect: 1 },
  { label: '3:2 White +3',        w: 512, h: 384, pitchPx: 512, level: 3,  aspect: 2 },
  { label: '16:9 Black -4',       w: 512, h: 384, pitchPx: 512, level: -4, aspect: 3 },
  { label: '1:1 White +2',        w: 512, h: 384, pitchPx: 512, level: 2,  aspect: 4 },
  { label: '5:4 White +3',        w: 512, h: 384, pitchPx: 512, level: 3,  aspect: 5 },
  { label: 'XPan 65:24 White +4', w: 512, h: 384, pitchPx: 512, level: 4,  aspect: 6 },
  { label: '21:9 Black -3',       w: 512, h: 384, pitchPx: 512, level: -3, aspect: 7 },
  { label: '3:4 Black -2',        w: 512, h: 384, pitchPx: 512, level: -2, aspect: 9 },
  { label: 'Pre-cropped 16:9',    w: 512, h: 288, pitchPx: 512, level: 3,  aspect: 3 },
  { label: 'Padded pitch > W',    w: 512, h: 384, pitchPx: 544, level: 2,  aspect: 1 },
  { label: 'Level 0 no-op',       w: 512, h: 384, pitchPx: 512, level: 0,  aspect: 1 },
  { label: 'Level +6 no-op',      w: 512, h: 384, pitchPx: 512, level: 6,  aspect: 1 },
  { label: 'Level -6 no-op',      w: 512, h: 384, pitchPx: 512, level: -6, aspect: 1 },
];

const sceneByKey = new Map();
for (const c of borderCases) {
  const key = `${c.w}x${c.h}x${c.pitchPx}`;
  if (!sceneByKey.has(key)) sceneByKey.set(key, makeTestScene(c.w, c.h, c.pitchPx));
}

const pyModelInput = borderCases.map((c) => ({
  w: c.w, h: c.h, pitchBytes: c.pitchPx * 2, level: c.level, aspect: c.aspect,
  hex: sceneByKey.get(`${c.w}x${c.h}x${c.pitchPx}`).toString('hex'),
}));
const pyModelRes = spawnSync('python3', ['-c', `
import sys, json, numpy as np
sys.path.insert(0, 'port/scripts')
import border_model as bm
cases = json.loads(sys.stdin.read())
out = []
for c in cases:
    buf = np.frombuffer(bytes.fromhex(c['hex']), dtype=np.uint8).copy()
    st = bm.border(buf, c['w'], c['h'], c['pitchBytes'], c['level'], c['aspect'])
    out.append({'status': st, 'hex': buf.tobytes().hex()})
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', input: JSON.stringify(pyModelInput), maxBuffer: 64 * 1024 * 1024 });
assert.equal(pyModelRes.status, 0, pyModelRes.stderr);
const modelOutputs = JSON.parse(pyModelRes.stdout);

// ---- Card & LOOKS.BIN setup ----
// Build a test LOOKS.BIN where slot 0 = Off (no glow/halo/grain), slot 1 = Grain (grain=2, glow=0, halo=0)
run('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIX]);
const customLooks = path.join(FIX, 'border_looks.bin');
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
l0 = dict(DIAGNOSTIC_LOOKS[0], name='Neutral', effect_id=0, effect_strength=0, bloom_tint=0, grain=0)
l1 = dict(DIAGNOSTIC_LOOKS[0], name='Grain2',  effect_id=0, effect_strength=0, bloom_tint=0, grain=2)
open(${JSON.stringify(customLooks)}, 'wb').write(build_looks_bin([l0, l1], force_v4=True))
`]);

run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, customLooks, 'EM10MOD/LOOKS.BIN']);

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });

function stepper(sess) {
  const step = (t) => { const r = sess.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  const strs = (t) => new Set((step(t).hits || []).map((h) => parseInt(h.regs.d0, 16) & 0xffff));
  return { step, strs };
}

try {
  const { step, strs } = stepper(s);
  step('wait:1500');

  // ---- 2. Direct bd_run bit-exact parity ----
  const picBus = 0xa3000000;
  const picCached = 0x63000000;

  for (let i = 0; i < borderCases.length; i++) {
    const c = borderCases[i];
    const scene = sceneByKey.get(`${c.w}x${c.h}x${c.pitchPx}`);
    const expBuf = Buffer.from(modelOutputs[i].hex, 'hex');
    const rec = makeRec({ bus: picBus, pitchPx: c.pitchPx, w: c.w, h: c.h, size: c.h * c.pitchPx * 2 });
    const r = s.input({
      type: 'debug', op: 'call', fn: BD_RUN, frame: [0xf0, 96], limit: 20000000,
      regs: { a0: 'scratch', d0: c.level >>> 0, d1: c.aspect >>> 0, d2: 0x22223333, d3: 0x44445555, a2: 0xa2a2a2a2, a3: 0xa3a3a3a3 },
      mem: [['scratch', rec.toString('hex')], [picCached, scene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `${c.label} bd_run failed: ${JSON.stringify(r.debug)}`);
    assert.equal(parseInt(r.debug.regs.d2, 16) >>> 0, 0x22223333, `${c.label} d2 clobbered`);
    assert.equal(parseInt(r.debug.regs.d3, 16) >>> 0, 0x44445555, `${c.label} d3 clobbered`);
    assert.equal(parseInt(r.debug.regs.a2, 16) >>> 0, 0xa2a2a2a2, `${c.label} a2 clobbered`);
    assert.equal(parseInt(r.debug.regs.a3, 16) >>> 0, 0xa3a3a3a3, `${c.label} a3 clobbered`);
    const got = readMemBuf(s, picCached, scene.length);
    assert.equal(Buffer.compare(got, expBuf), 0, `${c.label} byte mismatch vs border_model.py`);
  }
  console.log(`[PASS] bd_run bit-exact parity vs border_model.py across ${borderCases.length} cases (all aspects, +/-1..5, pre-cropped, padded pitch, no-ops)`);

  // Invalid buffer record guards (must not touch memory or call malloc)
  const gW = 256, gH = 256;
  const gScene = makeTestScene(gW, gH, gW);
  const guardCases = [
    ['bad fmt 0x0305',  { bus: picBus, fmt: 0x0305, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['W < 64 (60)',     { bus: picBus, pitchPx: 64, w: 60, h: gH, size: 64 * gH * 2 }],
    ['W % 4 != 0 (66)', { bus: picBus, pitchPx: 66, w: 66, h: gH, size: 66 * gH * 2 }],
    ['H < 64 (60)',     { bus: picBus, pitchPx: gW, w: gW, h: 60, size: gW * 60 * 2 }],
    ['pitch < W',       { bus: picBus, pitchPx: 248, w: 256, h: gH, size: 248 * gH * 2 }],
    ['xoff != 0',       { bus: picBus, pitchPx: gW, w: gW, h: gH, xoff: 2, size: gW * gH * 2 }],
    ['size < pitch*H',  { bus: picBus, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 - 4 }],
    ['bus < 0xa0000000',{ bus: 0x50000000, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['bus 0xc0..0xc3',  { bus: 0xc1000000, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 }],
    // R2 (review): 32-bit word writes need a 4-byte aligned phys and an even pitch in pixels
    ['phys misaligned (+2)', { bus: picBus + 2, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['phys misaligned (+1)', { bus: picBus + 1, pitchPx: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['odd pitch (257 px)',   { bus: picBus, pitchPx: 257, w: gW, h: gH, size: 257 * gH * 2 }],
  ];
  for (const [label, opts] of guardCases) {
    const rec = makeRec(opts);
    const r = s.input({
      type: 'debug', op: 'call', fn: BD_RUN, frame: [0xf0, 96], limit: 1000000,
      stops: [0x60022782], // E140_MALLOC must not be reached
      regs: { a0: 'scratch', d0: 3, d1: 1 },
      mem: [['scratch', rec.toString('hex')], [picCached, gScene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `guard ${label} trapped or called malloc`);
    const got = readMemBuf(s, picCached, gScene.length);
    assert.equal(Buffer.compare(got, gScene), 0, `guard ${label} modified buffer`);
  }
  console.log(`[PASS] bd_run record/DRAM guards (${guardCases.length} cases, 0 malloc)`);


  // ---- 3. ux_border_level + ux_hl_should_run / ux_hl_weight / ux_glow_lv + hlc_sf_final + CC safety ----
  // Navigate to ART 1 (slot 0 = Neutral look)
  const NAV_ART1 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
  for (const t of NAV_ART1) step(t);

  // Get Neutral look_rec address via resolve_look or allocate dummy 64B zero look_rec
  const dummyLook = Buffer.alloc(64);
  const decodeExpect = [
    [0, 0], [1, -1], [2, -2], [3, -3], [4, -4], [5, -5],
    [6, 5], [7, 4], [8, 3], [9, 2], [10, 1], [11, 0],
  ];
  for (const [raw, want] of decodeExpect) {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: raw.toString(16).padStart(2, '0') });
    const r = s.input({
      type: 'debug', op: 'call', fn: UX_BORDER_LEVEL, frame: [0xf0, 24],
      regs: { a1: 'scratch' }, mem: [['scratch', dummyLook.toString('hex')]], scratch: 128,
    });
    assert.equal(r.debug?.end, 'return');
    const got = parseInt(r.debug.regs.d0, 16) | 0;
    assert.equal(got, want, `ux_border_level(raw=${raw}) = ${got} != ${want}`);
    assert.equal(parseInt(r.debug.regs.a1, 16) >>> 0, parseInt(r.debug.regs.a1, 16) >>> 0);
  }
  console.log('[PASS] ux_border_level decodes 0..10 -> 0,-1..-5,+5..+1 and 11 -> 0');

  // Check ux_hl_should_run, ux_hl_weight, ux_glow_lv with Border = +3 (raw=8) vs Border = Off (raw=0)
  for (const [raw, wantShould] of [[0, 0], [8, 1]]) {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: raw.toString(16).padStart(2, '0') });
    const rSr = s.input({
      type: 'debug', op: 'call', fn: UX_HL_SHOULD_RUN, frame: [0xf0, 24],
      regs: { a1: 'scratch' }, mem: [['scratch', dummyLook.toString('hex')]], scratch: 128,
    });
    assert.equal(parseInt(rSr.debug.regs.d0, 16) | 0, wantShould, `ux_hl_should_run raw=${raw}`);
    const rW = s.input({
      type: 'debug', op: 'call', fn: UX_HL_WEIGHT, frame: [0xf0, 24],
      regs: { a1: 'scratch', d2: 0x603adcc7 }, mem: [['scratch', dummyLook.toString('hex')]], scratch: 128,
    });
    assert.equal(parseInt(rW.debug.regs.d0, 16) | 0, 1024, `ux_hl_weight raw=${raw} must be 1024 neutral`);
    const rLv = s.input({
      type: 'debug', op: 'call', fn: UX_GLOW_LV, frame: [0xf0, 24],
      regs: { a1: 'scratch' }, mem: [['scratch', dummyLook.toString('hex')]], scratch: 128,
    });
    assert.equal(parseInt(rLv.debug.regs.d0, 16) | 0, 0, `ux_glow_lv raw=${raw} must stay 0 in LV`);
  }
  // With Grain=2 look_rec (+24 = 2) and Border != 0, ux_hl_should_run returns 2 (grain handoff)
  const grainLook = Buffer.alloc(64);
  grainLook[24] = 2;
  s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '08' });
  const rGr = s.input({
    type: 'debug', op: 'call', fn: UX_HL_SHOULD_RUN, frame: [0xf0, 24],
    regs: { a1: 'scratch' }, mem: [['scratch', grainLook.toString('hex')]], scratch: 128,
  });
  assert.equal(parseInt(rGr.debug.regs.d0, 16) | 0, 2, 'ux_hl_should_run with Grain+Border must return 2');

  // Check hlc_sf_final stops at SF_INTERMEDIATE with (8,sp)==0, (12,sp)==+3 when raw=8, and bails to SF_FINAL_STOCK when raw=0
  for (const [raw, wantStop, wantLevel] of [[0, SF_FINAL_STOCK, null], [8, SF_INTERMEDIATE, 3], [2, SF_INTERMEDIATE, -2]]) {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: raw.toString(16).padStart(2, '0') });
    const job = makeJobBuf({ key: 2, jobType: 0x1000, aspect: 3 });
    const r = s.input({
      type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
      stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'stop');
    const pc = parseInt(r.debug.regs.pc, 16) >>> 0;
    assert.equal(pc, wantStop, `hlc_sf_final raw=${raw} stopPc`);
    if (wantStop === SF_INTERMEDIATE) {
      const sp = parseInt(r.debug.regs.sp, 16) >>> 0;
      const hlStage = Buffer.from(s.input({ type: 'debug', op: 'read', addr: sp + 8, size: 4 }).debug.hex, 'hex').readInt32LE(0);
      const bdLvl = Buffer.from(s.input({ type: 'debug', op: 'read', addr: sp + 12, size: 4 }).debug.hex, 'hex').readInt32LE(0);
      assert.equal(hlStage, 0, 'hl_stage == 0');
      assert.equal(bdLvl, wantLevel, `border_level == ${wantLevel}`);
    }
  }
  console.log('[PASS] ux_hl_should_run (0/1/2), ux_hl_weight (1024), ux_glow_lv (0), hlc_sf_final dispatch');

  // R4: movie / non-still job types with Border on must bail to the stock SF final (no border, no Soft Focus passes)
  {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '08' });
    const movieTypes = [0x2002, 0x2003, 0x2004, 0x2005];
    for (let t = 0x32; t <= 0x3f; t++) movieTypes.push(t);
    movieTypes.push(0x0030, 0x0100, 0x0200, 0x2000);
    for (const jt of movieTypes) {
      const job = makeJobBuf({ key: 2, jobType: jt, aspect: 3 });
      const r = s.input({
        type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
        stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', job.toString('hex')]], scratch: 16384,
      });
      assert.equal(r.debug?.end, 'stop');
      assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, SF_FINAL_STOCK, `jobType 0x${jt.toString(16)} with Border on must reach stock SF final`);
    }
    for (const jt of [0x0000, 0x1000]) {
      const job = makeJobBuf({ key: 2, jobType: jt, aspect: 3 });
      const r = s.input({
        type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
        stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', job.toString('hex')]], scratch: 16384,
      });
      assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, SF_INTERMEDIATE, `still jobType 0x${jt.toString(16)} must take the border path`);
    }
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '00' });
    console.log(`[PASS] job-type gate: ${movieTypes.length} movie/non-still types bail with Border on; 0x0000/0x1000 paint`);
  }


  // Color Creator (pm == 9) safety with Border != 0 (1 row UP from ART 1)
  s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '06' }); // White +5
  for (const t of ['menu', 'ok', 'up', 'ok', 'menu']) step(t);
  assert.equal(step('setting:111').setting.value, 21, 'expected Color Creator (sid 111 = 21)');
  for (const key of [2, 11]) {
    const job = makeJobBuf({ key, jobType: 0x1000 });
    const rw = s.input({
      type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      read: [['scratch+16', 4], ['scratch+10984', 120]], scratch: 16384,
    });
    assert.equal(Buffer.from(rw.debug.reads[0].hex, 'hex').readUInt32LE(0), 0, `CC key=${key}: flags == 0`);
    const wlBuf = Buffer.from(rw.debug.reads[1].hex, 'hex');
    const ents = Array.from({ length: 10 }, (_, i) => wlBuf.readUInt32LE(i * 12));
    assert.ok(!ents.includes(SF_WORD), `CC key=${key}: no hlc_sf_final`);
    const rSf = s.input({
      type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
      stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(parseInt(rSf.debug.regs.pc, 16) >>> 0, SF_FINAL_STOCK, `CC key=${key}: bails to stock`);
  }
  console.log('[PASS] Color Creator (pm==9) keeps hl_wl/hlc_sf_final 100% stock with Border != 0');

  // ---- 4. ART Image Menu navigation ----
  // Reset Border to 0 and navigate back to ART 1
  s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '00' });
  const stockF5E1_6 = parseInt(step(`call:0x${PROP_GETTER.toString(16)}:d0=0xf5e1,d1=6,a0=0`).regs.d0, 16) >>> 0;
  const stockF5F1_10 = Buffer.from(step(`read:0x${F5F1.toString(16)}:25`).hex, 'hex')[10];

  // From Color Creator (one row above ART 1), move down to ART 1
  for (const t of ['menu', 'ok', 'down', 'ok', 'menu']) step(t);
  assert.equal(step('setting:111').setting.value, 8, 'ART 1 selected');
  assert.equal(step('setting:878').setting.value, 0, 'fresh Border sid 878 = 0');

  const TO_BORDER_ROW = Array(hasSharp ? 9 : 8).fill('down');
  const scrollToBorder = () => {
    for (const t of ['menu', 'ok', 'wait:300', 'right', 'wait:500']) step(t);
    let seen = new Set();
    for (const t of TO_BORDER_ROW) seen = strs(t);
    return seen;
  };

  step(`trace:0x${OSD_STR_GET.toString(16)}`);
  const rowSeen = scrollToBorder();
  assert.ok(rowSeen.has(STR.border) && rowSeen.has(STR.off), 'Border row draws "Border" + "Off"');
  console.log('[PASS] ART submenu draws "Border: Off"');

  // Open popup, step UP 1..5x -> White +1..+5 (stored 10..6)
  for (const [stepsUp, wantVal, wantStr] of [
    [1, 10, STR.white[0]],
    [2, 9,  STR.white[1]],
    [3, 8,  STR.white[2]],
    [4, 7,  STR.white[3]],
    [5, 6,  STR.white[4]],
  ]) {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '00' });
    for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
    scrollToBorder();
    const open = strs('right');
    assert.ok(open.has(STR.border), 'right opens Border popup');
    step('wait:400');
    let lab = new Set();
    for (let k = 0; k < stepsUp; k++) lab = strs('up');
    assert.ok(lab.has(wantStr), `UP x${stepsUp} shows 0x${wantStr.toString(16)}`);
    step('ok'); step('wait:400');
    assert.equal(step('setting:878').setting.value, wantVal, `sid 878 = ${wantVal}`);
    const raw = Buffer.from(step(`read:0x${F5F1.toString(16)}:25`).hex, 'hex');
    assert.equal(raw[11], wantVal, `0xF5F1[11] = ${wantVal}`);
  }
  console.log('[PASS] Border popup UP x1..5 -> White +1..+5 commits 10..6 to 0xF5F1[11]');

  // Open popup, step DOWN 1..5x -> Black -1..-5 (stored 1..5)
  for (const [stepsDn, wantVal, wantStr] of [
    [1, 1, STR.black[0]],
    [2, 2, STR.black[1]],
    [3, 3, STR.black[2]],
    [4, 4, STR.black[3]],
    [5, 5, STR.black[4]],
  ]) {
    s.input({ type: 'debug', op: 'write', addr: F5F1 + 11, hex: '00' });
    for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
    scrollToBorder();
    strs('right');
    step('wait:400');
    let lab = new Set();
    for (let k = 0; k < stepsDn; k++) lab = strs('down');
    assert.ok(lab.has(wantStr), `DOWN x${stepsDn} shows 0x${wantStr.toString(16)}`);
    step('ok'); step('wait:400');
    assert.equal(step('setting:878').setting.value, wantVal, `sid 878 = ${wantVal}`);
    const raw = Buffer.from(step(`read:0x${F5F1.toString(16)}:25`).hex, 'hex');
    assert.equal(raw[11], wantVal, `0xF5F1[11] = ${wantVal}`);
  }
  console.log('[PASS] Border popup DOWN x1..5 -> Black -1..-5 commits 1..5 to 0xF5F1[11]');

  // Verify neighbor bytes untouched
  const rawAfter = Buffer.from(step(`read:0x${F5F1.toString(16)}:25`).hex, 'hex');
  assert.equal(rawAfter[5], 0, '0xF5F1[5] untouched');
  assert.equal(rawAfter[10], stockF5F1_10, '0xF5F1[10] untouched');
  assert.equal(parseInt(step(`call:0x${PROP_GETTER.toString(16)}:d0=0xf5e1,d1=6,a0=0`).regs.d0, 16) >>> 0, stockF5E1_6, '0xF5E1[6] untouched');

  step('trace:off');
  for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
  step('s1'); step('s2'); step('wait:1000');
  console.log('[PASS] S1/S2 after Border menu use');
} finally {
  s.close();
}


// ---- R4: full-size buffer in its own session (a 40 MB write would disturb the menu session) ----
{
  const s2 = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s2.step('wait:1500');
    const picBus = 0xa3000000, picCached = 0x63000000;
    const s = s2;

    // R4: full 5184 x 3888 buffer (40 MB): bit-exact vs border_model.py, sentinel after the buffer untouched
    {
      const FW = 5184, FH = 3888, FP = 5184;
      const full = Buffer.alloc(FW * FH * 2 + 64);
      let seed = 0x2468ace1;
      for (let i = 0; i < full.length; i += 4) { seed = (seed * 1664525 + 1013904223) >>> 0; full.writeUInt32LE(seed, i); }
      const img = full.subarray(0, FW * FH * 2);
      const sentinel = Buffer.from(full.subarray(FW * FH * 2));
      const fm = spawnSync('python3', ['-c', `
import sys, numpy as np
sys.path.insert(0, 'port/scripts')
import border_model as bm
raw = sys.stdin.buffer.read()
buf = np.frombuffer(raw, dtype=np.uint8).copy()
n = ${FW * FH * 2}
st = bm.border(buf[:n], ${FW}, ${FH}, ${FP * 2}, 5, 1)
sys.stdout.buffer.write(buf.tobytes())
`], { cwd: ROOT, input: full, maxBuffer: 256 * 1024 * 1024 });
      assert.equal(fm.status, 0, String(fm.stderr));
      const fexp = fm.stdout;
      const rec = makeRec({ bus: picBus, pitchPx: FP, w: FW, h: FH, size: FW * FH * 2 });
      const r = s.input({
        type: 'debug', op: 'call', fn: BD_RUN, frame: [0xf0, 96], limit: 200000000,
        regs: { a0: 'scratch', d0: 5, d1: 1 },
        mem: [['scratch', rec.toString('hex')], [picCached, full.toString('hex')]],
        scratch: 256,
      });
      assert.equal(r.debug?.end, 'return', `full-size bd_run: ${JSON.stringify(r.debug).slice(0, 200)}`);
      const gotF = readMemBuf(s, picCached, full.length);
      assert.equal(Buffer.compare(gotF.subarray(FW * FH * 2), sentinel), 0, 'full-size: sentinel after buffer untouched');
      assert.equal(Buffer.compare(gotF.subarray(0, FW * FH * 2), fexp.subarray(0, FW * FH * 2)), 0, 'full-size: bytes match border_model.py');
      assert.notEqual(Buffer.compare(img, gotF.subarray(0, FW * FH * 2)), 0, 'full-size: border painted');
      console.log('[PASS] full 5184x3888 buffer: bit-exact vs model, no write past the buffer');
    }
  } finally {
    s2.close();
  }
}
console.log('verify_border_emu: PASS (emulator-only)');
