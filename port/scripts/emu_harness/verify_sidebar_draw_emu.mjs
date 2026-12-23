#!/usr/bin/env node
/**
 * ART sidebar slot painter 0x60c501fd in om-emu (docs/art_sidebar_values.md, emulator-only): which sprites it draws per slot.
 * c3d_draw_sprite (0x60c50eba) is replaced by a logger in a temporary copy of E140_EDITS; no GL output is involved.
 *   - stock ids: one base + one icon per slot, same positions as stock
 *   - composite ids (all 71 row x value x state combinations, every slot): base, name card, value strip
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));
const EDITS = path.resolve(process.env.E140_EDITS);
const HAS_BORDER = (JSON.parse(fs.readFileSync(EDITS, 'utf8')).modules || []).includes('feature_border');
const OUT = tp('e140_sidebar_draw.json');
const LOG = 0x63204000, CMD = 0x63205000;

const py = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg); dec = bk[0x100]['dec']
SRC = '''.am33_2
.text
.global _start
_start:
    mov ${LOG}, a2
    mov (a2), d2
    mov d2, d3
    asl 4, d3
    add a2, d3
    add 16, d3
    mov d3, a2
    mov d0, (a2)
    mov d1, (4, a2)
    mov a0, d0
    mov d0, (8, a2)
    mov a1, d0
    mov d0, (12, a2)
    inc d2
    mov d2, (${LOG})
    ret [d2, d3, a2], 32
'''
AT, FN = 0x61224f00, 0x60c50eba
blob, _ = b.assemble_asm(SRC, AT, {})
jmp, _ = b.assemble_asm('.am33_2\\n.text\\n.global _start\\n_start:\\n jmp tgt\\n', FN, {'tgt': AT}, audit=False)
s = json.load(open(${JSON.stringify(EDITS)}))
for a, n, e in ((AT, blob, b'\\xff' * len(blob)), (FN, jmp, dec[FN - 0x60020020:FN - 0x60020020 + len(jmp)])):
    s['edits'].append({'kind': '0x100', 'addr': hex(a), 'expect': e.hex(), 'new': n.hex(), 'why': 'draw logger (test only)'})
    s['allowlisted_sites'].append([a, a + len(n)])
json.dump(s, open(${JSON.stringify(OUT)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8' });
assert.equal(py.status, 0, py.stderr);

const GLOW = [0, 1, 5, 6, 7], TINT = [0, 1, 8, 9, 10], AMT = [0, 1, 2, 3, 4], SHARP = [0, 1, 2, 3, 11];
const ids = [];
for (const [unsel, sel, v] of [[0x24, 0x59, GLOW], [0x25, 0x5a, TINT], [0x26, 0x1a1, AMT], [0x27, 0x1a2, TINT], [0x28, 0x1a3, AMT], [0x1a0, 0x1a4, SHARP]]) {
  for (const x of v) ids.push(0x8000 | (x << 9) | unsel, 0x8000 | ((x + 12) << 9) | sel);
}
if (HAS_BORDER) {
  ids.push(0x8000 | (13 << 9) | 0x56);
  for (let v = 1; v <= 10; v++) ids.push(0x8000 | ((23 + v) << 9) | 0x56);
}
assert.equal(new Set(ids).size, HAS_BORDER ? 71 : 60);

const BASE = [0x14a, 0x14c, 0x14d, 0x14d, 0x14e], BASE_Y = [352, 282, 214, 146, 78], ICON_Y = [363, 293, 225, 157, 89];
const want = (v) => v.flatMap((id, i) => [[9, BASE[i], 0, BASE_Y[i]],
  ...(id & 0x8000 ? [[5, id & 0x1ff, 17, ICON_Y[i]], [5, 0xc0 + ((id >> 9) & 63), 17, ICON_Y[i]]] : [[5, id, 17, ICON_Y[i]]])]);

const s = await openSession({ model: 'E140', patch: [OUT], say: () => {} });
try {
  assert.equal(s.step('wait:1500').ok, true);
  const write = (a, b) => assert.equal(s.input({ type: 'debug', op: 'write', addr: a, hex: b.toString('hex') }).debug?.ok, true);
  const draw = (v) => {
    const c = Buffer.alloc(48);
    c[4] = 3; c[5] = 5; c[46] = 1;   // option strip mode, 5 rows, no EV ring
    v.forEach((id, i) => c.writeUInt16LE(id, 6 + 2 * i));
    BASE.forEach((id, i) => c.writeUInt16LE(id, 16 + 2 * i));
    write(CMD, c); write(LOG, Buffer.alloc(1024));
    const r = s.input({ type: 'debug', op: 'call', fn: 0x60c501fd, frame: [0xf0, 140], stops: [0x60c50488], limit: 2000000, regs: { a0: CMD } });
    assert.equal(r.debug?.end, 'stop', JSON.stringify(r).slice(0, 300));
    const b = Buffer.from(s.input({ type: 'debug', op: 'read', addr: LOG, size: 1024 }).debug.hex, 'hex');
    return Array.from({ length: b.readUInt32LE(0) }, (_, i) => 16 + 16 * i)
      .map((o) => [b.readUInt32LE(o), b.readUInt32LE(o + 4), b.readFloatLE(o + 8), b.readFloatLE(o + 12)]);
  };
  const stock = [0x148, 0x01, 0x1f, 0x29, 0x2e];
  assert.deepEqual(draw(stock), want(stock), 'stock ids');
  for (let i = 0; i < ids.length; i++) {
    const v = [0, 1, 2, 3, 4].map((k) => ids[(i + k) % ids.length]);
    assert.deepEqual(draw(v), want(v), `composite ids from ${i}`);
  }
  // Stock packer 0x60d59c3a (disp_info+52 u32[5] -> packet +6 u16[5]) with composite ids: no range check, no truncation
  const DI = 0x63206000, PKT = 0x63207000;
  for (let i = 0; i < ids.length; i += 5) {
    const v = [0, 1, 2, 3, 4].map((k) => ids[(i + k) % ids.length]);
    const d = Buffer.alloc(176); v.forEach((id, k) => d.writeUInt32LE(id, 52 + 4 * k));
    d[48] = 4; d[49] = 5;
    write(DI, d); write(PKT, Buffer.alloc(64, 0xee));
    const r = s.input({ type: 'debug', op: 'call', fn: 0x60d59c3a, frame: [0xf0, 24], limit: 100000, regs: { a0: DI - 856, a1: PKT } });
    assert.equal(r.debug?.end, 'return', JSON.stringify(r).slice(0, 300));
    const pk = Buffer.from(s.input({ type: 'debug', op: 'read', addr: PKT, size: 64 }).debug.hex, 'hex');
    assert.deepEqual(v.map((_, k) => pk.readUInt16LE(6 + 2 * k)), v, `packer keeps composite ids (${i})`);
  }
  console.log('  [PASS] stock packer 0x60d59c3a copies composite ids u32 -> u16 unchanged (emulator-only)');
} finally { s.close(); }
console.log(`verify_sidebar_draw_emu: PASS, ${ids.length} row icons x 5 slots (emulator-only)`);
process.exit(0);
