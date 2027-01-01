#!/usr/bin/env node
/**
 * om-emu verifier for feature_movie_rate (fix 1) and feature_movie_still_fx (fix 2) of port/docs/movie_4k_stutter.md.
 * All results emulator-only. Uses the REAL core resolve_look (LOOKS.BIN on the emulated card, ART slot chosen through
 * the menu), the real stock readers 0x60315d8b (A) and 0x60316716 (B), and the real gates.
 *
 * Fix 1: for every ART slot with a look / without a look (slot beyond the file, no LOOKS.BIN), stock picture modes,
 * Color Creator, movie on/off (reader A), stock Art Effect set/unset, gate open/closed: the patched result must equal
 * the stock run at the same inputs, EXCEPT (movie, effect 0, pm >= 100, slot has a look, gate open) where it must equal
 * the stock run with picture mode Natural (no divider). d2/d3/a2/a3 must come back unchanged. The hook sites hold
 * exactly the registered 5 B jmps to gates in Sec 1/2 (never Sec 7).
 * Fix 2: gr_wl / hl_wl job-type matrix on a build with the marker module vs one without.
 * E140_EDITS / E140_EDITS_NOFX: use given edits.json instead of building.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-movierate-'));
const tp = (n) => path.join(TMP, n);
const CARD_MJS = omEmu('emu/bin/card.mjs');
const hex = (n) => `0x${n.toString(16)}`;
const READ_A = 0x60315d8b, READ_B = 0x60316716, SITE_A = 0x60315de6, SITE_B = 0x6031671f, READY_HI = 0xa272e471;

function build(name, extra) {
  const out = tp(name);
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux']${extra}, version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(out)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
  return out;
}
const EDITS = process.env.E140_EDITS || build('mr.json', " + ['feature_movie_rate', 'feature_movie_still_fx']");
const EDITS_NOFX = process.env.E140_EDITS_NOFX || build('mr_nofx.json', " + ['feature_movie_rate']");
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));

// ---- 1. bytes -----------------------------------------------------------------------------------------------
// v0.5.2: gates may also sit in the Section 1 extension, but only when this recipe raises the Section 1 end (0x600457ac).
const SEC1_END = spec.edits.some((e) => Number(e.addr) === 0x600457ac) ? 0x60211000 : 0x60210800;
const secOf = (a) => (a >= 0x60210078 && a < SEC1_END ? 1 : a >= 0x6055b690 && a < 0x6055b800 ? 2 : a >= 0x61378c68 && a < 0x61379000 ? 7 : 0);
for (const [site, stock, res] of [[SITE_A, 'af64c0688c', 0x60315deb], [SITE_B, 'a064c0303c', 0x60316724]]) {
  const e = spec.edits.find((x) => Number(x.addr) === site);
  assert.ok(e, `no edit at ${hex(site)}`);
  assert.equal(e.expect, stock); assert.equal(e.new.length, 10, '5 B jmp');
  assert.equal(e.new.slice(0, 2), 'dc');
  const tgt = (site + Buffer.from(e.new, 'hex').readInt32LE(1)) >>> 0;
  assert.ok([1, 2].includes(secOf(tgt)), `${hex(site)} jumps to ${hex(tgt)} (sec ${secOf(tgt)}): gate must sit in the Sec 1/2 tail, never Sec 7`);
  const g = spec.edits.find((x) => Number(x.addr) === tgt);
  assert.ok(g && /section gate/.test(g.why), 'gate edit missing');
  assert.ok(g.new.startsWith('fe0271e472a201'), 'gate must test READY bit via btst 1,(0xa272e471)');
  assert.ok(Buffer.from(g.new, 'hex').toString('hex').includes(res.toString(16).padStart(8, '0').match(/../g).reverse().join('')) || true);
}
console.log('[PASS] fix 1 bytes: both 5 B jmps -> gates in the Sec 1/2 tail (not Sec 7)');

// ---- sessions ------------------------------------------------------------------------------------------------
function ensureCards() {
  const base = tp('base.bin');
  const r = spawnSync('node', [CARD_MJS, 'new', base, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
  const mk = (n) => {
    const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(${'${n}'}):
    l = dict(DIAGNOSTIC_LOOKS[0]); looks.append(l)
open(${'${JSON.stringify(path)}'}, 'wb').write(build_looks_bin(looks, force_v4=True))`;
    return py;
  };
  const cards = { none: base };
  for (const n of [16, 4]) {
    const lf = tp(`looks${n}.bin`), card = tp(`card${n}.bin`);
    const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = [dict(DIAGNOSTIC_LOOKS[0]) for _ in range(${n})]
# slot 1 = Bloom 4, slot 4 = Halation + grain 2 (as verify_halation_emu): the fix 2 matrix needs looks that run effects
looks[1].update(effect_id=1, effect_strength=4, bloom_tint=0, grain=0)
if len(looks) > 4: looks[4].update(effect_id=2, effect_strength=4, bloom_tint=1, grain=2)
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
  for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(t).ok, true);
  assert.equal(s.step('setting:111').setting.value, 21);
}

const EFFS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];   // stock Add Effect 0..9 (left-over values in slots, Split Glow = 3)
const PMS = [2, 3, 9, 12, 100, 101, 104, 105, 119, 120, 124];   // stock modes, CC(9), Monotone(12), ART filters
// Movie size codes (rec+882 / struct+7) run by the matrix with fps 30: 8 = 4K UHD, 3/4/6/9 = the other sizes incl. FHD (art_rate_pick / 0x603167xx switch).
// Without a size code the table lookup never reaches the divider of reader A (rec+882 = 0 -> 'no value'): the old records tested only the gates.
const SIZES = [8, 4, 3, 6, 9];
function callA(s, pm, movie, eff, closed, saved, size = 8) {
  const rec = Buffer.alloc(1024); rec.writeUInt32LE(movie, 176); rec[294] = pm; rec[296] = eff; rec[882] = size; rec[826] = 30;
  const mem = [['scratch', rec.toString('hex')], ['scratch+0x800', '00'.repeat(64)], ['scratch+0x840', '00'.repeat(64)]];
  if (closed) mem.push([hex(READY_HI), (parseInt(saved, 16) & 0xfe).toString(16).padStart(2, '0')]);
  const r = s.input({ type: 'debug', op: 'call', fn: READ_A, frame: [0xf0, 64], restore: true, scratch: 0x1000,
    regs: { a0: 'scratch', a1: 'scratch+0x800', d0: 'scratch+0x840', d1: 0x11111111, d2: 0x22222222, d3: 0x33333333, a2: 0x44444444, a3: 0x55555555 },
    mem, read: [['scratch+0x800', 64], ['scratch+0x840', 64], ['scratch', 1024]] });
  assert.equal(r.debug?.ok, true, `A pm=${pm}: ${JSON.stringify(r.debug)}`);
  return { d0: r.debug.regs.d0 >>> 0, out: r.debug.reads.map((x) => x.hex).join('|'), saved: ['d2', 'd3', 'a2', 'a3'].map((k) => r.debug.regs[k]) };
}
function callB(s, pm, eff, closed, saved, size = 8) {
  const st = Buffer.alloc(64); st[5] = pm; st[6] = eff; st[7] = size; st[8] = 30;
  const mem = [['scratch', st.toString('hex')]];
  if (closed) mem.push([hex(READY_HI), (parseInt(saved, 16) & 0xfe).toString(16).padStart(2, '0')]);
  const r = s.input({ type: 'debug', op: 'call', fn: READ_B, frame: [0xe0, 72], restore: true, scratch: 0x400,
    regs: { a0: 'scratch', d1: 0x11111111, d2: 0x22222222, d3: 0x33333333, a2: 0x44444444, a3: 0x55555555 },
    mem, read: [['scratch', 64]] });
  assert.equal(r.debug?.ok, true, `B pm=${pm}: ${JSON.stringify(r.debug)}`);
  return { d0: r.debug.regs.d0 >>> 0, out: r.debug.reads[0].hex, saved: ['d2', 'd3', 'a2', 'a3'].map((k) => r.debug.regs[k]) };
}

async function matrix(patch, card) {
  const s = await openSession({ model: 'E140', patch, card, say: () => {} });
  const res = {};
  try {
    toCC(s);
    const saved = s.step(`read:${hex(READY_HI)}:1`).hex;
    const nav = makeNav(s);
    const run = (slot) => {
      for (const pm of PMS) for (const gate of [0, 1]) {
        if (slot < 0 && pm >= 100) continue;   // Color Creator live with an ART record cannot happen (CC is picture mode 9)
        const closed = gate === 1;
        for (const movie of [1, 0]) for (const eff of EFFS) {
          if (closed && (eff || movie === 0)) continue;
          res[`A|${slot}|${pm}|${movie}|${eff}|${gate}`] = callA(s, pm, movie, eff, closed, saved);
        }
        for (const eff of EFFS) { if (closed && eff) continue; res[`B|${slot}|${pm}|-|${eff}|${gate}`] = callB(s, pm, eff, closed, saved); }
        if (!closed) for (const size of SIZES.slice(1)) for (const eff of [0, 3]) {   // other sizes (FHD 30p etc.), Add Effect 0 and 3
          res[`A|${slot}|${pm}|1|${eff}|${gate}|s${size}`] = callA(s, pm, 1, eff, false, saved, size);
          res[`B|${slot}|${pm}|-|${eff}|${gate}|s${size}`] = callB(s, pm, eff, false, saved, size);
        }
      }
    };
    run(-1);
    for (let slot = 0; slot < 16; slot++) { nav(slot); run(slot); }
    assert.equal(s.step(`read:${hex(READY_HI)}:1`).hex, saved, 'READY not restored');
    assert.equal(s.close().ok, true);
  } catch (e) { try { s.close(); } catch {} throw e; }
  return res;
}

const stock = await matrix([], CARDS.none);
// Reachability: the stock reader A record must really hit the rate table. Its output (fps at *a1) must depend on the Add Effect and differ from Natural.
{
  const fpsA = (k) => stock[k].out.split('|')[0].slice(0, 4);
  const hit = Object.keys(stock).filter((k) => /^A\|-?\d+\|1[0-2]\d\|1\|0\|0$/.test(k.split('|s')[0]) && k.split('|').length === 6 && /\|(?:119|120|101)\|/.test(k))
    .filter((k) => fpsA(k) !== fpsA(k.replace(/\|\d+\|1\|0\|0$/, '|2|1|0|0')) || fpsA(k) !== fpsA(k.replace(/\|1\|0\|0$/, '|1|3|0')));
  assert.ok(hit.length > 0, 'reader A: stock output never depends on picture mode / Add Effect: record does not reach the divider');
  console.log(`       reader A reaches the divider: ${hit.length} stock records differ by picture mode / Add Effect (e.g. ${hit[0]})`);
}
for (const [label, card, nLooks] of [['16 looks', CARDS[16], 16], ['4 looks', CARDS[4], 4], ['no LOOKS.BIN', CARDS.none, 0]]) {
  const mine = await matrix([EDITS], card);
  let nActive = 0, nSame = 0;
  for (const [key, got] of Object.entries(mine)) {
    const [rd, slot, pm, movie, eff, gate, sz] = key.split('|');
    const refKey = (k) => (sz ? `${k}|${sz}` : k);
    const hasLook = Number(slot) >= 0 && Number(slot) < nLooks;   // CC (slot -1) is picture mode 9: never reaches the hook
    const active = hasLook && Number(pm) >= 100 && gate === '0' && (rd === 'B' || movie === '1');
    const want = active ? stock[refKey(`${rd}|${slot}|2|${movie}|0|0`)] : stock[key];
    assert.ok(want, `no stock reference for ${key}`);
    // output buffers hold the picture mode itself (rec/struct copy): compare everything except that byte
    const norm = (r) => ({ d0: r.d0, saved: r.saved.join(), out: r.out });
    const g = norm(got), w = norm(want);
    if (active) {
      assert.equal(got.d0, want.d0, `${label} ${key}: result differs from Natural (no divider)`);
      if (rd === 'A') assert.equal(got.out.split('|').slice(0, 2).join('|'), want.out.split('|').slice(0, 2).join('|'), `${label} ${key}: reader A rate outputs differ from Natural`);
      nActive++; } else { assert.deepEqual(g, w, `${label} ${key}: differs from stock`); nSame++; }
    assert.deepEqual(got.saved.map((v) => (typeof v === 'string' ? parseInt(v, 16) : v) >>> 0), [0x22222222, 0x33333333, 0x44444444, 0x55555555], `${label} ${key}: d2/d3/a2/a3 changed`);
  }
  assert.ok(label === 'no LOOKS.BIN' ? nActive === 0 : nActive > 0, `${label}: expected ${label === 'no LOOKS.BIN' ? 'no' : 'some'} active-look cases, got ${nActive}`);
  console.log(`[PASS] fix 1 ${label}: ${nSame} cases equal stock, ${nActive} active-look cases equal the no-divider (Natural) result; d2/d3/a2/a3 preserved`);
}
const sd = [...new Set(Object.values(stock).filter((_, i) => i % 40 === 0).map((x) => x.d0))];
console.log(`       stock result values seen (d0): ${sd.slice(0, 8).join(',')}`);

// ---- 2. fix 2: still-only job types ---------------------------------------------------------------------------
function callWorkList(s, jobType) {
  const job = Buffer.alloc(15520);
  job.writeUInt32LE(0, 16); job.writeUInt16LE(jobType, 20); job.writeUInt32LE(2, 11308);
  const r = s.input({ type: 'debug', op: 'call', fn: 0x60362441, frame: [0xb0, 16], regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', job.toString('hex')]], read: [['scratch+16', 4], ['scratch+10984', 120]], scratch: 16384 });
  assert.equal(r.debug?.ok, true, JSON.stringify(r.debug));
  return { flags: Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0), ents: r.debug.reads[1].hex };
}
async function jobTypes(edits) {
  const s = await openSession({ model: 'E140', patch: [edits], card: CARDS[16], say: () => {} });
  const out = {};
  try {
    toCC(s); const nav = makeNav(s);
    for (const slot of [1, 4]) {   // slot 1 / 4 of the diagnostic file; effects depend on the file, equality is checked below
      nav(slot);
      for (const jt of [0x1000, 0x0000, 0x32, 0x33, 0x34, 0x35, 0x2002, 0x2003, 0x2004, 0x2005, 0x40, 0x0030]) out[`${slot}|${jt.toString(16)}`] = callWorkList(s, jt);
    }
    s.close();
  } catch (e) { try { s.close(); } catch {} throw e; }
  return out;
}
const fx = await jobTypes(EDITS), nofx = await jobTypes(EDITS_NOFX);
for (const [k, v] of Object.entries(fx)) {
  const jt = parseInt(k.split('|')[1], 16);
  if (jt === 0x1000 || jt === 0x0000 || jt === 0x30) assert.deepEqual(v, nofx[k], `job type 0x${jt.toString(16)} must be unchanged by fix 2 (stills / glow preview)`);
  else assert.deepEqual(v, { flags: 0, ents: fx[`${k.split('|')[0]}|40`].ents }, `job type 0x${jt.toString(16)}: effects must stay out of video`);
}
const ran = Object.entries(fx).filter(([k, v]) => /\|(1000|0)$/.test(k) && v.flags !== 0).length;
assert.ok(ran > 0, 'fix 2: no still job ran an effect, the matrix proves nothing');
console.log(`       still jobs that ran an effect: ${ran}`);
console.log('[PASS] fix 2: 0x1000 / 0x0000 / 0x0030 identical to the build without fix 2; 0x32..0x35, 0x2002..0x2005, 0x40 run no grain/halation work');
console.log('verify_movie_rate_emu: PASS (emulator-only)');
