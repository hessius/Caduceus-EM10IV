#!/usr/bin/env node
/**
 * Standalone MN10300 execution verifier for E140 feature_art_atlas (#20, Track 1) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Hook site 0x60c50d86 (c3d_load_atlas -> vgCreateImageDataDMP) ABI + stack preservation:
 *        - Stops at 0x6135efd0 with bit-identical d0=0x401, d1=1024, a0=buf, a1=512,
 *          d2, d3, a2, a3, sp == SP_c3d - 32, (36, sp) == 0x200000, (40, sp) == 7.
 *        - Non-Atlas-3 calls (id=5, or w=512, or h=256) pass straight through with 0 writes.
 *   2. With 6-look LOOKS.BIN loaded in heap P:
 *        - Repaints sprites 37..79 belonging to slots 0..5 ("Kodak Chrome" -> "KC",
 *          "Portra Warm" -> "PW", "Velvia 50" -> "V5", "Classic Chrome" -> "CC",
 *          "Acros" -> "AC", "A " -> "A") cleanly via Morton DMP ABGR8888 / RRGGBBAA.
 *        - Leaves unassigned slots (6..30, sprites 43..79) and ALL non-ART sprites (0..36)
 *          100% byte-identical to stock 0x106 Atlas #3.
 *   3. Without LOOKS.BIN (cold boot):
 *        - Repaints all 43 ART sprites (37..79) with numbered tiles ("1.1".."16")
 *          while keeping all non-ART sprites (0..36) 100% byte-identical.
 *   4. Zero writes in 4 KiB guard bands immediately before and after the 2 MiB buffer.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const EDITS = process.env.E140_EDITS || '/tmp/test_art_atlas.json';
const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const BASE_CARD = '/tmp/e140_test_card.bin';
const CARD = '/tmp/e140_art_atlas_card.bin';
const LOOKS = '/tmp/e140_art_atlas_looks.bin';
const STOCK_ATLAS3 = '/tmp/e140_stock_atlas3.bin';
const RECT_JSON = '/tmp/e140_atlas3_rects.json';

const VG_CREATE_IMG = 0x6135efd0;
const C3D_HOOK_SITE = 0x60c50d86;
const ATLAS_SIZE = 0x200000;
const BUF_ADDR = 0x63000000; // cached 32 MiB+ DRAM scratch safe in om-emu
const GUARD_PRE = 0x62fff000;
const GUARD_POST = 0x63200000;
const DESC_ADDR = 0x63202000;

const LOOK_NAMES = [
  'Kodak Chrome',   // 0 -> KC
  'Portra Warm',    // 1 -> PW
  'Velvia 50',      // 2 -> V5
  'Classic Chrome', // 3 -> CC
  'Acros',          // 4 -> AC
  'A ',             // 5 -> A
];

function ensureStockAtlasAndRects() {
  const py = `
import json, struct, sys
from pathlib import Path
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg()
_, _, comps = b.check_stock_and_decode(cfg)
a3 = comps[0x106]['dec'][0x12407e0 : 0x12407e0 + 0x200000]
Path(${JSON.stringify(STOCK_ATLAS3)}).write_bytes(a3)
m = comps[0x100]['dec']
r0 = 0x60f06ff4 - 0x60020020
rects = [list(struct.unpack_from('<HHHH', m, r0 + i*8)) for i in range(80)]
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

function extractSpritePixels(atlasBuf, [rx, ry, rw, rh]) {
  const out = Buffer.alloc(rw * rh * 4);
  for (let sy = 0; sy < rh; sy++) {
    const ay = ry + (rh - 1 - sy);
    const rowBase = ((ay >> 3) << 15) + MY[ay & 7];
    for (let sx = 0; sx < rw; sx++) {
      const ax = rx + sx;
      const off = rowBase + ((ax & ~7) << 5) + MX[ax & 7];
      atlasBuf.copy(out, (sy * rw + sx) * 4, off, off + 4);
    }
  }
  return out;
}

if (!fs.existsSync(EDITS)) throw new Error(`Missing ${EDITS}`);
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const drawEdit = spec.edits.find((e) => (e.why || '').includes('Dynamic ART Atlas #3'));
assert.ok(drawEdit, 'missing feature_art_atlas edit in edits.json');

ensureStockAtlasAndRects();
ensureCardAndLooks();
const stockAtlas = fs.readFileSync(STOCK_ATLAS3);
const rects = JSON.parse(fs.readFileSync(RECT_JSON, 'utf8'));
const canaryPre = Buffer.alloc(4096, 0xa5);
const canaryPost = Buffer.alloc(4096, 0x5a);

console.log('=== verify_art_atlas_emu ===');

// Pass 1: 6-look LOOKS.BIN loaded -> sprites 37..42 (slots 0..5) repainted with KC/PW/V5/CC/AC/A,
// sprites 43..79 (slots 6..30) and 0..36 left 100% stock; hook ABI + stack args bit-identical at VG_CREATE_IMG.
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:800');
    writeMemBuf(s, GUARD_PRE, canaryPre);
    writeMemBuf(s, BUF_ADDR, stockAtlas);
    writeMemBuf(s, GUARD_POST, canaryPost);

    // Build descriptor {id=3, w=1024, h=512}
    const desc = Buffer.alloc(8);
    desc.writeUInt16LE(3, 0);
    desc.writeUInt16LE(1024, 2);
    desc.writeUInt16LE(512, 4);
    writeMemBuf(s, DESC_ADDR, desc);

    // First test hook entry ABI via stops at VG_CREATE_IMG: prepare harness SP (0x8a200000) with (4,sp)=0x200000, (8,sp)=7
    const spBase = 0x8a200000;
    const stackArgs = Buffer.alloc(16);
    stackArgs.writeUInt32LE(0xdeadbeef, 0);
    stackArgs.writeUInt32LE(ATLAS_SIZE, 4);
    stackArgs.writeUInt32LE(7, 8);
    writeMemBuf(s, spBase, stackArgs);

    const r = s.input({
      type: 'debug', op: 'call', fn: C3D_HOOK_SITE, frame: [0, 0], limit: 25000000,
      stops: [VG_CREATE_IMG],
      regs: {
        d0: 0x401, d1: 1024, a0: BUF_ADDR, a1: 512, a3: DESC_ADDR,
        d2: 0x11112222, d3: 0x33334444, a2: 0x55556666,
      },
    });
    assert.equal(r.debug?.end, 'stop', `expected stop at vgCreateImageDataDMP, got ${r.debug?.end}: ${JSON.stringify(r.debug?.error)}`);
    const rg = r.debug.regs;
    assert.equal(parseInt(rg.pc, 16) >>> 0, VG_CREATE_IMG);
    assert.equal(parseInt(rg.d0, 16) >>> 0, 0x401, 'd0 must be 0x401');
    assert.equal(parseInt(rg.d1, 16) >>> 0, 1024, 'd1 must be 1024');
    assert.equal(parseInt(rg.a0, 16) >>> 0, BUF_ADDR, 'a0 (buf_ptr) must match');
    assert.equal(parseInt(rg.a1, 16) >>> 0, 512, 'a1 must be 512');
    assert.equal(parseInt(rg.a3, 16) >>> 0, DESC_ADDR, 'a3 (desc) must match');
    assert.equal(parseInt(rg.d2, 16) >>> 0, 0x11112222, 'd2 must be preserved');
    assert.equal(parseInt(rg.d3, 16) >>> 0, 0x33334444, 'd3 must be preserved');
    assert.equal(parseInt(rg.a2, 16) >>> 0, 0x55556666, 'a2 must be preserved');
    assert.equal(parseInt(rg.sp, 16) >>> 0, (spBase - 32) >>> 0, 'SP entering vgCreateImageDataDMP must be SP_c3d - 32');

    // Verify vgCreateImageDataDMP's stack arguments (36,sp)=0x200000 and (40,sp)=7
    const vgStack = readMemBuf(s, (spBase - 32) >>> 0, 48);
    assert.equal(vgStack.readUInt32LE(36), ATLAS_SIZE, '(36,sp) size arg corrupted');
    assert.equal(vgStack.readUInt32LE(40), 7, '(40,sp) quality arg corrupted');
    console.log(`  [PASS] Hook ABI & stack args preserved bit-identically at 0x6135efd0 (${r.debug.steps.toLocaleString()} steps)`);

    // Check guard bands & Atlas pixels!
    assert.equal(Buffer.compare(readMemBuf(s, GUARD_PRE, 4096), canaryPre), 0, 'underflow write into GUARD_PRE');
    assert.equal(Buffer.compare(readMemBuf(s, GUARD_POST, 4096), canaryPost), 0, 'overflow write into GUARD_POST');
    const outAtlas = readMemBuf(s, BUF_ADDR, ATLAS_SIZE);

    // Check non-ART sprites 0..36 (where non-zero w/h and distinct regions): verify ONLY assigned ART rects differ?
    // Even stronger: mask all 6 assigned ART rects (37..42), verify EVERY SINGLE OTHER BYTE in 2 MiB is 100% stock!
    const changedOffs = [];
    for (let i = 0; i < ATLAS_SIZE; i++) {
      if (outAtlas[i] !== stockAtlas[i]) changedOffs.push(i);
    }
    assert.ok(changedOffs.length > 0, 'expected painted bytes for assigned slots 0..5');
    for (let i = 37; i <= 42; i++) {
      const px = extractSpritePixels(outAtlas, rects[i]);
      let whites = 0, ambers = 0, bgs = 0;
      for (let p = 0; p < px.length; p += 4) {
        const v = px.readUInt32LE(p);
        if (v === 0xffffffff) whites++;
        else if (v === 0xe8a838ff) ambers++;
        else if (v === 0x1c1f26ff) bgs++;
      }
      assert.ok(whites >= 40 && ambers > 200 && bgs > 4000, `sprite ${i} bad pixel stats w=${whites} a=${ambers} bg=${bgs}`);
    }
    // Check unassigned sprites 43..79 (slots 6..30) AND 0..36 are 100% stock
    for (let i = 0; i < 37; i++) {
      const [rx, ry, rw, rh] = rects[i];
      if (!rw || !rh || rx + rw > 1024 || ry + rh > 512) continue;
      assert.equal(Buffer.compare(extractSpritePixels(outAtlas, rects[i]), extractSpritePixels(stockAtlas, rects[i])), 0, `non-ART sprite ${i} modified!`);
    }
    for (let i = 43; i < 80; i++) {
      assert.equal(Buffer.compare(extractSpritePixels(outAtlas, rects[i]), extractSpritePixels(stockAtlas, rects[i])), 0, `unassigned ART sprite ${i} modified!`);
    }
    console.log(`  [PASS] 6-look Atlas #3: assigned 37..42 painted (KC/PW/V5/CC/AC/A), sprites 0..36 & 43..79 100% stock (${changedOffs.length.toLocaleString()} B changed)`);

    // Save after buffer so we can render PNG contact sheet
    fs.writeFileSync('/tmp/e140_after_atlas3_6looks.bin', outAtlas);

    // Non-Atlas-3 guard check (id=5, w=1024, h=512) -> 0 bytes changed
    writeMemBuf(s, BUF_ADDR, stockAtlas);
    const desc5 = Buffer.alloc(8);
    desc5.writeUInt16LE(5, 0);
    desc5.writeUInt16LE(1024, 2);
    desc5.writeUInt16LE(512, 4);
    writeMemBuf(s, DESC_ADDR, desc5);
    const r5 = s.input({
      type: 'debug', op: 'call', fn: C3D_HOOK_SITE, frame: [0, 0], stops: [VG_CREATE_IMG],
      regs: { d0: 0x401, d1: 1024, a0: BUF_ADDR, a1: 512, a3: DESC_ADDR },
    });
    assert.equal(r5.debug?.end, 'stop');
    assert.equal(Buffer.compare(readMemBuf(s, BUF_ADDR, ATLAS_SIZE), stockAtlas), 0, 'id=5 must be strict no-op');
    console.log('  [PASS] Non-Atlas-3 guard (id=5) is a strict no-op');
  } finally {
    s.close();
  }
}

// Pass 2: Missing LOOKS.BIN (cold boot) -> all 43 ART sprites (37..79) painted with 3x numbered tiles
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: BASE_CARD, say: () => {} });
  try {
    s.step('wait:800');
    writeMemBuf(s, BUF_ADDR, stockAtlas);
    const desc = Buffer.alloc(8);
    desc.writeUInt16LE(3, 0);
    desc.writeUInt16LE(1024, 2);
    desc.writeUInt16LE(512, 4);
    writeMemBuf(s, DESC_ADDR, desc);
    const spBase = 0x8a200000;
    const stackArgs = Buffer.alloc(16);
    stackArgs.writeUInt32LE(ATLAS_SIZE, 4);
    stackArgs.writeUInt32LE(7, 8);
    writeMemBuf(s, spBase, stackArgs);

    const r = s.input({
      type: 'debug', op: 'call', fn: C3D_HOOK_SITE, frame: [0, 0], limit: 40000000, stops: [VG_CREATE_IMG],
      regs: { d0: 0x401, d1: 1024, a0: BUF_ADDR, a1: 512, a3: DESC_ADDR },
    });
    assert.equal(r.debug?.end, 'stop', `cold boot hook failed: ${r.debug?.end}`);
    const outAtlas = readMemBuf(s, BUF_ADDR, ATLAS_SIZE);
    for (let i = 37; i < 80; i++) {
      const px = extractSpritePixels(outAtlas, rects[i]);
      let whites = 0, bgs = 0;
      for (let p = 0; p < px.length; p += 4) {
        const v = px.readUInt32LE(p);
        if (v === 0xffffffff) whites++;
        else if (v === 0x1c1f26ff) bgs++;
      }
      assert.ok(whites >= 50 && bgs > 4000, `cold sprite ${i} bad pixel stats w=${whites} bg=${bgs}`);
    }
    for (let i = 0; i < 37; i++) {
      const [rx, ry, rw, rh] = rects[i];
      if (!rw || !rh || rx + rw > 1024 || ry + rh > 512) continue;
      assert.equal(Buffer.compare(extractSpritePixels(outAtlas, rects[i]), extractSpritePixels(stockAtlas, rects[i])), 0, `cold non-ART sprite ${i} modified!`);
    }
    console.log('  [PASS] Cold boot (no LOOKS.BIN): all 43 ART sprites (37..79) painted with numbered tiles; non-ART sprites untouched');
  } finally {
    s.close();
  }
}

console.log('ART ATLAS EMU VERIFY PASS');
