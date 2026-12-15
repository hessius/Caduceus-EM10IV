#!/usr/bin/env node
/**
 * om-emu verifier for #38 feature_aspect_pano (build flag --xpan): XPan 65:24 ("Panorama", id 6) and
 * 21:9 ("Wide", id 7). All results emulator-only. om-emu runs neither the capture pipeline nor live
 * view, so every consumer is driven by direct execution after a real boot, on the patched build and
 * on the same build without the module ("base"), and compared:
 *   V  validator: base rejects SET 270=6 (descriptor [1,3,2,4,9]); patched accepts 6 and 7, list
 *      [1,3,2,4,9,6,7]; 5 stays rejected (checked last: a refused SET ends the session).
 *   T  pixel-size title readout 0x60e9f01d, 10 size keys + the key-22 shortcut: ids 1,2,3,4,9 == base,
 *      6/7 = the capture sizes of tables.json.
 *   U  real UI: LV SCP -> Image Aspect -> pop-up strip, stepped right through all seven values: the strip
 *      filler's cell order is 4:3 16:9 3:2 1:1 3:4 XPan 21:9 (icon cells type 3, last two inline text), the
 *      selected cell uses the green (B) icon and, on screen, is the only highlighted cell; the title readout
 *      is called with each value.
 *   W  capture W/H getters 0x603fd704/0x603fd718, ids 1,2,3,4,9 x classes 0..8: patched == base;
 *      ids 6/7: L 5184x1920 / 5184x2224, 1024-class 1024x384 / 1024x432, thumb 160x64.
 *   S  S1-S4/S10 640-class switches (regs), S5 ratio switch, S7-S9 CapThr LV boxes (stack):
 *      ids 1,2,3,4,8,9 (,10) == base; 6/7 -> 640x240 / 640x272 (S1-S4/S10), 65:24 / 21:9 (S5),
 *      the 16:9 box (S7-S9).
 *   D  AF rows/cols chains: every id 0..12 gives the base (d2,d3) except 6/7 -> the 16:9 values.
 *   H  hooks (ag1, ag2, mt, sv run from the site to the resume): 6/7 -> 3, every other id unchanged,
 *      replayed registers set (d3 = 0 / a1 = 0, d2 = 0 / d1 = 0, a1 = (8,sp)), sp unchanged;
 *      af_sel run from the facade call to the resume with the real setting: (24,sp) = 3 for 6/7,
 *      = the setting otherwise.
 *   B  Panorama set: menu round trip and S1/S2 accepted, setting kept (om-emu keeps no setting across a
 *      restart, stock 16:9 included, so power-cycle persistence is camera-only).
 * E140_EDITS / E140_EDITS_BASE: specs to verify (default: build caduceus_both_full_ux_xpan and
 * caduceus_both_full_ux_all).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-xpan-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'xpan.json');
const BASE = process.env.E140_EDITS_BASE || path.join(TMP, 'base.json');

function build(target, out) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['${target}'], version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(out)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build ${target} failed:\n${r.stdout}\n${r.stderr}`);
}
if (!process.env.E140_EDITS) build('caduceus_both_full_ux_xpan', EDITS);
if (!process.env.E140_EDITS_BASE) build('caduceus_both_full_ux_all', BASE);

const hex = (n) => `0x${(n >>> 0).toString(16)}`;
const SP = 0x8a1fffa0;          // om-emu debug-call stack (deterministic; checked per run)
const FRAME = [0, 96];

// ---- static: module edits present, absent from the base build --------------------------------------
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
const mine = spec.edits.filter((e) => (e.why || '').startsWith('feature_aspect_pano'));
assert.ok(mine.length > 100, `expected the feature_aspect_pano edits, got ${mine.length}`);
const spans = mine.map((e) => [Number(e.addr), Number(e.addr) + e.new.length / 2]);
for (const e of base.edits) {
  const lo = Number(e.addr), hi = lo + e.new.length / 2;
  for (const [a, b] of spans) assert.ok(hi <= a || lo >= b, `base build touches an xpan site ${e.addr} (${e.why})`);
}
for (const [a, b] of spans) {
  assert.ok(!(a >= 0x6121c000 && a < 0x6122c000) || (a >= 0x6122b600 && b <= 0x6122bc00), `ext edit ${hex(a)} outside 0x6122b600..0x6122bc00`);
}
const extBytes = spans.filter(([a]) => a >= 0x6121c000 && a < 0x6122c000).reduce((n, [a, b]) => n + b - a, 0);
console.log(`[PASS] static: ${mine.length} feature_aspect_pano edits, none in the base build; Sec 6 ext ${extBytes} B inside 0x6122b600..0x6122bc00`);

async function open(edits) {
  const s = await openSession({ model: 'E140', patch: [edits], say: () => {} });
  const st = (t) => { const r = s.step(t); assert.ok(r.ok, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
  const call = (fn, regs, stops, frame = FRAME) => {
    const r = s.input({ type: 'debug', op: 'call', fn, regs, ...(stops ? { stops, frame } : {}) }).debug;
    assert.ok(r?.ok, `call ${hex(fn)} ${JSON.stringify(regs)}: ${JSON.stringify(r).slice(0, 300)}`);
    return r.regs;
  };
  const rd = (addr, n) => Buffer.from(st(`read:${hex(addr)}:${n}`).hex, 'hex');
  const wr = (addr, buf) => st(`write:${hex(addr)}=${buf.toString('hex')}`);
  st('wait:2500');
  return { s, st, call, rd, wr };
}
const R = (r, k) => parseInt(r[k], 16) >>> 0;
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };

// Every probe returns a plain object so base/patched can be compared field by field.
function probes(E) {
  const out = {};
  const ids = [1, 2, 3, 4, 9, 6, 7, 8];
  for (const id of ids) for (let cls = 0; cls <= 8; cls++) {
    out[`W${id}.${cls}`] = R(E.call(0x603fd704, { d0: id, d1: cls }), 'd0') & 0xffff;
    out[`H${id}.${cls}`] = R(E.call(0x603fd718, { d0: id, d1: cls }), 'd0') & 0xffff;
  }
  const regSw = [['S1', 0x608843b4, 0x608843f9, 'd2', 'd3'], ['S2', 0x60884487, 0x608844cc, 'd3', 'd2'],
    ['S3', 0x60892b43, 0x60892b88, 'd1', 'd0'], ['S4', 0x60894979, 0x608949be, 'd0', 'd1'],
    ['S10', 0x608d3d51, 0x608d3d97, 'a0', 'd3']];
  for (const [n, fn, stop, w, h] of regSw) for (const id of [1, 2, 3, 4, 9, 6, 7, 8]) {
    const r = E.call(fn, { d0: id }, [stop]);
    assert.equal(r.pc, hex(stop), `${n} id ${id} did not reach the join`);
    out[`${n}.${id}`] = `${R(r, w) & 0xffff}x${R(r, h) & 0xffff}`;
  }
  const stackSw = [['S5', 0x6085b949, 0x6085b99c, 'd0', 24, 28], ['S7', 0x6087bd23, 0x6087bd80, 'd3', 44, 48],
    ['S8', 0x6087c032, 0x6087c086, 'd0', 40, 44], ['S9', 0x6087c51f, 0x6087c57c, 'd0', 48, 52]];
  for (const [n, fn, stop, reg, wo, ho] of stackSw) for (const id of [1, 2, 3, 4, 9, 10, 6, 7]) {
    if (n === 'S5' && id === 10) continue;
    const r = E.call(fn, { [reg]: id }, [stop]);
    assert.equal(r.pc, hex(stop), `${n} id ${id} did not reach the join (${r.pc})`);
    assert.equal(R(r, 'sp'), SP, `${n}: debug stack moved`);
    const b = E.rd(SP + wo, 4), c = E.rd(SP + ho, 4);
    out[`${n}.${id}`] = `${b.readUInt32LE(0)}x${c.readUInt32LE(0)}`;
  }
  const scr = SP + 80;
  for (const [n, fn] of [['D1', 0x6066333a], ['D2', 0x606633ac]]) for (let id = 0; id <= 12; id++) {
    E.wr(scr, Buffer.from([id]));
    const r = E.call(fn, { a2: scr }, [0x6066341a]);
    out[`${n}.${id}`] = `${R(r, 'd3')}/${R(r, 'd2')}`;
  }
  return out;
}

function hooks(E) {
  const out = {};
  const scr = SP + 80;
  for (const [n, site, resume] of [['ag1', 0x60df0298, 0x60df029d], ['ag2', 0x60df0463, 0x60df0468]]) {
    for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0x1234]) {
      E.wr(scr, u32(id));
      const r = E.call(site, { a3: scr - 228, d3: 0x33 }, [resume]);
      assert.equal(r.pc, hex(resume));
      assert.equal(R(r, 'd3'), 0, `${n}: clr d3 not replayed`);
      out[`${n}.${id}`] = R(r, 'a0');
    }
  }
  for (const id of [0, 1, 3, 6, 7, 9, 10]) {
    E.wr(SP + 52, u32(id));
    let r = E.call(0x60e276e9, { a1: 0x77, d2: 0x55 }, [0x60e276ee]);
    assert.equal(r.pc, hex(0x60e276ee));
    assert.ok(R(r, 'a1') === 0 && R(r, 'd2') === 0, 'mt: mov 0,a1 / clr d2 not replayed');
    assert.equal(E.rd(SP + 52, 4).readUInt32LE(0), id, 'mt: (52,sp) must stay the stored value');
    out[`mt.${id}`] = R(r, 'd0');
    E.wr(SP + 8, u32(scr)); E.wr(scr + 4, u32(id));
    r = E.call(0x60e3075f, { d1: 0x55 }, [0x60e30765]);
    assert.equal(r.pc, hex(0x60e30765));
    assert.ok(R(r, 'd1') === 0 && R(r, 'a1') === scr, 'sv: clr d1 / mov (8,sp),a1 not replayed');
    out[`sv.${id}`] = R(r, 'd2');
  }
  return out;
}

function afSel(E) {
  const r = E.call(0x60dcf85e, {}, [0x60dcf872]);
  assert.equal(r.pc, hex(0x60dcf872), 'af_sel did not reach the resume');
  return E.rd(R(r, 'sp') + 24, 4).readUInt32LE(0);
}

// ---- pixel-size title readout -------------------------------------------------------------------------
// 0x60e9f01d takes a size *setting id* in d1 and reads its value (the table key) into (28,sp); run it from
// there (0x60e9f063) with the frame it would have built, for every table key.
const SIZE_KEYS = [0, 13, 11, 8, 7, 6, 5, 3, 20, 21];
function readout(E, ids) {
  const out = {};
  const scr = SP + 80;
  for (const id of ids) for (const key of SIZE_KEYS) {
    E.wr(scr, Buffer.from('aaaaaaaa', 'hex'));
    E.wr(SP + 16, Buffer.concat([u32(scr), u32(scr + 2), u32(id), u32(key)]));
    const r = E.call(0x60e9f063, {}, [0x60e9f0d2]);                 // stop at the function's ret
    assert.equal(r.pc, hex(0x60e9f0d2), `readout id ${id} key ${key}: ${r.pc}`);
    const b = E.rd(scr, 4);
    out[`${id}.${key}`] = `${b.readUInt16LE(0)}x${b.readUInt16LE(2)}`;
  }
  // setting-id shortcut (22): row 0, column 0 (w h of 4:3), whatever the aspect
  for (const id of ids) {
    E.call(0x60e9f01d, { d0: id, d1: 22, a0: scr, a1: scr + 2 }, [0x60e9f0d2]);
    const b = E.rd(scr, 4);
    out[`${id}.22`] = `${b.readUInt16LE(0)}x${b.readUInt16LE(2)}`;
  }
  return out;
}
// ids 6/7 expected per size key (same capture sizes the module writes into the u32 {id,w,h} tables)
const SIZE_67 = {
  0: ['5184x1920', '5184x2224'], 13: ['3200x1184', '3200x1376'], 11: ['2560x944', '2560x1104'],
  8: ['1600x592', '1600x688'], 7: ['1280x480', '1280x544'], 6: ['1024x384', '1024x432'],
  5: ['640x240', '640x272'], 3: ['1920x704', '1920x816'], 20: ['8160x3008', '8160x3504'],
  21: ['5760x2128', '5760x2464'],
};

// ---- SCP pop-up strip through the real UI -------------------------------------------------------------
// Fresh E140 NVRAM: Custom Menu C1 -> Control Settings -> P/A/S/M = LV-SCP, leave the menu, OK (SCP),
// move to the Image Aspect tile, OK (pop-up strip).
const TO_LV_SCP = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'right', 'ok',
  'down', 'right', 'down', 'ok'];
const FILLER = 0x60df4ac7;                                  // default strip cell filler (a1 cells, d1 n)
const ORDER = [1, 3, 2, 4, 9, 6, 7];
const ICON_A = { 1: 0x1dd, 3: 0x1dc, 2: 0x1de, 9: 0x1df, 4: 0x976 };   // stock row-16 A / B resource ids
const ICON_B = { 1: 0x1d8, 3: 0x1d7, 2: 0x1d9, 9: 0x1db, 4: 0x975 };
const cellX = (i) => 126 + 67 * i;                          // strip cell i: screen x .. +66, y 420..474

function png(file) {                                        // 8-bit RGB/RGBA, non-interlaced
  const f = fs.readFileSync(file);
  let w, h, ch; const idat = [];
  for (let o = 8; o < f.length;) {
    const n = f.readUInt32BE(o), t = f.toString('ascii', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; assert.ok(d[8] === 8 && (d[9] === 2 || d[9] === 6)); }
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? px[y * row + x - ch] : 0, b = y ? px[(y - 1) * row + x] : 0, c = y && x >= ch ? px[(y - 1) * row + x - ch] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][ft];
      px[y * row + x] = (raw[y * (row + 1) + 1 + x] + pred) & 255;
    }
  }
  return { w, h, ch, px };
}
function highlighted(file) {                                // strip cells holding yellow-green pixels
  const { w, ch, px } = png(file);
  return ORDER.map((_, i) => {
    let n = 0;
    for (let y = 420; y < 475; y++) for (let x = cellX(i); x < cellX(i) + 66; x++) {
      const o = (y * w + x) * ch;
      if (px[o] > 140 && px[o + 1] > 180 && px[o + 2] < 90) n++;
    }
    return n;
  }).flatMap((n, i) => (n > 100 ? [i] : []));
}

async function strip() {
  const E = await open(EDITS);
  const { st, rd } = E;
  for (const t of TO_LV_SCP) st(t);
  for (let i = 0; i < 3; i++) if (st('menu').gui.includes('CA_REQ_DISP')) break;
  for (const t of ['ok', 'right', 'down', 'down', 'right', 'right']) st(t);
  st(`trace:${FILLER},${0x60e9f01d}`);
  const seen = [];
  for (let step = 0; step <= ORDER.length; step++) {
    const r = st(step ? 'right' : 'ok');
    if (!step) assert.match(r.gui, /ID_ST_MENU_FUNC_DIRECT/, `aspect pop-up did not open (${r.gui})`);
    const hits = (r.hits || []).map((h) => ({ d0: parseInt(h.regs.d0, 16) >>> 0, d1: parseInt(h.regs.d1, 16) >>> 0, a1: parseInt(h.regs.a1, 16) >>> 0 }));
    const fill = hits.filter((h) => h.d1 === ORDER.length && h.d0 === 0 && h.a1 > 0x1000).at(-1);
    assert.ok(fill, `step ${step}: strip filler not run with n=7 (${JSON.stringify(hits).slice(0, 200)})`);
    const value = st('setting:270').setting.value;
    assert.equal(value, ORDER[step % ORDER.length], `step ${step}: aspect ${value}`);
    assert.ok(hits.some((h) => (h.d0 & 0xffff) === value), `step ${step}: size readout not called with aspect ${value}`);
    const cells = rd(fill.a1, 74 * ORDER.length);
    for (const [i, v] of ORDER.entries()) {
      const c = cells.subarray(74 * i, 74 * (i + 1)), type = c.readUInt16LE(0);
      if (v === 6 || v === 7) {
        const text = c.subarray(8, 74).toString('utf16le').split('\0')[0];
        assert.deepEqual([type, text], [5, v === 6 ? 'XPan' : '21:9'], `step ${step} cell ${i}`);
      } else {
        const want = (v === value ? ICON_B : ICON_A)[v];
        assert.equal(type, 3, `step ${step} cell ${i}: type ${type}`);
        assert.ok([c.readUInt16LE(2), c.readUInt16LE(4)].includes(want), `step ${step} cell ${i} (aspect ${v}): icon ${c.subarray(0, 8).toString('hex')}, want ${hex(want)}`);
      }
    }
    const shot = path.join(TMP, `strip${step}.png`);
    st(`shot:${shot}`);
    assert.deepEqual(highlighted(shot), [step % ORDER.length], `step ${step}: highlighted strip cells`);
    seen.push(value);
  }
  try { E.s.close(); } catch {}
  return seen;
}

// ---- base build ---------------------------------------------------------------------------------------
const Eb = await open(BASE);
const pb = probes(Eb);
const hb = hooks(Eb);
const selBase = afSel(Eb);
const sizeBase = readout(Eb, [1, 3, 2, 4, 9]);
const vb = Eb.s.step('SET:270=6');
assert.equal(vb.ok, false, 'base: SET 270=6 must be refused');
assert.match(vb.error, /\[1, 3, 2, 4, 9\]/, `base: unexpected validator list ${vb.error}`);
try { Eb.s.close(); } catch {}
console.log('[PASS] V base: SET 270=6 refused, descriptor [1, 3, 2, 4, 9]');

// ---- patched build --------------------------------------------------------------------------------------
const E = await open(EDITS);
const pp = probes(E);
const hp = hooks(E);
const size = readout(E, [1, 3, 2, 4, 9, 6, 7]);
for (const [k, v] of Object.entries(sizeBase)) assert.equal(size[k], v, `size readout ${k}: ${v} -> ${size[k]}`);
for (const [key, want] of Object.entries(SIZE_67)) {
  for (const [i, id] of [6, 7].entries()) assert.equal(size[`${id}.${key}`], want[i], `size readout id ${id} key ${key}`);
}
assert.equal(size['6.22'], size['1.22'], 'size readout key-22 shortcut');
assert.equal(size['1.22'], sizeBase['1.22']);
console.log(`[PASS] T size title: ${Object.keys(sizeBase).length} stock-id results identical to base; 6/7 all ${Object.keys(SIZE_67).length} keys, L ${size['6.0']} / ${size['7.0']}`);
assert.equal(afSel(E), 1, 'af_sel: default 4:3 must read 1');
assert.equal(selBase, 1, 'base af_sel: default 4:3 must read 1');
for (const [v, want] of [[6, 3], [7, 3], [3, 3], [9, 9]]) {
  E.st(`SET:270=${v}`);
  assert.equal(E.st('setting:270').setting.value, v, `SET 270=${v} not stored`);
  assert.equal(afSel(E), want, `af_sel with aspect ${v}: GetValue out must be ${want}`);
}
console.log('[PASS] V patched: SET 270=6 / 7 accepted and stored; H af_sel: (24,sp) 6/7 -> 3, 3 -> 3, 9 -> 9');

const stockIds = new Set([1, 2, 3, 4, 8, 9, 10]);
const expect67 = {
  'W6.0': 5184, 'H6.0': 1920, 'W7.0': 5184, 'H7.0': 2224, 'W6.6': 1024, 'H6.6': 384, 'W7.6': 1024, 'H7.6': 432,
  'W6.2': 160, 'H6.2': 64, 'W7.2': 160, 'H7.2': 64,
};
let nStock = 0;
for (const [k, v] of Object.entries(pp)) {
  const id = Number(k.split('.')[k.startsWith('W') || k.startsWith('H') ? 0 : 1].replace(/^[WH]/, ''));
  // AF chains: misses (0,5,8,11,12) now skip the log call, but their result must equal the stock one
  if (stockIds.has(id) || (k.startsWith('D') && ![6, 7].includes(id))) {
    assert.equal(v, pb[k], `${k}: stock id changed (${pb[k]} -> ${v})`);
    nStock++;
  }
}
for (const [k, v] of Object.entries(expect67)) assert.equal(pp[k], v, `${k}: expected ${v}, got ${pp[k]}`);
for (const n of ['S1', 'S2', 'S3', 'S4', 'S10']) {
  assert.equal(pp[`${n}.6`], '640x240', `${n} id 6`); assert.equal(pp[`${n}.7`], '640x272', `${n} id 7`);
}
assert.equal(pp['S5.6'], '65x24'); assert.equal(pp['S5.7'], '21x9');
for (const n of ['S7', 'S8', 'S9']) {
  assert.equal(pp[`${n}.6`], pp[`${n}.3`], `${n} id 6 must be the 16:9 box`);
  assert.equal(pp[`${n}.7`], pp[`${n}.3`], `${n} id 7 must be the 16:9 box`);
}
for (const n of ['D1', 'D2']) for (const id of [6, 7]) assert.equal(pp[`${n}.${id}`], pp[`${n}.3`], `${n} id ${id} must be 16:9`);
console.log(`[PASS] W/S/D: ${nStock} stock-id results identical to base; 6/7: L ${pp['W6.0']}x${pp['H6.0']} / ${pp['W7.0']}x${pp['H7.0']}, `
  + `S1-S4/S10 640x240 / 640x272, S5 65:24 / 21:9, S7-S9 = 16:9 ${pp['S7.3']}, AF rows/cols = 16:9 ${pp['D1.3']} | ${pp['D2.3']}`);

for (const [k, v] of Object.entries(hp)) {
  const id = Number(k.split('.')[1]);
  if (id === 6 || id === 7) assert.equal(v, 3, `${k}: 6/7 must map to 3`);
  else assert.equal(v, hb[k], `${k}: id ${id} changed (${hb[k]} -> ${v})`);
}
console.log(`[PASS] H ag1/ag2/mt/sv: 6/7 -> 3, ${Object.keys(hp).filter((k) => !/\.(6|7)$/.test(k)).length} other id runs identical to base, replayed registers set`);

// ---- shooting with Panorama set (om-emu keeps no setting across restart: a stock 16:9 resets to 4:3 too,
// so persistence across power-off is a camera-only check) ------------------------------------------------
E.st('SET:270=6');
for (const t of ['menu', 'wait:800', 'menu', 'wait:800', 's1', 'wait:500', 's2', 'wait:1500']) E.st(t);
assert.equal(E.st('setting:270').setting.value, 6, 'Panorama lost after menu / S1 / S2');
const v5 = E.s.step('SET:270=5');
assert.equal(v5.ok, false, 'SET 270=5 must stay refused');
assert.match(v5.error, /\[1, 3, 2, 4, 9, 6, 7\]/, `patched validator list: ${v5.error}`);
try { E.s.close(); } catch {}
console.log('[PASS] B Panorama set: menu round trip + S1/S2 accepted, setting kept; V 5 still refused, list [1, 3, 2, 4, 9, 6, 7]');
const seen = await strip();
console.log(`[PASS] U SCP strip: cells 4:3 16:9 3:2 1:1 3:4 XPan 21:9, values stepped ${seen.join(',')}, selected cell highlighted each step`);
fs.rmSync(TMP, { recursive: true, force: true });
