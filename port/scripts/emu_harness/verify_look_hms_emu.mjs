#!/usr/bin/env node
/**
 * --look-hms verifier (port/docs/look_hms.md), emulator-only: direct fs_apply calls in om-emu.
 *
 * Builds (dev): base (no option), hms (--look-hms).
 *   - the tone LUT equals the E-P7 reference model (refs/caduceus-ep7/tools/ep7_tone_model.py, an independent
 *     Python model of the same stock tone control), followed by the Blacks/Whites remap
 *   - H = M = S = 0, tone_flag = 0: bit-identical to the build without the option
 *   - live view: LUT already at output+2612 and rebuilt by the stock code -> bent in place; not rebuilt -> untouched
 *   - d2/d3/a2/a3: the call op fails with 'bad return state' if fs_apply changes them
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

// [H, M, S, B, W]; the values are written raw, so the last rows also test the clamps (-7..7, -5..5)
const TONES = [
  [0, 0, 0, 0, 0], [0, 0, 0, 3, -2], [7, 0, 0, 0, 0], [-7, 0, 0, 0, 0], [0, 7, 0, 0, 0], [0, -7, 0, 0, 0],
  [0, 0, 7, 0, 0], [0, 0, -7, 0, 0], [1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [7, 7, 7, 0, 0],
  [-7, -7, -7, 0, 0], [7, 0, -7, 0, 0], [-4, 3, 5, 2, -1], [3, -2, -4, -5, 5], [100, -100, 20, 50, -50],
];
const PY = `
import sys, json, struct, zlib
from pathlib import Path
sys.path[:0] = ['port/scripts', 'port/scripts/emu_harness', 'refs/caduceus-ep7/tools']
import build_em10iv as b, make_looks_bin as m, ep7_tone_model as t
out, tones = Path(sys.argv[1]), json.loads(sys.argv[2])
cfg = b.load_cfg(); stock, comps, bk = b.check_stock_and_decode(cfg)
hms = b.TARGETS['look_hms']
for name, mods in {'hms': hms, 'base': [x for x in hms if x != 'feature_look_hms']}.items():
    (out / f'hms_{name}.json').write_text(json.dumps(b.build_dev_modules(cfg, bk[0x100]['dec'], mods, film_entry='both')[0]))
looks = [{'name': f'hms {i}', 'flags': 3, 'slot_mask': 3, 'tone': dict(highlights=h, midtones=md, shadows=s, blacks=bl, whites=w)}
         for i, (h, md, s, bl, w) in enumerate(tones)] + [{'name': 'raw sat', 'flags': 3, 'slot_mask': 3, 'sat': [1, 2, 3, 4, 5, -5, -4, -3, -2, -1, 0, 1]}]
(out / 'hms_looks.bin').write_bytes(m.build_looks_bin(looks, force_v4=True))
luts = {'linear': [i * 4 for i in range(256)], 'rom': t.base_lut()}
print(json.dumps({'luts': luts, 'bent': {k: [t.hsm_lut(h, s, md, v) for h, md, s, _, _ in tones] for k, v in luts.items()}}))
`;
const DIR = tp('hms');
fs.mkdirSync(DIR, { recursive: true });
const py = spawnSync('python3', ['-c', PY, DIR, JSON.stringify(TONES)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
assert.equal(py.status, 0, py.stderr);
const REF = JSON.parse(py.stdout.trim().split('\n').pop());
const LOOKS = path.join(DIR, 'hms_looks.bin');
const RAW_SLOT = TONES.length;

// Blacks/Whites remap, as in verify_film_sims_emu.mjs
const clamp5 = (v) => Math.max(-5, Math.min(5, v));
function remap(lut, b, w) {
  const B = clamp5(b), W = clamp5(w);
  if (!B && !W) return lut;
  const lo = B > 0 ? 8 * B : 0, cB = B < 0 ? -12 * B : 0, hi = W < 0 ? 1023 + 10 * W : 1023, cW = W > 0 ? 12 * W : 0;
  let max = 0;
  return lut.map((v) => {
    let y = Math.min(1023, v);
    const t = 1023 - y;
    y = Math.max(0, y - (((((t * t) >> 10) * t >> 10) * cB) >> 10));
    y = Math.min(1023, y + (((((y * y) >> 10) * y >> 10) * cW) >> 10));
    max = Math.max(max, lo + ((y * (hi - lo) * 1025 + 1048575) >>> 20));
    return max;
  });
}

const hex = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => b.writeUInt16LE(v & 0xffff, 2 * i)); return b.toString('hex'); };
const unhex = (h) => { const b = Buffer.from(h, 'hex'); return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16LE(2 * i)); };
function fsApplyAddr(edits) {
  for (const e of JSON.parse(fs.readFileSync(edits, 'utf8')).edits) {
    const m = /fs_apply=(0x[0-9a-fA-F]+)/.exec(e.why || '');
    if (m) return Number(m[1]);
  }
  throw new Error('no fs_apply in edits');
}
const card = path.join(DIR, 'card.bin');
const made = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140'], { cwd: ROOT, encoding: 'utf8' });
assert.equal(made.status, 0, made.stderr);

const LV_DIRTY = 0x8268063e;   // ctx+60 bits that make the stock code rebuild the LUT (0x603bda67)
const res = {};
for (const name of ['base', 'hms']) {
  const patch = path.join(DIR, `hms_${name}.json`), fn = fsApplyAddr(patch), c = path.join(DIR, `card_${name}.bin`);
  fs.copyFileSync(card, c);
  const s = await openSession({ model: 'E140', patch: [patch], card: c, cardPut: [`EM10MOD\\LOOKS.BIN=${LOOKS}`], cardGet: [], say: () => {} });
  const step = (x) => assert.equal(s.step(x).ok, true, `step ${x} failed`);
  // mode: still = LUT elsewhere (ROM pointer); lv = LUT at output+2612, rebuilt; idle = same, not rebuilt
  const run = (lut, mode) => {
    const r = s.input({
      type: 'debug', op: 'call', fn, frame: [0xf0, 128], scratch: 0x4000,
      regs: { a0: 'scratch', d2: 0x12345678, d3: 0x23456789, a2: 0x3456789a, a3: 0x456789ab },
      mem: [['scratch+0x000c', '=scratch+0x1000'], ['scratch+0x003c', `=${mode === 'lv' ? LV_DIRTY : 0}`],
        ['scratch+0x1004', '00010000'], ['scratch+0x1050', hex([150, -16, -6, -10, 148, -10, -4, -20, 152])],
        ['scratch+0x1a30', mode === 'still' ? '=scratch+0x2000' : '=scratch+0x1a34'],
        [mode === 'still' ? 'scratch+0x2000' : 'scratch+0x1a34', hex(lut)]],
      read: [['scratch+0x1a30', 4], ['scratch+0x1a34', 512], ['scratch+0x2000', 512], ['scratch+0x1004', 4], ['scratch+0x1c34', 16]],
    });
    assert.equal(r.debug?.ok, true, JSON.stringify(r).slice(0, 600));
    const [ptr, own, src, flags, guard] = r.debug.reads.map((x) => x.hex);
    const off = Buffer.from(ptr, 'hex').readUInt32LE(0) - r.debug.scratch;
    return { off, lut: unhex(off === 0x1a34 ? own : src), bit8: Buffer.from(flags, 'hex').readUInt32LE(0) & 0x100, guard };
  };
  try {
    for (const t of ['wait:1500', 's1', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu']) step(t);
    res[name] = [];
    for (let slot = 0; slot <= RAW_SLOT; slot++) {
      step(`SET:617=${slot}`);
      const o = {};
      for (const k of Object.keys(REF.luts)) for (const mode of ['still', 'lv', 'idle']) o[`${k}/${mode}`] = run(REF.luts[k], mode);
      res[name].push(o);
    }
  } finally { s.close(); }
}

let n = 0;
for (let slot = 0; slot <= RAW_SLOT; slot++) {
  const [h, m, s, b, w] = TONES[slot] || [0, 0, 0, 0, 0];
  for (const k of Object.keys(REF.luts)) {
    const want = slot === RAW_SLOT ? REF.luts[k] : remap(REF.bent[k][slot], b, w);
    for (const mode of ['still', 'lv', 'idle']) {
      const got = res.hms[slot][`${k}/${mode}`], tag = `slot ${slot} [${[h, m, s, b, w]}] ${k}/${mode}`;
      assert.deepEqual(got.lut, mode === 'idle' ? REF.luts[k] : want, tag);
      if (!h && !m && !s) assert.deepEqual(got, res.base[slot][`${k}/${mode}`], `${tag}: same as without the option`);
      else if (mode !== 'idle') {
        assert.equal(got.off, 0x1a34, `${tag}: LUT at output+2612`);
        assert.equal(got.bit8, 0, `${tag}: output+4 bit 8 cleared`);
        assert.notDeepEqual(got.lut, res.base[slot][`${k}/${mode}`].lut, `${tag}: must differ from the build without the option`);
      }
      assert.equal(got.guard, res.base[slot][`${k}/${mode}`].guard, `${tag}: no write past the LUT`);
      n++;
    }
  }
}
console.log(`  [PASS] tone LUT = E-P7 reference model + Blacks/Whites on ${TONES.length} looks (still, live view, unchanged frame); zero and raw-saturation looks identical to the build without the option (${n} cases, emulator-only)`);
console.log('verify_look_hms_emu: PASS');
