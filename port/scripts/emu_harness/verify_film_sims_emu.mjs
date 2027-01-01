#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_sd_loader + feature_film_sims in om-emu.
 * Uses official refs/om-emu/emu/host/session.mjs openSession() + native call op with --loaded on.
 *
 * Verifies (emulator-only):
 *   1. Heap state block P via 0x622ca682 (Pool 1 bounds, 'E14P' magic, handle copy) & ZERO writes
 *      to unsafe singleton overlap 0x622caa00..0x622caa0c.
 *   2. Direct execution of color_selector (0x603bd2ab -> cc_sel -> color_builder -> cc_hl),
 *      fs_apply, and wb_gain_calc (0x603c26c0 -> cc_wb) across 11 scenarios:
 *        (1) Natural mode (raw 0x9481=2, sid 111=1) -> 100% stock untouched
 *        (2) Color Creator (raw 0x9481=9, sid 111=21) + Look 0 (Portra Warm, v4 + tone)
 *        (3) LV tone idempotency (2nd fs_apply with output+2608==output+2612, ctx+60==0 -> no compounding)
 *        (4) Color Creator + Look 1 (Velvia Pop, v4 + tone)
 *        (5) Color Creator + Out-of-range (sid 617=25) -> 100% stock untouched
 *        (6) v3 non-tone LOOKS.BIN (raw sat[12] at +33..44, no CCM/tone)
 *        (7) Missing LOOKS.BIN -> 100% stock untouched
 *        (8) wb_gain_calc in Color Creator Look 1 -> neutral WB (30-step wheel tint bypassed)
 *        (9) wb_gain_calc in Color Creator Look 1 + manual WB shift -> matches Natural WB shift
 *       (10) wb_gain_calc in Color Creator Out-of-range (sid 617=25) -> stock Color Creator WB tint active
 *       (11) wb_gain_calc with missing LOOKS.BIN -> stock Color Creator WB tint active
 *       (12) 12-look v4 pack: exact HSL/CCM/Tone at hues 0,3,4,9,11; hue 12 -> stock; back to look 0
 *       (13) 30-look v4 pack: exact HSL/CCM/Tone at hues 0,3,4,9,12,15,29
 *       (14) 32-look v4 pack: v4 ext alignment with n=32; hues 0/12/29 exact
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const MVP_EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/mvp_film_sims/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const TEST_CARD = tp('e140_test_card.bin');
const FIXTURES_DIR = tp('e140_looks_fixtures');
const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));

function ensureTestCard() {
  if (fs.existsSync(TEST_CARD)) return;
  const res = spawnSync('node', [CARD_MJS, 'new', TEST_CARD, '--model', 'E140'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.equal(res.status, 0, `card.mjs new failed: ${res.stderr}`);
}

const HL_PERM = [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11];
const HL_HUE_LUT = Array.from({ length: 31 }, (_, i) => ((i - 15) * -1000) & 0xffff);
const HL_LIGHT_LUT = [
  -1000, -900, -800, -700, -600, -500, -400, -350, -300, -250, -200, -150, -100, -50, -25,
  0, 25, 50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000,
].map((v) => v & 0xffff);

function ensureFixtures() {
  if (
    fs.existsSync(path.join(FIXTURES_DIR, 'valid_v3_notone.bin')) &&
    fs.existsSync(path.join(FIXTURES_DIR, 'valid_v4_12.bin')) &&
    fs.existsSync(path.join(FIXTURES_DIR, 'valid_v4_30.bin')) &&
    fs.existsSync(path.join(FIXTURES_DIR, 'valid_v4_32.bin'))
  ) {
    return;
  }
  const res = spawnSync(
    'python3',
    ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIXTURES_DIR],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert.equal(res.status, 0, `make_looks_bin failed: ${res.stderr}`);
}

function getFsApplyAddr() {
  const doc = JSON.parse(fs.readFileSync(MVP_EDITS, 'utf8'));
  for (const e of doc.edits) {
    const m = /fs_apply=(0x[0-9a-fA-F]+)/.exec(e.why || '');
    if (m) return Number(m[1]);
  }
  throw new Error(`Could not find fs_apply address in ${MVP_EDITS}`);
}

// Reference model for CCM N = L * M + stock ccm_pack
function refCcmPack(stockM, l6) {
  const s16 = (x) => ((x << 16) >> 16);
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

// Reference model for Blacks/Whites 256 x u16 10-bit tone LUT remap (matches film_sims.s / ep7_tone.py)
function refToneRemap(baseLut, B, W) {
  const lo = B > 0 ? 8 * B : 0;
  const cB = B < 0 ? -12 * B : 0;
  const hi = W < 0 ? 1023 + 10 * W : 1023;
  const cW = W > 0 ? 12 * W : 0;
  const K = (hi - lo) * 1025;
  const out = new Array(256);
  let rmax = 0;
  for (let i = 0; i < 256; i++) {
    let y = Math.min(1023, baseLut[i]);
    const t = 1023 - y;
    const t2 = (t * t) >> 10;
    const t3 = (t2 * t) >> 10;
    y -= (t3 * cB) >> 10;
    if (y < 0) y = 0;
    const y2 = (y * y) >> 10;
    const y3 = (y2 * y) >> 10;
    y += (y3 * cW) >> 10;
    if (y > 1023) y = 1023;
    y = lo + ((y * K + 1048575) >>> 20);
    if (y < rmax) y = rmax;
    rmax = y;
    out[i] = y;
  }
  return out;
}

function u16ArrToHex(arr) {
  const b = Buffer.alloc(arr.length * 2);
  for (let i = 0; i < arr.length; i++) b.writeUInt16LE(arr[i] & 0xffff, i * 2);
  return b.toString('hex');
}

function hexToU16Arr(hex) {
  const b = Buffer.from(hex, 'hex');
  const out = [];
  for (let i = 0; i < b.length; i += 2) out.push(b.readUInt16LE(i));
  return out;
}

function parseLooksRecords(looksBytes) {
  const ver = looksBytes.readUInt16LE(4);
  const n = looksBytes.readUInt16LE(24);
  const looks = [];
  for (let j = 0; j < n; j++) {
    const r = looksBytes.subarray(64 + 64 * j, 64 + 64 * (j + 1));
    const hue = Array.from({ length: 12 }, (_, k) => r.readInt8(k));
    const light = Array.from({ length: 12 }, (_, k) => r.readInt8(12 + k));
    const flags = r[31];
    const toneFlag = r[32];
    const blacks = r.readInt8(33);
    const whites = r.readInt8(34);
    let sat;
    if (toneFlag === 1) {
      if (r[44] === 1) {
        sat = Array.from({ length: 12 }, (_, k) => {
          const byte = r[38 + (k >> 1)];
          const nib = k & 1 ? (byte >> 4) & 0xf : byte & 0xf;
          return nib >= 8 ? nib - 16 : nib;
        });
      } else {
        sat = new Array(12).fill(0);
      }
    } else {
      sat = Array.from({ length: 12 }, (_, k) => r.readInt8(33 + k));
    }
    let ext = null;
    if (ver === 4) {
      const e = looksBytes.subarray(64 + 64 * n + 16 * j, 64 + 64 * n + 16 * (j + 1));
      ext = Array.from({ length: 6 }, (_, k) => e.readInt8(1 + k));
    }
    const nameEnd = r.indexOf(0, 48);
    const name = r.subarray(48, nameEnd < 0 ? 64 : nameEnd).toString('ascii');
    looks.push({ ver, name, hue, light, sat, flags, toneFlag, blacks, whites, ext });
  }
  return looks;
}

function readU32(s, addr) {
  const r = s.step(`read:${addr}:4`);
  assert.equal(r.ok, true, `read 0x${addr.toString(16)} failed`);
  return Buffer.from(r.hex, 'hex').readUInt32LE(0);
}

function readU16(s, addr) {
  const r = s.step(`read:${addr}:2`);
  assert.equal(r.ok, true, `read 0x${addr.toString(16)} failed`);
  return Buffer.from(r.hex, 'hex').readUInt16LE(0);
}

function readHeapP(s) {
  const handleAddr = Number(E140_JSON.ram_slots.p_handle_u16);
  const pBase = Number(E140_JSON.ram_slots.p_base);
  const pool1Lo = Number(E140_JSON.ram_slots.p_pool1_lo);
  const pool1Hi = Number(E140_JSON.ram_slots.p_pool1_hi);
  const magic = Number(E140_JSON.ram_slots.p_magic);

  const handle = readU16(s, handleAddr);
  if (handle === 0) return null;
  const pAddr = (pBase + (handle << 7)) >>> 0;
  assert.ok(pAddr >= pool1Lo && pAddr < pool1Hi, `P=0x${pAddr.toString(16)} outside Pool 1`);
  const r = s.step(`read:${pAddr}:36`);
  assert.equal(r.ok, true);
  const b = Buffer.from(r.hex, 'hex');
  assert.equal(b.readUInt32LE(0), magic, 'P magic mismatch');
  assert.equal(b.readUInt16LE(4), handle, 'P handle copy mismatch');
  return {
    addr: pAddr,
    handle,
    sdState: b[6],
    sdTries: b[7],
    looksPtr: b.readUInt32LE(8),
    looksMeta: b.readUInt32LE(12),
    applyCount: b.readUInt32LE(16),
    hslCount: b.readUInt32LE(20),
    lgOn: b[28],
  };
}

const STOCK_M = [150, -16, -6, -10, 148, -10, -4, -20, 152].map((v) => v & 0xffff);
const BASE_LUT = Array.from({ length: 256 }, (_, i) => i * 4);

const NAV_TO_CC = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];

function navToColorCreator(s) {
  for (const tok of NAV_TO_CC) {
    assert.equal(s.step(tok).ok, true, `navToCC step ${tok} failed`);
  }
  const st = s.step('setting:111');
  assert.equal(st.ok, true);
  assert.equal(st.setting.value, 21, `expected sid 111 == 21 (Color Creator), got ${st.setting.value}`);
}

function runDevPipeline(s, fsApplyAddr, { ctxFlags = 0, hueSid = 0, customLut = BASE_LUT, customM = STOCK_M, samePtr = false } = {}) {
  assert.equal(s.step(`SET:617=${hueSid}`).ok, true);

  const outStatusHex = Buffer.alloc(4);
  outStatusHex.writeUInt32LE(0x100, 0); // bit 8 set initially (cleared by tone remap)

  const baseMem = [
    // ctx @ scratch+0x0000
    ['scratch+0x0004', '=0x00000000'], // will overwrite with request ptr via call? Wait: call mem supports "=value" for u32, not scratch+off!
  ];
  // Wait: call.mjs says: "scratch" or "scratch+OFF" in regs, stack, mem (both sides) and read!
  // Let's verify: in call.mjs, `valueOrRef(v)` checks `REF.test(v)`! Let's pass scratch+off directly!
  const mem = [
    ['scratch+0x0004', '=scratch+0x0100'], // ctx+4 = request
    ['scratch+0x000c', '=scratch+0x1000'], // ctx+12 = output
    ['scratch+0x003c', `=${ctxFlags >>> 0}`], // ctx+60 = flags
    ['scratch+0x1004', outStatusHex.toString('hex')], // output+4 (bit 8 set)
    ['scratch+0x1050', u16ArrToHex(customM)], // output+80 (18B stock CCM)
    ['scratch+0x1a30', samePtr ? '=scratch+0x1a34' : '=scratch+0x2000'], // output+2608 = LUT ptr
    ['scratch+0x2000', u16ArrToHex(customLut)], // base LUT
  ];
  if (samePtr) {
    mem.push(['scratch+0x1a34', u16ArrToHex(customLut)]);
  }

  // 1. Run color_selector (0x603bd2ab, frame [d2,d3,a2,a3],20)
  const resSel = s.input({
    type: 'debug',
    op: 'call',
    fn: 0x603bd2ab,
    frame: [0xf0, 20],
    regs: { a0: 'scratch' },
    mem,
    read: [
      ['scratch+0x0818', 12], // request+1816 (0x718): 0x100 + 0x718 = 0x818
      ['scratch+0x12b0', 288], // output+688 (0x2b0): 0x1000 + 0x2b0 = 0x12b0 (12 x 24B)
      ['scratch+0x13d0', 4], // output+976 (0x3d0)
    ],
    scratch: 0x4000,
    restore: false,
  });
  assert.equal(resSel.debug?.ok, true, `color_selector call failed: ${JSON.stringify(resSel)}`);

  const resFs = s.input({
    type: 'debug',
    op: 'call',
    fn: fsApplyAddr,
    frame: [0xf0, 128],
    regs: { a0: 'scratch' },
    mem,
    read: [
      ['scratch+0x1004', 4], // output+4
      ['scratch+0x1050', 18], // output+80 (CCM)
      ['scratch+0x1a30', 4], // output+2608 (LUT ptr)
      ['scratch+0x1a34', 512], // output+2612 (remapped LUT)
    ],
    scratch: 0x4000,
  });
  assert.equal(resFs.debug?.ok, true, `fs_apply call failed: ${JSON.stringify(resFs)}`);

  const selReads = resSel.debug.reads;
  const fsReads = resFs.debug.reads;
  return {
    satBytes: Buffer.from(selReads[0].hex, 'hex'),
    hslBytes: Buffer.from(selReads[1].hex, 'hex'),
    hslCtrl: Buffer.from(selReads[2].hex, 'hex').readUInt32LE(0),
    outStatus: Buffer.from(fsReads[0].hex, 'hex').readUInt32LE(0),
    ccmU16: hexToU16Arr(fsReads[1].hex),
    lutPtrHex: fsReads[2].hex,
    lutPtrOffsetFromScratch:
      Buffer.from(fsReads[2].hex, 'hex').readUInt32LE(0) - resFs.debug.scratch,
    lutOutU16: hexToU16Arr(fsReads[3].hex),
  };
}

function checkLookPipeline(r, look, tag) {
  for (let k = 0; k < 12; k++) {
    assert.equal(r.satBytes.readInt8(k), look.sat[k], `${tag} sat[${k}] mismatch`);
  }
  for (let sec = 0; sec < 12; sec++) {
    const w = HL_PERM[sec];
    assert.equal(
      r.hslBytes.readUInt16LE(sec * 24 + 18),
      HL_HUE_LUT[look.hue[w] + 15],
      `${tag} sector ${sec} hue mismatch`
    );
    assert.equal(
      r.hslBytes.readUInt16LE(sec * 24 + 22),
      HL_LIGHT_LUT[look.light[w] + 15],
      `${tag} sector ${sec} light mismatch`
    );
  }
  const expCcm = refCcmPack(STOCK_M, look.ext);
  assert.deepEqual(r.ccmU16, expCcm, `${tag} CCM N=L*M mismatch`);
  for (let row = 0; row < 3; row++) {
    const sum = (r.ccmU16[row * 3] + r.ccmU16[row * 3 + 1] + r.ccmU16[row * 3 + 2]) & 0xffff;
    assert.equal(sum, 0x80, `${tag} CCM row ${row} sum != 0x80`);
  }
  assert.equal(r.lutPtrOffsetFromScratch, 0x1a34, `${tag} must point output+2608 -> output+2612`);
  assert.equal(r.outStatus & 0x100, 0, `${tag} must clear output+4 bit 8`);
  assert.deepEqual(
    r.lutOutU16,
    refToneRemap(BASE_LUT, look.blacks, look.whites),
    `${tag} Tone LUT mismatch`
  );
}

/**
 * Issue #22: prove Color Creator indexes past look 3. Opens a session with a
 * synthetic N-look v4 pack and checks the exact HSL/CCM/Tone output for
 * boundary + interior indices, then confirms an out-of-range hue still falls
 * back to 100% stock and that look 0 still applies afterwards (no wedge).
 */
async function verifyMultiLookSession(fsApplyAddr, { file, n, indices, outOfRange, metaN = n, monoNames = [], looksPath: looksPathOpt }) {
  const looksPath = looksPathOpt || path.join(FIXTURES_DIR, file);
  const looksBytes = fs.readFileSync(looksPath);
  const looks = parseLooksRecords(looksBytes);
  assert.equal(looks.length, n, `${file} must contain ${n} looks`);
  assert.equal(looksBytes.readUInt16LE(4), 4, `${file} must be v4`);
  assert.equal(looksBytes.readUInt16LE(24), n, `${file} header n mismatch`);

  const cardPath = tp(`e140_verify_multi_${n}_card.bin`);
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [MVP_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${looksPath}`],
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    assert.equal(s.step('s1').ok, true);
    const p = readHeapP(s);
    assert.ok(p, 'Heap block P must exist after s1');
    assert.equal(p.sdState, 1, `${n}-look pack should load`);
    assert.equal(p.looksMeta, ((4 << 16) | metaN) >>> 0, `${n}-look looks_meta mismatch (clamped ${metaN})`);

    navToColorCreator(s);

    let expectedHsl = 0;
    let expectedApply = 0;
    for (const idx of indices) {
      assert.ok(idx < n, `test index ${idx} must be < n=${n}`);
      const r = runDevPipeline(s, fsApplyAddr, { hueSid: idx });
      checkLookPipeline(r, looks[idx], `${n}-look idx ${idx} (${looks[idx].name})`);
      if (monoNames.includes(looks[idx].name)) {
        // #151: identical packed CCM rows at output+80 => R=G=B (true mono). Emulator-only.
        const m = r.ccmU16;
        for (const row of [1, 2]) {
          // Stock ccm_pack quantises off-diagonals to even values, so rows can differ by <=2/128 (~1.5%).
          for (let c = 0; c < 3; c++) {
            const d = Math.abs(((m[row * 3 + c] << 16) >> 16) - ((m[c] << 16) >> 16));
            assert.ok(d <= 2, `${looks[idx].name} CCM row ${row} col ${c} differs from row 0 by ${d} (not mono)`);
          }
        }
        console.log(`  [PASS] mono look ${looks[idx].name}: CCM rows equal within 2/128 ${JSON.stringify(m.slice(0, 3))} (emulator-only)`);
      }
      expectedHsl++;
      expectedApply++;
      const pNow = readHeapP(s);
      assert.equal(pNow.hslCount, expectedHsl, `${n}-look idx ${idx} hslCount`);
      assert.equal(pNow.applyCount, expectedApply, `${n}-look idx ${idx} applyCount`);
      console.log(`  [PASS] ${n}-look pack: hue ${idx} -> look ${idx} (${looks[idx].name})`);
    }

    if (outOfRange !== undefined) {
      const rOut = runDevPipeline(s, fsApplyAddr, { hueSid: outOfRange });
      assert.deepEqual(rOut.ccmU16, STOCK_M, `${n}-look hue ${outOfRange} must keep stock CCM`);
      assert.equal(rOut.lutPtrOffsetFromScratch, 0x2000, `${n}-look hue ${outOfRange} must keep stock LUT`);
      const pOut = readHeapP(s);
      assert.equal(pOut.hslCount, expectedHsl, `${n}-look out-of-range must not increment hslCount`);
      assert.equal(pOut.applyCount, expectedApply, `${n}-look out-of-range must not increment applyCount`);
      console.log(`  [PASS] ${n}-look pack: hue ${outOfRange} (>= n) -> 100% stock fallback`);

      // Re-apply look 0 after the stock fallback: no stale state / wedge.
      const back = runDevPipeline(s, fsApplyAddr, { hueSid: 0 });
      checkLookPipeline(back, looks[0], `${n}-look return to look 0`);
      const pBack = readHeapP(s);
      assert.equal(pBack.hslCount, expectedHsl + 1, `${n}-look return hslCount`);
      assert.equal(pBack.applyCount, expectedApply + 1, `${n}-look return applyCount`);
      console.log(`  [PASS] ${n}-look pack: returned to look 0 after fallback (no stale state)`);
    }

    const sum = s.close();
    assert.equal(sum.ok, true, `${n}-look session close error: ${JSON.stringify(sum.errors)}`);
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

function runWbGainCalc(
  s,
  { picmodeRaw, hue = 0, vivid = 0, wbAb = 0, wbGm = 0, inGains = [512, 512, 256, 256] }
) {
  assert.equal(s.step(`SET:617=${hue}`).ok, true);
  const picKeyBuf = Buffer.alloc(4);
  picKeyBuf.writeUInt8(0, 0);
  picKeyBuf.writeUInt8(0, 1);
  picKeyBuf.writeUInt16LE(picmodeRaw, 2);

  const res = s.input({
    type: 'debug',
    op: 'call',
    fn: Number(E140_JSON.services.wb_gain_calc),
    frame: [0xf0, 80],
    regs: {
      a0: 'scratch+0x0100',
      a1: 'scratch+0x0120',
      d0: wbAb & 0xff,
      d1: wbGm & 0xff,
    },
    stack: [
      'scratch+0x0140', // (84,sp) -> picmode key buffer
      0, // (88,sp) -> wb preset override ptr (0)
      0, // (92,sp) -> unused preset mode (0)
      hue & 0xff, // (96,sp) -> Color Creator hue step
      vivid & 0xff, // (100,sp) -> Color Creator vividness
    ],
    mem: [
      ['scratch+0x0120', u16ArrToHex(inGains)],
      ['scratch+0x0140', picKeyBuf.toString('hex')],
    ],
    read: [['scratch+0x0100', 8]],
    scratch: 0x1000,
  });
  assert.equal(res.debug?.ok, true, `wb_gain_calc call failed: ${JSON.stringify(res)}`);
  return hexToU16Arr(res.debug.reads[0].hex);
}

async function verifyV4Session(fsApplyAddr) {
  const looksPath = path.join(FIXTURES_DIR, 'valid_v4.bin');
  const looksBytes = fs.readFileSync(looksPath);
  const looks = parseLooksRecords(looksBytes);
  const cardPath = tp('e140_verify_v4_card.bin');
  fs.copyFileSync(TEST_CARD, cardPath);

  const s = await openSession({
    model: 'E140',
    patch: [MVP_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${looksPath}`],
    say: () => {},
  });

  try {
    assert.equal(s.step('wait:1500').ok, true);
    // Confirm unsafe singleton overlap 0x622caa00..0x622caa0c is untouched by us
    const beforeSingleton = [0x622caa00, 0x622caa04, 0x622caa08].map((a) => readU32(s, a));

    assert.equal(s.step('s1').ok, true);
    const p1 = readHeapP(s);
    assert.ok(p1, 'Heap block P must exist after s1');
    assert.equal(p1.sdState, 1, 'sd_state should be 1');
    assert.equal(p1.sdTries, 1, 'sd_tries should be 1');
    assert.notEqual(p1.looksPtr, 0, 'looks_ptr should be non-zero');
    assert.equal(p1.looksMeta, 0x00040004, 'looks_meta should be 0x00040004 (v4, 4 looks)');
    assert.equal(p1.lgOn, 2, 'lg_on should be 2 (one-shot DEBUG.TXT absent)');

    // Verify 0x622caa00..0x622caa0c was NOT overwritten with our pointers/meta/counts
    const afterSingleton = [0x622caa00, 0x622caa04, 0x622caa08].map((a) => readU32(s, a));
    assert.deepEqual(afterSingleton, beforeSingleton, '0x622caa00..0x622caa08 must never be modified by Caduceus');
    assert.notEqual(afterSingleton[0], p1.looksPtr, 'looksPtr leaked into 0x622caa00');
    assert.notEqual(afterSingleton[1], p1.looksMeta, 'looksMeta leaked into 0x622caa04');

    // Scenario 1: Natural mode (default sid 111=1) -> 100% stock untouched
    const stNat = s.step('setting:111');
    assert.equal(stNat.setting.value, 1, 'expected initial sid 111 == 1 (Natural)');
    const nat = runDevPipeline(s, fsApplyAddr, { hueSid: 0 });
    let pNow = readHeapP(s);
    assert.equal(pNow.hslCount, 0, 'Natural mode must not trigger cc_hl');
    assert.equal(pNow.applyCount, 0, 'Natural mode must not trigger fs_apply');
    assert.deepEqual(nat.ccmU16, STOCK_M, 'Natural mode must keep stock CCM');
    assert.equal(nat.lutPtrOffsetFromScratch, 0x2000, 'Natural mode must keep stock LUT ptr');
    console.log('  [PASS] Scenario 1: Natural mode (sid 111=1) -> 100% stock');
    const natWbShift = runWbGainCalc(s, { picmodeRaw: 2, hue: 0, vivid: 0, wbAb: 3, wbGm: -2 });

    // Navigate via real camera menu to Picture Mode -> Color Creator (sid 111=21)
    navToColorCreator(s);

    // Scenario 2: Color Creator (sid 111=21) + Look 0 (Portra Warm)
    const l0 = looks[0];
    const r0 = runDevPipeline(s, fsApplyAddr, { hueSid: 0 });
    pNow = readHeapP(s);
    assert.equal(pNow.hslCount, 1, 'Look 0 must increment hslCount');
    assert.equal(pNow.applyCount, 1, 'Look 0 must increment applyCount');
    // Check unpacked sat[0..11] in request+1816
    for (let k = 0; k < 12; k++) {
      assert.equal(r0.satBytes.readInt8(k), l0.sat[k], `Look 0 sat[${k}] mismatch`);
    }
    // Check 12-sector Hue (+18) and Lightness (+22) in output+688
    for (let r = 0; r < 12; r++) {
      const w = HL_PERM[r];
      const recOff = r * 24;
      const gotHue = r0.hslBytes.readUInt16LE(recOff + 18);
      const gotLight = r0.hslBytes.readUInt16LE(recOff + 22);
      const expHue = HL_HUE_LUT[l0.hue[w] + 15];
      const expLight = HL_LIGHT_LUT[l0.light[w] + 15];
      assert.equal(gotHue, expHue, `Look 0 sector ${r} hue mismatch`);
      assert.equal(gotLight, expLight, `Look 0 sector ${r} light mismatch`);
    }
    // Check v4 CCM
    const expCcm0 = refCcmPack(STOCK_M, l0.ext);
    assert.deepEqual(r0.ccmU16, expCcm0, 'Look 0 CCM N=L*M mismatch');
    for (let row = 0; row < 3; row++) {
      const sum = (r0.ccmU16[row * 3] + r0.ccmU16[row * 3 + 1] + r0.ccmU16[row * 3 + 2]) & 0xffff;
      assert.equal(sum, 0x80, `Look 0 CCM row ${row} sum != 0x80`);
    }
    // Check Tone LUT remap
    assert.equal(r0.lutPtrOffsetFromScratch, 0x1a34, 'Look 0 must point output+2608 -> output+2612');
    assert.equal(r0.outStatus & 0x100, 0, 'Look 0 must clear output+4 bit 8');
    const expLut0 = refToneRemap(BASE_LUT, l0.blacks, l0.whites);
    assert.deepEqual(r0.lutOutU16, expLut0, 'Look 0 Tone LUT mismatch');
    console.log('  [PASS] Scenario 2: Color Creator + Look 0 (HSL + v4 CCM + Tone LUT)');

    // Scenario 3: LV Tone Idempotency (output+2608 == output+2612, ctx+60 == 0 -> no compounding)
    const rIdem = runDevPipeline(s, fsApplyAddr, {
      hueSid: 0,
      customLut: expLut0,
      samePtr: true,
      ctxFlags: 0,
    });
    assert.deepEqual(rIdem.lutOutU16, expLut0, 'LV idempotency failed: tone curve compounded!');
    console.log('  [PASS] Scenario 3: LV Tone idempotency (zero compounding)');

    // Scenario 4: Color Creator + Look 1 (Velvia Pop)
    const l1 = looks[1];
    const r1 = runDevPipeline(s, fsApplyAddr, { hueSid: 1 });
    for (let k = 0; k < 12; k++) {
      assert.equal(r1.satBytes.readInt8(k), l1.sat[k], `Look 1 sat[${k}] mismatch`);
    }
    for (let r = 0; r < 12; r++) {
      const w = HL_PERM[r];
      assert.equal(r1.hslBytes.readUInt16LE(r * 24 + 18), HL_HUE_LUT[l1.hue[w] + 15]);
      assert.equal(r1.hslBytes.readUInt16LE(r * 24 + 22), HL_LIGHT_LUT[l1.light[w] + 15]);
    }
    assert.deepEqual(r1.ccmU16, refCcmPack(STOCK_M, l1.ext), 'Look 1 CCM mismatch');
    assert.deepEqual(r1.lutOutU16, refToneRemap(BASE_LUT, l1.blacks, l1.whites), 'Look 1 Tone LUT mismatch');
    console.log('  [PASS] Scenario 4: Color Creator + Look 1 (Velvia Pop)');

    // Scenario 5: Out-of-range (sid 617=25 >= n=4) -> stock fallback
    pNow = readHeapP(s);
    const prevHsl = pNow.hslCount;
    const prevApply = pNow.applyCount;
    const rOut = runDevPipeline(s, fsApplyAddr, { hueSid: 25 });
    pNow = readHeapP(s);
    assert.equal(pNow.hslCount, prevHsl, 'Out-of-range must not increment hslCount');
    assert.equal(pNow.applyCount, prevApply, 'Out-of-range must not increment applyCount');
    assert.deepEqual(rOut.ccmU16, STOCK_M, 'Out-of-range must keep stock CCM');
    assert.equal(rOut.lutPtrOffsetFromScratch, 0x2000, 'Out-of-range must keep stock LUT ptr');
    console.log('  [PASS] Scenario 5: Color Creator + Out-of-range (sid 617=25) -> stock fallback');

    // Scenario 8: wb_gain_calc in Color Creator Look 1 (Velvia Pop, wbAb=0, wbGm=0) -> neutral WB (tint bypassed)
    const wbNeutralGains = [512, 512, 256, 256];
    const wbLook1 = runWbGainCalc(s, { picmodeRaw: 9, hue: 1, vivid: 0, wbAb: 0, wbGm: 0, inGains: wbNeutralGains });
    assert.deepEqual(wbLook1, wbNeutralGains, `CC Look 1 WB tint must be bypassed, got ${wbLook1}`);
    console.log('  [PASS] Scenario 8: Color Creator + Look 1 -> neutral WB (wheel tint bypassed)');

    // Scenario 9: wb_gain_calc in Color Creator Look 1 + manual WB shift (3, -2) -> matches Natural WB shift
    const wbLook1Shift = runWbGainCalc(s, { picmodeRaw: 9, hue: 1, vivid: 0, wbAb: 3, wbGm: -2, inGains: wbNeutralGains });
    assert.notDeepEqual(wbLook1Shift, wbNeutralGains, 'User WB shift must modify gains');
    assert.deepEqual(wbLook1Shift, natWbShift, `User WB shift in Look 1 (${wbLook1Shift}) must match Natural (${natWbShift})`);
    console.log('  [PASS] Scenario 9: Color Creator + Look 1 + user WB shift -> preserved verbatim');

    // Scenario 10: wb_gain_calc in Color Creator Out-of-range (Hue=25) -> stock Color Creator WB tint active
    const wbOut = runWbGainCalc(s, { picmodeRaw: 9, hue: 25, vivid: 0, wbAb: 0, wbGm: 0, inGains: wbNeutralGains });
    assert.notDeepEqual(wbOut, wbNeutralGains, 'Out-of-range Color Creator slot must keep stock WB tint');
    console.log('  [PASS] Scenario 10: Color Creator + Out-of-range (sid 617=25) -> stock WB tint active');

    const sum = s.close();
    assert.equal(sum.ok, true, `v4 session close error: ${JSON.stringify(sum.errors)}`);
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function verifyV3NoToneSession(fsApplyAddr) {
  const looksPath = path.join(FIXTURES_DIR, 'valid_v3_notone.bin');
  const looks = parseLooksRecords(fs.readFileSync(looksPath));
  const cardPath = tp('e140_verify_v3_card.bin');
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [MVP_EDITS],
    card: cardPath,
    cardPut: [`EM10MOD\\LOOKS.BIN=${looksPath}`],
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    assert.equal(s.step('s1').ok, true);
    const p = readHeapP(s);
    assert.equal(p.sdState, 1);
    assert.equal(p.looksMeta, 0x00030004, 'expected v3, 4 looks');

    navToColorCreator(s);
    const l0 = looks[0];
    assert.equal(l0.toneFlag, 0);
    const r = runDevPipeline(s, fsApplyAddr, { hueSid: 0 });
    for (let k = 0; k < 12; k++) {
      assert.equal(r.satBytes.readInt8(k), l0.sat[k], `v3 raw sat[${k}] mismatch`);
    }
    for (let sec = 0; sec < 12; sec++) {
      const w = HL_PERM[sec];
      assert.equal(r.hslBytes.readUInt16LE(sec * 24 + 18), HL_HUE_LUT[l0.hue[w] + 15]);
      assert.equal(r.hslBytes.readUInt16LE(sec * 24 + 22), HL_LIGHT_LUT[l0.light[w] + 15]);
    }
    assert.deepEqual(r.ccmU16, STOCK_M, 'v3 must leave stock CCM untouched');
    assert.equal(r.lutPtrOffsetFromScratch, 0x2000, 'v3 non-tone must leave stock LUT untouched');
    console.log('  [PASS] Scenario 6: v3 non-tone (raw +33..44 sat, HSL, stock CCM/LUT)');
    const sum = s.close();
    assert.equal(sum.ok, true);
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function verifyMissingLooksSession(fsApplyAddr) {
  const cardPath = tp('e140_verify_missing_card.bin');
  fs.copyFileSync(TEST_CARD, cardPath);
  const s = await openSession({
    model: 'E140',
    patch: [MVP_EDITS],
    card: cardPath,
    say: () => {},
  });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    assert.equal(s.step('s1').ok, true);
    const p = readHeapP(s);
    assert.ok(p);
    assert.equal(p.sdState, 0, 'missing LOOKS.BIN should still be retrying after 1 s1');
    assert.equal(p.looksPtr, 0);
    navToColorCreator(s);
    const r = runDevPipeline(s, fsApplyAddr, { hueSid: 0 });
    assert.deepEqual(r.ccmU16, STOCK_M);
    assert.equal(r.lutPtrOffsetFromScratch, 0x2000);
    const p2 = readHeapP(s);
    assert.equal(p2.hslCount, 0);
    assert.equal(p2.applyCount, 0);
    console.log('  [PASS] Scenario 7: Missing LOOKS.BIN -> 100% stock fallback');
    const wbMissingGains = [512, 512, 256, 256];
    const wbMissing = runWbGainCalc(s, { picmodeRaw: 9, hue: 1, vivid: 0, wbAb: 0, wbGm: 0, inGains: wbMissingGains });
    assert.notDeepEqual(wbMissing, wbMissingGains, 'Missing LOOKS.BIN must fall back to stock Color Creator WB tint');
    console.log('  [PASS] Scenario 11: Missing LOOKS.BIN -> stock Color Creator WB tint preserved');
    const sum = s.close();
    assert.equal(sum.ok, true);
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    try { fs.unlinkSync(cardPath); } catch {}
  }
}

async function main() {
  ensureTestCard();
  ensureFixtures();
  const fsApplyAddr = getFsApplyAddr();
  console.log(`Direct film_sims om-emu verification (fs_apply=0x${fsApplyAddr.toString(16)})`);
  await verifyV4Session(fsApplyAddr);
  await verifyV3NoToneSession(fsApplyAddr);
  await verifyMissingLooksSession(fsApplyAddr);
  // Issue #22: Color Creator must index the full LOOKS.BIN range, not just 0..3.
  await verifyMultiLookSession(fsApplyAddr, {
    file: 'valid_v4_12.bin',
    n: 12,
    indices: [0, 3, 4, 9, 11],
    outOfRange: 12,
  });
  // All 30 hues (0..29) are reachable, so this pack has no out-of-range hue.
  await verifyMultiLookSession(fsApplyAddr, {
    file: 'valid_v4_30.bin',
    n: 30,
    indices: [0, 3, 4, 9, 12, 15, 29],
  });
  // 32 records are legal (canonical max) and must keep their v4 extension
  // alignment (ext = buf + 64 + 64*n + 16*idx). Hue 30/31 are outside the
  // camera's 0..29 control, so only 0/12/29 are reachable.
  await verifyMultiLookSession(fsApplyAddr, {
    file: 'valid_v4_32.bin',
    n: 32,
    indices: [0, 12, 29],
  });
  // #151: starter pack Tri-X 400 (7) / HP5 Plus (8) must give identical CCM rows.
  const starterPath = tp('e140_starter_looks.bin');
  const gen = spawnSync('python3', ['port/scripts/make_starter_looks.py', '--out', starterPath], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(gen.status, 0, `make_starter_looks failed: ${gen.stderr}`);
  await verifyMultiLookSession(fsApplyAddr, {
    file: 'starter', looksPath: starterPath, n: 32, indices: [7, 8],
    monoNames: ['Tri-X 400', 'HP5 Plus'],
  });
  console.log('ALL 11 CORE + 12/30/32-LOOK MULTI-SLOT SCENARIOS PASSED (emulator-only)');
}

main().catch((e) => {
  console.error('verify_film_sims_emu FAILED:', e);
  process.exit(1);
});
