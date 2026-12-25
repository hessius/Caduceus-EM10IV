#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for E140 feature_art_ux (#100 + Option B 3 sliders) in om-emu.
 *
 * Verifies (emulator-only):
 *   1. Sec 6 +64 KiB extension (section_end(6)==0x6122c000, sentinel E14S).
 *   2. Global OSD GetString (0x60d0c550):
 *        - Plain, @A032@, and @A051@ base ART IDs -> active slot LOOKS.BIN names
 *        - Unassigned slots (>= n_looks) -> 100% stock; Color Creator (0x04f6) stock in ART-only builds, CC Hue look name in ART+CC (#117)
 *        - Grain / Halation labels (0x0249, 0x024a, 0x0afc..0x0b05, 0x0b0e..0x0b0f)
 *        - 4-slot ring buffer rotation in P+40..P+239
 *        - Missing LOOKS.BIN -> 100% stock strings for ALL IDs
 *   3. Both 31-slot ART sidebar tables (0x60fbb644 & 0x60fbcf14) expose sid 461 + sid 463.
 *   4. Three independent sliders (Film Sim x sid 461 Grain x sid 463 Halation):
 *        - Clean look (Kodak Chrome): sid 461 Look/Off/Low/Med/High -> 0 / 0 / 160 / 352 / 640
 *        - Clean look: sid 463 Look/Off/Low/Med/High -> off / 0x11 Red Low / 0x12 Red Med / 0x13 Red High
 *        - Composition (sid 461=3, sid 463=3) -> hl_wl handoff + gr_wl Block-2 + SF 0x80 + hlc_sf_final
 *        - Persistence: switching Film Sim slot keeps sid 461 & sid 463 values intact
 *        - Override Off (sid 461=1, sid 463=1) suppresses built-in look grain & halation
 *        - S1/S2 boot & capture stability in ART mode
 *   5. Dynamic OSD icon badges (osd_icon_hook @ 0x60d05896):
 *        - fmt=10, w/h, and {0x00,0x04,0x05,0x0d,0x10} palette for LV 54x54 + Quick Menu pills
 *        - 31-slot 0x110f != 0x1110 (slot 0 "1.1 KC" vs slot 1 "1.2 PW")
 *        - base RIDs 0x04a4/0x00a3/0x00a4/0x11d2 var1 != var2 (prop 0x44c1 idx 1)
 *        - 0x04a9 (unassigned), 0x047b (P mode), 0x0970 stay stock (fmt != 10)
 *        - Missing LOOKS.BIN -> all badge RIDs stay stock (fmt != 10)
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession, firstAppEvent } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || tp('caduceus_both_full_ux.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_art_ux_card.bin');
const LOOKS = tp('e140_art_ux_looks.bin');

const OSD_STR_GET = 0x60d0c550;
const GF_DEV_ENTRY = 0x60368bb8;
const PLAIN_DEV_ENTRY = 0x60376acf;
const SF_FINAL_STOCK = 0x6036ae23;
const SF_INTERMEDIATE = 0x6036aca8;
const ICON_TBL_PTR = 0x61fc0e58;
const OSD_ICON_DRAW = 0x60d05896;
const INNER_BLIT = 0x60d05939;
const PROP_ART_VAR_KEY = 0x44c1;
const ICON_PALETTE = new Set([0x00, 0x04, 0x05, 0x0d, 0x10]);

const LOOK_SPECS = [
  { name: 'Kodak Chrome',   grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 0 Pop Art I
  { name: 'Portra Warm',    grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 1 Pop Art II
  { name: 'Velvia 50',      grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 2 Soft Focus
  { name: 'Classic Chrome', grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 3 Pale&Light I
  { name: 'Tri-X Heavy',    grain: 3, effect_id: 2, effect_strength: 5, bloom_tint: 1 }, // 4 Pale&Light II
  { name: 'Cinestill 800T', grain: 1, effect_id: 2, effect_strength: 3, bloom_tint: 2 }, // 5 Light Tone (Amber Med default)
  { name: 'Acros 100',      grain: 2, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 6 Grainy Film I
];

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
specs = ${JSON.stringify(LOOK_SPECS)}
looks = []
for i, sp in enumerate(specs):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    l.update(sp)
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
  assert.equal(put.status, 0, put.stderr);
}

function readBuf(s, addr, len) {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(r.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)} failed`);
  return Buffer.from(r.debug.hex, 'hex');
}

// Decode a fmt=10 osd_icon PackBits payload (16-bit row offsets + 0x80|count RLE runs, 0x00 terminator).
function decodeIconRows(data, w, h) {
  const offs = [];
  for (let i = 0; i < h; i++) offs.push(data.readUInt16LE(i * 2));
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    let p = offs[y];
    for (;;) {
      const b = data[p++];
      if (b === 0) break;
      const cnt = b & 0x7f;
      const val = data[p++];
      for (let k = 0; k < cnt; k++) row.push(val);
    }
    assert.equal(row.length, w, `icon row ${y} decoded ${row.length} px != w ${w}`);
    rows.push(row);
  }
  return rows;
}

function iconSig(rows) {
  return Buffer.from(rows.flat()).toString('hex');
}

// Invoke the global osd_icon_draw hook (0x60d05896) and stop at the inner blit (0x60d05939),
// then read back the 24 B header @ a1 and (for fmt=10) the decoded pixels.
function drawIcon(s, rid) {
  const tbl = readBuf(s, ICON_TBL_PTR, 4).readUInt32LE(0);
  const r = s.input({
    type: 'debug', op: 'call', fn: OSD_ICON_DRAW, frame: [0xf0, 40],
    regs: { d0: 10, d1: 20, a0: 0x62358768, a1: (tbl + rid * 4) >>> 0 },
    stack: [0, 64, 60, rid], stops: [INNER_BLIT], limit: 200000,
  });
  assert.equal(r.debug?.end, 'stop', `osd_icon_draw 0x${rid.toString(16)} failed: ${JSON.stringify(r.debug?.error)}`);
  const a1 = parseInt(r.debug.regs.a1, 16) >>> 0;
  const hdr = readBuf(s, a1, 24);
  const fmt = hdr.readUInt16LE(0);
  const w = hdr.readUInt16LE(2);
  const h = hdr.readUInt16LE(4);
  if (fmt !== 10) return { fmt, w, h };
  const size = hdr.readUInt32LE(12);
  const dptr = hdr.readUInt32LE(16);
  const rows = decodeIconRows(readBuf(s, dptr, size), w, h);
  for (const row of rows) {
    for (const v of row) assert.ok(ICON_PALETTE.has(v), `icon 0x${rid.toString(16)} pixel 0x${v.toString(16)} outside palette`);
  }
  return { fmt, w, h, sig: iconSig(rows) };
}

function writeBuf(s, addr, buf) {
  const r = s.input({ type: 'debug', op: 'write', addr: addr >>> 0, hex: buf.toString('hex') });
  assert.equal(r.debug?.ok, true, `write @0x${(addr >>> 0).toString(16)} failed`);
}

function readUtf16(s, addr) {
  const b = readBuf(s, addr, 64);
  let out = '';
  for (let i = 0; i < 32; i++) {
    const ch = b.readUInt16LE(i * 2);
    if (!ch) break;
    out += String.fromCharCode(ch);
  }
  return out;
}

function getOsdStr(s, id) {
  const r = s.input({ type: 'debug', op: 'call', fn: OSD_STR_GET, frame: [0x80, 8], regs: { d0: id } });
  assert.equal(r.debug?.end, 'return', `osd_string_get(0x${id.toString(16)}) failed: ${JSON.stringify(r.debug?.error)}`);
  const ptr = parseInt(r.debug.regs.a0, 16) >>> 0;
  return { ptr, text: readUtf16(s, ptr) };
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

if (!fs.existsSync(EDITS)) throw new Error(`Missing ${EDITS}`);
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const sfEdit = spec.edits.find((e) => (e.why || '').includes('hook SF final work-list word'));
const hlWlEdit = spec.edits.find((e) => (e.why || '').includes('hook work-list dispatch -> hl_wl'));
const hlWEdit = spec.edits.find((e) => (e.why || '').includes('hook Soft Focus weight fn -> hl_w'));
const grC1Edit = spec.edits.find((e) => (e.why || '').includes('hook Combiner 1 -> gr_c1'));
assert.ok(sfEdit && hlWlEdit && hlWEdit && grC1Edit, 'missing halation/grain/cpu hooks in edits.json');
const HLC_SF_FINAL = Buffer.from(sfEdit.new, 'hex').readUInt32LE(0);

ensureCardAndLooks();
console.log('=== verify_art_ux_emu ===');

// Pass 1: Active 7-look LOOKS.BIN -> OSD names, sidebar tables, and 3 independent sliders
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:800');
    firstAppEvent(s);

    // 1. Check Sec 6 extension & sentinel
    const r6 = s.input({ type: 'debug', op: 'call', fn: 0x60045794, regs: { d0: 6 } });
    const r9 = s.input({ type: 'debug', op: 'call', fn: 0x60045794, regs: { d0: 9 } });
    assert.equal(parseInt(r6.debug.regs.d0, 16) >>> 0, 0x6122c000);
    assert.equal(parseInt(r9.debug.regs.d0, 16) >>> 0, 0x6143a800);
    assert.equal(readBuf(s, 0x6121c000, 4).toString('ascii'), 'E14S');
    console.log('  [PASS] Sec 6 +64 KiB extension (0x6122c000) & sentinel E14S');

    // 2. Verify ART sidebar tables (tbl1 0x60fbb644 & tbl2 0x60fbcf14) stay 100% stock untouched,
    //    Monochrome popup descriptors remain untouched, and ART sidebar row/icon hooks return 5 rows + 461/463/889
    for (const tblBase of [0x60fbb644, 0x60fbcf14]) {
      const s0 = readBuf(s, tblBase + 0 * 28 + 8, 8);
      const s6 = readBuf(s, tblBase + 6 * 28 + 8, 8);
      assert.equal(s0.readInt32LE(0), -1, `0x${tblBase.toString(16)}[0] sub1 must stay stock (-1)`);
      assert.equal(s6.readUInt32LE(0), 461, `0x${tblBase.toString(16)}[6] sub1 must stay stock (461)`);
      assert.equal(s6.readUInt32LE(4), 463, `0x${tblBase.toString(16)}[6] sub2 must stay stock (463)`);
    }
    const monoDesc = readBuf(s, 0x611bd584, 48).toString('hex');
    assert.equal(
      monoDesc,
      '050000002c9e1b6105000000349e1b61709e1b61ac9e1b6106000000dc9e1b6105000000e49e1b61209f1b615c9f1b61',
      'Monochrome popup descriptors (0x611bd584, 0x611bd59c) must stay stock untouched',
    );
    const runSbRows = (sid280) => {
      assert.equal(s.step(`SET:280=${sid280}`).ok, true);
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x60de2941, frame: [0, 0], stops: [0x60de29d8], limit: 200000,
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', Buffer.alloc(128).toString('hex')]],
        read: [['scratch+88', 2]],
        scratch: 256,
      });
      assert.equal(r.debug?.end, 'stop', `0x60de2941 sid280=${sid280} failed: ${JSON.stringify(r.debug?.error)}`);
      assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, 0x60de29d8);
      return Buffer.from(r.debug.reads[0].hex, 'hex').readUInt16LE(0);
    };
    const runSbRowItem = (site, resumeStop) => {
      const r = s.input({
        type: 'debug', op: 'call', fn: site, stops: [0x60d5ea26, resumeStop], limit: 200000,
        frame: [0xf0, 48],
      });
      assert.equal(r.debug?.end, 'stop', `sb row 0x${site.toString(16)} failed: ${JSON.stringify(r.debug?.error)}`);
      const pc = parseInt(r.debug.regs.pc, 16) >>> 0;
      const sp = parseInt(r.debug.regs.sp, 16) >>> 0;
      const sidOut = pc === 0x60d5ea26 ? readBuf(s, sp + 12, 4).readUInt32LE(0) : null;
      return { pc, sidOut };
    };
    const runSbIcon = (site, resumeStop, a2Ptr = 0x60fbb644) => {
      const r = s.input({
        type: 'debug', op: 'call', fn: site, stops: [resumeStop], limit: 200000,
        regs: { a2: a2Ptr, d2: 2, a3: 0 },
        frame: [0xf0, 48],
      });
      assert.equal(r.debug?.end, 'stop', `sb icon 0x${site.toString(16)} failed: ${JSON.stringify(r.debug?.error)}`);
      assert.equal(parseInt(r.debug.regs.a2, 16) >>> 0, a2Ptr, `sb icon 0x${site.toString(16)} must preserve a2`);
      return parseInt(r.debug.regs.d0, 16) | 0;
    };
    const uxSpec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
    const hasExtSb = uxSpec.edits.some((e) => /ux_art_sb_row5\b/.test(e.why || ''));
    const wantSbRows = hasExtSb
      ? 5 + 5 + ((uxSpec.modules || []).includes('feature_sharp_off') ? 1 : 0) + ((uxSpec.modules || []).includes('feature_border') ? 1 : 0)
      : 5;
    assert.equal(runSbRows(69), wantSbRows, `Pop Art (69) with LOOKS.BIN must expose ${wantSbRows} ART sidebar rows`);
    assert.equal(runSbRows(70), wantSbRows, `Soft Focus (70) with LOOKS.BIN must expose ${wantSbRows} ART sidebar rows`);
    assert.equal(runSbRows(74), wantSbRows, `Grainy Film (74) with LOOKS.BIN must expose ${wantSbRows} ART sidebar rows`);
    assert.deepEqual(runSbRowItem(0x60d5e89b, 0x60d5e8a2), { pc: 0x60d5ea26, sidOut: 461 });
    assert.deepEqual(runSbRowItem(0x60d5e923, 0x60d5e92a), { pc: 0x60d5ea26, sidOut: 463 });
    assert.deepEqual(runSbRowItem(0x60d5e996, 0x60d5e99d), { pc: 0x60d5ea26, sidOut: 889 });
    assert.equal(runSbIcon(0x60d5a4a5, 0x60d5a4af), 461);
    assert.equal(runSbIcon(0x60d5a518, 0x60d5a522), 463);
    assert.equal(runSbIcon(0x60d5a593, 0x60d5a59d), 889);

    const runSbLbls = () => {
      const VIEWER = 0x63200000;
      const seed = Buffer.alloc(2048);
      seed.writeUInt32LE(0x60fbb5b4, 1828);
      seed.writeUInt32LE(0x60fbb5f8, 1832);
      seed.writeUInt32LE(0x60fbb63c, 1836);
      s.input({ type: 'debug', op: 'write', addr: VIEWER, hex: seed.toString('hex') });
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x60d59d99, stops: [0x60d59ea5], limit: 200000,
        regs: { d2: VIEWER, a0: VIEWER, a2: 0x11223344, a3: 0x55667788 },
        frame: [0xf0, 48],
      });
      assert.equal(r.debug?.end, 'stop', `ux_art_sb_lbls failed: ${JSON.stringify(r.debug?.error)}`);
      assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, 0x60d59ea5);
      assert.equal(parseInt(r.debug.regs.a0, 16) >>> 0, VIEWER, 'a0 entering 0x60d59ea5 must equal this (d2)');
      assert.equal(parseInt(r.debug.regs.d2, 16) >>> 0, VIEWER, 'd2 entering 0x60d59ea5 must be preserved');
      const ptrs = readBuf(s, VIEWER + 1828, 12);
      return [ptrs.readUInt32LE(0), ptrs.readUInt32LE(4), ptrs.readUInt32LE(8)];
    };
    const [p2, p3, p4] = runSbLbls();
    for (const [descPtr, expStrs, label] of [
      [p2, [0x0afc0004, 0x0afd0004, 0x0afe0004, 0x0aff0004, 0x0b000004], 'Row2 Grain'],
      [p3, [0x0b010004, 0x0b020004, 0x0b030004, 0x0b040004, 0x0b050004], 'Row3 Halation'],
      [p4, [0x7f010004, 0x7f020004, 0x7f030004, 0x7f040004, 0x7f050004], 'Row4 HaloColor'],
    ]) {
      assert.ok(descPtr >= 0x6121f000 && descPtr < 0x61227000, `${label} desc 0x${descPtr.toString(16)} outside Sec 6 menu data`);
      const desc = readBuf(s, descPtr, 8);
      const arrPtr = desc.readUInt32LE(0);
      const n = expStrs.length;
      assert.equal(desc.readUInt32LE(4), n, `${label} count != ${n}`);
      const ents = readBuf(s, arrPtr, n * 12);
      for (let i = 0; i < n; i++) {
        assert.equal(ents.readUInt32LE(i * 12 + 0), i, `${label}[${i}] val_idx != ${i}`);
        assert.equal(ents.readUInt32LE(i * 12 + 4), expStrs[i], `${label}[${i}] strw mismatch`);
      }
    }
    console.log('  [PASS] ART sidebar hooks (5 rows + row2/3/4 & icon2/3/4 -> 461/463/889 + row2/3/4 strip labels), stock tables & Monochrome untouched');

    // 3. Global OSD GetString (0x60d0c550)
    assert.equal(getOsdStr(s, 0x0249).text, 'Grain');
    assert.equal(getOsdStr(s, 0x024a).text, 'Halation');
    assert.equal(getOsdStr(s, 0x0afc).text, 'Grain: Look');
    assert.equal(getOsdStr(s, 0x0afd).text, 'Grain: Off');
    assert.equal(getOsdStr(s, 0x0afe).text, 'Grain: Low');
    assert.equal(getOsdStr(s, 0x0aff).text, 'Grain: Med');
    assert.equal(getOsdStr(s, 0x0b00).text, 'Grain: High');
    assert.equal(getOsdStr(s, 0x0b01).text, 'Halation: Look');
    assert.equal(getOsdStr(s, 0x0b02).text, 'Halation: Off');
    assert.equal(getOsdStr(s, 0x0b03).text, 'Halation: Low');
    assert.equal(getOsdStr(s, 0x0b04).text, 'Halation: Med');
    assert.equal(getOsdStr(s, 0x0b05).text, 'Halation: High');
    assert.equal(getOsdStr(s, 0x0b0e).text, 'N:Look');
    assert.equal(getOsdStr(s, 0x0b0f).text, 'N:Look');
    assert.equal(getOsdStr(s, 0x7f00).text, 'Halo Color');
    assert.equal(getOsdStr(s, 0x7f01).text, 'Color: Look');
    assert.equal(getOsdStr(s, 0x7f02).text, 'Color: Red');
    assert.equal(getOsdStr(s, 0x7f03).text, 'Color: Amber');
    assert.equal(getOsdStr(s, 0x7f04).text, 'Color: Warm');
    assert.equal(getOsdStr(s, 0x7f05).text, 'Color: Blue');

    // ART base IDs: Soft Focus (slot 2 -> Velvia 50), Light Tone (slot 5 -> Cinestill 800T),
    // Grainy Film (slot 6 -> Acros 100), Pin Hole (slot 8 >= 7 -> stock Pin Hole), Color Creator -> stock (ART-only) or CC Hue look (ART+CC)
    const sf = getOsdStr(s, 0x0044);
    const lt = getOsdStr(s, 0x0041);
    const gf = getOsdStr(s, 0x0040);
    const sfIcon = getOsdStr(s, 0x0256);
    const gfMenu = getOsdStr(s, 0x04d6);
    const ph = getOsdStr(s, 0x0045);
    const cc = getOsdStr(s, 0x04f6);
    assert.equal(sf.text, 'Velvia 50');
    assert.equal(lt.text, 'Cinestill 800T');
    assert.equal(gf.text, 'Acros 100');
    assert.equal(sfIcon.text, 'Velvia 50');
    assert.equal(gfMenu.text, 'Acros 100');
    assert.equal(ph.text, 'Pin Hole');
    // #117: ART+CC builds name the Color Creator string after the CC Hue's look (Hue 0 here)
    // with "C:" prefix; ART-only builds keep it stock.
    const ccEntry = spec.edits.some((e) => String(e.addr).toLowerCase() === '0x61227800');
    assert.equal(cc.text, ccEntry ? `C:${LOOK_SPECS[0].name}` : 'Color Creator');
    // Verify rotating pointers don't collide across consecutive calls
    assert.notEqual(sf.ptr, lt.ptr);
    assert.notEqual(lt.ptr, gf.ptr);
    assert.notEqual(gf.ptr, sfIcon.ptr);
    assert.equal(sf.ptr, gfMenu.ptr, 'expected 4-slot ring wrap on 5th look string');
    console.log('  [PASS] Global OSD GetString (0x60d0c550): quick-menu/localized ART names, ring buffer & stock fallbacks');

    // Helper: invoke work-list at 0x60362441, hlc_sf_final, and Combiner 1 (0x603ad92e)
    const runWorkList = (flags = 0) => {
      const job = makeJobBuf({ key: 2, flags, entCount: 0 });
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16], limit: 200000,
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', job.toString('hex')]],
        read: [['scratch+16', 4], ['scratch+10984', 60], ['scratch+11308', 8]],
        scratch: 16384,
      });
      assert.equal(r.debug?.end, 'return', `worklist call failed: ${JSON.stringify(r.debug?.error)}`);
      const fl = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
      const ents = Buffer.from(r.debug.reads[1].hex, 'hex');
      const meta = Buffer.from(r.debug.reads[2].hex, 'hex');
      return {
        flags: fl,
        entCount: meta.readUInt16LE(6),
        entry2: ents.readUInt32LE(24),
        entry3: ents.readUInt32LE(36),
      };
    };

    const rProbe = s.input({
      type: 'debug', op: 'call', fn: 0x603624fd, frame: [0x20, 8],
      regs: { a0: 'scratch' }, scratch: 16384,
    });
    assert.equal(rProbe.debug?.ok, true, 'probeScratch failed');
    const baseAddr = rProbe.debug.regs.d0 >>> 0;

    const runC1GrainGain = () => {
      const ctxAddr = baseAddr;
      const reqAddr = (baseAddr + 0x100) >>> 0;
      const bankAddr = (baseAddr + 0x200) >>> 0;
      const ctx = Buffer.alloc(64);
      ctx.writeUInt32LE(reqAddr, 4);
      ctx.writeUInt32LE(((bankAddr - 7364) >>> 0), 8);
      ctx.writeUInt32LE(2, 52); // ART Natural key 2
      const req = Buffer.alloc(32);
      req.writeUInt16LE(0x0100, 12); // stage = 0x0100
      req.writeUInt8(0, 16); // kind = 0
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x603ad92e, frame: [0xf0, 24], limit: 200000,
        regs: { a0: ctxAddr, d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [
          [ctxAddr, ctx.toString('hex')],
          [reqAddr, req.toString('hex')],
          [bankAddr, Buffer.alloc(200).toString('hex')],
        ],
        read: [[bankAddr, 192]],
        scratch: 16384,
      });
      assert.equal(r.debug?.end, 'return', `Combiner 1 failed: ${JSON.stringify(r.debug?.error)}`);
      const b = Buffer.from(r.debug.reads[0].hex, 'hex');
      return {
        chroma92: b.readUInt32LE(92),
        chroma96: b.readUInt32LE(96),
        ygain136: b.readUInt32LE(136),
        z140: b.readUInt32LE(140),
      };
    };

    const runHlcStage = () => {
      const job = makeJobBuf({ key: 2, flags: 0x80 });
      const r = s.input({
        type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32], limit: 200000,
        stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', job.toString('hex')]],
        scratch: 16384,
      });
      assert.equal(r.debug?.end, 'stop', `hlc_sf_final expected stop, got ${r.debug?.end}`);
      const pc = parseInt(r.debug.regs.pc, 16) >>> 0;
      const sp = parseInt(r.debug.regs.sp, 16) >>> 0;
      const d0 = pc === SF_INTERMEDIATE ? readBuf(s, sp + 8, 4).readUInt32LE(0) : 0;
      return { pc, word: d0 };
    };

    const setProp = (key, idx, val) => {
      const r = s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: key, d1: idx, a0: 0, a1: val } });
      assert.equal(r.debug?.end, 'return', `prop_setter(0x${key.toString(16)}) failed`);
      const rg = s.input({ type: 'debug', op: 'call', fn: 0x6005e96f, frame: [0xc0, 12], regs: { d0: key, d1: idx, a0: 0 } });
      return parseInt(rg.debug.regs.d0, 16) >>> 0;
    };
    const getProp = (key, idx) => {
      const rg = s.input({ type: 'debug', op: 'call', fn: 0x6005e96f, frame: [0xc0, 12], regs: { d0: key, d1: idx, a0: 0 } });
      return parseInt(rg.debug.regs.d0, 16) >>> 0;
    };

    // 4. Walk Picture Mode menu to ART Soft Focus (sid 111 = 9 -> slot 2: Velvia 50 clean look)
    for (const tok of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `CC nav step ${tok} failed`);
    }
    for (let stepIdx = 0; stepIdx < 3; stepIdx++) { // Pop Art I -> Pop Art II -> Soft Focus
      for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    }
    assert.equal(s.step('setting:111').setting.value, 9, 'expected Soft Focus (sid 111 == 9)');
    assert.equal(setProp(0xdd61, 0, 0), 0);
    assert.equal(setProp(0xdd71, 0, 0), 0);

    // 4a. Look / Look on clean Velvia 50 -> no grain, no halation
    let wl = runWorkList();
    assert.equal(wl.flags, 0, 'clean Look/Look must not set 0x80');
    assert.equal(wl.entry2, PLAIN_DEV_ENTRY, 'clean Look/Look must use PLAIN_DEV_ENTRY');
    assert.equal(runHlcStage().pc, SF_FINAL_STOCK, 'clean Look/Look must bail at hlc_sf_final');

    // 4b. Grain slider: Off(1)=0, Low(2)=160, Med(3)=352, High(4)=640
    for (const [val, expGain] of [[2, 160], [3, 352], [4, 640]]) {
      assert.equal(setProp(0xdd61, 0, val), val);
      wl = runWorkList();
      assert.equal(wl.entry2, GF_DEV_ENTRY, `sid 461=${val} must build GF_DEV_ENTRY`);
      assert.equal(wl.flags, 0, 'grain alone must not set 0x80');
      const g = runC1GrainGain();
      assert.equal(g.chroma92, 0x04000400);
      assert.equal(g.chroma96, 1024);
      assert.equal(g.ygain136, expGain, `sid 461=${val} expected grain gain ${expGain}, got ${g.ygain136}`);
      assert.equal(g.z140, 0);
    }
    console.log('  [PASS] Grain slider (sid 461): Look / Low(160) / Med(352) / High(640) on clean Velvia 50');

    // 4c. Halation slider + Grain composition (sid 461=3 Med, sid 463=2/3/4 -> Red Low/Med/High)
    assert.equal(setProp(0xdd61, 0, 3), 3);
    for (const [val, expWord] of [[2, 0x11], [3, 0x12], [4, 0x13]]) {
      assert.equal(setProp(0xdd71, 0, val), val);
      wl = runWorkList();
      assert.equal(wl.flags, 0x80, `sid 463=${val} must set 0x80 flag`);
      assert.equal(wl.entry2, GF_DEV_ENTRY, 'composition must build GF Block-2 grain + SF 0x80');
      const h = runHlcStage();
      assert.equal(h.pc, SF_INTERMEDIATE, `sid 463=${val} must enter hlc_sf_final`);
      assert.equal(h.word, expWord, `sid 463=${val} expected word 0x${expWord.toString(16)}, got 0x${h.word.toString(16)}`);
    }
    // Halation alone (sid 461=1 Off, sid 463=3 Med) + Halo Color tint override (sid 889 = 1..4)
    assert.equal(setProp(0xdd61, 0, 1), 1);
    assert.equal(setProp(0xdd71, 0, 3), 3);
    wl = runWorkList();
    assert.equal(wl.flags, 0x80);
    assert.notEqual(wl.entry2, GF_DEV_ENTRY, 'sid 461=1 (Off) must disable grain while keeping halation');
    assert.equal(runHlcStage().word, 0x12);
    for (const [tintVal, expWord] of [[1, 0x12], [2, 0x22], [3, 0x32], [4, 0x42]]) {
      assert.equal(setProp(0xdd71, 2, tintVal), tintVal);
      assert.equal(runHlcStage().word, expWord, `sid 463=3 + sid 889=${tintVal} expected 0x${expWord.toString(16)}`);
    }
    assert.equal(setProp(0xdd71, 2, 0), 0);
    console.log('  [PASS] Halation (sid 463) + Halo Color (sid 889 Red/Amber/Warm/Blue) + Grain composition');

    // 5. Persistence across Film Sim switch: step Pale I -> Pale II -> Light Tone -> Grainy Film I
    assert.equal(setProp(0xdd61, 0, 3), 3);
    assert.equal(setProp(0xdd71, 0, 4), 4);
    assert.equal(setProp(0xdd71, 2, 4), 4); // Blue tint override
    for (let stepIdx = 0; stepIdx < 3; stepIdx++) { // Pale I -> Pale II -> Light Tone
      for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    }
    assert.equal(s.step('setting:111').setting.value, 11, 'expected Light Tone (sid 111 == 11)');
    assert.equal(getProp(0xdd61, 0), 3, 'sid 461 must persist across Film Sim change');
    assert.equal(getProp(0xdd71, 0), 4, 'sid 463 must persist across Film Sim change');
    assert.equal(getProp(0xdd71, 2), 4, 'sid 889 must persist across Film Sim change');
    assert.equal(runHlcStage().word, 0x43, 'sid 463=4 + sid 889=4 must produce Blue High (0x43)');
    // Look Halation (sid 463=0) + Blue tint override (sid 889=4) on Cinestill 800T -> 0x42; reset 889=0 -> look tint 2 (0x22)
    assert.equal(setProp(0xdd71, 0, 0), 0);
    assert.equal(runHlcStage().word, 0x42, 'Look Halation + sid 889=4 on Cinestill 800T -> 0x42');
    assert.equal(setProp(0xdd71, 2, 0), 0);
    assert.equal(runHlcStage().word, 0x22, 'Look Default on Cinestill 800T must preserve bloom_tint=2 (0x22)');

    // Step to Grainy Film I (sid 111 == 12 -> slot 6: Acros 100)
    for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:111').setting.value, 12, 'expected Grainy Film (sid 111 == 12)');
    assert.equal(s.step('menu').ok, true, 'close Picture Mode menu');

    // Also verify SET:461 & SET:463 work through the validator while in Grainy Film I!
    assert.equal(s.step('SET:461=1').ok, true);
    assert.equal(s.step('SET:463=1').ok, true);
    assert.equal(s.step('setting:461').setting.value, 1);
    assert.equal(s.step('setting:463').setting.value, 1);

    // Check effect_key_map returns Natural {0,0,2} on Grainy Film I
    const pmBuf = Buffer.alloc(8);
    pmBuf.writeUInt16LE(104, 0);
    pmBuf[4] = 1;
    const ek = s.input({ type: 'debug', op: 'call', fn: 0x603570f3, regs: { a0: 'scratch', d0: 0 }, mem: [['scratch', pmBuf.toString('hex')]], scratch: 32 });
    assert.equal(parseInt(ek.debug.regs.d0, 16) >>> 0, 2, 'Grainy Film I (Acros 100) effect_key_map must stay Natural (2)');

    wl = runWorkList();
    assert.equal(wl.flags, 0, 'Off overrides must clear 0x80');
    assert.equal(wl.entry2, PLAIN_DEV_ENTRY, 'sid 461=1 must suppress Acros 100 look grain');
    assert.equal(runHlcStage().pc, SF_FINAL_STOCK, 'sid 463=1 must suppress halation');
    console.log('  [PASS] 3-slider persistence + Grainy Film I Natural key + Off override suppression');

    // 6. Dynamic OSD icon badges (osd_icon_hook @ 0x60d05896): fmt=10, w/h, palette,
    //    31-slot 0x110f != 0x1110, base RIDs var1 != var2, non-ART/unassigned stay stock.
    for (const [rid, ew, eh] of [[0x04a4, 54, 54], [0x00a3, 50, 38], [0x00a4, 64, 48], [0x11d2, 44, 32]]) {
      assert.equal(setProp(PROP_ART_VAR_KEY, 1, 1), 1, `set var1 for base RID 0x${rid.toString(16)}`);
      const v1 = drawIcon(s, rid);
      assert.equal(v1.fmt, 10, `base RID 0x${rid.toString(16)} var1 must draw fmt=10`);
      assert.equal(v1.w, ew, `base RID 0x${rid.toString(16)} width`);
      assert.equal(v1.h, eh, `base RID 0x${rid.toString(16)} height`);
      assert.equal(setProp(PROP_ART_VAR_KEY, 1, 2), 2, `set var2 for base RID 0x${rid.toString(16)}`);
      const v2 = drawIcon(s, rid);
      assert.equal(v2.fmt, 10, `base RID 0x${rid.toString(16)} var2 must draw fmt=10`);
      assert.equal(v2.w, ew);
      assert.equal(v2.h, eh);
      assert.notEqual(v2.sig, v1.sig, `base RID 0x${rid.toString(16)} var2 must differ from var1`);
    }
    const ic0 = drawIcon(s, 0x110f); // 31-slot slot 0 -> "1.1 KC"
    const ic1 = drawIcon(s, 0x1110); // 31-slot slot 1 -> "1.2 PW"
    assert.equal(ic0.fmt, 10, '0x110f must draw fmt=10');
    assert.equal(ic1.fmt, 10, '0x1110 must draw fmt=10');
    assert.equal(ic0.w, 50);
    assert.equal(ic0.h, 38);
    assert.equal(ic1.w, 50);
    assert.equal(ic1.h, 38);
    assert.notEqual(ic0.sig, ic1.sig, '0x110f vs 0x1110 must draw different slots (1.1 vs 1.2)');
    for (const rid of [0x04a9, 0x047b, 0x0970]) {
      const d = drawIcon(s, rid);
      assert.notEqual(d.fmt, 10, `0x${rid.toString(16)} must NOT draw a custom fmt=10 badge`);
    }
    console.log('  [PASS] osd_icon_hook badges: fmt=10, w/h, palette, 1.1 vs 1.2 (var1 != var2, 0x110f != 0x1110), stock fallbacks');

    // 7. Live S1/S2 shutter smoke test in ART mode with active Grain Med + Halation Red Med
    assert.equal(s.step('SET:461=3').ok, true);
    assert.equal(s.step('SET:463=3').ok, true);
    assert.equal(s.step('s1').ok, true);
    assert.equal(s.step('s2').ok, true);
    console.log('  [PASS] Live S1/S2 shutter capture with ART UX sliders active');
  } finally {
    s.close();
  }
}

// Pass 1b: Clean boot -> Live Picture Mode -> right -> Grain / Halation UI picker & cross-slot persistence
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:2000');
    for (const tok of ['menu', 'right', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `PM open step ${tok} failed`);
    }
    for (let i = 0; i < 8; i++) assert.equal(s.step('down').ok, true);
    const grBefore = s.step('right');     // open Portra Warm (Pop Art II) 3-row submenu (Row 0 = Grain)
    assert.equal(grBefore.ok, true);
    const grOpen = s.step('right');       // open Grain picker
    assert.notEqual(grOpen.frame, grBefore.frame, 'Grain -> right must open value picker');
    for (const tok of ['down', 'down', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:461').setting.value, 3, 'Grain picker Med must set sid 461 = 3');

    const hlBefore = s.step('down');      // highlight Row 1: Halation
    const hlOpen = s.step('right');       // open Halation picker
    assert.notEqual(hlOpen.frame, hlBefore.frame, 'Halation -> right must open value picker');
    for (const tok of ['down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:463').setting.value, 4, 'Halation picker High must set sid 463 = 4');

    const hcBefore = s.step('down');      // highlight Row 2: Halo Color
    const hcOpen = s.step('right');       // open Halo Color picker
    assert.notEqual(hcOpen.frame, hcBefore.frame, 'Halo Color -> right must open value picker');
    for (const tok of ['down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:889').setting.value, 4, 'Halo Color picker Blue must set sid 889 = 4');

    // Switch to next ART filter (Velvia 50): right -> Row 0 (Grain) -> right must open with persisted values
    for (const tok of ['left', 'down']) assert.equal(s.step(tok).ok, true);
    const sfBefore = s.step('right');
    const sfOpen = s.step('right');
    assert.notEqual(sfOpen.frame, sfBefore.frame, 'Soft Focus Grain -> right must open value picker');
    assert.equal(s.step('setting:461').setting.value, 3);
    assert.equal(s.step('setting:463').setting.value, 4);
    assert.equal(s.step('setting:889').setting.value, 4);
    console.log('  [PASS] Live Picture Mode -> right Grain, Halation & Halo Color value pickers + persistence');
  } finally {
    s.close();
  }
}

// Pass 2: Missing LOOKS.BIN -> Global OSD GetString & ART sidebar hooks fall back 100% to stock
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: BASE_CARD, say: () => {} });
  try {
    s.step('wait:800');
    firstAppEvent(s);
    assert.equal(getOsdStr(s, 0x0044).text, 'Soft Focus');
    assert.equal(getOsdStr(s, 0x0040).text, 'Grainy Film');
    assert.equal(getOsdStr(s, 0x0249).text, 'Color Filter');
    assert.equal(getOsdStr(s, 0x024a).text, 'Monochrome Color');
    assert.equal(getOsdStr(s, 0x0afc).text, 'Color Filter: None');
    assert.equal(getOsdStr(s, 0x0b01).text, 'Normal Monochrome');
    assert.equal(getOsdStr(s, 0x0b0e).text, 'N:None');
    assert.equal(getOsdStr(s, 0x04f6).text, 'Color Creator');
    assert.equal(getOsdStr(s, 0x0913).text, '@A042@Color Creator');
    // Custom 0x7f00..0x7f05 Halo Color strings always resolve cleanly (never hit LANG_BANK_GET)
    assert.equal(getOsdStr(s, 0x7f00).text, 'Halo Color');
    assert.equal(getOsdStr(s, 0x7f02).text, 'Color: Red');

    const runSbRowsStock = (sid280) => {
      assert.equal(s.step(`SET:280=${sid280}`).ok, true);
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x60de2941, frame: [0, 0], stops: [0x60de29d8], limit: 200000,
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', Buffer.alloc(128).toString('hex')]],
        read: [['scratch+88', 2]],
        scratch: 256,
      });
      assert.equal(r.debug?.end, 'stop');
      return Buffer.from(r.debug.reads[0].hex, 'hex').readUInt16LE(0);
    };
    assert.equal(runSbRowsStock(69), 3, 'Missing LOOKS.BIN: Pop Art (69) must fall back to 3 rows');
    assert.equal(runSbRowsStock(74), 5, 'Missing LOOKS.BIN: Grainy Film (74) must keep stock 5 rows');
    // Regression for #114 guard: force the loader back to "probing" (sd_state==0),
    // the exact early-boot state a defensive guard would skip on.  The hooks MUST
    // still make the stock SETTINGS_MGR/SB_VIEWER_INIT call: SETTINGS_MGR returns
    // the settings object in a0, and the stock resume block dereferences it.  A
    // "skip on sd_state" guard leaves a0 = P and faults at (P+8) (0x60d5e8a6).
    const pHandle = readBuf(s, 0x622ca682, 2).readUInt16LE(0);
    const P = (0xa1b00000 + (pHandle << 7)) >>> 0;
    assert.equal(readBuf(s, P, 4).readUInt32LE(0), 0x50343145, 'ART UX guard test: P magic E14P');
    s.input({ type: 'debug', op: 'write', addr: P + 6, hex: '00' });
    assert.equal(readBuf(s, P + 6, 1)[0], 0, 'ART UX guard test: sd_state forced to 0');
    const settingsPtr = readBuf(s, 0x61fa96e8, 4).readUInt32LE(0);
    assert.notEqual(settingsPtr, 0, 'ART UX guard test: SETTINGS_MGR must already be initialized');
    const r2 = s.input({ type: 'debug', op: 'call', fn: 0x60d5e89b, stops: [0x60d5ea26, 0x60d5e8a2], frame: [0xf0, 48] });
    const r3 = s.input({ type: 'debug', op: 'call', fn: 0x60d5e923, stops: [0x60d5ea26, 0x60d5e92a], frame: [0xf0, 48] });
    const r4 = s.input({ type: 'debug', op: 'call', fn: 0x60d5e996, stops: [0x60d5ea26, 0x60d5e99d], frame: [0xf0, 48] });
    assert.equal(parseInt(r2.debug.regs.pc, 16) >>> 0, 0x60d5e8a2, 'Missing LOOKS.BIN: row 2 must resume stock');
    assert.equal(parseInt(r3.debug.regs.pc, 16) >>> 0, 0x60d5e92a, 'Missing LOOKS.BIN: row 3 must resume stock');
    assert.equal(parseInt(r4.debug.regs.pc, 16) >>> 0, 0x60d5e99d, 'Missing LOOKS.BIN: row 4 must resume stock');
    for (const [name, r] of [['row2', r2], ['row3', r3], ['row4', r4]]) {
      assert.equal(parseInt(r.debug.regs.a0, 16) >>> 0, settingsPtr,
        `sd_state=0: ${name} must return the settings object in a0 (no skipped SETTINGS_MGR)`);
    }
    const slot6Ptr = 0x60fbb644 + 6 * 28;
    const i2 = s.input({ type: 'debug', op: 'call', fn: 0x60d5a4a5, stops: [0x60d5a4af], regs: { a2: slot6Ptr }, frame: [0xf0, 48] });
    const i3 = s.input({ type: 'debug', op: 'call', fn: 0x60d5a518, stops: [0x60d5a522], regs: { a2: slot6Ptr }, frame: [0xf0, 48] });
    const i4 = s.input({ type: 'debug', op: 'call', fn: 0x60d5a593, stops: [0x60d5a59d], regs: { a2: slot6Ptr }, frame: [0xf0, 48] });
    assert.equal(parseInt(i2.debug.regs.d0, 16) >>> 0, 371, 'Missing LOOKS.BIN: slot 6 icon 2 must keep stock sid 371');
    assert.equal(parseInt(i3.debug.regs.d0, 16) >>> 0, 461, 'Missing LOOKS.BIN: slot 6 icon 3 must keep stock sid 461');
    assert.equal(parseInt(i4.debug.regs.d0, 16) >>> 0, 463, 'Missing LOOKS.BIN: slot 6 icon 4 must keep stock sid 463');
    for (const [name, r] of [['icon2', i2], ['icon3', i3], ['icon4', i4]]) {
      assert.equal(parseInt(r.debug.regs.a0, 16) >>> 0, settingsPtr,
        `sd_state=0: ${name} must return the settings object in a0 (no skipped SETTINGS_MGR)`);
    }
    const VIEWER = 0x63200000;
    const seed = Buffer.alloc(2048);
    seed.writeUInt32LE(0x60fbb5b4, 1828);
    seed.writeUInt32LE(0x60fbb5f8, 1832);
    seed.writeUInt32LE(0x60fbb63c, 1836);
    s.input({ type: 'debug', op: 'write', addr: VIEWER, hex: seed.toString('hex') });
    // sd_state is still 0 here: the label hook must still call SB_VIEWER_INIT.
    const rl = s.input({ type: 'debug', op: 'call', fn: 0x60d59d99, stops: [0x60d59ea5], regs: { d2: VIEWER, a0: VIEWER }, frame: [0xf0, 48] });
    assert.equal(rl.debug?.end, 'stop', 'sd_state=0: label hook must still call SB_VIEWER_INIT (0x60d59ea5)');
    const stockPtrs = readBuf(s, VIEWER + 1828, 12);
    assert.equal(stockPtrs.readUInt32LE(0), 0x60fbb5b4, 'Missing LOOKS.BIN: Row2 lbl ptr must remain stock');
    assert.equal(stockPtrs.readUInt32LE(4), 0x60fbb5f8, 'Missing LOOKS.BIN: Row3 lbl ptr must remain stock');
    assert.equal(stockPtrs.readUInt32LE(8), 0x60fbb63c, 'Missing LOOKS.BIN: Row4 lbl ptr must remain stock');
    for (const rid of [0x04a4, 0x00a3, 0x00a4, 0x11d2, 0x110f, 0x1110, 0x04a9, 0x047b, 0x0970]) {
      const d = drawIcon(s, rid);
      assert.notEqual(d.fmt, 10, `Missing LOOKS.BIN: 0x${rid.toString(16)} must NOT draw a custom fmt=10 badge`);
    }
    console.log('  [PASS] Missing LOOKS.BIN: Global OSD GetString, ART sidebar hooks & osd_icon_hook badges 100% stock fallback');
  } finally {
    s.close();
  }
}

console.log('ART UX EMU VERIFY PASS');
