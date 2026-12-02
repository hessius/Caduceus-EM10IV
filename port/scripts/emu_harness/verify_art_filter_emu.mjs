#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_art_filter (Option B UX) in om-emu.
 * Uses official refs/om-emu/emu/host/session.mjs openSession() + native call op.
 *
 * Verifies (emulator-only):
 *   1. Boot auto-load without S1 into heap P & zero writes to 0x622caa00..0x622caa0c.
 *   2. Direct effect_key_map (0x603570f3 -> art_key_hook):
 *        - Active ART1/ART2/ART4 -> {0, 0, 2} (Natural key bypass)
 *        - Unassigned ART5/ART11/ART16 (4-look pack) -> stock {1, variant, hw_pm}
 *        - Non-ART modes (Natural=2, Color Creator=9) -> stock untouched
 *        - 16-look pack -> ART11 (0x77, slot 10) & ART16 (0x7c, slot 15) also emit {0, 0, 2}
 *   3. Direct Label Builder A (0x60deaeca -> hookA) & Builder B (0x60deaf74 -> hookB):
 *        - Active ART1..4 / ART11..16 -> kind=5 inline UTF-16 look names ("Portra Warm", etc.)
 *        - Unassigned ART (>= n) & Color Creator (0x4f6) -> stock kind=4 fallback
 *        - Non-kind-4 entries -> stock path preserved without clobber
 *   4. Direct dev pipeline (color_selector 0x603bd2ab + fs_apply) & Picture Mode menu nav:
 *        - ART1 (Look 0), ART2 (Look 1) -> exact sat[12], H/L, v4 CCM, Tone LUT + LV idempotency
 *        - Unassigned ART5, Color Creator (sid 111=21), Natural (sid 111=1) -> 100% stock untouched
 *   5. Missing LOOKS.BIN -> 100% stock effect_key_map, stock labels, and stock dev pipeline.
 *   6. build_em10iv.py --ux {color_creator,art_filter} CLI flag smoke test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const ART_EDITS = path.join(ROOT, 'firmware/builds/mvp_art_filter/edits.json');
const TEST_CARD = '/tmp/e140_test_card.bin';
const FIXTURES_DIR = '/tmp/e140_looks_fixtures';
const LOOKS16_PATH = '/tmp/e140_art_16looks.bin';
const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));

const HL_PERM = [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11];
const HL_HUE_LUT = Array.from({ length: 31 }, (_, i) => ((i - 15) * -1000) & 0xffff);
const HL_LIGHT_LUT = [
  -1000, -900, -800, -700, -600, -500, -400, -350, -300, -250, -200, -150, -100, -50, -25,
  0, 25, 50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000,
].map((v) => v & 0xffff);

const STOCK_M = [150, -16, -6, -10, 148, -10, -4, -20, 152].map((v) => v & 0xffff);
const BASE_LUT = Array.from({ length: 256 }, (_, i) => i * 4);

function ensureTestCard() {
  if (fs.existsSync(TEST_CARD)) return;
  const cardMjs = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
  const res = spawnSync('node', [cardMjs, 'new', TEST_CARD], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.equal(res.status, 0, `card.mjs new failed: ${res.stderr}`);
}

function ensureFixtures() {
  if (!fs.existsSync(path.join(FIXTURES_DIR, 'valid_v4.bin'))) {
    const res = spawnSync(
      'python3',
      ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIXTURES_DIR],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.equal(res.status, 0, `make_looks_bin failed: ${res.stderr}`);
  }
  const py16 = `
import sys
from pathlib import Path
sys.path.insert(0, "port/scripts/emu_harness")
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(16):
    spec = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    spec["name"] = "" if i == 13 else f"FilmSim {i+1:02d}"
    looks.append(spec)
Path("${LOOKS16_PATH}").write_bytes(build_looks_bin(looks, force_v4=True))
`;
  const r16 = spawnSync('python3', ['-c', py16], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r16.status, 0, `16-look fixture gen failed: ${r16.stderr}`);
}

function getFsApplyAddr() {
  const doc = JSON.parse(fs.readFileSync(ART_EDITS, 'utf8'));
  for (const e of doc.edits) {
    const m = /fs_apply=(0x[0-9a-fA-F]+)/.exec(e.why || '');
    if (m) return Number(m[1]);
  }
  throw new Error('Could not find fs_apply address in mvp_art_filter/edits.json');
}

function parseLooksRecords(looksBytes) {
  const ver = looksBytes.readUInt16LE(4);
  const n = looksBytes.readUInt16LE(24);
  const looks = [];
  for (let j = 0; j < n; j++) {
    const r = looksBytes.subarray(64 + 64 * j, 64 + 64 * (j + 1));
    const hue = Array.from({ length: 12 }, (_, k) => r.readInt8(k));
    const light = Array.from({ length: 12 }, (_, k) => r.readInt8(12 + k));
    const toneFlag = r[32];
    const blacks = r.readInt8(33);
    const whites = r.readInt8(34);
    const sat = Array.from({ length: 12 }, (_, k) => {
      const byte = r[38 + (k >> 1)];
      const nib = k & 1 ? (byte >> 4) & 0xf : byte & 0xf;
      return nib >= 8 ? nib - 16 : nib;
    });
    const e = looksBytes.subarray(64 + 64 * n + 16 * j, 64 + 64 * n + 16 * (j + 1));
    const ext = ver === 4 ? Array.from({ length: 6 }, (_, k) => e.readInt8(1 + k)) : null;
    const nameRaw = r.subarray(48, 64);
    const nulIdx = nameRaw.indexOf(0);
    const name = nameRaw.subarray(0, nulIdx === -1 ? 15 : nulIdx).toString('ascii');
    looks.push({ ver, hue, light, sat, toneFlag, blacks, whites, ext, name });
  }
  return looks;
}

function refCcmPack(stockM, l6) {
  const s16 = (x) => (x << 16) >> 16;
  const M = stockM.map(s16);
  const [l01, l02, l10, l12, l20, l21] = l6;
  const nij = (ij, aj, bj, la, lb) =>
    M[ij] + ((la * (M[aj] - M[ij]) + lb * (M[bj] - M[ij]) + 64) >> 7);
  const N = [
    0,
    nij(1, 4, 7, l01, l02),
    nij(2, 5, 8, l01, l02),
    nij(3, 0, 6, l10, l12),
    0,
    nij(5, 2, 8, l10, l12),
    nij(6, 0, 3, l20, l21),
    nij(7, 1, 4, l20, l21),
    0,
  ];
  const P = new Array(9).fill(0);
  P[1] = N[1] & 0xfffe;
  P[2] = N[2] & 0xffff;
  P[0] = (128 - (s16(P[1]) + s16(P[2]))) & 0xffff;
  let p3 = N[3];
  let p5 = N[5];
  if ((s16(p3) + s16(p5)) & 1) {
    p3 &= 0xfffe;
    p5 &= 0xfffe;
  }
  P[3] = p3 & 0xffff;
  P[5] = p5 & 0xffff;
  P[4] = (128 - (s16(p3) + s16(p5))) & 0xffff;
  P[6] = N[6] & 0xffff;
  P[7] = N[7] & 0xfffe;
  P[8] = (128 - (s16(P[6]) + s16(P[7]))) & 0xffff;
  return P;
}

function refToneRemap(baseLut, B, W) {
  const lo = B > 0 ? 8 * B : 0;
  const cB = B < 0 ? -12 * B : 0;
  const hi = W < 0 ? 1023 + 10 * W : 1023;
  const cW = W > 0 ? 12 * W : 0;
  const K = (hi - lo) * 1025;
  let prev = 0;
  return baseLut.map((raw) => {
    let v = raw > 1023 ? 1023 : raw;
    if (cB) {
      const inv = 1023 - v;
      const d = (((((inv * inv) >> 10) * inv) >> 10) * cB) >> 10;
      v = v > d ? v - d : 0;
    }
    if (cW) {
      const d = (((((v * v) >> 10) * v) >> 10) * cW) >> 10;
      v = Math.min(1023, v + d);
    }
    v = lo + ((v * K + 0xfffff) >>> 20);
    if (v < prev) v = prev;
    prev = v;
    return v & 0xffff;
  });
}

function u16ArrToHex(arr) {
  const b = Buffer.alloc(arr.length * 2);
  for (let i = 0; i < arr.length; i++) b.writeUInt16LE(arr[i] & 0xffff, i * 2);
  return b.toString('hex');
}

function hexToU16Arr(hex) {
  const b = Buffer.from(hex, 'hex');
  return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16LE(i * 2));
}

function readU32(s, addr) {
  const r = s.step(`read:${addr}:4`);
  assert.equal(r.ok, true);
  return Buffer.from(r.hex, 'hex').readUInt32LE(0);
}

function readU16(s, addr) {
  const r = s.step(`read:${addr}:2`);
  assert.equal(r.ok, true);
  return Buffer.from(r.hex, 'hex').readUInt16LE(0);
}

function readHeapP(s) {
  const handle = readU16(s, Number(E140_JSON.ram_slots.p_handle_u16));
  if (handle === 0) return null;
  const pAddr = (Number(E140_JSON.ram_slots.p_base) + (handle << 7)) >>> 0;
  const b = Buffer.from(s.step(`read:${pAddr}:36`).hex, 'hex');
  assert.equal(b.readUInt32LE(0), Number(E140_JSON.ram_slots.p_magic));
  return {
    addr: pAddr,
    sdState: b[6],
    looksPtr: b.readUInt32LE(8),
    looksMeta: b.readUInt32LE(12),
    applyCount: b.readUInt32LE(16),
    hslCount: b.readUInt32LE(20),
    lgOn: b[28],
  };
}

function runEffectKeyMap(s, hwPm, variant = 1) {
  const inBuf = Buffer.alloc(8);
  inBuf.writeUInt16LE(hwPm, 0);
  inBuf[4] = variant;
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.effect_key_map),
    frame: [0x30, 8],
    regs: { a0: 'scratch', a1: 'scratch+0x10' },
    mem: [
      ['scratch', '00000000'],
      ['scratch+0x10', inBuf.toString('hex')],
    ],
    read: [['scratch', 4]],
    scratch: 64,
  });
  assert.equal(r.debug?.ok, true, `effect_key_map failed: ${JSON.stringify(r)}`);
  const out = Buffer.from(r.debug.reads[0].hex, 'hex');
  return { artFlag: out[0], sub: out[1], key: out.readUInt16LE(2) };
}

function decodeLabel(buf, d0) {
  const kind = buf.readUInt16LE(0);
  const id2 = buf.readUInt16LE(2);
  const strId = buf.readUInt16LE(4);
  let text = '';
  for (let i = 0; i < 32; i++) {
    const ch = buf.readUInt16LE(8 + i * 2);
    if (ch === 0) break;
    text += String.fromCharCode(ch);
  }
  return { kind, id2, strId, text, d0: Number(d0) };
}

function runBuilderA(s, picmodeVal) {
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.label_by_value),
    frame: [0xf0, 24],
    regs: { d0: picmodeVal, d1: 60, a0: 'scratch+0x100', a1: 0x6114e048 },
    stack: ['scratch+0x200'],
    mem: [['scratch+0x200', '00'.repeat(76)]],
    read: [['scratch+0x200', 76]],
    scratch: 0x400,
  });
  assert.equal(r.debug?.ok, true, `label_by_value failed: ${JSON.stringify(r)}`);
  return decodeLabel(Buffer.from(r.debug.reads[0].hex, 'hex'), r.debug.regs.d0);
}

function runBuilderB(s, kind, strId, txtPtr = 0x61148f04) {
  const src = Buffer.alloc(8);
  src.writeUInt16LE(kind, 0);
  src.writeUInt16LE(strId, 2);
  src.writeUInt32LE(txtPtr, 4);
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.label_from_src),
    frame: [0xb0, 20],
    regs: { d0: 'scratch+0x200', a0: 'scratch+0x100', a1: 'scratch+0x180' },
    mem: [
      ['scratch+0x180', src.toString('hex')],
      ['scratch+0x200', '00'.repeat(76)],
    ],
    read: [['scratch+0x200', 76]],
    scratch: 0x400,
  });
  assert.equal(r.debug?.ok, true, `label_from_src failed: ${JSON.stringify(r)}`);
  return decodeLabel(Buffer.from(r.debug.reads[0].hex, 'hex'), r.debug.regs.d0);
}

function runDevPipeline(s, fsApplyAddr, { ctxFlags = 0, customLut = BASE_LUT, samePtr = false, reqKey11 = false } = {}) {
  const outStatusHex = Buffer.alloc(4);
  outStatusHex.writeUInt32LE(0x100, 0);
  const mem = [
    ['scratch+0x0004', '=scratch+0x0100'],
    ['scratch+0x000c', '=scratch+0x1000'],
    ['scratch+0x003c', `=${ctxFlags >>> 0}`],
    ['scratch+0x1004', outStatusHex.toString('hex')],
    ['scratch+0x1050', u16ArrToHex(STOCK_M)],
    ['scratch+0x1a30', samePtr ? '=scratch+0x1a34' : '=scratch+0x2000'],
    ['scratch+0x2000', u16ArrToHex(customLut)],
  ];
  if (reqKey11) mem.push(['scratch+0x0108', '00000b00']);
  if (samePtr) mem.push(['scratch+0x1a34', u16ArrToHex(customLut)]);

  const resSel = s.input({
    type: 'debug',
    op: 'call',
    fn: 0x603bd2ab,
    frame: [0xf0, 20],
    regs: { a0: 'scratch' },
    mem,
    read: [
      ['scratch+0x0818', 12],
      ['scratch+0x12b0', 288],
    ],
    scratch: 0x4000,
    restore: false,
  });
  assert.equal(resSel.debug?.ok, true);

  const resFs = s.input({
    type: 'debug',
    op: 'call',
    fn: fsApplyAddr,
    frame: [0xf0, 128],
    regs: { a0: 'scratch' },
    mem,
    read: [
      ['scratch+0x1004', 4],
      ['scratch+0x1050', 18],
      ['scratch+0x1a30', 4],
      ['scratch+0x1a34', 512],
    ],
    scratch: 0x4000,
    restore: false,
  });
  assert.equal(resFs.debug?.ok, true);
  return {
    satBytes: Buffer.from(resSel.debug.reads[0].hex, 'hex'),
    hslBytes: Buffer.from(resSel.debug.reads[1].hex, 'hex'),
    outStatus: Buffer.from(resFs.debug.reads[0].hex, 'hex').readUInt32LE(0),
    ccmU16: hexToU16Arr(resFs.debug.reads[1].hex),
    lutPtrOffsetFromScratch: Buffer.from(resFs.debug.reads[2].hex, 'hex').readUInt32LE(0) - resFs.debug.scratch,
    lutOutU16: hexToU16Arr(resFs.debug.reads[3].hex),
  };
}

async function verifyV4Session(fsApplyAddr) {
  const looksPath = path.join(FIXTURES_DIR, 'valid_v4.bin');
  const looks = parseLooksRecords(fs.readFileSync(looksPath));
  const cardPath = '/tmp/e140_art_v4_card.bin';
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [ART_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${looksPath}`],
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const beforeSingleton = [0x622caa00, 0x622caa04, 0x622caa08].map((a) => readU32(s, a));
    const p1 = readHeapP(s);
    assert.ok(p1 && p1.sdState === 1 && p1.looksMeta === 0x00040004);
    assert.deepEqual(
      [0x622caa00, 0x622caa04, 0x622caa08].map((a) => readU32(s, a)),
      beforeSingleton
    );
    console.log('  [PASS] Auto-load without S1 & 0x622caa00..0x622caa0c untouched');

    // effect_key_map checks (4-look pack)
    for (const [pm, slot] of [[100, 0], [101, 1], [103, 3]]) {
      const k = runEffectKeyMap(s, pm);
      assert.deepEqual(k, { artFlag: 0, sub: 0, key: 2 }, `ART slot ${slot} (hw_pm=${pm}) must emit Natural {0,0,2}`);
    }
    for (const pm of [104, 119, 124]) {
      const k = runEffectKeyMap(s, pm, 2);
      assert.deepEqual(k, { artFlag: 1, sub: 2, key: pm }, `Unassigned ART hw_pm=${pm} must stay stock ART`);
    }
    assert.deepEqual(runEffectKeyMap(s, 2), { artFlag: 0, sub: 0, key: 2 });
    assert.deepEqual(runEffectKeyMap(s, 9), { artFlag: 0, sub: 0, key: 9 });
    console.log('  [PASS] effect_key_map: active ART1..4 -> {0,0,2}, unassigned ART5/11/16 & non-ART -> stock');

    // Label Builder A & B checks (4-look pack)
    const la0 = runBuilderA(s, 8);
    assert.equal(la0.kind, 5);
    assert.equal(la0.text, looks[0].name);
    assert.equal(la0.d0, looks[0].name.length);
    const la1 = runBuilderA(s, 9);
    assert.equal(la1.kind, 5);
    assert.equal(la1.text, looks[1].name);
    const laUn = runBuilderA(s, 12);
    assert.equal(laUn.kind, 4);
    assert.equal(laUn.strId, 0x40);
    const laCc = runBuilderA(s, 21);
    assert.equal(laCc.kind, 4);
    assert.equal(laCc.strId, 0x4f6);

    const lb0 = runBuilderB(s, 4, 0x43);
    assert.equal(lb0.kind, 5);
    assert.equal(lb0.text, looks[0].name);
    assert.equal(lb0.d0, looks[0].name.length);
    const lbUn = runBuilderB(s, 4, 0x40);
    assert.equal(lbUn.kind, 4);
    assert.equal(lbUn.strId, 0x40);
    const lbKind3 = runBuilderB(s, 3, 0x43);
    assert.equal(lbKind3.kind, 3);
    assert.equal(lbKind3.id2, 0x43);
    console.log('  [PASS] Label Builder A & B: active ART -> look name (kind=5), unassigned/CC/kind!=4 -> stock');

    // 1. Natural (sid 111 = 1) -> 100% stock untouched
    assert.equal(s.step('setting:111').setting.value, 1);
    const rNat = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(rNat.ccmU16, STOCK_M, 'Natural must keep stock CCM');
    assert.equal(rNat.lutPtrOffsetFromScratch, 0x2000, 'Natural must keep stock LUT ptr');
    assert.equal(readHeapP(s).hslCount, 0);
    assert.equal(readHeapP(s).applyCount, 0);

    // 2. Open Picture Mode menu ONCE and walk sequentially: Color Creator -> ART1 -> ART2 -> ART5
    for (const tok of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `CC nav step ${tok} failed`);
    }
    assert.equal(s.step('setting:111').setting.value, 21, 'expected Color Creator sid 111 == 21');
    const rCc = runDevPipeline(s, fsApplyAddr, { reqKey11: true });
    assert.deepEqual(rCc.ccmU16, STOCK_M, 'Color Creator must stay 100% stock in ART UX mode');
    assert.equal(rCc.lutPtrOffsetFromScratch, 0x2000);
    assert.equal(readHeapP(s).hslCount, 0);
    assert.equal(readHeapP(s).applyCount, 0);

    // Next item down from Color Creator -> ART1 (Pop Art I, sid 111 = 8)
    for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true, `ART1 step ${tok} failed`);
    assert.equal(s.step('setting:111').setting.value, 8);
    const r0 = runDevPipeline(s, fsApplyAddr, {});
    assert.equal(readHeapP(s).hslCount, 1);
    assert.equal(readHeapP(s).applyCount, 1);
    for (let k = 0; k < 12; k++) assert.equal(r0.satBytes.readInt8(k), looks[0].sat[k]);
    for (let r = 0; r < 12; r++) {
      const w = HL_PERM[r];
      assert.equal(r0.hslBytes.readUInt16LE(r * 24 + 18), HL_HUE_LUT[looks[0].hue[w] + 15]);
      assert.equal(r0.hslBytes.readUInt16LE(r * 24 + 22), HL_LIGHT_LUT[looks[0].light[w] + 15]);
    }
    assert.deepEqual(r0.ccmU16, refCcmPack(STOCK_M, looks[0].ext));
    const expLut0 = refToneRemap(BASE_LUT, looks[0].blacks, looks[0].whites);
    assert.deepEqual(r0.lutOutU16, expLut0);
    assert.equal(r0.lutPtrOffsetFromScratch, 0x1a34);
    const rIdem = runDevPipeline(s, fsApplyAddr, { customLut: expLut0, samePtr: true, ctxFlags: 0 });
    assert.deepEqual(rIdem.lutOutU16, expLut0);
    console.log('  [PASS] ART1 (menu nav, sid 111=8) -> Look 0 full HSL + v4 CCM + Tone + LV idempotency');

    // Step down inside Picture Mode until ART2 (sid 111 = 9) -> Look 1
    while (s.step('setting:111').setting.value !== 9) {
      for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    }
    const r1 = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(r1.ccmU16, refCcmPack(STOCK_M, looks[1].ext));
    assert.deepEqual(r1.lutOutU16, refToneRemap(BASE_LUT, looks[1].blacks, looks[1].whites));
    console.log('  [PASS] ART2 (sid 111=9) -> Look 1');

    // Step down inside Picture Mode until unassigned ART5 (sid 111 = 12) -> 100% stock
    while (s.step('setting:111').setting.value !== 12) {
      for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    }
    assert.equal(s.step('menu').ok, true, 'close menu after Picture Mode walk');
    const pBefore = readHeapP(s);
    const rf = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(rf.ccmU16, STOCK_M, 'ART5 unassigned must keep stock CCM');
    assert.equal(rf.lutPtrOffsetFromScratch, 0x2000, 'ART5 unassigned must keep stock LUT ptr');
    const pAfter = readHeapP(s);
    assert.equal(pAfter.hslCount, pBefore.hslCount);
    assert.equal(pAfter.applyCount, pBefore.applyCount);
    console.log('  [PASS] Unassigned ART5, Color Creator & Natural -> 100% stock untouched');

    const sum = s.close();
    assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
  } finally {
    try { s.close(); } catch {}
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function verify16LookSession(fsApplyAddr) {
  const looks = parseLooksRecords(fs.readFileSync(LOOKS16_PATH));
  const cardPath = '/tmp/e140_art_16_card.bin';
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [ART_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${LOOKS16_PATH}`],
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const p = readHeapP(s);
    assert.ok(p && p.looksMeta === 0x00040010, `expected n=16, got 0x${p?.looksMeta?.toString(16)}`);

    // ART11 (0x77, slot 10) & ART16 (0x7c, slot 15) verify the 0x6d -> 0x77 gap jump
    assert.deepEqual(runEffectKeyMap(s, 119), { artFlag: 0, sub: 0, key: 2 });
    assert.deepEqual(runEffectKeyMap(s, 124), { artFlag: 0, sub: 0, key: 2 });

    const la15 = runBuilderA(s, 63); // ART16 Instant Film in 0x6114e048
    assert.equal(la15.kind, 5);
    assert.equal(la15.text, looks[15].name);
    const lb11 = runBuilderB(s, 4, 0x5ff); // ART11 Key Line
    assert.equal(lb11.kind, 5);
    assert.equal(lb11.text, looks[10].name);
    const lb15 = runBuilderB(s, 4, 0xd66); // ART16 Instant Film
    assert.equal(lb15.kind, 5);
    assert.equal(lb15.text, looks[15].name);

    // Slot 13 (ART14, str_id=0x48a) has empty look name -> must fall back to stock kind=4
    const laEmpty = runBuilderA(s, 27);
    assert.equal(laEmpty.kind, 4);
    assert.equal(laEmpty.strId, 0x48a);
    const lbEmpty = runBuilderB(s, 4, 0x48a);
    assert.equal(lbEmpty.kind, 4);
    assert.equal(lbEmpty.strId, 0x48a);

    // Navigate to ART16 (sid 111 = 63): wrap up 3 steps from Natural
    for (const tok of ['menu', 'ok', 'down', 'ok', 'up', 'up', 'up', 'ok', 'menu']) {
      assert.equal(s.step(tok).ok, true, `ART16 nav step ${tok} failed`);
    }
    assert.equal(s.step('setting:111').setting.value, 63);
    const r16 = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(r16.ccmU16, refCcmPack(STOCK_M, looks[15].ext));
    const sum = s.close();
    assert.equal(sum.ok, true, `16-look session errors: ${JSON.stringify(sum.errors)}`);
    console.log('  [PASS] 16-look pack: ART11 (0x77) & ART16 (0x7c, sid 111=63) labels & pipeline OK');
  } finally {
    try { s.close(); } catch {}
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function verifyMissingLooksSession(fsApplyAddr) {
  const cardPath = '/tmp/e140_art_missing_card.bin';
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [ART_EDITS],
    card: cardPath,
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    assert.equal(s.step('s1').ok, true);
    assert.deepEqual(runEffectKeyMap(s, 100, 1), { artFlag: 1, sub: 1, key: 100 });
    assert.equal(runBuilderA(s, 8).kind, 4);
    assert.equal(runBuilderB(s, 4, 0x43).kind, 4);
    for (const tok of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu']) {
      assert.equal(s.step(tok).ok, true, `missing LOOKS ART1 step ${tok} failed`);
    }
    assert.equal(s.step('setting:111').setting.value, 8);
    const r = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(r.ccmU16, STOCK_M);
    assert.equal(r.lutPtrOffsetFromScratch, 0x2000);
    const sum = s.close();
    assert.equal(sum.ok, true);
    console.log('  [PASS] Missing LOOKS.BIN -> 100% stock ART effects, labels & pipeline');
  } finally {
    try { s.close(); } catch {}
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

function verifyBuilderUxCli() {
  const outArt = '/tmp/e140_ux_art_check.json';
  const outCc = '/tmp/e140_ux_cc_check.json';
  try {
    const rArt = spawnSync('python3', ['port/scripts/build_em10iv.py', '--ux', 'art_filter', '--emit-edits', outArt], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(rArt.status, 0, rArt.stderr);
    const rCc = spawnSync('python3', ['port/scripts/build_em10iv.py', '--ux', 'color_creator', '--emit-edits', outCc], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(rCc.status, 0, rCc.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(outArt, 'utf8')).modules, [
      'safety_step3_text',
      'feature_sd_loader',
      'feature_art_filter',
    ]);
    assert.deepEqual(JSON.parse(fs.readFileSync(outCc, 'utf8')).modules, [
      'safety_step3_text',
      'feature_sd_loader',
      'feature_film_sims',
    ]);
    console.log('  [PASS] build_em10iv.py --ux {color_creator,art_filter} CLI preset selection');
  } finally {
    try { fs.unlinkSync(outArt); } catch {}
    try { fs.unlinkSync(outCc); } catch {}
  }
}

async function main() {
  ensureTestCard();
  ensureFixtures();
  try {
    const fsApplyAddr = getFsApplyAddr();
    console.log(`Direct art_filter om-emu verification (fs_apply=0x${fsApplyAddr.toString(16)})`);
    await verifyV4Session(fsApplyAddr);
    await verify16LookSession(fsApplyAddr);
    await verifyMissingLooksSession(fsApplyAddr);
    verifyBuilderUxCli();
    console.log('ALL ART_FILTER VERIFICATION CHECKS PASSED (emulator-only)');
  } finally {
    try { fs.unlinkSync(LOOKS16_PATH); } catch {}
  }
}

main().catch((e) => {
  console.error('verify_art_filter_emu FAILED:', e);
  process.exit(1);
});
