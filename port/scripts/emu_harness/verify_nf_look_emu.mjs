#!/usr/bin/env node
/**
 * om-emu verifier for #146 feature_nf_look (build flag --nf-look): per-look Noise Filter + the ART submenu row.
 * All results emulator-only.
 *
 * om-emu does not run the still-capture pipeline, so the hook is driven by direct execution after a real boot:
 * `call:` the patched site 0x602b7141 (stock context d0 = 0x9719, d1 = 0, a0 = 0), stop at the resume 0x602b7148.
 * Path: site -> section gate -> nf_get -> stock getter + resolve_look -> resume.
 *   Bytes: sid 879 -> {0xF5F1, 12}, validator 546 -> [0..4], state 0x18d -> popup label 0x78, hook site -> gate -> stub.
 *   Matrix (ART 1 + LOOKS.BIN, look 0 NR byte g = 0/1/2/6/7): row Look/Off/Low/Std/Camera -> d0 (camera-wide NF set to High
 *     so "stock" is distinguishable): Look: g1 -1, g2 -2, g6 0, g0/g7 stock; Off -2; Low -1; Std 0; Camera stock.
 *   Stock paths: non-ART boot mode, ART 1 without LOOKS.BIN, Color Creator look: stock for every row value.
 *   UI: ART submenu row "Noise Filter" (0x7ff0) / Look (0x7f10); the popup commits Look/Off/Low/Std/Camera to sid 879 =
 *     0xF5F1[12] and never touches [10] (Sharpness) / [11] (Border); S1/S2 after menu use.
 * E140_EDITS = edits.json of a build with feature_nf_look (default: dev build of caduceus_both_full_ux_nf_look).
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-nf-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'nf_look.json');
const BASE_CARD = path.join(TMP, 'card.bin');
const FIX = path.join(TMP, 'fixtures');

const SITE = 0x602b7141;
const RESUME = 0x602b7148;
const STUB = 0x6122af00;
const F5F1 = 0x6250cc13;              // runtime 0xF5F1 data (25 B), om-emu registry
const OSD_STR_GET = 0x60d0c550;
const NAV_ART1 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
const NAV_CC_HUE0 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu', 'SET:617=0'];
const TO_SUBMENU = ['menu', 'ok', 'wait:300', 'right', 'wait:500'];
const STR = { nf: 0x7ff0, look: 0x7f10, off: 0x7f11, low: 0x7f12, std: 0x7ff1, camera: 0x7f2a };
const CALL = `call:0x${SITE.toString(16)}:d0=0x9719,d1=0,a0=0,stop=0x${RESUME.toString(16)},frame=0x00/0`;
const hex = (n) => `0x${n.toString(16)}`;

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

if (!process.env.E140_EDITS) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_nf_look'], version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(EDITS)}, 'w'))
`]);
run('python3', ['-c', `
import sys, copy
sys.path.insert(0, 'port/scripts/emu_harness')
import make_looks_bin as m
for g in (0, 1, 2, 6, 7):
    looks = copy.deepcopy(m.DIAGNOSTIC_LOOKS)
    for l in looks: l['grain'] = 0
    looks[0]['grain'] = min(g, 6)
    blob = bytearray(m.build_looks_bin(looks, force_v4=True))
    if g == 7:  # out-of-range NR byte (> 6) -> Camera: patch the record and re-CRC (header +16, over [0..16] + [20..64+64n])
        import zlib, struct
        blob[64 + 24] = 7
        n = struct.unpack_from('<H', blob, 24)[0]
        v3 = blob[:64 + 64 * n]
        struct.pack_into('<I', blob, 16, zlib.crc32(bytes(v3[:16]) + bytes(v3[20:])) & 0xFFFFFFFF)
    import pathlib
    pathlib.Path(${JSON.stringify(FIX)}).mkdir(parents=True, exist_ok=True)
    pathlib.Path(${JSON.stringify(FIX)}, f'nr{g}.bin').write_bytes(bytes(blob))
`]);
run('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force']);

// ---- bytes ----
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const byAddr = new Map(spec.edits.map((e) => [Number(e.addr), e]));
const need = (a, label) => { const e = byAddr.get(a); assert.ok(e, `${label}: no edit at 0x${a.toString(16)}`); return e; };
assert.equal(need(0x604d95d0, 'sid 879 entry').new, 'f1f50c00', 'sid 879 -> 0xF5F1 idx 12');
assert.equal(need(0x604d1980, 'validator 546').new, 'a2db4c60000000000500', 'record 546 -> [0..4] x5');
const stt = need(0x6117dfb4, 'state 0x18d');
assert.equal(stt.new, '8d01000005000000' + '6f030000' + '19000000' + '78000000' + '00000000', 'state 0x18d -> popup');
const site = need(SITE, 'hook site');
assert.equal(site.expect, 'dd2e78daffc00c', 'site stock bytes');
const gate = Number(site.why.match(/section gate (0x[0-9a-f]+)/)[1]);
assert.ok(byAddr.get(gate)?.new.startsWith('fe0271e472a201'), 'section gate missing');
assert.ok(byAddr.get(STUB), 'nf_get stub missing');
console.log(`[PASS] bytes: sid 879 -> 0xF5F1[12], validator [0..4], state 0x18d -> popup 0x78, site ${hex(SITE)} -> gate ${hex(gate)} -> nf_get ${hex(STUB)}`);

async function openS(name, { looks, edits = EDITS }) {
  const card = path.join(TMP, `${name}.bin`);
  fs.copyFileSync(BASE_CARD, card);
  return openSession({
    model: 'E140', patch: [edits], card,
    cardPut: looks != null ? [`EM10MOD\\LOOKS.BIN=${path.join(FIX, `nr${looks}.bin`)}`] : [],
    cardGet: [], say: () => {},
  });
}
const mk = (s) => {
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  const strs = (t) => new Set((step(t).hits || []).map((h) => parseInt(h.regs.d0, 16) & 0xffff));
  return { step, strs };
};

// camera-wide NF = High (1) so that "stock" differs from every mapped value (-2/-1/0)
const STOCK = 1;
async function matrix(name, { looks, nav, edits, want }) {
  const s = await openS(name, { looks, edits });
  try {
    const { step } = mk(s);
    for (const t of ['wait:1500', ...nav, 'SET:143=1']) step(t);
    const stockCall = step('call:0x6005e96f:d0=0x9719,d1=0,a0=0');
    assert.equal(parseInt(stockCall.regs.d0, 16) | 0, STOCK, `${name}: camera-wide NF must read High`);
    const got = [];
    for (let row = 0; row < 5; row++) {
      step(`write:${hex(F5F1 + 12)}=0${row}`);
      const r = step(CALL);
      assert.equal(r.regs.pc, hex(RESUME), `${name}: did not reach the resume`);
      for (const [k, v] of [['d2', '0x22222222'], ['d3', '0x33333333'], ['a2', '0xaaaa2222'], ['a3', '0xaaaa3333']]) {
        assert.equal(r.regs[k], v, `${name}: ${k} clobbered (${r.regs[k]})`);
      }
      assert.equal(r.regs.sp, stockCall.regs.sp, `${name}: sp not restored`);
      got.push(parseInt(r.regs.d0, 16) | 0);
    }
    assert.deepEqual(got, want, `${name}: rows Look/Off/Low/Std/Camera -> ${got} expected ${want}`);
    const sum = s.close();
    assert.equal(sum.ok, true, `${name}: session errors ${JSON.stringify(sum.errors)}`);
    console.log(`[PASS] ${name}: Look/Off/Low/Std/Camera -> ${got.join('/')}`);
  } catch (e) { try { s.close(); } catch {} throw e; }
}

const S = STOCK;
await matrix('nr0_art1', { looks: 0, nav: NAV_ART1, want: [S, -2, -1, 0, S] });
await matrix('nr1_art1', { looks: 1, nav: NAV_ART1, want: [-1, -2, -1, 0, S] });
await matrix('nr2_art1', { looks: 2, nav: NAV_ART1, want: [-2, -2, -1, 0, S] });
await matrix('nr6_art1', { looks: 6, nav: NAV_ART1, want: [0, -2, -1, 0, S] });
await matrix('nr7_art1', { looks: 7, nav: NAV_ART1, want: [S, -2, -1, 0, S] });
await matrix('boot_mode', { looks: 1, nav: [], want: [S, S, S, S, S] });
await matrix('art1_nolooks', { looks: null, nav: NAV_ART1, want: [S, S, S, S, S] });
await matrix('cc_hue0', { looks: 1, nav: NAV_CC_HUE0, want: [S, S, S, S, S] });

// ---- UI: submenu row + popup commits (ART 1 + look 0 NR = Low) ----
{
  const s = await openS('ui', { looks: 1 });
  try {
    const { step, strs } = mk(s);
    step('wait:1500');
    for (const t of NAV_ART1) step(t);
    step('SET:143=1');
    assert.equal(step('setting:879').setting.value, 0, 'fresh NVRAM: row = Look (0)');
    const capOf = () => parseInt(step(CALL).regs.d0, 16) | 0;
    assert.equal(capOf(), -1, 'Look + NR byte 1 -> Low (-1)');
    step(`trace:${hex(OSD_STR_GET)}`);
    for (const t of TO_SUBMENU) step(t);
    // the NF row is the last ART 1 submenu row: 8 appended rows + Sharpness (+ Border, as in every full release) + NF
    const downs = 8 + (spec.modules.includes('feature_sharp_off') ? 1 : 0) + (spec.modules.includes('feature_border') ? 1 : 0);
    let seen = new Set();
    for (let i = 0; i < downs; i++) seen = new Set([...seen, ...strs('down')]);
    assert.ok(seen.has(STR.nf) && seen.has(STR.look), `submenu row: Noise Filter / Look (${[...seen].map((x) => x.toString(16))})`);
    console.log('[PASS] ART submenu draws "Noise Filter: Look" (' + downs + ' rows down, last row)');
    const cases = [[1, STR.off, -2], [2, STR.low, -1], [3, STR.std, 0], [4, STR.camera, STOCK], [0, STR.look, -1]];
    let cur = 0;
    for (const [v, sid, want] of cases) {
      const open = strs('right');
      assert.ok(open.has(STR.nf), 'right on the row opens the Noise Filter popup');
      step('wait:400');
      const moves = (v - cur + 5) % 5;
      let lab = new Set();
      for (let i = 0; i < moves; i++) lab = strs('down');
      if (moves) assert.ok(lab.has(sid), `popup cursor on value ${v} shows 0x${sid.toString(16)}`);
      step('ok'); step('wait:400');
      cur = v;
      assert.equal(step('setting:879').setting.value, v, `sid 879 = ${v}`);
      const raw = Buffer.from(step(`read:${hex(F5F1)}:25`).hex, 'hex');
      assert.equal(raw[12], v, `0xF5F1[12] = ${v}`);
      assert.equal(raw[10], 0, '0xF5F1[10] (Sharpness) untouched');
      assert.equal(raw[11], 0, '0xF5F1[11] (Border) untouched');
      step('trace:off');
      for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
      assert.equal(capOf(), want, `value ${v}: capture NF ${want}`);
      step(`trace:${hex(OSD_STR_GET)}`);
      for (const t of TO_SUBMENU) step(t);
      for (let i = 0; i < downs; i++) seen = strs('down');
      assert.ok(seen.has(sid), `row reads back 0x${sid.toString(16)} for value ${v}`);
    }
    console.log(`[PASS] popup Look/Off/Low/Std/Camera -> sid 879 = 0xF5F1[12]; capture -2/-1/0/stock/-1 (Look + NR byte 1); [10]/[11] untouched`);
    step('trace:off');
    for (let i = 0; i < 4; i++) { if (step('menu').gui.includes('CA_REQ_DISP')) break; }
    step('s1'); step('s2'); step('wait:1000');
    console.log('[PASS] S1/S2 after menu use');
  } finally { s.close(); }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log('verify_nf_look_emu: PASS (emulator-only)');
