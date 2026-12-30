#!/usr/bin/env node
/**
 * Runs the looks of the colour test through a firmware build in om-emu and writes the colour tables the firmware makes from them,
 * for `colour_test.py tables`. emulator-only: om-emu has no image processor, so no picture is developed here.
 *
 *   node port/scripts/colour/dump_look_tables_emu.mjs EDITS.json OUT.json
 *   node port/scripts/colour/dump_look_tables_emu.mjs dev OUT.json     (builds the looks from this tree first)
 *
 * Same direct calls as verify_film_sims_emu.mjs: color_selector 0x603bd2ab, then fs_apply (address from the edits).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { omEmu } from '../emu_harness/om_emu.mjs';
import { tp } from '../emu_harness/tmpdir.mjs';
import { openSession } from '../emu_harness/e140_session.mjs';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
let [edits, out] = process.argv.slice(2);
if (!out) throw new Error('usage: dump_look_tables_emu.mjs EDITS.json OUT.json');
const STOCK_CCM = [150, -16, -6, -10, 148, -10, -4, -20, 152].map((v) => v & 0xffff);
const BASE_LUT = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/scripts/colour/tone_hsm.json'), 'utf8')).base_lut;

const u16hex = (a) => Buffer.from(new Uint16Array(a).buffer).toString('hex');
const u16s = (hex) => { const b = Buffer.from(hex, 'hex'); return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16LE(2 * i)); };

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}: ${r.stderr}`);
}

if (edits === 'dev') {
  edits = tp('colour_dev/edits.json');
  fs.mkdirSync(path.dirname(edits), { recursive: true });
  run('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); stock, comps, bk = b.check_stock_and_decode(cfg)
open(sys.argv[1], 'w').write(json.dumps(b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['look_hms'], film_entry='both')[0]))`, edits]);
}
const fsApply = Number(/fs_apply=(0x[0-9a-f]+)/i.exec(JSON.parse(fs.readFileSync(edits, 'utf8')).edits.map((e) => e.why || '').join('\n'))?.[1]);
assert.ok(fsApply, 'no fs_apply address in the edits');
const looks = tp('colour_looks.bin'), card = tp('colour_card.bin');
run('python3', ['port/scripts/colour/colour_test.py', 'looks', looks]);
run('node', [omEmu('emu/bin/card.mjs'), 'new', card, '--model', 'E140']);
const bin = fs.readFileSync(looks), n = bin.readUInt16LE(24);
const name = (i) => bin.subarray(64 + 64 * i + 48, 128 + 64 * i).toString('latin1').replace(/\0.*$/s, '');

const s = await openSession({ model: 'E140', patch: [edits], card, cardPut: [`EM10MOD\\LOOKS.BIN=${looks}`], say: () => {} });
const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `step ${t} failed`); return r; };
const call = (fn, frame, mem, read) => {
  const r = s.input({ type: 'debug', op: 'call', fn, frame: [0xf0, frame], regs: { a0: 'scratch' }, mem, read, scratch: 0x4000 });
  assert.equal(r.debug?.ok, true, `call 0x${fn.toString(16)} failed: ${JSON.stringify(r).slice(0, 300)}`);
  return r.debug.reads.map((x) => x.hex);
};
step('wait:1500');
step('s1');
for (const t of ['menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu']) step(t);
assert.equal(step('setting:111').setting.value, 21, 'could not switch to Color Creator');

const doc = { emulator_only: true, edits: path.basename(path.dirname(path.resolve(edits))), stock_ccm: STOCK_CCM, looks: [] };
for (let i = 0; i < n; i++) {
  step(`SET:617=${i}`);
  const mem = [
    ['scratch+0x0004', '=scratch+0x0100'],                  // ctx: request, output, flags
    ['scratch+0x000c', '=scratch+0x1000'],
    ['scratch+0x003c', '=0'],
    ['scratch+0x1004', '00010000'],
    ['scratch+0x1050', u16hex(STOCK_CCM)],                  // output+80
    ['scratch+0x1a30', '=scratch+0x2000'],                  // output+2608: tone table
    ['scratch+0x2000', u16hex(BASE_LUT)],
  ];
  const [sat, hsl] = call(0x603bd2ab, 20, mem, [['scratch+0x0818', 12], ['scratch+0x12b0', 288]]);
  const [ccm, ptr, own, base] = call(fsApply, 128, mem, [['scratch+0x1050', 18], ['scratch+0x1a30', 4], ['scratch+0x1a34', 512], ['scratch+0x2000', 512]]);
  const rec = u16s(hsl), at = (o) => Array.from({ length: 12 }, (_, r) => rec[(r * 24 + o) / 2]);
  // the firmware points output+2608 at its own copy (output+2612) when it changes the tone
  const copied = (Buffer.from(ptr, 'hex').readUInt32LE(0) & 0xfff) !== 0 && u16s(own).some((v) => v);
  doc.looks.push({ name: name(i), sat: [...Buffer.from(sat, 'hex')].map((v) => (v << 24) >> 24), hue: at(18), light: at(22), ccm: u16s(ccm), lut: u16s(copied ? own : base) });
}
s.close();
fs.writeFileSync(out, JSON.stringify(doc));
console.log(`${n} looks read from ${doc.edits} (emulator-only)`);
