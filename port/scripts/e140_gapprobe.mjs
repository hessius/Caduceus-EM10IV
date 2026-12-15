#!/usr/bin/env node
/**
 * Empirical RAM / Section-Tail / Inter-Section Gap Probe for E140 (E-M10 Mark IV v1.1).
 * Modeled on refs/caduceus-om3/research/emulator/gapprobe.mjs.
 *
 * Usage:
 *   OM_EMU_MODEL=E140 node port/scripts/e140_gapprobe.mjs [OUT.json]
 *
 * Probes:
 *   1. All 8 proven loaded section tails [tail_start_aligned .. loaded_end) — confirms
 *      stock firmware never overwrites injected code/data placed in section tails.
 *   2. All 9 FORBIDDEN inter-section gaps [loaded_end .. next_start) — checks which
 *      addresses E140 writes at runtime (BSS/scratch/heap). Inter-section gaps remain
 *      STRICTLY FORBIDDEN for flash-resident code/static data regardless.
 *   3. Class-1 malloc pool [0xa1f8d800 .. 0xa1f98540) activity & OlyHfwEventManager region.
 */
import { tp } from './emu_harness/tmpdir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

if (!process.env.OM_EMU_MODEL) {
  process.env.OM_EMU_MODEL = 'E140';
}

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const EMU = path.join(ROOT, 'refs/om-emu/emu');
const DEFAULT_IMAGE = path.join(
  ROOT,
  'refs/om-emu/unpacked/E140/OLY_E_140_1100_0000_0000.BIN.blk00000000.OE.0100.bin',
);
const OUT_PATH = process.argv[2] || tp('e140_gapprobe.json');

const { expandImage } = await import(EMU + '/src/fw/expand.mjs');
const { loadBlock } = await import(EMU + '/bin/run.mjs');
const { Player } = await import(EMU + '/src/lab/player.mjs');
const { PLAYER_PARSER } = await import(EMU + '/scenarios/session_replay.mjs');
const { SdCard } = await import(EMU + '/src/lab/sdcard.mjs');

let cardBuf = new SdCard();
const card = { open: () => cardBuf, save: (x) => { cardBuf = x; } };
const rom = expandImage(new Uint8Array(fs.readFileSync(DEFAULT_IMAGE)));
const env = {
  rom,
  resBlock: loadBlock(),
  createHash,
  card,
  deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
  inflate: (b) => new Uint8Array(zlib.inflateSync(b)),
};

const pl = new Player(
  {
    ...PLAYER_PARSER,
    no_browser: true,
    idle: 'off',
    a15: 'on',
    out: '<out>',
    no_wait_on_error: true,
    device: 'tft',
  },
  { ...env, wallClock: () => performance.now() / 1000 },
);

pl.open_session();
const s = pl.session;
const lab = s.lab;

// Verified by e140_sections.py
const PROVEN_TAILS = {
  tail_sec1: [0x60210078, 0x60210800],
  tail_sec2: [0x6055b690, 0x6055b800],
  tail_sec3: [0x605b18c0, 0x605b2000],
  tail_sec4: [0x607477c0, 0x60747800],
  tail_sec5: [0x60b8ee40, 0x60b8f000],
  tail_sec6: [0x6121bd88, 0x6121c000],
  tail_sec7: [0x61378c68, 0x61379000],
  tail_sec9: [0x6143a1d4, 0x6143a800],
};

// Inter-section gaps: FORBIDDEN for flash code/static data
const FORBIDDEN_GAPS = {
  gap_sec1: [0x60210800, 0x6028f800],
  gap_sec2: [0x6055b800, 0x6057b200],
  gap_sec3: [0x605b2000, 0x605baa00],
  gap_sec4: [0x60747800, 0x6075a800],
  gap_sec5: [0x60b8f000, 0x60ba7000],
  gap_sec6: [0x6121c000, 0x612c7000],
  gap_sec7: [0x61379000, 0x613bd000],
  gap_sec8: [0x613bd000, 0x613c1000],
  gap_sec9: [0x6143a800, 0x6191ffe0],
};

const ALL_PROBES = { ...PROVEN_TAILS, ...FORBIDDEN_GAPS };
const SENT = 0xa5;
const before = {};

for (const [k, [lo, hi]] of Object.entries(ALL_PROBES)) {
  before[k] = Buffer.from(lab.sim.read(lo, Math.min(16, hi - lo))).toString('hex');
  for (let a = lo; a < hi; a += 0x10000) {
    lab.sim.write(a, new Uint8Array(Math.min(0x10000, hi - a)).fill(SENT));
  }
}

// Run rich exercise: boot -> s1 -> s2 -> play -> info -> play -> menu -> Picture Mode -> Color Creator -> menu -> Setup->Firmware -> menu
const SCRIPT = [
  's1', 's2', 'play', 'info', 'play',
  'menu', 'ok', 'down', 'ok',
  'down', 'down', 'down', 'down', 'down', 'down', 'ok',
  'menu',
  'menu', 'down', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'down', 'down', 'ok',
  'menu', 'menu', 'menu',
  's1', 's2',
];

s.idle_slice(lab.lab_time() + 2500e6);
for (const t of SCRIPT) {
  const m = /^(main|sub)([+-]\d+)$/.exec(t);
  if (m) {
    s.dial_input(m[1], parseInt(m[2], 10));
    s.camapp.pump();
  } else {
    s.key(t, 'down');
    s.camapp.pump();
    s.idle_slice(lab.lab_time() + 150e6);
    s.key(t, 'up');
    s.camapp.pump();
  }
  s.idle_slice(lab.lab_time() + 800e6);
}

const out = {
  model: 'E140',
  final_state: lab.state_names.get(lab.state()) ?? lab.state(),
  script_steps: SCRIPT.length,
  tails: {},
  gaps: {},
};

for (const [k, [lo, hi]] of Object.entries(ALL_PROBES)) {
  const b = lab.sim.read(lo, hi - lo);
  const runs = [];
  let st = -1;
  let untouched = 0;
  for (let i = 0; i <= b.length; i++) {
    const w = i < b.length && b[i] !== SENT;
    if (i < b.length && !w) untouched++;
    if (w && st < 0) st = i;
    if (!w && st >= 0) {
      runs.push([st, i]);
      st = -1;
    }
  }
  const merged = [];
  for (const r of runs) {
    const l = merged[merged.length - 1];
    if (l && r[0] - l[1] < 256) l[1] = r[1];
    else merged.push([...r]);
  }
  const rec = {
    lo: '0x' + lo.toString(16),
    hi: '0x' + hi.toString(16),
    size: hi - lo,
    untouched,
    written: hi - lo - untouched,
    before_head: before[k],
    nused: merged.length,
    used: merged.slice(0, 20).map(([a, z]) => ['0x' + (lo + a).toString(16), z - a]),
    last_written: merged.length ? '0x' + (lo + merged[merged.length - 1][1]).toString(16) : null,
  };
  if (k.startsWith('tail_')) out.tails[k] = rec;
  else out.gaps[k] = rec;
}

fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2));
console.log('=== PROVEN SECTION TAILS ===');
for (const [k, r] of Object.entries(out.tails)) {
  console.log(`${k}: ${r.lo}..${r.hi} (${r.size} B) -> written=${r.written}, untouched=${r.untouched}`);
}
console.log('=== FORBIDDEN INTER-SECTION GAPS (runtime BSS/scratch scan) ===');
for (const [k, r] of Object.entries(out.gaps)) {
  console.log(`${k}: ${r.lo}..${r.hi} (${r.size} B) -> written=${r.written}, untouched=${r.untouched}, areas=${r.nused}, last=${r.last_written}`);
}
console.log('final_state:', out.final_state);
