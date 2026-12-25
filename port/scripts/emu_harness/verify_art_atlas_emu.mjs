#!/usr/bin/env node
/**
 * Standalone MN10300 execution verifier for E140 feature_art_atlas (#20, Track 1) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Hook site 0x60c50d86 (c3d_load_atlas -> vgCreateImageDataDMP) ABI + stack preservation:
 *        - Stops at 0x6135efd0 with bit-identical d0=0x401, d1=w, a0=buf, a1=h,
 *          d2, d3, a2, a3, sp == SP_c3d - 32, (36, sp) == bufSize, (40, sp) == 7.
 *        - Non-matching calls (id=5, or mismatched w/h) pass straight through with 0 writes.
 *   2. With 6-look LOOKS.BIN loaded in heap P:
 *        - Atlas #1 (512x256, rshift=14): repaints A1[1..6] unfocused Film Sim icons; leaves A1[0, 7..31] 100% stock.
 *        - Atlas #2 (512x512, rshift=14): repaints A2[21..26] focused Film Sim icons + Grain/Halation/HaloColor
 *          sidebar & unsel tiles A2[0..4, 10..19, 52..56, 62..71, 73..75]; leaves A2[5..9, 20, 27..51, 57..61, 72] 100% stock.
 *        - Atlas #3 (1024x512, rshift=15): repaints A3[37..42] Film Sim + Grain/Halation/HaloColor horiz tiles
 *          A3[0..1, 7..21, 27..36]; leaves A3[2..6, 22..26, 43..79] 100% stock.
 *   3. Without LOOKS.BIN (cold boot):
 *        - Atlas #1 & #2: 0 bytes modified (100% stock).
 *        - Atlas #3: A3[0..36] 0 bytes modified; A3[37..79] painted with numbered tiles ("1.1".."16").
 *   4. Zero writes in 4 KiB guard bands immediately before and after every atlas buffer.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession, firstAppEvent } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || tp('test_art_atlas.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_art_atlas_card.bin');
const LOOKS = tp('e140_art_atlas_looks.bin');
const STOCK_ATLAS1 = tp('e140_stock_atlas1.bin');
const STOCK_ATLAS2 = tp('e140_stock_atlas2.bin');
const STOCK_ATLAS3 = tp('e140_stock_atlas3.bin');
const RECT_JSON = tp('e140_atlas123_rects.json');

const VG_CREATE_IMG = 0x6135efd0;
const C3D_HOOK_SITE = 0x60c50d86;
const BUF_ADDR = 0x63000000;
const GUARD_PRE = 0x62fff000;
const DESC_ADDR = 0x63202000;

const LOOK_NAMES = [
  'Kodak Chrome',   // 0 -> KC
  'Portra Warm',    // 1 -> PW
  'Velvia 50',      // 2 -> V5
  'Classic Chrome', // 3 -> CC
  'Acros',          // 4 -> AC
  'A ',             // 5 -> A
];

function ensureStockAtlasesAndRects() {
  const py = `
import json, struct, sys
from pathlib import Path
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg()
_, _, comps = b.check_stock_and_decode(cfg)
r106 = comps[0x106]['dec']
Path(${JSON.stringify(STOCK_ATLAS1)}).write_bytes(r106[0x10c07e0 : 0x10c07e0 + 0x80000])
Path(${JSON.stringify(STOCK_ATLAS2)}).write_bytes(r106[0x11407e0 : 0x11407e0 + 0x100000])
Path(${JSON.stringify(STOCK_ATLAS3)}).write_bytes(r106[0x12407e0 : 0x12407e0 + 0x200000])
m = comps[0x100]['dec']
BASE = 0x60020020
rects = {
    'a1': [list(struct.unpack_from('<HHHH', m, 0x60f06c94 - BASE + i*8)) for i in range(32)],
    'a2': [list(struct.unpack_from('<HHHH', m, 0x60f06d94 - BASE + i*8)) for i in range(76)],
    'a3': [list(struct.unpack_from('<HHHH', m, 0x60f06ff4 - BASE + i*8)) for i in range(80)],
}
Path(${JSON.stringify(RECT_JSON)}).write_text(json.dumps(rects))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}

function ensureCardAndLooks() {
  if (!fs.existsSync(BASE_CARD)) {
    const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
    });
    assert.equal(r.status, 0, r.stderr);
  }
  fs.copyFileSync(BASE_CARD, CARD);
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
names = ${JSON.stringify(LOOK_NAMES)}
looks = []
for i, nm in enumerate(names):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    l['name'] = nm
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
  assert.equal(put.status, 0, put.stderr);
}

function writeMemBuf(s, addr, buf) {
  for (let off = 0; off < buf.length; off += 65536) {
    const chunk = buf.subarray(off, Math.min(buf.length, off + 65536));
    const r = s.input({ type: 'debug', op: 'write', addr: (addr + off) >>> 0, hex: chunk.toString('hex') });
    assert.equal(r.debug?.ok, true, `write @0x${((addr + off) >>> 0).toString(16)} failed`);
  }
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

const MX = [0, 4, 16, 20, 64, 68, 80, 84];
const MY = [0, 8, 32, 40, 128, 136, 160, 168];

function extractSpritePixels(atlasBuf, [rx, ry, rw, rh], rshift = 15) {
  const out = Buffer.alloc(rw * rh * 4);
  for (let sy = 0; sy < rh; sy++) {
    const ay = ry + (rh - 1 - sy);
    const rowBase = ((ay >> 3) << rshift) + MY[ay & 7];
    for (let sx = 0; sx < rw; sx++) {
      const ax = rx + sx;
      const off = rowBase + ((ax & ~7) << 5) + MX[ax & 7];
      atlasBuf.copy(out, (sy * rw + sx) * 4, off, off + 4);
    }
  }
  return out;
}

function countPixelColors(px) {
  const counts = { white: 0, lime: 0, amber: 0, bg: 0, red: 0, blue: 0, other: 0 };
  for (let p = 0; p < px.length; p += 4) {
    const v = px.readUInt32LE(p);
    if (v === 0xffffffff) counts.white++;
    else if (v === 0xc8f028ff) counts.lime++;
    else if (v === 0xe8a838ff) counts.amber++;
    else if (v === 0x1c1f26ff) counts.bg++;
    else if (v === 0xe63939ff) counts.red++;
    else if (v === 0x3888f0ff) counts.blue++;
    else counts.other++;
  }
  return counts;
}

function runAtlasCall(s, { id, w, h, stockBuf, canaryPre, canaryPost, checkAbi = false }) {
  const guardPost = (BUF_ADDR + stockBuf.length) >>> 0;
  writeMemBuf(s, GUARD_PRE, canaryPre);
  writeMemBuf(s, BUF_ADDR, stockBuf);
  writeMemBuf(s, guardPost, canaryPost);

  const desc = Buffer.alloc(8);
  desc.writeUInt16LE(id, 0);
  desc.writeUInt16LE(w, 2);
  desc.writeUInt16LE(h, 4);
  writeMemBuf(s, DESC_ADDR, desc);

  const spBase = 0x8a200000;
  const stackArgs = Buffer.alloc(16);
  stackArgs.writeUInt32LE(0xdeadbeef, 0);
  stackArgs.writeUInt32LE(stockBuf.length, 4);
  stackArgs.writeUInt32LE(7, 8);
  writeMemBuf(s, spBase, stackArgs);

  const r = s.input({
    type: 'debug', op: 'call', fn: C3D_HOOK_SITE, frame: [0, 0], limit: 40000000,
    stops: [VG_CREATE_IMG],
    regs: {
      d0: 0x401, d1: w, a0: BUF_ADDR, a1: h, a3: DESC_ADDR,
      d2: 0x11112222, d3: 0x33334444, a2: 0x55556666,
    },
  });
  assert.equal(r.debug?.end, 'stop', `Atlas #${id} expected stop at vgCreateImageDataDMP, got ${r.debug?.end}: ${JSON.stringify(r.debug?.error)}`);
  if (checkAbi) {
    const rg = r.debug.regs;
    assert.equal(parseInt(rg.pc, 16) >>> 0, VG_CREATE_IMG);
    assert.equal(parseInt(rg.d0, 16) >>> 0, 0x401, 'd0 must be 0x401');
    assert.equal(parseInt(rg.d1, 16) >>> 0, w, `d1 must be ${w}`);
    assert.equal(parseInt(rg.a0, 16) >>> 0, BUF_ADDR, 'a0 (buf_ptr) must match');
    assert.equal(parseInt(rg.a1, 16) >>> 0, h, `a1 must be ${h}`);
    assert.equal(parseInt(rg.a3, 16) >>> 0, DESC_ADDR, 'a3 (desc) must match');
    assert.equal(parseInt(rg.d2, 16) >>> 0, 0x11112222, 'd2 must be preserved');
    assert.equal(parseInt(rg.d3, 16) >>> 0, 0x33334444, 'd3 must be preserved');
    assert.equal(parseInt(rg.a2, 16) >>> 0, 0x55556666, 'a2 must be preserved');
    assert.equal(parseInt(rg.sp, 16) >>> 0, (spBase - 32) >>> 0, 'SP entering vgCreateImageDataDMP must be SP_c3d - 32');
    const vgStack = readMemBuf(s, (spBase - 32) >>> 0, 48);
    assert.equal(vgStack.readUInt32LE(36), stockBuf.length, '(36,sp) size arg corrupted');
    assert.equal(vgStack.readUInt32LE(40), 7, '(40,sp) quality arg corrupted');
  }
  assert.equal(Buffer.compare(readMemBuf(s, GUARD_PRE, 4096), canaryPre), 0, `Atlas #${id}: GUARD_PRE underflow`);
  assert.equal(Buffer.compare(readMemBuf(s, guardPost, 4096), canaryPost), 0, `Atlas #${id}: GUARD_POST overflow`);
  return { outBuf: readMemBuf(s, BUF_ADDR, stockBuf.length), steps: r.debug.steps };
}

if (!fs.existsSync(EDITS)) throw new Error(`Missing ${EDITS}`);
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const drawEdit = spec.edits.find((e) => (e.why || '').includes('Dynamic ART Atlas'));
assert.ok(drawEdit, 'missing feature_art_atlas edit in edits.json');
// Extended sidebar (layout v2 / --border): extra sidebar rows own tiles of stock effects 5..9 plus new sprites
// (docs/art_sidebar_rows.md): A2[5..9,60..61] (+57 w/ border) + new A2[76..80], A3[2,5,6,22,25,26] (+3,4,23,24 w/ border), new A0[23..30].
const EXT_SB = spec.edits.some((e) => /ux_art_sb_row5\b/.test(e.why || ''));
const HAS_BORDER = (spec.modules || []).includes('feature_border');
if (process.env.EXPECT_EXT_SB) assert.ok(EXT_SB, 'EXPECT_EXT_SB set, but this build lacks the extended sidebar');
if (process.env.EXPECT_BORDER) assert.ok(EXT_SB && HAS_BORDER, 'EXPECT_BORDER set, but this is not a --border build');
const EXT_A2 = EXT_SB ? [5, 6, 7, 8, 9, 60, 61, ...(HAS_BORDER ? [57] : [])] : [];   // name cards (values are strips)
const EXT_A3 = EXT_SB ? [2, 5, 6, 22, 25, 26, ...(HAS_BORDER ? [3, 4, 23, 24] : [])] : [];
const SHEET = path.join(ROOT, 'tmp/qa_sidebar');
function assertDistinct(px, label) {
  const seen = new Map();
  for (const [name, buf] of px) {
    const k = buf.toString('hex');
    assert.ok(!seen.has(k), `${label}: ${name} is pixel-identical to ${seen.get(k)}`);
    seen.set(k, name);
  }
}

ensureStockAtlasesAndRects();
ensureCardAndLooks();
const stock1 = fs.readFileSync(STOCK_ATLAS1);
const stock2 = fs.readFileSync(STOCK_ATLAS2);
const stock3 = fs.readFileSync(STOCK_ATLAS3);
const rects = JSON.parse(fs.readFileSync(RECT_JSON, 'utf8'));
const canaryPre = Buffer.alloc(4096, 0xa5);
const canaryPost = Buffer.alloc(4096, 0x5a);

console.log('=== verify_art_atlas_emu ===');

// Pass 1: 6-look LOOKS.BIN loaded -> Atlases #1, #2, #3 painted selectively
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:800');
    firstAppEvent(s);

    // Atlas #3
    const res3 = runAtlasCall(s, { id: 3, w: 1024, h: 512, stockBuf: stock3, canaryPre, canaryPost, checkAbi: true });
    console.log(`  [PASS] Hook ABI & stack args preserved bit-identically at 0x6135efd0 (${res3.steps.toLocaleString()} steps)`);
    for (let i = 37; i <= 42; i++) {
      const c = countPixelColors(extractSpritePixels(res3.outBuf, rects.a3[i], 15));
      assert.ok(c.white >= 40 && c.amber > 200 && c.bg > 4000, `A3[${i}] bad pixel stats ${JSON.stringify(c)}`);
    }
    const a3SubModified = new Set([...EXT_A3, 0, 1, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36]);
    for (const i of a3SubModified) {
      const c = countPixelColors(extractSpritePixels(res3.outBuf, rects.a3[i], 15));
      assert.ok(c.bg > 1500 && (c.white + c.lime) >= 60, `A3[${i}] sub-tile missing card/text: ${JSON.stringify(c)}`);
    }
    assert.ok(countPixelColors(extractSpritePixels(res3.outBuf, rects.a3[13], 15)).red > 800, 'A3[13] Red tint swatch missing');
    assert.ok(countPixelColors(extractSpritePixels(res3.outBuf, rects.a3[36], 15)).blue > 800, 'A3[36] Blue selected swatch missing');
    for (let i = 0; i < 80; i++) {
      if ((i >= 37 && i <= 42) || a3SubModified.has(i)) continue;
      const [rx, ry, rw, rh] = rects.a3[i];
      if (!rw || !rh || rx + rw > 1024 || ry + rh > 512) continue;
      assert.equal(Buffer.compare(extractSpritePixels(res3.outBuf, rects.a3[i], 15), extractSpritePixels(stock3, rects.a3[i], 15)), 0, `A3[${i}] must remain stock!`);
    }
    if (EXT_SB) {
      const unselSet = [0, 1, 2, ...(HAS_BORDER ? [3, 4] : []), 5, 6, 7, 8, 9, 10, 11];
      const selSet = [17, 18, 19, 20, 21, 22, ...(HAS_BORDER ? [23, 24] : []), 25, 26, 27, 28, 29, 30, 31];
      for (const set of [unselSet, selSet]) {
        assertDistinct(set.map((i) => [`A3[${i}]`, extractSpritePixels(res3.outBuf, rects.a3[i], 15)]), 'A3 option tiles');
      }
      console.log(`  [PASS] Atlas #3 extra tiles painted (${HAS_BORDER ? 'A3[2..6,22..26]' : 'A3[2,5,6,22,25,26]; A3[3,4,23,24] stock'}), all option tiles different`);
    }
    console.log('  [PASS] 6-look Atlas #3: A3[37..42] + A3[0..1,7..21,27..36] painted; unassigned/stock sprites 100% stock');

    // Atlas #2
    const res2 = runAtlasCall(s, { id: 2, w: 512, h: 512, stockBuf: stock2, canaryPre, canaryPost, checkAbi: true });
    const a2Painted = new Set([
      ...EXT_A2,
      0, 1, 2, 3, 4, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
      21, 22, 23, 24, 25, 26,
      52, 53, 54, 55, 56, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 73, 74, 75,
    ]);
    for (const i of a2Painted) {
      const c = countPixelColors(extractSpritePixels(res2.outBuf, rects.a2[i], 14));
      assert.ok(c.bg > 1000 && (EXT_A2.includes(i) || (c.white + c.lime) >= 50), `A2[${i}] missing card/text: ${JSON.stringify(c)}`);
    }
    for (let i = 0; i < 76; i++) {
      if (a2Painted.has(i)) continue;
      const [rx, ry, rw, rh] = rects.a2[i];
      if (!rw || !rh || rx + rw > 512 || ry + rh > 512) continue;
      assert.equal(Buffer.compare(extractSpritePixels(res2.outBuf, rects.a2[i], 14), extractSpritePixels(stock2, rects.a2[i], 14)), 0, `A2[${i}] must remain stock!`);
    }
    if (EXT_SB) {
      const a2Distinct = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 52, 53, 54, 55, 56, ...(HAS_BORDER ? [57] : []), 60, 61, 62, 63, 64, 65, 66];
      assertDistinct(a2Distinct.map((i) => [`A2[${i}]`, extractSpritePixels(res2.outBuf, rects.a2[i], 14)]), 'A2 row tiles');
      console.log(`  [PASS] Atlas #2 extra tiles painted (${HAS_BORDER ? 'A2[5..9,57,60,61]' : 'A2[5..9,60,61]; A2[57] stock'}), all row tiles different`);
    }
    console.log('  [PASS] 6-look Atlas #2: A2[21..26] + Grain/Halation/HaloColor icons/tiles painted; A2[20,27..51,...] 100% stock');

    // Atlas #1
    const res1 = runAtlasCall(s, { id: 1, w: 512, h: 256, stockBuf: stock1, canaryPre, canaryPost, checkAbi: true });
    for (let i = 1; i <= 6; i++) {
      const c = countPixelColors(extractSpritePixels(res1.outBuf, rects.a1[i], 14));
      assert.ok(c.bg > 1500 && c.amber > 80 && c.white >= 30, `A1[${i}] missing card/text: ${JSON.stringify(c)}`);
    }
    for (let i = 0; i < 32; i++) {
      if (i >= 1 && i <= 6) continue;
      const [rx, ry, rw, rh] = rects.a1[i];
      if (!rw || !rh || rx + rw > 512 || ry + rh > 256) continue;
      assert.equal(Buffer.compare(extractSpritePixels(res1.outBuf, rects.a1[i], 14), extractSpritePixels(stock1, rects.a1[i], 14)), 0, `A1[${i}] must remain stock!`);
    }
    console.log('  [PASS] 6-look Atlas #1: A1[1..6] unfoc icons painted; A1[0,7..31] 100% stock');

    if (EXT_SB) {
      // Extra rows: icon id -> sprite with the firmware's own lookup (0x60c50e37, set 5), then the painted pixels
      const stock0 = Buffer.alloc(512 * 512 * 4);
      for (let i = 0; i < stock0.length; i += 4) stock0.writeUInt32LE((0x01000000 + i) >>> 0, i);
      const res0 = runAtlasCall(s, { id: 0, w: 512, h: 512, stockBuf: stock0, canaryPre, canaryPost, checkAbi: true });
      const sprite = (key) => {
        const r = s.input({ type: 'debug', op: 'call', fn: 0x60c50e37, frame: [0xf0, 28], limit: 100000,
          regs: { a0: 'scratch', d0: 5, d1: key, d2: 0, d3: 0, a2: 0, a3: 0 }, read: [['scratch', 12]], scratch: 64 });
        assert.equal(r.debug?.end, 'return');
        assert.equal(parseInt(r.debug.regs.d0, 16), 0, `icon id 0x${key.toString(16)} not in the sidebar sprite map`);
        const b = Buffer.from(r.debug.reads[0].hex, 'hex');
        return { atlas: b.readUInt32LE(0) >>> 16, idx: b.readUInt32LE(0) & 0xffff, rect: [4, 6, 8, 10].map((o) => b.readUInt16LE(o)) };
      };
      const bufs = { 0: [res0.outBuf, 14, 512, 512], 1: [res1.outBuf, 14, 512, 256], 2: [res2.outBuf, 14, 512, 512], 3: [res3.outBuf, 15, 1024, 512] };
      const V = [0x24, 0x25, 0x26, 0x27, 0x28, 0x1a0, 0x59, 0x5a, 0x1a1, 0x1a2, 0x1a3, 0x1a4, ...(HAS_BORDER ? [0x56] : [])];
      const H = [0x6f, 0x70, 0x71, 0x72, 0x73, 0x6a, ...(HAS_BORDER ? [0x6b, 0x6c] : []), 0x6d, 0x6e, 0x1a5, 0x1a6, 0x1a7, 0x1a8];
      const H_SEL = [0x83, 0x84, 0x85, 0x86, 0x87, 0x7e, ...(HAS_BORDER ? [0x7f, 0x80] : []), 0x81, 0x82, 0x1a9, 0x1aa, 0x1ab, 0x1ac];
      const px = new Map();
      for (const [keys, w, h] of [[V, 56, 48], [H, 80, 64], [H_SEL, 80, 64]]) for (const key of keys) {
        const sp = sprite(key); assert.deepEqual(sp.rect.slice(2), [w, h]);
        const [buf, sh] = bufs[sp.atlas]; const p = extractSpritePixels(buf, sp.rect, sh); const c = countPixelColors(p);
        assert.ok(c.bg > 900, `icon 0x${key.toString(16)} not painted: ${JSON.stringify(c)}`);
        const sel = keys === H_SEL || V.indexOf(key) >= 6;
        assert.ok(sel ? c.lime > 100 : c.lime === 0, `icon 0x${key.toString(16)} colours`);
        px.set(key, p);
      }
      const STR = Array.from({ length: HAS_BORDER ? 34 : 24 }, (_, k) => 0xc0 + k);
      const st = new Map();
      for (const key of STR) {
        const sp = sprite(key); assert.deepEqual(sp.rect.slice(2), [56, 24]);
        const [buf, sh] = bufs[sp.atlas]; const p = extractSpritePixels(buf, sp.rect, sh); const c = countPixelColors(p);
        assert.equal(c.bg, 0, 'strips have no card');
        const sel = key - 0xc0 >= 12;
        assert.ok(sel ? c.lime >= 60 && c.white === 0 : c.white >= 60 && c.lime === 0, `strip 0x${key.toString(16)}: ${JSON.stringify(c)}`);
        let opaque = 0; for (let o = 0; o < p.length; o += 4) if (p.readUInt32LE(o) !== 0) opaque++;
        assert.ok(opaque < 56 * 24 * 0.6, 'rest of the strip is transparent');
        st.set(key, p);
      }
      assertDistinct([...px, ...st].map(([k, p]) => [`icon 0x${k.toString(16)}`, p]), 'sidebar icons');
      // Atlas #0: nothing outside the 8 new rects changes
      const inNew = new Uint8Array(512 * 512);
      for (const key of [0x1a5, 0x1a6, 0x1a7, 0x1a8, 0x1a9, 0x1aa, 0x1ab, 0x1ac]) {
        const sp = sprite(key); assert.equal(sp.atlas, 0);
        for (let y = 0; y < 64; y++) inNew.fill(1, (sp.rect[1] + y) * 512 + sp.rect[0], (sp.rect[1] + y) * 512 + sp.rect[0] + 80);
      }
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
        if (inNew[y * 512 + x]) continue;
        const off = ((y >> 3) << 14) + MY[y & 7] + ((x & ~7) << 5) + MX[x & 7];
        if (res0.outBuf.readUInt32LE(off) !== stock0.readUInt32LE(off)) assert.fail(`Atlas #0 pixel ${x},${y} changed`);
      }
      // the stock part of the map is unchanged
      assert.deepEqual([sprite(0x01), sprite(0x51), sprite(0x13b)].map((x) => [x.atlas, x.idx]), [[1, 1], [2, 52], [3, 79]]);
      fs.mkdirSync(SHEET, { recursive: true });
      const dump = [...px, ...st].map(([k, p]) => ({ key: k, w: p.length === 80 * 64 * 4 ? 80 : 56, h: p.length === 80 * 64 * 4 ? 64 : p.length / 224, hex: p.toString('hex') }));
      fs.writeFileSync(path.join(SHEET, 'icons.json'), JSON.stringify(dump));
      console.log(`  [PASS] Extra rows: ${px.size} icon + ${st.size} strip ids resolve in the stock lookup, all painted, all different; Atlas #0 otherwise untouched`);
    }

    // Guard check (id=5 and id=3 wrong size) -> 0 bytes changed
    const res5 = runAtlasCall(s, { id: 5, w: 1024, h: 512, stockBuf: stock3, canaryPre, canaryPost });
    assert.equal(Buffer.compare(res5.outBuf, stock3), 0, 'id=5 must be strict no-op');
    const resBadSz = runAtlasCall(s, { id: 3, w: 512, h: 512, stockBuf: stock2, canaryPre, canaryPost });
    assert.equal(Buffer.compare(resBadSz.outBuf, stock2), 0, 'id=3 512x512 mismatch must be strict no-op');
    console.log('  [PASS] Non-matching atlas id/dimension guards are strict no-ops');
  } finally {
    s.close();
  }
}

// Pass 2: Missing LOOKS.BIN (cold boot) -> Atlas #1/#2 100% stock; Atlas #3 only A3[37..79] numbered
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: BASE_CARD, say: () => {} });
  try {
    s.step('wait:800');
    const c1 = runAtlasCall(s, { id: 1, w: 512, h: 256, stockBuf: stock1, canaryPre, canaryPost });
    assert.equal(Buffer.compare(c1.outBuf, stock1), 0, 'Cold boot Atlas #1 must remain 100% stock');
    const c0 = runAtlasCall(s, { id: 0, w: 512, h: 512, stockBuf: stock2, canaryPre, canaryPost });
    assert.equal(Buffer.compare(c0.outBuf, stock2), 0, 'Cold boot Atlas #0 must remain 100% stock');
    const c2 = runAtlasCall(s, { id: 2, w: 512, h: 512, stockBuf: stock2, canaryPre, canaryPost });
    assert.equal(Buffer.compare(c2.outBuf, stock2), 0, 'Cold boot Atlas #2 must remain 100% stock');

    const c3 = runAtlasCall(s, { id: 3, w: 1024, h: 512, stockBuf: stock3, canaryPre, canaryPost });
    for (let i = 37; i < 80; i++) {
      const c = countPixelColors(extractSpritePixels(c3.outBuf, rects.a3[i], 15));
      assert.ok(c.white >= 50 && c.bg > 4000, `cold A3[${i}] bad pixel stats ${JSON.stringify(c)}`);
    }
    for (let i = 0; i < 37; i++) {
      const [rx, ry, rw, rh] = rects.a3[i];
      if (!rw || !rh || rx + rw > 1024 || ry + rh > 512) continue;
      assert.equal(Buffer.compare(extractSpritePixels(c3.outBuf, rects.a3[i], 15), extractSpritePixels(stock3, rects.a3[i], 15)), 0, `cold A3[${i}] modified!`);
    }
    console.log('  [PASS] Cold boot (no LOOKS.BIN): Atlases #1/#2 & A3[0..36] 100% stock; A3[37..79] numbered');
  } finally {
    s.close();
  }
}

console.log('ART ATLAS EMU VERIFY PASS');
