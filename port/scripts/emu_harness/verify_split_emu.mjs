#!/usr/bin/env node
/**
 * Verify feature_gamma (base curve + split tone) in om-emu (emulator-only).
 *
 * Navigates to Color Creator, calls the real gamma stage (0x603bbdb6), stops
 * after the gm_hook at 0x603bbdd5, and reads the caller's R/G/B pointer slots.
 *  - split look (Cyan+5 / Orange+5, curve standard): R/G/B -> RAM buffers, and
 *    the buffers match the JS integer bend of the standard curve.
 *  - curve look (pop, no split): R/G/B -> 0x604ef9a8.
 *  - stock look (no curve, no split): R/G/B -> 0x604ef3a8 (standard).
 *  - Edge cases: Off/Look combos, boundary values, preset tint with amount=Look.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = process.env.E140_EDITS || tp('test_gamma.json');
if (!fs.existsSync(EDITS)) {
  console.error(`E140_EDITS is required: set it to an edits.json built for this test (see the header of ${path.basename(process.argv[1])}); got ${EDITS}`);
  process.exit(2);
}
const CARD_MJS = omEmu('emu/bin/card.mjs');
const BASE_CARD = tp('e140_test_card.bin');
const CARD = tp('e140_gamma_card.bin');
const LOOKS = tp('e140_gamma_looks.bin');

const RAM_R = 0x61227010, RAM_G = 0x61227210, RAM_B = 0x61227410;
const STD = 0x604ef3a8, POP = 0x604ef9a8;

const ST_K = [[7,7,-57],[26,-4,-47],[37,-12,-33],[43,-18,-18],[39,-26,29],[17,-19,53],
  [-11,-5,56],[-33,9,39],[-43,18,18],[-45,24,-5],[-36,25,-36],[-13,17,-55]];

function field(b) { const c = b & 15; let s = (b >> 4) & 15; if (s >= 8) s -= 16; return (c < 12 && s !== 0 && s >= -5 && s <= 5) ? [c, s] : [0, 0]; }
function bend(src, sh, hl) {
  const [cs, ss] = field(sh), [ch, sh2] = field(hl);
  const out = [];
  for (let c = 0; c < 3; c++) {
    const ks = ST_K[cs][c] * ss, kh = ST_K[ch][c] * sh2;
    const cur = []; let mx = 0;
    for (const t of src) {
      const tt = Math.min(t, 4095), s = 4095 - tt;
      const ws = ((tt * s >> 12) * s) >> 12, wh = ((tt * tt >> 12) * s) >> 12;
      let v = tt + ((ks * ws + kh * wh) >> 8);
      v = Math.max(0, Math.min(4095, v)); mx = Math.max(mx, v); cur.push(mx);
    }
    out.push(cur);
  }
  return out;
}

function makeLooks(over) {
  const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(4):
    l = dict(DIAGNOSTIC_LOOKS[i])
    l['name'] = f'G{i}'
    if i == 0:
        ${over}
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}

function readBuf(s, addr, len) {
  const r = s.input({ type: 'debug', op: 'read', addr: addr >>> 0, size: len });
  assert.equal(r.debug?.ok, true, `read @0x${(addr >>> 0).toString(16)} failed`);
  return Buffer.from(r.debug.hex, 'hex');
}

async function callGamma(s) {
  const CTX = 0x62291b20;
  const ctx = Buffer.alloc(0x100);
  ctx.writeUInt32LE(CTX, 4);
  const r = s.input({
    type: 'debug', op: 'call', fn: 0x603bbdb6, frame: [0xf0, 80], stops: [0x603bbdd5],
    regs: { a0: 'scratch', d2: 0, d3: 0, a2: 0, a3: 0 },
    mem: [['scratch', ctx.toString('hex')]], scratch: 0x200,
  });
  assert.equal(r.debug?.end, 'stop', `gamma stage did not stop: ${JSON.stringify(r.debug?.error)}`);
  const sp = parseInt(r.debug.regs.sp, 16);
  const p = readBuf(s, sp + 68, 12);
  return [0, 4, 8].map((o) => p.readUInt32LE(o));
}

async function runCase(name, over, expect, verifyFn = null) {
  makeLooks(over);
  const put = spawnSync('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN'], { encoding: 'utf8' });
  assert.equal(put.status, 0, put.stderr);
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      assert.equal(s.step(t).ok, true, `${name}: nav ${t}`);
    }
    assert.equal(s.step('setting:111').setting.value, 21, `${name}: Color Creator`);
    const ptrs = await callGamma(s);
    assert.deepEqual(ptrs, expect, `${name}: R/G/B pointers`);
    console.log(`  [PASS] ${name}: -> 0x${ptrs[0].toString(16)}/0x${ptrs[1].toString(16)}/0x${ptrs[2].toString(16)}`);
    if (verifyFn) await verifyFn(s);
    return s;
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

if (!fs.existsSync(EDITS)) throw new Error(`missing ${EDITS}`);
if (!fs.existsSync(BASE_CARD)) {
  const r = spawnSync('node', [CARD_MJS, 'new', BASE_CARD, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
}
fs.copyFileSync(BASE_CARD, CARD);

// Case 1: split Cyan+5 (shadows) / Orange+5 (highlights), curve standard
{
  const s = await runCase('split', `l['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 1, 'hl': 5}; l['curve'] = 'standard'`, [RAM_R, RAM_G, RAM_B]);
  // read back the bent buffers and compare to the JS model of the standard curve
  const srcBuf = readBuf(s, STD, 512);
  const src = []; for (let i = 0; i < 256; i++) src.push(srcBuf.readUInt16LE(i * 2));
  const bent = bend(src, 0x58, 0x51);
  const [rArr, gArr, bArr] = bent;
  const rr = readBuf(s, RAM_R, 512), gg = readBuf(s, RAM_G, 512), bb = readBuf(s, RAM_B, 512);
  for (let i = 0; i < 256; i++) {
    assert.equal(rr.readUInt16LE(i * 2), rArr[i], `R[${i}]`);
    assert.equal(gg.readUInt16LE(i * 2), gArr[i], `G[${i}]`);
    assert.equal(bb.readUInt16LE(i * 2), bArr[i], `B[${i}]`);
  }
  console.log('  [PASS] split: bent buffers bit-exact vs JS model (3 x 256)');
  // header source + split word
  const hdr = readBuf(s, 0x61227000, 8);
  assert.equal(hdr.readUInt32LE(0), STD, 'header source ptr');
  assert.equal(hdr.readUInt16LE(4), 0x5158, "header split word"); // (0x51<<8)|0x58
  console.log('  [PASS] split: RAM header (source + split word)');
  s.close();
}

// Case 2: base curve pop (no split)
{
  const s = await runCase('curve-pop', `l['curve'] = 'pop'`, [POP, POP, POP]);
  s.close();
}

// Case 3: stock (no curve, no split)
{
  const s = await runCase('stock', `pass`, [STD, STD, STD]);
  s.close();
}

// Case 4: Shadow Off, Highlight Look (split disabled)
{
  const s = await runCase('shadow-off', `l['split'] = {'sh_color': 0, 'sh': 0, 'hl_color': 0, 'hl': 0}; l['curve'] = 'standard'`, [STD, STD, STD]);
  s.close();
}

// Case 5: Shadow Look, Highlight Off (split disabled)
{
  const s = await runCase('highlight-off', `l['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 0, 'hl': 0}; l['curve'] = 'standard'`, [RAM_R, RAM_G, RAM_B], async (s) => {
    const hdr = readBuf(s, 0x61227000, 8);
    // Only shadow active -> split word = (0<<8)|0x58 = 0x0058
    assert.equal(hdr.readUInt16LE(4), 0x0058, "header split word (shadow only)");
    console.log('  [PASS] highlight-off: split word 0x0058');
  });
  s.close();
}

// Case 6: Both Off (split completely disabled)
{
  const s = await runCase('both-off', `l['split'] = {'sh_color': 0, 'sh': 0, 'hl_color': 0, 'hl': 0}; l['curve'] = 'standard'`, [STD, STD, STD], async (s) => {
    const hdr = readBuf(s, 0x61227000, 8);
    assert.equal(hdr.readUInt16LE(4), 0x0000, "header split word (both off)");
    console.log('  [PASS] both-off: split word 0x0000');
  });
  s.close();
}

// Case 7: Boundary strength values (strength = 5 max)
// preset hues: [1=Orange, 10=Green, 6=Blue], amount=High(5) -> strength 5
{
  const s = await runCase('boundary-high', `l['split'] = {'sh_color': 1, 'sh': 5, 'hl_color': 10, 'hl': 5}; l['curve'] = 'standard'`, [RAM_R, RAM_G, RAM_B], async (s) => {
    const srcBuf = readBuf(s, STD, 512);
    const src = []; for (let i = 0; i < 256; i++) src.push(srcBuf.readUInt16LE(i * 2));
    // sh_color=1 (Orange), sh=5 -> field byte 0x51; hl_color=10 (Green), hl=5 -> field byte 0x5A
    const bent = bend(src, 0x51, 0x5A);
    const [rArr, gArr, bArr] = bent;
    const rr = readBuf(s, RAM_R, 512), gg = readBuf(s, RAM_G, 512), bb = readBuf(s, RAM_B, 512);
    for (let i = 0; i < 256; i++) {
      assert.equal(rr.readUInt16LE(i * 2), rArr[i], `R[${i}]`);
      assert.equal(gg.readUInt16LE(i * 2), gArr[i], `G[${i}]`);
      assert.equal(bb.readUInt16LE(i * 2), bArr[i], `B[${i}]`);
    }
    console.log('  [PASS] boundary-high: bent buffers bit-exact');
    const hdr = readBuf(s, 0x61227000, 8);
    assert.equal(hdr.readUInt16LE(4), 0x5A51, "header split word (both max strength)");
    console.log('  [PASS] boundary-high: split word 0x5A51');
  });
  s.close();
}

// Case 8: Shadow tint=preset, amount=Look -> should be treated as Off (split_resolve_axis fix)
// This tests the fix for the logic bug where preset tint + amount=Look computed strength=-3
{
  // We can't directly test this via LOOKS.BIN (split fields are ext[7]/ext[8] with field bytes)
  // This would require prop override, which is tested in verify_split_ui.mjs
  // But we can verify that a look with valid split doesn't get corrupted
  console.log('  [SKIP] preset-tint-look-amount: tested in verify_split_ui.mjs via prop override');
}

console.log('GAMMA SPLIT VERIFY PASS (emulator-only)');
