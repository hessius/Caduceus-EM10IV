#!/usr/bin/env node
/**
 * om-emu verifier for feature_exif_name (still-capture EXIF look name). All results emulator-only.
 *
 * Hooks cap_exif_setup @ 0x60310cb4 (via a Sec 1/2 section gate) and writes:
 *   - ImageDescription (0x010E, cap+1448..1479, 32 B): <name>, NUL-padded
 *   - UserComment      (0x9286, cap+1660..1784, 125 B): 8 NULs + "Caduceus <version>|<name>|<recipe>", space-padded
 *     (format: port/docs/v0.5.2_exif_recipe.md section 7; the expected text comes from an independent model below)
 *
 * Tests against real cap_exif_setup (0x6030fc2f) + resolve_look + section gate in om-emu:
 *   1. Byte & section-gate check: 0x60310cb4 (7 B jmp -> gate in Sec 1/2, never Sec 7 -> ex_get in reloc).
 *   2. 16-look LOOKS.BIN:
 *      - ART slot 0 (Pop Art I, pm=100, var=1) -> look[0].name
 *      - ART slot 7 (Grainy Film II, pm=104, var=2) -> look[7].name
 *      - ART slot 15 (15-char name) -> look[15].name
 *      - Color Creator (pm=9, hue=2) -> look[2].name
 *      - Natural (pm=2) -> cap+1448 all NULs, cap+1668 all spaces
 *      - Mismatched cap+24045 != prop(0x9481) while ART slot 0 active -> all NULs / all spaces
 *      - Gate closed (READY_HI bit 0 cleared) while ART slot 0 active -> all NULs / all spaces
 *   3. 4-look LOOKS.BIN: ART slot 7 (unassigned) -> all NULs / all spaces; slot 0 -> look[0].name.
 *   4. No LOOKS.BIN (sd_state=0): ART slot 0 -> all NULs / all spaces.
 *   Recipe: look values, every row overridden, every row Off, Color Creator dials, a monochrome look, '|' in a name,
 *      extreme latched Sharpness / Noise Filter. Every call compares the WHOLE capture struct: nothing outside the two
 *      fields may change. A copy of the build with the field end patched down proves the write bound.
 *   NoiseFilter tag (0x0527, cap+3076): the stock writer 0x6030fe44 copies the latched cap+24028, which feature_nf_look sets.
 *   5. Copyright-enable prop (0x5ef1) return value in d0 and callee-saved regs (d2/d3/a2/a3/sp) preserved.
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-exifname-'));
const tp = (n) => path.join(TMP, n);
const hex = (n) => `0x${n.toString(16)}`;

const CAP_EXIF_SETUP = 0x6030fc2f;
const EXIF_ENTRY = 0x60310cae;
const SITE = 0x60310cb4;
const RESUME = 0x60310cbb;
const EXIF_POST = 0x60310cdf;
const CAP_SIZE = 26956;
const TEMPLATE_ADDR = 0x622573d0;
const READY_HI = 0xa272e471;

const LOOK_NAMES = [
  'Portra 400',
  'Velvia Pop',
  'Classic Chrome',
  'Diag Shift',
  'Kodachrome 64',
  'CineStill 800T',
  'Split Glow',
  'Grainy|Sim 7',
  'Mono 08',
  'Look 09',
  'Look 10',
  'Look 11',
  'Look 12',
  'Look 13',
  'Look 14',
  'FifteenCharName',
];

// Look values the recipe prints (the rest comes from make_looks_bin.DIAGNOSTIC_LOOKS)
const LOOK_FX = {
  0: { grain: 2, effect_id: 2, effect_strength: 1, bloom_tint: 1 },
  1: { effect_id: 1, effect_strength: 3 },
  3: { effect_id: 3, effect_strength: 5, split: { sh_color: 11, sh: 5, hl_color: 10, hl: -5 } },
  4: { grain: 6, effect_id: 1, effect_strength: 2, bloom_tint: 2 },
  7: { grain: 1, effect_id: 2, effect_strength: 5, bloom_tint: 4, split: { sh_color: 0, sh: -1 } },
  8: { grain: 3, class: 1, slot_mask: 2 },
  15: { grain: 3, effect_id: 3, effect_strength: 4, split: { sh_color: 5, sh: 2, hl_color: 9, hl: 3 } },
};

function buildEdits() {
  const out = tp('exif_name.json');
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(
    cfg, bk[0x100]['dec'],
    b.TARGETS['caduceus_both_full_ux'] + ['feature_exif_name'],
    version='0.5', film_entry='both', layout='v2',
)
json.dump(spec, open(${JSON.stringify(out)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
  return out;
}

const EDITS = process.env.E140_EDITS || buildEdits();
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));

// ---- 1. Byte & gate check ---------------------------------------------------------------------------
const has = (m) => spec.modules.includes(m);
// v0.5.2: gates may also sit in the Section 1 extension, but only when this recipe raises the Section 1 end (0x600457ac).
const SEC1_END = spec.edits.some((e) => Number(e.addr) === 0x600457ac) ? 0x60211000 : 0x60210800;
const secOf = (a) => (
  a >= 0x60210078 && a < SEC1_END ? 1 :
  a >= 0x6055b690 && a < 0x6055b800 ? 2 :
  a >= 0x61378c68 && a < 0x61379000 ? 7 : 0
);
const siteEdit = spec.edits.find((e) => Number(e.addr) === SITE);
assert.ok(siteEdit, `missing edit at ${hex(SITE)}`);
assert.equal(siteEdit.expect, 'ddbbdcd4ffc00c', 'site expect mismatch');
assert.equal(siteEdit.new.length, 14, '7 B replacement expected');
assert.equal(siteEdit.new.slice(0, 2), 'dc', 'jmp opcode expected');
assert.equal(siteEdit.new.slice(10, 14), 'cbcb', 'nop; nop tail expected');
const gateAddr = (SITE + Buffer.from(siteEdit.new, 'hex').readInt32LE(1)) >>> 0;
assert.ok([1, 2].includes(secOf(gateAddr)), `gate ${hex(gateAddr)} not in Sec 1/2 tail`);
const gateEdit = spec.edits.find((e) => Number(e.addr) === gateAddr);
assert.ok(gateEdit && /section gate/.test(gateEdit.why), 'gate edit missing');
assert.ok(gateEdit.new.startsWith('fe0271e472a201'), 'gate must test READY bit via btst 1,(0xa272e471)');
const codeEdit = spec.edits.find((e) => (e.why || '').includes('feature_exif_name code'));
assert.ok(codeEdit, 'feature_exif_name code edit missing');
const codeAddr = Number(codeEdit.addr);
assert.ok(codeAddr >= 0x61225000 && codeAddr < 0x61227000, `code ${hex(codeAddr)} outside v2 reloc window`);
const VERSION = codeEdit.why.match(/version ([A-Za-z0-9._-]+)\)/)[1];
const TAG = spec.release?.tag;
assert.equal(VERSION, (TAG ? TAG.replace(/^v/, '') : `${spec.fw_version}-dev`).slice(0, 24).replace(/[-._]+$/, ''), 'version text must come from the build');
console.log(`[PASS] bytes: site ${hex(SITE)} -> gate ${hex(gateAddr)} (sec ${secOf(gateAddr)}) -> ex_get @ ${hex(codeAddr)}`);

// ---- 2. Card fixtures -------------------------------------------------------------------------------
function ensureCards() {
  const base = tp('base.bin');
  const r = spawnSync('node', [CARD_MJS, 'new', base, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
  const cards = { none: base };
  for (const n of [16, 4]) {
    const lf = tp(`looks${n}.bin`);
    const card = tp(`card${n}.bin`);
    const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
names = ${JSON.stringify(LOOK_NAMES.slice(0, n))}
import json
fx = json.loads(${JSON.stringify(JSON.stringify(LOOK_FX))})
looks = []
for i, nm in enumerate(names):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    l['name'] = nm
    l.update(fx.get(str(i), {}))
    looks.append(l)
open(${JSON.stringify(lf)}, 'wb').write(build_looks_bin(looks, force_v4=True))`;
    const p = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    fs.copyFileSync(base, card);
    const put = spawnSync('node', [CARD_MJS, 'put', card, lf, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
    assert.equal(put.status, 0, put.stderr);
    cards[n] = card;
  }
  return cards;
}
const CARDS = ensureCards();

function expectedImgDesc(name) {
  const buf = Buffer.alloc(32, 0);
  if (name) Buffer.from(name.slice(0, 15), 'ascii').copy(buf, 0);
  return buf;
}

function expectedUserComment(name, recipe) {
  const buf = Buffer.alloc(125, 0x20);
  buf.fill(0, 0, 8);
  if (name) {
    const t = `Caduceus ${VERSION}|${name.slice(0, 15).replaceAll('|', '/')}|${recipe}`;
    assert.ok(t.length <= 117, `text too long: ${t.length}`);
    Buffer.from(t, 'ascii').copy(buf, 8);
  }
  return buf;
}

// ---- Independent model of the recipe text -----------------------------------------------------------
// rows: sid -> value (missing = 0 = Look); lat: latched capture values
const PRESET_HUE = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8')).ui.split_tint_presets;
const sg = (n) => (n > 0 ? `+${n}` : `${n}`);
function artRecipe(idx, rows = {}, lat = {}) {
  const fx = LOOK_FX[idx] || {}, r = (sid) => rows[sid] || 0, out = [];
  const add = (txt, on, lookOn, over) => { if (on || (over && lookOn)) out.push(txt + (over ? '*' : '')); };
  if (has('feature_grain')) {
    const look = (fx.grain || 0) <= 3 ? fx.grain || 0 : 0, g = r(461) ? r(461) - 1 : look;
    add(`Gr${g}`, g > 0, look > 0, r(461) > 0);
  }
  if (has('feature_halation')) {
    const lookGl = [1, 3].includes(fx.effect_id) ? [fx.effect_id, fx.effect_strength] : null;
    const gl = [lookGl, null, [1, 2], [1, 4], [3, 3]][r(890)];
    add(gl ? `Gl${gl[0]}.${gl[1]}` : 'Gl0', !!gl, !!lookGl, r(890) > 0);
    const tint = r(889) || fx.bloom_tint || 0;
    const halo = (t) => fx.effect_id === 2 || (fx.effect_id === 1 && t > 0);
    const ha = [halo(tint) ? fx.effect_strength : 0, 0, 1, 3, 5][r(463)];
    add(ha ? `Ha${ha}${'?rawb'[tint || 1]}` : 'Ha0', ha > 0, halo(fx.bloom_tint || 0), r(463) > 0 || r(889) > 0);
  }
  if (has('feature_border') && r(878)) out.push(`Bd${sg(r(878) <= 5 ? -r(878) : 11 - r(878))}`);
  if (has('feature_gamma')) {
    for (const [L, tintSid, amtSid, c, a] of [['St', 887, 462, 'sh_color', 'sh'], ['Ht', 888, 464, 'hl_color', 'hl']]) {
      const look = fx.split?.[a] ? [fx.split[c], fx.split[a]] : null, t = r(tintSid), m = r(amtSid);
      const eff = !t && !m ? look : (t < 2 || m < 2 ? null : [PRESET_HUE[t - 2], 2 * m - 3]);
      add(eff ? `${L}${eff[0]}${sg(eff[1])}` : `${L}0`, !!eff, !!look, t > 0 || m > 0);
    }
  }
  out.push(`Sh${lat.sh ?? 0}${has('feature_sharp_off') && r(877) ? '*' : ''}`);
  out.push(`Nf${lat.nf ?? 0}${has('feature_nf_look') && r(879) ? '*' : ''}`);
  return out.join(' ');
}
const ccRecipe = (v = 0, h = 0, sh = 0) => `CC V${v} H${h} S${sh}`;
function setDial(s, sid, v) {     // the descriptor lists hold negative values as u8 (618) or u16
  const r = s.step(`SET:${sid}=${v & (sid === 618 ? 0xff : 0xffff)}`);
  assert.equal(r.ok, true, `SET:${sid}=${v}: ${r.error}`);
}
const ROW_SIDS = [461, 890, 463, 889, 878, 887, 462, 888, 464, 877, 879];
function setRows(s, rows) {
  for (const sid of ROW_SIDS) {
    if ((sid === 878 && !has('feature_border')) || (sid === 877 && !has('feature_sharp_off')) || (sid === 879 && !has('feature_nf_look'))) continue;
    const r = s.step(`SET:${sid}=${rows[sid] || 0}`);
    assert.equal(r.ok, true, `SET:${sid} failed: ${r.error}`);
    assert.equal(s.step(`setting:${sid}`).setting.value, rows[sid] || 0, `sid ${sid} readback`);
  }
}

const ART_SID111 = [8, 8, 9, 10, 10, 11, 12, 12, 13, 13, 13, 14, 14, 15, 15, 16];
function makeNav(s) {
  let artRow = -1;
  return (slot) => {
    while (artRow < slot) { for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true); artRow++; }
    while (artRow > slot) { for (const t of ['ok', 'up', 'ok']) assert.equal(s.step(t).ok, true); artRow--; }
    assert.equal(s.step('setting:111').setting.value, slot < 0 ? 21 : ART_SID111[slot], `slot ${slot}`);
  };
}

function toCC(s) {
  for (const t of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
    assert.equal(s.step(t).ok, true, `toCC step ${t}`);
  }
  assert.equal(s.step('setting:111').setting.value, 21);
}

function getProp(s, key) {
  const r = s.step(`call:0x6005e96f:d0=${hex(key)},d1=0,a0=0`);
  assert.equal(r.ok, true, `prop_getter(${hex(key)}) failed`);
  return parseInt(r.d0, 16) >>> 0;
}

function buildCapTemplate(s) {
  const r = s.step(`read:${hex(TEMPLATE_ADDR)}:${CAP_SIZE}`);
  assert.equal(r.ok, true, 'read cap template failed');
  const buf = Buffer.from(r.hex, 'hex');
  assert.equal(buf.length, CAP_SIZE);
  // Ensure stock baseline at ImageDescription (+1448..1479 = NULs) and UserComment (+1660..1667 = NULs, +1668..1784 = spaces)
  buf.fill(0, 1448, 1480);
  buf.fill(0, 1660, 1668);
  buf.fill(0x20, 1668, 1785);
  return buf;
}

function callExifSetup(s, template, { capPm, closeGate = false, savedCopied = null, sh = 0, nf = 0 } = {}) {
  const cap = Buffer.from(template);
  cap.writeInt16LE(sh, 24002);   // latched Sharpness / Noise Filter
  cap.writeInt8(nf, 24028);
  const livePm = getProp(s, 0x9481);
  cap[24045] = capPm !== undefined ? capPm : (livePm & 0xff);
  const mem = [['scratch', cap.toString('hex')]];
  if (closeGate) {
    mem.push([hex(READY_HI), (parseInt(savedCopied, 16) & 0xfe).toString(16).padStart(2, '0')]);
  }
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: CAP_EXIF_SETUP,
    entry: EXIF_ENTRY,
    stops: [EXIF_POST],
    frame: [0, 4],
    stack: ['scratch'],
    restore: true,
    scratch: CAP_SIZE + 64,
    limit: 2000000,
    regs: {
      d2: 0x22222222,
      d3: 0x33333333,
      a2: 0x44444444,
      a3: 0x55555555,
    },
    mem,
    read: [['scratch', CAP_SIZE]],
  });
  assert.equal(r.debug?.ok, true, `cap_exif_setup failed: ${JSON.stringify(r.debug)}`);
  assert.equal(r.debug.end, 'stop', `expected stop at ${hex(EXIF_POST)}, got ${r.debug.end}`);
  for (const [k, v] of [['d2', 0x22222222], ['d3', 0x33333333], ['a2', 0x44444444], ['a3', 0x55555555]]) {
    assert.equal(r.debug.regs[k] >>> 0, v, `${k} clobbered: ${r.debug.regs[k]}`);
  }
  const after = Buffer.from(r.debug.reads[0].hex, 'hex');
  assert.equal(after.length, CAP_SIZE);
  const changed = [];
  for (let i = 0; i < CAP_SIZE; i++) if (after[i] !== cap[i] && !(i >= 1448 && i < 1480) && !(i >= 1668 && i < 1785)) changed.push(i);
  assert.deepEqual(changed, [], 'bytes outside ImageDescription / UserComment changed');
  return {
    imgDesc: after.subarray(1448, 1480),
    userComment: after.subarray(1660, 1785),
    livePm,
  };
}

function checkSiteReturn(s, template) {
  const wantD0 = getProp(s, 0x5ef1);
  const cap = Buffer.from(template);
  cap[24045] = getProp(s, 0x9481) & 0xff;
  // With frame [0, 4] and stack ['scratch'], (8,sp) == scratch (cap) at entry=0x60310cae.
  const r = s.input({
    type: 'debug',
    op: 'call',
    fn: CAP_EXIF_SETUP,
    entry: EXIF_ENTRY,
    stops: [RESUME],
    frame: [0, 4],
    stack: ['scratch'],
    restore: true,
    scratch: CAP_SIZE + 64,
    limit: 2000000,
    regs: {
      d2: 0x22222222,
      d3: 0x33333333,
      a2: 0x44444444,
      a3: 0x55555555,
    },
    mem: [['scratch', cap.toString('hex')]],
    read: [['scratch+1448', 32], ['scratch+1660', 125]],
  });
  assert.equal(r.debug?.ok, true, `stop@RESUME failed: ${JSON.stringify(r.debug)}`);
  assert.equal(r.debug.end, 'stop', `expected stop at ${hex(RESUME)}, got ${r.debug.end}`);
  assert.equal(r.debug.regs.d0 >>> 0, wantD0, `copyright-enable 0x5ef1 return value mismatch: ${r.debug.regs.d0} != ${wantD0}`);
  for (const [k, v] of [['d2', 0x22222222], ['d3', 0x33333333], ['a2', 0x44444444], ['a3', 0x55555555]]) {
    assert.equal(r.debug.regs[k] >>> 0, v, `${k} clobbered at RESUME: ${r.debug.regs[k]}`);
  }
  return wantD0;
}

function assertExifMatch(label, res, wantName, recipe) {
  assert.deepEqual(res.imgDesc, expectedImgDesc(wantName), `${label}: ImageDescription mismatch (got ${JSON.stringify(res.imgDesc.toString('ascii'))})`);
  assert.deepEqual(res.userComment, expectedUserComment(wantName, recipe), `${label}: UserComment mismatch (got ${JSON.stringify(res.userComment.toString('ascii'))}, want ${recipe})`);
}

const ALL = { 461: 4, 890: 4, 463: 4, 889: 2, 878: 5, 887: 3, 462: 4, 888: 3, 464: 4, 877: 2, 879: 1 };
const OFF = { 461: 1, 890: 1, 463: 1, 889: 0, 878: 0, 887: 1, 462: 1, 888: 1, 464: 1, 877: 1, 879: 1 };
function ROW_CASES(s, tpl, nav) {
  const cases = [
    [15, ALL, { sh: -5, nf: -2 }], [15, OFF, { sh: -5, nf: -2 }], [15, {}, { sh: 2, nf: 1 }],
    [8, {}, { sh: -5, nf: 0 }], [8, OFF, { sh: -128, nf: -128 }],
    [7, { 889: 3, 878: 6 }, { sh: -3, nf: -1 }], [4, {}, {}], [4, { 463: 1, 890: 2 }, {}], [3, {}, {}],
    [3, { 887: 4, 462: 2, 888: 2 }, {}], [1, { 889: 4 }, {}], [1, { 890: 3, 461: 2 }, {}], [0, { 463: 3 }, { sh: 1, nf: 0 }],
  ];
  let longest = 0;
  for (const [slot, rows, lat] of cases) {
    nav(slot);
    setRows(s, rows);
    const res = callExifSetup(s, tpl, lat);
    const clamp = (v) => Math.max(-9, Math.min(9, v ?? 0));
    assertExifMatch(`slot ${slot} rows ${JSON.stringify(rows)}`, res, LOOK_NAMES[slot], artRecipe(slot, rows, { sh: clamp(lat.sh), nf: clamp(lat.nf) }));
    const txt = res.userComment.toString('ascii', 8).trimEnd();
    longest = Math.max(longest, txt.length);
    console.log(`[PASS] recipe (${txt.length}): "${txt}"`);
  }
  setRows(s, {});
  console.log(`[PASS] ${cases.length} recipe cases, longest ${longest} of 117 characters, nothing else in the ${CAP_SIZE} B capture struct changed`);
}

// EXIF NoiseFilter tag 0x0527 = cap+3076: capture getter (feature_nf_look) -> cap+24028 -> stock tag writer 0x6030fe44
function noiseFilterTag(s, tpl, nav) {
  if (!has('feature_nf_look')) return;
  nav(0);
  assert.equal(s.step('SET:143=1').ok, true);          // camera-wide High, so a stock value is recognisable
  const got = [];
  for (const row of [0, 1, 2, 3, 4]) {
    setRows(s, { 879: row });
    const g = s.step('call:0x602b7141:d0=0x9719,d1=0,a0=0,stop=0x602b7148,frame=0x00/0');
    assert.equal(g.ok, true, g.error);
    const cap = Buffer.from(tpl);
    cap[24028] = parseInt(g.regs.d0, 16) & 0xff;
    const r = s.input({ type: 'debug', op: 'call', fn: CAP_EXIF_SETUP, entry: 0x6030fe44, stops: [0x6030fe4f], frame: [0, 4],
      stack: ['scratch'], restore: true, scratch: CAP_SIZE + 64, limit: 1000, mem: [['scratch', cap.toString('hex')]], read: [['scratch+3076', 2]] });
    assert.equal(r.debug?.end, 'stop', JSON.stringify(r.debug));
    got.push(Buffer.from(r.debug.reads[0].hex, 'hex').readInt16LE(0));
  }
  assert.deepEqual(got, [-2, -2, -1, 0, 1], 'NoiseFilter tag for rows Look (record 2 = Off) / Off / Low / Std / Camera (High)');
  setRows(s, {});
  console.log(`[PASS] NoiseFilter tag cap+3076, rows Look/Off/Low/Std/Camera -> ${got.join('/')} (latched value, no extra hook)`);
}

// ---- 3. 16-look session -----------------------------------------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARDS[16], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const tpl = buildCapTemplate(s);
    const savedCopied = s.step(`read:${hex(READY_HI)}:1`).hex;

    // Natural / boot mode (non-ART, non-CC) -> stock
    const nat = callExifSetup(s, tpl);
    assert.ok(nat.livePm !== 9 && nat.livePm < 100, `expected non-ART/CC boot pm, got ${nat.livePm}`);
    assertExifMatch('16-looks Natural', nat, null);
    console.log(`[PASS] Natural (pm=${nat.livePm}): ImageDescription=NULs, UserComment=spaces`);

    // Color Creator hue=2 -> look[2]
    toCC(s);
    assert.equal(s.step('SET:617=2').ok, true);
    assert.equal(getProp(s, 0x9481), 9, 'expected CC pm=9');
    assert.equal(getProp(s, 0xe8f1), 2, 'expected CC hue=2');
    const cc = callExifSetup(s, tpl);
    assertExifMatch('16-looks CC hue=2', cc, LOOK_NAMES[2], ccRecipe());
    for (const [v, h, sd] of [[-4, 7, -7], [3, -1, 2]]) {
      setDial(s, 618, v); setDial(s, 383, h); setDial(s, 384, sd);
      const c = callExifSetup(s, tpl);
      assertExifMatch(`CC ${v}/${h}/${sd}`, c, LOOK_NAMES[2], ccRecipe(v, h, sd));
      console.log(`[PASS] Color Creator dials: "${c.userComment.toString('ascii', 8).trimEnd()}"`);
    }
    for (const sid of [618, 383, 384]) setDial(s, sid, 0);
    console.log(`[PASS] Color Creator (pm=9, hue=2): "${LOOK_NAMES[2]}"`);

    const nav = makeNav(s);

    // ART slot 0 (Pop Art I, pm=100, var=1) -> look[0]
    nav(0);
    assert.equal(getProp(s, 0x9481), 100);
    const art0 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 0', art0, LOOK_NAMES[0], artRecipe(0));
    const copRet = checkSiteReturn(s, tpl);
    console.log(`[PASS] ART slot 0 (pm=100, var=1): "${LOOK_NAMES[0]}" (0x5ef1 d0=${copRet} preserved)`);

    // Mismatched cap+24045 != prop(0x9481) while in ART slot 0 -> stock
    const mis = callExifSetup(s, tpl, { capPm: 2 });
    assertExifMatch('16-looks cap+24045 mismatch', mis, null);
    console.log('[PASS] cap+24045 != prop(0x9481) mismatch: stock NULs/spaces (playback edit guard)');

    // Section gate closed while in ART slot 0 -> stock
    const gated = callExifSetup(s, tpl, { closeGate: true, savedCopied });
    assertExifMatch('16-looks gate closed', gated, null);
    console.log('[PASS] READY_HI gate closed: stock NULs/spaces');

    // ART slot 7 (Grainy Film II, pm=104, var=2) -> look[7]
    nav(7);
    assert.equal(getProp(s, 0x9481), 104);
    const art7 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 7', art7, LOOK_NAMES[7], artRecipe(7));
    console.log(`[PASS] ART slot 7 (pm=104, var=2): "${LOOK_NAMES[7]}"`);

    // ART slot 15 (15-char look name) -> look[15]
    nav(15);
    const art15 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 15 (15 chars)', art15, LOOK_NAMES[15], artRecipe(15));
    ROW_CASES(s, tpl, nav);
    noiseFilterTag(s, tpl, nav);
    console.log(`[PASS] ART slot 15 (15-char name): "${LOOK_NAMES[15]}"`);

    assert.equal(s.close().ok, true);
  } catch (e) { try { s.close(); } catch {} throw e; }
}

// ---- 4. 4-look session (unassigned slot 7) ----------------------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARDS[4], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const tpl = buildCapTemplate(s);
    toCC(s);
    const nav = makeNav(s);
    nav(0);
    assertExifMatch('4-looks ART slot 0', callExifSetup(s, tpl), LOOK_NAMES[0], artRecipe(0));
    nav(7);
    assertExifMatch('4-looks ART slot 7 unassigned', callExifSetup(s, tpl), null);
    console.log('[PASS] 4-look LOOKS.BIN: slot 0 tagged, unassigned slot 7 stays stock');
    assert.equal(s.close().ok, true);
  } catch (e) { try { s.close(); } catch {} throw e; }
}

// ---- 5. No LOOKS.BIN session (sd_state=0) -----------------------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARDS.none, say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const tpl = buildCapTemplate(s);
    toCC(s);
    const nav = makeNav(s);
    nav(0);
    assertExifMatch('no-LOOKS ART slot 0', callExifSetup(s, tpl), null);
    console.log('[PASS] no LOOKS.BIN (sd_state=0): ART slot 0 stays stock');
    assert.equal(s.close().ok, true);
  } catch (e) { try { s.close(); } catch {} throw e; }
}

// ---- 6. Write bound: the same build with the field end lowered from cap+1785 to cap+1700 -----------------------
{
  const cut = JSON.parse(JSON.stringify(spec));
  const e = cut.edits.find((x) => Number(x.addr) === codeAddr);
  const END = 'fac3f906';                                // add 1785,d3
  assert.equal(e.new.split(END).length, 2, 'expected one `add 1785,d3`');
  e.new = e.new.replace(END, 'fac3a406');                // add 1700,d3
  const f = tp('cut.json');
  fs.writeFileSync(f, JSON.stringify(cut));
  const s = await openSession({ model: 'E140', patch: [f], card: CARDS[16], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const tpl = buildCapTemplate(s);
    toCC(s);
    makeNav(s)(0);
    const full = expectedUserComment(LOOK_NAMES[0], artRecipe(0));
    assert.ok(full.toString('ascii', 8).trimEnd().length > 32, 'test text must be longer than the lowered field');
    tpl.fill(0x7e, 1700, 1785);
    const got = callExifSetup(s, tpl).userComment;
    assert.deepEqual(got.subarray(0, 40), full.subarray(0, 40));
    assert.ok(got.subarray(40).every((b) => b === 0x7e), 'write past the end of the field');
    console.log('[PASS] write bound: text cut at the end of the field, nothing written past it');
    assert.equal(s.close().ok, true);
  } catch (err) { try { s.close(); } catch {} throw err; }
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log('verify_exif_name_emu: PASS (emulator-only)');
