#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_halation (#99) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Work-list dispatch (0x60362441 -> hl_wl -> 0x60363f99) & tile alloc (0x603624cd):
 *        - Bloom-only (effect_id=1, str=4, grain=0, key=2; key=11 Color Creator -> stock (#117)): sets job+16 == 0x80,
 *          pushes plain dev (0x60364af9) + Soft Focus passes (0x6036ac36, 0x6036ae23);
 *          gr_alloc returns 0 (does not enter 0x60363fab).
 *        - Halation + Grain composition (effect_id=2, str=4, tint=1, grain=2, key=2; key=11 Color Creator -> stock (#117)):
 *          sets job+16 == 0x80, builds GF Block-2 (entry2=0x60368bb8, mod2=0x60368b3f, entry3=0x60368dd3)
 *          + Soft Focus passes (0x6036ac36, 0x6036ae23), restores job+11308, and
 *          gr_alloc routes to 0x60363fab with GF_II_KEY.
 *        - Negative controls (effect_id=0, strength=0, flags=0x40, split=2, job12=2, job12=5 -> 40642,
 *          gated jobTypes 0x10/0x20/0x40/0x100/0x0030/0x0130, Natural sid 111=1, missing LOOKS.BIN):
 *          job+16 unchanged, no Soft Focus pass (0x6036ac36).
 *   2. Combiner 11 (0x603adcb8) & Combiner 12 (0x603add06) + Weight Fn (0x603ad6db):
 *        - Plain Bloom (effect_id=1, tint=0, str=1..5 -> w=942/881/819/748/666)
 *        - Tinted Halation (effect_id=2 tint=0->red, effect_id=1 tint=1..4 red/amber/warm/cool) ->
 *          Combiner 11 chroma spread B_c = min((b * k_c) >> 3, 1024), A_c = 1024 - B_c;
 *          Combiner 12 receives plain base w.
 *        - Clarity (effect_id=3, str=1..5 -> C11 A=1100..1420, signed negative B=-76..-396; C12 A=0, B=1024).
 *        - Stock Soft Focus (0x01010065) & Real ART Picture Mode selection (Pop Art II / Soft Focus).
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_halation/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_halation_card.bin');
const LOOKS = tp('e140_halation_looks.bin');

const GF_DEV_ENTRY = 0x60368bb8;
const GF_MOD_ENTRY = 0x60368b3f;
const GF_B2_OUT = 0x60368dd3;
const PLAIN_DEV_ENTRY = 0x60364af9;
const SF_PASS_1 = 0x6036ac36;
const SF_PASS_3 = 0x6036ae23;
const SF_KEY = 0x01010065;
const GF_II_KEY = 0x01020068;

const BLOOM_W = [942, 881, 819, 748, 666];
const CLARITY_W = [1100, 1180, 1260, 1340, 1420];
const TINT_K = {
  1: [4, 28],   // red
  2: [16, 24],  // amber
  3: [10, 16],  // warm
  4: [24, 6],   // cool
};

const LOOK_SPECS = [
  { name: 'BloomOff',  effect_id: 0, effect_strength: 0, bloom_tint: 0, grain: 0 }, // 0
  { name: 'Bloom4',    effect_id: 1, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 1
  { name: 'HaloRed4',  effect_id: 2, effect_strength: 4, bloom_tint: 1, grain: 0 }, // 2
  { name: 'Clarity4',  effect_id: 3, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 3
  { name: 'HaloGrain', effect_id: 2, effect_strength: 4, bloom_tint: 1, grain: 2 }, // 4
  { name: 'Bloom1',    effect_id: 1, effect_strength: 1, bloom_tint: 0, grain: 0 }, // 5
  { name: 'Bloom2',    effect_id: 1, effect_strength: 2, bloom_tint: 0, grain: 0 }, // 6
  { name: 'Bloom3',    effect_id: 1, effect_strength: 3, bloom_tint: 0, grain: 0 }, // 7
  { name: 'Bloom5',    effect_id: 1, effect_strength: 5, bloom_tint: 0, grain: 0 }, // 8
  { name: 'HaloDef',   effect_id: 2, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 9 (eff=2 tint=0 -> red)
  { name: 'HaloAmber', effect_id: 1, effect_strength: 4, bloom_tint: 2, grain: 0 }, // 10
  { name: 'HaloWarm',  effect_id: 1, effect_strength: 4, bloom_tint: 3, grain: 0 }, // 11
  { name: 'HaloCool',  effect_id: 1, effect_strength: 4, bloom_tint: 4, grain: 0 }, // 12
  { name: 'Clarity1',  effect_id: 3, effect_strength: 1, bloom_tint: 0, grain: 0 }, // 13
  { name: 'Clarity5',  effect_id: 3, effect_strength: 5, bloom_tint: 0, grain: 0 }, // 14
  { name: 'BadStr0',   effect_id: 1, effect_strength: 0, bloom_tint: 0, grain: 0 }, // 15
];

function ensureCard() {
  if (!fs.existsSync(BASE_CARD)) {
    const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
    });
    assert.equal(r.status, 0, r.stderr);
  }
  fs.copyFileSync(BASE_CARD, CARD);
}

function makeHalationLooks() {
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
specs = ${JSON.stringify(LOOK_SPECS)}
looks = []
for sp in specs:
    l = dict(DIAGNOSTIC_LOOKS[0])
    l.update(sp)
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `makeHalationLooks failed: ${r.stderr}`);
}

function navToColorCreatorHue(s, hueIdx) {
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok',
    'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `nav CC step ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21, 'expected Color Creator (sid 111 = 21)');
  assert.equal(s.step(`SET:617=${hueIdx}`).ok, true, `set hue ${hueIdx}`);
}

// ART Picture Mode rows below Color Creator: row n+1 = ART slot n = look n (row -1 = Color Creator).
// sid 111 is the filter, so variations share a value (Pop Art I/II = 8, ...).
const ART_SID111 = [8, 8, 9, 10, 10, 11, 12, 12, 13, 13, 13, 14, 14, 15, 15, 16];
let artRow = -1;
function gotoSlot(s, slot) {
  while (artRow < slot) { for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true); artRow++; }
  while (artRow > slot) { for (const t of ['ok', 'up', 'ok']) assert.equal(s.step(t).ok, true); artRow--; }
  const want = slot < 0 ? 21 : ART_SID111[slot];
  assert.equal(s.step('setting:111').setting.value, want, `expected ART slot ${slot} (sid 111 = ${want})`);
}

function makeJobBuf({ key = 2, jobType = 0x1000, flags = 0, job12 = 0, split = 0, entCount = 0, ent2 = 0 } = {}) {
  const job = Buffer.alloc(15520);
  job.writeUInt8(job12 & 0xff, 12);
  job.writeUInt32LE(flags >>> 0, 16);
  job.writeUInt16LE(jobType & 0xffff, 20);
  job.writeUInt8(split & 0xff, 25);
  job.writeUInt32LE(key >>> 0, 11308);
  job.writeUInt16LE(entCount & 0xffff, 11314);
  job.writeUInt32LE(ent2 >>> 0, 11008);
  return job;
}

function callWorkList(s, opts) {
  const job = makeJobBuf(opts);
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: 0x60362441,
    frame: [0xb0, 16],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', job.toString('hex')]],
    read: [
      ['scratch+16', 4],
      ['scratch+10984', 120],
      ['scratch+11308', 8],
    ],
    scratch: 16384,
  });
  assert.equal(r.debug?.ok, true, `0x60362441 call failed: ${JSON.stringify(r)}`);
  const flagsAfter = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
  const entriesBuf = Buffer.from(r.debug.reads[1].hex, 'hex');
  const meta = Buffer.from(r.debug.reads[2].hex, 'hex');
  return {
    ret: r.debug.regs.d0 >>> 0,
    flagsAfter,
    keyAfter: meta.readUInt32LE(0),
    countAfter: meta.readUInt16LE(6),
    entries: Array.from({ length: 10 }, (_, i) => entriesBuf.readUInt32LE(i * 12)),
    entry1: entriesBuf.readUInt32LE(12),
    entry2: entriesBuf.readUInt32LE(24),
    mod2: entriesBuf.readUInt32LE(28),
    entry3: entriesBuf.readUInt32LE(36),
  };
}

function probeScratch(s, size = 16384) {
  const r = s.input({
    type: 'debug', op: 'call', fn: 0x603624fd, frame: [0x20, 8],
    regs: { a0: 'scratch' }, scratch: size,
  });
  assert.equal(r.debug?.ok, true);
  return parseInt(r.debug.regs.a0, 16) >>> 0;
}

async function runWithSession(withLooks, fn) {
  const card = withLooks ? CARD : BASE_CARD;
  if (withLooks) {
    const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
    assert.equal(put.status, 0, put.stderr);
  }
  const s = await openSession({ model: 'E140', patch: [EDITS], card, say: () => {} });
  try {
    await fn(s);
  } finally {
    try { s.close(); } catch {}
  }
}

if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}; run build_em10iv.py --package-all first`);
ensureCard();
makeHalationLooks();

await runWithSession(true, async (s) => {
  s.step('wait:800');
  assert.equal(s.step('setting:111').setting.value, 1, 'initial mode must be Natural');
  const resNat = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(resNat.flagsAfter, 0, 'Natural must not set 0x80');
  assert.ok(!resNat.entries.includes(SF_PASS_1), 'Natural must not push Soft Focus pass');

  // 0. #115: Color Creator picture mode never takes the halation passes, whatever the job key
  //    (resolve_art_look: no look in CC; the RAW flow can run a key-2 sub-job, analysis/guess).
  navToColorCreatorHue(s, 1);
  for (const hue of [1, 4]) {
    assert.equal(s.step(`SET:617=${hue}`).ok, true);
    for (const key of [2, 11]) {
      const r = callWorkList(s, { key, jobType: 0x1000, flags: 0, job12: 0 });
      assert.equal(r.flagsAfter, 0, `CC picture mode hue=${hue} key=${key}: no 0x80 (#115)`);
      assert.notEqual(r.entry2, GF_DEV_ENTRY, `CC picture mode hue=${hue} key=${key}: no GF list (#115)`);
    }
  }
  console.log('  [PASS] #115: Color Creator picture mode -> no Soft Focus/GF passes for key 2 and key 11');

  // 1a. Bloom-only (Slot 1: effect_id=1, str=4, grain=0)
  gotoSlot(s, 1);
  {
    const rCc = callWorkList(s, { key: 11, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(rCc.flagsAfter, 0, 'bloom wl key=11 (Color Creator) must stay stock: no 0x80 (#117)');
    assert.equal(rCc.keyAfter, 11, 'bloom wl key=11 keeps key');
  }
  for (const key of [2]) {
    const rB = callWorkList(s, { key, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(rB.ret, 0, `bloom wl key=${key} ret`);
    assert.equal(rB.flagsAfter, 0x80, `bloom wl key=${key} sets job+16=0x80`);
    assert.equal(rB.keyAfter, key, `bloom wl key=${key} keeps key`);
    assert.equal(rB.entry1, PLAIN_DEV_ENTRY, `bloom wl key=${key} keeps plain dev entry`);
    const active = rB.entries.slice(0, rB.countAfter);
    for (const p of [SF_PASS_1, SF_PASS_3]) {
      assert.ok(active.includes(p), `bloom wl key=${key} missing SF pass 0x${p.toString(16)}: ${active.map((x) => x.toString(16))}`);
    }
    assert.notEqual(rB.entry2, GF_DEV_ENTRY, 'bloom-only must not push GF tile pass');
  }
  // Bloom-only alloc must return 0 without calling 0x60363fab
  {
    const job = makeJobBuf({ key: 2, job12: 0, entCount: 5, ent2: SF_PASS_1 });
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603624cd, frame: [0x20, 8], stops: [0x60363fab],
      regs: { a0: 'scratch', a1: 0, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'return', 'bloom-only alloc must not enter 0x60363fab');
    assert.equal(r.debug.regs.d0 & 0xffff, 0);
  }
  console.log('  [PASS] Bloom-only work-list (key=2 -> job+16=0x80 + SF passes 0x6036ac36/ae23; alloc=0)');

  // 1b. Halation + Grain composition (Slot 4: effect_id=2, str=4, tint=1, grain=2)
  gotoSlot(s, 4);
  {
    const rCc = callWorkList(s, { key: 11, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(rCc.flagsAfter, 0, 'halo+grain wl key=11 (Color Creator) must stay stock (#117)');
    assert.notEqual(rCc.entry2, GF_DEV_ENTRY, 'halo+grain wl key=11 must not build GF (#117)');
  }
  for (const key of [2]) {
    const rC = callWorkList(s, { key, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(rC.ret, 0, `halo+grain wl key=${key} ret`);
    assert.equal(rC.flagsAfter, 0x80, `halo+grain wl key=${key} sets job+16=0x80`);
    assert.equal(rC.keyAfter, key, `halo+grain wl key=${key} restores key`);
    assert.equal(rC.entry2, GF_DEV_ENTRY, `halo+grain wl key=${key} builds GF Block-2 entry2`);
    assert.equal(rC.mod2, GF_MOD_ENTRY, `halo+grain wl key=${key} mod2=0x60368b3f`);
    assert.equal(rC.entry3, GF_B2_OUT, `halo+grain wl key=${key} entry3=0x60368dd3`);
    const active = rC.entries.slice(0, rC.countAfter);
    for (const p of [SF_PASS_1, SF_PASS_3]) {
      assert.ok(active.includes(p), `halo+grain wl key=${key} missing SF pass 0x${p.toString(16)}`);
    }
  }
  {
    const job = makeJobBuf({ key: 2, job12: 0, entCount: 7, ent2: GF_DEV_ENTRY });
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603624cd, frame: [0x20, 8], stops: [0x60363fab],
      regs: { a0: 'scratch', a1: 0, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], read: [['scratch+11308', 4]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'stop', 'halo+grain alloc must route to 0x60363fab');
    assert.equal(Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0), GF_II_KEY);
  }
  console.log('  [PASS] Halation + Grain composition (0x80 + GF Block-2 + SF passes + tile alloc)');

  // 1c. Negative controls
  for (const [label, opts] of [
    ['flags=0x40', { key: 2, flags: 0x4000 }],
    ['split=2', { key: 2, split: 2 }],
    ['job12=2', { key: 2, job12: 2 }],
    ['type 0x10', { key: 2, jobType: 0x10 }],
    ['type 0x20', { key: 2, jobType: 0x20 }],
    ['type 0x40', { key: 2, jobType: 0x40 }],
    ['type 0x100', { key: 2, jobType: 0x100 }],
    ['LV 0x0030', { key: 2, jobType: 0x0030 }],
    ['LV 0x0130', { key: 2, jobType: 0x0130 }],
  ]) {
    const rN = callWorkList(s, opts);
    assert.equal(rN.flagsAfter, opts.flags || 0, `neg ${label} must not set 0x80`);
    assert.ok(!rN.entries.includes(SF_PASS_1), `neg ${label} must not push SF pass`);
  }
  for (const [slot, label] of [[0, 'effect_id=0'], [15, 'effect_strength=0']]) {
    gotoSlot(s, slot);
    const rN = callWorkList(s, { key: 2, jobType: 0x1000 });
    assert.equal(rN.flagsAfter, 0, `${label} must not set 0x80`);
    assert.ok(!rN.entries.includes(SF_PASS_1), `${label} must not push SF pass`);
  }
  // job12=5 preserves stock error 40642
  {
    const job = makeJobBuf({ key: 2, job12: 5 });
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.regs.d0 & 0xffff, 40642, 'job12=5 must return stock 40642');
  }
  console.log('  [PASS] Work-list negative controls (effect=0, str=0, flags=0x40, split=2, job12=2/5, gated types, LV, Natural)');

  // 2. Combiner 11 & 12 via real combiner dispatcher 0x603ad92e
  // E140 combiner selector (0x603c215c -> 0x603c241d -> 0x60530854):
  // kind=0 & req+1838==0x0402 -> Combiner 11 (0x603adcb8); 0x0403 -> Combiner 12 (0x603add06).
  const baseAddr = probeScratch(s, 16384);
  const runComb = (fnAddr, key) => {
    const reqType = fnAddr === 0x603adcb8 ? 0x0402 : 0x0403;
    const ctxAddr = baseAddr;
    const reqAddr = (baseAddr + 0x100) >>> 0;
    const bankAddr = (baseAddr + 0x900) >>> 0;
    const ctx = Buffer.alloc(64);
    ctx.writeUInt32LE(reqAddr, 4);
    ctx.writeUInt32LE(((bankAddr - 7364) >>> 0), 8);
    ctx.writeUInt32LE(key >>> 0, 52);
    const req = Buffer.alloc(1900); // covers req+16, +708, +1832, +1838
    req.writeUInt16LE(reqType, 1838);
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603ad92e, frame: [0xf0, 24],
      regs: { a0: ctxAddr, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [
        [ctxAddr, ctx.toString('hex')],
        [reqAddr, req.toString('hex')],
        [bankAddr, Buffer.alloc(200).toString('hex')],
      ],
      read: [[bankAddr, 192]],
      scratch: 16384,
    });
    assert.equal(r.debug?.ok, true, `combiner 0x${fnAddr.toString(16)} failed: ${JSON.stringify(r)}`);
    const b = Buffer.from(r.debug.reads[0].hex, 'hex');
    return {
      mode4: b.readUInt32LE(4),
      mode8: b.readUInt32LE(8),
      aY: b.readInt16LE(92),
      aCb: b.readInt16LE(94),
      aCr: b.readInt16LE(96),
      bY: b.readInt16LE(136),
      bCb: b.readInt16LE(138),
      bCr: b.readInt16LE(140),
    };
  };

  // 2a. Plain Bloom strengths 1..5 on Combiner 11 & 12
  for (const [hue, expW] of [[5, 942], [6, 881], [7, 819], [1, 748], [8, 666]]) {
    gotoSlot(s, hue);
    const expB = 1024 - expW;
    const cc11 = runComb(0x603adcb8, 11);
    assert.notDeepEqual([cc11.aY, cc11.aCb, cc11.aCr], [expW, expW, expW], `bloom hue=${hue} C11 key=11 (CC) must stay stock (#117)`);
    for (const key of [2]) {
      const c11 = runComb(0x603adcb8, key);
      assert.deepEqual([c11.aY, c11.aCb, c11.aCr], [expW, expW, expW], `bloom hue=${hue} C11 A`);
      assert.deepEqual([c11.bY, c11.bCb, c11.bCr], [expB, expB, expB], `bloom hue=${hue} C11 B`);
      const c12 = runComb(0x603add06, key);
      assert.deepEqual([c12.aY, c12.aCb, c12.aCr], [expB, expB, expB], `bloom hue=${hue} C12 A`);
      assert.deepEqual([c12.bY, c12.bCb, c12.bCr], [expW, expW, expW], `bloom hue=${hue} C12 B`);
    }
  }
  console.log('  [PASS] Plain Bloom C11/C12 (str 1..5 -> w=942/881/819/748/666, key=2; key=11 Color Creator -> stock (#117))');

  // 2b. Tinted Halation (effect_id=2 tint 0/1, effect_id=1 tint 2/3/4; str=4 -> w=748, b=276)
  for (const [hue, tintIdx] of [[9, 1], [2, 1], [10, 2], [11, 3], [12, 4]]) {
    gotoSlot(s, hue);
    const w = 748;
    const b = 1024 - w;
    const [kCb, kCr] = TINT_K[tintIdx];
    const bCb = Math.min((b * kCb) >> 3, 1024);
    const aCb = 1024 - bCb;
    const bCr = Math.min((b * kCr) >> 3, 1024);
    const aCr = 1024 - bCr;
    const c11 = runComb(0x603adcb8, 2);
    assert.deepEqual([c11.aY, c11.aCb, c11.aCr], [w, aCb, aCr], `halo hue=${hue} tint=${tintIdx} C11 A`);
    assert.deepEqual([c11.bY, c11.bCb, c11.bCr], [b, bCb, bCr], `halo hue=${hue} tint=${tintIdx} C11 B`);
    const c12 = runComb(0x603add06, 2);
    assert.deepEqual([c12.aY, c12.aCb, c12.aCr], [b, b, b], `halo hue=${hue} C12 stays plain A`);
    assert.deepEqual([c12.bY, c12.bCb, c12.bCr], [w, w, w], `halo hue=${hue} C12 stays plain B`);
  }
  console.log('  [PASS] Tinted Halation C11/C12 (red/amber/warm/cool + eff=2 default-red; C12 stays plain)');

  // 2c. Clarity (effect_id=3, str=1/4/5 -> C11 A=1100/1340/1420 + signed B=-76/-316/-396; C12 neutral)
  for (const [hue, expW] of [[13, 1100], [3, 1340], [14, 1420]]) {
    gotoSlot(s, hue);
    const expB = 1024 - expW;
    const c11 = runComb(0x603adcb8, 2);
    assert.deepEqual([c11.aY, c11.aCb, c11.aCr], [expW, expW, expW], `clarity hue=${hue} C11 A`);
    assert.deepEqual([c11.bY, c11.bCb, c11.bCr], [expB, expB, expB], `clarity hue=${hue} C11 B`);
    const c12 = runComb(0x603add06, 2);
    assert.deepEqual([c12.aY, c12.aCb, c12.aCr], [0, 0, 0], `clarity hue=${hue} C12 A neutral`);
    assert.deepEqual([c12.bY, c12.bCb, c12.bCr], [1024, 1024, 1024], `clarity hue=${hue} C12 B neutral`);
  }
  // effect_id=0 -> neutral 1024 on both C11/C12; stock Soft Focus (0x01010065) -> 600 (index 5 = 5+0 in 0x604ed57a)
  gotoSlot(s, 0);
  const cOff11 = runComb(0x603adcb8, 2);
  assert.deepEqual([cOff11.aY, cOff11.bY], [1024, 0], 'effect_id=0 C11 neutral');
  const cSf11 = runComb(0x603adcb8, SF_KEY);
  assert.deepEqual([cSf11.aY, cSf11.aCb, cSf11.bY], [600, 600, 424], 'stock Soft Focus (0x01010065) untouched (w=600)');
  console.log('  [PASS] Clarity C11/C12 (1100/1340/1420 + signed negative B; C12 neutral; stock SF w=600 preserved)');

  // 2d. Real ART Picture Mode selection (Pop Art II -> Slot 1 Bloom4, Soft Focus -> Slot 2 HaloRed4)
  gotoSlot(s, 1);
  const rArt1 = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(rArt1.flagsAfter, 0x80, 'Pop Art II (Slot 1 Bloom4) sets 0x80');
  assert.equal(runComb(0x603adcb8, 2).aY, 748, 'Pop Art II C11 Bloom4 w=748');

  gotoSlot(s, 2);
  const rArt2 = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(rArt2.flagsAfter, 0x80, 'Soft Focus (Slot 2 HaloRed4) sets 0x80');
  const cArt2 = runComb(0x603adcb8, 2);
  assert.deepEqual([cArt2.aY, cArt2.bCb, cArt2.bCr], [748, 138, 966], 'Soft Focus (Slot 2 HaloRed4) C11 red tint');
  console.log('  [PASS] Real ART Picture Mode selection (Pop Art II -> Bloom4, Soft Focus -> HaloRed4)');

  // 2e. #115: back in Color Creator on the Bloom4 look, the Soft Focus weight stays stock for key 2 too
  gotoSlot(s, -1);
  assert.equal(s.step('SET:617=1').ok, true);
  assert.notEqual(runComb(0x603adcb8, 2).aY, 748, 'CC picture mode key=2: C11 must not take the Bloom4 weight (#115)');
  console.log('  [PASS] #115: Color Creator picture mode -> stock Soft Focus weight for key 2');
});

// 3. Missing LOOKS.BIN -> 100% stock work-list fallback
await runWithSession(false, async (s) => {
  s.step('wait:800');
  const rMissing = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(rMissing.flagsAfter, 0, 'missing LOOKS.BIN must not set 0x80');
  assert.ok(!rMissing.entries.includes(SF_PASS_1), 'missing LOOKS.BIN must stay stock');
  console.log('  [PASS] Missing LOOKS.BIN -> stock fallback');
});

console.log('HALATION VERIFY PASS (emulator-only)');
