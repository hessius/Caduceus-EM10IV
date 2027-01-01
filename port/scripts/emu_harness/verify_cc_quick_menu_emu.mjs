#!/usr/bin/env node
/**
 * #117 Color Creator film-sim quick menu (ART + CC, film entry `full-ux`) — emulator-only.
 *
 *   1. CC trims: resolve_look in Color Creator returns the trimmed record copy at
 *      cc_rec (0x61227bc0); every byte matches a JS model of cc_trim for a grid of
 *      Hue / Vividness (sid 618) / Highlight (383) / Shadow (384) values, for tone
 *      and raw-saturation looks. Hue >= n -> stock (a0 = 0).
 *   2. CC screen names: OSD strings 0x04f6 / 0x0913 show the Hue's look name
 *      ("@A042@" kept on 0x0913); Hue >= n -> stock "Color Creator".
 *   3. Gamma split in CC ignores the ART split sliders (look split stays 0x5158).
 *   4. S1/S2 smoke in Color Creator with trims set.
 * om-emu cannot open the CC wheel or model the ORF write, so the capture crash fix
 * itself (#115) needs the camera.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const EDITS = process.env.E140_EDITS || tp('caduceus_both_full_ux.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_cc_quick_card.bin');
const LOOKS = tp('e140_cc_quick_looks.bin');
const CC_REC = 0x61227bc0;
const OSD_STR_GET = 0x60d0c550;
const NAV_TO_CC = ['wait:1500', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];

const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const coreWhy = spec.edits.map((e) => e.why || '').find((w) => w.includes('resolve_look='));
assert.ok(coreWhy, 'core edit with resolve_look= missing');
const RESOLVE_LOOK = parseInt(/resolve_look=0x([0-9a-f]+)/.exec(coreWhy)[1], 16);
assert.ok(spec.edits.some((e) => String(e.addr).toLowerCase() === '0x61227800'), 'cc_trim not in build');

// Looks: 0 tone + split, 1 raw saturation (no tone), 2 tone at the clamp edges, 3 tone with sat_mark set
const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
a = dict(DIAGNOSTIC_LOOKS[0]); a['name'] = 'CC Tone'; a['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 1, 'hl': 5}
b = dict(DIAGNOSTIC_LOOKS[1]); b['name'] = 'CC Raw Sat'; b.pop('tone')
c = dict(DIAGNOSTIC_LOOKS[3]); c['name'] = 'CC Edge'; c['tone'] = {'blacks': 5, 'whites': -5, 'highlights': 7, 'midtones': -7, 'shadows': 1}
d = dict(DIAGNOSTIC_LOOKS[2]); d['name'] = 'Long Look Name1'
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin([a, b, c, d], force_v4=True))
`;
assert.equal(spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' }).status, 0, 'looks fixture');
const looksBin = fs.readFileSync(LOOKS);
const N = looksBin.readUInt16LE(24);
assert.equal(N, 4);
const rec = (i) => looksBin.subarray(64 + 64 * i, 128 + 64 * i);
const lookName = (i) => rec(i).subarray(48).toString('ascii').replace(/\0.*$/s, '');

if (!fs.existsSync(BASE_CARD)) {
  const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}
fs.copyFileSync(BASE_CARD, CARD);
assert.equal(spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' }).status, 0);

// JS model of cc_trim
const TMAP = [-5, -4, -4, -3, -2, -1, -1, 0, 1, 1, 2, 3, 4, 4, 5];
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const c5 = (v) => Math.max(-5, Math.min(5, v));
function modelTrim(src, viv, hl, sh) {
  const v = viv >= -4 && viv <= 3 ? viv : 0;
  const dW = hl >= -7 && hl <= 7 ? TMAP[hl + 7] : 0;
  const dB = sh >= -7 && sh <= 7 ? TMAP[sh + 7] : 0;
  const o = Buffer.from(src);
  let mode;
  if (src[32] === 1) {
    o[33] = c5(s8(src[33]) + dB) & 0xff;
    o[34] = c5(s8(src[34]) + dW) & 0xff;
    mode = src[44] === 1 ? 'nib' : 'zero';
  } else {
    o[33] = dB & 0xff; o[34] = dW & 0xff; o[35] = 0; o[36] = 0; o[37] = 0;
    mode = 'raw';
  }
  const sat = [];
  for (let k = 0; k < 12; k++) {
    let x = 0;
    if (mode === 'raw') x = s8(src[33 + k]);
    else if (mode === 'nib') { x = (src[38 + (k >> 1)] >> ((k & 1) * 4)) & 15; if (x & 8) x -= 16; }
    sat.push(c5(x + v) & 15);
  }
  for (let j = 0; j < 6; j++) o[38 + j] = sat[2 * j] | (sat[2 * j + 1] << 4);
  o[32] = 1; o[44] = 1;
  return o;
}

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
const readBuf = (addr, len) => {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(r.debug?.ok, true, `read 0x${addr.toString(16)} failed`);
  return Buffer.from(r.debug.hex, 'hex');
};
const set = (sid, v) => assert.equal(s.step(`SET:${sid}=${v & (sid === 618 ? 0xff : 0xffff)}`).ok, true, `SET:${sid}=${v}`);
const resolve = () => {
  const r = s.input({ type: 'debug', op: 'call', fn: RESOLVE_LOOK, frame: [0xf0, 32], regs: { d2: 0, d3: 0, a2: 0, a3: 0 } });
  assert.equal(r.debug?.end, 'return', `resolve_look: ${JSON.stringify(r.debug)}`);
  const g = (k) => parseInt(r.debug.regs[k], 16) >>> 0;
  return { a0: g('a0'), a1: g('a1'), d0: g('d0') };
};
const osd = (id) => {
  const r = s.input({ type: 'debug', op: 'call', fn: OSD_STR_GET, frame: [0x80, 8], regs: { d0: id } });
  assert.equal(r.debug?.end, 'return', `osd 0x${id.toString(16)}`);
  const b = readBuf(parseInt(r.debug.regs.a0, 16) >>> 0, 64);
  let t = '';
  for (let i = 0; i < 32; i++) { const c = b.readUInt16LE(i * 2); if (!c) break; t += String.fromCharCode(c); }
  return t;
};

console.log('=== verify_cc_quick_menu_emu ===');
try {
  for (const t of NAV_TO_CC) assert.equal(s.step(t).ok, true, `nav ${t}`);

  // 1. trims. #115: neutral dials (Vividness 0 / Highlight 0 / Shadow 0, or values that map to no
  //    trim) hand back the LOOKS.BIN record itself, so a neutral Color Creator capture runs the same
  //    data path as the camera-tested minimal CC build (no cc_rec copy). Any real trim -> cc_rec.
  const noTrim = (v) => !(v >= -7 && v <= 7) || TMAP[v + 7] === 0;
  const isNeutral = (viv, hl, sh) => !(viv >= -4 && viv <= 3 && viv !== 0) && noTrim(hl) && noTrim(sh);
  let cases = 0;
  let plain = 0;
  for (const hue of [0, 1, 2, 3]) {
    for (const [viv, hl, sh] of [[0, 0, 0], [3, 7, -7], [-4, -7, 7], [1, 3, -2], [-2, -1, 5], [1, 0, 0], [0, 1, 0], [0, 0, -1], [0, -7, 0]]) {
      set(617, hue); set(618, viv); set(383, hl); set(384, sh);
      const r = resolve();
      assert.notEqual(r.a0, 0, `hue ${hue}: look must resolve`);
      assert.equal(r.d0, hue);
      if (isNeutral(viv, hl, sh)) {
        const buf = readBuf(r.a0 + 8, 4).readUInt32LE(0);
        assert.equal(r.a1, (buf + 64 + 64 * hue) >>> 0, `hue ${hue} viv=${viv} hl=${hl} sh=${sh}: neutral trims must return the LOOKS.BIN record`);
        plain++;
      } else {
        assert.equal(r.a1, CC_REC, `hue ${hue} viv=${viv} hl=${hl} sh=${sh}: a1 must be the trimmed copy`);
        const got = readBuf(CC_REC, 64);
        const want = modelTrim(rec(hue), viv, hl, sh);
        assert.equal(got.toString('hex'), want.toString('hex'), `trim hue=${hue} viv=${viv} hl=${hl} sh=${sh}`);
      }
      cases++;
    }
  }
  assert.equal(plain, 4, 'expected 1 neutral case per hue');
  set(617, 7);
  assert.equal(resolve().a0, 0, 'Hue >= n must fall back to stock');
  console.log(`  [PASS] CC trims: ${cases} Hue/Vividness/Highlight/Shadow cases (${cases - plain} trimmed copies match the cc_trim model, ${plain} neutral -> LOOKS.BIN record); Hue >= n -> stock`);

  // 2. names (short + 15-char look names, plus guard against P+240..249 overflow)
  set(617, 1);
  assert.equal(osd(0x04f6), 'C:' + lookName(1));
  assert.equal(osd(0x0913), '@A042@Color: ' + lookName(1));
  set(617, 3);
  assert.equal(lookName(3).length, 15, 'expected 15-char look name fixture');
  const pHandle = readBuf(0x622ca682, 2).readUInt16LE(0);
  const P = (0xa1b00000 + (pHandle << 7)) >>> 0;
  assert.equal(readBuf(P, 4).toString('ascii'), 'E14P', 'P magic E14P');
  const savedP240 = readBuf(P + 240, 10);
  const sentinel = Buffer.from('a55a1122334455667788', 'hex');
  assert.equal(s.input({ type: 'debug', op: 'write', addr: P + 240, hex: sentinel.toString('hex') }).debug?.ok, true);
  assert.equal(osd(0x0913), '@A042@Color: ' + lookName(3));
  assert.equal(readBuf(P + 240, 10).toString('hex'), sentinel.toString('hex'), '0x0913 must not corrupt P+240..249 (P_SCP_RECT/P_SCP_MOVED)');
  assert.equal(osd(0x04f6), 'C:' + lookName(3).slice(0, 14));
  assert.equal(readBuf(P + 240, 10).toString('hex'), sentinel.toString('hex'), '0x04f6 must not corrupt P+240..249 (P_SCP_RECT/P_SCP_MOVED)');
  assert.equal(s.input({ type: 'debug', op: 'write', addr: P + 240, hex: savedP240.toString('hex') }).debug?.ok, true);
  set(617, 9);
  assert.equal(osd(0x04f6), 'Color Creator');
  assert.equal(osd(0x0913), '@A042@Color Creator');
  console.log(`  [PASS] CC names: 0x04f6 ("C:${lookName(1)}", "C:${lookName(3).slice(0, 14)}"), 0x0913 ("@A042@Color: ${lookName(3)}", P+240..249 intact), Hue >= n -> stock`);

  // 3. gamma split ignores the ART split sliders in CC (sid 887 Shadow Tint, 462 Shadow Amount)
  set(617, 0); set(618, 0); set(383, 0); set(384, 0);
  set(887, 3); set(462, 4);
  const CTX = 0x62291b20;
  const ctx = Buffer.alloc(0x100);
  ctx.writeUInt32LE(CTX, 4);
  const g = s.input({
    type: 'debug', op: 'call', fn: 0x603bbdb6, frame: [0xf0, 80], stops: [0x603bbdd5],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', ctx.toString('hex')]], scratch: 0x200,
  });
  assert.equal(g.debug?.end, 'stop', `gamma stage: ${JSON.stringify(g.debug)}`);
  assert.equal(readBuf(0x61227000, 8).readUInt16LE(4), 0x5158, 'CC split must stay the look split (sliders ignored)');
  console.log('  [PASS] CC gamma (neutral trims = LOOKS.BIN record, CC found by picture mode): ART split sliders ignored, look split 0x5158 kept');

  // 4. S1/S2 in Color Creator with trims set
  set(887, 0); set(462, 0);
  for (const t of ['SET:617=2', 'SET:618=3', 'SET:383=5', 's1', 's2', 'wait:500', 'SET:617=1', 's1', 's2', 'wait:500']) {
    assert.equal(s.step(t).ok, true, `smoke ${t}`);
  }
  const sum = s.close();
  assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
  console.log('  [PASS] CC S1/S2 smoke with trims');
} catch (e) {
  try { s.close(); } catch {}
  throw e;
} finally {
  try { fs.unlinkSync(CARD); } catch {}
}
