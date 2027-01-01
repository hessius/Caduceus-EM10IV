#!/usr/bin/env node
/**
 * Capture the README's v0.3.0 feature screenshots from om-emu.
 *
 * Usage:
 *   node port/scripts/emu_harness/capture_readme_shots.mjs \
 *     [--edits port/releases/v0.3.0/edits.json] \
 *     [--looks dist/v0.3.0/EM10MOD/LOOKS.BIN] \
 *     [--out docs/images/v0.3.0] \
 *     [--card /tmp/e140_readme_card.bin]
 *
 * The images are the emulator's TFT frame (720x480) for the exact v0.3.0
 * release edits; they are emulator-only, not camera photographs.
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const EDITS = path.resolve(arg('edits', path.join(ROOT, 'port/releases/v0.3.0/edits.json')));
const LOOKS = path.resolve(arg('looks', path.join(ROOT, 'dist/v0.3.0/EM10MOD/LOOKS.BIN')));
const OUT = path.resolve(arg('out', path.join(ROOT, 'docs/images/v0.3.0')));
const CARD = arg('card', tp('e140_readme_card.bin'));
const CARD_MJS = omEmu('emu/bin/card.mjs');

for (const f of [EDITS, LOOKS]) {
  if (!fs.existsSync(f)) {
    console.error(`missing ${f}\n` +
      'Build the v0.3.0 release first: python3 port/scripts/build_em10iv.py ' +
      '--from-edits port/releases/v0.3.0/edits.json --gate-b --dist dist/v0.3.0');
    process.exit(1);
  }
}
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(CARD)) {
  const r = spawnSync('node', [CARD_MJS, 'new', CARD, '--model', 'E140', '--force'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`card.mjs new failed: ${r.stderr}`);
}

const open = async () => {
  const s = await openSession({
    model: 'E140', patch: [EDITS], card: CARD,
    cardPut: [`EM10MOD\\LOOKS.BIN=${LOOKS}`], say: () => {},
  });
  s.step('wait:3000');
  return s;
};
const step = (s, t) => {
  const r = s.step(t);
  if (!r.ok) throw new Error(`step ${t} failed: ${JSON.stringify(r)}`);
  return r;
};
const shot = (s, name) => step(s, `shot:${path.join(OUT, name)}.png`);

// 1. Picture Mode list with LOOKS.BIN names, then the ART submenu.
{
  const s = await open();
  for (const t of ['menu', 'right', 'down', 'ok']) step(s, t);
  for (let i = 0; i < 8; i++) step(s, 'down');
  shot(s, '01-picture-mode-looks');
  step(s, 'right');
  shot(s, '02-art-submenu-split-tone');

  // Shadow Tint picker: Look -> Off -> Orange
  for (let i = 0; i < 3; i++) step(s, 'down');
  step(s, 'right');
  shot(s, '03-shadow-tint-picker-look');
  step(s, 'down');
  step(s, 'down');
  shot(s, '04-shadow-tint-picker-orange');
  step(s, 'ok');
  shot(s, '05-split-tone-readback');

  // Grain picker (back up to row 0)
  for (let i = 0; i < 3; i++) step(s, 'up');
  step(s, 'right');
  shot(s, '06-grain-picker');
  s.close();
}

// 2. Setup -> Firmware (the version string).
{
  const s = await open();
  step(s, 'menu');
  for (let i = 0; i < 5; i++) step(s, 'down');   // Setup tab
  step(s, 'right');                              // enter the tab's rows
  for (let i = 0; i < 6; i++) step(s, 'down');   // Firmware row
  shot(s, '09-setup-firmware-row');
  step(s, 'ok');
  shot(s, '10-firmware-version');
  s.close();
}

console.log(`captured v0.3.0 screenshots to ${OUT}`);
