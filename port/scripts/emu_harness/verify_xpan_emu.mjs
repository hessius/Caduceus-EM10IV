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
 *      filler's cell order is 4:3 16:9 3:2 1:1 3:4 XPan 21:9 (all seven cells type 3: stock RIDs, then the new filled-box RIDs 0x7e00..0x7e03), the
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
 *   L  filled-box labels (docs/xpan_labels.md): osd_bitmap_get 0x60d0c4ff: RIDs 0x7e00..0x7e03 -> PTRS + 4*i, every
 *      other RID (stock icons, 0, 0x1dff, 0x7dff, 0x7e04, 0xffff, ...) returns the base build's a0 and ALL other
 *      registers equal the base's (only a0 may differ; psw flags of the final add are dead across a call), d1 kept; the four records are fmt 10 / 8 bpp / u16 rows,
 *      every PackBits row ends in 0x00; strip cells 5/6 are type 3 with RIDs 0x7e00/0x7e01 (normal) or 0x7e02/0x7e03.
 *   B  Panorama set: menu round trip and S1/S2 accepted, setting kept (om-emu keeps no setting across a
 *      restart, stock 16:9 included, so power-cycle persistence is camera-only).
 * E140_EDITS / E140_EDITS_BASE: specs to verify (default: build caduceus_both_full_ux_xpan and
 * caduceus_both_full_ux_all).
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));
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
const EXT_WINDOWS = [[0x6122b600, 0x6122bc00], [0x61227c00, 0x61228000], [0x6122bcb0, 0x6122c000], [0x61229600, 0x61229e00]];
for (const [a, b] of spans) {
  assert.ok(!(a >= 0x6121c000 && a < 0x6122c000) || EXT_WINDOWS.some(([lo, hi]) => a >= lo && b <= hi), `ext edit ${hex(a)}..${hex(b)} outside the reserved windows ${EXT_WINDOWS.map(([l, h]) => hex(l) + '..' + hex(h))}`);
}
const extBytes = spans.filter(([a]) => a >= 0x6121c000 && a < 0x6122c000).reduce((n, [a, b]) => n + b - a, 0);
console.log(`[PASS] static: ${mine.length} feature_aspect_pano edits, none in the base build; Sec 6 ext ${extBytes} B inside the four reserved windows`);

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
  for (const [n, fn, stop, reg, wo, ho] of stackSw) for (const id of [1, 2, 3, 4, 9, 10, 6, 7, 5, 8]) {
    if (n === 'S5' && (id === 10 || id === 5 || id === 8)) continue;
    E.wr(SP, Buffer.alloc(256));                    // no stale stack between calls
    const r = E.call(fn, { [reg]: id }, [stop]);
    assert.equal(r.pc, hex(stop), `${n} id ${id} did not reach the join (${r.pc})`);
    assert.equal(R(r, 'sp'), SP, `${n}: debug stack moved`);
    const b = E.rd(SP + wo, 4), c = E.rd(SP + ho, 4);
    out[`${n}.${id}`] = `${b.readUInt32LE(0)}x${c.readUInt32LE(0)}`;
    // full state at the join: every register + the whole 256 B stack window (stock ids must equal base)
    out[`${n}.${id}.state`] = JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'cycles' && k !== 'steps')))
      + E.rd(SP, 256).toString('hex');
    out[`${n}.${id}.stack`] = E.rd(SP, 256).toString('hex');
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

// ---- Live Control (quick menu) aspect cell -------------------------------------------------------------
// Record 14 of lv_vertical_select (0x6115bbfc {u16 270, u16 n, A, B}) -> label_by_value 0x60deaeca, as the viewer calls it
// (0x60e0304a list B = selected cell, 0x60e030be list A = other cells). Every aspect must give an icon cell (kind 3): a
// kind-4 string id draws "Panorama" / "Wide" as large text that is cut off (camera-tested fault in v0.5.0-rc6-test2).
function liveControlCells(E, ids) {
  const rec = E.rd(0x6115bbfc, 12);
  assert.equal(rec.readUInt16LE(0), 270);
  const n = rec.readUInt16LE(2), out = {}, cell = SP + 512;
  for (const [name, off] of [['A', 4], ['B', 8]]) for (const v of ids) {
    E.wr(cell, Buffer.alloc(74));
    const r = E.s.input({ type: 'debug', op: 'call', fn: 0x60deaeca, frame: [0xf0, 24], regs: { a0: 0, a1: rec.readUInt32LE(off), d0: v, d1: n }, stack: [cell] }).debug;
    assert.equal(r?.end, 'return', `label_by_value ${name} ${v}: ${JSON.stringify(r).slice(0, 300)}`);
    const b = E.rd(cell, 8);
    out[`${name}${v}`] = [b.readUInt16LE(0), b.readUInt16LE(2)];
  }
  return out;
}

// ---- pixel-size title readout -------------------------------------------------------------------------
// 0x60e9f01d takes a size *setting id* in d1 and reads its value (the table key) into (28,sp); run it from
// there (0x60e9f063) with the frame it would have built, for every table key.
const PTRS = 0x61229600;          // PTRS': 6 record pointers (4 strip headers at 0x6122ba24.., 2 SCP tile headers)
const BITMAP_GET = 0x60d0c4ff;
// osd_bitmap_get from entry (d0 = RID; d1 is set by the first instruction, so entry d1 is irrelevant), full register set
function bitmapGet(E, rid) {
  const r = E.call(BITMAP_GET, { d0: rid, d1: 0x5a5a, d2: 0x11, d3: 0x22, a1: 0x33, a2: 0x44, a3: 0x55 });
  return r;
}
const BITMAP_RIDS = [0, 1, 0x1d7, 0x1d8, 0x1dc, 0x1dd, 0x1de, 0x1df, 0x1db, 0x975, 0x976, 0x1dff, 0x1e00, 0x7dff, 0x7e06, 0x7e07, 0x8000, 0xfffe, 0xffff,
  0x10000 | 0x7e00, 0x20000 | 0x1dd];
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
        const want = (v === value ? 0x7e02 : 0x7e00) + (v === 7 ? 1 : 0);
        assert.equal(type, 3, `step ${step} cell ${i}: type ${type}`);
        assert.ok([c.readUInt16LE(2), c.readUInt16LE(4)].includes(want), `step ${step} cell ${i} (aspect ${v}): icon ${c.subarray(0, 8).toString('hex')}, want ${hex(want)}`);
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
const bgBase = BITMAP_RIDS.map((rid) => bitmapGet(Eb, rid));
const sizeBase = readout(Eb, [1, 3, 2, 4, 9]);
const vb = Eb.s.step('SET:270=6');
assert.equal(vb.ok, false, 'base: SET 270=6 must be refused');
assert.match(vb.error, /\[1, 3, 2, 4, 9\]/, `base: unexpected validator list ${vb.error}`);
try { Eb.s.close(); } catch {}
console.log('[PASS] V base: SET 270=6 refused, descriptor [1, 3, 2, 4, 9]');

// ---- patched build --------------------------------------------------------------------------------------
let E = await open(EDITS);
const pp = probes(E);
{
  const got = liveControlCells(E, [1, 3, 2, 4, 9, 6, 7]), want = {};
  for (const v of [1, 3, 2, 4, 9]) { want[`A${v}`] = [3, ICON_A[v]]; want[`B${v}`] = [3, ICON_B[v]]; }
  Object.assign(want, { A6: [3, 0x7e00], A7: [3, 0x7e01], B6: [3, 0x7e02], B7: [3, 0x7e03] });
  assert.deepEqual(got, want, 'Live Control aspect cells [kind, RID]');
  console.log('[PASS] Live Control (quick menu) aspect cell: icon cells for all seven values, normal and selected (XPan 0x7e00/0x7e02, 21:9 0x7e01/0x7e03), stock RIDs kept');
}
{
  const rd32 = (a) => E.rd(a, 4).readUInt32LE(0);
  let same = 0;
  BITMAP_RIDS.forEach((rid, k) => {
    const r = bitmapGet(E, rid), b = bgBase[k];
    const lo = rid & 0xffff;
    if (lo >= 0x7e00 && lo <= 0x7e05) {   // stock ignores bits 16+ of d0 too (exthu)
      assert.equal(R(r, 'a0'), PTRS + 4 * (lo - 0x7e00), `RID ${hex(rid)}: a0 ${r.a0}`);
    } else {
      assert.equal(r.a0, b.a0, `RID ${hex(rid)}: a0 ${r.a0} != stock ${b.a0}`);
      same++;
    }
    for (const reg of Object.keys(b)) {
      if (reg === 'a0' || reg === 'psw') continue;   // psw = flags of the final add, dead across a call
      assert.equal(r[reg], b[reg], `RID ${hex(rid)}: only a0 may differ, ${reg} ${r[reg]} != ${b[reg]}`);
    }
  });
  // 0x7e00..0x7e03 explicitly (d1 = RID kept), plus the base table pointer is the stock one for a normal RID
  for (let i = 0; i < 6; i++) {
    const r = bitmapGet(E, 0x7e00 + i);
    assert.equal(R(r, 'a0'), PTRS + 4 * i);
    assert.equal(R(r, 'd1'), 0x7e00 + i, 'd1 must stay the zero-extended RID');
  }
  // the four records: fmt 10, 8 bpp, flags 1, u16 row offsets; every row body ends in 0x00 and fits the width
  const dims = [[50, 38], [50, 38], [64, 48], [64, 48], [106, 31], [106, 31]];
  dims.forEach(([w, h], i) => {
    const hdr = E.rd(rd32(PTRS + 4 * i), 24);
    assert.deepEqual([...Array(6)].map((_, j) => hdr.readUInt16LE(2 * j)), [10, w, h, 8, 1, 0], `record ${i} header`);
    const tab = hdr.readUInt32LE(16);
    assert.equal(hdr.readUInt32LE(20), 0, `record ${i} transparent`);
    const offs = E.rd(tab, 2 * h);
    for (let y = 0; y < h; y++) {
      const body = E.rd(tab + offs.readUInt16LE(2 * y), 80);
      let n = 0, p = 0;
      while (body[p]) { if (body[p] & 0x80) { n += body[p] & 0x7f; p += 2; } else { n += body[p]; p += 1 + body[p]; } assert.ok(p < 79, `record ${i} row ${y} has no terminator`); }
      assert.ok(n <= w, `record ${i} row ${y}: ${n} px > ${w}`);
    }
  });
  console.log(`[PASS] L osd_bitmap_get: 0x7e00..0x7e05 -> PTRS' ${hex(PTRS)} + 4*i (d1 kept; 0x7e06/0x7e07 stock); ${same} other RIDs: a0 and every other register equal to stock; 6 records fmt 10 / 8 bpp, all rows 0x00-terminated`);
}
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
  if (/^S[789]\./.test(k) && id === 8) continue;     // id 8 (7:5, never selectable): now the 640x480 default, checked below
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
const LVBOX = { S7: [44, 48, 'd1', 'd3'], S8: [40, 44, 'a1', 'd0'], S9: [48, 52, 'd1', 'd0'] };  // W, H slots, H scratch reg, input id reg
for (const n of ['S7', 'S8', 'S9']) {
  const [wo, ho, hreg, idreg] = LVBOX[n];
  assert.equal(pp[`${n}.6`], '640x240', `${n} id 6 must be the 640x240 XPan box`);
  assert.equal(pp[`${n}.7`], '640x272', `${n} id 7 must be the 640x272 21:9 box`);
  // ids 5/8 (never selectable) now fall to the 4:3 default
  for (const id of [5, 8]) assert.equal(pp[`${n}.${id}`], pp[`${n}.1`], `${n} id ${id} must be the default 640x480`);
  // 6/7: identical to the stock 16:9 case except the height slot (same W slot, same stack window, same exit)
  for (const id of [6, 7]) {
    const a = Buffer.from(pp[`${n}.${id}.stack`], 'hex'), b = Buffer.from(pp[`${n}.3.stack`], 'hex');
    const h = id === 6 ? 240 : 272;
    assert.equal(a.readUInt32LE(ho), h); assert.equal(a.readUInt32LE(wo), 640);
    b.writeUInt32LE(h, ho);
    assert.ok(a.equals(b), `${n} id ${id}: stack differs from the stock 16:9 case beyond the height slot`);
    const ra = JSON.parse(pp[`${n}.${id}.state`].slice(0, pp[`${n}.${id}.state`].length - 512));
    const rb = JSON.parse(pp[`${n}.3.state`].slice(0, pp[`${n}.3.state`].length - 512));
    for (const k of Object.keys(rb)) if (![hreg, 'd0', idreg, 'a0'].includes(k))   // a0 = jump-table target (a1 for S8, = hreg)
      assert.equal(ra[k], rb[k], `${n} id ${id}: register ${k} differs from the 16:9 case`);
  }
}
for (const n of ['D1', 'D2']) for (const id of [6, 7]) assert.equal(pp[`${n}.${id}`], pp[`${n}.3`], `${n} id ${id} must be 16:9`);
console.log(`[PASS] W/S/D: ${nStock} stock-id results identical to base; 6/7: L ${pp['W6.0']}x${pp['H6.0']} / ${pp['W7.0']}x${pp['H7.0']}, `
  + `S1-S4/S10 640x240 / 640x272, S5 65:24 / 21:9, S7-S9 = 640x240 / 640x272 (state + stack identical to base for stock ids), AF rows/cols = 16:9 ${pp['D1.3']} | ${pp['D2.3']}`);

for (const [k, v] of Object.entries(hp)) {
  const id = Number(k.split('.')[1]);
  if (id === 6 || id === 7) assert.equal(v, 3, `${k}: 6/7 must map to 3`);
  else assert.equal(v, hb[k], `${k}: id ${id} changed (${hb[k]} -> ${v})`);
}
console.log(`[PASS] H ag1/ag2/mt/sv: 6/7 -> 3, ${Object.keys(hp).filter((k) => !/\.(6|7)$/.test(k)).length} other id runs identical to base, replayed registers set`);

// ---- SCP aspect tile / live-view info icon / AF frame hook (docs/xpan_scp_tile.md, docs/xpan_af.md) --------------
{
  // om-emu runs one machine at a time: observe the base build, close it, then the patched build, then compare.
  const OUT = SP + 12, OUTP = SP + 0x200, OBJ = SP - 0x4000, ARG = 0x8a200000;
  const LV_STATES = [2, 3, 4, 5, 6, 7, 9];
  const collect = async (edits, ords) => {
    const X = await open(edits);
    const o = { lk: {}, chain: {}, df: {} };
    const lk = (fn, v, tbl, cnt, w) => {
      X.wr(OUT, u32(OUTP)); X.wr(OUTP, Buffer.from([0xee, 0xee, 0xee, 0xee]));    // (12,sp) holds the out pointer
      X.call(fn, { d0: v, a1: tbl, d1: cnt }, [fn + 0x17]);    // stop before the retf (0x60deaead / 0x60deaec7)
      const b = X.rd(OUTP, 4);
      return w === 2 ? (b.readUInt16LE(0) === 0xeeee ? null : b.readUInt16LE(0)) : (b[0] === 0xee ? null : b[0]);
    };
    o.site = {
      A: [X.rd(0x60df93f8, 4).readUInt32LE(0), X.rd(0x60df93fd, 1)[0]], B: [X.rd(0x60dff75a, 4).readUInt32LE(0), X.rd(0x60dff75f, 1)[0]],
      L1: [X.rd(0x60e24eee, 4).readUInt32LE(0), X.rd(0x60e24ef5, 1)[0]], L2: [X.rd(0x60e24f1f, 4).readUInt32LE(0), X.rd(0x60e24f26, 1)[0]],
    };
    for (const w of ['A', 'B']) for (let v = 0; v <= 12; v++) o.lk[`${w}${v}`] = lk(0x60deae96, v, o.site[w][0], o.site[w][1], 2);
    for (const c of ['L1', 'L2']) for (let v = 0; v <= 12; v++) o.lk[`${c}${v}`] = lk(0x60deaeb0, v, o.site[c][0], o.site[c][1], 1);
    for (const st_ of LV_STATES) o.chain[st_] = X.call(0x60d994f4, { d0: st_, d2: 0 }, ['0x60d99518'].map(Number));
    const widget = (a) => { const b = X.rd(a, 12); const n = b[1], list = b.readUInt32LE(4), style = b.readUInt32LE(8);
      return { b0: b[0], n, list, style, imgs: Array.from({ length: n }, (_, i) => X.rd(list + 16 * i, 16)), zero: X.rd(style, 14).every((x) => x === 0) }; };
    o.scpW = widget(0x6108b2c0); o.lvW = widget(0x610779c4);
    for (let id = 0; id <= 10; id++) for (const kind of [1, 2]) for (const [x, y] of [[479, 239], [399, 292], [239, 184], [320, 121]]) {
      X.wr(OBJ, Buffer.alloc(32)); X.wr(ARG, Buffer.concat([u32(0), u32(y), u32(60), u32(60), u32(kind)]));
      const r = X.s.input({ type: 'debug', op: 'call', fn: 0x60baacef, regs: { d0: 0, d1: id, a0: OBJ, a1: x }, stops: [0x60baad60], frame: [0xf0, 44] }).debug;
      assert.ok(r.ok && r.regs.pc === '0x60baad60', `df id ${id}: ${JSON.stringify(r).slice(0, 200)}`);
      const b = X.rd(OBJ, 8);
      o.df[`${id}/${kind}/${x}`] = { rect: [0, 2, 4, 6].map((i) => b.readInt16LE(i)), regs: JSON.stringify(Object.fromEntries(Object.entries(r.regs).filter(([k]) => !['cycles', 'steps', 'd1'].includes(k)))), stack: X.rd(R(r.regs, 'sp'), 64).toString('hex') };
    }
    // screens
    o.scr = {};
    for (const t_ of TO_LV_SCP) X.st(t_);
    for (let i = 0; i < 3; i++) if (X.st('menu').gui.includes('CA_REQ_DISP')) break;
    for (const v of ords) {
      X.st(`SET:270=${v}`); X.st('wait:500');
      const lv = path.join(TMP, `${edits === EDITS ? 'n' : 'b'}_lv_${v}.png`); X.st(`shot:${lv}`);
      X.st('ok'); X.st('wait:300');
      const scp = path.join(TMP, `${edits === EDITS ? 'n' : 'b'}_scp_${v}.png`); X.st(`shot:${scp}`);
      o.scr[`${edits === EDITS ? 'n' : 'b'}lv${v}`] = png(lv); o.scr[`${edits === EDITS ? 'n' : 'b'}scp${v}`] = png(scp);
      X.st('s1'); X.st('wait:600');
    }
    try { X.s.close(); } catch {}
    return o;
  };
  try { E.s.close(); } catch {}
  const ob = await collect(BASE, [1, 3, 2, 9, 4]);
  const on = await collect(EDITS, [1, 3, 2, 9, 4, 6, 7, 1, 7, 6]);
  E = await open(EDITS);
  assert.deepEqual([ob.site.A[1], ob.site.B[1], ob.site.L1[1], ob.site.L2[1]], [6, 6, 5, 4], 'base counts');
  assert.deepEqual([on.site.A[1], on.site.B[1], on.site.L1[1], on.site.L2[1]], [7, 7, 7, 6], 'patched counts');
  const SCP_STATE = { 1: 2, 3: 6, 2: 3, 4: 5, 9: 4, 6: 7, 7: 8 };      // value -> state; image index = state - 2
  const LV_STATE = { 1: 2, 2: 4, 9: 6, 4: 5, 3: 3, 6: 7, 7: 9 };
  const LV_IDX = { 2: 0, 4: 1, 6: 2, 5: 4, 3: 3, 7: 5, 9: 6 };           // state -> image index of the draw chain
  for (const w of ['A', 'B']) for (let v = 0; v <= 12; v++) {
    const b = ob.lk[`${w}${v}`], n = on.lk[`${w}${v}`];
    if (v === 6 || v === 7) { assert.equal(b, null, `base writer ${w}: value ${v} must miss`); assert.equal(n, SCP_STATE[v], `SCP writer ${w}: value ${v} -> state ${SCP_STATE[v]}, got ${n}`); }
    else if (v === 10) assert.equal(n, null, `SCP writer ${w}: value 10 (never selectable) is dropped`);
    else assert.equal(n, b, `SCP writer ${w}: stock value ${v} changed ${b} -> ${n}`);
    if (SCP_STATE[v]) assert.equal(n, SCP_STATE[v]);
  }
  for (const c of ['L1', 'L2']) for (let v = 0; v <= 12; v++) {
    const b = ob.lk[`${c}${v}`], n = on.lk[`${c}${v}`];
    if (v === 6 || v === 7) { assert.equal(b, null); assert.equal(n, LV_STATE[v], `LV table ${c}: value ${v} -> ${LV_STATE[v]}, got ${n}`); }
    else if (c === 'L2' && v === 1) assert.equal(n, null, 'LV case 2 starts at entry 1: value 1 stays a miss');
    else assert.equal(n, b, `LV table ${c}: stock value ${v} changed ${b} -> ${n}`);
  }
  for (const st_ of [2, 3, 4, 5, 6]) {
    const b = ob.chain[st_], n = on.chain[st_];
    assert.equal(n.pc, '0x60d99518');
    for (const k of Object.keys(b)) if (!['cycles', 'steps', 'psw'].includes(k)) assert.equal(n[k], b[k], `LV index chain state ${st_}: ${k} ${b[k]} -> ${n[k]}`);
  }
  for (const [st_, idx] of Object.entries(LV_IDX)) assert.equal(R(on.chain[st_], 'd2'), idx, `LV state ${st_} -> image ${idx}`);
  for (const [name, key, rids] of [['SCP', 'scpW', [0x7e04, 0x7e05]], ['LV', 'lvW', [0x7e00, 0x7e01]]]) {
    const wb = ob[key], wn = on[key];
    assert.deepEqual([wb.b0, wb.n, wn.b0, wn.n], [2, 5, 2, 7], `${name} widget counts`);
    for (let i = 0; i < 5; i++) assert.ok(wb.imgs[i].equals(wn.imgs[i]), `${name} image ${i} changed`);
    rids.forEach((rid, j) => {
      const e = wn.imgs[5 + j]; assert.ok(e.subarray(0, 12).equals(wn.imgs[0].subarray(0, 12)), `${name} new entry ${j} header`);
      assert.equal(e.readUInt32LE(12), rid, `${name} new entry ${j} RID`);
    });
    assert.ok(wn.style >= 0x61229600 && wn.style + 14 <= 0x61229e00, `${name} style array outside the window`);
    assert.ok(wn.zero, `${name} style array: at least 14 zero bytes`);
  }
  assert.equal(on.scpW.style, on.lvW.style, 'both widgets share the zero style array');
  console.log('[PASS] SCP / LV state tables: both SCP writers map 1,3,2,4,9,6,7 -> states 2,6,3,5,4,7,8 (images 0,4,1,3,2,5,6), stock values identical to base, value 10 dropped; '
    + 'LV icon tables 6/7 -> states 7/9, case 2 still starts at entry 1; image-index chain: stock states 2-6 identical to base in every register, 7 -> 5, 9 -> 6; widgets 7 images, 14+ zero style bytes');
  let nDf = 0;
  for (const k of Object.keys(ob.df)) {
    const [id, kind, x] = k.split('/').map(Number), n = on.df[k], b = ob.df[k], ref = on.df[`3/${kind}/${x}`];
    if (id === 6 || id === 7) assert.deepEqual(n, ref, `df id ${id} kind ${kind} x ${x}: must equal 16:9`);
    else assert.deepEqual(n, b, `df id ${id} kind ${kind} x ${x}: stock id changed`);
    nDf++;
  }
  const t = on.df['6/1/479'].rect, t0 = ob.df['6/1/479'].rect;
  assert.deepEqual(t0, [245, 105, 30, 30], 'base: tap 540,240 frame');
  assert.deepEqual(t, [253, 103, 33, 33], 'patched: tap 540,240 frame');
  console.log(`[PASS] AF frame hook 0x60baacef: ${nDf} id/kind/point runs, ids 6/7 == id 3 (16:9), the other ids 0-10 identical to base incl. registers and stack; tap 540,240: centre ${2 * (t0[0] + t0[2] / 2)} -> ${2 * (t[0] + t[2] / 2)} px`);
  for (const v of [1, 3, 2, 9, 4]) for (const k of ['lv', 'scp'])
    assert.ok(ob.scr[`b${k}${v}`].px.equals(on.scr[`n${k}${v}`].px), `${k} aspect ${v}: stock aspect not pixel-identical to the build without the module`);
  const g = on.scr;
  const box = (k, v, x0, y0, x1, y1) => { const q = g[`n${k}${v}`]; const o = []; for (let y = y0; y < y1; y++) o.push(q.px.subarray((y * q.w + x0) * q.ch, (y * q.w + x1) * q.ch)); return Buffer.concat(o); };
  const diffOutside = (a, b, x0, y0, x1, y1) => { let n = 0; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { if (x >= x0 && x < x1 && y >= y0 && y < y1) continue; const o = (y * a.w + x) * a.ch; for (let c = 0; c < a.ch; c++) if (a.px[o + c] !== b.px[o + c]) { n++; break; } } return n; };
  for (const v of [6, 7]) {
    assert.equal(diffOutside(g[`nscp${v}`], g.nscp1, 455, 274, 521, 301), 0, `SCP aspect ${v}: pixels differ from 4:3 outside the tile area`);
    assert.equal(diffOutside(g[`nlv${v}`], g.nlv1, 654, 261, 700, 291), 0, `LV aspect ${v}: pixels differ from 4:3 outside the icon area`);
    assert.ok(!box('scp', v, 455, 274, 521, 301).equals(box('scp', 1, 455, 274, 521, 301)), `SCP aspect ${v}: tile unchanged (still 4:3)`);
    assert.ok(!box('lv', v, 654, 261, 700, 291).equals(box('lv', 1, 654, 261, 700, 291)), `LV aspect ${v}: icon hidden / unchanged`);
  }
  assert.ok(!box('scp', 6, 455, 274, 521, 301).equals(box('scp', 7, 455, 274, 521, 301)), 'SCP XPan and 21:9 tiles must differ');
  assert.ok(!box('lv', 6, 654, 261, 700, 291).equals(box('lv', 7, 654, 261, 700, 291)), 'LV XPan and 21:9 icons must differ');
  console.log('[PASS] SCP / LV screens: 1,3,2,9,4 pixel-identical to the build without the module (720x480 frames); XPan / 21:9 change only the tile (455..520 x 274..300) / icon (654..699 x 261..290) area and differ from each other and from 4:3 (orders 1,7,6 after 6,7)');
}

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
