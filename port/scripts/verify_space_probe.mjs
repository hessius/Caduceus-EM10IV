#!/usr/bin/env node
/**
 * om-emu check of the DIAGNOSTIC space probe (feature_space_probe, port/docs/space_sources.md). emulator-only.
 *
 * om-emu maps the whole image, so every probed range reads as loaded: the expected first result is all 'Y'.
 * The script then simulates the camera's failure cases by poking RAM and reopening Setup -> Firmware:
 *   Sec 7 first marker cleared   -> '7N' (head was OK on the first run: overwritten, not "never loaded")
 *   one Sec 1 filler word        -> '1N'
 * and, in a fresh session where the Sec 1 head is cleared before the first run, '1X' (never loaded).
 *
 * Usage: node port/scripts/verify_space_probe.mjs EDITS.json [early]
 */
import { omEmu } from './emu_harness/om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const EDITS = path.resolve(process.argv[2] || path.join(ROOT, 'tmp/sp_full.json'));
const EARLY = process.argv[3] === 'early';
const CARD = path.join(ROOT, 'tmp/e140_space_probe_card.bin');

function card() {
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', CARD, '--model', 'E140', '--force'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`card: ${r.stderr}`);
}

const NAV = ['menu', 'down', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'down', 'down', 'ok'];
const OUT = ['menu', 'wait:800'];          // back to the Setup list, cursor stays on Firmware
const REOPEN = ['ok', 'wait:800'];

function readFw(s) {
  const lbl = Buffer.from(s.step('read:0x6121bfb0:9').hex, 'hex').toString('latin1');
  const ver = Buffer.from(s.step('read:0x6121bfc0:8').hex, 'hex').toString('utf16le');
  return { lbl: lbl.replace(/\0.*$/, ''), ver: ver.replace(/\0.*$/, '') };
}

async function session(fn) {
  card();
  const s = await openSession({ model: 'E140', patch: [EDITS], card: CARD, say: () => {} });
  try {
    assert.equal(s.step('wait:2500').ok, true);
    await fn(s);
  } finally {
    const sum = s.close();
    assert.equal(sum.ok, true, `session failed: ${JSON.stringify(sum.errors)}`);
  }
}

const six = EARLY ? '6-' : '6Y';
const res = [];
let r1;
await session(async (s) => {
  for (const t of ['s1', 's2', 'wait:2000', 'play', 'wait:800', 'play', 'wait:800']) assert.equal(s.step(t).ok, true, t);
  for (const t of NAV) assert.equal(s.step(t).ok, true, t);
  r1 = readFw(s);
  res.push(['first open', r1]);
  assert.equal(r1.lbl, `1Y7Y${six}`, `first open: ${JSON.stringify(r1)}`);
  assert.match(r1.ver, /^\d{3}$/);
  assert.ok(Number(r1.ver) >= 1, `run count ${r1.ver}`);
  for (const t of OUT) s.step(t);
  // overwrite the Sec 7 head marker and one Sec 1 filler word, as a runtime writer would
  assert.equal(s.step('write:0x61379000=00000000').ok, true);
  assert.equal(s.step('write:0x60230100=12345678').ok, true);
  for (const t of REOPEN) assert.equal(s.step(t).ok, true, t);
  const r2 = readFw(s);
  res.push(['after pokes', r2]);
  assert.equal(r2.lbl, `1N7N${six}`, `after pokes: ${JSON.stringify(r2)}`);
  assert.ok(Number(r2.ver) > Number(r1.ver), `run count did not advance: ${r1.ver} -> ${r2.ver}`);
});
await session(async (s) => {
  // a range the loader did not copy: its first marker is garbage from the start
  assert.equal(s.step('write:0x60210800=deadbeef').ok, true);
  if (!EARLY) assert.equal(s.step('write:0x6122d004=00000000').ok, true);   // a later Sec 6 marker
  for (const t of NAV) assert.equal(s.step(t).ok, true, t);
  const r = readFw(s);
  res.push(['not loaded', r]);
  assert.equal(r.lbl, `1X7Y${EARLY ? '6-' : '6N'}`, `not loaded: ${JSON.stringify(r)}`);
});
for (const [k, r] of res) console.log(`${k}: Body label '${r.lbl}', version '${r.ver}'`);
console.log(`space probe (${EARLY ? 'early' : 'full'}): PASS (emulator-only)`);
