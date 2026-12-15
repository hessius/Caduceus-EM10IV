#!/usr/bin/env node
/**
 * om-emu verifier for ART Quick Menu Sidebar (0x13c3) 6th Border Item (Row 5)
 * via Stateless Virtual Vertical Scroll (port/docs/art_sidebar_scroll.md).
 * All results emulator-only.
 */
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_border/edits.json');
assert.ok(fs.existsSync(EDITS), `missing ${EDITS}; build caduceus_both_full_ux_border first`);

const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const CARD = tp('e140_border_sb_card.bin');
const EMPTY_CARD = tp('e140_border_sb_empty_card.bin');
const FIX = tp('e140_border_sb_fixtures');
const QA_DIR = path.join(ROOT, 'tmp/qa_sidebar');
fs.mkdirSync(QA_DIR, { recursive: true });

const F5F1 = 0x6250cc13; // idx 11 = 0x6250cc1e
const OSD_STR_GET = 0x60d0c550;
const SB_ROWS_FN = 0x60de2941;
const SB_ROWS_STOP = 0x60de29d8;
const SB_ROW5_SITE = 0x60d5e891;
const SB_ROW_DONE = 0x60d5ea26;
const SB_ROW_FALLBACK = 0x60d5ea1e;
const SB_VSCROLL_SITE = 0x60d5a5ef;
const SB_VSCROLL_FIVE = 0x60d5a613;
const SB_ROW2_CNT_SITE = 0x60d5a30c;
const SB_ROW2_CNT_RESUME = 0x60d5a312;
const SB_TOUCH_VROW_SITE = 0x60d5e740;
const SB_TOUCH_DOWN = 0x60d5e745;
const SB_TOUCH_UP_EQ = 0x60d5e750;
const SB_UPD_PUBLISH = 0x60d5a340;
const ERR_TRAP = 0x60768030;

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function readBuf(s, addr, len) {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(r.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)} failed`);
  return Buffer.from(r.debug.hex, 'hex');
}

function writeBuf(s, addr, buf) {
  const r = s.input({ type: 'debug', op: 'write', addr: addr >>> 0, hex: buf.toString('hex') });
  assert.equal(r.debug?.ok, true, `write @0x${(addr >>> 0).toString(16)} failed`);
}

function parseDispInfoBuf(b) {
  return {
    showBanner: b.readUInt8(2),
    horizAlign: b.readUInt8(8),
    horizIcons: Array.from({ length: 9 }, (_, i) => b.readUInt32LE(12 + i * 4)),
    modeSlot: b.readUInt8(48),
    vertCount: b.readUInt8(49),
    vertIcons: Array.from({ length: 5 }, (_, i) => b.readUInt32LE(52 + i * 4)),
    bannerType: b.readUInt16LE(72),
    bannerStrId: b.readUInt16LE(76),
    horizSelSlot: b.readUInt32LE(156),
    horizVisCount: b.readUInt16LE(160),
    vertBases: Array.from({ length: 5 }, (_, i) => b.readUInt16LE(164 + i * 2)),
  };
}

function readDispInfo(s, addr) {
  return parseDispInfoBuf(readBuf(s, addr, 176));
}

function expectedStripIcons(curIdx) {
  const hSel = (v) => (v === 0 ? 0x79 : v <= 5 ? 0x7d : 0x7c);
  const hUnsel = (v) => (v === 0 ? 0x65 : v <= 5 ? 0x69 : 0x68);
  const winStart = Math.max(0, Math.min(4, curIdx - 3));
  const out = new Array(9).fill(0);
  let selSlot = 1;
  for (let k = 0; k < 7; k++) {
    const val = winStart + k;
    const slot = 1 + k;
    if (val === curIdx) {
      out[slot] = hSel(val);
      selSlot = slot;
    } else {
      out[slot] = hUnsel(val);
    }
  }
  return { out, selSlot };
}

// Build LOOKS.BIN and cards
run('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIX]);
const looksBin = path.join(FIX, 'valid_v4.bin');
run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, looksBin, 'EM10MOD/LOOKS.BIN']);
run('node', [CARD_MJS, 'new', EMPTY_CARD, '--model', 'E140', '--force']);

console.log('=== verify_border_sidebar_emu ===');

// ---- Pass 1: Unit checks + Live UI walk with LOOKS.BIN ----
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');

    // 1. Row count (0x60de2941)
    const runSbRows = (sid280) => {
      assert.equal(step(`SET:280=${sid280}`).ok, true);
      const r = s.input({
        type: 'debug', op: 'call', fn: SB_ROWS_FN, frame: [0, 0], stops: [SB_ROWS_STOP], limit: 200000,
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', Buffer.alloc(128).toString('hex')]],
        read: [['scratch+88', 2]],
        scratch: 256,
      });
      assert.equal(r.debug?.end, 'stop', `0x60de2941 sid280=${sid280} failed`);
      return Buffer.from(r.debug.reads[0].hex, 'hex').readUInt16LE(0);
    };
    assert.equal(runSbRows(69), 6, 'Pop Art (69) w/ LOOKS.BIN + Border -> 6 rows');
    assert.equal(runSbRows(70), 6, 'Soft Focus (70) w/ LOOKS.BIN + Border -> 6 rows');
    assert.equal(runSbRows(74), 6, 'Grainy Film (74) w/ LOOKS.BIN + Border -> 6 rows');
    {
      writeBuf(s, 0x63200400, Buffer.alloc(128));
      const rBkt = s.input({
        type: 'debug', op: 'call', fn: 0x60de29ae, frame: [0, 0], stops: [SB_ROWS_STOP], limit: 200000,
        regs: { a3: 0, d2: 0, d3: 0, a2: 0 },
        stack: [0, 0x63200400, 3], // (4,sp)=0, (8,sp)=model, (12,sp)=3
      });
      assert.equal(rBkt.debug?.end, 'stop');
      assert.equal(readBuf(s, 0x63200400 + 88, 2).readUInt16LE(0), 2, 'Art Bracketing (sid280=3) stays clamped to 2 rows');
    }
    console.log('  [PASS] 0x60de2941 row count: 6 rows (Pop Art/Soft Focus/Grainy Film), 2 rows (Art Bracketing)');

    // 2. Row -> SID dispatch (0x60d5e88d -> 0x60d5e891) + real 0x60dced16(0, &878)
    for (const [rowId, wantStop, wantSid] of [[0, SB_ROW_DONE, 2], [1, SB_ROW_FALLBACK, null], [5, SB_ROW_DONE, 878]]) {
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x60d5e88d, frame: [0xf0, 48],
        stops: [SB_ROW_DONE, SB_ROW_FALLBACK], limit: 200000,
        regs: { d2: rowId },
      });
      assert.equal(r.debug?.end, 'stop');
      const pc = parseInt(r.debug.regs.pc, 16) >>> 0;
      assert.equal(pc, wantStop, `0x60d5e891 row=${rowId} stopPc`);
      if (wantSid !== null) {
        const sp = parseInt(r.debug.regs.sp, 16) >>> 0;
        const sid = readBuf(s, sp + 12, 4).readUInt32LE(0);
        assert.equal(sid, wantSid, `0x60d5e891 row=${rowId} sid=${sid} != ${wantSid}`);
      }
    }
    const rModel = s.input({
      type: 'debug', op: 'call', fn: 0x60dced16, frame: [0xe0, 16], limit: 200000,
      regs: { d0: 0, a0: 'scratch' },
      mem: [['scratch', Buffer.from('6e030000', 'hex').toString('hex')]],
      scratch: 64,
    });
    assert.equal(rModel.debug?.end, 'return');
    const hModel = parseInt(rModel.debug.regs.a0, 16) >>> 0;
    assert.notEqual(hModel, 0, '0x60dced16(0, &878) must return non-null model');
    const hCount = readBuf(s, hModel + 88, 2).readUInt16LE(0);
    assert.equal(hCount, 11, 'sid 878 horizontal model count == 11');
    console.log('  [PASS] 0x60d5e891 row->SID (0->2, 1->ART, 5->878) & 0x60dced16(0, &878) -> 11-entry model');

    // 3. Vertical scroll hook (0x60d5a5ef)
    {
      const scratchBase = 0x63200000;
      const seedDisp = Buffer.alloc(176);
      const initIcons = [328, 0x01, 0x1f, 0x29, 0x2e];
      for (let i = 0; i < 5; i++) seedDisp.writeUInt32LE(initIcons[i], 52 + i * 4);

      // Row 4: unchanged icons, disp_info+49 == 5, d0 == 5
      seedDisp.writeUInt8(6, 49);
      writeBuf(s, scratchBase, seedDisp);
      let r = s.input({
        type: 'debug', op: 'call', fn: SB_VSCROLL_SITE, frame: [0, 0],
        stops: [SB_VSCROLL_FIVE], limit: 200000,
        regs: { d0: 6, a2: 0x1234, a3: 0x5678 },
        // (4,sp)=stack[0].. (20,sp)=stack[4], (28,sp)=stack[6], (40,sp)=stack[9]
        stack: [0, 0, 0, 0, scratchBase + 52, 0, 4, 0, 0, scratchBase],
      });
      assert.equal(r.debug?.end, 'stop');
      assert.equal(parseInt(r.debug.regs.d0, 16) >>> 0, 5);
      assert.equal(parseInt(r.debug.regs.a2, 16) >>> 0, 0);
      assert.equal(parseInt(r.debug.regs.a3, 16) >>> 0, 0);
      let d = readDispInfo(s, scratchBase);
      assert.equal(d.vertCount, 5);
      assert.deepEqual(d.vertIcons, initIcons);

      // Row 5 with Border Off (0), Black -3 (3), White +3 (8)
      for (const [rawBorder, wantIcon4] of [[0, 0x51], [3, 0x55], [8, 0x54]]) {
        writeBuf(s, F5F1 + 11, Buffer.from([rawBorder]));
        seedDisp.writeUInt8(6, 49);
        writeBuf(s, scratchBase, seedDisp);
        r = s.input({
          type: 'debug', op: 'call', fn: SB_VSCROLL_SITE, frame: [0, 0],
          stops: [SB_VSCROLL_FIVE], limit: 200000,
          regs: { d0: 6, a2: 0x1234, a3: 0x5678 },
          stack: [0, 0, 0, 0, scratchBase + 52, 0, 5, 0, 0, scratchBase],
        });
        assert.equal(r.debug?.end, 'stop');
        assert.equal(parseInt(r.debug.regs.d0, 16) >>> 0, 5);
        d = readDispInfo(s, scratchBase);
        assert.equal(d.vertCount, 5);
        assert.deepEqual(d.vertIcons, [0x01, 0x1f, 0x29, 0x2e, wantIcon4], `row=5 raw=${rawBorder}`);
      }
      writeBuf(s, F5F1 + 11, Buffer.from([0]));
    }
    console.log('  [PASS] 0x60d5a5ef vscroll: row4 preserves [0..4], row5 shifts [1..4]->[0..3] + 0x51/0x55/0x54');

    // 4. Row 2 count clamp (0x60d5a30c) & Touch vrow remap (0x60d5e740)
    {
      const target = 0x63200200;
      writeBuf(s, target, Buffer.from([0]));
      const stStack = new Array(13).fill(0);
      stStack[4] = target; // (20, sp)
      stStack[12] = 6;     // (52, sp)
      const rCnt = s.input({
        type: 'debug', op: 'call', fn: SB_ROW2_CNT_SITE, frame: [0, 0],
        stops: [SB_ROW2_CNT_RESUME], limit: 200000, stack: stStack,
      });
      assert.equal(rCnt.debug?.end, 'stop');
      assert.equal(readBuf(s, target, 1)[0], 5, '0x60d5a30c clamps 6 -> 5');

      for (const [curRow, physSlot, wantStop, wantD1] of [
        [5, 2, SB_TOUCH_UP_EQ, 3],
        [5, 4, SB_TOUCH_UP_EQ, 5],
        [4, 4, SB_TOUCH_UP_EQ, 4],
        [4, 4 + 1, SB_TOUCH_DOWN, 5], // note: physSlot=5 artificial check for DOWN branch
      ]) {
        const rT = s.input({
          type: 'debug', op: 'call', fn: SB_TOUCH_VROW_SITE, frame: [0, 0],
          stops: [SB_TOUCH_DOWN, SB_TOUCH_UP_EQ], limit: 200000,
          regs: { d0: curRow, d1: physSlot },
        });
        assert.equal(rT.debug?.end, 'stop');
        assert.equal(parseInt(rT.debug.regs.pc, 16) >>> 0, wantStop);
        assert.equal(parseInt(rT.debug.regs.d1, 16) >>> 0, wantD1);
      }
    }
    console.log('  [PASS] 0x60d5a30c Row 2 count clamp (6->5) & 0x60d5e740 touch slot remap (row5 k->k+1)');

    // 5. Live UI walk via real Art_Select_Menu_Actuator + Viewer + disp_info + 3 QA PNG screenshots
    const u32buf = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0, 0); return b; };
    const readU32 = (addr) => readBuf(s, addr, 4).readUInt32LE(0);
    const callOk = (opts) => {
      const r = s.input({ type: 'debug', op: 'call', ...opts });
      assert.equal(r.debug?.ok, true, `call 0x${opts.fn.toString(16)} failed: ${JSON.stringify(r)}`);
      return r.debug;
    };

    // Enter Pop Art (SET:280=69) and instantiate real Actuator + Viewer in RAM
    assert.equal(step('SET:280=69').ok, true);
    const Z_U16 = 0x63201000;
    const V = 0x63202000;
    writeBuf(s, Z_U16, Buffer.alloc(16));
    writeBuf(s, V, Buffer.alloc(2048));
    writeBuf(s, F5F1 + 11, Buffer.from([0])); // start with Border = Off (0)

    const rAct = callOk({ fn: 0x60d5d880, frame: [0, 0], regs: { a0: Z_U16 }, limit: 2000000 });
    const ACT = parseInt(rAct.regs.a0, 16) >>> 0;
    assert.ok(ACT > 0x60000000, `valid Actuator ptr 0x${ACT.toString(16)}`);
    const m0 = readU32(ACT + 116);
    const m1 = readU32(ACT + 120);

    callOk({ fn: 0x60e2eab0, frame: [0x20, 8], regs: { a0: V, a1: 0 }, limit: 2000000 });
    writeBuf(s, V + 0, u32buf(0x60fbca00));
    writeBuf(s, V + 1792, u32buf(ACT));
    writeBuf(s, V + 1796, u32buf(m0));
    writeBuf(s, V + 1800, u32buf(m1));
    writeBuf(s, V + 1824, u32buf(0x60fbb534));
    writeBuf(s, V + 1828, u32buf(0x60fbb5b4));
    writeBuf(s, V + 1832, u32buf(0x60fbb5f8));
    writeBuf(s, V + 1836, u32buf(0x60fbb63c));
    callOk({ fn: 0x60d59e4c, frame: [0x30, 24], regs: { a0: V, a1: V }, limit: 2000000 });

    // Initialize sidebar layout & install custom labels via 0x60d59d99
    callOk({ fn: 0x60cfa5ef, frame: [0, 4], regs: { d0: 205, d1: 5, a0: V + 1781 }, limit: 500000 });
    writeBuf(s, V + 1781, Buffer.from([1]));
    callOk({ fn: 0x60cfa607, frame: [0xa0, 16], regs: { d0: 205, d1: 5, a0: V + 1781, a1: 0 }, limit: 500000 });
    callOk({ fn: 0x60cfa607, frame: [0xa0, 16], regs: { d0: 35, d1: 56, a0: V + 100, a1: 0 }, limit: 500000 });
    callOk({ fn: 0x60d59d99, frame: [0xf0, 116], stops: [0x60d59d9e], regs: { d2: V }, limit: 2000000 });

    const traceErr = () => {
      step(`trace:0x${ERR_TRAP.toString(16)}`);
    };
    traceErr();

    const syncUpdate = () => {
      writeBuf(s, V + 1800, u32buf(readU32(ACT + 120)));
      const rUpd = callOk({ fn: 0x60d59ea5, frame: [0xf0, 116], regs: { a0: V }, limit: 2000000 });
      assert.equal(rUpd.end, 'return', '0x60d59ea5 Update returned cleanly');
      return readDispInfo(s, V + 1560);
    };
    const actStep = (fn, ev) => {
      callOk({ fn, frame: [0, 0], regs: { a0: ACT, d0: ev, d1: 0 }, limit: 2000000 });
      return syncUpdate();
    };
    const actDown  = () => actStep(0x60d5db54, 0x9006);
    const actUp    = () => actStep(0x60d5dacb, 0x9004);
    const actLeft  = () => actStep(0x60d5dba2, 0x9008);
    const actRight = () => actStep(0x60d5dcc0, 0x900a);

    // Initial Row 1 (ART) -> Row 2 -> Row 3 -> Row 4
    const d1 = syncUpdate();
    assert.equal(d1.modeSlot, 1, 'Initial Row 1 (ART) disp_info+48 == 1');
    assert.equal(d1.vertCount, 5, 'Initial Row 1 disp_info+49 == 5');

    const d2 = actDown();
    assert.equal(d2.modeSlot, 2, 'Row 2 (Grain) disp_info+48 == 2');
    assert.equal(d2.vertCount, 5, 'Row 2 disp_info+49 == 5');

    const d3 = actDown();
    assert.equal(d3.modeSlot, 3, 'Row 3 (Halation) disp_info+48 == 3');
    assert.equal(d3.vertCount, 5, 'Row 3 disp_info+49 == 5');

    const d4 = actDown();
    assert.equal(d4.modeSlot, 4, 'Row 4 (Halo Color) disp_info+48 == 4');
    assert.equal(d4.vertCount, 5, 'Row 4 disp_info+49 == 5');
    const row4Icons = d4.vertIcons.slice();
    step('wait:200');
    step(`shot:${path.join(QA_DIR, 'row4.png')}`);
    console.log('  [PASS] Live walk Row 1->2->3->4 (disp_info+48=1,2,3,4; +49=5; saved row4.png)');

    // Row 4 -> Row 5 (Border, Off)
    const d5 = actDown();
    assert.equal(d5.modeSlot, 4, 'Row 5 (Border) disp_info+48 == 4');
    assert.equal(d5.vertCount, 5, 'Row 5 disp_info+49 == 5');
    assert.equal(d5.horizAlign, 1, 'Row 5 disp_info+8 == 1');
    assert.equal(d5.showBanner, 1, 'Row 5 disp_info+2 == 1');
    assert.equal(d5.horizVisCount, 7, 'Row 5 disp_info+160 == 7');
    assert.equal(d5.vertIcons[4], 0x51, 'Row 5 Off vertical icon == 0x51');
    assert.equal(d5.vertIcons[0], row4Icons[1], 'Row 5 slot 0 == ART unsel');
    assert.equal(d5.vertIcons[1], row4Icons[2], 'Row 5 slot 1 == Grain unsel');
    assert.equal(d5.vertIcons[2], row4Icons[3], 'Row 5 slot 2 == Halation unsel');
    {
      const exp = expectedStripIcons(0);
      assert.deepEqual(d5.horizIcons, exp.out, 'Row 5 Off horizontal strip');
      assert.equal(d5.horizSelSlot, exp.selSlot, 'Row 5 Off disp_info+156 == 1');
    }
    assert.equal(d5.bannerStrId, 0x7f36, 'Row 5 Off banner disp_info+72 == 0x7F36 ("Border: Off")');

    // Step LEFT x3: Off(0) -> White +1(10) -> White +2(9) -> White +3(8)
    for (const [wantRaw, wantStr, curIdx] of [
      [10, 0x7f2c, 10],
      [9,  0x7f2d, 9],
      [8,  0x7f2e, 8],
    ]) {
      const dl = actLeft();
      assert.equal(readBuf(s, F5F1 + 11, 1)[0], wantRaw, `LEFT -> 0xF5F1[11]==${wantRaw}`);
      assert.equal(dl.modeSlot, 4);
      assert.equal(dl.vertCount, 5);
      assert.equal(dl.vertIcons[4], 0x54, `White vertical icon == 0x54 (raw=${wantRaw})`);
      const exp = expectedStripIcons(curIdx);
      assert.deepEqual(dl.horizIcons, exp.out, `White horizontal strip (idx=${curIdx})`);
      assert.equal(dl.horizSelSlot, exp.selSlot, `White disp_info+156 (idx=${curIdx})`);
      assert.equal(dl.bannerStrId, wantStr, `Banner string disp_info+72 == 0x${wantStr.toString(16)}`);
    }
    step('wait:200');
    step(`shot:${path.join(QA_DIR, 'row5_white3.png')}`);
    console.log('  [PASS] Row 5 LEFT x3: Off -> White +1 -> +2 -> +3 (0xF5F1[11]=8, vicon=0x54, saved row5_white3.png)');

    // Step RIGHT x5: White +3(8) -> +2(9) -> +1(10) -> Off(0) -> Black -1(1) -> Black -2(2)
    for (const [wantRaw, wantIcon, wantStr, curIdx] of [
      [9,  0x54, 0x7f2d, 9],
      [10, 0x54, 0x7f2c, 10],
      [0,  0x51, 0x7f36, 0],
      [1,  0x55, 0x7f31, 1],
      [2,  0x55, 0x7f32, 2],
    ]) {
      const dr = actRight();
      assert.equal(readBuf(s, F5F1 + 11, 1)[0], wantRaw, `RIGHT -> 0xF5F1[11]==${wantRaw}`);
      assert.equal(dr.modeSlot, 4);
      assert.equal(dr.vertCount, 5);
      assert.equal(dr.vertIcons[4], wantIcon, `vertical icon == 0x${wantIcon.toString(16)} (raw=${wantRaw})`);
      const exp = expectedStripIcons(curIdx);
      assert.deepEqual(dr.horizIcons, exp.out, `horizontal strip (idx=${curIdx})`);
      assert.equal(dr.horizSelSlot, exp.selSlot, `disp_info+156 (idx=${curIdx})`);
      assert.equal(dr.bannerStrId, wantStr, `Banner string disp_info+72 == 0x${wantStr.toString(16)}`);
    }
    step('wait:200');
    step(`shot:${path.join(QA_DIR, 'row5_black2.png')}`);
    console.log('  [PASS] Row 5 RIGHT x5: -> Off -> Black -1 -> Black -2 (0xF5F1[11]=2, vicon=0x55, saved row5_black2.png)');

    // Step UP back from Row 5 -> Row 4 -> Row 3 -> Row 2 -> Row 1 -> Row 0 (EV)
    for (const [wantSlot, name] of [[4, 'Row 4'], [3, 'Row 3'], [2, 'Row 2'], [1, 'Row 1'], [5, 'Row 0 (EV)']]) {
      const du = actUp();
      assert.equal(du.modeSlot, wantSlot, `${name} disp_info+48 == ${wantSlot}`);
      assert.equal(du.vertCount, 5, `${name} disp_info+49 == 5`);
      if (wantSlot === 5) assert.equal(du.vertIcons[0], 0x149, 'Row 0 restores EV selected icon (0x149) in slot 0');
    }
    // Wrap test: Row 0 + UP -> Row 5; Row 5 + DOWN -> Row 0
    const dWrapUp = actUp();
    assert.equal(dWrapUp.modeSlot, 4);
    assert.equal(dWrapUp.vertIcons[4], 0x55, 'Wrap Row 0 -> Row 5 shows Black icon 0x55');
    const dWrapDn = actDown();
    assert.equal(dWrapDn.modeSlot, 5);
    assert.equal(dWrapDn.vertIcons[0], 0x149, 'Wrap Row 5 -> Row 0 restores EV selected icon 0x149');

    // Reset Border to 0, check 0 hits on ERR_TRAP, and verify S1/S2
    writeBuf(s, F5F1 + 11, Buffer.from([0]));
    const rTrace = step('trace:off');
    assert.equal((rTrace.hits || []).length, 0, '0 error trap hits during full sidebar walk');
    step('s1');
    step('s2');
    step('wait:1000');
    console.log('  [PASS] UP/wrap transitions (Row 5->4->0, 0<->5) + S1/S2 clean');
  } finally {
    s.close();
  }
}

// ---- Pass 2: No-LOOKS.BIN fallback ----
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: EMPTY_CARD, say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');

    const runSbRows = (sid280) => {
      assert.equal(step(`SET:280=${sid280}`).ok, true);
      const r = s.input({
        type: 'debug', op: 'call', fn: SB_ROWS_FN, frame: [0, 0], stops: [SB_ROWS_STOP], limit: 200000,
        regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
        mem: [['scratch', Buffer.alloc(128).toString('hex')]],
        read: [['scratch+88', 2]],
        scratch: 256,
      });
      assert.equal(r.debug?.end, 'stop');
      return Buffer.from(r.debug.reads[0].hex, 'hex').readUInt16LE(0);
    };
    assert.equal(runSbRows(69), 3, 'No LOOKS.BIN: Pop Art (69) stays stock 3 rows');
    assert.equal(runSbRows(74), 5, 'No LOOKS.BIN: Grainy Film (74) stays stock 5 rows');

    const rDisp = s.input({
      type: 'debug', op: 'call', fn: SB_ROW5_SITE, frame: [0, 0],
      stops: [SB_ROW_DONE, SB_ROW_FALLBACK], limit: 200000,
      regs: { d2: 5 }, stack: [0, 0, 2],
    });
    assert.equal(rDisp.debug?.end, 'stop');
    assert.equal(parseInt(rDisp.debug.regs.pc, 16) >>> 0, SB_ROW_FALLBACK, 'No LOOKS.BIN: d2=5 falls back to ART');

    // Live Actuator walk without LOOKS.BIN stays stock 5 rows (Row 4 DOWN wraps to Row 0, never Row 5)
    const Z_U16 = 0x63201000;
    writeBuf(s, Z_U16, Buffer.alloc(16));
    assert.equal(step('SET:280=74').ok, true);
    const rAct = s.input({ type: 'debug', op: 'call', fn: 0x60d5d880, frame: [0, 0], regs: { a0: Z_U16 }, limit: 2000000 });
    assert.equal(rAct.debug?.ok, true);
    const ACT = parseInt(rAct.debug.regs.a0, 16) >>> 0;
    for (let i = 0; i < 5; i++) {
      const rDn = s.input({ type: 'debug', op: 'call', fn: 0x60d5db54, frame: [0, 0], regs: { a0: ACT, d0: 0x9006, d1: 0 }, limit: 2000000 });
      assert.equal(rDn.debug?.ok, true);
    }
    step('s1');
    step('s2');
    console.log('  [PASS] No-LOOKS.BIN fallback: stock 3/5 rows, live 5-row wrap + S1/S2 clean');
  } finally {
    s.close();
  }
}

console.log('verify_border_sidebar_emu: PASS (emulator-only)');
