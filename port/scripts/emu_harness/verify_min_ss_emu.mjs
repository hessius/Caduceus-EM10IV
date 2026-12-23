#!/usr/bin/env node
/**
 * om-emu verifier: feature_min_ss, Auto ISO "Lowest S/S Setting" (#101, emulator-only).
 *
 * Custom Menu D1 (Exp/ISO/BULB) gains a "Lowest S/S Setting" row under ISO-Auto Set; OK opens the
 * stock picker (group-8 state 0x1a6) on sid 1147. Encoding: stored 2048 (the E140 stock default) =
 * Auto, stored 0 = 1/250.
 *
 * Checks:
 *   1. Fresh NVRAM: 1146 = 0, 1147 = 2048; the AE builder block gives 0x7eee (AE unset = stock).
 *   2. The D1 page fetches string 3067 ("Lowest S/S Setting") for its new row.
 *   3. Picker: up x24 -> 1/250 slot, OK -> 1147 = 0, builder -> 2048 (1/250).
 *      Up x1 more -> 1/320 -> 1147 = 2133, builder -> 2133.
 *   4. MENU inside the picker leaves 1147 unchanged.
 *   5. Down to the bottom -> Auto -> 1147 = 2048, builder -> 0x7eee.
 *   6. S1/S2 still work afterwards (shooting screen reachable).
 *
 * E140_EDITS = edits.json of a build with feature_min_ss.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));

const EDITS = process.env.E140_EDITS || tp('caduceus_both_full_ux.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const OSD_STR_GET = 0x60d0c550;
const BLD = 0x60433f64;
const BLD_END = 0x60433f90;
const STR_LABEL = 3067;
const AUTO = 2048;
const UNSET = 0x7eee;

// Shooting screen -> Custom Menu -> D1 page (cursor on Exposure Shift).
const TO_D1 = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'right'];
// D1 row 3 = Lowest S/S Setting.
const TO_ROW = ['down', 'down'];

const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {} });
const st = (t) => { const r = s.step(t); assert.ok(r.ok, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
const setting = (id) => st(`setting:${id}`).setting.value;
function builder() {
  const r = s.input({ type: 'debug', op: 'call', fn: BLD, stops: [BLD_END], frame: [0x80, 8] });
  assert.ok(r.debug?.ok, `builder call failed: ${JSON.stringify(r.debug).slice(0, 300)}`);
  return parseInt(r.debug.regs.d0, 16) & 0xffff;
}
function pick(keys) {
  for (const t of ['ok', 'wait:300', ...keys, 'ok', 'wait:300']) st(t);
}

try {
  st('wait:3000');
  assert.equal(setting(1146), 0, 'fresh NVRAM: 1146 = 0');
  assert.equal(setting(1147), AUTO, 'fresh NVRAM: 1147 = 2048 (E140 stock default)');
  assert.equal(builder(), UNSET, 'stored 2048 -> AE unset (Auto = stock)');
  console.log('[PASS] fresh NVRAM reads Auto; AE builder gives 0x7eee (stock limit)');

  st(`trace:${OSD_STR_GET}`);
  const ids = new Set();
  for (const t of TO_D1) for (const h of st(t).hits || []) ids.add(parseInt(h.regs.d0, 16) & 0xffff);
  st('trace:off');
  assert.ok(ids.has(STR_LABEL), 'D1 page must fetch string 3067 for the Lowest S/S row');
  for (const t of TO_ROW) st(t);
  console.log('[PASS] D1 page draws the "Lowest S/S Setting" row');

  pick(Array(24).fill('up'));
  assert.equal(setting(1147), 0, 'picker slot 24 (1/250) stores 0');
  assert.equal(builder(), 2048, 'stored 0 -> Tv 2048 (1/250)');
  pick(['up']);
  assert.equal(setting(1147), 2133, 'picker slot 25 stores 2133 (1/320)');
  assert.equal(builder(), 2133, 'stored 2133 -> Tv 2133');
  console.log('[PASS] picker commits 1/250 (stored 0 -> 2048) and 1/320 (2133)');

  for (const t of ['ok', 'wait:300', 'up', 'up', 'menu', 'wait:300']) st(t);
  assert.equal(setting(1147), 2133, 'MENU in the picker keeps the value');
  console.log('[PASS] MENU leaves the picker without committing');

  pick(Array(30).fill('down'));
  assert.equal(setting(1147), AUTO, 'bottom of the picker = Auto = 2048');
  assert.equal(builder(), UNSET, 'Auto -> 0x7eee');
  assert.equal(setting(1146), 0, '1146 never written');
  console.log('[PASS] back to Auto -> stock AE limit; 1146 untouched');

  for (let i = 0; i < 4; i++) {
    if (st('menu').gui.includes('CA_REQ_DISP')) break;
  }
  st('s1');
  st('s2');
  st('wait:1500');
  console.log('[PASS] S1/S2 after menu use');
} finally {
  s.close();
}
console.log('verify_min_ss_emu: PASS (emulator-only)');
