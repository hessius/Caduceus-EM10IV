#!/usr/bin/env node
/**
 * Direct MN10300 execution verifier for #113 Bloom / Clarity ("Glow") in the ART-UX build
 * (feature_art_ux + feature_halation + feature_halation_cpu), om-emu. All results emulator-only.
 *
 *   1. ART submenu wiring: page 412 popup descriptor (0x611bd65c) -> "Glow" header + 5 values,
 *      OSD strings 0x7f25..0x7f28, Layer-1 item / Layer-3 action [1, 890, 0, 8, 412, 0].
 *   2. Glow channel (sid 890 = prop 0xdd71 idx3: Look / Off / Bloom / Bloom+ / Clarity) on the
 *      real Combiner 11 (0x603adcb8) / 12 (0x603add06) through the weight hook:
 *        Look = the look's own Bloom / Clarity, Off = neutral, Bloom = w 881, Bloom+ = w 748,
 *        Clarity = C11 1260 (signed B -236) / C12 neutral.
 *   3. Glow and Halation (sid 463) are independent and stack: Halation Off keeps a look's Bloom,
 *      Glow Bloom + Halation Med -> C11 w 881 + CPU halo stage 0x12; Glow Off keeps a look's halo.
 *   4. Live view (stills LV job type 0x0030): Glow resolving to Bloom sets job+16 |= 0x80 and the
 *      ART builder pushes the stock LV Soft Focus entry; Clarity, Halation, Glow Off, types
 *      0x0031 / 0x0130, a prior flag and a missing LOOKS.BIN stay stock. No grain handoff in LV.
 *   5. Live Picture Mode -> right -> Glow row picker writes sid 890.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const EDITS = process.env.E140_EDITS || path.join(ROOT, 'firmware/builds/caduceus_both_full_ux/edits.json');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-glow-'));
const BASE_CARD = path.join(TMP, 'base_card.bin');
const CARD = path.join(TMP, 'glow_card.bin');
const LOOKS = path.join(TMP, 'glow_looks.bin');

const C11 = 0x603adcb8;
const C12 = 0x603add06;
const COMB_DISPATCH = 0x603ad92e;
const WORKLIST = 0x60362441;
const SF_FINAL_STOCK = 0x6036ae23;
const SF_INTERMEDIATE = 0x6036aca8;
const SF_PASS_1 = 0x6036ac36;          // still classes 0..3: reduce pass
const LV_SF_ENTRIES = [0x6036b00d, 0x6036ae94]; // LV classes 4..8: single Soft Focus entry (C12)
const GF_DEV_ENTRY = 0x60368bb8;
const PROP_HAL = 0xdd71;
const PROP_GRAIN = 0xdd61;
const GLOW_POPUP_DESC = 0x611bd65c;

// slot = ART filter order: 0 Pop Art I, 1 Pop Art II, 2 Soft Focus, 3 Pale&Light I, 4 Pale&Light II, 5 Light Tone
const LOOK_SPECS = [
  { name: 'Plain',      grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 0
  { name: 'Bloom4',     grain: 0, effect_id: 1, effect_strength: 4, bloom_tint: 0 }, // 1
  { name: 'Clarity4',   grain: 0, effect_id: 3, effect_strength: 4, bloom_tint: 0 }, // 2
  { name: 'HaloRed3',   grain: 0, effect_id: 2, effect_strength: 3, bloom_tint: 1 }, // 3
  { name: 'BloomAmber', grain: 0, effect_id: 1, effect_strength: 4, bloom_tint: 2 }, // 4
  { name: 'GrainBloom', grain: 2, effect_id: 1, effect_strength: 2, bloom_tint: 0 }, // 5
  { name: 'Plain2',     grain: 0, effect_id: 0, effect_strength: 0, bloom_tint: 0 }, // 6
];

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}: ${r.stderr}`);
  return r;
}

function makeCards() {
  run('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force']);
  fs.copyFileSync(BASE_CARD, CARD);
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
specs = ${JSON.stringify(LOOK_SPECS)}
looks = []
for i, sp in enumerate(specs):
    l = dict(DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)])
    l.update(sp)
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  run('python3', ['-c', py]);
  run('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN']);
}

function readBuf(s, addr, len) {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(r.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)} failed`);
  return Buffer.from(r.debug.hex, 'hex');
}

function readUtf16(s, addr) {
  const b = readBuf(s, addr, 64);
  let out = '';
  for (let i = 0; i < 32; i++) {
    const ch = b.readUInt16LE(i * 2);
    if (!ch) break;
    out += String.fromCharCode(ch);
  }
  return out;
}

function osdStr(s, id) {
  const r = s.input({ type: 'debug', op: 'call', fn: 0x60d0c550, frame: [0x80, 8], regs: { d0: id } });
  assert.equal(r.debug?.end, 'return', `osd_string_get(0x${id.toString(16)}) failed`);
  return readUtf16(s, parseInt(r.debug.regs.a0, 16) >>> 0);
}

function makeJobBuf({ key = 2, jobType = 0x1000, flags = 0, jobClass = 0 } = {}) {
  const job = Buffer.alloc(15520);
  job.writeUInt32LE(flags >>> 0, 16);
  job.writeUInt16LE(jobType & 0xffff, 20);
  job.writeUInt32LE(key >>> 0, 11308);
  job.writeUInt8(jobClass & 0xff, 11341);
  return job;
}

if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}; run build_em10iv.py --package-all first`);
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const sfEdit = spec.edits.find((e) => (e.why || '').includes('hook SF final work-list word'));
assert.ok(sfEdit, 'edits.json lacks the feature_halation_cpu SF final hook');
const HLC_SF_FINAL = Buffer.from(sfEdit.new, 'hex').readUInt32LE(0);

makeCards();
console.log('=== verify_glow_emu ===');

function helpers(s) {
  const probe = s.input({ type: 'debug', op: 'call', fn: 0x603624fd, frame: [0x20, 8], regs: { a0: 'scratch' }, scratch: 16384 });
  assert.equal(probe.debug?.ok, true, 'scratch probe failed');
  const base = parseInt(probe.debug.regs.a0, 16) >>> 0;

  const setProp = (key, idx, val) => {
    const r = s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: key, d1: idx, a0: 0, a1: val } });
    assert.equal(r.debug?.end, 'return', `prop_setter(0x${key.toString(16)},${idx}) failed`);
    const g = s.input({ type: 'debug', op: 'call', fn: 0x6005e96f, frame: [0xc0, 12], regs: { d0: key, d1: idx, a0: 0 } });
    assert.equal(parseInt(g.debug.regs.d0, 16) >>> 0, val, `prop 0x${key.toString(16)}[${idx}] readback`);
  };
  const sliders = ({ grain = 0, halation = 0, color = 0, glow = 0 } = {}) => {
    setProp(PROP_GRAIN, 0, grain);
    setProp(PROP_HAL, 0, halation);
    setProp(PROP_HAL, 2, color);
    setProp(PROP_HAL, 3, glow);
  };

  // Real combiner dispatcher: req+1838 0x0402 -> Combiner 11, 0x0403 -> Combiner 12 (key 2 = ART Natural).
  const comb = (fn) => {
    const ctxAddr = base;
    const reqAddr = (base + 0x100) >>> 0;
    const bankAddr = (base + 0x900) >>> 0;
    const ctx = Buffer.alloc(64);
    ctx.writeUInt32LE(reqAddr, 4);
    ctx.writeUInt32LE((bankAddr - 7364) >>> 0, 8);
    ctx.writeUInt32LE(2, 52);
    const req = Buffer.alloc(1900);
    req.writeUInt16LE(fn === C11 ? 0x0402 : 0x0403, 1838);
    const r = s.input({
      type: 'debug', op: 'call', fn: COMB_DISPATCH, frame: [0xf0, 24], limit: 400000,
      regs: { a0: ctxAddr, d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [[ctxAddr, ctx.toString('hex')], [reqAddr, req.toString('hex')], [bankAddr, Buffer.alloc(200).toString('hex')]],
      read: [[bankAddr, 192]],
    });
    assert.equal(r.debug?.ok, true, `combiner 0x${fn.toString(16)} failed: ${JSON.stringify(r.debug?.error)}`);
    const b = Buffer.from(r.debug.reads[0].hex, 'hex');
    return { aY: b.readInt16LE(92), aCb: b.readInt16LE(94), aCr: b.readInt16LE(96), bY: b.readInt16LE(136), bCb: b.readInt16LE(138), bCr: b.readInt16LE(140) };
  };
  const c11w = () => comb(C11).aY;

  const worklist = (opts) => {
    const job = makeJobBuf(opts);
    const r = s.input({
      type: 'debug', op: 'call', fn: WORKLIST, frame: [0xb0, 16], limit: 400000,
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]],
      read: [['scratch+16', 4], ['scratch+10984', 120], ['scratch+11308', 8]],
      scratch: 16384,
    });
    assert.equal(r.debug?.end, 'return', `work-list call failed: ${JSON.stringify(r.debug?.error)}`);
    const ents = Buffer.from(r.debug.reads[1].hex, 'hex');
    const meta = Buffer.from(r.debug.reads[2].hex, 'hex');
    const count = meta.readUInt16LE(6);
    return {
      flags: Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0),
      key: meta.readUInt32LE(0),
      entries: Array.from({ length: Math.min(count, 10) }, (_, i) => ents.readUInt32LE(i * 12)),
      ret: parseInt(r.debug.regs.d0, 16) & 0xffff,
    };
  };
  const lv = (extra = {}) => worklist({ jobType: 0x0030, jobClass: 8, ...extra });

  const stage = () => {
    const job = makeJobBuf({ flags: 0x80 });
    const r = s.input({
      type: 'debug', op: 'call', fn: HLC_SF_FINAL, frame: [0xf0, 32], limit: 400000,
      stops: [SF_FINAL_STOCK, SF_INTERMEDIATE],
      regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
      mem: [['scratch', job.toString('hex')]], scratch: 16384,
    });
    assert.equal(r.debug?.end, 'stop', `hlc_sf_final expected a stop, got ${r.debug?.end}`);
    const pc = parseInt(r.debug.regs.pc, 16) >>> 0;
    if (pc !== SF_INTERMEDIATE) return 0;
    return readBuf(s, (parseInt(r.debug.regs.sp, 16) >>> 0) + 8, 4).readUInt32LE(0);
  };
  return { setProp, sliders, comb, c11w, worklist, lv, stage };
}

const hasLvSf = (wl) => LV_SF_ENTRIES.some((e) => wl.entries.includes(e));

// Pass 1: active LOOKS.BIN
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:800');
    const h = helpers(s);

    // 1. Menu wiring (static, read from the patched image)
    const desc = readBuf(s, GLOW_POPUP_DESC, 24);
    assert.equal(desc.readUInt32LE(0), 0x70, 'page 412 popup descriptor id 0x70');
    const hdr = readBuf(s, desc.readUInt32LE(4), 8);
    assert.equal(hdr.readUInt32LE(0), 0x7f250004, 'Glow popup header must be 0x7f25');
    assert.equal(desc.readUInt32LE(8), 5, 'Glow popup has 5 values');
    const vals = readBuf(s, desc.readUInt32LE(12), 60);
    const valStrs = [0, 1, 2, 3, 4].map((i) => vals.readUInt32LE(i * 12 + 4) >>> 16);
    assert.deepEqual(valStrs, [0x7f10, 0x7f11, 0x7f26, 0x7f27, 0x7f28], 'Glow popup value strings');
    assert.deepEqual(
      [0x7f25, 0x7f10, 0x7f11, 0x7f26, 0x7f27, 0x7f28].map((id) => osdStr(s, id)),
      ['Glow', 'Look', 'Off', 'Bloom', 'Bloom+', 'Clarity'],
    );
    const glowAct = Buffer.alloc(24);
    [1, 890, 0, 8, 412, 0].forEach((v, i) => glowAct.writeUInt32LE(v, i * 4));
    // #119: with feature_sharp_off the Sharpness row (sid 877, state 0x18b) follows Glow
    const sharpRow = (spec.modules || []).includes('feature_sharp_off') ? 1 : 0;
    const sharpAct = Buffer.alloc(24);
    [1, 877, 0, 8, 0x18b, 0].forEach((v, i) => sharpAct.writeUInt32LE(v, i * 4));
    const actEdits = spec.edits.filter((e) => (e.why || '').startsWith('PM act['));
    assert.equal(actEdits.length, 43, '43 ART action lists');
    for (const e of actEdits) {
      const [ptr, cnt] = [Buffer.from(e.new, 'hex').readUInt32LE(0), Buffer.from(e.new, 'hex').readUInt32LE(4)];
      const last = readBuf(s, ptr + (cnt - 1 - sharpRow) * 24, 24);
      assert.ok(last.equals(glowAct), `${e.why}: Glow action must be [1, 890, 0, 8, 412, 0]`);
      if (sharpRow) assert.ok(readBuf(s, ptr + (cnt - 1) * 24, 24).equals(sharpAct), `${e.why}: last action Sharpness [1, 877, 0, 8, 0x18b, 0]`);
    }
    const itemEdits = spec.edits.filter((e) => (e.why || '').startsWith('PM ART '));
    assert.equal(itemEdits.length, 86, '2 tables x 43 ART pages');
    for (const e of itemEdits) {
      const b = Buffer.from(e.new, 'hex');
      const [ptr, cnt] = [b.readUInt32LE(0), b.readUInt32LE(4)];
      assert.ok(cnt <= 12, `${e.why}: ${cnt} items`);
      const last = readBuf(s, ptr + (cnt - 1 - sharpRow) * 36, 36);
      if (sharpRow) assert.equal(readBuf(s, ptr + (cnt - 1) * 36, 4).readUInt32LE(0), 877, `${e.why}: last item Sharpness (sid 877)`);
      assert.equal(last.readUInt32LE(0), 890, `${e.why}: Glow item sid 890`);
      assert.equal(last.readUInt32LE(4), 0x7f250004, `${e.why}: last item title Glow`);
      assert.equal(last.readUInt32LE(16), 5, `${e.why}: Glow item has 5 values`);
    }
    console.log('  [PASS] ART submenu: page 412 popup (Glow, Look/Off/Bloom/Bloom+/Clarity), 86 item lists + 43 action lists end in sid 890 / page 412');

    // Walk Picture Mode to ART Pop Art II (sid 111 = 8 -> slot 1 Bloom4)
    for (const tok of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(tok).ok, true, `nav ${tok}`);
    }
    const nextFilter = () => { for (const tok of ['ok', 'down', 'ok']) assert.equal(s.step(tok).ok, true); };
    nextFilter(); nextFilter();
    assert.equal(s.step('setting:111').setting.value, 8, 'expected Pop Art II (sid 111 = 8)');

    // 2/3. Bloom4 look (slot 1)
    h.sliders();
    assert.equal(h.c11w(), 748, 'Bloom4 Look: C11 w 748');
    assert.deepEqual([h.comb(C12).aY, h.comb(C12).bY], [276, 748], 'Bloom4 Look: C12 A/B 276/748');
    let wl = h.worklist({});
    assert.equal(wl.flags, 0x80, 'Bloom4 Look sets 0x80');
    assert.ok(wl.entries.includes(SF_PASS_1), 'Bloom4 Look pushes the still SF passes');
    assert.equal(h.stage(), 0, 'Bloom4 (no tint): no CPU halo');
    h.sliders({ glow: 1 });
    assert.deepEqual([h.comb(C11).aY, h.comb(C11).bY], [1024, 0], 'Glow Off: C11 neutral');
    assert.equal(h.worklist({}).flags, 0, 'Glow Off on Bloom4: no SF passes');
    for (const [glow, w] of [[2, 881], [3, 748]]) {
      h.sliders({ glow });
      const c = h.comb(C11);
      assert.deepEqual([c.aY, c.aCb, c.aCr, c.bY, c.bCb, c.bCr], [w, w, w, 1024 - w, 1024 - w, 1024 - w], `Glow ${glow}: plain bloom C11`);
      assert.equal(h.comb(C12).bY, w, `Glow ${glow}: C12 B = w`);
    }
    h.sliders({ glow: 4 });
    let c = h.comb(C11);
    assert.deepEqual([c.aY, c.bY], [1260, -236], 'Glow Clarity: C11 A 1260 / signed B -236');
    assert.deepEqual([h.comb(C12).aY, h.comb(C12).bY], [0, 1024], 'Glow Clarity: C12 neutral');
    h.sliders({ halation: 1 });
    assert.equal(h.c11w(), 748, 'Halation Off keeps the look Bloom (independent channels)');
    assert.equal(h.worklist({}).flags, 0x80);
    h.sliders({ glow: 2, halation: 3 });
    assert.equal(h.c11w(), 881, 'Glow Bloom + Halation Med: C11 w 881');
    assert.equal(h.stage(), 0x12, 'Glow Bloom + Halation Med: CPU halo stage Red Med');
    h.sliders({ color: 4 });
    assert.equal(h.stage(), 0x42, 'Halo Color Blue on a Look Bloom keeps the camera-tested tinted halo');
    console.log('  [PASS] Glow on Bloom4: Look 748 / Off neutral / Bloom 881 / Bloom+ 748 / Clarity 1260 (C12 neutral); stacks with Halation (881 + 0x12)');

    // 4. Live view on Bloom4
    h.sliders();
    wl = h.lv();
    assert.equal(wl.flags, 0x80, `LV 0x0030 Bloom4: 0x80 (entries ${wl.entries.map((x) => x.toString(16))})`);
    assert.ok(hasLvSf(wl), `LV Bloom must push the LV Soft Focus entry: ${wl.entries.map((x) => x.toString(16))}`);
    assert.ok(!wl.entries.includes(SF_PASS_1), 'LV must not push the 3-pass still SF route');
    assert.equal(h.comb(C12).bY, 748, 'LV Combiner 12 gets the look bloom weight');
    for (const [label, sl, opts] of [
      ['Glow Off', { glow: 1 }, {}],
      ['Glow Clarity', { glow: 4 }, {}],
      ['type 0x0031', {}, { jobType: 0x0031 }],
      ['type 0x0130', {}, { jobType: 0x0130 }],
      ['prior flag 0x4000 (not a filter effect bit)', {}, { flags: 0x4000 }],
    ]) {
      h.sliders(sl);
      wl = h.lv(opts);
      assert.equal(wl.flags, opts.flags || 0, `LV ${label}: no 0x80`);
      assert.ok(!hasLvSf(wl), `LV ${label}: no SF entry`);
    }
    h.sliders({ glow: 2 });
    assert.equal(h.lv().flags, 0x80, 'LV Glow Bloom: 0x80');
    console.log('  [PASS] Live view 0x0030: Bloom -> 0x80 + LV SF entry (C12 w 748); Off / Clarity / 0x0031 / 0x0130 / prior flag stay stock');

    // Soft Focus slot 2: Clarity4
    nextFilter();
    assert.equal(s.step('setting:111').setting.value, 9, 'expected Soft Focus (sid 111 = 9)');
    h.sliders();
    c = h.comb(C11);
    assert.deepEqual([c.aY, c.bY], [1340, -316], 'Clarity4 Look: C11 1340 / -316');
    assert.deepEqual([h.comb(C12).aY, h.comb(C12).bY], [0, 1024], 'Clarity4 Look: C12 neutral');
    assert.equal(h.lv().flags, 0, 'LV Clarity look: stills only');
    h.sliders({ glow: 2 });
    assert.equal(h.c11w(), 881, 'Glow Bloom overrides the look Clarity');
    assert.equal(h.lv().flags, 0x80, 'LV Glow Bloom on a Clarity look');
    console.log('  [PASS] Clarity4 look: C11 1340 / C12 neutral, no LV; Glow Bloom overrides (881, LV on)');

    // Pale & Light I slot 3: HaloRed3
    nextFilter();
    h.sliders();
    assert.equal(h.c11w(), 1024, 'HaloRed3 Look: neutral weight (CPU halo)');
    assert.equal(h.stage(), 0x12, 'HaloRed3 Look: stage Red Med');
    assert.equal(h.lv().flags, 0, 'LV halation look: stills only');
    h.sliders({ glow: 3 });
    assert.equal(h.c11w(), 748, 'Glow Bloom+ on a halation look: C11 748');
    assert.equal(h.stage(), 0x12, 'Glow Bloom+ keeps the look halo (stack)');
    h.sliders({ halation: 1 });
    assert.equal(h.stage(), 0, 'Halation Off: no halo');
    assert.equal(h.worklist({}).flags, 0, 'Halation Off + Glow Look on a halation look: no passes');
    console.log('  [PASS] HaloRed3 look: CPU halo 0x12, no LV; Glow Bloom+ stacks (748 + 0x12); Halation Off clears it');

    // Pale & Light II slot 4: BloomAmber (tinted look bloom)
    nextFilter();
    h.sliders();
    c = h.comb(C11);
    assert.equal(c.aY, 748, 'BloomAmber Look: C11 Y 748');
    assert.deepEqual([c.bCb, c.bCr], [552, 828], 'BloomAmber Look: amber chroma spread');
    assert.equal(h.stage(), 0x22, 'BloomAmber Look: CPU halo Amber Med');
    h.sliders({ glow: 1 });
    assert.equal(h.c11w(), 1024, 'Glow Off on a tinted bloom: neutral weight');
    assert.equal(h.stage(), 0x22, 'Glow Off keeps the tinted halo');
    h.sliders({ halation: 1 });
    assert.equal(h.comb(C11).bCr, 828, 'Halation Off keeps the tinted bloom glow');
    assert.equal(h.stage(), 0, 'Halation Off drops the CPU halo');
    console.log('  [PASS] Tinted look Bloom: glow + halo split across Glow / Halation rows');

    // Light Tone slot 5: GrainBloom -> still grain handoff, LV without grain
    nextFilter();
    assert.equal(s.step('setting:111').setting.value, 11, 'expected Light Tone (sid 111 = 11)');
    h.sliders();
    wl = h.worklist({});
    assert.equal(wl.flags, 0x80, 'GrainBloom still: 0x80');
    assert.ok(wl.entries.includes(GF_DEV_ENTRY), 'GrainBloom still: GF grain entry (handoff)');
    assert.equal(h.c11w(), 881, 'GrainBloom: C11 881');
    wl = h.lv();
    assert.equal(wl.flags, 0x80, 'GrainBloom LV: 0x80');
    assert.ok(!wl.entries.includes(GF_DEV_ENTRY), 'LV never builds the grain entry');
    assert.ok(hasLvSf(wl), 'GrainBloom LV: SF entry');
    console.log('  [PASS] Grain + Bloom: still grain handoff + SF; live view Bloom only (no grain)');

    h.sliders();
    for (const t of ['menu', 's1', 's2']) assert.equal(s.step(t).ok, true, `S1/S2 smoke ${t}`);
    console.log('  [PASS] S1/S2 smoke in ART mode');
  } finally {
    s.close();
  }
}

// Pass 2: Live Picture Mode -> right -> Glow picker (row 7 after Grain..Highlight Amount)
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    s.step('wait:2000');
    for (const tok of ['menu', 'right', 'down', 'ok']) assert.equal(s.step(tok).ok, true, `PM ${tok}`);
    for (let i = 0; i < 8; i++) assert.equal(s.step('down').ok, true);
    assert.equal(s.step('right').ok, true, 'open ART submenu');
    for (let i = 0; i < 7; i++) assert.equal(s.step('down').ok, true);
    const before = s.step('right');
    assert.equal(before.ok, true);
    for (const tok of ['down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(tok).ok, true);
    assert.equal(s.step('setting:890').setting.value, 4, 'Glow picker Clarity must set sid 890 = 4');
    const g = s.input({ type: 'debug', op: 'call', fn: 0x6005e96f, frame: [0xc0, 12], regs: { d0: PROP_HAL, d1: 3, a0: 0 } });
    assert.equal(parseInt(g.debug.regs.d0, 16) >>> 0, 4, 'sid 890 is prop 0xdd71 idx3');
    console.log('  [PASS] Live Picture Mode -> right -> Glow picker sets sid 890 (= prop 0xdd71 idx3)');
  } finally {
    s.close();
  }
}

// Pass 3: missing LOOKS.BIN -> live view and stills stay stock
{
  const s = await openSession({ model: 'E140', patch: [EDITS], card: BASE_CARD, say: () => {} });
  try {
    s.step('wait:800');
    const h = helpers(s);
    h.sliders({ glow: 2 });
    assert.equal(h.lv().flags, 0, 'missing LOOKS.BIN: LV stays stock');
    assert.equal(h.worklist({}).flags, 0, 'missing LOOKS.BIN: stills stay stock');
    console.log('  [PASS] Missing LOOKS.BIN: Glow Bloom set, LV + stills stay stock');
  } finally {
    s.close();
  }
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log('verify_glow_emu: ALL PASS');
