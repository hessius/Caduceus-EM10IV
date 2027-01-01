#!/usr/bin/env node
/**
 * om-emu verifier for #38 feature_sharp_off (build flag --sharp-off). All results emulator-only.
 *
 * om-emu does not run the still-capture pipeline (S2 stays at ID_ST_CA_REQ_DISP), so the hook is
 * driven by direct execution after a real boot: `call:` the patched site 0x602b6f86 (stock
 * context d0 = 0x8119, d1 = 0, a0 = 0) and stop at the resume 0x602b6f8d. The path is
 * site -> section gate -> sh_get -> stock getter (+ resolve_look) -> resume.
 *   A. LOOKS.BIN (4 looks) + ART 1 (slot 0 assigned)  -> d0 = -5
 *   B. LOOKS.BIN + boot picture mode (not ART)         -> d0 = stock getter value
 *   C. no LOOKS.BIN + ART 1                             -> d0 = stock
 *   G. --look-sharp build, first look has `sharpness` v -> d0 = v, for v = -5..+2; none or a damaged code (9..15) -> -5.
 *      The build without the option gives -5 for such a card too.
 *   D. as A, but READY bit 8 cleared (boot window)     -> gate takes the stock path -> stock
 * On the ART + Color Creator build (caduceus_both_full_ux_sharp_off), #115:
 *   E. LOOKS.BIN + Color Creator, Hue 0 (look resolves) -> d0 = stock (Sharpness Off is ART-only)
 *   F. same build, ART 1 (slot 0)                       -> d0 = -5
 * Every run must keep d2/d3/a2/a3/sp and end at 0x602b6f8d.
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-sharp-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'sharp_off.json');  // E140_EDITS: verify another build (e.g. a full-ux --sharp-off release edits.json)
const BASE_CARD = path.join(TMP, 'card.bin');
const FIX = path.join(TMP, 'fixtures');

const SITE = 0x602b6f86;
const STUB = 0x6122ae00;
const NAV_ART1 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
const NAV_CC_HUE0 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu', 'SET:617=0'];
const LS_EDITS = process.env.E140_EDITS_LS || path.join(TMP, 'look_sharp.json');
const CC_EDITS = process.env.E140_EDITS_CC || path.join(TMP, 'sharp_off_cc.json');

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

const hex = (n) => `0x${n.toString(16)}`;

const CALL = `call:${hex(SITE)}:d0=0x8119,d1=0,a0=0,stop=0x602b6f8d,frame=0x00/0`;
const READY_HI = 0xa272e471;

async function session(name, { looks, nav, stockGate = false, edits = EDITS, looksFile = 'valid_v4.bin' }) {
  const card = path.join(TMP, `${name}.bin`);
  fs.copyFileSync(BASE_CARD, card);
  const s = await openSession({
    model: 'E140', patch: [edits], card,
    cardPut: looks ? [`EM10MOD\\LOOKS.BIN=${path.join(FIX, looksFile)}`] : [],
    cardGet: [], say: () => {},
  });
  try {
    for (const t of ['wait:1500', ...nav]) assert.equal(s.step(t).ok, true, `${name}: step ${t}`);
    const stockVal = s.step('call:0x6005e96f:d0=0x8119,d1=0,a0=0');
    assert.equal(stockVal.ok, true, `${name}: stock getter call`);
    let saved = null;
    if (stockGate) {
      saved = s.step(`read:${hex(READY_HI)}:1`).hex;
      assert.equal(s.step(`write:${hex(READY_HI)}=${(parseInt(saved, 16) & 0xfe).toString(16).padStart(2, '0')}`).ok, true);
    }
    const r = s.step(CALL);
    assert.equal(r.ok, true, `${name}: ${CALL} -> ${r.error}`);
    if (stockGate) assert.equal(s.step(`write:${hex(READY_HI)}=${saved}`).ok, true);
    const regs = r.regs;
    assert.equal(regs.pc, '0x602b6f8d', `${name}: did not reach the resume`);
    for (const [k, v] of [['d2', '0x22222222'], ['d3', '0x33333333'], ['a2', '0xaaaa2222'], ['a3', '0xaaaa3333']]) {
      assert.equal(regs[k], v, `${name}: ${k} clobbered (${regs[k]})`);
    }
    assert.equal(regs.sp, stockVal.regs.sp, `${name}: sp not restored`);
    const sum = s.close();
    assert.equal(sum.ok, true, `${name}: session errors ${JSON.stringify(sum.errors)}`);
    return { d0: parseInt(regs.d0, 16) | 0, stock: parseInt(stockVal.d0, 16) | 0 };
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

// ---- build (skipped when E140_EDITS names an existing spec) ----
if (!process.env.E140_EDITS) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_art_ux_sharp_off'], version='0.3', film_entry='art-mode')
json.dump(spec, open(${JSON.stringify(EDITS)}, 'w'))
`]);
if (!process.env.E140_EDITS_CC) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_sharp_off'], version='0.4', film_entry='both')
json.dump(spec, open(${JSON.stringify(CC_EDITS)}, 'w'))
`]);
if (!process.env.E140_EDITS_LS) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['look_sharp'], version='0.5.4', film_entry=b.TARGET_FILM_ENTRY['look_sharp'])
json.dump(spec, open(${JSON.stringify(LS_EDITS)}, 'w'))
`]);
run('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIX]);
run('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force']);

const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const byAddr = new Map(spec.edits.map((e) => [Number(e.addr), e]));
const site = byAddr.get(SITE);
assert.ok(site && site.expect === 'dde979daffc00c', 'site edit missing or not stock-expecting');
const gate = Number(site.why.match(/section gate (0x[0-9a-f]+)/)[1]);
assert.ok(byAddr.get(gate)?.new.startsWith('fe0271e472a201'), 'section gate missing');
const stub = byAddr.get(STUB);
assert.ok(stub, 'sh_get stub missing');
console.log(`[PASS] bytes: site ${hex(SITE)} -> gate ${hex(gate)} -> sh_get ${hex(STUB)}`);

const a = await session('art1_looks', { looks: true, nav: NAV_ART1 });
assert.equal(a.d0, -5, `A: ART 1 + LOOKS.BIN expected -5, got ${JSON.stringify(a)}`);
console.log(`[PASS] A ART 1 + LOOKS.BIN: Sharpness ${a.stock} -> ${a.d0}`);

const b2 = await session('boot_mode_looks', { looks: true, nav: [] });
assert.equal(b2.d0, b2.stock, `B: non-ART mode expected stock, got ${JSON.stringify(b2)}`);
console.log(`[PASS] B boot picture mode + LOOKS.BIN: stock ${b2.d0}`);

const c = await session('art1_nolooks', { looks: false, nav: NAV_ART1 });
assert.equal(c.d0, c.stock, `C: no LOOKS.BIN expected stock, got ${JSON.stringify(c)}`);
console.log(`[PASS] C ART 1 without LOOKS.BIN: stock ${c.d0}`);

const d = await session('art1_looks_gate', { looks: true, nav: NAV_ART1, stockGate: true });
assert.equal(d.d0, d.stock, `D: gate closed expected stock, got ${JSON.stringify(d)}`);
console.log(`[PASS] D ART 1 + LOOKS.BIN, READY bit 8 clear: gate stock path ${d.d0}`);

// G: per-look sharpness, record +31 bits 4..7 = value + 6. One card per code, a few at a time.
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from pathlib import Path
import struct, zlib
import make_looks_bin as m
fix = Path(${JSON.stringify(FIX)})
for v in range(-5, 3):
    looks = [dict(m.DIAGNOSTIC_LOOKS[0], sharpness=v)] + m.DIAGNOSTIC_LOOKS[1:]
    (fix / f'sharp_{v + 6}.bin').write_bytes(m.build_looks_bin(looks, force_v4=True))
for code in (9, 15):
    b = bytearray((fix / 'sharp_1.bin').read_bytes())
    b[64 + 31] = b[64 + 31] & 15 | code << 4
    n = struct.unpack_from('<H', b, 24)[0]
    struct.pack_into('<I', b, 16, zlib.crc32(b[:16] + b[20:64 + 64 * n]) & 0xffffffff)
    (fix / f'sharp_{code}.bin').write_bytes(b)
`]);
const none = await session('art1_sharp_none', { looks: true, nav: NAV_ART1, edits: LS_EDITS });
assert.equal(none.d0, -5, `G: look without a value expected -5, got ${JSON.stringify(none)}`);
const off = await session('art1_sharp_option_off', { looks: true, nav: NAV_ART1, looksFile: 'sharp_8.bin' });
assert.equal(off.d0, -5, `G: without --look-sharp expected -5, got ${JSON.stringify(off)}`);
for (const code of [1, 2, 3, 4, 5, 6, 7, 8, 9, 15]) {
  const g = await session(`art1_sharp_${code}`, { looks: true, nav: NAV_ART1, looksFile: `sharp_${code}.bin`, edits: LS_EDITS });
  const want = code <= 8 ? code - 6 : -5;
  assert.equal(g.d0, want, `G: code ${code} expected ${want}, got ${JSON.stringify(g)}`);
}
console.log('[PASS] G per-look sharpness -5..+2 reaches the capture value; no value, codes 9 and 15 -> -5');

const ccSpec = JSON.parse(fs.readFileSync(CC_EDITS, 'utf8'));
assert.ok(ccSpec.edits.some((e) => (e.why || '').includes('cc_lookup=')), 'CC build has no Color Creator entry');
assert.ok(ccSpec.edits.some((e) => Number(e.addr) === SITE), 'CC build has no sharp_off site');
const e = await session('cc_hue0_looks', { looks: true, nav: NAV_CC_HUE0, edits: CC_EDITS });
assert.equal(e.d0, e.stock, `E: Color Creator look expected stock Sharpness (#115), got ${JSON.stringify(e)}`);
console.log(`[PASS] E Color Creator Hue 0 + LOOKS.BIN (ART + CC build): stock ${e.d0} (Sharpness Off is ART-only)`);
const f = await session('cc_build_art1_looks', { looks: true, nav: NAV_ART1, edits: CC_EDITS });
assert.equal(f.d0, -5, `F: ART 1 on the ART + CC build expected -5, got ${JSON.stringify(f)}`);
console.log(`[PASS] F ART 1 + LOOKS.BIN (ART + CC build): Sharpness ${f.stock} -> ${f.d0}`);
fs.rmSync(TMP, { recursive: true, force: true });
