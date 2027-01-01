#!/usr/bin/env node
/**
 * Look tiles in the ART and Video quick menus (port/docs/v0.5.2_probe_looks.md section 1c), emulator-only.
 * Builds the module set of port/releases/v0.5.2 from this tree and loads a 31-look LOOKS.BIN. For every look, in the values
 * strip records of the ART quick menu (0) and every Picture Mode strip (0x1a, 0x1b, 0x1f and the 44x32 one), the label must
 * stay an icon (v0.5.2 turned it into two letters) and that icon must be drawn as this slot's look tile.
 * Then opens the Picture Mode strip in P: no redraw may use more than the 1024 commands an OSD command list holds
 * (the firmware drops the rest, which cut off the last tiles and the arrow).
 * Usage: verify_look_tiles_emu.mjs [edits.json]  (default: build from this tree)
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import { drawIcon } from './tile_draw.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');
const EDITS = process.argv[2] || tp('look_tiles.json'), CARD = tp('look_tiles_card.bin'), LOOKS = tp('look_tiles_looks.bin');
const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
if (!process.argv[2]) run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
rel = json.load(open('port/releases/v0.5.2/edits.json'))['release']
json.dump(b.build_dev_modules(cfg, bk[0x100]['dec'], rel['modules'], version=rel['fw_version'], film_entry='both', layout='v2')[0], open(sys.argv[1], 'w'))
`, EDITS]);
run('python3', ['-c', `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS as D, build_looks_bin
open(sys.argv[1], 'wb').write(build_looks_bin([dict(D[i % len(D)], name=f'{chr(65 + i % 26)}{i % 10} Look') for i in range(31)], force_v4=True))
`, LOOKS]);
run('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force']);
run('node', [CARD_MJS, 'put', CARD, LOOKS, 'EM10MOD/LOOKS.BIN']);

const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${JSON.stringify(r).slice(0, 300)}`); return r; };
const rd = (a, n) => Buffer.from(st(`read:0x${(a >>> 0).toString(16)}:${n}`).hex, 'hex');
const u32 = (a) => rd(a, 4).readUInt32LE(0);
st('wait:3000');

const LABEL_BY_VALUE = 0x60deaeca, OSD_CMD = 0x60bae290;
const label = (key, tbl, n) => {
  const r = s.input({ type: 'debug', op: 'call', fn: LABEL_BY_VALUE, frame: [0xf0, 24], regs: { d0: key, d1: n, a0: 'scratch+0x100', a1: tbl },
    stack: ['scratch+0x200'], mem: [['scratch+0x200', '00'.repeat(76)]], read: [['scratch+0x200', 76]], scratch: 0x400 });
  assert.equal(r.debug?.ok, true, JSON.stringify(r).slice(0, 300));
  const b = Buffer.from(r.debug.reads[0].hex, 'hex');
  return { kind: b.readUInt16LE(0), rid: b.readUInt16LE(2) };
};
// ART dial list value -> filter << 8 | type (row order is the same)
const art = Array.from({ length: 31 }, (_, i) => u32(0x61137edc + 16 * i + 12));
const pm = Array.from({ length: 31 }, (_, i) => u32(0x6114cb18 + 12 * i));
const pm16 = pm.map((v) => (v > 0xff ? (v & 0xff) << 16 | v >> 8 : v));
// [name, keys, rows, [table, w, h]...]; strips 0x1a.. = {filter << 8 | type or type << 16 | filter} rows
const strip = (rec, w = 64, h = 48) => { const b = rd(rec, 16); return [b.readUInt16LE(12), [b.readUInt32LE(4), 50, 38], [b.readUInt32LE(8), w, h]]; };
const small = rd(0x6115fae8, 8);   // {sid 111, rows, table}: 44x32 strip
let maxRects = 0;
const refs = { 50: new Set(), 64: new Set(), 44: new Set() };
for (const [name, keys, n, ...tabs] of [
  ['ART quick menu', art, ...strip(0x6114fd10)], ['strip 0x1a', pm, ...strip(0x611502c0)], ['strip 0x1b', pm16, ...strip(0x611502f4)],
  ['strip 0x1f', pm16, ...strip(0x611503c4)], ['44x32 strip', pm, small.readUInt16LE(2), [small.readUInt32LE(4), 44, 32]],
]) {
  for (const [tab, w, h] of tabs) {
    const tiles = keys.map((key, i) => {
      const l = label(key, tab, n);
      assert.equal(l.kind, 3, `${name} ${w}x${h}: look ${i} (key ${key}) must stay an icon`);
      const t = drawIcon(s, l.rid);
      assert.deepEqual([t.fmt, t.w, t.h], ['tile', w, h], `${name}: look ${i} drawn as a look tile`);
      maxRects = Math.max(maxRects, t.rects);
      return Buffer.from(t.rows.flat()).toString('hex');
    });
    assert.equal(new Set(tiles).size, 31, `${name} ${w}x${h}: 31 different tiles`);
    refs[w].add(tiles.join());
  }
}
assert.deepEqual([refs[50].size, refs[64].size, refs[44].size], [1, 1, 1], 'every strip shows the same tiles');

// LV Super Control Panel on, open the P mode Picture Mode strip, step through every look
for (const t of 'menu,left,down,down,down,down,right,down,down,right,ok,down,right,down,ok,menu,menu,menu,wait:900,ok,wait:500,left,ok,wait:300'.split(',')) st(t);
st(`trace:0x${OSD_CMD.toString(16)}`);
const cmds = Array.from({ length: 34 }, () => Object.values(st('right').hit_counts ?? {}).reduce((a, b) => a + b, 0));
assert.ok(Math.max(...cmds) > 250, `the strip was redrawn (${cmds})`);
assert.ok(Math.max(...cmds) < 1024, `a strip redraw must fit the 1024-command OSD list (${cmds})`);
s.close();
console.log(`  at most ${maxRects} rectangles a tile, ${Math.max(...cmds)} OSD commands a strip step (limit 1024)`);
console.log('verify_look_tiles_emu: PASS (31 look tiles in the ART quick menu and all Picture Mode strips) (emulator-only)');
