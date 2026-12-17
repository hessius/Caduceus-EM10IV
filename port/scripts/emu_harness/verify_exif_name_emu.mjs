#!/usr/bin/env node
/**
 * om-emu verifier for feature_exif_name (still-capture EXIF look name). All results emulator-only.
 *
 * Hooks cap_exif_setup @ 0x60310cb4 (via a Sec 1/2 section gate) and writes:
 *   - ImageDescription (0x010E, cap+1448..1479, 32 B): <name>, NUL-padded
 *   - UserComment      (0x9286, cap+1660..1784, 125 B): 8 NULs + "Caduceus <name>", space-padded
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
 *      - Gate closed (COPIED_HI bit 0 cleared) while ART slot 0 active -> all NULs / all spaces
 *   3. 4-look LOOKS.BIN: ART slot 7 (unassigned) -> all NULs / all spaces; slot 0 -> look[0].name.
 *   4. No LOOKS.BIN (sd_state=0): ART slot 0 -> all NULs / all spaces.
 *   5. Copyright-enable prop (0x5ef1) return value in d0 and callee-saved regs (d2/d3/a2/a3/sp) preserved.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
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
const COPIED_HI = 0xa272e475;

const LOOK_NAMES = [
  'Portra 400',
  'Velvia Pop',
  'Classic Chrome',
  'Diag Shift',
  'Kodachrome 64',
  'CineStill 800T',
  'Split Glow',
  'Grainy Sim 7',
  'Look 08',
  'Look 09',
  'Look 10',
  'Look 11',
  'Look 12',
  'Look 13',
  'Look 14',
  'FifteenCharName',
];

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
const secOf = (a) => (
  a >= 0x60210078 && a < 0x60210800 ? 1 :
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
assert.ok(gateEdit.new.startsWith('fe0275e472a201'), 'gate must test COPIED bit via btst 1,(0xa272e475)');
const codeEdit = spec.edits.find((e) => (e.why || '').includes('feature_exif_name code'));
assert.ok(codeEdit, 'feature_exif_name code edit missing');
const codeAddr = Number(codeEdit.addr);
assert.ok(codeAddr >= 0x61225000 && codeAddr < 0x61227000, `code ${hex(codeAddr)} outside v2 reloc window`);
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
looks = []
for i, nm in enumerate(names):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    l['name'] = nm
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

function expectedUserComment(name) {
  const buf = Buffer.alloc(125, 0x20);
  buf.fill(0, 0, 8);
  if (name) Buffer.from(`Caduceus ${name.slice(0, 15)}`, 'ascii').copy(buf, 8);
  return buf;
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

function callExifSetup(s, template, { capPm, closeGate = false, savedCopied = null } = {}) {
  const cap = Buffer.from(template);
  const livePm = getProp(s, 0x9481);
  cap[24045] = capPm !== undefined ? capPm : (livePm & 0xff);
  const mem = [['scratch', cap.toString('hex')]];
  if (closeGate) {
    mem.push([hex(COPIED_HI), (parseInt(savedCopied, 16) & 0xfe).toString(16).padStart(2, '0')]);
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
    read: [['scratch+1448', 32], ['scratch+1660', 125]],
  });
  assert.equal(r.debug?.ok, true, `cap_exif_setup failed: ${JSON.stringify(r.debug)}`);
  assert.equal(r.debug.end, 'stop', `expected stop at ${hex(EXIF_POST)}, got ${r.debug.end}`);
  for (const [k, v] of [['d2', 0x22222222], ['d3', 0x33333333], ['a2', 0x44444444], ['a3', 0x55555555]]) {
    assert.equal(r.debug.regs[k] >>> 0, v, `${k} clobbered: ${r.debug.regs[k]}`);
  }
  return {
    imgDesc: Buffer.from(r.debug.reads[0].hex, 'hex'),
    userComment: Buffer.from(r.debug.reads[1].hex, 'hex'),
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

function assertExifMatch(label, res, wantName) {
  assert.deepEqual(res.imgDesc, expectedImgDesc(wantName), `${label}: ImageDescription mismatch (got ${JSON.stringify(res.imgDesc.toString('ascii'))})`);
  assert.deepEqual(res.userComment, expectedUserComment(wantName), `${label}: UserComment mismatch (got ${JSON.stringify(res.userComment.toString('ascii'))})`);
}

// ---- 3. 16-look session -----------------------------------------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARDS[16], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const tpl = buildCapTemplate(s);
    const savedCopied = s.step(`read:${hex(COPIED_HI)}:1`).hex;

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
    assertExifMatch('16-looks CC hue=2', cc, LOOK_NAMES[2]);
    console.log(`[PASS] Color Creator (pm=9, hue=2): "${LOOK_NAMES[2]}"`);

    const nav = makeNav(s);

    // ART slot 0 (Pop Art I, pm=100, var=1) -> look[0]
    nav(0);
    assert.equal(getProp(s, 0x9481), 100);
    const art0 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 0', art0, LOOK_NAMES[0]);
    const copRet = checkSiteReturn(s, tpl);
    console.log(`[PASS] ART slot 0 (pm=100, var=1): "${LOOK_NAMES[0]}" (0x5ef1 d0=${copRet} preserved)`);

    // Mismatched cap+24045 != prop(0x9481) while in ART slot 0 -> stock
    const mis = callExifSetup(s, tpl, { capPm: 2 });
    assertExifMatch('16-looks cap+24045 mismatch', mis, null);
    console.log('[PASS] cap+24045 != prop(0x9481) mismatch: stock NULs/spaces (playback edit guard)');

    // Section gate closed while in ART slot 0 -> stock
    const gated = callExifSetup(s, tpl, { closeGate: true, savedCopied });
    assertExifMatch('16-looks gate closed', gated, null);
    console.log('[PASS] COPIED_HI gate closed: stock NULs/spaces');

    // ART slot 7 (Grainy Film II, pm=104, var=2) -> look[7]
    nav(7);
    assert.equal(getProp(s, 0x9481), 104);
    const art7 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 7', art7, LOOK_NAMES[7]);
    console.log(`[PASS] ART slot 7 (pm=104, var=2): "${LOOK_NAMES[7]}"`);

    // ART slot 15 (15-char look name) -> look[15]
    nav(15);
    const art15 = callExifSetup(s, tpl);
    assertExifMatch('16-looks ART slot 15 (15 chars)', art15, LOOK_NAMES[15]);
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
    assertExifMatch('4-looks ART slot 0', callExifSetup(s, tpl), LOOK_NAMES[0]);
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

fs.rmSync(TMP, { recursive: true, force: true });
console.log('verify_exif_name_emu: PASS (emulator-only)');
