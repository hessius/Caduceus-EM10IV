#!/usr/bin/env node
/**
 * Verify the EXACT release artifact in om-emu (issue #26/#27).
 *
 * The camera updater accepts a single-component 0x100 package, but om-emu's `--main`
 * wants a full .BIN (patched main block + the stock resource block). We therefore
 * concatenate the release's 0x100 component with the untouched stock remainder,
 * then boot it and drive MENU -> ART -> S1/S2.
 *
 * Usage: node port/scripts/emu_harness/verify_release_artifact.mjs [DIST_DIR] [--ux art|cc]
 *   DIST_DIR defaults to dist/v0.1.0.
 *   --ux cc expects the Color Creator build + its LOOKS.BIN (e.g.
 *   camera_test/... ).
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const ARGS = process.argv.slice(2);
const uxIdx = ARGS.indexOf('--ux');
const UX = uxIdx >= 0 ? ARGS.splice(uxIdx, 2)[1] : 'art';
if (!['art', 'cc'].includes(UX)) throw new Error(`unknown --ux ${UX}`);
const DIST = path.resolve(ARGS[0] || path.join(ROOT, 'dist/v0.1.0'));
const PKG = path.join(DIST, 'DCOLYMP/E1409999.BIN');
const LOOKS = path.join(DIST, 'EM10MOD/LOOKS.BIN');
const SUMS = path.join(DIST, 'SHA256SUMS.txt');
const STOCK = path.join(ROOT, 'firmware/stock/OLY_E_140_1100_0000_0000.BIN');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const CARD = tp('e140_release_artifact_card.bin');
const FULL = tp('e140_release_artifact_full.bin');

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

function verifySums() {
  assert.ok(fs.existsSync(SUMS), `missing ${SUMS}`);
  const lines = fs.readFileSync(SUMS, 'utf8').trim().split('\n');
  for (const line of lines) {
    const [want, rel] = line.trim().split(/\s+/);
    const file = path.join(DIST, rel);
    assert.ok(fs.existsSync(file), `missing ${rel}`);
    assert.equal(sha256(fs.readFileSync(file)), want, `${rel} SHA-256 mismatch`);
  }
  console.log(`  [PASS] SHA256SUMS.txt (${lines.length} files)`);
}

function buildFullContainer() {
  assert.ok(fs.existsSync(PKG), `missing ${PKG}; build it with --release --gate-b first`);
  assert.ok(fs.existsSync(STOCK), `missing ${STOCK}`);
  const pkg = fs.readFileSync(PKG);
  const stock = fs.readFileSync(STOCK);
  assert.ok(pkg.length < stock.length, 'release package must be a single 0x100 component');
  assert.equal(pkg.subarray(0, 2).toString(), 'OE');
  // The 0x100 component is first and has the same length in both containers.
  fs.writeFileSync(FULL, Buffer.concat([pkg, stock.subarray(pkg.length)]));
  console.log(`  [PASS] full container assembled (${pkg.length} B patched 0x100 + stock remainder)`);
}

function ensureCard() {
  if (fs.existsSync(CARD)) fs.rmSync(CARD);
  const res = spawnSync('node', [CARD_MJS, 'new', CARD, '--model', 'E140'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(res.status, 0, `card.mjs new failed: ${res.stderr}`);
}

async function main() {
  console.log('Release artifact om-emu verification');
  verifySums();
  buildFullContainer();
  ensureCard();

  const s = await openSession({
    model: 'E140',
    main: FULL,
    card: CARD,
    cardPut: [`EM10MOD\\LOOKS.BIN=${LOOKS}`],
    say: () => {},
  });

  const NAV_ART1 = [
    'wait:1500', 'menu', 'ok', 'down', 'ok',
    'down', 'down', 'down', 'down', 'down', 'down', 'down',
    'ok', 'menu',
  ];
  const NAV_CC = [
    'wait:1500', 'menu', 'ok', 'down', 'ok',
    'down', 'down', 'down', 'down', 'down', 'down',
    'ok', 'menu',
  ];
  try {
    if (UX === 'art') {
      for (const tok of [...NAV_ART1, 's1', 's2']) {
        const r = s.step(tok);
        assert.equal(r.ok, true, `step ${tok} failed: ${JSON.stringify(r)}`);
      }
      console.log('  [PASS] boot + MENU -> ART1 + S1/S2 (exact release 0x100 block)');
    } else {
      for (const tok of NAV_CC) {
        const r = s.step(tok);
        assert.equal(r.ok, true, `step ${tok} failed: ${JSON.stringify(r)}`);
      }
      const st = s.step('setting:111');
      assert.equal(st.ok, true);
      assert.equal(st.setting.value, 21, `expected Color Creator (sid 111=21), got ${st.setting.value}`);
      for (const hue of [0, 3, 4, 9, 11]) {
        assert.equal(s.step(`SET:617=${hue}`).ok, true, `SET:617=${hue} failed`);
        assert.equal(s.step('s1').ok, true, `S1 at hue ${hue} failed`);
        assert.equal(s.step('s2').ok, true, `S2 at hue ${hue} failed`);
      }
      console.log('  [PASS] boot + MENU -> Color Creator + Hue 0/3/4/9/11 (exact release 0x100 block)');
    }

    const sum = s.close();
    assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
    assert.ok(sum.patch && /patches/.test(sum.patch), 'expected a patch summary');
    assert.deepEqual(sum.errors, [], 'expected zero emulator errors');
    console.log(`  [PASS] patched main block loaded: ${sum.patch}`);
    console.log('  [PASS] zero emulator/boot errors');
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    for (const f of [CARD, FULL]) { try { fs.unlinkSync(f); } catch {} }
  }
  console.log('RELEASE ARTIFACT EMU VERIFY PASS');
}

main().catch((e) => {
  console.error('RELEASE ARTIFACT EMU VERIFY FAILED:', e);
  process.exit(1);
});
