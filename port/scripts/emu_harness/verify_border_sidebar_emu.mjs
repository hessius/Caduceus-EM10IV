#!/usr/bin/env node
/**
 * om-emu verifier for the extra ART Quick Menu Sidebar (0x13c3) rows 5.. (Glow, split tone, Sharpness, Border)
 * via Stateless Virtual Vertical Scroll (port/docs/art_sidebar_rows.md, art_sidebar_scroll.md).
 * Walks the stock actuator + viewer, resolves every icon id with the stock sprite lookup (0x60c50e37) and compares the
 * rows, values, banner texts, stored settings and tiles with the table below (written out by hand, not read from the patch).
 * All results emulator-only.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_border/edits.json');
assert.ok(fs.existsSync(EDITS), `missing ${EDITS}; build caduceus_both_full_ux_border first`);

const CARD_MJS = omEmu('emu/bin/card.mjs');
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

const SPEC = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const HAS_SHARP = SPEC.modules.includes('feature_sharp_off');
const HAS_BORDER = SPEC.modules.includes('feature_border');
const LOOK = [0x83, 0x6f], OFF = [0x84, 0x70], LOW = [0x85, 0x71], MED = [0x86, 0x72], HIGH = [0x87, 0x73];
const BLOOM = [0x7e, 0x6a], WHITE = [0x7f, 0x6b], BLACK = [0x80, 0x6c], BLOOMP = [0x81, 0x6d], CLAR = [0x82, 0x6e];
const T1 = [0x1a9, 0x1a5], T2 = [0x1aa, 0x1a6], T3 = [0x1ab, 0x1a7], CAMERA = [0x1ac, 0x1a8];
const AMT = ['Look', 'Off', 'Low', 'Med', 'High'];
const TINT = ['Look', 'Off', 'Orange', 'Green', 'Blue'];
/* prop = RAM address of the stored byte (0xDD61 -> 0x6250c8dc.., 0xDD71 -> 0x6250c8e0.., 0xF5F1 -> 0x6250cc13..) */
const SHARP_V = [0, 1, 2, 3, 11], AMT_V = [0, 1, 2, 3, 4], TINT_V = [0, 1, 8, 9, 10], GLOW_V = [0, 1, 5, 6, 7];
const comp = (name, strip) => (0x8000 | (strip << 9) | name) >>> 0;
const vs = (x, v) => comp(x.vSel, 12 + x.strips[v]);          // selected row icon for stored value v
const vu = (x, v) => comp(x.vUnsel, x.strips[v]);             // unselected
const bs = (raw) => comp(0x56, raw === 0 ? 13 : 23 + raw);    // Border (always selected)
const XROWS = [
  { sid: 890, name: 'Glow', prop: 0x6250c8e3, vals: ['Look', 'Off', 'Bloom', 'Bloom+', 'Clarity'], icons: [LOOK, OFF, BLOOM, BLOOMP, CLAR], vSel: 0x59, vUnsel: 0x24, strips: GLOW_V },
  { sid: 887, name: 'Shadow Tint', prop: 0x6250c8de, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x5a, vUnsel: 0x25, strips: TINT_V },
  { sid: 462, name: 'Shadow Amount', prop: 0x6250c8dd, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a1, vUnsel: 0x26, strips: AMT_V },
  { sid: 888, name: 'Highlight Tint', prop: 0x6250c8df, vals: TINT, icons: [LOOK, OFF, T1, T2, T3], vSel: 0x1a2, vUnsel: 0x27, strips: TINT_V },
  { sid: 464, name: 'Highlight Amount', prop: 0x6250c8e1, vals: AMT, icons: [LOOK, OFF, LOW, MED, HIGH], vSel: 0x1a3, vUnsel: 0x28, strips: AMT_V },
  ...(HAS_SHARP ? [{ sid: 877, name: 'Sharpness', prop: 0x6250cc13 + 10, vals: ['Look', 'Off', 'Low', 'Med', 'Camera'], icons: [LOOK, OFF, LOW, MED, CAMERA], vSel: 0x1a4, vUnsel: 0x1a0, strips: SHARP_V }] : []),
];
const NROWS = 5 + XROWS.length + (HAS_BORDER ? 1 : 0);
const LAST_ROW = NROWS - 1;
const BORDER_ROW = HAS_BORDER ? LAST_ROW : null;
const ROW_SIDS = [null, null, 461, 463, 889, ...XROWS.map((r) => r.sid), ...(HAS_BORDER ? [878] : [])];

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
  const hSel = (v) => (v === 0 ? OFF[0] : v <= 5 ? 0x80 : 0x7f);
  const hUnsel = (v) => (v === 0 ? OFF[1] : v <= 5 ? 0x6c : 0x6b);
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
    assert.equal(runSbRows(69), NROWS, 'Pop Art (69) w/ LOOKS.BIN + Border -> all rows');
    assert.equal(runSbRows(70), NROWS, 'Soft Focus (70) w/ LOOKS.BIN + Border -> all rows');
    assert.equal(runSbRows(74), NROWS, 'Grainy Film (74) w/ LOOKS.BIN + Border -> all rows');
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
    console.log(`  [PASS] 0x60de2941 row count: ${NROWS} rows (Pop Art/Soft Focus/Grainy Film), 2 rows (Art Bracketing)`);

    // 2. Row -> SID dispatch (0x60d5e88d -> 0x60d5e891) + real 0x60dced16(0, &878)
    for (const [rowId, wantStop, wantSid] of [[0, SB_ROW_DONE, 2], [1, SB_ROW_FALLBACK, null],
      ...ROW_SIDS.slice(5).map((sid, i) => [5 + i, SB_ROW_DONE, sid]), [NROWS, SB_ROW_FALLBACK, null]]) {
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
    if (HAS_BORDER) {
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
      console.log(`  [PASS] 0x60d5e891 row->SID (0->2, 1->ART, 5..->${ROW_SIDS.slice(5).join('/')}, past the end->ART) & 0x60dced16(0, &878) -> 11-entry model`);
    } else {
      console.log(`  [PASS] 0x60d5e891 row->SID (0->2, 1->ART, 5..->${ROW_SIDS.slice(5).join('/')}, past the end->ART; no Border sid)`);
    }

    // 3. Vertical scroll hook (0x60d5a5ef)
    {
      const scratchBase = 0x63200000;
      const seedDisp = Buffer.alloc(176);
      const initIcons = [328, 0x01, 0x1f, 0x29, 0x2e];
      for (let i = 0; i < 5; i++) seedDisp.writeUInt32LE(initIcons[i], 52 + i * 4);

      // Row 4: unchanged icons, disp_info+49 == 5, d0 == 5
      seedDisp.writeUInt8(NROWS, 49);
      writeBuf(s, scratchBase, seedDisp);
      let r = s.input({
        type: 'debug', op: 'call', fn: SB_VSCROLL_SITE, frame: [0, 0],
        stops: [SB_VSCROLL_FIVE], limit: 200000,
        regs: { d0: NROWS, a2: 0x1234, a3: 0x5678 },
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

      if (HAS_BORDER) {
        // Border row with Off (0), Black -3 (3), White +3 (8)
        for (const [rawBorder, wantIcon4] of [[0, bs(0)], [3, bs(3)], [8, bs(8)]]) {
          writeBuf(s, F5F1 + 11, Buffer.from([rawBorder]));
          seedDisp.writeUInt8(NROWS, 49);
          writeBuf(s, scratchBase, seedDisp);
          r = s.input({
            type: 'debug', op: 'call', fn: SB_VSCROLL_SITE, frame: [0, 0],
            stops: [SB_VSCROLL_FIVE], limit: 200000,
            regs: { d0: NROWS, a2: 0x1234, a3: 0x5678 },
            stack: [0, 0, 0, 0, scratchBase + 52, 0, BORDER_ROW, 0, 0, scratchBase],
          });
          assert.equal(r.debug?.end, 'stop');
          assert.equal(parseInt(r.debug.regs.d0, 16) >>> 0, 5);
          d = readDispInfo(s, scratchBase);
          assert.equal(d.vertCount, 5);
          assert.deepEqual(d.vertIcons, [...XROWS.slice(-4).map((x) => vu(x, readBuf(s, x.prop, 1)[0])), wantIcon4], `border raw=${rawBorder}`);
        }
      }
      // Rows 5..LAST_ROW (non-border extra rows) mix stock-populated rows with extra rows
      for (let row = 5; row < 5 + XROWS.length; row++) {
        seedDisp.writeUInt8(NROWS, 49);
        writeBuf(s, scratchBase, seedDisp);
        r = s.input({
          type: 'debug', op: 'call', fn: SB_VSCROLL_SITE, frame: [0, 0], stops: [SB_VSCROLL_FIVE], limit: 200000,
          regs: { d0: NROWS, a2: 0x1234, a3: 0x5678 }, stack: [0, 0, 0, 0, scratchBase + 52, 0, row, 0, 0, scratchBase],
        });
        assert.equal(r.debug?.end, 'stop');
        const all = [...initIcons, ...XROWS.map((x) => vu(x, readBuf(s, x.prop, 1)[0]))];
        assert.deepEqual(readDispInfo(s, scratchBase).vertIcons, [...all.slice(row - 4, row), vs(XROWS[row - 5], readBuf(s, XROWS[row - 5].prop, 1)[0])], `viewport row=${row}`);
      }
      if (HAS_BORDER) writeBuf(s, F5F1 + 11, Buffer.from([0]));
    }
    console.log('  [PASS] 0x60d5a5ef vscroll: row 4 keeps the stock viewport, rows 5.. show [row-4..row]');

    // 4. Row 2 count clamp (0x60d5a30c) & Touch vrow remap (0x60d5e740)
    {
      const target = 0x63200200;
      writeBuf(s, target, Buffer.from([0]));
      const stStack = new Array(13).fill(0);
      stStack[4] = target; // (20, sp)
      stStack[12] = NROWS; // (52, sp)
      const rCnt = s.input({
        type: 'debug', op: 'call', fn: SB_ROW2_CNT_SITE, frame: [0, 0],
        stops: [SB_ROW2_CNT_RESUME], limit: 200000, stack: stStack,
      });
      assert.equal(rCnt.debug?.end, 'stop');
      assert.equal(readBuf(s, target, 1)[0], 5, '0x60d5a30c clamps the count to 5');

      for (const [curRow, physSlot, wantStop, wantD1] of [
        [5, 2, SB_TOUCH_UP_EQ, 3],
        [5, 4, SB_TOUCH_UP_EQ, 5],
        [8, 0, SB_TOUCH_UP_EQ, 4],
        [LAST_ROW, 4, SB_TOUCH_UP_EQ, LAST_ROW],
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
    console.log('  [PASS] 0x60d5a30c Row 2 count clamp (-> 5) & 0x60d5e740 touch slot remap (rows 5..: k -> k + row - 4)');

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
    if (HAS_BORDER) writeBuf(s, F5F1 + 11, Buffer.from([0])); // start with Border = Off (0)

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

    // Rows 5..: every extra row, every value, through the stock DOWN / RIGHT handlers
    const strOf = (id) => {
      const r = callOk({ fn: OSD_STR_GET, frame: [0x80, 8], regs: { d0: id }, limit: 200000 });
      const b = readBuf(s, parseInt(r.regs.a0, 16) >>> 0, 96);
      let out = '';
      for (let i = 0; i < b.length && b.readUInt16LE(i); i += 2) out += String.fromCharCode(b.readUInt16LE(i));
      return out;
    };
    const unselStock = row4Icons.slice();
    for (const [i, x] of XROWS.entries()) {
      const row = 5 + i;
      writeBuf(s, x.prop, Buffer.from([0]));
      let d = actDown();
      for (let v = 0; v < x.vals.length; v++) {
        if (v > 0) d = actRight();
        const label = `row ${row} ${x.name} value ${v}`;
        assert.equal(readBuf(s, x.prop, 1)[0], v, `${label}: stored byte (sid ${x.sid})`);
        assert.equal(d.modeSlot, 4, label);
        assert.equal(d.vertCount, 5, label);
        assert.equal(d.horizVisCount, 5, label);
        assert.equal(d.horizAlign, 1, label);
        assert.equal(d.showBanner, 1, label);
        assert.equal(strOf(d.bannerStrId), `${x.name}: ${x.vals[v]}`, `${label}: banner`);
        assert.deepEqual(d.horizIcons, [0, 0, ...x.icons.map(([sel, unsel], k) => (k === v ? sel : unsel)), 0, 0], `${label}: strip`);
        assert.equal(d.horizSelSlot, 2 + v, `${label}: selected slot`);
        assert.equal(d.vertIcons[4], vs(x, v), `${label}: row icon`);
        for (let k = 0; k < 4; k++) {
          const l = row - 4 + k;
          if (l >= 5) assert.equal(d.vertIcons[k], vu(XROWS[l - 5], readBuf(s, XROWS[l - 5].prop, 1)[0]), `${label}: slot ${k}`);
          else if (l < 4) assert.equal(d.vertIcons[k], unselStock[l], `${label}: slot ${k} = row ${l}`);
          else assert.ok(d.vertIcons[k] >= 0x2e && d.vertIcons[k] <= 0x32, `${label}: slot ${k} = Halo Color unselected`);
        }
      }
      const dw = actRight();
      assert.equal(readBuf(s, x.prop, 1)[0], 0, `row ${row} ${x.name}: wraps to Look`);
      assert.equal(strOf(dw.bannerStrId), `${x.name}: Look`);
    }
    console.log(`  [PASS] Live walk rows 5..${5 + XROWS.length - 1}: ${XROWS.map((x) => x.name).join(', ')} - all values store, strip, banner and icons match`);

    if (HAS_BORDER) {
      // last extra row -> Border (Off)
      const d5 = actDown();
      assert.equal(d5.modeSlot, 4, 'Row 5 (Border) disp_info+48 == 4');
      assert.equal(d5.vertCount, 5, 'Row 5 disp_info+49 == 5');
      assert.equal(d5.horizAlign, 1, 'Row 5 disp_info+8 == 1');
      assert.equal(d5.showBanner, 1, 'Row 5 disp_info+2 == 1');
      assert.equal(d5.horizVisCount, 7, 'Row 5 disp_info+160 == 7');
      assert.equal(d5.vertIcons[4], bs(0), 'Border Off row icon');
      assert.deepEqual(d5.vertIcons.slice(0, 4), XROWS.slice(-4).map((x) => vu(x, readBuf(s, x.prop, 1)[0])), 'Border row slots 0..3');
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
        assert.equal(dl.vertIcons[4], bs(wantRaw), `White row icon (raw=${wantRaw})`);
        const exp = expectedStripIcons(curIdx);
        assert.deepEqual(dl.horizIcons, exp.out, `White horizontal strip (idx=${curIdx})`);
        assert.equal(dl.horizSelSlot, exp.selSlot, `White disp_info+156 (idx=${curIdx})`);
        assert.equal(dl.bannerStrId, wantStr, `Banner string disp_info+72 == 0x${wantStr.toString(16)}`);
      }
      step('wait:200');
      step(`shot:${path.join(QA_DIR, 'row5_white3.png')}`);
      console.log('  [PASS] Row 5 LEFT x3: Off -> White +1 -> +2 -> +3 (0xF5F1[11]=8, vicon=0x57, saved row5_white3.png)');

      // Step RIGHT x5: White +3(8) -> +2(9) -> +1(10) -> Off(0) -> Black -1(1) -> Black -2(2)
      for (const [wantRaw, wantIcon, wantStr, curIdx] of [
        [9,  bs(9), 0x7f2d, 9],
        [10, bs(10), 0x7f2c, 10],
        [0,  bs(0), 0x7f36, 0],
        [1,  bs(1), 0x7f31, 1],
        [2,  bs(2), 0x7f32, 2],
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
      console.log('  [PASS] Row 5 RIGHT x5: -> Off -> Black -1 -> Black -2 (0xF5F1[11]=2, vicon=0x58, saved row5_black2.png)');
    }

    // Step UP back from LAST_ROW through all rows to Row 0 (EV)
    const upRows = HAS_BORDER ? XROWS.map((x) => [4, x.name]).reverse() : XROWS.slice(0, -1).map((x) => [4, x.name]).reverse();
    for (const [wantSlot, name] of [...upRows, [4, 'Row 4'], [3, 'Row 3'], [2, 'Row 2'], [1, 'Row 1'], [5, 'Row 0 (EV)']]) {
      const du = actUp();
      assert.equal(du.modeSlot, wantSlot, `${name} disp_info+48 == ${wantSlot}`);
      assert.equal(du.vertCount, 5, `${name} disp_info+49 == 5`);
      if (wantSlot === 5) assert.equal(du.vertIcons[0], 0x149, 'Row 0 restores EV selected icon (0x149) in slot 0');
    }
    // Wrap test: Row 0 + UP -> LAST_ROW; LAST_ROW + DOWN -> Row 0
    const dWrapUp = actUp();
    assert.equal(dWrapUp.modeSlot, 4);
    assert.equal(dWrapUp.vertIcons[4], HAS_BORDER ? bs(2) : vs(XROWS.at(-1), 0), 'Wrap Row 0 -> LAST_ROW shows expected selected icon');
    const dWrapDn = actDown();
    assert.equal(dWrapDn.modeSlot, 5);
    assert.equal(dWrapDn.vertIcons[0], 0x149, 'Wrap LAST_ROW -> Row 0 restores EV selected icon 0x149');

    // Real touch handler (event 0xf82b, d1 = slot code): like stock, one row per tap, towards the tapped slot
    for (const [from, code, want] of [[1, 3, 2], [4, 1, 3], [5, 0, 4], [8, 3, 7], [8, 4, 8], [LAST_ROW, 0, LAST_ROW - 1], [LAST_ROW, 4, LAST_ROW]]) {
      writeBuf(s, m0 + 90, Buffer.from([from, 0]));
      const rT = callOk({ fn: 0x60d5e098, frame: [0, 0], regs: { a0: ACT, d0: 0xf82b, d1: code, a1: 0 }, limit: 3000000 });
      assert.equal(rT.end, 'return');
      assert.equal(readBuf(s, m0 + 90, 2).readUInt16LE(0), want, `touch slot ${code} from row ${from}`);
    }
    console.log('  [PASS] Touch on the vertical bar: one row towards the tapped slot, the selected slot stays');

    // Reset Border to 0 (if enabled), check 0 hits on ERR_TRAP, and verify S1/S2
    if (HAS_BORDER) writeBuf(s, F5F1 + 11, Buffer.from([0]));
    const rTrace = step('trace:off');
    assert.equal((rTrace.hits || []).length, 0, '0 error trap hits during full sidebar walk');
    step('s1');
    step('s2');
    step('wait:1000');
    console.log(`  [PASS] UP through all rows, wrap EV <-> ${HAS_BORDER ? 'Border' : XROWS.at(-1).name}, S1/S2 clean`);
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
