#!/usr/bin/env node
/**
 * Does the stock firmware write to these RAM bytes? (AGENTS.md hard rule 7; emulator-only)
 * Fills each range (and 16 bytes on both sides, for comparison) with a pattern after the start-up, uses the camera, and
 * looks for changed bytes; then again with the inverse pattern, so that a write of the same value is seen too.
 *
 * Usage: node port/scripts/emu_harness/probe_ram_bytes.mjs 0xA27948F3:13 [ADDRESS:BYTES ...] [--edits=EDITS.json]
 */
import { omEmu } from './om_emu.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tp } from './tmpdir.mjs';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const args = process.argv.slice(2);
const edits = args.find((a) => a.startsWith('--edits='))?.slice(8);
const ranges = args.filter((a) => !a.startsWith('--')).map((a) => a.split(':').map(Number));
if (!ranges.length || ranges.some((r) => r.length !== 2 || r.some(Number.isNaN))) throw new Error('give ADDRESS:BYTES');
const PAD = 16;
const USE = ['s1', 's2', 'wait:3000', 'play', 'wait:800', 'info', 'play', 'menu', 'ok', 'down', 'ok', 'menu', 'menu', 'ok', 'down',
  'ok', 'info', 'info', 's1', 's2', 'wait:3000'];

function step(s, t) {
  const r = s.step(t);
  if (!r.ok) throw new Error(`${t}: ${r.error}`);
  return r;
}

let bad = 0;
for (const fill of [0xa5, 0x5a]) {
  const cardFile = tp('probe_ram_card.bin');
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', cardFile, '--model', 'E140', '--force'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`card: ${r.stderr}`);
  const s = await openSession({ model: 'E140', patch: edits ? [path.resolve(edits)] : [], card: cardFile, say: () => {} });
  step(s, 'wait:2500');
  for (const [at, n] of ranges) {
    const before = step(s, `read:0x${at.toString(16)}:${n}`).hex;
    console.log(`0x${at.toString(16)} +${n} after start-up: ${before}`);
    step(s, `write:0x${(at - PAD).toString(16)}=${fill.toString(16).padStart(2, '0').repeat(n + 2 * PAD)}`);
  }
  for (const k of USE) step(s, k);
  for (const [at, n] of ranges) {
    const got = Buffer.from(step(s, `read:0x${(at - PAD).toString(16)}:${n + 2 * PAD}`).hex, 'hex');
    const hit = [...got.keys()].filter((i) => got[i] !== fill);
    const own = hit.filter((i) => i >= PAD && i < PAD + n);
    bad += own.length;
    console.log(`fill ${fill.toString(16)}: ${own.length} of ${n} bytes written, ${hit.length - own.length} of ${2 * PAD} neighbours written`
      + (own.length ? ` (${own.map((i) => '0x' + (at - PAD + i).toString(16)).join(', ')})` : ''));
  }
  const sum = s.close();
  if (!sum.ok) { bad += 1; console.log(`session errors: ${JSON.stringify(sum.errors)}`); }
}
console.log(bad ? 'FAIL' : 'PASS not written (emulator-only)');
process.exit(bad ? 1 : 0);
