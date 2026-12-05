#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_art_filter (Option B 31-slot UX) in om-emu.
 * Uses official refs/om-emu/emu/host/session.mjs openSession() + native call op.
 *
 * Verifies (emulator-only):
 *   1. Boot auto-load without S1 into heap P & zero writes to 0x622caa00..0x622caa0c.
 *   2. Direct effect_key_map (0x603570f3 -> art_key_hook):
 *        - Active Pop Art I/II (0/1), Soft Focus (2), Pale I (3) -> {0, 0, 2}
 *        - Unassigned Pale II/ART5+/ART11/ART16 (4-look pack) -> stock {1, variant, hw_pm}
 *        - Non-ART modes (Natural=2, Color Creator=9) -> stock untouched
 *        - 31-look pack -> Grainy I/II (6/7), Dramatic II (17), Key Line I (18, 0x77), Instant (30, 0x7c) -> {0, 0, 2}
 *   3. Direct is_lv_mono (0x6031968f -> lv_mono_hook):
 *        - Grainy Film I/II & Dramatic Tone II -> 0 when slot active, 1 when unassigned/missing
 *   4. Direct Label Builder A (0x60deaeca -> hookA) & Builder B (0x60deaf74 -> hookB):
 *        - kind == 4 picker & Shooting Menu 1 str_ids -> kind=5 UTF-16 look names
 *        - kind == 3 ART icons -> kind=5 1-2 uppercase initials ("PW", "VP", "CC", "DS", "AC", "A")
 *        - Unassigned ART (>= n), Color Creator (0x4f6) & non-3/4 kind -> stock preserved
 *   5. Direct dev pipeline (color_selector 0x603bd2ab + fs_apply) & Picture Mode menu nav:
 *        - Pop Art I/II (0/1), Soft Focus (2), Pale I (3) -> exact sat[12], H/L, v4 CCM, Tone LUT + LV idempotency
 *        - Unassigned Pale II (4), Color Creator (sid 111=21), Natural (sid 111=1) -> 100% stock untouched
 *   6. Missing LOOKS.BIN -> 100% stock effect_key_map, is_lv_mono, labels & dev pipeline.
 *   7. build_em10iv.py --ux {color_creator,art_filter} CLI flag smoke test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const ART_EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/mvp_art_filter/edits.json');
const ART_DOC = JSON.parse(fs.readFileSync(ART_EDITS, 'utf8'));
const NEW_ART_LABELS = (ART_DOC.modules || []).includes('feature_caduceus');
const TEST_CARD = '/tmp/e140_test_card.bin';
const FIXTURES_DIR = '/tmp/e140_looks_fixtures';
const LOOKS31_PATH = '/tmp/e140_art_31looks.bin';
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
  const py31 = `
import sys
from pathlib import Path
sys.path.insert(0, "port/scripts/emu_harness")
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(31):
    spec = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    if i == 18:
        spec["name"] = "Acros"
    elif i == 19:
        spec["name"] = "A "
    elif i == 25:
        spec["name"] = ""
    else:
        spec["name"] = f"FilmSim {i+1:02d}"
    looks.append(spec)
Path("${LOOKS31_PATH}").write_bytes(build_looks_bin(looks, force_v4=True))
`;
  const r31 = spawnSync('python3', ['-c', py31], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r31.status, 0, `31-look fixture gen failed: ${r31.stderr}`);
}

function getFsApplyAddr() {
  const doc = JSON.parse(fs.readFileSync(ART_EDITS, 'utf8'));
  for (const e of doc.edits) {
    const m = /fs_apply=(0x[0-9a-fA-F]+)/.exec(e.why || '');
    if (m) return Number(m[1]);
  }
  throw new Error(`Could not find fs_apply address in ${ART_EDITS}`);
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

function runIsLvMono(s, hwPm, variant = 1) {
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.hooks.art_lv_mono.site),
    frame: [0x00, 0],
    regs: { d0: hwPm, d1: variant },
  });
  assert.equal(r.debug?.ok, true, `is_lv_mono failed: ${JSON.stringify(r)}`);
  return r.debug.regs.d0 & 0xff;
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

function runBuilderA(s, picmodeVal, tblAddr = 0x6114d7cc) {
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.label_by_value),
    frame: [0xf0, 24],
    regs: { d0: picmodeVal, d1: 60, a0: 'scratch+0x100', a1: tblAddr },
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

    // effect_key_map checks (4-look pack: slots 0..3 active -> Pop Art I/II, Soft Focus, Pale I)
    for (const [pm, v, slot] of [[100, 1, 0], [100, 2, 1], [101, 1, 2], [102, 1, 3]]) {
      const k = runEffectKeyMap(s, pm, v);
      assert.deepEqual(k, { artFlag: 0, sub: 0, key: 2 }, `ART slot ${slot} (hw_pm=${pm}, v=${v}) must emit Natural {0,0,2}`);
    }
    for (const [pm, v] of [[102, 2], [104, 1], [119, 2], [124, 1]]) {
      const k = runEffectKeyMap(s, pm, v);
      assert.deepEqual(k, { artFlag: 1, sub: v, key: pm }, `Unassigned ART hw_pm=${pm}, v=${v} must stay stock ART`);
    }
    assert.deepEqual(runEffectKeyMap(s, 2), { artFlag: 0, sub: 0, key: 2 });
    assert.deepEqual(runEffectKeyMap(s, 9), { artFlag: 0, sub: 0, key: 9 });
    console.log('  [PASS] effect_key_map: active slots 0..3 -> {0,0,2}, unassigned Pale II/ART5+/non-ART -> stock');

    // is_lv_mono checks (4-look pack: Grainy Film slots 6,7, Dramatic Tone I slot 16, Dramatic Tone II slot 17 are unassigned -> 1)
    assert.equal(runIsLvMono(s, 104, 1), 1);
    assert.equal(runIsLvMono(s, 104, 2), 1);
    assert.equal(runIsLvMono(s, 109, 1), 1);
    assert.equal(runIsLvMono(s, 109, 2), 1);
    assert.equal(runIsLvMono(s, 5, 1), 1);

    // Label Builder A (table 0x6114d7cc) & B (picker + Shooting Menu 1 + kind=3 icon badges)
    const la0 = runBuilderA(s, 0x0801);
    assert.equal(la0.kind, 5);
    assert.equal(la0.text, looks[0].name);
    assert.equal(la0.d0, looks[0].name.length);
    const la1 = runBuilderA(s, 0x0802);
    assert.equal(la1.kind, 5);
    assert.equal(la1.text, looks[1].name);
    const la2 = runBuilderA(s, 9);
    assert.equal(la2.kind, 5);
    assert.equal(la2.text, looks[2].name);
    const la3 = runBuilderA(s, 0x0a01);
    assert.equal(la3.kind, 5);
    assert.equal(la3.text, looks[3].name);
    const laUn = runBuilderA(s, 0x0a02); // Pale II = slot 4 >= n
    assert.equal(laUn.kind, 4);
    assert.equal(laUn.strId, 0x0a78);
    const laCc = runBuilderA(s, 21, 0x6114e048);
    assert.equal(laCc.kind, 4);
    assert.equal(laCc.strId, 0x4f6);

    // Builder B: picker str_ids, Shooting Menu 1 str_ids, kind=3 2-letter initials, stock fallbacks
    for (const [sid, exp] of [
      [0x0a75, looks[0].name], [0x0a76, looks[1].name], [0x0044, looks[2].name], [0x0a77, looks[3].name],
      [0x0a98, looks[0].name], [0x0a99, looks[1].name], [0x0a8f, looks[2].name], [0x0a9a, looks[3].name],
    ]) {
      const lb = runBuilderB(s, 4, sid);
      assert.equal(lb.kind, 5, `kind=4 sid=0x${sid.toString(16)} should rewrite`);
      assert.equal(lb.text, exp);
      assert.equal(lb.d0, exp.length);
    }
    assert.equal(runBuilderB(s, 4, 0x0a78).kind, 4);
    assert.equal(runBuilderB(s, 4, 0x0a9b).kind, 4);

    for (const [iconId, expInit] of [
      [0x110f, 'PW'], [0x1130, 'PW'], [0x11bb, 'PW'],
      [0x1110, 'VP'], [0x1111, 'CC'], [0x11d3, 'CC'], [0x1112, 'DS'],
    ]) {
      const bi = runBuilderB(s, 3, iconId);
      assert.equal(bi.kind, 5, `kind=3 icon=0x${iconId.toString(16)} should rewrite to initials`);
      assert.equal(bi.id2, 0);
      assert.equal(bi.text, expInit);
      assert.equal(bi.d0, expInit.length);
    }
    const lbUnIcon = runBuilderB(s, 3, 0x1113); // Pale II icon (slot 4 >= 4)
    assert.equal(lbUnIcon.kind, 3);
    assert.equal(lbUnIcon.id2, 0x1113);
    const lbOtherKind = runBuilderB(s, 3, 0x0043);
    assert.equal(lbOtherKind.kind, 3);
    assert.equal(lbOtherKind.id2, 0x0043);
    const lbKind1 = runBuilderB(s, 1, 0x0a75);
    if (NEW_ART_LABELS) {
      assert.equal(lbKind1.kind, 5, `new ART kind=1 must rewrite, got ${lbKind1.kind}`);
      assert.equal(lbKind1.text, 'Portra Warm', `new ART kind=1 text, got ${JSON.stringify(lbKind1.text)}`);
      const lbKind2 = runBuilderB(s, 2, 0x0a76);
      assert.equal(lbKind2.kind, 5, `new ART kind=2 must rewrite, got ${lbKind2.kind}`);
    } else {
      assert.equal(lbKind1.kind, 1);
      assert.equal(lbKind1.strId, 0x0a75);
    }

    console.log('  [PASS] Label Builder A & B: 31-slot picker/menu names + kind=3 initials (PW/VP/CC/DS) + fallbacks');

    // 1. Natural (sid 111 = 1) -> 100% stock untouched
    assert.equal(s.step('setting:111').setting.value, 1);
    const rNat = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(rNat.ccmU16, STOCK_M, 'Natural must keep stock CCM');
    assert.equal(rNat.lutPtrOffsetFromScratch, 0x2000, 'Natural must keep stock LUT ptr');
    assert.equal(readHeapP(s).hslCount, 0);
    assert.equal(readHeapP(s).applyCount, 0);

    // 2. Open Picture Mode menu ONCE and walk sequentially:
    //    Color Creator -> Pop Art I (0) -> Pop Art II (1) -> Soft Focus (2) -> Pale I (3) -> Pale II (4=stock)
    for (const tok of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `CC nav step ${tok} failed`);
    }
    assert.equal(s.step('setting:111').setting.value, 21, 'expected Color Creator sid 111 == 21');
    const rCc = runDevPipeline(s, fsApplyAddr, { reqKey11: true });
    assert.deepEqual(rCc.ccmU16, STOCK_M, 'Color Creator must stay 100% stock in ART UX mode');
    assert.equal(rCc.lutPtrOffsetFromScratch, 0x2000);
    assert.equal(readHeapP(s).hslCount, 0);
    assert.equal(readHeapP(s).applyCount, 0);

    // Next row -> Pop Art I (slot 0 -> Look 0)
    for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true, `Pop Art I step ${tok} failed`);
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
    console.log('  [PASS] Pop Art I (slot 0) -> Look 0 full HSL + v4 CCM + Tone + LV idempotency');

    // Step down 1 row at a time through Pop Art II (1), Soft Focus (2), Pale I (3)
    for (const [slot, expSid111, label] of [[1, 8, 'Pop Art II'], [2, 9, 'Soft Focus'], [3, 10, 'Pale I']]) {
      for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
      assert.equal(s.step('setting:111').setting.value, expSid111, `${label} sid 111 mismatch`);
      const rs = runDevPipeline(s, fsApplyAddr, {});
      assert.deepEqual(rs.ccmU16, refCcmPack(STOCK_M, looks[slot].ext), `${label} CCM mismatch`);
      assert.deepEqual(rs.lutOutU16, refToneRemap(BASE_LUT, looks[slot].blacks, looks[slot].whites), `${label} Tone LUT mismatch`);
      console.log(`  [PASS] ${label} (slot ${slot}, sid 111=${expSid111}) -> Look ${slot}`);
    }

    // Step down 1 more row -> Pale II (slot 4 >= 4 -> 100% stock!)
    for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:111').setting.value, 10);
    assert.equal(s.step('menu').ok, true, 'close menu after Picture Mode walk');
    const pBefore = readHeapP(s);
    const rf = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(rf.ccmU16, STOCK_M, 'Pale II (slot 4 unassigned) must keep stock CCM');
    assert.equal(rf.lutPtrOffsetFromScratch, 0x2000, 'Pale II (slot 4 unassigned) must keep stock LUT ptr');
    const pAfter = readHeapP(s);
    assert.equal(pAfter.hslCount, pBefore.hslCount);
    assert.equal(pAfter.applyCount, pBefore.applyCount);
    console.log('  [PASS] Unassigned Pale II (slot 4), Color Creator & Natural -> 100% stock untouched');

    const sum = s.close();
    assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
  } finally {
    try { s.close(); } catch {}
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function verify31LookSession(fsApplyAddr) {
  const looks = parseLooksRecords(fs.readFileSync(LOOKS31_PATH));
  const cardPath = '/tmp/e140_art_31_card.bin';
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [ART_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${LOOKS31_PATH}`],
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const p = readHeapP(s);
    assert.ok(p && p.looksMeta === 0x0004001f, `expected n=31, got 0x${p?.looksMeta?.toString(16)}`);

    // effect_key_map checks across full 31-slot span including variant boundaries and 0x6d->0x77 gap
    for (const [pm, v, slot] of [
      [100, 1, 0], [100, 2, 1], [104, 1, 6], [104, 2, 7],
      [109, 2, 17], [119, 1, 18], [123, 2, 29], [124, 1, 30],
    ]) {
      assert.deepEqual(runEffectKeyMap(s, pm, v), { artFlag: 0, sub: 0, key: 2 }, `slot ${slot} must emit {0,0,2}`);
    }

    // is_lv_mono checks when Grainy Film (6,7) & Dramatic Tone II (17) are active -> 0 (color LV!), stock Mono -> 1
    assert.equal(runIsLvMono(s, 104, 1), 0);
    assert.equal(runIsLvMono(s, 104, 2), 0);
    assert.equal(runIsLvMono(s, 109, 2), 0);
    assert.equal(runIsLvMono(s, 5, 1), 1);

    // Check high-slot labels, menu str_ids, 2-letter initials (single-word "Acros" -> "AC", "A " -> "A"), and empty name fallback (slot 25)
    assert.equal(runBuilderB(s, 4, 0x0d26).text, looks[29].name); // Bleach Bypass II picker
    assert.equal(runBuilderB(s, 4, 0x0d29).text, looks[29].name); // Bleach Bypass II Shooting Menu 1
    assert.equal(runBuilderB(s, 4, 0x0d66).text, looks[30].name); // Instant Film picker
    assert.equal(runBuilderB(s, 4, 0x0d67).text, looks[30].name); // Instant Film Shooting Menu 1

    const initAc = runBuilderB(s, 3, 0x1121); // slot 18 Key Line I ("Acros")
    assert.equal(initAc.kind, 5);
    assert.equal(initAc.text, 'AC');
    assert.equal(initAc.d0, 2);

    const initSingle = runBuilderB(s, 3, 0x1122); // slot 19 Key Line II ("A ")
    assert.equal(initSingle.kind, 5);
    assert.equal(initSingle.text, 'A');
    assert.equal(initSingle.d0, 1);

    const lbEmpty = runBuilderB(s, 4, 0x0a8b); // slot 25 empty name -> stock
    assert.equal(lbEmpty.kind, 4);
    assert.equal(lbEmpty.strId, 0x0a8b);
    const biEmpty = runBuilderB(s, 3, 0x1128); // slot 25 empty icon -> stock
    assert.equal(biEmpty.kind, 3);
    assert.equal(biEmpty.id2, 0x1128);

    // Navigate to ART16 Instant Film (slot 30, sid 111 = 63): wrap up 3 steps from Natural
    for (const tok of ['menu', 'ok', 'down', 'ok', 'up', 'up', 'up', 'ok', 'menu']) {
      assert.equal(s.step(tok).ok, true, `ART16 nav step ${tok} failed`);
    }
    assert.equal(s.step('setting:111').setting.value, 63);
    const r30 = runDevPipeline(s, fsApplyAddr, {});
    assert.deepEqual(r30.ccmU16, refCcmPack(STOCK_M, looks[30].ext));
    const sum = s.close();
    assert.equal(sum.ok, true, `31-look session errors: ${JSON.stringify(sum.errors)}`);
    console.log('  [PASS] 31-look pack: slots 0..30, is_lv_mono bypass, menu/picker labels, initials ("AC"/"A") & pipeline OK');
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
    assert.equal(runIsLvMono(s, 104, 1), 1);
    assert.equal(runBuilderA(s, 0x0801).kind, 4);
    assert.equal(runBuilderB(s, 4, 0x0a75).kind, 4);
    assert.equal(runBuilderB(s, 3, 0x110f).kind, 3);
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
  const outArtNoThumb = '/tmp/e140_ux_art_nothumb_check.json';
  const outCc = '/tmp/e140_ux_cc_check.json';
  try {
    const rArt = spawnSync('python3', ['port/scripts/build_em10iv.py', '--ux', 'art_filter', '--emit-edits', outArt], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(rArt.status, 0, rArt.stderr);
    const rArtNt = spawnSync(
      'python3',
      ['port/scripts/build_em10iv.py', '--ux', 'art_filter', '--no-art-thumbnails', '--emit-edits', outArtNoThumb],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.equal(rArtNt.status, 0, rArtNt.stderr);
    const rCc = spawnSync('python3', ['port/scripts/build_em10iv.py', '--ux', 'color_creator', '--emit-edits', outCc], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(rCc.status, 0, rCc.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(outArt, 'utf8')).modules, [
      'safety_step3_text',
      'feature_sd_loader',
      'feature_art_filter',
      'feature_art_thumbnails',
    ]);
    assert.deepEqual(JSON.parse(fs.readFileSync(outArtNoThumb, 'utf8')).modules, [
      'safety_step3_text',
      'feature_sd_loader',
      'feature_art_filter',
    ]);
    assert.deepEqual(JSON.parse(fs.readFileSync(outCc, 'utf8')).modules, [
      'safety_step3_text',
      'feature_sd_loader',
      'feature_film_sims',
    ]);
    console.log('  [PASS] build_em10iv.py --ux {color_creator,art_filter} (+ --no-art-thumbnails) CLI preset selection');
  } finally {
    try { fs.unlinkSync(outArt); } catch {}
    try { fs.unlinkSync(outArtNoThumb); } catch {}
    try { fs.unlinkSync(outCc); } catch {}
  }
}

async function verifyArtAtlasHook() {
  console.log('\n## verifyArtAtlasHook (emulator-only)');

  // Verify the hook edit is present in edits.json
  const artEdits = path.join(ROOT, 'firmware/builds/mvp_art_filter/edits.json');
  const editsDoc = JSON.parse(fs.readFileSync(artEdits, 'utf8'));

  let hookEditFound = false;
  let artAtlasDrawAddr = null;

  for (const e of editsDoc.edits) {
    const why = e.why || '';
    if (why.includes('art_atlas_hook')) {
      hookEditFound = true;
      console.log(`  Hook edit found at 0x${e.addr.toString(16)}: ${why}`);
    }
    const m = /art_atlas_draw=0x([0-9a-fA-F]+)/.exec(why);
    if (m) {
      artAtlasDrawAddr = parseInt(m[1], 16);
    }
  }

  assert.ok(hookEditFound, 'art_atlas_hook edit not found in edits.json');
  assert.ok(artAtlasDrawAddr, 'art_atlas_draw address not found in edits.json');
  console.log(`  art_atlas_draw at 0x${artAtlasDrawAddr.toString(16)}`);

  // Verify hook site matches expected stock instruction
  const hookAddr = Number(E140_JSON.hooks.art_atlas_hook.site);
  const s = await openSession({
    model: 'E140',
    patch: [ART_EDITS],
    card: '/tmp/e140_atlas_test_card.bin',
    quiet: true,
  });
  try {
    await s.step('wait:500');

    // Read the hook site to verify our edit is in place
    const hookSiteRead = await s.step(`read:${hookAddr}:7`);
    assert.equal(hookSiteRead.ok, true);
    console.log(`  Hook site (0x${hookAddr.toString(16)}) after patch: ${hookSiteRead.hex}`);

    // The hook should be a call to art_atlas_hook (0x61378c80 area)
    // Verify it's not the stock vgCreateImageDataDMP call
    const expectedStock = 'dd4ae27000f020'; // stock: call vgCreateImageDataDMP
    assert.notEqual(hookSiteRead.hex, expectedStock, 'Hook site should not have stock instruction');

    console.log('  [PASS] verifyArtAtlasHook (edit verification)');
    console.log('  Note: Full guard logic & drawing verified by verify_art_thumbnails.py (software)');
    console.log('  and code inspection (hook guards: id==3, w==1024, h==512, buf!=0, size==2MiB)');
  } finally {
    try { s.close(); } catch {}
  }
}

function decodeAtlasDMP(buf, W, H) {
  // DMP 8x8 Morton-tiled ABGR8888
  // In memory the bytes are A,B,G,R, so as a little-endian u32 the value is 0xRRGGBBFF
  // Orientation is OpenVG Y-up inside each sprite: ay = rect_y + (71 - sy)
  // lut_x[i]=(i&1)|((i&4)>>1)|((i&16)>>2)
  // lut_y[i]=((i&2)>>1)|((i&8)>>2)|((i&32)>>3)
  // tiles reshaped (64,128,64,4) -> out[lut_y[i]::8, lut_x[i]::8]
  // Channels [3,2,1] give RGB (A,B,G,R -> R,G,B,A)

  const lut_x = new Array(64);
  const lut_y = new Array(64);
  for (let i = 0; i < 64; i++) {
    lut_x[i] = (i & 1) | ((i & 4) >> 1) | ((i & 16) >> 2);
    lut_y[i] = ((i & 2) >> 1) | ((i & 8) >> 2) | ((i & 32) >> 3);
  }

  const tilesWide = W / 8;  // 128
  const tilesHigh = H / 8;  // 64

  const img = new Array(H);
  for (let y = 0; y < H; y++) img[y] = new Array(W);

  for (let ty = 0; ty < tilesHigh; ty++) {
    for (let tx = 0; tx < tilesWide; tx++) {
      const tileBase = ((ty * tilesWide + tx) * 64) * 4;
      for (let mi = 0; mi < 64; mi++) {
        const px = tx * 8 + lut_x[mi];
        const py = ty * 8 + lut_y[mi];
        const bufIdx = tileBase + mi * 4;
        const A = buf[bufIdx];
        const B = buf[bufIdx + 1];
        const G = buf[bufIdx + 2];
        const R = buf[bufIdx + 3];
        img[py][px] = [R, G, B, A];
      }
    }
  }
  return img;
}

function saveAtlasPPM(img, W, H, path) {
  let ppm = `P6\n${W} ${H}\n255\n`;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [R, G, B, A] = img[y][x];
      ppm += String.fromCharCode(R) + String.fromCharCode(G) + String.fromCharCode(B);
    }
  }
  fs.writeFileSync(path, ppm, 'binary');
  console.log(`  Saved PPM to ${path} (convert to PNG for viewing)`);
}

async function main() {
  ensureTestCard();
  ensureFixtures();
  try {
    const fsApplyAddr = getFsApplyAddr();
    console.log(`Direct art_filter om-emu verification (fs_apply=0x${fsApplyAddr.toString(16)})`);
    await verifyV4Session(fsApplyAddr);
    await verify31LookSession(fsApplyAddr);
    await verifyMissingLooksSession(fsApplyAddr);
    if (process.env.E140_SKIP_ART_ATLAS === '1') console.log('\n## verifyArtAtlasHook skipped (no 0x102 in this build)');
    else await verifyArtAtlasHook();
    verifyBuilderUxCli();
    console.log('ALL ART_FILTER VERIFICATION CHECKS PASSED (emulator-only)');
  } finally {
    try { fs.unlinkSync(LOOKS31_PATH); } catch {}
  }
}

main().catch((e) => {
  console.error('verify_art_filter_emu FAILED:', e);
  process.exit(1);
});
