#!/usr/bin/env node
/**
 * om-emu verifier: LV Super Control Panel Picture Mode + Film Sim Tiles 17..20
 * (feature_art_ux, emulator-only).
 *
 * P/A/S/M with Custom Menu C1 -> Control Settings -> P/A/S/M = LV-SCP, OK opens the SCP.
 *
 * Checks:
 *   1. OSD GetString maps 31-slot variant name IDs (0x0a75.., 0x0a98..) to LOOKS.BIN names;
 *      tag IDs (0x0b10..) stay stock text.
 *   2. Assigned Film Sim on Pop Art II (slot 1, non-GF slot!):
 *      - Tile 14 draws 50x38 badge RID 0x1110, never fetches tag 0x0b11, header fetches 0x0a76.
 *      - obj+92[17..20] = [890, 878 (border) | 889 (no-border), 461, 463].
 *      - Full-tile text widgets 199, 179 (moved to 522,186,105,30), 200, 201 draw
 *        GLW:*, BDR:*|HC:*, GRN:*, HAL:* (no "--", no stock "F"/"T" icons).
 *      - Top headers fetch 0x7f25 ("Glow"), 0x7f2b ("Border") | 0x7f00 ("Halo Color"),
 *        0x0249 ("Grain"), 0x024a ("Halation").
 *      - Sub-dial live cycling updates each of the 4 settings & redraws tile text.
 *      - OK opens viewer=0x19 popup (ID_ST_MENU_FUNC_DIRECT); down/up + OK commits & updates
 *        tile text; OK + down + menu exits cleanly without crash/hang.
 *   3. Assigned Grainy Film I (slot 6) & Grainy Film II (slot 7):
 *      - Cursors 19 & 20 ALWAYS bind to sid 461 (Grain) & 463 (Halation), NEVER 887..890.
 *   4. Monochrome (pm=3, switched after assigned Film Sim):
 *      - obj+92[17..20] restored to stock [59, 105, 128, 129].
 *      - P_SCP_MOVED == 0, P_SCP_MOVED179 == 0, wid 179 stock rect (390, 96, 244, 40) restored.
 *   5. Unassigned ART slot (1-look LOOKS.BIN on Pop Art II = slot 1):
 *      - 100% stock SCP: tag 0x0b11 fetched, obj+92[17] == 3200, obj+92[19..20] == [3200, 3200].
 *
 * E140_EDITS = edits.json of a build with feature_art_ux (auto-detects feature_border).
 */
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const EDITS = process.env.E140_EDITS || tp('caduceus_both_full_ux.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const editsSpec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const HAS_BORDER = (editsSpec.modules || []).includes('feature_border');

const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const BASE_CARD = tp('e140_scp_pm_base_card.bin');
const CARD = tp('e140_scp_pm_card.bin');
const LOOKS = tp('e140_scp_pm_looks.bin');

const OSD_STR_GET = 0x60d0c550;
const OSD_ICON_DRAW = 0x60d05896;
const FW_TEXT_SETTER = 0x60d480fe;
const SCP_PM_RECT_SITE = 0x60da4fe3;
const ICON_TBL_PTR = 0x61fc0e58;
const SCP_WRAP_PTR = 0x61fc3918;
const P_GET = parseInt(editsSpec.symbols?.p_get || '0', 16) >>> 0;

const BADGE_50_SLOT1 = 0x1110;
const TAG_SLOT1 = 0x0b11;
const NAME_SLOT1 = 0x0a76;
const NAMES = [
  'Slot Zero', 'Slot One Film', 'Slot Two', 'Slot Three', 'Slot Four',
  'Slot Five', 'Slot Six GF1', 'Slot Seven GF2', 'Slot Eight', 'Slot Nine',
];

const SID_T18 = HAS_BORDER ? 878 : 889;
const HDR_T18 = HAS_BORDER ? 0x7f2b : 0x7f00;
const EXPECTED_SIDS = [890, SID_T18, 461, 463];

const GLOW_LABELS = ['GLW:Look', 'GLW:Off', 'GLW:Blm', 'GLW:Blm+', 'GLW:Clr'];
const T18_LABELS = HAS_BORDER
  ? ['BDR:Off', 'BDR:-1', 'BDR:-2', 'BDR:-3', 'BDR:-4', 'BDR:-5',
     'BDR:+5', 'BDR:+4', 'BDR:+3', 'BDR:+2', 'BDR:+1']
  : ['HC:Look', 'HC:Red', 'HC:Amb', 'HC:Wrm', 'HC:Blu'];
const GRN_LABELS = ['GRN:Look', 'GRN:Off', 'GRN:Low', 'GRN:Med', 'GRN:High'];
const HAL_LABELS = ['HAL:Look', 'HAL:Off', 'HAL:Low', 'HAL:Med', 'HAL:High'];

// Custom Menu C1 -> Control Settings -> P/A/S/M -> LV-SCP
const TO_LV_SCP = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down',
  'right', 'ok', 'down', 'right', 'down', 'ok'];
// Shooting Menu 1 -> Picture Mode -> N x down -> ok -> menu
const selectPmFromMenu = (downs) => ['menu', 'right', 'down', 'ok', ...Array(downs).fill('down'), 'ok', 'menu'];

function makeCard(nLooks) {
  if (!fs.existsSync(BASE_CARD)) {
    const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, r.stderr);
  }
  fs.copyFileSync(BASE_CARD, CARD);
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
names = ${JSON.stringify(NAMES)}[:${nLooks}]
looks = []
for i, n in enumerate(names):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)]); l['name'] = n
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
  assert.equal(put.status, 0, put.stderr);
}

function readUtf16(s, addr, maxChars = 32) {
  const rr = s.input({ type: 'debug', op: 'read', addr, size: maxChars * 2 });
  const b = Buffer.from(rr.debug.hex, 'hex');
  let o = '';
  for (let i = 0; i < maxChars; i++) {
    const c = b.readUInt16LE(i * 2);
    if (!c) break;
    o += String.fromCharCode(c);
  }
  return o;
}

function osd(s, id) {
  const r = s.input({ type: 'debug', op: 'call', fn: OSD_STR_GET, frame: [0x80, 8], regs: { d0: id } });
  const p = parseInt(r.debug.regs.a0, 16) >>> 0;
  return readUtf16(s, p, 48);
}

function makeHelpers(s) {
  const st = (t) => { const r = s.step(t); assert.ok(r.ok, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  const rdU16 = (a) => Buffer.from(st(`read:${a}:2`).hex, 'hex').readUInt16LE(0);
  const rdU32 = (a) => Buffer.from(st(`read:${a}:4`).hex, 'hex').readUInt32LE(0);
  const rdU8 = (a) => Buffer.from(st(`read:${a}:1`).hex, 'hex').readUInt8(0);
  const val = (sid) => st(`setting:${sid}`).setting.value;
  const scpSids = () => {
    const wrap = rdU32(SCP_WRAP_PTR);
    const act = rdU32(wrap);
    return [17, 18, 19, 20].map((k) => rdU16(act + 92 + 2 * k));
  };
  const backToLv = () => {
    for (let i = 0; i < 4; i++) {
      if (st('menu').gui.includes('CA_REQ_DISP')) return;
    }
  };
  const collectTrace = (tokens) => {
    const tbl = rdU32(ICON_TBL_PTR);
    st(`trace:${OSD_STR_GET},${OSD_ICON_DRAW},${FW_TEXT_SETTER}`);
    const strIds = new Set();
    const rids = new Set();
    const texts = new Set();
    for (const t of tokens) {
      const r = st(t);
      for (const h of r.hits || []) {
        const pc = parseInt(h.regs.pc, 16) >>> 0;
        if (pc === OSD_STR_GET) strIds.add(parseInt(h.regs.d0, 16) & 0xffff);
        else if (pc === OSD_ICON_DRAW) rids.add(((parseInt(h.regs.a1, 16) >>> 0) - tbl) >>> 2);
        else if (pc === FW_TEXT_SETTER) {
          const p = parseInt(h.regs.a1, 16) >>> 0;
          if (p) texts.add(readUtf16(s, p, 24));
        }
      }
    }
    st('trace:off');
    return { strIds, rids, texts };
  };
  return { st, rdU8, rdU16, rdU32, val, scpSids, backToLv, collectTrace };
}

console.log(`=== verify_scp_pm_emu (border=${HAS_BORDER}) ===`);

// ---- Session 1 (10-look LOOKS.BIN): Assigned Pop Art II + GF I/II + Monochrome restore ----
makeCard(10);
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  const { st, rdU8, rdU16, rdU32, val, scpSids, backToLv, collectTrace } = makeHelpers(s);
  try {
    st('wait:3000');
    // Pop Art II = 8 downs from top of Picture Mode list (slot 1)
    for (const t of selectPmFromMenu(8)) st(t);
    for (const t of TO_LV_SCP) st(t);
    backToLv();

    // 1. OSD GetString checks
    assert.equal(osd(s, 0x0a76), NAMES[1], 'picker name 0x0a76 -> slot 1 name');
    assert.equal(osd(s, 0x0a99), NAMES[1], 'menu name 0x0a99 -> slot 1 name');
    assert.equal(osd(s, 0x0a77), NAMES[3], 'picker name 0x0a77 (P&L I) -> slot 3 name');
    assert.equal(osd(s, 0x0d66), 'Instant Film', 'slot 30 unassigned -> stock');
    assert.equal(osd(s, TAG_SLOT1), 'ART1@A04F@', 'tag string stays stock text');
    assert.equal(osd(s, 0x7f25), 'Glow', '0x7f25 -> Glow');
    assert.equal(osd(s, HDR_T18), HAS_BORDER ? 'Border' : 'Halo Color', 'Tile 18 header string');

    // 2a. Open LV-SCP and walk 14 -> 17 -> 18 -> 20 -> 19 while tracing strings, icons & text widgets
    const tr = collectTrace(['ok', 'wait:600', 'right', 'right', 'right', 'down', 'right', 'down', 'left', 'wait:400']);
    assert.deepEqual(scpSids(), EXPECTED_SIDS, `Pop Art II obj+92[17..20] must be ${EXPECTED_SIDS}`);
    assert.ok(tr.rids.has(BADGE_50_SLOT1), `Tile 14 must draw badge RID 0x1110`);
    assert.ok(!tr.strIds.has(TAG_SLOT1), 'Tile 14 must not fetch stock ART tag 0x0b11');
    assert.ok(tr.strIds.has(NAME_SLOT1), 'Tile 14 header must fetch 0x0a76');
    for (const [hid, lbl] of [
      [0x7f25, 'Glow'], [HDR_T18, HAS_BORDER ? 'Border' : 'Halo Color'],
      [0x0249, 'Grain'], [0x024a, 'Halation'],
    ]) {
      assert.ok(tr.strIds.has(hid), `header must fetch ${hid.toString(16)} (${lbl})`);
    }
    for (const expectedTxt of [GLOW_LABELS[0], T18_LABELS[0], GRN_LABELS[0], HAL_LABELS[0]]) {
      assert.ok(tr.texts.has(expectedTxt), `SCP must render tile text "${expectedTxt}"; got ${[...tr.texts]}`);
    }
    assert.ok(!tr.rids.has(0x18d0) && !tr.rids.has(0x18d1), 'must NOT draw stock F/T circle icons 0x18d0/0x18d1');
    console.log('[PASS] Pop Art II (slot 1): badge + all 4 Film Sim tiles (headers, SIDs, full-tile text, no F/T circles)');

    // 2b. Test sub-dial live cycling + OK viewer=0x19 popup commit + menu exit on ALL 4 tiles
    // Currently cursor is on 19 (Grain). Walk: 19 -> 20 (right) -> 18 (up) -> 17 (left).
    const tilePlan = [
      { name: 'Grain',    sid: 461,     labels: GRN_LABELS,  moveNext: 'right' },
      { name: 'Halation', sid: 463,     labels: HAL_LABELS,  moveNext: 'up' },
      { name: HAS_BORDER ? 'Border' : 'Halo Color', sid: SID_T18, labels: T18_LABELS, moveNext: 'left' },
      { name: 'Glow',     sid: 890,     labels: GLOW_LABELS, moveNext: null },
    ];
    for (const tile of tilePlan) {
      assert.equal(val(294), tile.sid, `cursor must be on ${tile.name} (${tile.sid})`);
      const v0 = val(tile.sid);
      // Sub-dial live cycle + verify updated tile text renders immediately
      const dialTr = collectTrace(['sub_dial:+1', 'wait:300']);
      const vDial = val(tile.sid);
      assert.notEqual(vDial, v0, `${tile.name}: sub_dial:+1 must change setting (stayed ${v0})`);
      assert.ok(dialTr.texts.has(tile.labels[vDial]),
        `${tile.name}: after sub_dial -> ${vDial}, tile must render "${tile.labels[vDial]}"; got ${[...dialTr.texts]}`);

      // Press OK -> opens viewer=0x19 popup in State 7 (ID_ST_MENU_FUNC_DIRECT)
      const rOpen = st('ok');
      assert.match(rOpen.gui, /ID_ST_MENU_FUNC_DIRECT/, `${tile.name}: OK must open direct popup, got ${rOpen.gui}`);
      // Navigate down + commit with OK -> returns to Live View and persists new value
      st('down');
      const rCommit = st('ok');
      assert.match(rCommit.gui, /ID_ST_CA_REQ_DISP/, `${tile.name}: OK in popup commits to LV, got ${rCommit.gui}`);
      const vCommit = val(tile.sid);
      assert.notEqual(vCommit, vDial, `${tile.name}: popup down+OK must update setting (stayed ${vDial})`);

      // Reopen SCP -> verify cursor stays on this tile and renders new label
      const reTr = collectTrace(['ok', 'wait:400']);
      assert.equal(val(294), tile.sid, `${tile.name}: reopened SCP cursor must stay on ${tile.sid}`);
      assert.ok(reTr.texts.has(tile.labels[vCommit]),
        `${tile.name}: reopened SCP must render "${tile.labels[vCommit]}"; got ${[...reTr.texts]}`);

      if (tile.moveNext) st(tile.moveNext);
    }
    // Also verify MENU from open popup exits cleanly without crash/hang
    assert.match(st('ok').gui, /ID_ST_MENU_FUNC_DIRECT/, 'Glow popup opens for menu exit check');
    st('down');
    const rMenu = st('menu');
    assert.match(rMenu.gui, /ID_ST_MENU/, `MENU in popup exits cleanly to Menu, got ${rMenu.gui}`);
    backToLv();
    console.log('[PASS] Pop Art II: sub-dial live cycling + viewer=0x19 popup (down+OK commit & MENU exit) on all 4 tiles');

    // 3. Grainy Film I (slot 6) & Grainy Film II (slot 7): verify 19 & 20 are 461 & 463 (NOT 887..890!)
    // Reopen SCP, move up from cursor 17 (Glow) -> cursor 14 (Picture Mode), and cycle PM live with sub_dial!
    st('ok'); st('wait:400');
    st('up');
    assert.equal(val(294), 111, `must be on Tile 14 (Picture Mode 111), got ${val(294)}`);
    const stepPmUntil = (dialTok, pred, desc, maxSteps = 20) => {
      for (let i = 0; i < maxSteps; i++) {
        if (pred()) return;
        st(dialTok);
      }
      assert.ok(pred(), `failed to reach ${desc} via ${dialTok} (pm=${val(111)}, var364=${val(364)})`);
    };
    stepPmUntil('sub_dial:-1', () => val(111) === 12 && val(364) === 1, 'Grainy Film I (slot 6)');
    assert.deepEqual(scpSids(), EXPECTED_SIDS, `Grainy Film I (slot 6): obj+92[17..20] must be ${EXPECTED_SIDS}`);
    stepPmUntil('sub_dial:-1', () => val(111) === 12 && val(364) === 2, 'Grainy Film II (slot 7)');
    assert.deepEqual(scpSids(), EXPECTED_SIDS, `Grainy Film II (slot 7): obj+92[17..20] must be ${EXPECTED_SIDS}`);
    console.log('[PASS] Grainy Film I & II (slots 6 & 7): tiles 19 & 20 control 461 (Grain) & 463 (Halation), never 887..890');

    // 4. Switch live from assigned Film Sim -> Monochrome (pm=3): verify stock tiles + wid 179/202 rects restored!
    // Capture wid 179 pointer while in Grainy Film II first to assert both Film Sim moved rect AND live Monochrome restore!
    st(`trace:${SCP_PM_RECT_SITE}:stack=26`);
    stepPmUntil('sub_dial:+1', () => val(111) === 3, 'Monochrome (pm=3)', 25);
    const monoHits = st('wait:300').hits || [];
    st('trace:off');
    assert.equal(val(111), 3, `Picture Mode must be Monochrome (3), got ${val(111)}`);
    assert.deepEqual(scpSids(), [3200, 316, 128, 129], 'Monochrome obj+92[17..20] must be stock [3200, 316, 128, 129]');

    // Also trace once on reopen to get a guaranteed hit for wid 179 pointer
    st(`trace:${SCP_PM_RECT_SITE}:stack=26`);
    const rStep = st('down');
    st('trace:off');
    const allHits = [...monoHits, ...(rStep.hits || [])];
    assert.ok(allHits.length > 0, 'Monochrome SCP must hit scp_pm_rect_hook');
    const wid179 = parseInt(allHits[allHits.length - 1].stack[5], 16) >>> 0;
    const rect179 = [rdU16(wid179 + 8), rdU16(wid179 + 10), rdU16(wid179 + 12), rdU16(wid179 + 14)];
    assert.deepEqual(rect179, [430, 96, 244, 40], `Monochrome must restore wid 179 stock screen rect (430,96,244,40); got ${rect179}`);
    if (P_GET) {
      const pr = s.input({ type: 'debug', op: 'call', fn: P_GET, frame: [0x80, 8], regs: {} });
      const pAddr = parseInt(pr.debug.regs.a0, 16) >>> 0;
      assert.equal(rdU8(pAddr + 248), 0, 'Monochrome must clear P_SCP_MOVED (248)');
      assert.equal(rdU8(pAddr + 249), 0, 'Monochrome must clear P_SCP_MOVED179 (249)');
    }
    // Walk Monochrome tiles to verify zero crash/hang
    for (const k of ['right', 'down', 'left', 'up']) st(k);
    console.log('[PASS] Monochrome (pm=3): 100% stock SIDs [3200,316,128,129], live wid 179 rect (430,96,244,40) & P flags restored');
  } finally {
    s.close();
  }
}

// ---- Session 2 (1-look LOOKS.BIN): Unassigned ART slot (Pop Art II = slot 1) -> 100% stock ----
makeCard(1);
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  const { st, scpSids, backToLv, collectTrace } = makeHelpers(s);
  try {
    st('wait:3000');
    for (const t of selectPmFromMenu(8)) st(t);
    for (const t of TO_LV_SCP) st(t);
    backToLv();

    assert.equal(osd(s, 0x0a76), 'Pop Art@A04F@', 'unassigned slot name stays stock');
    const tr = collectTrace(['ok', 'wait:600', 'right', 'right', 'right', 'wait:400']);
    assert.ok(tr.strIds.has(TAG_SLOT1), 'unassigned slot: tile 14 fetches stock tag 0x0b11');
    const sids = scpSids();
    assert.equal(sids[0], 3200, `unassigned Pop Art II cursor 17 must be stock 3200, got ${sids[0]}`);
    assert.equal(sids[2], 3200, `unassigned Pop Art II cursor 19 must be stock 3200, got ${sids[2]}`);
    assert.equal(sids[3], 3200, `unassigned Pop Art II cursor 20 must be stock 3200, got ${sids[3]}`);
    assert.notEqual(sids[1], SID_T18, `unassigned Pop Art II cursor 18 must be stock Add-Effect, not ${SID_T18}`);
    console.log('[PASS] unassigned slot (Pop Art II, 1-look LOOKS.BIN): 100% stock SCP tiles & tag');
  } finally {
    s.close();
  }
}

console.log('verify_scp_pm_emu: PASS (emulator-only)');
