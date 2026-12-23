#!/usr/bin/env node
/**
 * Pre-boot pattern probe for candidate patch space (E140 v1.1). `emulator-only` evidence.
 *
 * Unlike e140_gapprobe.mjs (which fills its sentinel AFTER boot), this writes a position-dependent
 * pattern into the run-time image BEFORE the firmware starts, so writes during boot (section loads,
 * reset-head copies, early task start-up) are caught too. Then it drives the same session as the
 * gap probe and reports, per candidate range, how many bytes no longer hold the pattern.
 *
 * om-emu maps the whole image (every gap included), so "intact" here only means "no CPU store hit
 * it"; whether the camera's loader copies a range is a separate question (camera probe, see
 * port/docs/space_sources.md).
 *
 * Usage: OM_EMU_MODEL=E140 node port/scripts/e140_spaceprobe.mjs [OUT.json] [IMAGE.bin]
 */
import { omEmu } from './emu_harness/om_emu.mjs';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

if (!process.env.OM_EMU_MODEL) process.env.OM_EMU_MODEL = 'E140';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const EMU = omEmu('emu');
const IMAGE = process.argv[3] || omEmu('unpacked/E140/OLY_E_140_1100_0000_0000.BIN.blk00000000.OE.0100.bin');
const OUT_PATH = process.argv[2] || path.join(ROOT, 'tmp/e140_spaceprobe.json');

const { expandImage } = await import(EMU + '/src/fw/expand.mjs');
const { IMAGE_BASE } = await import(EMU + '/src/fw/model.mjs');
const { loadBlock } = await import(EMU + '/bin/run.mjs');
const { Player } = await import(EMU + '/src/lab/player.mjs');
const { PLAYER_PARSER } = await import(EMU + '/scenarios/session_replay.mjs');
const { SdCard } = await import(EMU + '/src/lab/sdcard.mjs');

// Candidate ranges (run-time addresses). Only ranges whose stock image bytes are 0xFF are filled.
const RANGES = {
  base_tail: [0x600d00a0, 0x600d0800], // reset-head copy 0x60030000..0x600d0800, after the vector stubs
  iram_stage_tail: [0x6143d4e0, 0x6143e200], // reset-head copy 0x6143ca00 (+0x1800), also copied to IRAM 0x47000800
  sec1_gap_ff: [0x60210800, 0x6023f800], // after Sec 1 loaded_end, before the .data init blob at 0x6023f800
  sec2_gap: [0x6055b800, 0x6057b200],
  sec3_gap: [0x605b2000, 0x605baa00],
  sec4_gap: [0x60747800, 0x6075a800],
  sec5_gap: [0x60b8f000, 0x60ba7000],
  sec6_ext_free: [0x6122c000, 0x612c7000], // beyond the camera-tested +64 KiB
  sec7_gap: [0x61379000, 0x613bd000],
  sec8_gap: [0x613bd000, 0x613c1000],
};

const pat = (a) => ((a >>> 2) * 0x9e3779b1 ^ 0x5a17c0de) & 0xff ^ (a & 3) * 0x3b;

const rom = expandImage(new Uint8Array(fs.readFileSync(IMAGE)));
const skipped = {};
for (const [k, [lo, hi]] of Object.entries(RANGES)) {
  let nonff = 0;
  for (let a = lo; a < hi; a++) if (rom[a - IMAGE_BASE] !== 0xff) nonff++;
  if (nonff) { skipped[k] = nonff; continue; }
  for (let a = lo; a < hi; a++) rom[a - IMAGE_BASE] = pat(a);
}

let cardBuf = new SdCard();
const card = { open: () => cardBuf, save: (x) => { cardBuf = x; } };
const env = {
  rom, resBlock: loadBlock(), createHash, card,
  deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
  inflate: (b) => new Uint8Array(zlib.inflateSync(b)),
};
const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' },
  { ...env, wallClock: () => performance.now() / 1000 });
pl.open_session();
const s = pl.session;
const lab = s.lab;

const check = () => {
  const r = {};
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    if (skipped[k]) { r[k] = { skipped_nonff: skipped[k] }; continue; }
    const b = lab.sim.read(lo, hi - lo);
    let bad = 0, first = null;
    for (let i = 0; i < b.length; i++) if (b[i] !== pat(lo + i)) { bad++; if (first === null) first = lo + i; }
    r[k] = { lo: '0x' + lo.toString(16), hi: '0x' + hi.toString(16), size: hi - lo, changed: bad, first_changed: first === null ? null : '0x' + first.toString(16) };
  }
  return r;
};

const after_boot = check();
// boot -> stills -> playback -> menus (Picture Mode, Color Creator, Setup -> Firmware) -> stills
const SCRIPT = [
  's1', 's2', 'play', 'info', 'play',
  'menu', 'ok', 'down', 'ok',
  'down', 'down', 'down', 'down', 'down', 'down', 'ok',
  'menu',
  'menu', 'down', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'down', 'down', 'ok',
  'menu', 'menu', 'menu',
  'main+3', 'sub-2', 's1', 's2', 's1', 's2',
];
s.idle_slice(lab.lab_time() + 2500e6);
for (const t of SCRIPT) {
  const m = /^(main|sub)([+-]\d+)$/.exec(t);
  if (m) { s.dial_input(m[1], parseInt(m[2], 10)); s.camapp.pump(); }
  else { s.key(t, 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(t, 'up'); s.camapp.pump(); }
  s.idle_slice(lab.lab_time() + 800e6);
}
const after_session = check();
const out = { model: 'E140', image: path.relative(ROOT, IMAGE), final_state: lab.state_names.get(lab.state()) ?? lab.state(), after_boot, after_session };
fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2));
for (const [k, r] of Object.entries(after_session)) {
  const b = after_boot[k];
  console.log(r.skipped_nonff ? `${k}: skipped (${r.skipped_nonff} non-FF bytes in the image)`
    : `${k}: ${r.lo}..${r.hi} ${r.size} B  changed after boot=${b.changed} after session=${r.changed}${r.first_changed ? ' first ' + r.first_changed : ''}`);
}
console.log('final_state:', out.final_state);
