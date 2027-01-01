#!/usr/bin/env node
/**
 * om-emu verifier for #119: the ART submenu "Sharpness" row (feature_art_ux + feature_sharp_off).
 * All results emulator-only.
 *
 * Bytes:
 *   - sid 877 -> {0xF5F1, idx 10}; validator record 539 -> stock [0..4] list, count 5
 *   - group-8 state 0x18b (dropped Pin Hole III Add-Effect page) -> {0x18b, 5, 877, 0x19, 0x76, 0}
 *   - popup descriptor table relocated: lookup base/count immediates re-pointed; the copy equals the
 *     stock table with every in-place descriptor edit applied, plus descriptor 0x76
 * UI (LOOKS.BIN, ART 1 = slot 0 assigned):
 *   - Picture Mode -> ART 1 -> right: the submenu draws "Sharpness" (0x7f29) with value "Look" (0x7f10)
 *   - right on the row opens the popup (state 0x18b); each value Look/Off/Low/Med/Camera commits to
 *     sid 877, lands in 0xF5F1[10] (0x6250cc1d) and never touches 0xF5F1[5] (Pin Hole III Add Effect)
 *   - the capture site 0x602b6f86 then returns -5 / -5 / -3 / -1 / stock
 *   - Glow popup (page 412) still commits (relocated descriptor table)
 * Persistence is NOT checked: om-emu has no S-NVRAM for E140 (camera test item).
 *
 * E140_EDITS = edits.json of a build with feature_art_ux + feature_sharp_off.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const EDITS = process.env.E140_EDITS;
assert.ok(EDITS && fs.existsSync(EDITS), 'set E140_EDITS to a build with feature_art_ux + feature_sharp_off');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-sharpmenu-'));
const FIX = path.join(TMP, 'fixtures');
const CARD = path.join(TMP, 'card.bin');

const OSD_STR_GET = 0x60d0c550;
const F5F1 = 0x6250cc13;              // runtime 0xF5F1 data (25 B), om-emu registry
const SITE = 0x602b6f86;
const CALL = `call:0x${SITE.toString(16)}:d0=0x8119,d1=0,a0=0,stop=0x602b6f8d,frame=0x00/0`;
const NAV_ART1 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
const TO_SUBMENU = ['menu', 'ok', 'wait:300', 'right', 'wait:500'];   // after NAV_ART1: menu reopens on the Picture Mode row
const TO_SHARP_ROW = Array(8).fill('down');
const STR = { sharp: 0x7f29, look: 0x7f10, off: 0x7f11, low: 0x7f12, med: 0x7f13, camera: 0x7f2a };

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

// ---- bytes ----
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const byAddr = new Map(spec.edits.map((e) => [Number(e.addr), e]));
const need = (a, label) => { const e = byAddr.get(a); assert.ok(e, `${label}: no edit at 0x${a.toString(16)}`); return e; };
assert.equal(need(0x604d95c8, 'sid 877 entry').new, 'f1f50a00', 'sid 877 -> 0xF5F1 idx 10');
assert.equal(need(0x604d18f4, 'validator 539').new, 'a2db4c60000000000500', 'record 539 -> [0..4] x5');
const st = need(0x6117df84, 'state 0x18b');
assert.equal(st.expect, '8b01000004000000a90000003600000029000000' + '00000000', 'state 0x18b stock');
assert.equal(st.new, '8b01000005000000' + '6d030000' + '19000000' + '76000000' + '00000000', 'state 0x18b -> popup');
const baseImm = need(0x60e89904, 'popup base imm');
const tblAt = parseInt(Buffer.from(baseImm.new, 'hex').readUInt32LE(0));
const cnt = parseInt(need(0x60e89919, 'popup count imm').new, 16);
const extra = 1 + ['feature_border', 'feature_nf_look', 'feature_high_res'].filter((m) => spec.modules.includes(m)).length;   // #144 / #146 / High Res picker (0x79)
assert.equal(cnt, 115 + extra, 'popup table 115 + Sharpness (+ Border, Noise Filter, High Res)');
const tbl = Buffer.from(need(tblAt, 'relocated popup table').new, 'hex');
assert.equal(tbl.length, cnt * 24);
const last = tbl.subarray(115 * 24, 116 * 24);
assert.equal(last.readUInt32LE(0), 0x76, 'descriptor 0x76 appended');
assert.equal(last.readUInt32LE(8), 5, 'descriptor 0x76: 5 values');
console.log(`[PASS] bytes: sid 877 -> 0xF5F1[10], validator [0..4], state 0x18b -> popup 0x76, descriptor table @0x${tblAt.toString(16)} (${cnt})`);

// ---- fixtures ----
run('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIX]);
run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, path.join(FIX, 'valid_v4.bin'), 'EM10MOD/LOOKS.BIN']);

async function open() {
  return openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
}

function stepper(s) {
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  const strs = (t) => new Set((step(t).hits || []).map((h) => parseInt(h.regs.d0, 16) & 0xffff));
  return { step, strs };
}

let s = await open();
try {
  const { step, strs } = stepper(s);
  step('wait:1500');
  const inPlace = Buffer.from(step('read:0x611bd50c:2760').hex, 'hex');
  assert.ok(inPlace.equals(tbl.subarray(0, 2760)), 'relocated table = stock table with the in-place descriptor edits');
  assert.ok(Buffer.from(step(`read:0x${tblAt.toString(16)}:${tbl.length}`).hex, 'hex').equals(tbl), 'relocated table loaded');
  console.log('[PASS] relocated descriptor table matches the patched in-place table (115) + 0x76');
  for (const t of NAV_ART1) step(t);
  console.log('  picture mode sid 111 =', step('setting:111').setting.value);
  assert.equal(step('setting:877').setting.value, 0, 'fresh NVRAM: Sharpness = Look (0)');
  const sharpOf = () => parseInt(step(CALL).regs.d0, 16) | 0;
  const stock = parseInt(step('call:0x6005e96f:d0=0x8119,d1=0,a0=0').regs.d0, 16) | 0;
  assert.equal(sharpOf(), -5, 'Look -> -5');

  step(`trace:0x${OSD_STR_GET.toString(16)}`);
  for (const t of TO_SUBMENU) step(t);
  let seen = new Set();
  for (const t of TO_SHARP_ROW) seen = strs(t);
  assert.ok(seen.has(STR.sharp) && seen.has(STR.look), `submenu row: Sharpness / Look (${[...seen].map((x) => x.toString(16))})`);
  console.log('[PASS] ART submenu draws "Sharpness: Look" (8 rows down, page 2 with Glow)');

  // value index -> [label string, stored, capture sharpness]
  const cases = [[1, STR.off, -5], [2, STR.low, -3], [3, STR.med, -1], [4, STR.camera, stock], [0, STR.look, -5]];
  let cur = 0;
  for (const [v, sid, want] of cases) {
    const open = strs('right');
    assert.ok(open.has(STR.sharp), 'right on the row opens the Sharpness popup');
    step('wait:400');
    const moves = (v - cur + 5) % 5;
    let lab = new Set();
    for (let i = 0; i < moves; i++) lab = strs('down');
    if (moves) assert.ok(lab.has(sid), `popup cursor on value ${v} shows 0x${sid.toString(16)}`);
    step('ok'); step('wait:400');
    cur = v;
    assert.equal(step('setting:877').setting.value, v, `sid 877 = ${v}`);
    const raw = Buffer.from(step(`read:0x${F5F1.toString(16)}:25`).hex, 'hex');
    assert.equal(raw[10], v, `0xF5F1[10] = ${v}`);
    assert.equal(raw[5], 0, '0xF5F1[5] (Pin Hole III Add Effect) untouched');
    step('trace:off');
    for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
    assert.equal(sharpOf(), want, `value ${v}: capture Sharpness ${want}`);
    step(`trace:0x${OSD_STR_GET.toString(16)}`);
    for (const t of TO_SUBMENU) step(t);
    for (const t of TO_SHARP_ROW) seen = strs(t);
    assert.ok(seen.has(sid), `row reads back 0x${sid.toString(16)} for value ${v}`);
  }
  console.log(`[PASS] popup Look/Off/Low/Med/Camera -> sid 877 = 0xF5F1[10]; capture -5/-5/-3/-1/stock(${stock}); 0xF5F1[5] untouched`);

  // Glow popup (row 7) still commits through the relocated descriptor table
  step('up');
  strs('right'); step('wait:400'); step('down'); step('ok'); step('wait:400');
  assert.equal(step('setting:890').setting.value, 1, 'Glow popup still commits (Off)');
  console.log('[PASS] Glow popup still works');

  for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
  step('s1'); step('s2'); step('wait:1000');
  console.log('[PASS] S1/S2 after menu use');
} finally {
  s.close();
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log('verify_sharp_menu_emu: PASS (emulator-only)');
