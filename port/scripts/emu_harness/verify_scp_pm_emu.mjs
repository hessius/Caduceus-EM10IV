#!/usr/bin/env node
/**
 * om-emu verifier: LV Super Control Panel Picture Mode tile (feature_art_ux, emulator-only).
 *
 * P/A/S/M with Custom Menu C1 -> Control Settings -> P/A/S/M = LV-SCP, OK opens the SCP.
 * For an ART picture mode the stock tile shows a text tag ("ART1 II", str 0x0b10..) and,
 * with the cursor on it, the header shows the stock filter name (str 0x0a75..).
 *
 * Checks:
 *   1. OSD GetString maps the 31-slot variant name IDs (picker 0x0a75.., menu 0x0a98..)
 *      to the slot's LOOKS.BIN name; the tag IDs (0x0b10..) stay stock text.
 *   2. Assigned slot (Pop Art II = slot 1): the tile draws the 50x38 slot badge
 *      (RID 0x1110 via osd_icon_draw) and never fetches the tag string 0x0b11;
 *      the header fetches 0x0a76 (-> look name).
 *   3. Unassigned slot (LOOKS.BIN with 1 look): the tile fetches the stock tag 0x0b11
 *      (100% stock text).
 *
 * E140_EDITS = edits.json of a build with feature_art_ux.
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
const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const BASE_CARD = tp('e140_scp_pm_base_card.bin');
const CARD = tp('e140_scp_pm_card.bin');
const LOOKS = tp('e140_scp_pm_looks.bin');

const OSD_STR_GET = 0x60d0c550;
const OSD_ICON_DRAW = 0x60d05896;
const ICON_TBL_PTR = 0x61fc0e58;
const BADGE_50_SLOT1 = 0x1110;
const TAG_SLOT1 = 0x0b11;
const NAME_SLOT1 = 0x0a76;
const NAMES = ['Slot Zero', 'Slot One Film', 'Slot Two', 'Slot Three', 'Slot Four'];

// Custom Menu C1 -> Control Settings -> P/A/S/M -> LV-SCP (fresh E140 NVRAM, menu cursor
// left on Shooting Menu 1 -> Picture Mode by the step before).
const TO_LV_SCP = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down',
  'right', 'ok', 'down', 'right', 'down', 'ok'];
// Shooting Menu 1 -> Picture Mode -> 8 x down = Pop Art II (slot 1) -> set.
const TO_POP_ART_II = ['menu', 'right', 'down', 'ok', ...Array(8).fill('down'), 'ok', 'menu'];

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

function osd(s, id) {
  const r = s.input({ type: 'debug', op: 'call', fn: OSD_STR_GET, frame: [0x80, 8], regs: { d0: id } });
  const p = parseInt(r.debug.regs.a0, 16) >>> 0;
  const rr = s.input({ type: 'debug', op: 'read', addr: p, size: 96 });
  const b = Buffer.from(rr.debug.hex, 'hex');
  let o = '';
  for (let i = 0; i < 48; i++) { const c = b.readUInt16LE(i * 2); if (!c) break; o += String.fromCharCode(c); }
  return o;
}

async function scpSession(nLooks, fn) {
  makeCard(nLooks);
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  const st = (t) => { const r = s.step(t); assert.ok(r.ok, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  try {
    st('wait:3000');
    for (const t of TO_POP_ART_II) st(t);
    for (const t of TO_LV_SCP) st(t);
    for (let i = 0; i < 3; i++) {                 // back to the shooting screen
      if (st('menu').gui.includes('CA_REQ_DISP')) break;
    }
    const tbl = Buffer.from(st(`read:${ICON_TBL_PTR}:4`).hex, 'hex').readUInt32LE(0);
    st(`trace:${OSD_STR_GET},${OSD_ICON_DRAW}`);
    const hits = [];
    const opened = st('ok');
    assert.match(opened.gui, /ID_ST_MENU_DTL_SCP/, `OK must open the LV SCP, got ${opened.gui}`);
    hits.push(...(opened.hits || []));
    for (const t of ['wait:800', 'right', 'right', 'right', 'wait:800']) hits.push(...(st(t).hits || []));
    const strIds = new Set(), rids = new Set();
    for (const h of hits) {
      const pc = parseInt(h.regs.pc, 16) >>> 0;
      if (pc === OSD_STR_GET) strIds.add(parseInt(h.regs.d0, 16) & 0xffff);
      if (pc === OSD_ICON_DRAW) rids.add(((parseInt(h.regs.a1, 16) >>> 0) - tbl) >>> 2);
    }
    await fn(s, strIds, rids);
  } finally {
    s.close();
  }
}

// 1 + 2: assigned slot -> badge + look-name header
await scpSession(5, (s, strIds, rids) => {
  assert.equal(osd(s, 0x0a76), NAMES[1], 'picker name 0x0a76 -> slot 1 name');
  assert.equal(osd(s, 0x0a99), NAMES[1], 'menu name 0x0a99 -> slot 1 name');
  assert.equal(osd(s, 0x0a77), NAMES[3], 'picker name 0x0a77 (P&L I) -> slot 3 name');
  assert.equal(osd(s, 0x0d66), 'Instant Film', 'slot 30 unassigned -> stock');
  assert.equal(osd(s, TAG_SLOT1), 'ART1@A04F@', 'tag string stays stock text');
  assert.ok(rids.has(BADGE_50_SLOT1), `tile must draw badge RID 0x1110; drew ${[...rids].map((r) => r.toString(16))}`);
  assert.ok(!strIds.has(TAG_SLOT1), 'tile must not fetch the ART tag string 0x0b11');
  assert.ok(strIds.has(NAME_SLOT1), 'header must fetch 0x0a76');
  console.log('[PASS] assigned slot: 50x38 badge on the SCP Picture Mode tile + look-name header');
});

// 3: unassigned slot -> stock tag text, no badge
await scpSession(1, (s, strIds, rids) => {
  assert.equal(osd(s, 0x0a76), 'Pop Art@A04F@', 'unassigned slot name stays stock');
  // (RID 0x1110 is also the stock Live View ART icon, so its draw alone proves nothing here.)
  assert.ok(strIds.has(TAG_SLOT1), 'unassigned slot: tile fetches stock tag 0x0b11');
  console.log('[PASS] unassigned slot: stock "ART1 II" tag');
});
console.log('verify_scp_pm_emu: PASS (emulator-only)');
