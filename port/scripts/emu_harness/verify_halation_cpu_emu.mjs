#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_halation_cpu (#99) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Binary / symbol / WDT checks on caduceus_both_halation_cpu/edits.json:
 *        - WDT sites 0x6005b241 & 0x6005bcfd patched to `mov 30,d0` (801e)
 *        - SF_FINAL_WORD 0x60365d97 == hlc_sf_final
 *   2. Bit-exact pixel parity of `hl_run` on synthetic YUV422 0x0302 buffers in om-emu:
 *        - Red Low / Red Med / Red High (`gmax = 112 / 176 / 240`, `tint = 1`)
 *        - Amber Med (`tint = 2`), Warm Med (`tint = 3`), Cool Med (`tint = 4`)
 *        - Coverage cap (`3 * cnt > cells` daylight wall skips Pass C -> byte-identical)
 *        - Empty highlight grid (`Y <= 224` skips Pass C -> byte-identical)
 *        - Record validation guards (bad format 0x0305, W=60, W=66, H=2, xoff!=0, size<pitch*H, bad bus)
 *        - Halo chroma polarity check (Red: dCr > 0, dCb < 0; Cool: dCb > 0, dCr < 0)
 *   3. Work-list + `hlc_sf_final` entry gating (`0x6036ae23` bailout vs `0x6036aca8` active path):
 *        - Bloom-only (`eff=1, tint=0`), Clarity (`eff=3`), Off (`eff=0`), stock Soft Focus (`0x01010065`),
 *          job+12=1, LV (`job+20=0x0030`), and missing LOOKS.BIN bail straight to 0x6036ae23.
 *        - Halation (`eff=2, tint=0..4`, `str=1..5`) & Bloom+Tint (`eff=1, tint=1..4`) on key=2 (key=11 Color Creator -> stock, #117)
 *          reach 0x6036aca8 with exact `(tint << 4) | stage`.
 *   4. Live-camera Color Creator `Halo+Grain` + `HaloRedM` S1/S2 boot & shutter smoke tests.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_halation_cpu/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_halation_cpu_card.bin');
const LOOKS = tp('e140_halation_cpu_looks.bin');

const SF_FINAL_STOCK = 0x6036ae23;
const SF_INTERMEDIATE = 0x6036aca8;
const SF_PASS_1 = 0x6036ac36;
const GF_DEV_ENTRY = 0x60368bb8;
const PLAIN_DEV_ENTRY = 0x60364af9;
const SF_KEY = 0x01010065;

const THR = 224;
const GMAX = [112, 176, 240];
const TINTS = {
  1: [48, -24, 72],  // red
  2: [56, -48, 48],  // amber
  3: [56, -36, 30],  // warm
  4: [48, 48, -20],  // cool
};

const LOOK_SPECS = [
  { name: 'Off',       effect_id: 0, effect_strength: 0, bloom_tint: 0, grain: 0 }, // 0
  { name: 'Bloom4',    effect_id: 1, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 1
  { name: 'HaloRedM',  effect_id: 2, effect_strength: 4, bloom_tint: 1, grain: 0 }, // 2
  { name: 'Clarity4',  effect_id: 3, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 3
  { name: 'HaloDefM',  effect_id: 2, effect_strength: 4, bloom_tint: 0, grain: 0 }, // 4
  { name: 'HaloLow',   effect_id: 2, effect_strength: 1, bloom_tint: 1, grain: 0 }, // 5
  { name: 'HaloHigh',  effect_id: 2, effect_strength: 5, bloom_tint: 1, grain: 0 }, // 6
  { name: 'HaloAmber', effect_id: 1, effect_strength: 4, bloom_tint: 2, grain: 0 }, // 7
  { name: 'HaloWarm',  effect_id: 1, effect_strength: 4, bloom_tint: 3, grain: 0 }, // 8
  { name: 'HaloCool',  effect_id: 1, effect_strength: 4, bloom_tint: 4, grain: 0 }, // 9
  { name: 'HaloGrain', effect_id: 2, effect_strength: 4, bloom_tint: 1, grain: 2 }, // 10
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

function makeTestLooks() {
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
  assert.equal(r.status, 0, `makeTestLooks failed: ${r.stderr}`);
}

/** Exact integer mirror of refs/caduceus-ep7/patches/halation/verify.py:model(). */
function hlModel(picBuf, w, h, stride, tintRow, gmax) {
  const a = new Uint8Array(picBuf);
  const gw = (w + 63) >> 6;
  const gh = (h + 63) >> 6;
  const grid = new Uint8Array(gh * gw);

  // Pass A
  for (let y = 2; y < h; y += 4) {
    const rowOff = y * stride * 2;
    const gr = (y >> 6) * gw;
    for (let x = 0; x < w; x += 2) {
      const e = a[rowOff + x * 2] - THR;
      if (e > 0) {
        const idx = gr + (x >> 6);
        grid[idx] = Math.min(grid[idx] + (e >> 2), 248);
      }
    }
  }

  // Pass B box helper ([1 2 1 + 2] >> 2 twice)
  const box = (arr) => {
    let cur = arr.slice();
    for (let pass = 0; pass < 2; pass++) {
      const nxt = new Int32Array(cur.length);
      for (let i = 0; i < cur.length; i++) {
        const L = i > 0 ? cur[i - 1] : 0;
        const M = cur[i];
        const R = i + 1 < cur.length ? cur[i + 1] : 0;
        nxt[i] = (L + 2 * M + R + 2) >> 2;
      }
      cur = nxt;
    }
    return cur;
  };

  for (let r = 0; r < gh; r++) {
    const line = new Int32Array(gw);
    for (let c = 0; c < gw; c++) line[c] = grid[r * gw + c];
    const out = box(line);
    for (let c = 0; c < gw; c++) grid[r * gw + c] = out[c];
  }
  for (let c = 0; c < gw; c++) {
    const col = new Int32Array(gh);
    for (let r = 0; r < gh; r++) col[r] = grid[r * gw + c];
    const out = box(col);
    for (let r = 0; r < gh; r++) grid[r * gw + c] = out[r];
  }

  let cnt = 0;
  for (let i = 0; i < grid.length; i++) {
    const u = Math.min(255, (21 * grid[i]) >> 3);
    const g = (((u * (511 - u)) >> 8) * gmax) >> 8;
    grid[i] = g;
    if (g >= 16) cnt++;
  }
  if (cnt === 0 || 3 * cnt > gw * gh) {
    return { out: Buffer.from(a), cnt };
  }

  const [dy, d0, d1] = tintRow;
  const gp = new Uint8Array(32 * gw);
  for (let y = 0; y < h; y++) {
    const fy = y - 32;
    const g0 = fy >= 0 ? (fy >> 6) : 0;
    const t = fy >= 0 ? (fy & 63) : 0;
    const g1 = Math.min(g0 + 1, gh - 1);
    const r0 = g0 * gw;
    const r1 = g1 * gw;
    let any = 0;
    for (let c = 0; c < gw; c++) any |= grid[r0 + c] | grid[r1 + c];
    if (!any) continue;

    const li = (col) => {
      const c = Math.max(0, Math.min(gw - 1, col));
      const v0 = grid[r0 + c];
      const v1 = grid[r1 + c];
      return (64 * v0 + (v1 - v0) * t) >> 6;
    };

    let gi = 0;
    for (let k = 0; k <= gw; k++) {
      const aa = li(k - 1);
      const bb = li(k);
      const step = 2 * (bb - aa);
      let v = 64 * aa;
      let n = 32;
      if (k === 0) {
        v += 16 * step;
        n = 16;
      }
      if (k === gw) n = 16;
      for (let i = 0; i < n; i++) {
        gp[gi++] = (v >> 6) & 0xff;
        v += step;
      }
    }

    const rowOff = y * stride * 2;
    for (let p = 0; p < (w >> 1); p++) {
      const gg = gp[p];
      if (!gg) continue;
      const idx = rowOff + p * 4;
      const y0 = a[idx];
      const c0 = a[idx + 1];
      const y1 = a[idx + 2];
      const c1 = a[idx + 3];
      const t0 = (255 - y0) * gg;
      const t1 = (255 - y1) * gg;
      a[idx] = y0 + ((dy * t0) >> 16);
      a[idx + 2] = y1 + ((dy * t1) >> 16);
      a[idx + 1] = Math.max(0, Math.min(255, c0 + ((d0 * t0) >> 16)));
      a[idx + 3] = Math.max(0, Math.min(255, c1 + ((d1 * t0) >> 16)));
    }
  }
  return { out: Buffer.from(a), cnt };
}

function makeScene(w, h, stride, spots, { wallRows = 0, darkMax = 100 } = {}) {
  const buf = Buffer.alloc(h * stride * 2);
  let seed = 0x12345678;
  const next8 = () => {
    seed ^= (seed << 13) >>> 0;
    seed ^= (seed >>> 17) >>> 0;
    seed ^= (seed << 5) >>> 0;
    return seed & 0xff;
  };
  for (let y = 0; y < h; y++) {
    const rowOff = y * stride * 2;
    for (let x = 0; x < w; x += 2) {
      let y0 = 32 + (next8() % (darkMax - 32));
      let y1 = 32 + (next8() % (darkMax - 32));
      if (y < wallRows) {
        y0 = 250;
        y1 = 250;
      }
      for (const [cx, cy, r] of spots) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) y0 = 255;
        if ((x + 1 - cx) ** 2 + (y - cy) ** 2 <= r * r) y1 = 255;
      }
      const p = rowOff + x * 2;
      buf[p] = y0;
      buf[p + 1] = 128;
      buf[p + 2] = y1;
      buf[p + 3] = 128;
    }
  }
  return buf;
}

function makeRec({ bus, fmt = 0x0302, stride, w, h, xoff = 0, yoff = 0, size }) {
  const rec = Buffer.alloc(88);
  rec.writeUInt32LE(bus >>> 0, 0);
  rec.writeUInt16LE(fmt & 0xffff, 8);
  rec.writeUInt16LE(stride & 0xffff, 10);
  rec.writeUInt16LE(w & 0xffff, 12);
  rec.writeUInt16LE(h & 0xffff, 14);
  rec.writeUInt16LE(xoff & 0xffff, 20);
  rec.writeUInt16LE(yoff & 0xffff, 22);
  rec.writeUInt32LE(size >>> 0, 72);
  rec.writeUInt32LE(0x1000, 76);
  return rec;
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

function makeJobBuf({ key = 2, jobType = 0x1000, flags = 0, job12 = 0, split = 0, entCount = 0 } = {}) {
  const job = Buffer.alloc(15520);
  job.writeUInt8(job12 & 0xff, 12);
  job.writeUInt32LE(flags >>> 0, 16);
  job.writeUInt16LE(jobType & 0xffff, 20);
  job.writeUInt8(split & 0xff, 25);
  job.writeUInt32LE(key >>> 0, 11308);
  job.writeUInt16LE(entCount & 0xffff, 11314);
  return job;
}

// ART Picture Mode rows below Color Creator: row n+1 = ART slot n = look n (row -1 = Color Creator).
// sid 111 is the filter, so variations share a value (Pop Art I/II = 8, ...).
const ART_SID111 = [8, 8, 9, 10, 10, 11, 12, 12, 13, 13, 13];
let artRow = -1;
function gotoSlot(s, slot) {
  while (artRow < slot) { for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true); artRow++; }
  while (artRow > slot) { for (const t of ['ok', 'up', 'ok']) assert.equal(s.step(t).ok, true); artRow--; }
  const want = slot < 0 ? 21 : ART_SID111[slot];
  assert.equal(s.step('setting:111').setting.value, want, `expected ART slot ${slot} (sid 111 = ${want})`);
}

function navToColorCreatorHue(s, hueIdx) {
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok',
    'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `nav CC step ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21, 'expected Color Creator (sid 111 = 21)');
  assert.equal(s.step(`SET:617=${hueIdx}`).ok, true, `set hue ${hueIdx}`);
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
const editsSpec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const findEdit = (substr) => editsSpec.edits.find((e) => (e.why || '').includes(substr));
const sfEdit = findEdit('hook SF final work-list word');
const wdt1 = findEdit('WDT timeout 10s -> 30s (site 1)');
const wdt2 = findEdit('WDT timeout 10s -> 30s (site 2)');
const runEdit = findEdit('feature_halation_cpu .hlc_run');
const entryEdit = findEdit('feature_halation_cpu .hlc_entry');
assert.ok(sfEdit && wdt1 && wdt2 && runEdit && entryEdit, 'missing halation_cpu edits in edits.json');
assert.equal(wdt1.new, '801e', 'WDT site 1 must be mov 30,d0');
assert.equal(wdt2.new, '801e', 'WDT site 2 must be mov 30,d0');

const SF_WORD = Buffer.from(sfEdit.new, 'hex').readUInt32LE(0);
const ENTRY_ADDR = parseInt(entryEdit.addr, 16) >>> 0;
// #114: the word points at a section gate (btst READY; beq stock; jmp hlc_sf_final) when one is built.
const gate = editsSpec.edits.find((e) => (parseInt(e.addr, 16) >>> 0) === SF_WORD && (e.why || '').startsWith('section gate'));
let HLC_SF_FINAL = SF_WORD;
if (gate) {
  const g = Buffer.from(gate.new, 'hex');
  assert.equal(g.subarray(0, 7).toString('hex'), 'fe0271e472a201', 'gate tests READY bit 8');
  assert.equal(g[9], 0xdc, 'gate ready path is jmp d32');
  HLC_SF_FINAL = (SF_WORD + 9 + g.readInt32LE(10)) >>> 0;
}
assert.equal(HLC_SF_FINAL, ENTRY_ADDR, 'SF final word (via section gate) must reach .hlc_entry (hlc_sf_final)');
const HL_RUN = parseInt(runEdit.addr, 16) >>> 0;

ensureCard();
makeTestLooks();

console.log(`=== verify_halation_cpu_emu: hlc_sf_final=0x${HLC_SF_FINAL.toString(16)} hl_run=0x${HL_RUN.toString(16)} ===`);

await runWithSession(true, async (s) => {
  s.step('wait:800');

  // 1. Verify patched WDT bytes in live emulated memory
  for (const wdtAddr of [0x6005b241, 0x6005bcfd]) {
    const rr = s.input({ type: 'debug', op: 'read', addr: wdtAddr, size: 2 });
    assert.equal(rr.debug?.hex, '801e', `live WDT @0x${wdtAddr.toString(16)} must be 801e`);
  }
  console.log('  [PASS] WDT runtime timeouts patched to 30s (0x6005b241, 0x6005bcfd -> 801e)');

  // 2. Pixel-for-pixel halation model parity on hl_run
  const picBus = 0xa3000000;
  const picCached = 0x63000000;
  const W = 512, H = 512, STRIDE = 512; // 8 x 8 = 64 cells
  const darkSpotScene = makeScene(W, H, STRIDE, [[224, 224, 8]]); // compact spot in cell (3,3)
  const validRec = makeRec({ bus: picBus, stride: STRIDE, w: W, h: H, size: W * H * 2 });

  const cases = [
    ['Red Low',   1, 1],
    ['Red Med',   1, 2],
    ['Red High',  1, 3],
    ['Amber Med', 2, 2],
    ['Warm Med',  3, 2],
    ['Cool Med',  4, 2],
  ];

  const flushCount = (r) => (r.debug?.stubs || []).find(([k]) => k === 'K-CFLUSH')?.[1] ?? 0;
  const stepsByCase = {};
  const flushesByCase = {};
  for (const [label, tint, stage] of cases) {
    const word = (tint << 4) | stage;
    const { out: expOut, cnt } = hlModel(darkSpotScene, W, H, STRIDE, TINTS[tint], GMAX[stage - 1]);
    assert.ok(cnt > 0 && 3 * cnt <= 64, `${label} test fixture cnt=${cnt} must trigger halation`);

    const r = s.input({
      type: 'debug', op: 'call', fn: HL_RUN, frame: [0xf0, 96], limit: 60000000,
      regs: { a0: 'scratch', d0: word, d2: 0x2222, d3: 0x3333, a2: 0xa2a2, a3: 0xa3a3 },
      mem: [['scratch', validRec.toString('hex')], [picCached, darkSpotScene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `${label} hl_run failed: ${JSON.stringify(r.debug?.error)}`);
    if (typeof r.debug?.steps === 'number') {
      stepsByCase[label] = r.debug.steps;
      flushesByCase[label] = flushCount(r);
      assert.ok(r.debug.steps > 0 && r.debug.steps < 25000000, `${label} unexpected step count ${r.debug.steps}`);
    }
    const gotOut = readMemBuf(s, picCached, W * H * 2);
    assert.equal(Buffer.compare(gotOut, expOut), 0, `${label} byte mismatch vs hlModel()`);

    // Check chroma polarity in ring just outside spot (x=212, y=224)
    const pOff = (224 * STRIDE + 212) * 2;
    const dY = gotOut[pOff] - darkSpotScene[pOff];
    const dCb = gotOut[pOff + 1] - darkSpotScene[pOff + 1];
    const dCr = gotOut[pOff + 3] - darkSpotScene[pOff + 3];
    assert.ok(dY > 0, `${label} expected dY > 0 at halo ring, got ${dY}`);
    if (tint === 1) assert.ok(dCb < 0 && dCr > 0, `Red expected dCb<0 & dCr>0, got (${dCb}, ${dCr})`);
    if (tint === 4) assert.ok(dCb > 0 && dCr < 0, `Cool expected dCb>0 & dCr<0, got (${dCb}, ${dCr})`);
  }
  console.log(`  [PASS] hl_run bit-exact model parity (Red Low/Med/High, Amber/Warm/Cool Med + chroma polarity; Red Med steps=${stepsByCase['Red Med'] ?? 'n/a'}, flushes=${flushesByCase['Red Med'] ?? 'n/a'})`);

  // 2b. Non-64-multiple width (W=336 -> W%64=16) + top band y<32 + partial trailing col parity
  {
    const nw = 336, nh = 200, nstride = 336;
    const oddScene = makeScene(nw, nh, nstride, [[324, 16, 6]]);
    const oddRec = makeRec({ bus: picBus, stride: nstride, w: nw, h: nh, size: nw * nh * 2 });
    const { out: expOdd, cnt } = hlModel(oddScene, nw, nh, nstride, TINTS[1], GMAX[1]);
    const oddCells = ((nw + 63) >> 6) * ((nh + 63) >> 6);
    assert.ok(cnt > 0 && 3 * cnt <= oddCells, `W=336 test fixture cnt=${cnt} must trigger halation`);
    const r = s.input({
      type: 'debug', op: 'call', fn: HL_RUN, frame: [0xf0, 96], limit: 60000000,
      regs: { a0: 'scratch', d0: (1 << 4) | 2, d2: 0x2222, d3: 0x3333, a2: 0xa2a2, a3: 0xa3a3 },
      mem: [['scratch', oddRec.toString('hex')], [picCached, oddScene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `W=336 hl_run failed: ${JSON.stringify(r.debug?.error)}`);
    const gotOdd = readMemBuf(s, picCached, nw * nh * 2);
    assert.equal(Buffer.compare(gotOdd, expOdd), 0, 'W=336 H=200 byte mismatch vs hlModel()');
    console.log(`  [PASS] hl_run W=336 H=200 (W%64=16, y<32 spot) bit-exact parity (cnt=${cnt}/${oddCells}, steps=${r.debug?.steps ?? 'n/a'}, flushes=${flushCount(r)})`);
  }

  // 3. Coverage cap (> 1/3 cells glowing) & empty grid -> untouched bytes
  const skipSteps = {};
  const skipFlushes = {};
  for (const [label, scene] of [
    ['daylight coverage cap', makeScene(W, H, STRIDE, [], { wallRows: 260 })],
    ['empty dark grid',       makeScene(W, H, STRIDE, [], { darkMax: 180 })],
  ]) {
    const { out: expOut, cnt } = hlModel(scene, W, H, STRIDE, TINTS[1], GMAX[2]);
    assert.equal(Buffer.compare(expOut, scene), 0, `${label} model precondition`);
    const r = s.input({
      type: 'debug', op: 'call', fn: HL_RUN, frame: [0xf0, 96], limit: 60000000,
      regs: { a0: 'scratch', d0: (1 << 4) | 3 },
      mem: [['scratch', validRec.toString('hex')], [picCached, scene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `${label} failed`);
    skipSteps[label] = r.debug?.steps ?? 'n/a';
    skipFlushes[label] = flushCount(r);
    if (typeof r.debug?.steps === 'number') {
      assert.ok(r.debug.steps > 0 && r.debug.steps < 25000000, `${label} unexpected step count ${r.debug.steps}`);
    }
    const gotOut = readMemBuf(s, picCached, W * H * 2);
    assert.equal(Buffer.compare(gotOut, scene), 0, `${label} modified photo unexpectedly (cnt=${cnt})`);
  }
  console.log(`  [PASS] hl_run coverage cap (>1/3 cells, steps=${skipSteps['daylight coverage cap']}, flushes=${skipFlushes['daylight coverage cap']}) & empty grid (steps=${skipSteps['empty dark grid']}, flushes=${skipFlushes['empty dark grid']}) skip Pass C`);

  // 4. Record validation guards on hl_run (uncapped 256x256 + stops:[E140_MALLOC] so bypassing guards fails loudly)
  const gW = 256, gH = 256;
  const guardScene = makeScene(gW, gH, gW, [[128, 128, 8]]);
  const guardCases = [
    ['bad format 0x0305', { bus: picBus, fmt: 0x0305, stride: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['W < 64 (60)',       { bus: picBus, stride: 64, w: 60, h: gH, size: 64 * gH * 2 }],
    ['W % 8 != 0 (68)',   { bus: picBus, stride: 68, w: 68, h: gH, size: 68 * gH * 2 }],
    ['W % 4 != 0 (66)',   { bus: picBus, stride: 66, w: 66, h: gH, size: 66 * gH * 2 }],
    ['pitch < W',         { bus: picBus, stride: 248, w: 256, h: gH, size: 248 * gH * 2 }],
    ['H < 4 (2)',         { bus: picBus, stride: gW, w: gW, h: 2, size: gW * 2 * 2 }],
    ['xoff != 0',         { bus: picBus, stride: gW, w: gW, h: gH, xoff: 2, size: gW * gH * 2 }],
    ['size < pitch*H',    { bus: picBus, stride: gW, w: gW, h: gH, size: gW * gH * 2 - 4 }],
    ['bus < 0xa0000000',  { bus: 0x50000000, stride: gW, w: gW, h: gH, size: gW * gH * 2 }],
    ['bus 0xc0..0xc3',    { bus: 0xc1000000, stride: gW, w: gW, h: gH, size: gW * gH * 2 }],
  ];
  for (const [label, rOpts] of guardCases) {
    const rec = makeRec(rOpts);
    const r = s.input({
      type: 'debug', op: 'call', fn: HL_RUN, frame: [0xf0, 96], limit: 2000000,
      stops: [0x60022782], // E140_MALLOC must not be reached when a guard rejects
      regs: { a0: 'scratch', d0: (1 << 4) | 2 },
      mem: [['scratch', rec.toString('hex')], [picCached, guardScene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `guard ${label} reached malloc or trapped (end=${r.debug?.end})`);
    const got = readMemBuf(s, picCached, guardScene.length);
    assert.equal(Buffer.compare(got, guardScene), 0, `guard ${label} modified photo`);
  }
  console.log('  [PASS] hl_run record guards (format, W/H/pitch bounds, W%8, xoff, size, bad bus, 0 malloc)');

  // 5. Work-list + hlc_sf_final entry gating
  navToColorCreatorHue(s, 2); // HaloRedM
  // #115: Color Creator picture mode -> no 0x80 / hlc_sf_final push, whatever the job key
  for (const key of [2, 11]) {
    const job = makeJobBuf({ key, jobType: 0x1000 });
    const rw = s.input({
      type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      read: [['scratch+16', 4], ['scratch+10984', 120]],
      scratch: 16384,
    });
    assert.equal(rw.debug?.ok, true, `CC key=${key} wl failed`);
    const flags = Buffer.from(rw.debug.reads[0].hex, 'hex').readUInt32LE(0);
    const wlBuf = Buffer.from(rw.debug.reads[1].hex, 'hex');
    const ents = Array.from({ length: 10 }, (_, i) => wlBuf.readUInt32LE(i * 12));
    assert.equal(flags, 0, `CC picture mode HaloRedM key=${key}: no 0x80 (#115)`);
    assert.ok(!ents.includes(SF_WORD), `CC picture mode HaloRedM key=${key}: no hlc_sf_final (#115)`);
  }
  console.log('  [PASS] #115: Color Creator picture mode -> no Soft Focus / CPU halo work-list for key 2 and key 11');

  // Check 0x60362441 pushes HLC_SF_FINAL for Bloom / Halation / Halo+Grain
  for (const [slot, label, expectGF] of [
    [1, 'Bloom4', false],
    [2, 'HaloRedM', false],
    [10, 'HaloGrain', true],
  ]) {
    gotoSlot(s, slot);
    const job = makeJobBuf({ key: 2, jobType: 0x1000 });
    const rw = s.input({
      type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      read: [['scratch+16', 4], ['scratch+10984', 120]],
      scratch: 16384,
    });
    assert.equal(rw.debug?.ok, true, `${label} wl failed`);
    const flags = Buffer.from(rw.debug.reads[0].hex, 'hex').readUInt32LE(0);
    const wlBuf = Buffer.from(rw.debug.reads[1].hex, 'hex');
    const ents = Array.from({ length: 10 }, (_, i) => wlBuf.readUInt32LE(i * 12));
    assert.equal(flags, 0x80, `${label} flags=0x80`);
    assert.ok(ents.includes(SF_PASS_1) && ents.includes(SF_WORD), `${label} must push hlc_sf_final`);
    assert.ok(!ents.includes(SF_FINAL_STOCK), `${label} must not push stock 0x6036ae23`);
    assert.equal(ents[2] === GF_DEV_ENTRY, expectGF, `${label} GF_DEV_ENTRY`);
  }

  // Verify hlc_sf_final stops at SF_FINAL_STOCK (bailout) vs SF_INTERMEDIATE (active + packed word)
  const testSfEntry = (jobOpts) => {
    const job = makeJobBuf(jobOpts);
    const r = s.input({
      type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
      stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      scratch: 16384,
    });
    assert.equal(r.debug?.end, 'stop', `hlc_sf_final did not hit stop: ${JSON.stringify(r.debug)}`);
    const stopPc = parseInt(r.debug.regs.pc, 16) >>> 0;
    const sp = parseInt(r.debug.regs.sp, 16) >>> 0;
    let word = null;
    if (stopPc === SF_INTERMEDIATE) {
      // Both `call` and `calls` leave sp unchanged at callee entry, so hlc_sf_final's (8, sp) is sp + 8
      const rw = s.input({ type: 'debug', op: 'read', addr: sp + 8, size: 4 });
      word = Buffer.from(rw.debug.hex, 'hex').readUInt32LE(0);
    }
    return { stopPc, word };
  };

  for (const [slot, label] of [[0, 'Off'], [1, 'Bloom4 tint=0'], [3, 'Clarity4']]) {
    gotoSlot(s, slot);
    const res = testSfEntry({ key: 2, jobType: 0x1000 });
    assert.equal(res.stopPc, SF_FINAL_STOCK, `${label} must bail to stock 0x6036ae23`);
  }
  // Negative job gates on active HaloRedM slot
  gotoSlot(s, 2);
  for (const [label, opts] of [
    ['Color Creator key 11 (#117)', { key: 11, jobType: 0x1000 }],
    ['stock SF key', { key: SF_KEY, job12: 0 }],
    ['job+12=1',     { key: 2, job12: 1 }],
    ['LV 0x0030',    { key: 2, jobType: 0x0030 }],
    ['type 0x100',   { key: 2, jobType: 0x100 }],
  ]) {
    const res = testSfEntry(opts);
    assert.equal(res.stopPc, SF_FINAL_STOCK, `${label} must bail to stock 0x6036ae23`);
  }

  // Active CPU Halation slots + key=2 ART compatibility
  for (const [slot, expWord, label] of [
    [2,  (1 << 4) | 2, 'HaloRedM'],
    [4,  (1 << 4) | 2, 'HaloDefM (eff=2 tint=0 -> red)'],
    [5,  (1 << 4) | 1, 'HaloLow (str=1 -> stage 1)'],
    [6,  (1 << 4) | 3, 'HaloHigh (str=5 -> stage 3)'],
    [7,  (2 << 4) | 2, 'HaloAmber'],
    [8,  (3 << 4) | 2, 'HaloWarm'],
    [9,  (4 << 4) | 2, 'HaloCool'],
    [10, (1 << 4) | 2, 'HaloGrain'],
  ]) {
    gotoSlot(s, slot);
    assert.equal(testSfEntry({ key: 11, jobType: 0x1000 }).stopPc, SF_FINAL_STOCK, `${label} key=11 (CC) must bail to stock (#117)`);
    for (const key of [2]) {
      const res = testSfEntry({ key, jobType: 0x1000 });
      assert.equal(res.stopPc, SF_INTERMEDIATE, `${label} key=${key} must enter 0x6036aca8`);
      assert.equal(res.word, expWord, `${label} key=${key} word 0x${(res.word ?? -1).toString(16)} != 0x${expWord.toString(16)}`);
    }
  }
  console.log('  [PASS] hlc_sf_final entry gates & word encoding (eff=1..3, tint=0..4, str=1..5, key=2; key=11 CC -> stock)');

  // 5b. Combiner 11/12 SF weights under ENABLE_HALATION_CPU=1 (eff=2 -> neutral 1024, eff=1 -> 748, eff=3 -> 1340)
  {
    const rProbe = s.input({
      type: 'debug', op: 'call', fn: 0x603624fd, frame: [0x20, 8],
      regs: { a0: 'scratch' }, scratch: 16384,
    });
    assert.equal(rProbe.debug?.ok, true, 'probeScratch failed');
    const baseAddr = rProbe.debug.regs.d0 >>> 0;
    const runComb = (fnAddr, key) => {
      const reqType = fnAddr === 0x603adcb8 ? 0x0402 : 0x0403;
      const ctxAddr = baseAddr;
      const reqAddr = (baseAddr + 0x100) >>> 0;
      const bankAddr = (baseAddr + 0x900) >>> 0;
      const ctx = Buffer.alloc(64);
      ctx.writeUInt32LE(reqAddr, 4);
      ctx.writeUInt32LE(((bankAddr - 7364) >>> 0), 8);
      ctx.writeUInt32LE(key >>> 0, 52);
      const req = Buffer.alloc(1900);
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
      assert.equal(r.debug?.ok, true, `combiner 0x${fnAddr.toString(16)} failed`);
      const b = Buffer.from(r.debug.reads[0].hex, 'hex');
      return {
        a: [b.readInt16LE(92), b.readInt16LE(94), b.readInt16LE(96)],
        b: [b.readInt16LE(136), b.readInt16LE(138), b.readInt16LE(140)],
      };
    };

    for (const [slot, label, expC11A, expC11B, expC12A, expC12B] of [
      [2, 'HaloRedM (eff=2,str=4)', [1024, 1024, 1024], [0, 0, 0], [0, 0, 0], [1024, 1024, 1024]],
      [6, 'HaloHigh (eff=2,str=5)', [1024, 1024, 1024], [0, 0, 0], [0, 0, 0], [1024, 1024, 1024]],
      [1, 'Bloom4 (eff=1,str=4)',   [748, 748, 748],    [276, 276, 276], [276, 276, 276], [748, 748, 748]],
      [3, 'Clarity4 (eff=3,str=4)', [1340, 1340, 1340], [-316, -316, -316], [0, 0, 0], [1024, 1024, 1024]],
    ]) {
      gotoSlot(s, slot);
      for (const key of [2]) {
        const c11 = runComb(0x603adcb8, key);
        assert.deepEqual(c11.a, expC11A, `${label} key=${key} C11 A`);
        assert.deepEqual(c11.b, expC11B, `${label} key=${key} C11 B`);
        const c12 = runComb(0x603add06, key);
        assert.deepEqual(c12.a, expC12A, `${label} key=${key} C12 A`);
        assert.deepEqual(c12.b, expC12B, `${label} key=${key} C12 B`);
      }
    }
    console.log('  [PASS] Combiner 11/12 SF weights (Halo -> neutral 1024, Bloom4 -> 748, Clarity4 -> 1340)');
  }

  // S1/S2 shutter smoke test while in Color Creator HaloRedM
  gotoSlot(s, -1);
  assert.equal(s.step('SET:617=2').ok, true);
  // #115: in Color Creator the CPU halo entry bails to stock for key 2 too
  assert.equal(testSfEntry({ key: 2, jobType: 0x1000 }).stopPc, SF_FINAL_STOCK, 'CC picture mode HaloRedM key=2 must bail to stock (#115)');
  assert.equal(s.step('ok').ok, true);
  assert.equal(s.step('s1').ok, true);
  assert.equal(s.step('s2').ok, true);
  console.log('  [PASS] Live Color Creator HaloRedM boot + S1/S2 smoke');

  // Wide image 2048x256 1-spot parity (1 MB buffer overwrites >0x63080000, so run after live UI/S2 checks)
  {
    const ww = 2048, wh = 256, wstride = 2048;
    const wideScene = makeScene(ww, wh, wstride, [[224, 128, 8]]);
    const wideRec = makeRec({ bus: picBus, stride: wstride, w: ww, h: wh, size: ww * wh * 2 });
    const { out: expWide, cnt } = hlModel(wideScene, ww, wh, wstride, TINTS[1], GMAX[1]);
    const wideCells = ((ww + 63) >> 6) * ((wh + 63) >> 6);
    assert.ok(cnt > 0 && 3 * cnt <= wideCells, `2048x256 test fixture cnt=${cnt} must trigger halation`);
    const r = s.input({
      type: 'debug', op: 'call', fn: HL_RUN, frame: [0xf0, 96], limit: 60000000,
      regs: { a0: 'scratch', d0: (1 << 4) | 2, d2: 0x2222, d3: 0x3333, a2: 0xa2a2, a3: 0xa3a3 },
      mem: [['scratch', wideRec.toString('hex')], [picCached, wideScene.toString('hex')]],
      scratch: 256,
    });
    assert.equal(r.debug?.end, 'return', `2048x256 hl_run failed: ${JSON.stringify(r.debug?.error)}`);
    const gotWide = readMemBuf(s, picCached, ww * wh * 2);
    assert.equal(Buffer.compare(gotWide, expWide), 0, '2048x256 byte mismatch vs hlModel()');
    console.log(`  [PASS] hl_run 2048x256 (1-spot wide image) bit-exact parity (cnt=${cnt}/${wideCells}, steps=${r.debug?.steps ?? 'n/a'}, flushes=${flushCount(r)})`);
  }
});

// 6. Missing LOOKS.BIN -> bails cleanly to stock 0x6036ae23
await runWithSession(false, async (s) => {
  s.step('wait:800');
  const job = makeJobBuf({ key: 2, jobType: 0x1000 });
  const r = s.input({
    type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32],
    stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', job.toString('hex')]],
    scratch: 16384,
  });
  assert.equal(r.debug?.end, 'stop');
  assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, SF_FINAL_STOCK, 'missing LOOKS.BIN must bail to stock 0x6036ae23');
  console.log('  [PASS] Missing LOOKS.BIN -> graceful bailout to stock 0x6036ae23');
});

console.log('HALATION CPU VERIFY PASS (emulator-only)');
