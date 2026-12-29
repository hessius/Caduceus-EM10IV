#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_grain (#98) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Work-list dispatch (0x60362441 -> gr_wl):
 *        - Active look with grain=2 and a plain ART/Natural still job (key=2)
 *          -> builds Grainy Film II Block-1 list
 *          (job+11314 >= 4, entry 2 == 0x60368bb8, mod 2 == 0x60368b3f,
 *          entry 3 == 0x60368f31), and restores original job+11308 key!
 *          (The look is picked by ART slot; the job key is set per call.)
 *        - #115: with Color Creator selected, a key-2 job stays stock too
 *          (resolve_art_look: no look in CC, whatever the key).
 *        - Color Creator jobs (key=11) never get grain (#117, CC capture crash
 *          #115) -> stock work-list at every grain level; ART grain 3 builds GF.
 *        - Negative controls (grain=0, job+16!=0, split mode +25=2, gated job
 *          types 0x10/0x20/0x40/0x100/0x0030/0x0130, missing LOOKS.BIN) ->
 *          stock 0x6037494c work-list (entry 2/3 != 0x60368bb8).
 *   2. Tile alloc dispatch (0x603624cd -> gr_alloc):
 *        - Job with Grainy Film list (entry 2 or entry 3 == 0x60368bb8) -> routes
 *          to 0x60363fab with job+11308 temporarily set to 0x01020068
 *          (verified at 0x60363fab entry).
 *        - Plain job (entry 2/3 != 0x60368bb8) -> returns 0 without hitting 0x60363fab.
 *        - job+12 != 0 (e.g. 5) -> returns stock error 40642.
 *   3. Tile free dispatch (0x60362502 -> gr_free):
 *        - job+12 == 0 and job+14224 != 0 -> routes to 0x60363fb4.
 *        - job+12 == 0 and job+14224 == 0 -> returns without hitting 0x60363fb4.
 *   4. Combiner selector (0x603c215c -> gr_sel):
 *        - (key=2, kind=0, stage=0x0100) -> 1; (key=11, kind=0, stage=0x0100) -> 0 (#117)
 *        - (key=2, kind=0, stage=0) -> 0
 *        - (key=2, kind=3, stage=0x0100) -> 0 (never Combiner 1 on kind 3)
 *        - (key=2, kind=3, stage=0x0101) -> 0
 *        - (key=0x01010068, kind=0, stage=0x0100) -> 1 (stock Grainy Film)
 *   5. Combiner dispatcher (0x603ad92e -> Combiner 1 -> gr_c1):
 *        - Active look grain=1/2/3 (key=2) -> full colour chroma; key=11 -> stock Combiner 0
 *          (+92=0x04000400, +96=1024) + Y-only grain (+136=160/352/640, +140=0)
 *        - Stock Grainy Film (0x01010068) -> stock monochrome (+92=1024, +96=0, +136=1024)
 *        - Stock plain (key=2, stage=0) -> Combiner 0 default (+4=0x00200000, +8=0)
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_grain/edits.json');
const GRAIN_MODE = process.env.E140_GRAIN_MODE || 'both';
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_grain_card.bin');
const LOOKS = tp('e140_grain_looks.bin');

const GF_II_KEY = 0x01020068;
const GF_I_KEY = 0x01010068;
const GF_DEV_ENTRY = 0x60368bb8;
const GF_MOD_ENTRY = 0x60368b3f;
const GF_OUT_ENTRY = 0x60368f31;

function ensureCard() {
  if (!fs.existsSync(BASE_CARD)) {
    const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
    });
    assert.equal(r.status, 0, r.stderr);
  }
  fs.copyFileSync(BASE_CARD, CARD);
}

function makeGrainLooks() {
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(4):
    l = dict(DIAGNOSTIC_LOOKS[0])
    l['name'] = f'Grain{i}'
    l['grain'] = i
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `makeGrainLooks failed: ${r.stderr}`);
}

function navToColorCreatorHue(s, hueIdx) {
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok',
    'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `nav CC step ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21, 'expected Color Creator (sid 111 = 21)');
  assert.equal(s.step(`SET:617=${hueIdx}`).ok, true, `set hue ${hueIdx}`);
}

// ART Picture Mode rows below Color Creator: slot n = look n (Grain n). Row -1 = Color Creator.
const ART_SID111 = [8, 8, 9, 10]; // sid 111 = filter (Pop Art I and II are both 8)
let artRow = -1;
function gotoSlot(s, slot) {
  while (artRow < slot) { for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true); artRow++; }
  while (artRow > slot) { for (const t of ['ok', 'up', 'ok']) assert.equal(s.step(t).ok, true); artRow--; }
  assert.equal(s.step('setting:111').setting.value, ART_SID111[slot], `expected ART slot ${slot} (sid 111 = ${ART_SID111[slot]})`);
}

function makeJobBuf({ key = 2, jobType = 0x1000, flags = 0, job12 = 0, split = 0, entCount = 0, ent2 = 0, ent3 = 0, tileObj = 0 } = {}) {
  const job = Buffer.alloc(15520);
  job.writeUInt8(job12 & 0xff, 12);
  job.writeUInt32LE(flags >>> 0, 16);
  job.writeUInt16LE(jobType & 0xffff, 20);
  job.writeUInt8(split & 0xff, 25);
  job.writeUInt32LE(key >>> 0, 11308);
  job.writeUInt16LE(entCount & 0xffff, 11314);
  job.writeUInt32LE(ent2 >>> 0, 11008);
  job.writeUInt32LE(ent3 >>> 0, 11020);
  job.writeUInt32LE(tileObj >>> 0, 14224);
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
      ['scratch+10984', 84],
      ['scratch+11308', 8],
    ],
    scratch: 16384,
  });
  assert.equal(r.debug?.ok, true, `0x60362441 call failed: ${JSON.stringify(r)}`);
  const entries = Buffer.from(r.debug.reads[0].hex, 'hex');
  const meta = Buffer.from(r.debug.reads[1].hex, 'hex');
  return {
    ret: r.debug.regs.d0 >>> 0,
    keyAfter: meta.readUInt32LE(0),
    countAfter: meta.readUInt16LE(6),
    entries: Array.from({ length: 7 }, (_, i) => entries.readUInt32LE(i * 12)),
    entry2: entries.readUInt32LE(24),
    mod2: entries.readUInt32LE(28),
    entry3: entries.readUInt32LE(36),
    mod3: entries.readUInt32LE(40),
    entry4: entries.readUInt32LE(48),
  };
}

if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}; run build_em10iv.py --package-all first`);
ensureCard();
makeGrainLooks();

// Helper to allocate a scratch page in session and test pointer-linked structs reliably.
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

// Discover scratch address via a tiny probe call on each session.
function probeScratch(s, size = 16384) {
  const r = s.input({
    type: 'debug', op: 'call', fn: 0x603624fd, frame: [0x20, 8],
    regs: { a0: 'scratch' }, scratch: size,
  });
  assert.equal(r.debug?.ok, true);
  return parseInt(r.debug.regs.a0, 16) >>> 0;
}

await runWithSession(true, async (s) => {
  s.step('wait:800');
  assert.equal(s.step('setting:111').setting.value, 1, 'initial mode must be Natural (sid 111 = 1)');
  const resNat = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.notEqual(resNat.entry2, GF_DEV_ENTRY, 'Natural (sid 111=1) must stay stock');

  navToColorCreatorHue(s, 2); // Grain2 -> grain=2

  if (GRAIN_MODE !== 'both') {
    const resCcMode = callWorkList(s, { key: 11, jobType: 0x1000 });
    for (const tok of ['ok', 'down', 'ok', 'ok', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `step to Pop Art II ${tok}`);
    }
    assert.equal(s.step('setting:111').setting.value, 8, 'expected Pop Art II (sid 111 = 8)');
    const resArtMode = callWorkList(s, { key: 2, jobType: 0x1000 });
    if (GRAIN_MODE === 'art-mode') {
      assert.notEqual(resCcMode.entry2, GF_DEV_ENTRY, 'art-mode must keep Color Creator stock');
      assert.equal(resArtMode.entry2, GF_DEV_ENTRY, 'art-mode must apply grain on ART slot 1');
    } else if (GRAIN_MODE === 'color-wheel') {
      assert.notEqual(resCcMode.entry2, GF_DEV_ENTRY, 'Color Creator jobs never get grain (#117)');
      assert.notEqual(resArtMode.entry2, GF_DEV_ENTRY, 'color-wheel must keep ART stock');
    } else {
      throw new Error(`unknown E140_GRAIN_MODE: ${GRAIN_MODE}`);
    }
    console.log(`  [PASS] Entry-point isolation (${GRAIN_MODE})`);
    return;
  }

  // 0. #115: Color Creator picture mode never gets grain, whatever the job key. The RAW flow
  //    can run a key-2 sub-job in CC (analysis/guess); camera: base + grain froze a CC look
  //    RAW+JPEG capture (phase4 §18 E1). resolve_art_look returns "no look" in CC.
  for (const key of [2, 11]) {
    for (const opts of [{}, { flags: 0x80 }]) {
      const r = callWorkList(s, { key, jobType: 0x1000, ...opts });
      assert.notEqual(r.entry2, GF_DEV_ENTRY, `CC picture mode key=${key} ${JSON.stringify(opts)} grain=2 must stay stock (#115)`);
      assert.notEqual(r.entry3, GF_DEV_ENTRY, `CC picture mode key=${key} ${JSON.stringify(opts)} grain=2 must stay stock (#115)`);
      assert.equal(r.keyAfter, key, 'CC job key untouched');
    }
  }
  assert.equal(s.step('SET:617=3').ok, true); // CC look grain=3
  for (const key of [2, 11]) {
    const r = callWorkList(s, { key, jobType: 0x1000 });
    assert.notEqual(r.entry2, GF_DEV_ENTRY, `CC picture mode key=${key} grain=3 must stay stock (#115)`);
  }
  assert.equal(s.step('SET:617=2').ok, true);
  console.log('  [PASS] #115: Color Creator picture mode -> stock work-list for key 2 and key 11 (grain 2/3, +0x80)');

  gotoSlot(s, 2); // Soft Focus = look 2 (grain=2)

  // 1. Work-list dispatch positive (ART slot, key=2); key=11 jobs stay stock (#117)
  {
    const resCc = callWorkList(s, { key: 11, jobType: 0x1000, flags: 0, job12: 0 });
    assert.notEqual(resCc.entry2, GF_DEV_ENTRY, 'CC job (key=11) grain=2 must stay stock (#117)');
    assert.notEqual(resCc.entry3, GF_DEV_ENTRY, 'CC job (key=11) grain=2 must stay stock (#117)');
    assert.equal(resCc.keyAfter, 11, 'CC job key untouched');
  }
  for (const key of [2]) {
    const res = callWorkList(s, { key, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(res.ret, 0, `wl key=${key} ret`);
    assert.equal(res.keyAfter, key, `wl key=${key} must restore job+11308`);
    assert.ok(res.countAfter >= 4, `wl key=${key} count ${res.countAfter}`);
    assert.equal(res.entry2, GF_DEV_ENTRY, `wl key=${key} entry2=0x60368bb8`);
    assert.equal(res.mod2, GF_MOD_ENTRY, `wl key=${key} mod2=0x60368b3f`);
    assert.equal(res.entry3, GF_OUT_ENTRY, `wl key=${key} entry3=0x60368f31`);
  }
  console.log('  [PASS] Work-list dispatch (ART slot, key=2, grain=2 -> 0x60368bb8/0x60368b3f/0x60368f31, key restored; key=11 -> stock)');

  // 1a2. Grain level 3: key 11 stays stock, ART builds the GF list
  gotoSlot(s, 3); // Pale & Light I = look 3 (grain=3)
  {
    const resCc3 = callWorkList(s, { key: 11, jobType: 0x1000, flags: 0, job12: 0 });
    assert.notEqual(resCc3.entry2, GF_DEV_ENTRY, 'CC grain=3 must stay stock (GF texture disabled)');
    assert.notEqual(resCc3.entry3, GF_DEV_ENTRY, 'CC grain=3 must stay stock');
  }
  {
    const resArt3 = callWorkList(s, { key: 2, jobType: 0x1000, flags: 0, job12: 0 });
    assert.equal(resArt3.entry2, GF_DEV_ENTRY, 'ART grain=3 must still build the GF list');
    assert.equal(resArt3.entry3, GF_OUT_ENTRY, 'ART grain=3 entry3 must be the GF output entry');
  }
  gotoSlot(s, 2); // back to grain=2 for the negative controls
  console.log('  [PASS] Work-list dispatch grain 3 (key 11 -> stock, ART -> GF)');

  // 1b. Work-list negative controls (note 0x80 Soft Focus flag is allowed for Halation composition)
  for (const [label, opts] of [
    ['flags!=0 (0x4000)', { key: 2, flags: 0x4000 }],
    ['split==2', { key: 2, split: 2 }],
    ['job12==2', { key: 2, job12: 2 }],
    ['type 0x10', { key: 2, jobType: 0x10 }],
    ['type 0x20', { key: 2, jobType: 0x20 }],
    ['type 0x40', { key: 2, jobType: 0x40 }],
    ['type 0x100', { key: 2, jobType: 0x100 }],
    ['LV 0x0030', { key: 2, jobType: 0x0030 }],
    ['LV 0x0130', { key: 2, jobType: 0x0130 }],
  ]) {
    const res = callWorkList(s, opts);
    assert.notEqual(res.entry2, GF_DEV_ENTRY, `wl negative ${label} entry2 must stay stock`);
    assert.notEqual(res.entry3, GF_DEV_ENTRY, `wl negative ${label} entry3 must stay stock`);
  }
  const resSf = callWorkList(s, { key: 2, jobType: 0x1000, flags: 0x80 });
  assert.equal(resSf.entry2, GF_DEV_ENTRY, 'wl flags=0x80 + grain=2 must compose GF Block-2');
  assert.ok(resSf.entries.slice(0, resSf.countAfter).includes(0x6036ac36), 'wl flags=0x80 + grain=2 must push Soft Focus pass');
  gotoSlot(s, 0); // Pop Art I = look 0 (grain=0)
  const resOff = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.notEqual(resOff.entry2, GF_DEV_ENTRY, 'wl grain=0 entry2 must stay stock');
  assert.notEqual(resOff.entry3, GF_DEV_ENTRY, 'wl grain=0 entry3 must stay stock');
  console.log('  [PASS] Work-list negative controls (grain=0, flags!=0, split=2, job12=2, gated types, LV)');

  // 2. Tile alloc dispatch (Hook B)
  // 2a. Plain job -> returns 0 without hitting 0x60363fab
  {
    const job = makeJobBuf({ key: 11, job12: 0, entCount: 3, ent2: 0, ent3: 0 });
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603624cd, frame: [0x20, 8], stops: [0x60363fab],
      regs: { a0: 'scratch', a1: 0, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'return', 'plain alloc must not stop at 0x60363fab');
    assert.equal(r.debug.regs.d0 & 0xffff, 0);
  }
  // 2b. job12 == 5 -> returns 40642
  {
    const job = makeJobBuf({ key: 11, job12: 5, entCount: 5, ent2: GF_DEV_ENTRY });
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603624cd, frame: [0x20, 8], stops: [0x60363fab],
      regs: { a0: 'scratch', a1: 0, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'return');
    assert.equal(r.debug.regs.d0 & 0xffff, 40642);
  }
  // 2c. Grainy Film list job (entry 2 or entry 3) -> hits 0x60363fab with job+11308 == GF_II_KEY
  for (const [label, opts] of [
    ['entry2', { key: 11, job12: 0, entCount: 5, ent2: GF_DEV_ENTRY }],
    ['entry3', { key: 11, job12: 0, entCount: 6, ent3: GF_DEV_ENTRY }],
  ]) {
    const job = makeJobBuf(opts);
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603624cd, frame: [0x20, 8], stops: [0x60363fab],
      regs: { a0: 'scratch', a1: 0, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      read: [['scratch+11308', 4]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'stop', `grain alloc (${label}) must route to 0x60363fab`);
    const tmpKey = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
    assert.equal(tmpKey, GF_II_KEY, `job+11308 must be GF_II_KEY at 0x60363fab entry (${label})`);
  }
  console.log('  [PASS] Tile alloc dispatch (entry2 & entry3 -> 0x60363fab w/ GF_II_KEY; plain -> 0; job12=5 -> 40642)');

  // 3. Tile free dispatch (Hook C)
  {
    const jobNoTile = makeJobBuf({ job12: 0, tileObj: 0 });
    const r0 = s.input({
      type: 'debug', op: 'call', fn: 0x60362502, frame: [0x00, 4], stops: [0x60363fb4],
      regs: { a0: 'scratch' }, mem: [['scratch', jobNoTile.toString('hex')]], scratch: 16384,
    });
    assert.equal(r0.debug?.end, 'return', 'free with tileObj=0 must not call 0x60363fb4');

    const jobTile = makeJobBuf({ job12: 0, tileObj: 0xa2736190 });
    const r1 = s.input({
      type: 'debug', op: 'call', fn: 0x60362502, frame: [0x00, 4], stops: [0x60363fb4],
      regs: { a0: 'scratch' }, mem: [['scratch', jobTile.toString('hex')]], scratch: 16384,
    });
    assert.equal(r1.debug?.end, 'stop', 'free with tileObj!=0 must route to 0x60363fb4');

    const jobGfNoTile = makeJobBuf({ job12: 1, tileObj: 0 });
    const r2 = s.input({
      type: 'debug', op: 'call', fn: 0x60362502, frame: [0x00, 4], stops: [0x60363fb4],
      regs: { a0: 'scratch' }, mem: [['scratch', jobGfNoTile.toString('hex')]], scratch: 16384,
    });
    assert.equal(r2.debug?.end, 'stop', 'free with job12==1 must preserve stock route to 0x60363fb4');
  }
  console.log('  [PASS] Tile free dispatch (tileObj!=0 & job12==1 -> 0x60363fb4; job12==0 & tileObj==0 -> skip)');

  // 4 & 5. Combiner selector (0x603c215c) & Combiner dispatcher (0x603ad92e)
  // Probe scratch address for pointer-linked ctx/req/bank structs.
  const baseAddr = probeScratch(s, 16384);
  const runSel = (key, kind, stage) => {
    const ctxAddr = baseAddr;
    const reqAddr = (baseAddr + 0x100) >>> 0;
    const ctx = Buffer.alloc(64);
    ctx.writeUInt32LE(reqAddr, 4);
    ctx.writeUInt32LE(key >>> 0, 52);
    const req = Buffer.alloc(32);
    req.writeUInt16LE(stage & 0xffff, 12);
    req.writeUInt8(kind & 0xff, 16);
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603c215c, frame: [0x20, 8],
      regs: { a0: ctxAddr, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [[ctxAddr, ctx.toString('hex')], [reqAddr, req.toString('hex')]],
      scratch: 16384,
    });
    assert.equal(r.debug?.ok, true, `sel failed: ${JSON.stringify(r)}`);
    return r.debug.regs.d0 & 0xff;
  };
  assert.equal(runSel(2, 0, 0x0100), 1, 'sel key=2 kind=0 0x0100 -> 1');
  assert.equal(runSel(11, 0, 0x0100), 0, 'sel key=11 (Color Creator) kind=0 0x0100 -> stock 0 (#117)');
  assert.equal(runSel(2, 0, 0), 0, 'sel key=2 kind=0 stage=0 -> 0');
  assert.equal(runSel(2, 3, 0x0100), 0, 'sel key=2 kind=3 0x0100 -> 0');
  assert.equal(runSel(2, 3, 0x0101), 0, 'sel key=2 kind=3 0x0101 -> 0');
  assert.equal(runSel(GF_I_KEY, 0, 0x0100), 1, 'sel stock GF_I kind=0 0x0100 -> 1');
  console.log('  [PASS] Combiner selector (key=2 kind=0 stage=0x0100 -> 1; key=11 CC -> 0; kind=3/stage=0 -> 0; stock GF -> 1)');

  const runComb = (key, kind, stage) => {
    const ctxAddr = baseAddr;
    const reqAddr = (baseAddr + 0x100) >>> 0;
    const bankAddr = (baseAddr + 0x200) >>> 0;
    const ctx = Buffer.alloc(64);
    ctx.writeUInt32LE(reqAddr, 4);
    ctx.writeUInt32LE(((bankAddr - 7364) >>> 0), 8);
    ctx.writeUInt32LE(key >>> 0, 52);
    const req = Buffer.alloc(32);
    req.writeUInt16LE(stage & 0xffff, 12);
    req.writeUInt8(kind & 0xff, 16);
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
    assert.equal(r.debug?.ok, true, `combiner dispatch failed: ${JSON.stringify(r)}`);
    const b = Buffer.from(r.debug.reads[0].hex, 'hex');
    return {
      mode4: b.readUInt32LE(4),
      mode8: b.readUInt32LE(8),
      aGain88: b.readUInt32LE(88),
      aYCb92: b.readUInt32LE(92),
      aCr96: b.readUInt32LE(96),
      bGain132: b.readUInt32LE(132),
      bYCb136: b.readUInt32LE(136),
      bCr140: b.readUInt32LE(140),
    };
  };

  for (const [hue, expGain] of [[1, 160], [2, 352], [3, 640]]) {
    gotoSlot(s, hue);
    const cCc = runComb(11, 0, 0x0100);
    assert.equal(cCc.mode4, 0x00200000, `hue=${hue} key=11 (CC) must keep stock Combiner 0 (#117)`);
    assert.equal(cCc.mode8, 0, `hue=${hue} key=11 (CC) stock Combiner 0`);
    for (const key of [2]) {
      const c = runComb(key, 0, 0x0100);
      assert.equal(c.mode4, 0x00200001);
      assert.equal(c.mode8, 3822);
      assert.equal(c.aGain88, 0x002a0000);
      assert.equal(c.aYCb92, 0x04000400, `hue=${hue} key=${key} A_Y/A_Cb full colour`);
      assert.equal(c.aCr96, 1024, `hue=${hue} key=${key} A_Cr full colour`);
      assert.equal(c.bGain132, 0x002a0000);
      assert.equal(c.bYCb136, expGain, `hue=${hue} key=${key} B_Y=${expGain}, B_Cb=0`);
      assert.equal(c.bCr140, 0, `hue=${hue} key=${key} B_Cr=0`);
    }
  }
  const cStockGF = runComb(GF_I_KEY, 0, 0x0100);
  assert.equal(cStockGF.mode4, 0x00200001);
  assert.equal(cStockGF.aYCb92, 1024, 'stock GF remains monochrome (+92=1024)');
  assert.equal(cStockGF.aCr96, 0);
  assert.equal(cStockGF.bYCb136, 1024);

  const cPlain = runComb(2, 0, 0);
  assert.equal(cPlain.mode4, 0x00200000);
  assert.equal(cPlain.mode8, 0);
  console.log('  [PASS] Combiner 1 setup (grain 1/2/3 -> B_Y=160/352/640 + colour chroma; stock GF/plain preserved)');

  // 5b. Real ART Picture Mode selection (Pop Art I grain=0, Pop Art II grain=1, Soft Focus grain=2)
  gotoSlot(s, 0);
  const resArt0 = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.notEqual(resArt0.entry2, GF_DEV_ENTRY, 'Pop Art I (slot 0, grain=0) must stay stock');
  gotoSlot(s, 1);
  const resArt1 = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(resArt1.entry2, GF_DEV_ENTRY, 'Pop Art II (slot 1, grain=1) must build grain work list');
  const cArt1 = runComb(2, 0, 0x0100);
  assert.equal(cArt1.bYCb136, 160, 'Pop Art II (grain=1) Combiner 1 B_Y=160');
  gotoSlot(s, 2);
  const resArt2 = callWorkList(s, { key: 2, jobType: 0x1000 });
  assert.equal(resArt2.entry2, GF_DEV_ENTRY, 'Soft Focus (slot 2, grain=2) must build grain work list');
  const cArt2 = runComb(2, 0, 0x0100);
  assert.equal(cArt2.bYCb136, 352, 'Soft Focus (grain=2) Combiner 1 B_Y=352');
  console.log('  [PASS] Real ART Picture Mode selection (Natural/PopArtI stock; PopArtII=160, SoftFocus=352)');
});

if (GRAIN_MODE === 'both') {
  // 6. Missing LOOKS.BIN -> 100% stock work-list fallback
  await runWithSession(false, async (s) => {
    s.step('wait:800');
    const res = callWorkList(s, { key: 2, jobType: 0x1000 });
    assert.notEqual(res.entry2, GF_DEV_ENTRY, 'missing LOOKS.BIN entry2 must stay stock');
    assert.notEqual(res.entry3, GF_DEV_ENTRY, 'missing LOOKS.BIN entry3 must stay stock');
    console.log('  [PASS] Missing LOOKS.BIN -> stock fallback');
  });
}

console.log('GRAIN VERIFY PASS (emulator-only)');
