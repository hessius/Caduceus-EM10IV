#!/usr/bin/env node
/**
 * om-emu verifier for #144 Phase 2: Live-View Border Band / Frame Guide Preview
 * (lv_bdr_build @ 0x60e2755c, lv_bdr_bind @ 0x60d9a1b6, lv_bdr_draw @ 0x60d058a0).
 *
 * Tests on BOTH `caduceus_both_full_ux_border` and `caduceus_both_full_ux_max` (--xpan):
 *   1. ART mode w/ LOOKS.BIN + Border = Off (0): P+250 == 0, lv_bdr_paint not called, no border bands.
 *   2. Border = White +3 (8) on LCD 4:3: P+250 == 0xB002, 4 translucent white bands (B=21) + 4 crisp 1px white inner lines.
 *   3. Border = Black -4 (4) on LCD 4:3: P+250 == 0xB043, 4 translucent black bands (B=28) + 4 1px inner hairlines.
 *   4. Simultaneous Displayed Grid = Rule of Thirds (SET:155=1) + White +3: BOTH thirds grid AND border bands draw cleanly.
 *   5. Aspect sweep (4:3, 16:9, 1:1 on _border; XPan 65:24 on _max): P+250 & border bands track active aspect box cleanly.
 *   6. EVF display mode (device='evf', 640x480): P+250 == 0xB102, border bands draw at {0,0,639,479} B=21.
 *   7. Strict gating: Color Creator (pm == 9), Movie mode (SET:44=1), and missing LOOKS.BIN -> P+250 == 0, no border drawn.
 *   8. Saves QA PNGs to tmp/qa_lv/: lv_off.png, lv_white3_43.png, lv_black4_43.png, lv_white3_grid.png, lv_white3_xpan.png.
 *
 * All results emulator-only.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS_BORDER = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_border/edits.json');
const EDITS_MAX = process.env.E140_EDITS_MAX || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux_max/edits.json');
assert.ok(fs.existsSync(EDITS_BORDER), `missing ${EDITS_BORDER}; build caduceus_both_full_ux_border first`);
assert.ok(fs.existsSync(EDITS_MAX), `missing ${EDITS_MAX}; build caduceus_both_full_ux_max first`);

const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const CARD = tp('e140_border_lv_card.bin');
const EMPTY_CARD = tp('e140_border_lv_empty_card.bin');
const FIX = tp('e140_border_lv_fixtures');
const QA_DIR = path.join(ROOT, 'tmp/qa_lv');
fs.mkdirSync(QA_DIR, { recursive: true });
// QA copies for review (emulator-only screenshots): set BORDER_QA_FINAL to a directory to keep them with clear names
const FINAL_DIR = process.env.BORDER_QA_FINAL || '';
if (FINAL_DIR) fs.mkdirSync(FINAL_DIR, { recursive: true });
const keep = (src, name) => { if (FINAL_DIR) fs.copyFileSync(src, path.join(FINAL_DIR, name)); };

const F5F1 = 0x6250cc13; // idx 11 = 0x6250cc1e
const NAV_ART1 = ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function png(file) {
  const f = fs.readFileSync(file);
  let w, h, ch;
  const idat = [];
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o);
    const t = f.toString('ascii', o + 4, o + 8);
    const d = f.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') {
      w = d.readUInt32BE(0);
      h = d.readUInt32BE(4);
      ch = d[9] === 6 ? 4 : 3;
      assert.ok(d[8] === 8 && (d[9] === 2 || d[9] === 6), `unsupported PNG format (${d[8]}, ${d[9]})`);
    }
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const row = w * ch;
  const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? px[y * row + x - ch] : 0;
      const b = y ? px[(y - 1) * row + x] : 0;
      const c = y && x >= ch ? px[(y - 1) * row + x - ch] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][ft];
      px[y * row + x] = (raw[y * (row + 1) + 1 + x] + pred) & 255;
    }
  }
  return { w, h, ch, px };
}

function fractionWhere(img, imgOff, x0, y0, x1, y1, pred, minOffLuma = 0) {
  let tot = 0;
  let hit = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * img.w + x) * img.ch;
      const offLuma = (imgOff.px[o] + imgOff.px[o + 1] + imgOff.px[o + 2]) / 3;
      if (offLuma < minOffLuma || offLuma > 35) continue; // only dark LV background
      tot++;
      const luma = (img.px[o] + img.px[o + 1] + img.px[o + 2]) / 3;
      if (pred(luma, offLuma)) hit++;
    }
  }
  assert.ok(tot > 0, `no unoccluded LV background pixels in [${x0}..${x1}, ${y0}..${y1}]`);
  return { tot, hit, frac: hit / tot };
}

function diffCountRect(imgA, imgB, x0, y0, x1, y1, thresh = 12) {
  let diff = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * imgA.w + x) * imgA.ch;
      const d = Math.max(
        Math.abs(imgA.px[o] - imgB.px[o]),
        Math.abs(imgA.px[o + 1] - imgB.px[o + 1]),
        Math.abs(imgA.px[o + 2] - imgB.px[o + 2]),
      );
      if (d >= thresh) diff++;
    }
  }
  return diff;
}

function resolveSyms(editsPath) {
  const spec = JSON.parse(fs.readFileSync(editsPath, 'utf8'));
  const out = run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = ${JSON.stringify(spec.modules)}
helpers = dict(
    assemble_asm=b.assemble_asm, assemble_multi_asm=b.assemble_multi_asm,
    audit_mn10300_code=b.audit_mn10300_code, audit_forbidden_ext_forms=b._audit_forbidden_ext_forms, audit_no_image_stores=b.audit_no_image_stores,
    objdump=b.OBJDUMP, ROOT=b.ROOT, version='0.5', film_entry='both', selected_modules=set(mods), load_module=b.load_patch_module, symbols={}, layout='v2',
    reloc=b.ml.SectionTailAllocator(*b.RELOC_WINDOW, align=4),
    reloc1=b.ml.SectionTailAllocator(*b.RELOC1_WINDOW, align=4) if 'feature_sec1_ext' in mods else None,
)
order = list(mods)
if 'feature_border' in order and 'feature_halation_cpu' in order and order.index('feature_border') > order.index('feature_halation_cpu'):
    order.remove('feature_border')
    order.insert(order.index('feature_halation_cpu'), 'feature_border')
for m in order:
    res = b.load_patch_module(m).build(cfg, bk[0x100]['dec'], helpers)
    helpers['symbols'].update(res.get('symbols', {}))
print(json.dumps(helpers['symbols']))
`]);
  return JSON.parse(out.trim().split('\n').pop());
}

function readP250(s) {
  const handleHex = s.step(`read:${Number(E140_JSON.ram_slots.p_handle_u16)}:2`).hex;
  const handle = Buffer.from(handleHex, 'hex').readUInt16LE(0);
  if (handle === 0) return 0;
  const pAddr = (Number(E140_JSON.ram_slots.p_base) + (handle << 7)) >>> 0;
  const b = Buffer.from(s.step(`read:${pAddr + 250}:2`).hex, 'hex');
  return b.readUInt16LE(0);
}

// Refresh Topic 39 / Live View panel after changing 0xF5F1[11] directly or via SET:878.
// Toggling menu/ok or SET:878 + wait triggers Topic 39 rebuild; if needed we bounce menu once.
function setBorderAndSync(s, rawVal, paintPc) {
  const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
  step(`SET:878=${rawVal}`);
  step('wait:400');
  // Toggle menu twice if needed so Topic 39 + LV panel definitely rebuild & repaint cleanly
  step(`trace:0x${paintPc.toString(16)}`);
  step('menu');
  step('wait:200');
  const r = step('menu');
  step('wait:400');
  const rTrace = step('trace:off');
  const hits = ((r.hits || []).length) + ((rTrace.hits || []).length);
  return hits;
}

// Build card fixtures
run('python3', ['port/scripts/emu_harness/make_looks_bin.py', '--fixtures-dir', FIX]);
const looksBin = path.join(FIX, 'valid_v4.bin');
run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, looksBin, 'EM10MOD/LOOKS.BIN']);
run('node', [CARD_MJS, 'new', EMPTY_CARD, '--model', 'E140', '--force']);

console.log('=== verify_border_lv_emu ===');

// ---- Pass 1: caduceus_both_full_ux_border (LCD + Grid + Aspects + CC + Movie) ----
{
  const syms = resolveSyms(EDITS_BORDER);
  const LV_BDR_PAINT = parseInt(syms.lv_bdr_paint, 16) >>> 0;
  const s = await openSession({ model: 'E140', patch: [EDITS_BORDER], card: CARD, say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');
    for (const t of NAV_ART1) step(t);
    assert.equal(step('setting:111').setting.value, 8, 'ART 1 selected');
    assert.equal(step('setting:270').setting.value, 1, 'Aspect 4:3');

    // 1. Border = Off (0)
    const hitsOff = setBorderAndSync(s, 0, LV_BDR_PAINT);
    assert.equal(hitsOff, 0, 'Border Off: lv_bdr_paint must not be called');
    assert.equal(readP250(s), 0, 'Border Off: P+250 == 0');
    const offPath = path.join(QA_DIR, 'lv_off.png');
    step(`shot:${offPath}`);
    keep(offPath, 'lv_border_off_4x3.png');
    const imgOff = png(offPath);
    assert.equal(imgOff.w, 720);
    assert.equal(imgOff.h, 480);
    console.log('  [PASS] Border=Off (0): P+250==0, lv_bdr_paint=0x, saved lv_off.png');

    // 2. Border = White +3 (raw 8), LCD 4:3 ({40,0,679,479}, S=480, B=21)
    const hitsW3 = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.ok(hitsW3 >= 1, `White +3: expected lv_bdr_paint >= 1, got ${hitsW3}`);
    assert.equal(readP250(s), 0xB002, 'White +3 LCD 4:3: P+250 == 0xB002');
    const w3Path = path.join(QA_DIR, 'lv_white3_43.png');
    step(`shot:${w3Path}`);
    keep(w3Path, 'lv_border_white3_4x3.png');
    const imgW3 = png(w3Path);
    // Check 4 bands (~137 luma, 51% white 0x17) & 4 inner 1px lines (>245 luma, 98% white 0x16)
    for (const [label, x0, y0, x1, y1] of [
      ['top band', 61, 0, 658, 20],
      ['bottom band', 61, 459, 658, 479],
      ['left band', 40, 21, 60, 458],
      ['right band', 659, 21, 679, 458],
    ]) {
      const st = fractionWhere(imgW3, imgOff, x0, y0, x1, y1, (l) => l >= 125 && l <= 155);
      assert.ok(st.frac >= 0.55, `White +3 ${label}: ${st.hit}/${st.tot} (${(st.frac * 100).toFixed(1)}%)`);
    }
    for (const [label, x0, y0, x1, y1] of [
      ['top 1px inner edge', 61, 21, 658, 21],
      ['bottom 1px inner edge', 61, 458, 658, 458],
      ['left 1px inner edge', 61, 22, 61, 457],
      ['right 1px inner edge', 658, 22, 658, 457],
    ]) {
      const st = fractionWhere(imgW3, imgOff, x0, y0, x1, y1, (l) => l >= 245);
      assert.ok(st.frac >= 0.55, `White +3 ${label}: ${st.hit}/${st.tot} (${(st.frac * 100).toFixed(1)}%)`);
    }
    assert.equal(diffCountRect(imgW3, imgOff, 10, 150, 30, 330), 0, '4:3 outside pillarbox untouched');
    assert.equal(diffCountRect(imgW3, imgOff, 200, 150, 520, 330), 0, '4:3 interior untouched');
    console.log('  [PASS] White +3 LCD 4:3: P+250=0xB002, 4 white bands (B=21) + 4 1px inner lines, saved lv_white3_43.png');

    // 3. Border = Black -4 (raw 4), LCD 4:3 ({40,0,679,479}, S=480, B=28)
    const hitsB4 = setBorderAndSync(s, 4, LV_BDR_PAINT);
    assert.ok(hitsB4 >= 1, `Black -4: expected lv_bdr_paint >= 1, got ${hitsB4}`);
    assert.equal(readP250(s), 0xB043, 'Black -4 LCD 4:3: P+250 == 0xB043');
    const b4Path = path.join(QA_DIR, 'lv_black4_43.png');
    step(`shot:${b4Path}`);
    keep(b4Path, 'lv_border_black4_4x3.png');
    const imgB4 = png(b4Path);
    for (const [label, x0, y0, x1, y1] of [
      ['top band', 68, 0, 651, 27],
      ['bottom band', 68, 452, 651, 479],
      ['left band', 40, 28, 67, 451],
      ['right band', 652, 28, 679, 451],
    ]) {
      const st = fractionWhere(imgB4, imgOff, x0, y0, x1, y1, (l, lo) => l <= 4 && lo >= 8, 8);
      assert.ok(st.frac >= 0.55, `Black -4 ${label}: ${st.hit}/${st.tot} (${(st.frac * 100).toFixed(1)}%)`);
    }
    for (const [label, x0, y0, x1, y1] of [
      ['top 1px inner hairline', 68, 28, 651, 28],
      ['bottom 1px inner hairline', 68, 451, 651, 451],
      ['left 1px inner hairline', 68, 29, 68, 450],
      ['right 1px inner hairline', 651, 29, 651, 450],
    ]) {
      const st = fractionWhere(imgB4, imgOff, x0, y0, x1, y1, (l) => l >= 125 && l <= 155);
      assert.ok(st.frac >= 0.55, `Black -4 ${label}: ${st.hit}/${st.tot} (${(st.frac * 100).toFixed(1)}%)`);
    }
    assert.equal(diffCountRect(imgB4, imgOff, 200, 150, 520, 330), 0, 'Black -4 interior untouched');
    console.log('  [PASS] Black -4 LCD 4:3: P+250=0xB043, 4 black bands (B=28) + 4 1px hairlines, saved lv_black4_43.png');

    // 4. Simultaneous Displayed Grid = Rule of Thirds (SET:155=1) + White +3 (8)
    step('SET:155=1');
    const hitsGrid = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.ok(hitsGrid >= 1);
    assert.equal(readP250(s), 0xB002);
    const gridPath = path.join(QA_DIR, 'lv_white3_grid.png');
    step(`shot:${gridPath}`);
    keep(gridPath, 'lv_border_white3_4x3_thirds_grid.png');
    const imgGrid = png(gridPath);
    assert.ok(fractionWhere(imgGrid, imgOff, 61, 0, 658, 20, (l) => l >= 125 && l <= 155).frac >= 0.55, 'Grid + White +3 top band still present');
    assert.ok(fractionWhere(imgGrid, imgOff, 61, 21, 658, 21, (l) => l >= 245).frac >= 0.55, 'Grid + White +3 top inner line still present');
    const interiorGridDiff = diffCountRect(imgGrid, imgW3, 180, 120, 540, 360, 15);
    assert.ok(interiorGridDiff > 500, `Expected Rule of Thirds grid lines in interior, diff=${interiorGridDiff}`);
    step('SET:155=0');
    console.log(`  [PASS] Displayed Grid (Rule of Thirds) + White +3 simultaneous (${interiorGridDiff} interior grid px), saved lv_white3_grid.png`);

    // 5. Aspect sweep on _border: 4:3 (1 -> 0xB002), 16:9 (3 -> 0xB012), 1:1 (4 -> 0xB01A)
    for (const [aspVal, wantTag, label] of [
      [3, 0xB012, '16:9'],
      [4, 0xB01A, '1:1'],
      [1, 0xB002, '4:3'],
    ]) {
      step(`SET:270=${aspVal}`);
      setBorderAndSync(s, 8, LV_BDR_PAINT);
      assert.equal(readP250(s), wantTag, `Aspect ${label} (${aspVal}): P+250 == 0x${wantTag.toString(16)}`);
      if (aspVal === 3) {
        // 16:9 LCD {0, 37, 719, 441}, S=405, B=18 -> top band y=37..54, inner y=55; y=0..25 untouched
        const p169 = path.join(QA_DIR, 'lv_white3_169.png');
        step(`shot:${p169}`);
        const img169 = png(p169);
        assert.ok(fractionWhere(img169, imgOff, 100, 37, 620, 54, (l) => l >= 125 && l <= 155).frac >= 0.55, '16:9 top band at y=37..54');
        assert.ok(fractionWhere(img169, imgOff, 100, 55, 620, 55, (l) => l >= 245).frac >= 0.55, '16:9 top inner line at y=55');
        assert.ok(fractionWhere(img169, imgOff, 100, 10, 620, 25, (l) => l < 20).frac >= 0.9, '16:9 letterbox outside y<37 clean');
      }
    }
    console.log('  [PASS] Aspect sweep (4:3 -> 0xB002, 16:9 -> 0xB012, 1:1 -> 0xB01A) verified');

    // 6. Color Creator (pm == 9) suppression: 1 row UP from ART 1
    for (const t of ['menu', 'ok', 'up', 'ok', 'menu']) step(t);
    assert.equal(step('setting:111').setting.value, 21, 'Color Creator selected (sid 111 = 21)');
    const hitsCC = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.equal(hitsCC, 0, 'Color Creator: lv_bdr_paint must not be called');
    assert.equal(readP250(s), 0, 'Color Creator: P+250 == 0');
    console.log('  [PASS] Color Creator (pm==9) w/ Border=+3: P+250==0, lv_bdr_paint=0x');

    // 7. Movie mode (SET:44=1) suppression back in ART 1
    for (const t of ['menu', 'ok', 'down', 'ok', 'menu']) step(t);
    assert.equal(step('setting:111').setting.value, 8, 'Back in ART 1');
    step('call:0x6005ea20:d0=0x8551,d1=0,a0=0,a1=1');
    const hitsMov = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.equal(hitsMov, 0, 'Movie mode: lv_bdr_paint must not be called');
    assert.equal(readP250(s), 0, 'Movie mode: P+250 == 0');
    step('call:0x6005ea20:d0=0x8551,d1=0,a0=0,a1=0');

    // Verify S1/S2 clean after LV border preview
    setBorderAndSync(s, 8, LV_BDR_PAINT);
    step('s1');
    step('s2');
    step('wait:1000');
    console.log('  [PASS] Movie mode suppression + S1/S2 clean');
  } finally {
    s.close();
  }
}

// ---- Pass 2: caduceus_both_full_ux_max (--xpan 65:24 + all opt-in flags) ----
{
  const syms = resolveSyms(EDITS_MAX);
  const LV_BDR_PAINT = parseInt(syms.lv_bdr_paint, 16) >>> 0;
  const s = await openSession({ model: 'E140', patch: [EDITS_MAX], card: CARD, say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');
    for (const t of NAV_ART1) step(t);
    const hitsOff = setBorderAndSync(s, 0, LV_BDR_PAINT);
    assert.equal(hitsOff, 0);
    const maxOffPath = tp('lv_max_off.png');
    step(`shot:${maxOffPath}`);
    keep(maxOffPath, 'lv_border_off_xpan_source_4x3.png');
    const imgMaxOff = png(maxOffPath);

    // XPan 65:24 (SET:270=6) + White +3 (8) -> LCD {0, 105, 719, 374}, S=270, B=12
    step('SET:270=6');
    const hitsXpan = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.ok(hitsXpan >= 1, `_max XPan: expected lv_bdr_paint >= 1, got ${hitsXpan}`);
    assert.equal(readP250(s), 0xB02A, '_max XPan White +3: P+250 == 0xB02A');
    const xpanPath = path.join(QA_DIR, 'lv_white3_xpan.png');
    step(`shot:${xpanPath}`);
    keep(xpanPath, 'lv_border_white3_xpan.png');
    const imgXpan = png(xpanPath);
    assert.equal(imgXpan.w, 720);
    assert.equal(imgXpan.h, 480);
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 100, 105, 620, 116, (l) => l >= 125 && l <= 155).frac >= 0.55, 'XPan top band y=105..116');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 100, 363, 620, 374, (l) => l >= 125 && l <= 155).frac >= 0.55, 'XPan bottom band y=363..374');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 100, 117, 620, 117, (l) => l >= 245).frac >= 0.55, 'XPan top 1px inner line y=117');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 100, 362, 620, 362, (l) => l >= 245).frac >= 0.55, 'XPan bottom 1px inner line y=362');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 0, 150, 11, 330, (l) => l >= 125 && l <= 155).frac >= 0.55, 'XPan left band x=0..11');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 708, 150, 719, 330, (l) => l >= 125 && l <= 155).frac >= 0.55, 'XPan right band x=708..719');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 12, 150, 12, 330, (l) => l >= 245).frac >= 0.55, 'XPan left 1px inner line x=12');
    assert.ok(fractionWhere(imgXpan, imgMaxOff, 707, 150, 707, 330, (l) => l >= 245).frac >= 0.55, 'XPan right 1px inner line x=707');
    console.log('  [PASS] _max XPan 65:24 + White +3: P+250=0xB02A, bands at y=105..374 (B=12) + 1px inner lines, saved lv_white3_xpan.png');

    // XPan + Black -4 (raw 4) + Rule of Thirds grid: B=16 -> top band y=105..120, tag 0xB06B
    step('SET:155=1');
    const hitsXb = setBorderAndSync(s, 4, LV_BDR_PAINT);
    assert.ok(hitsXb >= 1, 'XPan Black -4: lv_bdr_paint called');
    assert.equal(readP250(s), 0xB06B, '_max XPan Black -4: P+250 == 0xB06B');
    const xbPath = path.join(QA_DIR, 'lv_black4_xpan_grid.png');
    step(`shot:${xbPath}`);
    keep(xbPath, 'lv_border_black4_xpan_thirds_grid.png');
    const imgXb = png(xbPath);
    assert.ok(fractionWhere(imgXb, imgMaxOff, 100, 105, 620, 120, (l, lo) => l <= 4 && lo >= 8, 8).frac >= 0.55, 'XPan Black -4 top band y=105..120');
    assert.ok(fractionWhere(imgXb, imgMaxOff, 100, 121, 620, 121, (l) => l >= 125 && l <= 155).frac >= 0.55, 'XPan Black -4 top hairline y=121');
    step('SET:155=0');
    setBorderAndSync(s, 0, LV_BDR_PAINT);
    const xoPath = path.join(QA_DIR, 'lv_off_xpan.png');
    step(`shot:${xoPath}`);
    keep(xoPath, 'lv_border_off_xpan.png');
    console.log('  [PASS] _max XPan Black -4 + thirds grid: P+250=0xB06B, bands B=16 + hairline');
  } finally {
    s.close();
  }
}

// ---- Pass 3: EVF mode (device='evf', 640x480) ----
{
  const syms = resolveSyms(EDITS_BORDER);
  const LV_BDR_PAINT = parseInt(syms.lv_bdr_paint, 16) >>> 0;
  const s = await openSession({ model: 'E140', patch: [EDITS_BORDER], card: CARD, device: 'evf', say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');
    for (const t of NAV_ART1) step(t);
    const hitsOff = setBorderAndSync(s, 0, LV_BDR_PAINT);
    assert.equal(hitsOff, 0);
    const evfOffPath = tp('lv_evf_off.png');
    step(`shot:${evfOffPath}`);
    const imgEvfOff = png(evfOffPath);
    // The EVF shot is the lab's 1024x768 composite of the 640x480 frame (scale 1.6).
    assert.equal(imgEvfOff.w, 1024);
    assert.equal(imgEvfOff.h, 768);

    const hitsEvf = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.ok(hitsEvf >= 1, `EVF White +3: expected lv_bdr_paint >= 1, got ${hitsEvf}`);
    assert.equal(readP250(s), 0xB102, 'EVF White +3 4:3: P+250 == 0xB102');
    const evfW3Path = tp('lv_evf_white3.png');
    step(`shot:${evfW3Path}`);
    keep(evfW3Path, 'lv_border_white3_evf_composite_1024x768.png');
    const imgEvfW3 = png(evfW3Path);
    // om-emu since 2026-12-24 shows the menu layers darker by the viewfinder's brightness level (register 0x9c0002e0, of 256)
    const level = (Buffer.from(step('read:0x9c0002e0:4').hex, 'hex').readUInt32LE(0) & 0x1ff || 256) / 256;
    // B=21 -> 33.6 px in the shot; sample well inside each band, and just inside the interior for the picture.
    for (const [label, x0, y0, x1, y1] of [
      ['top band', 160, 4, 860, 28],
      ['bottom band', 160, 740, 860, 764],
      ['left band', 4, 160, 28, 600],
      ['right band', 996, 160, 1020, 600],
    ]) {
      const st = fractionWhere(imgEvfW3, imgEvfOff, x0, y0, x1, y1, (l) => (l >= 125 && l <= 155) || (l >= 125 * level - 3 && l <= 155 * level + 3));
      assert.ok(st.frac >= 0.55, `EVF ${label}: ${st.hit}/${st.tot}`);
    }
    assert.equal(diffCountRect(imgEvfW3, imgEvfOff, 160, 80, 860, 680), 0, 'EVF interior untouched');
    console.log('  [PASS] EVF 640x480 White +3 4:3: P+250=0xB102, bands, interior untouched (1.6x composite)');
  } finally {
    s.close();
  }
}

// ---- Pass 4: Missing LOOKS.BIN -> 100% stock (P+250 == 0, no border drawn) ----
{
  const syms = resolveSyms(EDITS_BORDER);
  const LV_BDR_PAINT = parseInt(syms.lv_bdr_paint, 16) >>> 0;
  const s = await openSession({ model: 'E140', patch: [EDITS_BORDER], card: EMPTY_CARD, say: () => {} });
  try {
    const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${r.error}`); return r; };
    step('wait:1500');
    for (const t of NAV_ART1) step(t);
    const hitsNoLooks = setBorderAndSync(s, 8, LV_BDR_PAINT);
    assert.equal(hitsNoLooks, 0, 'No LOOKS.BIN: lv_bdr_paint must not be called');
    assert.equal(readP250(s), 0, 'No LOOKS.BIN: P+250 == 0');
    console.log('  [PASS] Missing LOOKS.BIN w/ Border=+3: P+250==0, lv_bdr_paint=0x');
  } finally {
    s.close();
  }
}

console.log('verify_border_lv_emu: PASS (emulator-only)');
